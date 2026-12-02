// Monthly Claude token totals. One row per workspace per calendar month.
import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  await sql`
    CREATE TABLE IF NOT EXISTS leonardo_ai_usage (
      workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      month char(7) NOT NULL,
      tokens bigint NOT NULL DEFAULT 0,
      PRIMARY KEY (workspace_id, month),
      CONSTRAINT leonardo_ai_usage_month CHECK (month ~ '^[0-9]{4}-[0-9]{2}$'),
      CONSTRAINT leonardo_ai_usage_tokens CHECK (tokens >= 0)
    )
  `.execute(db);
}

export async function down(db: Kysely<any>): Promise<void> {
  await sql`DROP TABLE IF EXISTS leonardo_ai_usage`.execute(db);
}
