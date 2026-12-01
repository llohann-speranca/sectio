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
      this.logger.log(
        `Glossary page ${ONTOLOGY_GLOSSARY_ID} not found. Create it through the page writer; a raw insert cannot store editor content.`,
      );
      return { created: false, markdown };
    }
    await this.db
      .updateTable('pages')
      .set({
        title: 'Ontology glossary',
        updatedAt: new Date(),
        properties: sql`coalesce(properties, '{}'::jsonb) || ${JSON.stringify(props)}::jsonb`,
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
