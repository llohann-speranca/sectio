---
kind: page
hub:
  - dataset-release-slice
repo:
  - leonardo-data-lake
date: 2026-10-02
---
> Ingest copy of `leonardo-data-lake/wiki/ideas/2026-10-02-lake-final-runs-process-name.md` (original federated wiki is never modified).

# lake-final `runs/` object naming

**Decided 2026-10-05:** JSON **filename** = **pipeline name** (`dataset_releases/<release>/` / `CLOUD_UPLOAD_FOLDER`, same string as the data-lake-eda prefix). JSON **key** `process_name` = the process (`pdf_sha256`, `metadata_gen2`, …).

Confirmed: `process_name` is **required** on `run_entry_v1` and again under `source` (`schemas/run_entry.schema.json`).

```text
# Landing an eda / PDF-hash release (one object per md5)
lake-final/{md5_fingerprint}/runs/{pipeline_name}.json

# Example: sha256_20260907_full, sha256_nikkei_20260915
lake-final/{md5}/runs/sha256_20260907_full.json
```

Envelope: **`run_entry_v1`**. Skill: `lake-final-runs`.

**Supersedes 2026-10-02:** filename is **not** `{process_name}.json`. Two pipelines that both ran `pdf_sha256` (g1 vs g4 strip) land as **two files**, both with `"process_name": "pdf_sha256"`.

## Rules

- **One pipeline landing per object** — do not merge two `dataset_releases` into one JSON.
- `process_name` in the body comes from lake names (`davinci_v1`, `davinci_gen2`, `davinci_*_metadata_prediction`) **or** `json_process_classes.py` / `pdf_process_classes.py`. See [[cloud-pipeline-start-and-processes]].
- Lake-only DaVinci extracts that were **not** produced as a named pipeline still need a filename; until they have a `CLOUD_UPLOAD_FOLDER`, keep `runs/{process_name}__{collection}__{json_stem}.json`.

## Pilot (PDF migrate, separate track)

Golden → lake-final copy pilot collection: **`davinci_data_v12_private_universe_2022_update`** only (crawl, not vendor).
