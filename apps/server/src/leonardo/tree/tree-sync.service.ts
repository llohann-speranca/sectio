// Keep Docmost parentPageId aligned with Sectio isPartOf (Package 3).
import { Injectable } from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import { sql } from 'kysely';
import {
  LeonardoErrorCode,
  leonardoBadRequest,
} from '../errors';
import {
  isRootClass,
  canonicalType,
  ONTOLOGY_GLOSSARY_ID,
} from '../ontology/ontology';
import { RefResolverService } from '../properties/ref-resolver.service';

export type TreeNode = {
  id: string;
  pageId: string;
  title: string | null;
  type: string;
  children: TreeNode[];
};

@Injectable()
export class TreeSyncService {
  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    private readonly refs: RefResolverService,
  ) {}

  /**
   * Resolve the Docmost parent from isPartOf. Roots must be Hub.
   * Returns parent page UUID or null for a Hub root.
   */
  async resolveParentPageId(
    workspaceId: string,
    spaceId: string,
    type: string,
    isPartOf: unknown,
    opts?: { pageSectioId?: string },
  ): Promise<string | null> {
    const parentId =
      typeof isPartOf === 'string' && isPartOf.trim() ? isPartOf.trim() : null;
    const klass = canonicalType(type || 'Reference');

    if (!parentId) {
      if (!isRootClass(klass)) {
        throw leonardoBadRequest(
          LeonardoErrorCode.ROOT_NOT_HUB,
          `Only a Hub may be a root; ${klass} needs isPartOf`,
          {
            type: klass,
            glossary: ONTOLOGY_GLOSSARY_ID,
          },
        );
      }
      return null;
    }

    const parent = await this.refs.findBySectioId(workspaceId, parentId);
    if (!parent) {
      const suggestions = await this.suggestParents(workspaceId, spaceId, parentId);
      throw leonardoBadRequest(
        LeonardoErrorCode.MISSING_PARENT,
        `isPartOf target "${parentId}" does not exist`,
        {
          id: parentId,
          suggestions,
          glossary: ONTOLOGY_GLOSSARY_ID,
        },
      );
    }
    if (parent.spaceId !== spaceId) {
      const parentType = canonicalType(
        String(parent.properties?.type ?? ''),
      );
      // A Hub may name a Hub in another space (Data Lab roots → General
      // hub:data-lab). The sidebar parent stays in this space: the Hub
      // remains a root here, and isPartOf is only the property.
      if (isRootClass(klass) && isRootClass(parentType)) {
        return null;
      }
      throw leonardoBadRequest(
        LeonardoErrorCode.CROSS_SPACE_PARENT,
        'isPartOf must stay inside the same space',
        {
          id: parentId,
          parentSpaceId: parent.spaceId,
          spaceId,
          glossary: ONTOLOGY_GLOSSARY_ID,
        },
      );
    }
    if (opts?.pageSectioId && opts.pageSectioId === parentId) {
      throw leonardoBadRequest(
        LeonardoErrorCode.CYCLE,
        'A page cannot be isPartOf itself',
        { id: parentId },
      );
    }
    return parent.pageId;
  }

  /** After a sidebar move, set isPartOf from the new Docmost parent. */
  async setIsPartOfFromParent(
    pageId: string,
    parentPageId: string | null,
  ): Promise<void> {
    const page = await this.db
      .selectFrom('pages')
      .select(['id', 'properties', 'workspaceId', 'spaceId'])
      .where('id', '=', pageId)
      .executeTakeFirst();
    if (!page) return;
    const props = { ...((page.properties as any) ?? {}) };
    if (!parentPageId) {
      const type = canonicalType(String(props.type ?? ''));
      if (props.type && !isRootClass(type)) {
        throw leonardoBadRequest(
          LeonardoErrorCode.ROOT_NOT_HUB,
          `Only a Hub may be moved to the root; ${type} needs a parent`,
          { type, glossary: ONTOLOGY_GLOSSARY_ID },
        );
      }
      const partOf =
        typeof props.isPartOf === 'string' ? props.isPartOf.trim() : '';
      const linked = partOf
        ? await this.refs.findBySectioId(page.workspaceId, partOf)
        : null;
      const linkedType = canonicalType(
        String(linked?.properties?.type ?? ''),
      );
      const crossSpaceHub =
        linked &&
        linked.spaceId !== page.spaceId &&
        isRootClass(type) &&
        isRootClass(linkedType);
      if (!crossSpaceHub) delete props.isPartOf;
    } else {
      const parent = await this.db
        .selectFrom('pages')
        .select(['id', 'properties'])
        .where('id', '=', parentPageId)
        .executeTakeFirst();
      const parentSectio = (parent?.properties as any)?.id;
      if (!parentSectio || typeof parentSectio !== 'string') {
        throw leonardoBadRequest(
          LeonardoErrorCode.MISSING_PARENT,
          'Target parent has no Sectio id; refuse the move',
          { parentPageId, glossary: ONTOLOGY_GLOSSARY_ID },
        );
      }
      props.isPartOf = parentSectio;
    }
    await this.db
      .updateTable('pages')
      .set({ properties: props as any, updatedAt: new Date() })
      .where('id', '=', pageId)
      .execute();
  }

  async getTree(
    workspaceId: string,
    spaceId: string,
    depth = 3,
  ): Promise<TreeNode[]> {
    const rows = await this.db
      .selectFrom('pages')
      .select(['id', 'title', 'parentPageId', 'properties'])
      .where('workspaceId', '=', workspaceId)
      .where('spaceId', '=', spaceId)
      .where('deletedAt', 'is', null)
      .execute();

    type Row = {
      id: string;
      title: string | null;
      parentPageId: string | null;
      properties: any;
    };
    const byId = new Map<string, Row>();
    for (const r of rows as Row[]) byId.set(r.id, r);

    const childrenOf = new Map<string | null, Row[]>();
    for (const r of rows as Row[]) {
      const key = r.parentPageId ?? null;
      const list = childrenOf.get(key) ?? [];
      list.push(r);
      childrenOf.set(key, list);
    }

    const build = (row: Row, d: number): TreeNode => {
      const props = row.properties ?? {};
      const node: TreeNode = {
        id: String(props.id ?? row.id),
        pageId: row.id,
        title: row.title,
        type: String(props.type ?? ''),
        children: [],
      };
      if (d <= 0) return node;
      for (const child of childrenOf.get(row.id) ?? []) {
        node.children.push(build(child, d - 1));
      }
      return node;
    };

    return (childrenOf.get(null) ?? []).map((r) => build(r, depth));
  }

  private async suggestParents(
    workspaceId: string,
    spaceId: string,
    wanted: string,
  ): Promise<string[]> {
    const stem = wanted.includes(':') ? wanted.split(':', 2)[1] : wanted;
    const rows = await this.db
      .selectFrom('pages')
      .select(sql<string>`properties->>'id'`.as('sid'))
      .where('workspaceId', '=', workspaceId)
      .where('spaceId', '=', spaceId)
      .where('deletedAt', 'is', null)
      .where(sql`properties->>'id'`, 'ilike', `%${stem}%`)
      .limit(8)
      .execute();
    return rows.map((r) => r.sid).filter(Boolean);
  }
}
