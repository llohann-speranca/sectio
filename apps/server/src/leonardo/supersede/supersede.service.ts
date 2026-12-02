// One transaction writes both sides of a supersede link.
import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { sql } from 'kysely';
import { KyselyDB, KyselyTransaction } from '@docmost/db/types/kysely.types';
import { User } from '@docmost/db/types/entity.types';
import { PageRepo } from '@docmost/db/repos/page/page.repo';
import { PageHistoryRepo } from '@docmost/db/repos/page/page-history.repo';
import { PageAccessService } from '../../core/page/page-access/page-access.service';
import { executeTx } from '../../database/utils';
import {
  AUDIT_SERVICE,
  IAuditService,
} from '../../integrations/audit/audit.service';
import { AuditEvent, AuditResource } from '../../common/events/audit-events';
import {
  LeonardoErrorCode,
  leonardoBadRequest,
} from '../errors';
import {
  asIdList,
  ChainPage,
  dateOf,
  maskChain,
  orderChain,
  planSupersede,
  planUnsupersede,
  Props,
} from './supersede-rules';

const LOCK_FIELDS = [
  'id',
  'slugId',
  'title',
  'content',
  'icon',
  'coverPhoto',
  'parentPageId',
  'creatorId',
  'lastUpdatedById',
  'spaceId',
  'workspaceId',
  'deletedAt',
  'properties',
] as const;

@Injectable()
export class SupersedeService {
  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    private readonly pageRepo: PageRepo,
    private readonly history: PageHistoryRepo,
    private readonly access: PageAccessService,
    @Inject(AUDIT_SERVICE) private readonly audit: IAuditService,
  ) {}

  async supersede(
    user: User,
    workspaceId: string,
    oldPageId: string,
    newPageId: string,
    reason: string,
  ) {
    const text = cleanReason(reason);
    await this.assertBothEditable(user, oldPageId, newPageId);
    const today = new Date().toISOString().slice(0, 10);
    return executeTx(this.db, async (trx) => {
      const locked = await this.lockPair(trx, workspaceId, [oldPageId, newPageId]);
      const oldRow = locked.get(oldPageId);
      const newRow = locked.get(newPageId);
      if (!oldRow || !newRow) {
        throw leonardoBadRequest(
          LeonardoErrorCode.UNRESOLVED_TARGET,
          'The successor page does not exist',
        );
      }
      const graph = await this.loadSupersedesGraph(
        trx,
        workspaceId,
        asIdList(propsOf(oldRow).id)[0] ?? '',
      );
      const written = planSupersede({
        oldPage: snap(oldRow),
        newPage: snap(newRow),
        today,
        supersedesOf: (id) => graph.get(id) ?? [],
      });
      await this.writePair(trx, user, oldRow, newRow, written.oldProps, written.newProps, text);
      this.audit.log({
        event: AuditEvent.PAGE_SUPERSEDED,
        resourceType: AuditResource.PAGE,
        resourceId: oldRow.id,
        spaceId: oldRow.spaceId,
        metadata: {
          newPageId: newRow.id,
          reason: text,
          apiKeyId: apiKeyId(user),
        },
      });
      return {
        oldPageId: oldRow.id,
        newPageId: newRow.id,
        endDate: written.endDate,
      };
    });
  }

  async unsupersede(user: User, workspaceId: string, oldPageId: string, reason: string) {
    const text = cleanReason(reason);
    const old = await this.requirePage(oldPageId);
    await this.access.validateCanEdit(old, user);
    const successorId = asIdList(propsOf(old).supersededBy)[0] ?? '';
    const successor = successorId
      ? await this.findBySectioId(workspaceId, successorId)
      : null;
    if (successor) await this.access.validateCanEdit(successor, user);
    return executeTx(this.db, async (trx) => {
      const ids = [old.id, successor?.id].filter((id): id is string => !!id);
      const locked = await this.lockPair(trx, workspaceId, ids);
      const oldRow = locked.get(old.id);
      if (!oldRow) throw new NotFoundException('Page not found');
      const successorSectio = asIdList(propsOf(oldRow).supersededBy)[0] ?? '';
      const successorRow = successorSectio
        ? await this.findBySectioId(workspaceId, successorSectio, trx)
        : null;
      const written = planUnsupersede(
        propsOf(oldRow),
        successorRow ? propsOf(successorRow) : null,
      );
      if (!successorRow) {
        throw leonardoBadRequest(
          LeonardoErrorCode.UNRESOLVED_TARGET,
          'The successor page does not exist',
        );
      }
      await this.writePair(
        trx,
        user,
        oldRow,
        successorRow,
        written.oldProps,
        written.newProps,
        text,
      );
      this.audit.log({
        event: AuditEvent.PAGE_UNSUPERSEDED,
        resourceType: AuditResource.PAGE,
        resourceId: oldRow.id,
        spaceId: oldRow.spaceId,
        metadata: {
          newPageId: successorRow.id,
          reason: text,
          apiKeyId: apiKeyId(user),
        },
      });
      return { oldPageId: oldRow.id, newPageId: successorRow.id };
    });
  }

  async chain(user: User, pageId: string) {
    const start = await this.requirePage(pageId);
    await this.access.validateCanView(start, user);
    const startId = asIdList(propsOf(start).id)[0] ?? '';
    if (!startId) return { items: [] };
    const loaded = new Map<string, ChainPage>();
    await this.collect(user, start.workspaceId, start, loaded);
    let cursorId = asIdList(propsOf(start).supersededBy)[0] ?? '';
    const seen = new Set<string>([startId]);
    while (cursorId && !seen.has(cursorId)) {
      seen.add(cursorId);
      const row = await this.findBySectioId(start.workspaceId, cursorId);
      if (!row) break;
      await this.collect(user, start.workspaceId, row, loaded);
      cursorId = asIdList(propsOf(row).supersededBy)[0] ?? '';
    }
    let olderId = asIdList(propsOf(start).supersedes)[0] ?? '';
    while (olderId && !seen.has(olderId)) {
      seen.add(olderId);
      const row = await this.findBySectioId(start.workspaceId, olderId);
      if (!row) break;
      await this.collect(user, start.workspaceId, row, loaded);
      olderId = asIdList(propsOf(row).supersedes)[0] ?? '';
    }
    return { items: maskChain(orderChain(startId, [...loaded.values()])) };
  }

  private async collect(
    user: User,
    workspaceId: string,
    row: any,
    into: Map<string, ChainPage>,
  ) {
    const sectioId = asIdList(propsOf(row).id)[0] ?? '';
    if (!sectioId || into.has(sectioId)) return;
    let canView = true;
    try {
      await this.access.validateCanView(row, user);
    } catch {
      canView = false;
    }
    if (row.workspaceId && row.workspaceId !== workspaceId) canView = false;
    into.set(sectioId, {
      pageId: row.id,
      sectioId,
      title: row.title ?? '',
      canView,
      supersededBy: asIdList(propsOf(row).supersededBy)[0],
      supersedes: asIdList(propsOf(row).supersedes),
      endedOn: dateOf(propsOf(row).actualEndDate) || undefined,
    });
  }

  private async assertBothEditable(user: User, oldPageId: string, newPageId: string) {
    const oldPage = await this.requirePage(oldPageId);
    const newPage = await this.requirePage(newPageId);
    await this.access.validateCanEdit(oldPage, user);
    await this.access.validateCanEdit(newPage, user);
  }

  private async requirePage(pageId: string) {
    const page = await this.pageRepo.findById(pageId, { includeContent: true } as any);
    if (!page || page.deletedAt) throw new NotFoundException('Page not found');
    return page;
  }

  private async lockPair(trx: KyselyTransaction, workspaceId: string, ids: string[]) {
    const unique = [...new Set(ids)].sort();
    const rows = await trx
      .selectFrom('pages')
      .select(LOCK_FIELDS as any)
      .where('workspaceId', '=', workspaceId)
      .where('id', 'in', unique)
      .where('deletedAt', 'is', null)
      .orderBy('id', 'asc')
      .forUpdate()
      .execute();
    return new Map(rows.map((row: any) => [row.id as string, row]));
  }

  private async loadSupersedesGraph(
    trx: KyselyTransaction,
    workspaceId: string,
    startId: string,
  ): Promise<Map<string, string[]>> {
    const graph = new Map<string, string[]>();
    const stack = [startId];
    const seen = new Set<string>();
    let guard = 0;
    while (stack.length > 0 && guard < 64) {
      const id = stack.pop() as string;
      if (!id || seen.has(id)) continue;
      seen.add(id);
      guard += 1;
      const row = await this.findBySectioId(workspaceId, id, trx);
      const next = asIdList(propsOf(row).supersedes);
      graph.set(id, next);
      stack.push(...next);
    }
    return graph;
  }

  private async findBySectioId(
    workspaceId: string,
    sectioId: string,
    trx?: KyselyTransaction,
  ): Promise<any> {
    const db = trx ?? this.db;
    return db
      .selectFrom('pages')
      .select(LOCK_FIELDS as any)
      .where('workspaceId', '=', workspaceId)
      .where('deletedAt', 'is', null)
      .where(sql`properties->>'id'`, '=', sectioId)
      .executeTakeFirst();
  }

  private async writePair(
    trx: KyselyTransaction,
    user: User,
    oldRow: any,
    newRow: any,
    oldProps: Props,
    newProps: Props,
    reason: string,
  ) {
    const now = new Date();
    await trx
      .updateTable('pages')
      .set({ properties: oldProps, updatedAt: now, lastUpdatedById: user.id } as any)
      .where('id', '=', oldRow.id)
      .execute();
    await trx
      .updateTable('pages')
      .set({ properties: newProps, updatedAt: now, lastUpdatedById: user.id } as any)
      .where('id', '=', newRow.id)
      .execute();
    await this.history.saveHistory(
      { ...oldRow, properties: oldProps, lastUpdatedById: user.id },
      { contributorIds: [user.id], reason, reasonAuthorId: user.id, trx },
    );
    await this.history.saveHistory(
      { ...newRow, properties: newProps, lastUpdatedById: user.id },
      { contributorIds: [user.id], reason, reasonAuthorId: user.id, trx },
    );
  }
}

function propsOf(row: any): Props {
  return (row?.properties ?? {}) as Props;
}

function snap(row: any) {
  return { parentPageId: row.parentPageId ?? null, properties: propsOf(row) };
}

function cleanReason(reason: string): string {
  const text = (reason ?? '').trim();
  if (!text) {
    throw leonardoBadRequest(
      LeonardoErrorCode.REASON_REQUIRED,
      'A supersede needs a reason',
    );
  }
  if (text.length > 200) {
    throw leonardoBadRequest(
      LeonardoErrorCode.REASON_REQUIRED,
      'A reason is at most 200 characters',
    );
  }
  return text;
}

function apiKeyId(user: User): string | null {
  return (user as { apiKey?: { id?: string } }).apiKey?.id ?? null;
}
