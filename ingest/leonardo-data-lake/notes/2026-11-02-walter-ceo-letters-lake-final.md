---
kind: page
hub:
  - ceo-letters
date: 2026-11-02
---
> Ingest copy of `leonardo-data-lake/wiki/notes/2026-11-02-walter-ceo-letters-lake-final.md` (original federated wiki is never modified).

# Walter CEO letters + report classification in lake-final

Seed completed 2026-10-29 (verified quiet 2026-11-02). Plan: `~/.cursor/plans/walter_lake-final_upload_4dbe6928.plan.md`. Monday trunk: `2893830282`. Prior DB profiles: leonardo-eda `wiki/notes/2026-10-29-walter-ceo-letters-table-profiles.md`.

## What this data is

Walter Lerchner’s **Systems Lab / RCL** corpus: leadership (CEO/chair) letters extracted from sustainability / annual / integrated reports, plus his **canonical report identity** table (company × year × report type × slot).

Join key everywhere: **`md5_fingerprint`** of the PDF.

| Layer | What | Cardinality |
|-------|------|-------------|
| Letter extraction | Full letter text + extraction method/QA + firm/year denorm from Walter Postgres `letters_export_llohann` | **59,443** md5s (59,445 export rows; 2 collisions resolved by preferring `corpus` over `onboarding_sr_20260929`) |
| Report classification | `reports_canonical` identity + period fields joined from `reports` | **104,056** md5s |

Letter sources: `corpus` (~50k) and SR onboarding batch `onboarding_sr_20260929` (~9k). Bodies are the admitted leadership-letter text Walter’s pipeline produced (heuristic / contents-skip / LLM), not DaVinci sentences.

Report claims carry Walter’s primary-slot classification (`canonical_role`, `report_type`, `year`, `year_source`, `period_class`, `slot_year`, …) plus calendar periods when known (`fiscal_period_start` / `fiscal_period_end` as `YYYY-MM-DD`, `fiscal_year`, `fy_end_month`, `non_annual_period`).

## lake-final layout (PUT-only; no deletes)

```text
s3://lake-final/{md5}/
  {md5}.pdf                                          # assumed present; run inputs always this URI
  runs/ceo_letter_extraction_walter.json             # run_entry_v1 / ceo_letter_v1
  metadata/walter_reports_canonical_20261029.json    # metadata_entry (inferred)
```

Frozen source for claims (write-once):

```text
s3://frozen-universes/walter_reports_canonical_20261029/sources/reports_canonical_with_periods.parquet
```

Collection manifest: `collections/registry/walter_reports_canonical_20261029.json` (`priority_level: -1`, `status: never_release`). Do **not** write `outputs/metadata_final.json`.

## Process envelope (letters)

- `process_name` / pipeline file: `ceo_letter_extraction_walter`
- `content_schema`: `ceo_letter_v1` (`body_text`, `heading`, `signer`, `letter_source`, `extraction`, `fiscal_year`, …)
- `time_processed`: ISO from export `exported_at`
- `inputs`: always `s3://lake-final/{md5}/{md5}.pdf`
- Producer clone: `~/leonardo/codebase/leonardo-ceo-letter-extraction-walter` @ `00fda840866ecd6fc4b730c43bf789d5d767ca9a` (seeded from Box `Letter_Extraction_FINAL_20260614`; GitHub remote URL configured, push still pending)

## Final seed counts (2026-10-29)

| Object | written | exists (skipped) | total |
|--------|---------|------------------|-------|
| `runs/ceo_letter_extraction_walter.json` | 12,726 | 46,717 | 59,443 |
| `metadata/walter_reports_canonical_20261029.json` | 21,320 | 82,736 | 104,056 |

“Exists” = keys already present from an earlier pass in the same seed session (concurrent writer); resume used `--skip-existing`. No DeleteObject on any bucket.

## Code / ops

- Writers: `standard_processes/lake_final_runs/seed_ceo_letter_walter_runs.py`, `seed_metadata_claims.py`
- Detached launcher: `standard_processes/lake_final_runs/run_seed_disowned.sh` (`nohup` + `disown`)
- Export: `collections/walter_reports_canonical_20261029/preparation/export_walter_tables.py`
- Schema: `schemas/ceo_letter_v1.schema.json`; skill `lake-final-runs`

## Logs

- `wiki/log/2026-10-29-walter-ceo-letter-lake-final-seed.json` (initial seed commit)
- `wiki/log/2026-11-02-walter-lake-final-seed-complete.json` (this note + corrected counts)
