---
kind: page
hub:
  - dataset-release-slice
  - davinci
repo:
  - leonardo-data-lake
---
> Ingest copy of `leonardo-data-lake/wiki/concepts/refinitiv-20261015-v5-null-gvkey.md` (original federated wiki is never modified).

# Refinitiv 20261015 — v5 null-gvkey findings

Evidence log: [[2026-10-22-refinitiv-v5-null-gvkey-findings]]. Spot-check pack: Shared Data `l.dallagnol-speranca@imperial.ac.uk/refinitiv_v5_v2a_gvkey_n40_20261022/` (recipe in `leonardo-eda`).

## How `refinitiv_20261015` is built

Assembler: `collections/release_basics_20261015/preparation/assemble_release_basics.py` → `build_refinitiv`.

1. **Universe:** unique md5s in lake metadata from `davinci_data_v5` ∪ `davinci_data_v11_2022_update` with `search_rank = -1` → **40,491** rows.
2. **Left-join** lake `pdfurl` to Refinitiv input lists (unique on `pdfurl`):
   - v5: `REFINITIV_LIST.20220128`, `…20220323`, `Refinitiv_updated_20220505`, `Refinitiv_updated_0223.20230329`
   - v11: `refinitiv_pdfurl_updated_1023.csv`
3. List hit → `gvkey` / list name / year / `sources` = list filename. Miss → null `gvkey`, `sources` = `json_metadata_20260929.parquet`, `url` = lake `pdfurl` (often empty).

**Not applied** (unlike crawl revision basics): gen2 `n≥2`, ≠annual, institutional `pdfurl` drop, Compustat universe / `at_usd`.

## Size

| Set | Unique md5s |
|-----|------------:|
| `davinci_data_v5` (lake) | 38,192 |
| `refinitiv_20261015` roster | 40,491 |
| List-matched (non-null `gvkey`) | 24,701 |
| List non-match (null `gvkey`) | **15,790** |
| v11 `search_rank=-1` in roster | 2,327 (all matched a list; **0** null-gvkey) |

All **15,790** null-gvkey rows are **v5-only**.

## The 15,790 non-matches

| Slice | n | Note |
|-------|--:|------|
| No lake `pdfurl` | **14,081** | Cannot URL- or domain-match to lists |
| Has `pdfurl` | **1,709** | Almost none (~3–4) appear on v5/v11 list CSVs |

### Lake `source` (ingest tag on DaVinci JSON / metadata)

**No url (14,081):**

| source | n |
|--------|--:|
| local_pdf_feb2022 | 5,586 |
| local_pdf_march2022 | 5,040 |
| manual_CR3_may2022 | 3,209 |
| local_pdf_CR_1990s_may2022 | 151 |
| cr_sept_2023_manual_private_20231019 | 89 |
| manual_pdf_april2022 | 6 |

**Has url (1,709):** mostly same local tags + `google_search` (288), tiny Refinitiv-list tags.

`pdf_source_path` is under `/srv/data/scenci/` (`CR/`, `CR_2/`, `CR_3/`, `CR_1990s/`, `Manual/`, `CR_Sept_2023/`). Live S3 v5 JSON: `pdfurl` key present, value null for the no-url set. CSV of paths: Shared Data pack / recipe `refinitiv_v5_null_gvkey_pdf_source_paths.csv`.

## Domain match vs Refinitiv lists

Host/apex → unique list `gvkey`, denylist AWS/CloudFront/q4cdn/Azure blob/portals/etc.

- Filled **1,112** / 15,790 (7%) — only from the 1,709 with URLs (~65% of those).
- ~395 eligible hosts with no unique list map; ~200 blocked CDN/portal.
- vs GOLDEN v2A on those fills: ~1,021 agree / 29 disagree (parent–sub / shared IR).
- Does **not** recover the 14k (no domain in lake).

## GOLDEN v2A overlap (null-gvkey)

| | n |
|--|--:|
| In v2A with non-null `gvkey` | **10,942** (69.3%) |
| Absent from v2A | 4,848 |

All 10,942 are `davinci_data_v5`. v2A labels: `report_metadata_source=database_v1_1P1`, `davinci_version=davinci_gen2`. v2A `source` dominated by `local_pdf_feb2022` / `march2022` / `manual_CR3_may2022`.

Human spot-check: **n=40**, seed=42, first-5-pages concat (2×20), claimed entity from v2A — pack `refinitiv_v5_v2a_gvkey_n40_20261022`.

## Bottom line

v5 in this roster mixes Refinitiv-list URL downloads (the matched ~24.7k) with a large **local CR/manual PDF** dump whose empty `pdfurl` fails the list join. Null-gvkey is almost entirely that local slice, not a v11 gap.
