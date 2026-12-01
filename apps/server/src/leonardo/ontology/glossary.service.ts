// Upsert the Ontology glossary Reference page on boot.
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import { sql } from 'kysely';
import { glossaryMarkdown, ONTOLOGY_GLOSSARY_ID } from './glossary';

@Injectable()
export class GlossaryService implements OnModuleInit {
  private readonly logger = new Logger(GlossaryService.name);

  constructor(@InjectKysely() private readonly db: KyselyDB) {}

  async onModuleInit() {
    try {
      await this.upsertGlossary();
    } catch (err: any) {
      this.logger.warn(`Glossary seed skipped: ${err?.message ?? err}`);
    }
  }

  async upsertGlossary() {
    const markdown = glossaryMarkdown();
    const props = {
      id: ONTOLOGY_GLOSSARY_ID,
      type: 'Reference',
      title: 'Ontology glossary',
    };
    const existing = await this.db
      .selectFrom('pages')
      .select(['id', 'spaceId', 'workspaceId'])
      .where('deletedAt', 'is', null)
      .where(sql`properties->>'id'`, '=', ONTOLOGY_GLOSSARY_ID)
      .executeTakeFirst();
    if (!existing) {
      const hub = await this.db
        .selectFrom('pages')
        .select(['id', 'spaceId', 'workspaceId', 'properties'])
        .where('deletedAt', 'is', null)
        .where(sql`properties->>'type'`, '=', 'Hub')
        .orderBy('createdAt', 'asc')
        .executeTakeFirst();
      if (!hub) {
        this.logger.log(
          `Glossary page ${ONTOLOGY_GLOSSARY_ID} not found; no Hub yet to parent under`,
        );
        return { created: false, markdown };
      }
      const parentId = String((hub.properties as any)?.id ?? '');
      const slug = `ontglos${Date.now().toString(36).slice(-4)}`;
      const inserted = await this.db
        .insertInto('pages')
        .values({
          title: 'Ontology glossary',
          content: markdown as any,
          parentPageId: hub.id,
          spaceId: hub.spaceId,
          workspaceId: hub.workspaceId,
          slugId: slug,
          position: 'a0',
          properties: {
            id: ONTOLOGY_GLOSSARY_ID,
            type: 'Reference',
            title: 'Ontology glossary',
            ...(parentId ? { isPartOf: parentId } : {}),
          } as any,
        } as any)
        .returning(['id'])
        .executeTakeFirst();
      this.logger.log(
        `Created glossary page ${inserted?.id} under Hub ${hub.id}`,
      );
      return { created: true, pageId: inserted?.id, markdown };
    }
    await this.db
      .updateTable('pages')
      .set({
        title: 'Ontology glossary',
        content: markdown as any,
        properties: props as any,
        updatedAt: new Date(),
      } as any)
      .where('id', '=', existing.id)
      .execute();
    this.logger.log(`Updated glossary page ${existing.id}`);
    return { created: true, pageId: existing.id, markdown };
  }

  getMarkdown() {
    return glossaryMarkdown();
  }
}
