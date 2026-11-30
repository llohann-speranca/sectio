// Leonardo Wiki: closed value lists on property definitions.
import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  await sql`
    ALTER TABLE leonardo_property_definitions
    ADD COLUMN IF NOT EXISTS options text[] NULL
  `.execute(db);
}

export async function down(db: Kysely<any>): Promise<void> {
  await sql`
    ALTER TABLE leonardo_property_definitions
    DROP COLUMN IF EXISTS options
  `.execute(db);
}
