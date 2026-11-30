---
kind: decision
hub:
  - dataset-release-slice
date: 2026-09-04
---
> Ingest copy of `leonardo-data-lake/wiki/decisions/parallel-linode-flat-shard-parquet-2026-09-04.md` (original federated wiki is never modified).

# Standard data-lake pipeline: parallel Linode, flat release, shard in parquet names

User 2026-09-04 (authoritative).

1. **Standard entrypoint** is `dataset_releases/run_parallel_pipelines.py` / `SetupParallelPipelines.deploy_to_linode`. Skills (`leonardo-data-lake`, `data-lake-pipeline`) document this as Phase A. Older per-release `1_setup_*.py` scripts are legacy examples.
2. **`N=1` is a single Linode** — same code path as multi-shard; no separate single-instance workflow.
3. **One release folder** only: `dataset_releases/<release>/` with `json_list.parquet`, `json_list_{i}.parquet`, and `instance_{i}/` deploy packages. Do **not** create sibling top-level `dataset_releases/<release>_i/` or nested `parallel_pipeline_i/` for new work.
4. **One bucket prefix** for all shards: `data-lake-eda/<release>/…` (same `CLOUD_UPLOAD_FOLDER`).
5. **Disambiguation at parquet level:** `{process}_{folder}_{chunk}_{shard}.parquet` (always include shard, including `_0` when N=1). Example: `pdf_sha256_sr_20260522_0_1.parquet`.
6. **No manual `SERVER_IP` edits** — create Linodes, inject IP per shard `.env`, upload, start.
7. **Download / coverage** must assemble all `_{chunk}_{shard}` parts under one prefix and verify against the **full** roster (`json_list.parquet` or concat of `json_list_*.parquet`), never a single shard list when N>1. Legacy nested `parallel_pipeline_*` uses `ParallelPipelineOutputExtractor` only.

Related: [[dataset-release-slice]], skills `data-lake-pipeline` / `leonardo-data-lake`.
