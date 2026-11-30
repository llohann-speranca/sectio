---
kind: page
hub:
  - dataset-release-slice
repo:
  - leonardo-data-lake
date: 2026-10-02
---
> Ingest copy of `leonardo-data-lake/wiki/ideas/2026-10-02-data-lake-process-registry.md` (original federated wiki is never modified).

# Process registry for leonardo-data-lake (blobs + hash)

Mirror the **leonardo-nodes** `ProcessStore` pattern for lake PDF/JSON processes (starting with `pdf_sha256` strip variants).

## Why

`strip_pdf_metadata` changed under the same process name:

| Era | Commit | Date | Strip params | Typical release |
|-----|--------|------|--------------|-----------------|
| g1 (light) | `3ff5954` | 2026-09-04 | `garbage=1`, no deflate | `sha256_20260907_full` |
| g4 (full) | `4d02878` | 2026-09-15 | `garbage=4`, `deflate=True` | `sha256_nikkei_20260915`+ |

Same column name `sha256_stripped_metadata` in parquets — **ambiguous** without process identity. Lake-final `runs/` must name which strip produced which hash.

## Proposal

Content-addressed store under the data-lake repo (like `.leonardo_nodes_store/`):

```text
.process_store/   # or standard_processes/_process_store/
  index.json
  tags.json
  blobs/<process_id>.py
  blobs/<process_id>.meta.json
```

`process_id = sha256(source + metadata)` — same idea as [[leonardo-nodes]] `ProcessStore`.

Tags e.g. `pdf_sha256@g1`, `pdf_sha256@g4` → immutable blobs. Lake run `source.process_id` / `source.tag` points at the blob that produced the payloads.

## Related

- Skill (upcoming): general lake-final **runs** writer (bookkeeping) + process-specific producers
- Wiki: [[cloud-pipeline-start-and-processes]] (name registry only today — not content-addressed)
- Commits: `3ff5954`, `4d02878`
