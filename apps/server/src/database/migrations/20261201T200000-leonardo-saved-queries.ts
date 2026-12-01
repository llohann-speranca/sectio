// R1 phase 2: saved property queries.
import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  await sql`
    CREATE TABLE IF NOT EXISTS saved_queries (
      id uuid PRIMARY KEY,
      workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      space_id uuid REFERENCES spaces(id) ON DELETE CASCADE,
      name varchar(200) NOT NULL,
      filters jsonb NOT NULL DEFAULT '[]'::jsonb,
      sort jsonb,
      columns text[],
      owner_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      visibility varchar(16) NOT NULL DEFAULT 'private',
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT saved_queries_visibility CHECK (visibility IN ('private', 'space')),
      CONSTRAINT saved_queries_name_len CHECK (char_length(name) BETWEEN 1 AND 200)
    )
  `.execute(db);

  await sql`
    CREATE INDEX IF NOT EXISTS idx_saved_queries_owner
    ON saved_queries (workspace_id, owner_id)
  `.execute(db);
}

export async function down(db: Kysely<any>): Promise<void> {
  await sql`DROP TABLE IF EXISTS saved_queries`.execute(db);
}
