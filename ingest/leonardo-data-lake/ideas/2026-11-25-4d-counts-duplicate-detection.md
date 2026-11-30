---
kind: page
hub:
  - davinci
repo:
  - leonardo-data-lake
date: 2026-11-25
---
> Ingest copy of `leonardo-data-lake/wiki/ideas/2026-11-25-4d-counts-duplicate-detection.md` (original federated wiki is never modified).

# 4d counts as near-duplicate report fingerprint

**Finding (2026-11-25):** Lakewide `4d_counts_gen2` rows (the `.* - .* - .*` initiative-count columns), treated as L2-normalized Float32 vectors, look **granular enough to flag same-report duplicates even when `md5_fingerprint` differs**.

## Evidence

- Indexed lakewide by_md5 4d in LanceDB (`is_ht` / `is_crawl` seeded); searched vendors HT vs crawl-origin md5s with cosine ANN.
- **Exact cosine = 1.0** (4 pairs): after reading `tokenised_sentences` / `sentences` from golden-data-lake JSON, **3/4** were clear same-report duplicates (Cofinimmo 2019; shared 2019 annual; BayWa Sustainability Report 2023). The 4th shared BayWa 2023 SR title but mismatched field/`n_tok` (different parse), not a random false match.
- Cosine **> 0.995** but **&lt; 1.0** (334 unique not-crawl HT, best crawl partner): almost all **different** reports on first-50 sentence spot-check — high cosine alone is not enough; **exact 4d identity (cos = 1)** is the useful duplicate signal in this trial.
- Exact md5 membership and loose cosine (≥0.98) produced many false positives (hub crawl vectors, sparse shared patterns).

## Practical read

Use **identical (or float-exact) 4d count vectors** as a same-report / remux detector across collections when PDF bytes differ. Do not treat “high but not exact” 4d cosine as duplicate proof without text confirmation.

**Caveat:** cosine = 1 on L2-normalized 4d vectors does **not** by itself imply the raw 4d count rows are equal (they can be positive scalar multiples). **Cosine = 1 plus matching `n_predicted_initiatives` on both sides** is the stronger same-4d / same-report gate used in the spot-checks that held up.

## Artifacts

- Box-mirror: `GOLDEN Dataset/_lakewide_4d_counts_20261125/`
  - `vendors_ht_crawl_4d_cosine_gt098_20261125.parquet`
  - `sentence_spotcheck_cos1_20261125/`
  - `sentence_spotcheck_cos_gt0995_20261125/`
- Work LanceDB: `$DATA_PATH/dataset_releases/lakewide_4d_counts_20261125/lancedb_4d_counts`
- Scripts: `analyses/lakewide_4d_counts_20261125/`
