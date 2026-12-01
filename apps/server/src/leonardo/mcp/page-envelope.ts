// Pure helpers for MCP get_page envelope (metadata never in editable body).
import { createHash } from 'node:crypto';
import { emitFrontmatter } from '../properties/frontmatter';
import { PageProperties, PropertyDefinition } from '../properties/property.types';
import { kindOf } from '../ontology/ontology';

export type PageEnvelope = {
  pageId: string;
  url?: string;
  space?: { id: string; name?: string; slug?: string };
  updatedAt: string;
  sha: string;
  canEdit: boolean;
  properties: PageProperties;
  kind?: string;
};

/** kind is derived — never part of editable frontmatter. */
export function editableProperties(properties: PageProperties): PageProperties {
  const out = { ...properties };
  delete (out as any).kind;
  return out;
}

export function buildEditableMarkdown(
  properties: PageProperties,
  definitions: PropertyDefinition[],
  body: string,
): string {
  const fm = emitFrontmatter(editableProperties(properties), definitions);
  return fm + (body ?? '');
}

export function markdownSha(markdown: string): string {
  return createHash('sha256').update(markdown, 'utf8').digest('hex');
}

export function buildPageEnvelope(input: {
  pageId: string;
  url?: string;
  space?: { id: string; name?: string; slug?: string };
  updatedAt: Date | string;
  canEdit: boolean;
  properties: PageProperties;
  definitions: PropertyDefinition[];
  body: string;
}): { envelope: PageEnvelope; markdown: string } {
  const markdown = buildEditableMarkdown(
    input.properties,
    input.definitions,
    input.body,
  );
  const type = String(input.properties.type ?? '');
  const envelope: PageEnvelope = {
    pageId: input.pageId,
    url: input.url,
    space: input.space,
    updatedAt:
      input.updatedAt instanceof Date
        ? input.updatedAt.toISOString()
        : String(input.updatedAt),
    sha: markdownSha(markdown),
    canEdit: input.canEdit,
    properties: input.properties,
    kind: type ? kindOf(type) : undefined,
  };
  return { envelope, markdown };
}
