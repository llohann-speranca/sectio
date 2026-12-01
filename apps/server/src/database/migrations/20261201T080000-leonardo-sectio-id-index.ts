// Unique Sectio id per workspace: (workspace_id, properties->>'id')
import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  await sql`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_pages_sectio_id_unique
    ON pages (workspace_id, (properties->>'id'))
    WHERE properties ? 'id'
      AND deleted_at IS NULL
  `.execute(db);
}

export async function down(db: Kysely<any>): Promise<void> {
  await sql`DROP INDEX IF EXISTS idx_pages_sectio_id_unique`.execute(db);
}
