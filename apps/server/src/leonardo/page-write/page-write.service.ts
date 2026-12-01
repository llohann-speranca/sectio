// Shared write pipeline for REST create/update and MCP.
import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { User } from '@docmost/db/types/entity.types';
import { PropertyService } from '../properties/property.service';
import { RefResolverService } from '../properties/ref-resolver.service';
import { parseFrontmatter } from '../properties/frontmatter';
import { PageProperties } from '../properties/property.types';
import {
  LeonardoErrorCode,
  leonardoBadRequest,
} from '../errors';
import {
  canonicalType,
  isKnownType,
  isMondayItemUrl,
  isRootClass,
  kindOf,
  looksLikeMondayUrl,
  ownerRequired,
  refKindOf,
  TASK_REFUSED_KEYS,
  ONTOLOGY_GLOSSARY_ID,
} from '../ontology/ontology';

export type PreparedMarkdownWrite = {
  body: string;
  properties: PageProperties;
  /** Derived query kind — never stored. */
  kind: 'page' | 'decision' | 'log';
  warnings: string[];
};

export type StrReplaceResult = {
  body: string;
};

@Injectable()
export class PageWriteService {
  constructor(
    private readonly properties: PropertyService,
    private readonly refs: RefResolverService,
  ) {}

  /** sha256 of editable markdown (frontmatter + body). */
  markdownSha(markdown: string): string {
    return createHash('sha256').update(markdown, 'utf8').digest('hex');
  }

  /**
   * Parse markdown, validate/apply frontmatter, return stripped body + props.
   * Does not persist — caller sets properties and content.
   */
  async prepareMarkdownWrite(
    user: User,
    workspaceId: string,
    markdown: string,
    opts?: {
      merge?: boolean;
      existing?: PageProperties;
      /** Ignored. Citation is no longer a write gate. */
      requireSources?: boolean;
      checkIsPartOfChain?: boolean;
    },
  ): Promise<PreparedMarkdownWrite> {
    const { properties: fromFm, body } = parseFrontmatter(markdown);
    const warnings: string[] = [];

    if (Object.keys(fromFm).length === 0) {
      // No frontmatter in the write → do not touch properties (leave stored as-is).
      return {
        body: markdown,
        properties: {},
        kind: kindOf(String((opts?.existing as any)?.type ?? 'Reference')),
        warnings,
      };
    }

    // type check; retired class names are rewritten and never stored
    if (fromFm.type !== undefined) {
      const t = String(fromFm.type);
      const canonical = canonicalType(t);
      if (!isKnownType(canonical)) {
        throw leonardoBadRequest(
          LeonardoErrorCode.UNKNOWN_TYPE,
          `Unknown class "${t}"`,
          { type: t },
        );
      }
      if (canonical !== t) {
        fromFm.type = canonical;
        warnings.push(`legacy class ${t} rewritten to ${canonical}`);
      }
    }

    const folded = foldLegacyRefs(fromFm);
    if (folded.moved) {
      warnings.push('mondayItem and sources folded into externalRefs');
    }
    if (folded.droppedPaths.length) {
      warnings.push(
        `git paths are not references and were dropped: ${folded.droppedPaths.join(', ')}`,
      );
    }

    // Refuse writing derived `kind`
    if ('kind' in fromFm) {
      throw leonardoBadRequest(
        LeonardoErrorCode.UNKNOWN_RELATION,
        'kind is derived from type and cannot be set',
        { keys: ['kind'] },
      );
    }

    const definitions = await this.properties.listDefinitions(workspaceId);
    const validated = this.properties.validateAgainstSchema(
      fromFm,
      definitions,
      opts?.existing ?? {},
      opts?.merge ?? true,
    );

    // Existence checks for isPartOf (hard) and other refs (warnings).
    if (typeof validated.isPartOf === 'string' && validated.isPartOf) {
      if (opts?.checkIsPartOfChain !== false) {
        await this.refs.assertIsPartOfChain(
          workspaceId,
          typeof validated.id === 'string' ? validated.id : undefined,
          validated.isPartOf,
        );
      } else {
        await this.refs.assertExists(
          workspaceId,
          validated.isPartOf,
          'isPartOf',
        );
      }
    }

    for (const key of ['isAbout', 'supersedes', 'supersededBy', 'conformsTo', 'owner'] as const) {
      const val = validated[key];
      const ids = Array.isArray(val)
        ? val.map(String)
        : val
          ? [String(val)]
          : [];
      for (const id of ids) {
        if (!id) continue;
        const hit = await this.refs.findBySectioId(workspaceId, id);
        if (!hit) {
          warnings.push(`unresolved ${key}: ${id}`);
          continue;
        }
        if (key === 'owner') {
          const ownerClass = canonicalType(String(hit.properties?.type ?? ''));
          if (ownerClass !== 'Person') {
            throw leonardoBadRequest(
              LeonardoErrorCode.OWNER_NOT_PERSON,
              `owner must be a Person page, got ${ownerClass || 'unknown'}`,
              { id, type: ownerClass },
            );
          }
        }
      }
    }

    const type = String(validated.type ?? 'Reference');
    this.assertExternalRefs(validated.externalRefs);
    this.assertClassGates(type, validated);
    this.assertRootGate(type, validated.isPartOf);

    if (type === 'Decision') {
      const aboutEvent = await this.aboutIncludesEvent(
        workspaceId,
        validated.isAbout,
      );
      const refs = asStringList(validated.externalRefs);
      if (!aboutEvent && refs.length === 0) {
        throw leonardoBadRequest(
          LeonardoErrorCode.DECISION_GROUNDING_REQUIRED,
          'A Decision needs isAbout an Event, or one external reference',
          { key: 'isAbout' },
        );
      }
    }

    return {
      body,
      properties: validated,
      kind: kindOf(type),
      warnings,
    };
  }

  private assertExternalRefs(value: unknown) {
    for (const item of asStringList(value)) {
      if (looksLikeMondayUrl(item) && !isMondayItemUrl(item)) {
        throw leonardoBadRequest(
          LeonardoErrorCode.INVALID_MONDAY_ITEM,
          'A Monday reference must be https://<tenant>.monday.com/boards/<board>/pulses/<item>',
          { key: 'externalRefs', value: item },
        );
      }
    }
  }

  private assertRootGate(type: string, isPartOf: unknown) {
    const hasParent =
      typeof isPartOf === 'string' && isPartOf.trim().length > 0;
    if (!hasParent && !isRootClass(type)) {
      throw leonardoBadRequest(
        LeonardoErrorCode.ROOT_NOT_HUB,
        `Only a Hub may be a root; ${type} needs isPartOf`,
        { type, glossary: ONTOLOGY_GLOSSARY_ID },
      );
    }
  }

  private assertClassGates(type: string, validated: PageProperties) {
    if (ownerRequired(type)) {
      const owner = validated.owner;
      if (owner === undefined || owner === null || owner === '') {
        throw leonardoBadRequest(
          LeonardoErrorCode.OWNER_REQUIRED,
          `${type} requires an owner, and the owner must be a Person page`,
          { key: 'owner', type },
        );
      }
    }
    if (type === 'Person') {
      const email = validated.email;
      if (typeof email !== 'string' || email.trim() === '') {
        throw leonardoBadRequest(
          LeonardoErrorCode.PERSON_CONTACT_REQUIRED,
          'A Person page needs an email',
          { key: 'email', type },
        );
      }
      if (asStringList(validated.externalRefs).length === 0) {
        throw leonardoBadRequest(
          LeonardoErrorCode.PERSON_CONTACT_REQUIRED,
          'A Person page needs at least one external reference',
          { key: 'externalRefs', type },
        );
      }
    }
    if (type === 'Task') {
      for (const key of TASK_REFUSED_KEYS) {
        const value = validated[key];
        if (value !== undefined && value !== null && value !== '') {
          throw leonardoBadRequest(
            LeonardoErrorCode.INVALID_PROPERTY_VALUE,
            `A Task does not carry "${key}"; status and dates live in Monday`,
            { key },
          );
        }
      }
      const hasMonday = asStringList(validated.externalRefs).some(
        (item) => refKindOf(item) === 'monday',
      );
      if (!hasMonday) {
        throw leonardoBadRequest(
          LeonardoErrorCode.TASK_REF_REQUIRED,
          'A Task needs a Monday item in externalRefs',
          { key: 'externalRefs' },
        );
      }
    }
  }

  private async aboutIncludesEvent(
    workspaceId: string,
    isAbout: unknown,
  ): Promise<boolean> {
    for (const id of asStringList(isAbout)) {
      const hit = await this.refs.findBySectioId(workspaceId, id);
      if (!hit) continue;
      if (canonicalType(String(hit.properties?.type ?? '')) === 'Event') {
        return true;
      }
    }
    return false;
  }

  strReplace(body: string, oldString: string, newString: string): StrReplaceResult {
    if (!oldString) {
      throw leonardoBadRequest(
        LeonardoErrorCode.NO_MATCH,
        'old_string must be non-empty',
      );
    }
    const count = body.split(oldString).length - 1;
    if (count === 0) {
      throw leonardoBadRequest(
        LeonardoErrorCode.NO_MATCH,
        'old_string was not found in the page body',
        { count: 0 },
      );
    }
    if (count > 1) {
      throw leonardoBadRequest(
        LeonardoErrorCode.AMBIGUOUS_MATCH,
        'old_string matched more than once',
        { count },
      );
    }
    return { body: body.replace(oldString, newString) };
  }

  // silence unused user until audit hooks land
  asAgent(_user: User) {
    return true;
  }
}

function asStringList(value: unknown): string[] {
  if (value === undefined || value === null || value === '') return [];
  const raw = Array.isArray(value) ? value : [value];
  return raw.map((item) => String(item).trim()).filter(Boolean);
}

/** Move mondayItem and sources onto externalRefs. Drop git path forms. */
function foldLegacyRefs(props: PageProperties): {
  moved: boolean;
  droppedPaths: string[];
} {
  const monday = asStringList(props.mondayItem);
  const sources = asStringList(props.sources);
  if (!monday.length && !sources.length) {
    return { moved: false, droppedPaths: [] };
  }
  const droppedPaths: string[] = [];
  const kept: string[] = [];
  for (const item of sources) {
    if (/^path:/.test(item) || item.startsWith('path ·')) {
      droppedPaths.push(item);
      continue;
    }
    kept.push(item);
  }
  const merged = [...asStringList(props.externalRefs), ...monday, ...kept];
  const seen = new Set<string>();
  props.externalRefs = merged.filter((item) => {
    if (seen.has(item)) return false;
    seen.add(item);
    return true;
  });
  delete props.mondayItem;
  delete props.sources;
  return { moved: true, droppedPaths };
}
