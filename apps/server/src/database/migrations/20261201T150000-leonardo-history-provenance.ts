// Per-write provenance on page_history (Package 3).
import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  await sql`
    ALTER TABLE page_history
    ADD COLUMN IF NOT EXISTS provenance jsonb
  `.execute(db);
}

export async function down(db: Kysely<any>): Promise<void> {
  await sql`ALTER TABLE page_history DROP COLUMN IF EXISTS provenance`.execute(
    db,
  );
}
