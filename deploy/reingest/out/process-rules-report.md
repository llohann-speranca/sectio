# Process rules report (Package 3 re-ingest, stage B)

Process rules and step-by-step procedures are **not** wiki pages (Sectio rule 15;
plan §2). They belong in `AGENTS.md` or a skill (`SKILL.md` in git, linked from the
hub that uses it). Nothing below was written to the wiki. Human gate: confirm where
each item moves, then edit the git source.

## Summary

- Process files (whole file → AGENTS.md / skill): 17
- Process sections inside pages: 5
- Existing skills indexed (git): 114
- Sections compiled away because the data is now a property or a link: graph-links=38, monday-link=40, skill-pointer=37, source-paths=67

## 1. Whole files: lobe `AGENTS.md` / `README.md`

| File | Lines | Headings | Suggested home |
|------|-------|----------|----------------|
| `leonardo-caddy/wiki/README.md` | 11 | leonardo-caddy wiki (federated lobe) | repo `README.md`/`AGENTS.md` |
| `leonardo-ceo-letters/wiki/AGENTS.md` | 7 | Lobe wiki — leonardo-ceo-letters | repo `AGENTS.md` (lobe) |
| `leonardo-company-matching/wiki/AGENTS.md` | 7 | Lobe wiki — leonardo-company-matching | repo `AGENTS.md` (lobe) |
| `leonardo-core/wiki/AGENTS.md` | 7 | Lobe wiki — leonardo-core | repo `AGENTS.md` (lobe) |
| `leonardo-dashboard-backend-fastapi/wiki/AGENTS.md` | 7 | Lobe wiki — leonardo-dashboard-backend-fastapi | repo `AGENTS.md` (lobe) |
| `leonardo-dashboard-backend/wiki/AGENTS.md` | 7 | Lobe wiki — leonardo-dashboard-backend | repo `AGENTS.md` (lobe) |
| `leonardo-data-lake/wiki/AGENTS.md` | 9 | Lobe wiki — leonardo-data-lake | repo `AGENTS.md` (lobe) |
| `leonardo-davinci-consolidation/wiki/AGENTS.md` | 7 | Lobe wiki — leonardo-davinci-consolidation | repo `AGENTS.md` (lobe) |
| `leonardo-dynamic-maturity/wiki/AGENTS.md` | 7 | Lobe wiki — leonardo-dynamic-maturity | repo `AGENTS.md` (lobe) |
| `leonardo-eda/wiki/AGENTS.md` | 9 | Lobe wiki — leonardo-eda | repo `AGENTS.md` (lobe) |
| `leonardo-golden-retriever/wiki/AGENTS.md` | 7 | Lobe wiki — leonardo-golden-retriever | repo `AGENTS.md` (lobe) |
| `leonardo-llm-deployment/wiki/AGENTS.md` | 7 | Lobe wiki — leonardo-llm-deployment | repo `AGENTS.md` (lobe) |
| `leonardo-nodes/wiki/AGENTS.md` | 7 | Lobe wiki — leonardo-nodes | repo `AGENTS.md` (lobe) |
| `leonardo-post-crawler-processing/wiki/AGENTS.md` | 7 | Lobe wiki — leonardo-post-crawler-processing | repo `AGENTS.md` (lobe) |
| `leonardo-qualtrix/wiki/AGENTS.md` | 7 | Lobe wiki — leonardo-qualtrix | repo `AGENTS.md` (lobe) |
| `leonardo-visualization-v1/wiki/AGENTS.md` | 7 | Lobe wiki — leonardo-visualization-v1 | repo `AGENTS.md` (lobe) |
| `leonardo-visualizations/wiki/AGENTS.md` | 7 | Lobe wiki — leonardo-visualizations | repo `AGENTS.md` (lobe) |

## 2. Process sections found inside pages

Each section stays out of the target page body. Existing skills are matched first
(heading or file mentions); otherwise the suggestion is `AGENTS.md`.

| Source | Section | Lines | Chars | Suggested home |
|--------|---------|-------|-------|----------------|
| `leonardo-data-lake/wiki/concepts/cloud-pipeline-start-and-processes.md` | Cloud pipeline: start command + process registry | 8-13 | 441 | skill `data-lake-pipeline`, `lake-final-runs` (exists) |
| `leonardo-internal/wiki/concepts/llohann-standing-duties.md` | How to start work for him (agent checklist) | 223-233 | 533 | skill `hub-dataset-release`, `leonardo-data-lake` (exists) |
| `leonardo-internal/wiki/concepts/purchase-order-manifest.md` | Procedure skill | 25-31 | 250 | skill `leonardo-eda` (exists) |
| `leonardo-internal/wiki/projects/dataset-release.md` | Not on this checklist | 138-148 | 1034 | skill `build-index-from-manifest`, `data-lake-pipeline` (exists) |
| `leonardo-wiki/wiki/plans/2026-12-01-package-3-human-classes.md` | 2. Ontology glossary, skills, and process rules | 66-71 | 544 | `AGENTS.md` or a new skill |

## 3. Skills referenced by pages but without a git SKILL.md

- `leonardo-eda/subskills/create-review-sample`: named on data-requests; no github-skill link yet
- `leonardo-eda/subskills/deliver-3d-counts`: named on data-requests; no github-skill link yet
- `leonardo-eda/subskills/deliver-country-statistics-pptx`: named on data-requests; no github-skill link yet
- `leonardo-eda/subskills/deliver-golden-dataset`: named on data-requests, data-sharing; no github-skill link yet
- `leonardo-eda/subskills/transfer-pdf-from-md5`: named on data-requests, data-sharing; no github-skill link yet
- `leonardo-eda/subskills/use-compustat`: named on data-requests; no github-skill link yet
- `purchase_order_sr`: named on dataset-release; no github-skill link yet
