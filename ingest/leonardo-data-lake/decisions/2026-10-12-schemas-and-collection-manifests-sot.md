---
kind: decision
hub:
  - data-architecture
repo:
  - leonardo-data-lake
  - leonardo-core
date: 2026-10-12
---
> Ingest copy of `leonardo-data-lake/wiki/decisions/2026-10-12-schemas-and-collection-manifests-sot.md` (original federated wiki is never modified).

# Schema + collection SoT (2026-10-12)

Hub: [[data-architecture]] (cortex). Related: [[new-collections]], [[2026-10-12-davinci-metadata-sources-protocol]], [[lake-object-model-2026-09-29]].

## Locked

1. **Lake / DaVinci JSON schemas — only SoT:** `leonardo-data-lake/schemas/`
   - Narrative: `schemas/lake_stages.md` (+ `schemas/README.md` index).
   - Machine: `*.schema.json` in that folder (incl. `collection_manifest`, `metadata_entry`, `metadata_final`, `run_entry`, request / davinci drafts).
   - Do **not** treat schema copies, sketches, or implied contracts in other repos (or chat) as authoritative. Wiki prose may summarize; if it conflicts with `schemas/`, **schemas win**.

2. **Collection roster — only SoT:** collection **manifests** in `leonardo-data-lake`
   - Working roster: `collections/registry/{collection_name}.json` (shape: `schemas/collection_manifest.schema.json`).
   - Staging / lake-final copies: `staging/{collection}/manifest.json` and `lake-final/collection_manifests/{collection}.json` when those buckets are populated.
   - **`leonardo-core/assets/data_lake_metadata/collection_registry.json` is discontinued** as a source of truth. Treat it as a historical seed only. Do not update it for new collections; do not re-seed lake manifests from it as the ongoing workflow. Callers should migrate to lake manifests (code cutover may lag the wiki).

## Not discontinued by this decision

- Offline lake tables under `leonardo-core/assets/data_lake_metadata/` other than `collection_registry.json` (e.g. `json_metadata_*.parquet`) — still usable as **data**, not as collection roster SoT.
- Code process registries (e.g. `json_process_classes.py` names in [[cloud-pipeline-start-and-processes]]) — operational name lists, not lake JSON Schema SoT.

## Dependents

[[new-collections]], `collections/README.md`, [[dataset-release-slice]], cortex [[data-architecture]] / [[dataset-release]], `leonardo-core` `DataLakeConnector.collection_registry*` (mark deprecated / point at lake manifests when coding).
