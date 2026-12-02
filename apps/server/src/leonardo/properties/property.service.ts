import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import { User, Workspace } from '@docmost/db/types/entity.types';
import { PageRepo } from '@docmost/db/repos/page/page.repo';
import { PageAccessService } from '../../core/page/page-access/page-access.service';
import WorkspaceAbilityFactory from '../../core/casl/abilities/workspace-ability.factory';
import {
  WorkspaceCaslAction,
  WorkspaceCaslSubject,
} from '../../core/casl/interfaces/workspace-ability.type';
import { AUDIT_SERVICE, IAuditService } from '../../integrations/audit/audit.service';
import { AuditEvent, AuditResource } from '../../common/events/audit-events';
import { PageHistoryRepo } from '@docmost/db/repos/page/page-history.repo';
import {
  LeonardoErrorCode,
  leonardoBadRequest,
  leonardoForbidden,
} from '../errors';
import {
  isPropertyType,
  PageProperties,
  PropertyDefinition,
  PropertyType,
} from './property.types';
import { emitFrontmatter, parseFrontmatter } from './frontmatter';
import { isMondayItemUrl } from '../ontology/ontology';
import { refuseServerOwnedEdit } from '../supersede/supersede-rules';
import { isStateKey } from '../current/current-rules';
import { OwnerService } from '../current/owner.service';
import { ConflictService } from '../conflict/conflict.service';
import { asIdList, refuseConflictFieldEdit, sectioId } from '../conflict/conflict-rules';
import { PageVerificationInvalidationService } from '../../core/page/verification/page-verification-invalidation.service';
import { executeTx } from '@docmost/db/utils';
import { isDeepStrictEqual } from 'node:util';

const KEY_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const URL_RE = /^https?:\/\/\S+$/i;
/** Stable Sectio id / ref: prefix:stem */
const REF_RE = /^[A-Za-z][A-Za-z0-9_-]*:[A-Za-z0-9_./:-]+$/;

@Injectable()
export class PropertyService {
  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    private readonly pageRepo: PageRepo,
    private readonly pageAccess: PageAccessService,
    private readonly workspaceAbility: WorkspaceAbilityFactory,
    private readonly pageHistoryRepo: PageHistoryRepo,
    private readonly owners: OwnerService,
    @Inject(AUDIT_SERVICE) private readonly audit: IAuditService,
    private readonly conflicts: ConflictService,
    private readonly verification: PageVerificationInvalidationService,
  ) {}

  async listDefinitions(workspaceId: string): Promise<PropertyDefinition[]> {
    const rows = await this.db
      .selectFrom('leonardoPropertyDefinitions')
      .selectAll()
      .where('workspaceId', '=', workspaceId)
      .orderBy('sortOrder', 'asc')
      .orderBy('key', 'asc')
      .execute();
    return rows.map((r) => this.toDef(r));
  }

  async createDefinition(
    user: User,
    workspace: Workspace,
    input: {
      key: string;
      label: string;
      type: string;
      required?: boolean;
      sortOrder?: number;
      options?: string[];
    },
  ) {
    this.assertAdmin(user, workspace);
    const key = input.key.trim();
    if (isStateKey(key)) {
      throw leonardoBadRequest(
        LeonardoErrorCode.STATE_KEY_REFUSED,
        'A property key cannot name a status, state, or stage. Dates and the class carry that.',
        { key },
      );
    }
    if (!KEY_RE.test(key)) {
      throw leonardoBadRequest(
        LeonardoErrorCode.INVALID_PROPERTY_VALUE,
        'Property key must match [A-Za-z_][A-Za-z0-9_]*',
        { key },
      );
    }
    if (!isPropertyType(input.type)) {
      throw leonardoBadRequest(
        LeonardoErrorCode.PROPERTY_TYPE_MISMATCH,
        'Unknown property type',
        { type: input.type },
      );
    }
    const options = this.normalizeOptions(input.type, input.options);
    try {
      const row = await this.db
        .insertInto('leonardoPropertyDefinitions')
        .values({
          workspaceId: workspace.id,
          key,
          label: input.label.trim(),
          type: input.type,
          required: !!input.required,
          sortOrder: input.sortOrder ?? 0,
          options,
        } as any)
        .returningAll()
        .executeTakeFirstOrThrow();
      return this.toDef(row);
    } catch (err: any) {
      if (String(err?.message ?? err).includes('unique') || err?.code === '23505') {
        throw leonardoBadRequest(
          LeonardoErrorCode.INVALID_PROPERTY_VALUE,
          'A property with this key already exists',
          { key },
        );
      }
      throw err;
    }
  }

  async updateDefinition(
    user: User,
    workspace: Workspace,
    input: {
      id: string;
      label?: string;
      required?: boolean;
      sortOrder?: number;
      options?: string[] | null;
    },
  ) {
    this.assertAdmin(user, workspace);
    const values: Record<string, unknown> = { updatedAt: new Date() };
    if (input.label !== undefined) values.label = input.label.trim();
    if (input.required !== undefined) values.required = input.required;
    if (input.sortOrder !== undefined) values.sortOrder = input.sortOrder;
    if (input.options !== undefined) {
      const existing = await this.db
        .selectFrom('leonardoPropertyDefinitions')
        .select(['type'])
        .where('id', '=', input.id)
        .where('workspaceId', '=', workspace.id)
        .executeTakeFirst();
      if (!existing) throw new NotFoundException('Property definition not found');
      values.options = this.normalizeOptions(
        existing.type,
        input.options ?? undefined,
        input.options === null,
      );
    }
    const row = await this.db
      .updateTable('leonardoPropertyDefinitions')
      .set(values as any)
      .where('id', '=', input.id)
      .where('workspaceId', '=', workspace.id)
      .returningAll()
      .executeTakeFirst();
    if (!row) throw new NotFoundException('Property definition not found');
    return this.toDef(row);
  }

  async deleteDefinition(user: User, workspace: Workspace, id: string) {
    this.assertAdmin(user, workspace);
    const row = await this.db
      .deleteFrom('leonardoPropertyDefinitions')
      .where('id', '=', id)
      .where('workspaceId', '=', workspace.id)
      .returningAll()
      .executeTakeFirst();
    if (!row) throw new NotFoundException('Property definition not found');
    return { id: row.id, key: row.key };
  }

  async getProperties(user: User, pageId: string) {
    const page = await this.pageRepo.findById(pageId);
    if (!page) throw new NotFoundException('Page not found');
    await this.pageAccess.validateCanView(page, user);
    const definitions = await this.listDefinitions(page.workspaceId);
    const effective = await this.owners.getOwner(user, page.id);
    return {
      pageId: page.id,
      properties: ((page as any).properties ?? {}) as PageProperties,
      definitions,
      owner: effective.owner,
      ownerInheritedFrom: effective.ownerInheritedFrom,
    };
  }

  async setProperties(
    user: User,
    pageId: string,
    incoming: PageProperties,
    opts?: { merge?: boolean },
  ) {
    const page = await this.pageRepo.findById(pageId);
    if (!page) throw new NotFoundException('Page not found');
    await this.pageAccess.validateCanEdit(page, user);

    const definitions = await this.listDefinitions(page.workspaceId);
    const existing = ((page as any).properties ?? {}) as PageProperties;
    const validated = this.validateAgainstSchema(
      incoming,
      definitions,
      existing,
      !!opts?.merge,
    );
    const contradicted = asIdList(validated.contradicts);
    if (contradicted.length) {
      await this.conflicts.prepare(user, page, sectioId(validated), contradicted);
    }

    const propertiesChanged = !isDeepStrictEqual(existing, validated);
    await this.db
      .updateTable('pages')
      .set({ properties: validated as any, updatedAt: new Date(), lastUpdatedById: user.id } as any)
      .where('id', '=', page.id)
      .execute();

    if (
      propertiesChanged &&
      (await this.verification.clearsVerification(user))
    ) {
      const invalidation = await executeTx(this.db, (trx) =>
        this.verification.invalidateForEdit(
          {
            pageId: page.id,
            userId: user.id,
            changedAt: null,
            isMeaningfulChange: () => true,
            loadPreviousState: async () => page,
          },
          trx,
        ),
      );
      if (invalidation) {
        await this.verification.notifyInvalidated(
          invalidation,
          user.id,
          'content',
        );
      }
    }

    // Property-only edits do not change ProseMirror content; force a history
    // snapshot so amendments are visible in the history panel.
    const withContent = await this.pageRepo.findById(page.id, {
      includeContent: true,
    });
    if (withContent) {
      await this.pageHistoryRepo.saveHistory(withContent, {
        contributorIds: [user.id],
      });
    }

    this.audit.log({
      event: AuditEvent.PAGE_PROPERTIES_UPDATED,
      resourceType: AuditResource.PAGE,
      resourceId: page.id,
      spaceId: page.spaceId,
      changes: { after: { properties: Object.keys(validated) } },
    });

    if (contradicted.length) {
      await this.conflicts.openDeclared(
        user,
        {
          id: page.id,
          title: page.title,
          slugId: page.slugId,
          spaceId: page.spaceId,
          workspaceId: page.workspaceId,
          properties: validated,
        },
        contradicted,
      );
    }

    return { pageId: page.id, properties: validated, definitions };
  }

  /** Apply frontmatter from Markdown create/update; strip it from body text. */
  async applyFrontmatterFromMarkdown(
    user: User,
    workspaceId: string,
    markdown: string,
    existing?: PageProperties,
  ): Promise<{ properties: PageProperties; body: string }> {
    const { properties, body } = parseFrontmatter(markdown);
    if (Object.keys(properties).length === 0) {
      return { properties: existing ?? {}, body: markdown };
    }
    const definitions = await this.listDefinitions(workspaceId);
    const validated = this.validateAgainstSchema(
      properties,
      definitions,
      existing ?? {},
      true,
    );
    return { properties: validated, body };
  }

  async markdownWithFrontmatter(user: User, pageId: string): Promise<string> {
    const page = await this.pageRepo.findById(pageId, { includeContent: true } as any);
    if (!page) throw new NotFoundException('Page not found');
    await this.pageAccess.validateCanView(page, user);
    const definitions = await this.listDefinitions(page.workspaceId);
    const props = ((page as any).properties ?? {}) as PageProperties;
    const body =
      typeof (page as any).content === 'string'
        ? (page as any).content
        : '';
    // Caller usually converts ProseMirror → markdown; here we only emit the header
    // when body is already markdown. MCP get_page handles conversion separately.
    return emitFrontmatter(props, definitions) + body;
  }

  emitFrontmatterHeader(
    properties: PageProperties,
    definitions: PropertyDefinition[],
  ): string {
    return emitFrontmatter(properties, definitions);
  }

  validateAgainstSchema(
    incoming: PageProperties,
    definitions: PropertyDefinition[],
    base: PageProperties,
    merge: boolean,
  ): PageProperties {
    refuseServerOwnedEdit(incoming, base, merge);
    refuseConflictFieldEdit(incoming, base, merge);
    const declared = new Map(definitions.map((d) => [d.key, d]));
    const undeclared = Object.keys(incoming).filter((k) => !declared.has(k));
    if (undeclared.length) {
      throw leonardoBadRequest(
        LeonardoErrorCode.UNKNOWN_RELATION,
        'One or more property keys are not declared for this workspace',
        {
          keys: undeclared,
          declared: definitions.map((d) => d.key),
          // Alias kept for one release
          codeAlias: LeonardoErrorCode.UNDECLARED_KEY,
        },
      );
    }

    const next: PageProperties = merge ? { ...base } : {};
    for (const [key, value] of Object.entries(incoming)) {
      const def = declared.get(key)!;
      next[key] = this.coerceValue(def.type, value, key, def.options);
    }
    for (const def of definitions) {
      if (
        def.required &&
        (next[def.key] === undefined ||
          next[def.key] === null ||
          next[def.key] === '')
      ) {
        throw leonardoBadRequest(
          LeonardoErrorCode.CARDINALITY,
          `Property "${def.key}" is required`,
          { key: def.key },
        );
      }
    }
    return next;
  }

  private coerceValue(
    type: PropertyType,
    value: unknown,
    key: string,
    options?: string[] | null,
  ): unknown {
    if (value === null || value === undefined) return null;
    // YAML may emit Date objects for date-looking scalars.
    if (value instanceof Date) {
      value = value.toISOString().slice(0, 10);
    }
    const allowed =
      options && options.length > 0 ? options.map(String) : null;
    switch (type) {
      case 'text':
      case 'id': {
        const s = String(value);
        if (type === 'id' && s && !REF_RE.test(s) && !/^[A-Za-z0-9_.:/-]+$/.test(s)) {
          throw leonardoBadRequest(
            LeonardoErrorCode.INVALID_REF,
            `Property "${key}" must be a stable id`,
            { key, value: s },
          );
        }
        if (allowed && s && !allowed.includes(s)) {
          throw leonardoBadRequest(
            LeonardoErrorCode.INVALID_PROPERTY_VALUE,
            `Property "${key}" must be one of the allowed values`,
            { key, allowed },
          );
        }
        return s;
      }
      case 'ref': {
        const s = String(value).trim();
        if (s && !REF_RE.test(s)) {
          throw leonardoBadRequest(
            LeonardoErrorCode.INVALID_REF,
            `Property "${key}" must be a stable ref id (prefix:stem)`,
            { key, value: s },
          );
        }
        return s;
      }
      case 'url': {
        const s = String(value).trim();
        if (key === 'mondayItem' || key === undefined) {
          /* handled below for url[] */
        }
        if (s && !URL_RE.test(s)) {
          throw leonardoBadRequest(
            LeonardoErrorCode.INVALID_PROPERTY_VALUE,
            `Property "${key}" must be an http(s) URL`,
            { key, value: s },
          );
        }
        return s;
      }
      case 'url[]': {
        const arr = Array.isArray(value) ? value.map(String) : [String(value)];
        for (const item of arr) {
          const s = item.trim();
          if (!s) continue;
          if (key === 'mondayItem') {
            if (!isMondayItemUrl(s)) {
              throw leonardoBadRequest(
                LeonardoErrorCode.INVALID_MONDAY_ITEM,
                `Property "${key}" must be a Monday item URL`,
                { key, value: s },
              );
            }
          } else if (
            !URL_RE.test(s) &&
            !s.startsWith('box · ') &&
            !s.startsWith('chat · ')
          ) {
            throw leonardoBadRequest(
              LeonardoErrorCode.INVALID_PROPERTY_VALUE,
              `Property "${key}" must be http(s) URLs`,
              { key, value: s },
            );
          }
        }
        return arr.map((s) => s.trim()).filter(Boolean);
      }
      case 'date': {
        const s = String(value).trim().slice(0, 10);
        if (s && !DATE_RE.test(s)) {
          throw leonardoBadRequest(
            LeonardoErrorCode.INVALID_PROPERTY_VALUE,
            `Property "${key}" must be YYYY-MM-DD`,
            { key, value: s },
          );
        }
        return s;
      }
      case 'bool':
        if (typeof value === 'boolean') return value;
        if (value === 'true') return true;
        if (value === 'false') return false;
        throw leonardoBadRequest(
          LeonardoErrorCode.PROPERTY_TYPE_MISMATCH,
          `Property "${key}" must be boolean`,
          { key },
        );
      case 'page': {
        const s = String(value).trim();
        if (s && !UUID_RE.test(s)) {
          throw leonardoBadRequest(
            LeonardoErrorCode.INVALID_PROPERTY_VALUE,
            `Property "${key}" must be a page UUID`,
            { key, value: s },
          );
        }
        return s;
      }
      case 'ref[]': {
        const arr = Array.isArray(value) ? value.map(String) : [String(value)];
        for (const id of arr) {
          if (id && !REF_RE.test(id)) {
            throw leonardoBadRequest(
              LeonardoErrorCode.INVALID_REF,
              `Property "${key}" must be stable ref ids`,
              { key, value: id },
            );
          }
        }
        return arr;
      }
      case 'text[]':
      case 'page[]': {
        const arr = Array.isArray(value) ? value.map(String) : [String(value)];
        if (type === 'page[]') {
          for (const id of arr) {
            if (id && !UUID_RE.test(id)) {
              throw leonardoBadRequest(
                LeonardoErrorCode.INVALID_PROPERTY_VALUE,
                `Property "${key}" must be page UUIDs`,
                { key, value: id },
              );
            }
          }
        }
        if (type === 'text[]' && allowed) {
          for (const item of arr) {
            if (item && !allowed.includes(item)) {
              throw leonardoBadRequest(
                LeonardoErrorCode.INVALID_PROPERTY_VALUE,
                `Property "${key}" must be one of the allowed values`,
                { key, allowed },
              );
            }
          }
        }
        return arr;
      }
      default:
        throw leonardoBadRequest(
          LeonardoErrorCode.PROPERTY_TYPE_MISMATCH,
          `Unknown type for "${key}"`,
          { key, type },
        );
    }
  }

  private normalizeOptions(
    type: string,
    options?: string[],
    clear = false,
  ): string[] | null {
    if (clear) return null;
    if (options === undefined) return null;
    if (options.length === 0) return null;
    if (type !== 'text' && type !== 'text[]') {
      throw leonardoBadRequest(
        LeonardoErrorCode.PROPERTY_TYPE_MISMATCH,
        'options are only allowed on text and text[] property definitions',
        { type },
      );
    }
    const cleaned = [
      ...new Set(options.map((o) => String(o).trim()).filter(Boolean)),
    ];
    return cleaned.length ? cleaned : null;
  }

  private assertAdmin(user: User, workspace: Workspace) {
    const ability = this.workspaceAbility.createForUser(user, workspace);
    if (
      ability.cannot(WorkspaceCaslAction.Manage, WorkspaceCaslSubject.Settings)
    ) {
      throw leonardoForbidden(
        'FORBIDDEN',
        'Only workspace admins can manage property definitions',
      );
    }
  }

  private toDef(row: any): PropertyDefinition {
    return {
      id: row.id,
      workspaceId: row.workspaceId,
      key: row.key,
      label: row.label,
      type: row.type,
      required: !!row.required,
      sortOrder: row.sortOrder ?? 0,
      options: row.options ?? null,
    };
  }
}
