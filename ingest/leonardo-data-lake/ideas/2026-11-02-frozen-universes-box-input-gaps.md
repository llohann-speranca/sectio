---
kind: page
hub:
  - dataset-release
repo:
  - leonardo-data-lake
date: 2026-11-02
---
> Ingest copy of `leonardo-data-lake/wiki/ideas/2026-11-02-frozen-universes-box-input-gaps.md` (original federated wiki is never modified).

# Box `davinci_metadata_collection` inputs vs frozen-universes

Audit (2026-10-26 / affirmed 2026-11-02): compare Box
`Leonardo Data/Dataset development and Research/davinci_metadata_collection/**/input/`
to `s3://frozen-universes/{collection}/sources/{filename}` (schema: `schemas/lake_stages.md`).

## Verdict

**None** of the Box input files sit at the preferred per-collection `sources/` path. Many crawl/universe CSVs are already frozen under **regrouped** prefixes (`pre_v14_crawl_20261015/sources/`, `refinitiv_20261015/sources/`, `large_companies_crawl_revision_20261015/sources/`) or at legacy `{collection}/` roots. That is fine for those files.

## Deliberate absences (do not treat as gaps)

Missing **primary** Box inputs that are **intentionally** not in frozen-universes:

- Punctual / one-off requirements (may or may not be frozen later)
- Reprocessing / path-list requests — e.g. `davinci_gen2_*` reprocessing halves, Walter / Llohann probability path lists, `probs_for_llohann_*`, shell one-offs, matteo lists, `conml_only` companions

Do **not** bulk-upload these just to close the Box↔bucket diff.

## Must freeze later

| Box path | Target |
|----------|--------|
| `davinci/refinitiv_urls_to_crawl_20250711/input/urls_to_crawl_20250702.csv` | `s3://frozen-universes/refinitiv_urls_to_crawl_20250711/sources/urls_to_crawl_20250702.csv` (or the collection id chosen when that freeze runs) |

This is the **only** missing primary called out as obligatory. Related collection work: `collections/refinitiv_year_mismatch_revision_20260929/`, `collections/refinitiv_revision_20260928/`.

## Related

- Skill `frozen-universes`
- Hub [[dataset-release]] / concept new-collections
