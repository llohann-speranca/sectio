// Agent accounts: commissioned users that own API keys.
import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  await sql`
    CREATE TABLE IF NOT EXISTS leonardo_agents (
      user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      owner_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      description text,
      created_at timestamptz NOT NULL DEFAULT now(),
      retired_at timestamptz
    )
  `.execute(db);

  await sql`
    ALTER TABLE api_keys
    ADD COLUMN IF NOT EXISTS commissioned_by_id uuid REFERENCES users(id) ON DELETE SET NULL
  `.execute(db);
}

export async function down(db: Kysely<any>): Promise<void> {
  await sql`
    ALTER TABLE api_keys DROP COLUMN IF EXISTS commissioned_by_id
  `.execute(db);
  await sql`DROP TABLE IF EXISTS leonardo_agents`.execute(db);
}
