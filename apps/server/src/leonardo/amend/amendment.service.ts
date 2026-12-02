import { Injectable, NotFoundException } from '@nestjs/common';
import { Inject } from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { User } from '@docmost/db/types/entity.types';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import { AmendNoteRepo } from '@docmost/db/repos/page/amend-note.repo';
import { PageRepo } from '@docmost/db/repos/page/page.repo';
import { PageHistoryRepo } from '@docmost/db/repos/page/page-history.repo';
import { PagePermissionRepo } from '@docmost/db/repos/page/page-permission.repo';
import { PageAccessService } from '../../core/page/page-access/page-access.service';
import {
  AUDIT_SERVICE,
  IAuditService,
} from '../../integrations/audit/audit.service';
import { AuditEvent, AuditResource } from '../../common/events/audit-events';
import { hasPermission } from '../../lt4/roles/role-store';
import {
  LeonardoErrorCode,
  leonardoBadRequest,
  leonardoForbidden,
} from '../errors';
import {
  canEditHistoryReason,
  REASON_MAX,
  visibleAmendments,
} from './amend-reason';

export type AmendmentListQuery = {
  spaceId?: string;
  pageId?: string;
  userId?: string;
  from?: string;
  to?: string;
  hasReason?: boolean;
  offset?: number;
  limit?: number;
};

@Injectable()
export class AmendmentService {
  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    private readonly notes: AmendNoteRepo,
    private readonly pages: PageRepo,
    private readonly history: PageHistoryRepo,
    private readonly access: PageAccessService,
    private readonly permissions: PagePermissionRepo,
    @Inject(AUDIT_SERVICE) private readonly audit: IAuditService,
  ) {}

  async addNote(user: User, pageId: string, reason: string) {
    const text = cleanReason(reason);
    const page = await this.requirePage(pageId);
    await this.access.validateCanEdit(page, user);
    return this.notes.insert(page.id, user.id, text);
  }

  async setHistoryReason(user: User, historyId: string, reason: string) {
    const text = cleanReason(reason);
    const row = await this.history.findById(historyId);
    if (!row) throw new NotFoundException('Version not found');
    const page = await this.requirePage(row.pageId);
    await this.access.validateCanView(page, user);
    const windowStart = row.reasonSetAt ?? row.createdAt;
    const allowed = canEditHistoryReason({
      isAdmin: hasPermission(user, 'audit'),
      userId: user.id,
      contributorIds: row.contributorIds,
      lastUpdatedById: row.lastUpdatedById,
      windowStart: new Date(windowStart),
      now: new Date(),
    });
    if (!allowed) {
      throw leonardoForbidden(
        LeonardoErrorCode.REASON_WINDOW_CLOSED,
        'A contributor can set the reason within 24 hours',
        { historyId },
      );
    }
    await this.db
      .updateTable('pageHistory')
      .set({
        reason: text,
        reasonAuthorId: user.id,
        reasonSetAt: new Date(),
      })
      .where('id', '=', historyId)
      .execute();
    this.audit.log({
      event: AuditEvent.PAGE_HISTORY_REASON_SET,
      resourceType: AuditResource.PAGE,
      resourceId: page.id,
      spaceId: page.spaceId,
      changes: { after: { historyId, reason: text } },
    });
    return { id: historyId, reason: text };
  }

  async list(user: User, workspaceId: string, query: AmendmentListQuery) {
    const limit = Math.min(100, Math.max(1, query.limit ?? 25));
    const offset = Math.max(0, query.offset ?? 0);
    let rows = this.db
      .selectFrom('pageHistory')
      .select([
        'id',
        'pageId',
        'slugId',
        'title',
        'reason',
        'reasonAuthorId',
        'reasonSetAt',
        'createdAt',
        'spaceId',
        'lastUpdatedById',
      ])
      .where('workspaceId', '=', workspaceId)
      .orderBy('createdAt', 'desc')
      .limit(limit + 50)
      .offset(offset);
    if (query.spaceId) rows = rows.where('spaceId', '=', query.spaceId);
    if (query.pageId) rows = rows.where('pageId', '=', query.pageId);
    if (query.userId) {
      rows = rows.where((eb) =>
        eb.or([
          eb('reasonAuthorId', '=', query.userId),
          eb('lastUpdatedById', '=', query.userId),
        ]),
      );
    }
    if (query.from) rows = rows.where('createdAt', '>=', new Date(query.from));
    if (query.to) rows = rows.where('createdAt', '<=', new Date(query.to));
    if (query.hasReason === true) rows = rows.where('reason', 'is not', null);
    if (query.hasReason === false) rows = rows.where('reason', 'is', null);
    const found = await rows.execute();
    const allowed = new Set(
      await this.permissions.filterAccessiblePageIds({
        pageIds: [...new Set(found.map((row) => row.pageId))],
        userId: user.id,
        spaceId: query.spaceId,
      }),
    );
    return {
      items: visibleAmendments(found, allowed, limit),
      limit,
      offset,
    };
  }

  async historyForPage(user: User, pageId: string, limit = 20) {
    const page = await this.requirePage(pageId);
    await this.access.validateCanView(page, user);
    const items = await this.db
      .selectFrom('pageHistory')
      .select([
        'id',
        'createdAt',
        'reason',
        'provenance',
        'lastUpdatedById',
      ])
      .where('pageId', '=', page.id)
      .orderBy('createdAt', 'desc')
      .limit(Math.min(100, Math.max(1, limit)))
      .execute();
    return { items };
  }

  private async requirePage(pageId: string) {
    const page = await this.pages.findById(pageId);
    if (!page) throw new NotFoundException('Page not found');
    return page;
  }
}

function cleanReason(reason: string): string {
  const text = reason?.trim() ?? '';
  if (!text || text.length > REASON_MAX) {
    throw leonardoBadRequest(
      LeonardoErrorCode.REASON_REQUIRED,
      'A reason is one line, at most 200 characters',
    );
  }
  return text;
}
