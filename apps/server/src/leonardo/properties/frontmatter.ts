// YAML frontmatter codec for Leonardo page properties (uses the `yaml` package).
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';
import { PageProperties, PropertyDefinition } from './property.types';

export type ParsedFrontmatter = {
  properties: PageProperties;
  body: string;
};

/** Split leading --- YAML --- from Markdown. Body has frontmatter removed. */
export function parseFrontmatter(markdown: string): ParsedFrontmatter {
  const text = markdown.replace(/^\uFEFF/, '');
  if (!text.startsWith('---\n') && !text.startsWith('---\r\n')) {
    return { properties: {}, body: markdown };
  }
  const end = text.indexOf('\n---', 3);
  if (end < 0) return { properties: {}, body: markdown };
  const afterFence = text.slice(end + 4);
  const body = afterFence.replace(/^\r?\n/, '');
  const yamlText = text.slice(4, end);
  let loaded: unknown;
  try {
    loaded = parseYaml(yamlText);
  } catch {
    return { properties: {}, body: markdown };
  }
  if (!loaded || typeof loaded !== 'object' || Array.isArray(loaded)) {
    return { properties: {}, body };
  }
  return { properties: loaded as PageProperties, body };
}

export function emitFrontmatter(
  properties: PageProperties,
  definitions: PropertyDefinition[],
): string {
  // Only declared Sectio keys are editable/round-trippable. Legacy keys
  // (hub/repo/date/kind/…) stay in storage until re-ingest but are not emitted.
  const ordered: PageProperties = {};
  for (const def of definitions) {
    const key = def.key;
    if (key === 'kind') continue;
    if (!(key in properties)) continue;
    const value = properties[key];
    if (value === undefined) continue;
    ordered[key] = value;
  }
  if (Object.keys(ordered).length === 0) {
    return '';
  }
  const yamlBody = stringifyYaml(ordered, {
    lineWidth: 0,
    defaultKeyType: 'PLAIN',
    defaultStringType: 'PLAIN',
  }).trimEnd();
  return `---\n${yamlBody}\n---\n`;
}
