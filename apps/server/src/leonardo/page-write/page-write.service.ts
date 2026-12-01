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
import { isKnownType, kindOf } from '../ontology/ontology';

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
        kind: kindOf(String((opts?.existing as any)?.type ?? 'KnowledgeConcept')),
        warnings,
      };
    }

    // type check
    if (fromFm.type !== undefined) {
      const t = String(fromFm.type);
      if (!isKnownType(t)) {
        throw leonardoBadRequest(
          LeonardoErrorCode.UNKNOWN_TYPE,
          `Unknown Sectio type "${t}"`,
          { type: t },
        );
      }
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

    if (opts?.requireSources !== false) {
      const sources = validated.sources;
      const empty =
        sources === undefined ||
        sources === null ||
        (Array.isArray(sources) && sources.length === 0) ||
        sources === '';
      if (empty) {
        throw leonardoBadRequest(
          LeonardoErrorCode.SOURCE_REQUIRED,
          'A page with no source fails the gate',
          { key: 'sources' },
        );
      }
    }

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
        if (!hit) warnings.push(`unresolved ${key}: ${id}`);
      }
    }

    // Determination must have decidedOn
    if (validated.type === 'Determination' && !validated.decidedOn) {
      throw leonardoBadRequest(
        LeonardoErrorCode.CARDINALITY,
        'Determination requires decidedOn',
        { key: 'decidedOn' },
      );
    }

    const type = String(validated.type ?? 'KnowledgeConcept');
    return {
      body,
      properties: validated,
      kind: kindOf(type),
      warnings,
    };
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
