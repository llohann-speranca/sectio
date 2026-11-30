---
kind: page
date: 2026-09-21
---
> Ingest copy of `leonardo-data-lake/wiki/concepts/retired-lake-consolidation.md` (original federated wiki is never modified).

# Retired lake consolidation scripts

`dataset_releases/_retired/*/consolidation/` (and sibling `manual_processes/consolidate_*`) are **historical only**. They used to build GOLDEN text / 3d / dashboard parquets after cloud JSON→parquet (e.g. `4_consolidate_text_of_initiatives.py` → `_concatenated.parquet`).

**Replacement:** [[dataset-augmentation-pipeline]] in `leonardo-davinci-consolidation` — node `concatenate_text` (and the rest of the augmentation DAG). Cortex hub: [[lc-consolidation]]. Lake skills already point retired end-to-end releases at `_retired/`; do not patch or re-run those consolidate scripts for new releases.

Evidence: 2026-09-21 — duplicated `text` in v_2D concatenated parquet came from bare `list.join` in the retired consolidator; live fix belongs on `concatenate_text` in davinci-consolidation.
