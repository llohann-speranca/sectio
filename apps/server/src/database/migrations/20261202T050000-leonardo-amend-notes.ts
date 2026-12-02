// R2: reasons written before a version is cut.
import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  await sql`
    CREATE TABLE IF NOT EXISTS page_amend_notes (
      id uuid PRIMARY KEY,
      page_id uuid NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
      user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      reason varchar(200) NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT page_amend_notes_reason_len CHECK (char_length(reason) BETWEEN 1 AND 200)
    )
  `.execute(db);

  await sql`
    CREATE INDEX IF NOT EXISTS idx_page_amend_notes_page
    ON page_amend_notes (page_id, created_at)
  `.execute(db);
}

export async function down(db: Kysely<any>): Promise<void> {
  await sql`DROP TABLE IF EXISTS page_amend_notes`.execute(db);
}
