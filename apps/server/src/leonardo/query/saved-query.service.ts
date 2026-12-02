import { Injectable } from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { randomUUID } from 'node:crypto';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import { User, Workspace } from '@docmost/db/types/entity.types';
import { SearchService } from '../../core/search/search.service';
import { PropertyService } from '../properties/property.service';
import { PropertyClause } from '../properties/property-filter.types';
import { buildPropertyFilterExpressions } from '../properties/property-filter.builder';
import {
  LeonardoErrorCode,
  leonardoBadRequest,
  leonardoForbidden,
} from '../errors';
import { QuerySort } from './browse-sort';
import {
  canEditSavedQuery,
  canReadSavedQuery,
  SavedQueryRow,
  SavedQueryVisibility,
} from './saved-query.policy';

export type QueryRequest = {
  spaceId?: string;
  filters?: PropertyClause[];
  sort?: QuerySort;
  columns?: string[];
  limit?: number;
  offset?: number;
  includeSuperseded?: boolean;
  includeEnded?: boolean;
  kinds?: Array<'page' | 'decision' | 'log'>;
  scopes?: Array<'own' | 'learned'>;
};

@Injectable()
export class SavedQueryService {
  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    private readonly search: SearchService,
    private readonly properties: PropertyService,
  ) {}

  async query(user: User, workspace: Workspace, req: QueryRequest) {
    await this.assertFilters(workspace.id, req.filters);
    const limit = clampLimit(req.limit);
    const offset = Math.max(0, req.offset ?? 0);
    const found = await this.search.searchPage(
      {
        query: '',
        spaceId: req.spaceId,
        filters: req.filters,
        sort: req.sort,
        limit,
        offset,
        includeSuperseded: req.includeSuperseded,
        includeEnded: req.includeEnded,
        kinds: req.kinds,
        scopes: req.scopes,
      },
      { userId: user.id, workspaceId: workspace.id },
    );
    const items = await this.attachColumns(
      found.items ?? [],
      req.columns,
    );
    return { items, limit, offset };
  }

  async create(
    user: User,
    workspace: Workspace,
    input: {
      name: string;
      spaceId?: string | null;
      filters?: PropertyClause[];
      sort?: QuerySort | null;
      columns?: string[] | null;
      visibility?: SavedQueryVisibility;
    },
  ) {
    const name = cleanName(input.name);
    const visibility = input.visibility ?? 'private';
    if (visibility !== 'private' && visibility !== 'space') {
      throw leonardoBadRequest(
        LeonardoErrorCode.INVALID_FILTER_VALUE,
        'visibility must be private or space',
        { visibility },
      );
    }
    await this.assertFilters(workspace.id, input.filters);
    if (input.spaceId) await this.assertSpaceMember(user.id, input.spaceId);
    const id = randomUUID();
    const now = new Date();
    await this.db
      .insertInto('savedQueries')
      .values({
        id,
        workspaceId: workspace.id,
        spaceId: input.spaceId ?? null,
        name,
        filters: (input.filters ?? []) as any,
        sort: (input.sort ?? null) as any,
        columns: input.columns ?? null,
        ownerId: user.id,
        visibility,
        createdAt: now,
        updatedAt: now,
      } as any)
      .execute();
    return this.getOwned(workspace.id, id);
  }

  async update(
    user: User,
    workspace: Workspace,
    id: string,
    patch: {
      name?: string;
      filters?: PropertyClause[];
      sort?: QuerySort | null;
      columns?: string[] | null;
      visibility?: SavedQueryVisibility;
      spaceId?: string | null;
    },
  ) {
    const row = await this.requireRow(workspace.id, id);
    this.assertEdit(row, user.id);
    if (patch.filters) await this.assertFilters(workspace.id, patch.filters);
    if (patch.spaceId) await this.assertSpaceMember(user.id, patch.spaceId);
    const next: Record<string, unknown> = { updatedAt: new Date() };
    if (patch.name !== undefined) next.name = cleanName(patch.name);
    if (patch.filters !== undefined) next.filters = patch.filters;
    if (patch.sort !== undefined) next.sort = patch.sort;
    if (patch.columns !== undefined) next.columns = patch.columns;
    if (patch.visibility !== undefined) next.visibility = patch.visibility;
    if (patch.spaceId !== undefined) next.spaceId = patch.spaceId;
    await this.db
      .updateTable('savedQueries')
      .set(next as any)
      .where('id', '=', id)
      .where('workspaceId', '=', workspace.id)
      .execute();
    return this.getOwned(workspace.id, id);
  }

  async remove(user: User, workspace: Workspace, id: string) {
    const row = await this.requireRow(workspace.id, id);
    this.assertEdit(row, user.id);
    await this.db
      .deleteFrom('savedQueries')
      .where('id', '=', id)
      .where('workspaceId', '=', workspace.id)
      .execute();
    return { id };
  }

  async list(user: User, workspace: Workspace) {
    const spaces = await this.memberSpaces(user.id);
    const rows = await this.db
      .selectFrom('savedQueries')
      .selectAll()
      .where('workspaceId', '=', workspace.id)
      .execute();
    return {
      items: (rows as SavedQueryRow[]).filter((row) =>
        canReadSavedQuery(row, user.id, spaces),
      ),
    };
  }

  async run(user: User, workspace: Workspace, id: string, limit?: number, offset?: number) {
    const row = await this.requireRow(workspace.id, id);
    const spaces = await this.memberSpaces(user.id);
    if (!canReadSavedQuery(row, user.id, spaces)) {
      throw leonardoForbidden(
        LeonardoErrorCode.SAVED_QUERY_FORBIDDEN,
        'You cannot run this saved query',
        { id },
      );
    }
    return this.query(user, workspace, {
      spaceId: row.spaceId ?? undefined,
      filters: (row.filters ?? []) as PropertyClause[],
      sort: (row.sort ?? undefined) as QuerySort | undefined,
      columns: row.columns ?? undefined,
      limit,
      offset,
    });
  }

  private async assertFilters(
    workspaceId: string,
    filters: PropertyClause[] | undefined,
  ) {
    if (!filters?.length) return;
    const definitions = await this.properties.listDefinitions(workspaceId);
    buildPropertyFilterExpressions(filters, definitions);
  }

  private async requireRow(workspaceId: string, id: string): Promise<SavedQueryRow> {
    const row = await this.db
      .selectFrom('savedQueries')
      .selectAll()
      .where('id', '=', id)
      .where('workspaceId', '=', workspaceId)
      .executeTakeFirst();
    if (!row) {
      throw leonardoBadRequest(
        LeonardoErrorCode.SAVED_QUERY_NOT_FOUND,
        'Saved query not found',
        { id },
      );
    }
    return row as SavedQueryRow;
  }

  private assertEdit(row: SavedQueryRow, userId: string) {
    if (!canEditSavedQuery(row, userId)) {
      throw leonardoForbidden(
        LeonardoErrorCode.SAVED_QUERY_FORBIDDEN,
        'Only the owner can change this saved query',
        { id: row.id },
      );
    }
  }

  private async getOwned(workspaceId: string, id: string) {
    return this.requireRow(workspaceId, id);
  }

  private async memberSpaces(userId: string): Promise<Set<string>> {
    const rows = await this.db
      .selectFrom('spaceMembers')
      .select('spaceId')
      .where('userId', '=', userId)
      .execute();
    return new Set(rows.map((r) => r.spaceId));
  }

  private async assertSpaceMember(userId: string, spaceId: string) {
    const spaces = await this.memberSpaces(userId);
    if (!spaces.has(spaceId)) {
      throw leonardoForbidden(
        LeonardoErrorCode.SAVED_QUERY_FORBIDDEN,
        'You are not a member of that space',
        { spaceId },
      );
    }
  }

  private async attachColumns(items: any[], columns?: string[]) {
    if (!columns?.length || items.length === 0) return items;
    const ids = items.map((item) => item.id);
    const rows = await this.db
      .selectFrom('pages')
      .select(['id', 'properties'])
      .where('id', 'in', ids)
      .execute();
    const byId = new Map(rows.map((row) => [row.id, row.properties ?? {}]));
    return items.map((item) => {
      const props = (byId.get(item.id) ?? {}) as Record<string, unknown>;
      const picked: Record<string, unknown> = {};
      for (const key of columns) picked[key] = props[key] ?? null;
      return { ...item, columns: picked };
    });
  }
}

function cleanName(name: string): string {
  const trimmed = name?.trim() ?? '';
  if (!trimmed || trimmed.length > 200) {
    throw leonardoBadRequest(
      LeonardoErrorCode.INVALID_FILTER_VALUE,
      'A saved query needs a name of 1 to 200 characters',
      {},
    );
  }
  return trimmed;
}

function clampLimit(limit: number | undefined): number {
  if (!limit || limit < 1) return 25;
  return Math.min(100, limit);
}
