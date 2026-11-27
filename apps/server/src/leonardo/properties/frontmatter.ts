// Minimal YAML frontmatter codec for Leonardo page properties.
import { PageProperties, PropertyDefinition, PropertyType } from './property.types';

const KEY_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;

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
  const yaml = text.slice(4, end);
  return { properties: parseSimpleYaml(yaml), body };
}

export function emitFrontmatter(
  properties: PageProperties,
  definitions: PropertyDefinition[],
): string {
  const lines: string[] = ['---'];
  const byKey = new Map(definitions.map((d) => [d.key, d]));
  const keys = [
    ...definitions.map((d) => d.key),
    ...Object.keys(properties).filter((k) => !byKey.has(k)),
  ];
  const seen = new Set<string>();
  for (const key of keys) {
    if (seen.has(key)) continue;
    seen.add(key);
    if (!(key in properties)) continue;
    const def = byKey.get(key);
    lines.push(...emitKey(key, properties[key], def?.type));
  }
  lines.push('---', '');
  return lines.join('\n');
}

function parseSimpleYaml(yaml: string): PageProperties {
  const out: PageProperties = {};
  const lines = yaml.split(/\r?\n/);
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim() || line.trim().startsWith('#')) {
      i += 1;
      continue;
    }
    const m = /^([A-Za-z_][A-Za-z0-9_]*)\s*:\s*(.*)$/.exec(line);
    if (!m) {
      i += 1;
      continue;
    }
    const key = m[1];
    const rest = m[2];
    if (rest === '' || rest === '|' || rest === '>') {
      // multiline not supported — treat as empty string
      out[key] = rest === '' ? '' : rest;
      i += 1;
      continue;
    }
    if (rest === '[]') {
      out[key] = [];
      i += 1;
      continue;
    }
    // inline list: [a, b]
    if (rest.startsWith('[') && rest.endsWith(']')) {
      out[key] = rest
        .slice(1, -1)
        .split(',')
        .map((s) => unquote(s.trim()))
        .filter((s) => s.length > 0);
      i += 1;
      continue;
    }
    // block list
    if (rest === '') {
      i += 1;
      continue;
    }
    // check following list items
    if (i + 1 < lines.length && /^\s+-\s+/.test(lines[i + 1])) {
      const items: string[] = [];
      i += 1;
      while (i < lines.length && /^\s+-\s+(.*)$/.test(lines[i])) {
        items.push(unquote(RegExp.$1.trim()));
        i += 1;
      }
      out[key] = items;
      continue;
    }
    out[key] = parseScalar(rest);
    i += 1;
  }
  return out;
}

function emitKey(key: string, value: unknown, type?: PropertyType): string[] {
  if (!KEY_RE.test(key)) return [];
  if (value === undefined || value === null) return [`${key}:`];
  if (type === 'bool' || typeof value === 'boolean') {
    return [`${key}: ${value ? 'true' : 'false'}`];
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return [`${key}: []`];
    return [`${key}:`, ...value.map((v) => `  - ${quoteIfNeeded(String(v))}`)];
  }
  if (typeof value === 'number') return [`${key}: ${value}`];
  return [`${key}: ${quoteIfNeeded(String(value))}`];
}

function parseScalar(raw: string): string | boolean {
  const v = unquote(raw.trim());
  if (v === 'true') return true;
  if (v === 'false') return false;
  return v;
}

function unquote(s: string): string {
  if (
    (s.startsWith('"') && s.endsWith('"')) ||
    (s.startsWith("'") && s.endsWith("'"))
  ) {
    return s.slice(1, -1);
  }
  return s;
}

function quoteIfNeeded(s: string): string {
  if (/[:#\[\]{},&*!|>'@`]/.test(s) || s !== s.trim() || s === '') {
    return JSON.stringify(s);
  }
  return s;
}
