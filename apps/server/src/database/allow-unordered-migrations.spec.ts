import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** Both Kysely entry points. A later migration must not block an earlier one. */
const MIGRATOR_SOURCES = [
  'apps/server/src/database/services/migration.service.ts',
  'apps/server/src/database/migrate.ts',
];

const repoRoot = join(__dirname, '../../../..');

describe('unordered migrations', () => {
  it.each(MIGRATOR_SOURCES)('%s sets allowUnorderedMigrations on every Migrator', (relativePath) => {
    const source = readFileSync(join(repoRoot, relativePath), 'utf8');
    const constructors = source.split('new Migrator(').slice(1);
    expect(constructors.length).toBeGreaterThan(0);
    for (const body of constructors) {
      expect(body).toMatch(/allowUnorderedMigrations:\s*true/);
    }
  });
});
