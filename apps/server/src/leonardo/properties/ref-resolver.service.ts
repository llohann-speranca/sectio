// Resolve Sectio stable ids (properties.id) to Docmost pages.
import { Injectable } from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { sql } from 'kysely';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import {
  LeonardoErrorCode,
  leonardoBadRequest,
} from '../errors';

export type ResolvedRef = {
  id: string;
  pageId: string;
  spaceId: string;
  title: string | null;
  slugId: string;
  properties: Record<string, unknown>;
};

@Injectable()
export class RefResolverService {
  constructor(@InjectKysely() private readonly db: KyselyDB) {}

  async findBySectioId(
    workspaceId: string,
    sectioId: string,
  ): Promise<ResolvedRef | null> {
    const row = await this.db
      .selectFrom('pages')
      .select(['id', 'spaceId', 'title', 'slugId', 'properties'])
      .where('workspaceId', '=', workspaceId)
      .where('deletedAt', 'is', null)
      .where(sql`properties->>'id'`, '=', sectioId)
      .executeTakeFirst();
    if (!row) return null;
    return {
      id: sectioId,
      pageId: row.id,
      spaceId: row.spaceId,
      title: row.title,
      slugId: row.slugId,
      properties: ((row as any).properties ?? {}) as Record<string, unknown>,
    };
  }

  async assertExists(
    workspaceId: string,
    sectioId: string,
    key: string,
  ): Promise<ResolvedRef> {
    const hit = await this.findBySectioId(workspaceId, sectioId);
    if (!hit) {
      throw leonardoBadRequest(
        LeonardoErrorCode.UNRESOLVED_TARGET,
        `Target "${sectioId}" for "${key}" does not exist`,
        { key, id: sectioId },
      );
    }
    return hit;
  }

  /**
   * Walk isPartOf chain; refuse loops and chains that never reach a hub
   * (a page with no isPartOf).
   */
  async assertIsPartOfChain(
    workspaceId: string,
    pageSectioId: string | undefined,
    isPartOf: string,
  ): Promise<void> {
    const seen = new Set<string>();
    if (pageSectioId) seen.add(pageSectioId);
    let current = isPartOf;
    for (let depth = 0; depth < 64; depth += 1) {
      if (seen.has(current)) {
        throw leonardoBadRequest(
          LeonardoErrorCode.CYCLE,
          'isPartOf chain loops',
          { id: current },
        );
      }
      seen.add(current);
      const page = await this.findBySectioId(workspaceId, current);
      if (!page) {
        throw leonardoBadRequest(
          LeonardoErrorCode.UNRESOLVED_TARGET,
          `isPartOf target "${current}" does not exist`,
          { key: 'isPartOf', id: current },
        );
      }
      const parent = page.properties?.isPartOf;
      if (!parent || typeof parent !== 'string' || !parent.trim()) {
        return; // top hub
      }
      current = parent.trim();
    }
    throw leonardoBadRequest(
      LeonardoErrorCode.CYCLE,
      'isPartOf chain too deep or does not end at a hub',
      { id: isPartOf },
    );
  }
}
