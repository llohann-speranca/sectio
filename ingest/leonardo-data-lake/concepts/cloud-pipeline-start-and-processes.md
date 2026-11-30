---
kind: page
repo:
  - leonardo-data-lake
---
> Ingest copy of `leonardo-data-lake/wiki/concepts/cloud-pipeline-start-and-processes.md` (original federated wiki is never modified).

# Cloud pipeline: start command + process registry

Hub: [[dataset-release-slice]]. Skills: `data-lake-pipeline`, `leonardo-data-lake`.

When the user asks to **start a cloud / Linode process** for JSON→parquet or PDF→parquet, **do not** invent a new ad-hoc release layout or copy an old `dataset_releases/<other>/` folder by hand. Use the standard CLI below. Create or reuse a release name; pass `--file-list` and `--processes` explicitly.

## Start / destroy (canonical)

From **repo root** (`leonardo-data-lake`):

```bash
# Package shards (optional dry run — omit --deploy)
uv run python dataset_releases/run_parallel_pipelines.py \
  --release-name <release> \
  --n-parallel 1 \
  --processes <comma-separated> \
  --file-list path/to/json_list.parquet \
  --env-template .env \
  --chunk-size 50 \
  --deploy

# Tear down Linodes labeled {release}_shard_{i}
uv run python dataset_releases/run_parallel_pipelines.py \
  --release-name <release> \
  --n-parallel 1 \
  --processes <same> \
  --file-list <same> \
  --env-template .env \
  --destroy
```

| Flag | Rule |
|------|------|
| `--n-parallel 1` | Single Linode (default path) |
| `--n-parallel N` | N Linodes; roster split evenly |
| `--processes` | Names from registry below; **one `input_kind` per release** (all JSON or all PDF) |
| `--file-list` | Parquet with `path`, `folder_name` |
| `--env-template` | Must resolve `READ_*` (source) + `WRITE_*` / `DATA_LAKE_EDA_*` (upload). Map vendor keys → `READ_*` when reading a non-golden bucket (e.g. Nikkei). |
| `--deploy` / `--destroy` | Create+upload+start / delete instances |

**Do not** hand-edit `SERVER_IP`. Download: release `2_get_pipeline_output_from_cloud.py` or `PipelineOutputDownloader` with `CLOUD_UPLOAD_FOLDER=<release>`.

Implementation: `SetupParallelPipelines` + `PipelineLinodeClient` (`pipeline_input_classes.py` / `linode_manager.py`). Template: `assets/pipeline.py.sample`.

## Process registry (code SoT)

Registered names for `--processes` (from `BaseJSONProcess` / `BasePDFProcess` / `get_all_process_name_to_class_dict()`). Refresh by importing those dicts if this page drifts.

### JSON → parquet (`input_kind=json`)

Gen1 (DaVinci v1 JSON paths):

| Process | Save folder |
|---------|-------------|
| `metadata` | `metadata` |
| `text` | `text` |
| `text_of_initiatives` | `text_of_initiatives` |
| `2d_counts` | `2d_counts` |
| `3d_counts` | `3d_counts` |
| `gpt_name_extractor` | `gpt_name_extractor` |
| `tokenized_sentences_with_probabilities` | `tokenized_sentences_with_probabilities` |
| `metadata_batch_ai` | `metadata_batch_ai` |

Gen2 (`davinci_gen2` JSON paths — current default):

| Process | Save folder |
|---------|-------------|
| `metadata_gen2` | `metadata_gen2` |
| `text_of_initiatives_gen2` | `text_of_initiatives_gen2` |
| `2d_counts_gen2` | `2d_counts_gen2` |
| `3d_counts_gen2` | `3d_counts_gen2` |
| `4d_counts_gen2` | `4d_counts_gen2` |
| `gpt_name_extractor_gen2` | `gpt_name_extractor_gen2` |
| `metadata_batch_ai_gen2` | `metadata_batch_ai_gen2` |

**Not registered:** `text_gen2` (class exists, not in registry).

Typical gen2 bundle:

```text
metadata_gen2,text_of_initiatives_gen2,2d_counts_gen2,3d_counts_gen2,4d_counts_gen2
```

### PDF → parquet (`input_kind=pdf`)

| Process | Save folder | Notes |
|---------|-------------|--------|
| `pdf_sha256` | `pdf_sha256` | Columns: `data_lake_path`, `md5_fingerprint`, `sha256`, `sha256_stripped_metadata`. Strip currently `garbage=4`, `deflate=True`. |
| `pdf_sha256_gs` | `pdf_sha256_gs` | Columns: `data_lake_path`, `md5_fingerprint`, `sha256`, `sha256_gs_ppmraw_72`. Ghostscript `ppmraw` @ 72 DPI via stdin (PDF stays in RAM). Requires `gs` on the Linode — `extract_script.sh` installs `ghostscript` via apt if missing. |

Also registered in code (not always listed here): `pdf_md5_sha256`.

Lake-final `runs/` **also** uses names that are **not** in `--processes`: `davinci_v1`, `davinci_gen2`, `davinci_v1_metadata_prediction`, `davinci_gen2_metadata_prediction`. Skill: `lake-final-runs`. Envelope: `schemas/run_entry.schema.json`.

Cannot mix JSON and PDF processes in the same **cloud** release.

### Speed bench (hash-only, local Mac)

Full table: [[pdf-sha256-speed-bench]]. Headline at **US\$0.52 / h** (`(min/1000)/60 × 0.52`):

| Method | min/1000 | US\$/1000 |
|--------|----------|-----------|
| g1 — `garbage=1`, `deflate=False` (old; head-1000) | **0.36** | **0.003** |
| g4 — `garbage=4`, `deflate=True` (head-1000) | **9.77** | **0.085** |
| gs — `ppmraw` @ 72 (head-1000) | **7.70** | **0.067** |
| gs — `ppmraw` @ 72 (first 500 of `sr_20260522`) | **11.7** | **0.101** |
| **gs weighted avg** (774 + 500) | **9.27** | **0.080** |

## Related

- Speed bench: [[pdf-sha256-speed-bench]]
- Idea (alternate visual hash): [[2026-09-16-pdf-render-ppm-sha256-pymupdf]]
- Decision: [[parallel-linode-flat-shard-parquet-2026-09-04]]
- Skill: `.cursor/skills/data-lake-pipeline/SKILL.md`
