// Reason-lite on page_history (Package 2 Sprint 3 / roadmap R2 data model).
import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  await sql`
    ALTER TABLE page_history
    ADD COLUMN IF NOT EXISTS reason varchar(200)
  `.execute(db);

  await sql`
    ALTER TABLE page_history
    ADD COLUMN IF NOT EXISTS reason_author_id uuid REFERENCES users(id) ON DELETE SET NULL
  `.execute(db);

  await sql`
    ALTER TABLE page_history
    ADD COLUMN IF NOT EXISTS reason_set_at timestamptz
  `.execute(db);

  await sql`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'page_history_reason_len'
      ) THEN
        ALTER TABLE page_history
        ADD CONSTRAINT page_history_reason_len
        CHECK (reason IS NULL OR char_length(reason) <= 200);
      END IF;
    END $$
  `.execute(db);
}

export async function down(db: Kysely<any>): Promise<void> {
  await sql`ALTER TABLE page_history DROP CONSTRAINT IF EXISTS page_history_reason_len`.execute(
    db,
  );
  await sql`ALTER TABLE page_history DROP COLUMN IF EXISTS reason_set_at`.execute(
    db,
  );
  await sql`ALTER TABLE page_history DROP COLUMN IF EXISTS reason_author_id`.execute(
    db,
  );
  await sql`ALTER TABLE page_history DROP COLUMN IF EXISTS reason`.execute(db);
}
