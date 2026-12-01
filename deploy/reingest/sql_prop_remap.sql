-- Package 3 live prop remap (idempotent). Soft-delete Source/System; rewrite classes;
-- fold mondayItem into externalRefs; drop sources.

-- Soft-delete SourceDocument and System pages
UPDATE pages
SET deleted_at = COALESCE(deleted_at, now()),
    updated_at = now()
WHERE deleted_at IS NULL
  AND properties->>'type' IN ('SourceDocument', 'System');

-- Fold mondayItem → externalRefs
UPDATE pages
SET properties =
  jsonb_set(
    properties - 'mondayItem',
    '{externalRefs}',
    COALESCE(properties->'externalRefs', '[]'::jsonb) || COALESCE(properties->'mondayItem', '[]'::jsonb)
  ),
  updated_at = now()
WHERE deleted_at IS NULL
  AND properties ? 'mondayItem';

-- Drop sources (git provenance stays in history / reingest manifest)
UPDATE pages
SET properties = properties - 'sources',
    updated_at = now()
WHERE deleted_at IS NULL
  AND properties ? 'sources';

-- Class remaps
UPDATE pages SET properties = jsonb_set(properties, '{type}', '"Decision"'), updated_at = now()
WHERE deleted_at IS NULL AND properties->>'type' IN ('Determination', 'Agreement');

UPDATE pages SET properties = jsonb_set(properties, '{type}', '"Service"'), updated_at = now()
WHERE deleted_at IS NULL AND properties->>'type' = 'System';

UPDATE pages SET properties = jsonb_set(properties, '{type}', '"Reference"'), updated_at = now()
WHERE deleted_at IS NULL AND properties->>'type' IN ('SourceDocument', 'Conflict', 'OrderedCollection');

-- KnowledgeConcept with hub: id → Hub; else Reference
UPDATE pages SET properties = jsonb_set(properties, '{type}', '"Hub"'), updated_at = now()
WHERE deleted_at IS NULL
  AND properties->>'type' = 'KnowledgeConcept'
  AND properties->>'id' LIKE 'hub:%';

UPDATE pages SET properties = jsonb_set(properties, '{type}', '"Reference"'), updated_at = now()
WHERE deleted_at IS NULL
  AND properties->>'type' = 'KnowledgeConcept';
