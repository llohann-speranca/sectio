// Generate the Ontology glossary markdown from schema.yaml.
import { ONTOLOGY_GLOSSARY_ID } from './ontology';
import { loadSectioSchema, schemaSourceLabel } from './schema-loader';

export function glossaryMarkdown(): string {
  const schema = loadSectioSchema();
  const source = schemaSourceLabel();
  const lines: string[] = [
    '---',
    `id: ${ONTOLOGY_GLOSSARY_ID}`,
    'type: Reference',
    'title: Ontology glossary',
    '---',
    '',
    '# Ontology glossary',
    '',
    `Generated from \`${source}\`. Do not edit by hand.`,
    '',
    '## Classes',
    '',
    'First match wins.',
    '',
  ];
  for (const t of schema.types) {
    const bits = [
      `**${t.label ?? t.name}** (\`${t.name}\`, id \`${t.idPrefix ?? '?'}:…\`)`,
    ];
    if (t.kind && t.kind !== 'page') bits.push(`kind ${t.kind}`);
    if (t.root) bits.push('may be a root');
    if (t.ownerRequired) bits.push('owner required');
    lines.push(`- ${bits.join(' — ')}`);
    if (t.pickWhen) lines.push(`  - ${t.pickWhen}`);
  }
  lines.push('', '## Relations', '');
  for (const r of schema.relations) {
    lines.push(
      `- **${r.label ?? r.key}** (\`${r.key}\`, ${r.kind}, ${r.cardinality})`,
    );
    if (r.note) lines.push(`  - ${r.note.trim().replace(/\s+/g, ' ')}`);
  }
  lines.push(
    '',
    '## External references',
    '',
    'Kinds are derived: `monday`, `github-repo`, `github-skill`, `box`, `chat`, `other`.',
    '',
    '- Monday: `https://<tenant>.monday.com/boards/<board>/pulses/<item>`',
    '- Box: `box · <tenant> · <file id> · <path> · <version> · <read YYYY-MM-DD>`',
    '- Chat: `chat · <platform> · <thread> · <date> · session <id> · title "<title>"`',
    '',
  );
  return lines.join('\n');
}

export { ONTOLOGY_GLOSSARY_ID };
