// Leonardo Wiki: structured page properties (frontmatter as data, not body text).
import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .alterTable('pages')
    .addColumn('properties', 'jsonb', (col) =>
      col.notNull().defaultTo(sql`'{}'::jsonb`),
    )
    .execute();

  await sql`
    CREATE INDEX idx_pages_properties_gin
    ON pages USING gin (properties jsonb_path_ops)
  `.execute(db);

  await db.schema
    .createTable('leonardo_property_definitions')
    .addColumn('id', 'uuid', (col) =>
      col.primaryKey().defaultTo(sql`gen_random_uuid()`),
    )
    .addColumn('workspace_id', 'uuid', (col) =>
      col.notNull().references('workspaces.id').onDelete('cascade'),
    )
    .addColumn('key', 'varchar(100)', (col) => col.notNull())
    .addColumn('label', 'varchar(200)', (col) => col.notNull())
    .addColumn('type', 'varchar(32)', (col) => col.notNull())
    .addColumn('required', 'boolean', (col) => col.notNull().defaultTo(false))
    .addColumn('sort_order', 'integer', (col) => col.notNull().defaultTo(0))
    .addColumn('created_at', 'timestamptz', (col) =>
      col.notNull().defaultTo(sql`now()`),
    )
    .addColumn('updated_at', 'timestamptz', (col) =>
      col.notNull().defaultTo(sql`now()`),
    )
    .addUniqueConstraint('leonardo_property_definitions_workspace_key', [
      'workspace_id',
      'key',
    ])
    .execute();

  await db.schema
    .createIndex('idx_leonardo_property_definitions_workspace')
    .on('leonardo_property_definitions')
    .column('workspace_id')
    .execute();
}

export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropTable('leonardo_property_definitions').execute();
  await sql`DROP INDEX IF EXISTS idx_pages_properties_gin`.execute(db);
  await db.schema.alterTable('pages').dropColumn('properties').execute();
}
