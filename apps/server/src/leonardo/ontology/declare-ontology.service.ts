// Idempotent seeder: sync leonardo_property_definitions from the Sectio schema.
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import { sql } from 'kysely';
import { ontologyDefinitionSeeds, RETIRED_KEYS } from './ontology';
import { clearSchemaCache, loadSectioSchema } from './schema-loader';

@Injectable()
export class DeclareOntologyService implements OnModuleInit {
  private readonly logger = new Logger(DeclareOntologyService.name);

  constructor(@InjectKysely() private readonly db: KyselyDB) {}

  async onModuleInit() {
    try {
      clearSchemaCache();
      const schema = loadSectioSchema();
      this.logger.log(
        `Sectio schema v${schema.version}: syncing property definitions`,
      );
      await this.syncAllWorkspaces();
    } catch (err: any) {
      this.logger.warn(
        `Ontology seed skipped: ${err?.message ?? err}`,
      );
    }
  }

  async syncAllWorkspaces() {
    const workspaces = await this.db
      .selectFrom('workspaces')
      .select(['id'])
      .execute();
    for (const ws of workspaces) {
      await this.syncWorkspace(ws.id);
    }
  }

  async syncWorkspace(workspaceId: string) {
    const seeds = ontologyDefinitionSeeds();
    const existing = await this.db
      .selectFrom('leonardoPropertyDefinitions')
      .selectAll()
      .where('workspaceId', '=', workspaceId)
      .execute();
    const byKey = new Map(existing.map((r) => [r.key, r]));

    // Retire old keys (hub/repo/date/kind).
    for (const key of RETIRED_KEYS) {
      const row = byKey.get(key);
      if (row) {
        await this.db
          .deleteFrom('leonardoPropertyDefinitions')
          .where('id', '=', row.id)
          .execute();
        byKey.delete(key);
      }
    }

    for (const seed of seeds) {
      const row = byKey.get(seed.key);
      if (!row) {
        await this.db
          .insertInto('leonardoPropertyDefinitions')
          .values({
            workspaceId,
            key: seed.key,
            label: seed.label,
            type: seed.type,
            required: seed.required,
            sortOrder: seed.sortOrder,
            options: seed.options as any,
          } as any)
          .execute();
        continue;
      }
      // Update type/label/options/required/sort when schema changes (e.g. owner text→ref).
      await this.db
        .updateTable('leonardoPropertyDefinitions')
        .set({
          label: seed.label,
          type: seed.type,
          required: seed.required,
          sortOrder: seed.sortOrder,
          options: seed.options as any,
          updatedAt: new Date(),
        } as any)
        .where('id', '=', row.id)
        .execute();
    }

    // Touch so GIN / caches stay honest.
    await sql`SELECT 1`.execute(this.db);
  }
}
