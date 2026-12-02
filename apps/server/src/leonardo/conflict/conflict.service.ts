// Opening a conflict records both pages. Closing one needs a person.
import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { InjectKysely } from 'nestjs-kysely';
import { sql } from 'kysely';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import { User } from '@docmost/db/types/entity.types';
import { PageRepo } from '@docmost/db/repos/page/page.repo';
import { PageHistoryRepo } from '@docmost/db/repos/page/page-history.repo';
import { PageAccessService } from '../../core/page/page-access/page-access.service';
import { AUDIT_SERVICE, IAuditService } from '../../integrations/audit/audit.service';
import { AuditEvent, AuditResource } from '../../common/events/audit-events';
import { LeonardoErrorCode, leonardoBadRequest } from '../errors';
import { OwnerService } from '../current/owner.service';
import {
  asIdList,
  contradictTargets,
  isOpenConflict,
  planResolve,
  Props,
  samePair,
  sectioId,
} from './conflict-rules';

type PageRow = {
  id: string;
  title: string | null;
  slugId: string;
  spaceId: string;
  workspaceId: string;
  properties: Props | null;
  spaceSlug?: string;
};

@Injectable()
export class ConflictService {
  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    private readonly pages: PageRepo,
    private readonly history: PageHistoryRepo,
    private readonly access: PageAccessService,
    private readonly owners: OwnerService,
    private readonly moduleRef: ModuleRef,
    @Inject(AUDIT_SERVICE) private readonly audit: IAuditService,
  ) {}

  async prepare(user: User, page: { spaceId: string; workspaceId: string }, selfId: string, contradicts: string[]) {
    if (!selfId) {
      throw leonardoBadRequest(
        LeonardoErrorCode.UNRESOLVED_TARGET,
        'The page needs a stable id before it can contradict another page.',
      );
    }
    const { targets, self } = contradictTargets(selfId, contradicts);
    if (self) {
      throw leonardoBadRequest(
        LeonardoErrorCode.CYCLE,
        'A page cannot contradict itself.',
      );
    }
    for (const targetId of targets) {
      await this.findBySectio(page.workspaceId, targetId);
    }
    const hub = await this.hubPage(page.spaceId);
    await this.access.validateCanEdit(hub, user);
  }

  async openDeclared(user: User, page: PageRow, contradicts: string[]) {
    const selfId = sectioId(page.properties);
    const { targets, self } = contradictTargets(selfId, contradicts);
    if (self) {
      throw leonardoBadRequest(
        LeonardoErrorCode.CYCLE,
        'A page cannot contradict itself.',
      );
    }
    const hub = await this.hubPage(page.spaceId);
    const opened = [];
    for (const targetId of targets) {
      const existing = await this.findOpenPair(page.workspaceId, selfId, targetId);
      if (existing) {
        opened.push(existing);
        continue;
      }
      opened.push(await this.createConflict(user, page, hub, selfId, targetId));
    }
    return opened;
  }

  async forPage(user: User, pageId: string) {
    const page = await this.readable(user, pageId);
    const id = sectioId(propsOf(page));
    const rows = id ? await this.conflictRows(page.workspaceId) : [];
    const conflicts = [];
    for (const row of rows) {
      if (!asIdList(propsOf(row).between).includes(id)) continue;
      if (!(await this.canView(user, row))) continue;
      conflicts.push(this.brief(row));
    }
    return {
      pageId,
      conflicts,
      isOpenConflict: isOpenConflict(propsOf(page)),
    };
  }

  async list(user: User, spaceId: string, includeResolved: boolean) {
    const rows = (await this.conflictRows(user.workspaceId)).filter(
      (row) => row.spaceId === spaceId,
    );
    const items = [];
    for (const row of rows) {
      const props = propsOf(row);
      if (!includeResolved && !isOpenConflict(props)) continue;
      if (!(await this.canView(user, row))) continue;
      items.push(this.brief(row));
    }
    return { items };
  }

  async resolve(
    user: User,
    pageId: string,
    opts: { reason?: string; requestedBy?: string; request?: string; viaAgent: boolean },
  ) {
    const page = await this.pages.findById(pageId);
    if (!page || page.deletedAt) throw new NotFoundException('Page not found');
    await this.access.validateCanEdit(page, user);
    const props = propsOf(page);
    const planned = planResolve({
      open: isOpenConflict(props),
      viaAgent: opts.viaAgent,
      requestedBy: opts.requestedBy,
      request: opts.request,
      reason: opts.reason,
    });
    const resolvedBy = opts.viaAgent
      ? await this.personId(page.workspaceId, planned.requestedBy)
      : user.id;
    const today = new Date().toISOString().slice(0, 10);
    const next = { ...props, resolvedOn: today, resolvedBy };
    await this.db
      .updateTable('pages')
      .set({ properties: next as any, updatedAt: new Date(), lastUpdatedById: user.id } as any)
      .where('id', '=', page.id)
      .execute();
    const fresh = await this.pages.findById(page.id, { includeContent: true });
    if (fresh) {
      await this.history.saveHistory(fresh, {
        contributorIds: [user.id],
        reason: planned.reason,
        reasonAuthorId: resolvedBy,
      });
    }
    this.audit.log({
      event: AuditEvent.PAGE_CONFLICT_RESOLVED,
      resourceType: AuditResource.PAGE,
      resourceId: page.id,
      spaceId: page.spaceId,
      changes: {
        after: {
          resolvedOn: today,
          resolvedBy,
          requestedBy: opts.viaAgent ? planned.requestedBy : undefined,
          request: opts.viaAgent ? planned.request : undefined,
        },
      },
    });
    return { pageId: page.id, resolvedOn: today, resolvedBy };
  }

  private async createConflict(
    user: User,
    page: PageRow,
    hub: any,
    selfId: string,
    targetId: string,
  ) {
    const target = await this.findBySectio(page.workspaceId, targetId);
    let targetTitle = targetId;
    if (await this.canView(user, target)) {
      targetTitle = target.title || targetId;
    } else {
      targetTitle = 'restricted page';
    }
    const owner = await this.owners.getOwner(user, page.id);
    const title = `Conflict: ${trimTitle(page.title)} and ${trimTitle(targetTitle)}`;
    const { PageService } = await import('../../core/page/services/page.service');
    const creator = this.moduleRef.get(PageService, { strict: false });
    const created = await creator.create(user.id, page.workspaceId, {
      title,
      spaceId: page.spaceId,
      parentPageId: hub.id,
      content:
        'These two pages disagree. This page records that. It does not say which one is right.',
      format: 'markdown',
    });
    const hubId = sectioId(propsOf(hub));
    const properties: Props = {
      id: `conflict:${created.id.slice(0, 8)}`,
      type: 'Reference',
      title,
      between: [selfId, targetId].sort(),
      detectedBy: 'declared',
    };
    if (owner.owner) properties.owner = owner.owner;
    if (hubId) properties.isPartOf = hubId;
    await this.db
      .updateTable('pages')
      .set({ properties: properties as any, updatedAt: new Date() } as any)
      .where('id', '=', created.id)
      .execute();
    this.audit.log({
      event: AuditEvent.PAGE_CONFLICT_OPENED,
      resourceType: AuditResource.PAGE,
      resourceId: created.id,
      spaceId: page.spaceId,
      changes: { after: { between: properties.between, detectedBy: 'declared' } },
    });
    return {
      id: created.id,
      title,
      slugId: created.slugId,
      spaceId: page.spaceId,
      between: properties.between,
      detectedBy: 'declared',
    };
  }

  private async hubPage(spaceId: string) {
    const rows = await this.db
      .selectFrom('pages')
      .select(['id', 'properties'])
      .where('spaceId', '=', spaceId)
      .where('deletedAt', 'is', null)
      .where(
        sql<boolean>`properties->>'id' = 'hub:conflicts' OR (lower(title) = 'conflicts' AND properties->>'type' = 'Hub')`,
      )
      .execute();
    const named = rows.find((row) => sectioId(propsOf(row)) === 'hub:conflicts');
    const picked = named ?? rows[0];
    const hub = picked ? await this.pages.findById(picked.id) : undefined;
    if (!hub || hub.deletedAt) {
      throw leonardoBadRequest(
        LeonardoErrorCode.CONFLICTS_HUB_MISSING,
        'This space has no Conflicts hub. A person creates that hub once. The write does not create it.',
      );
    }
    return hub;
  }

  private async findOpenPair(workspaceId: string, left: string, right: string) {
    const rows = await this.conflictRows(workspaceId);
    return rows.find(
      (row) => isOpenConflict(propsOf(row)) && samePair(propsOf(row).between, left, right),
    );
  }

  private async conflictRows(workspaceId: string): Promise<PageRow[]> {
    return this.db
      .selectFrom('pages')
      .innerJoin('spaces', 'spaces.id', 'pages.spaceId')
      .select([
        'pages.id',
        'pages.title',
        'pages.slugId',
        'pages.spaceId',
        'pages.workspaceId',
        'pages.properties',
        'spaces.slug as spaceSlug',
      ])
      .where('pages.workspaceId', '=', workspaceId)
      .where('pages.deletedAt', 'is', null)
      .where(sql`coalesce(pages.properties->>'detectedBy', '')`, '<>', '')
      .limit(500)
      .execute() as Promise<PageRow[]>;
  }

  private async findBySectio(workspaceId: string, id: string): Promise<PageRow> {
    const rows = (await this.db
      .selectFrom('pages')
      .select(['id', 'title', 'slugId', 'spaceId', 'workspaceId', 'properties'])
      .where('workspaceId', '=', workspaceId)
      .where('deletedAt', 'is', null)
      .where(sql`properties->>'id'`, '=', id)
      .limit(2)
      .execute()) as PageRow[];
    if (rows.length === 0) {
      throw leonardoBadRequest(
        LeonardoErrorCode.UNRESOLVED_TARGET,
        'The contradicted page does not exist.',
        { id },
      );
    }
    if (rows.length > 1) {
      throw leonardoBadRequest(
        LeonardoErrorCode.AMBIGUOUS_MATCH,
        'More than one page has that id.',
        { id },
      );
    }
    return rows[0];
  }

  private async personId(workspaceId: string, idOrEmail: string): Promise<string> {
    const looksLikeUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idOrEmail);
    if (looksLikeUuid) {
      const byId = await this.db
        .selectFrom('users')
        .select('id')
        .where('workspaceId', '=', workspaceId)
        .where('deletedAt', 'is', null)
        .where('id', '=', idOrEmail)
        .executeTakeFirst();
      if (byId) return byId.id;
    }
    const byEmail = await this.db
      .selectFrom('users')
      .select('id')
      .where('workspaceId', '=', workspaceId)
      .where('deletedAt', 'is', null)
      .where('email', '=', idOrEmail.toLowerCase())
      .executeTakeFirst();
    if (!byEmail) {
      throw leonardoBadRequest(
        LeonardoErrorCode.CONFLICT_REQUEST_REQUIRED,
        'requested_by must be a workspace member id or email.',
        { requested_by: idOrEmail },
      );
    }
    return byEmail.id;
  }

  private async readable(user: User, pageId: string) {
    const page = await this.pages.findById(pageId);
    if (!page || page.deletedAt) throw new NotFoundException('Page not found');
    await this.access.validateCanView(page, user);
    return page;
  }

  private async canView(user: User, page: { id: string }): Promise<boolean> {
    try {
      const full = await this.pages.findById(page.id);
      if (!full) return false;
      await this.access.validateCanView(full, user);
      return true;
    } catch {
      return false;
    }
  }

  private brief(row: any) {
    const props = propsOf(row);
    return {
      id: row.id,
      title: row.title,
      slugId: row.slugId,
      spaceId: row.spaceId,
      spaceSlug: row.spaceSlug,
      between: asIdList(props.between),
      detectedBy: props.detectedBy ?? null,
      resolvedOn: props.resolvedOn ?? null,
      owner: props.owner ?? null,
    };
  }
}

function propsOf(row: { properties?: unknown }): Props {
  return (row.properties ?? {}) as Props;
}

function trimTitle(title: string | null | undefined): string {
  const text = (title ?? '').trim() || 'Untitled';
  return text.length > 80 ? `${text.slice(0, 77)}...` : text;
}
