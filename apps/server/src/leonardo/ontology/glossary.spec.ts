import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { schemaSourceLabel, setSchemaCache } from './schema-loader';
import { glossaryMarkdown, ONTOLOGY_GLOSSARY_ID } from './glossary';

describe('glossary', () => {
  beforeAll(() => {
    setSchemaCache(
      readFileSync(join(process.cwd(), '../../docs/leonardo/schema.yaml'), 'utf8'),
    );
  });

  it('renders classes and relations from schema v4', () => {
    const md = glossaryMarkdown();
    expect(md).toContain(`Generated from \`${schemaSourceLabel()}\`. Do not edit by hand.`);
    expect(md).toContain(`id: ${ONTOLOGY_GLOSSARY_ID}`);
    expect(md).toContain('type: Reference');
    expect(md).toContain('**Hub**');
    expect(md).toContain('**External references**');
    expect(md).toContain('monday');
  });
});
