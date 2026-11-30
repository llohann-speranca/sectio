---
kind: page
hub:
  - dataset-release-slice
  - dataset-release
repo:
  - leonardo-data-lake
---
> Ingest copy of `leonardo-data-lake/wiki/concepts/new-collections.md` (original federated wiki is never modified).

# Collections

Workspace: **`collections/`** in `leonardo-data-lake` (renamed from `new_collections/` on 2026-09-28). Skill (stub): `new-collection`. Decision: [[2026-10-12-schemas-and-collection-manifests-sot]].

## Definition

A **collection** is mainly a map from content **hashes** to report-identity **triples**:

```text
hash  →  (company name, report year, report type)
```

- **Hash (current):** `md5_fingerprint` (lake-final / Marek path may also use `sha256_stripped_metadata`).
- **Triple:** company name (often Compustat `conml` or vendor name), report year (`rfyear`), report type.
- Aligns with Marek’s new dataset-release / three-bucket lake model: staging `{collection_name}/` + lake-final preferred claim (`schemas/lake_stages.md`, `schemas/collection_manifest.schema.json`).

Not the same as a **cloud dataset release** under `dataset_releases/` (Linode JSONToParquet / PDF processes). Those remain on [[dataset-release-slice]] via `run_parallel_pipelines.py`.

## Collection manifests (SoT)

**Only SoT for the collection roster:** `collections/registry/{collection_name}.json` — shape `schemas/collection_manifest.schema.json`. Staging / lake-final may hold the same manifest under `{collection}/manifest.json` / `collection_manifests/`.

**Discontinued as SoT:** `leonardo-core/assets/data_lake_metadata/collection_registry.json` (historical seed only). Do not update core for new collections; do not treat re-seed-from-core as the ongoing workflow. Optional legacy helper: `collections/registry/seed_from_core_registry.py` (one-shot / archival). Enrich paths with `collections/registry/enrich_input_tables.py` against **lake** manifests.

## `priority_level` convention

Read / write **`priority_level` on the lake collection manifest** (`collections/registry/{name}.json`):

| Range | Reserved for |
|-------|----------------|
| **`priority_level > 100`** | **Purchased or annotated** sets (vendor buys, manual corrections, human-revised claims) — e.g. CR/SR/Nikkei/susreps (`888`/`999`); current handoff collection `vendors_20261008` |
| **`priority_level = 10`** | **URL-based** collections that are **not** under audition (e.g. `davinci_data_v5`, `davinci_data_v11_2022_update_refinitiv`) |
| `priority_level` low / `1` | Ordinary crawled public universes |
| **`priority_level = -1`** | **Reprocessing** (incl. `walter_*`) — never enters a dataset release; JSON outputs may still be used |
| `null` | Unset (decide before Marek release handoff) |

When building revision / annotation samples, **exclude md5s already present in any collection with `priority_level > 100`** so purchased/annotated identity wins. Do not assign `priority_level > 100` to crawl-only collections. Do not put `-1` collections on the Marek priority list.

## `status` convention

Lifecycle key on the same manifest (not Monday status). Known values: `active` | `preparation` | `audition` | `deferred` | `retired` | `never_release` | legacy prep labels. See `collections/registry/README.md`. Decision: [[2026-10-13-collection-status-and-priority]].

## Preparation

`collections/<id>/preparation/` is **phase 1** — everything **before processing** and before PDF cloud onboarding is treated as done. It may hold **acquisition steps and data** (purchase lists, crawl inputs, delivered tables) as well as annotation/QA cuts. Map-build / merge scripts that produce the claim are not preparation.

## Onboarding (phase 2)

**Onboarding** is when PDF binaries land in cloud storage and we build an **object URI → md5** map before moving them to lake-final (after Marek processing):

| Source | First landing |
|--------|----------------|
| Crawler | `golden-data-lake` (with DaVinci JSON) |
| Purchased / vendor / Nikkei | **`pdf-onboarding`** (`PDFs/nikkei_*`, `PDFs/sr_*`, …) — relocate from legacy `nikkei` via `lake-final-migrate`; delete `nikkei` with `NIKKEI_*` after verify; migrate PDFs to lake-final |

**lake-final jsons:** `lake-final/{md5}/jsons/{collection}/{basename}` from offline `json_metadata` (skill `lake-final-jsons`, creds `LAKE_FINAL_SETUP_*`). JSONs may land before PDFs. Basename collisions within a collection are either same-md5 reprocesses (collapse) or different md5s (separate folders).

Many URIs can share one md5 — keep **separate provenance per URI** (`provenance/provenance_{16hex}.json`; Nikkei card is the template; not under `outputs/`). Hash gap fills use `dataset_releases/` (e.g. `pdf_md5_sha256`). Skill: `new-collection` § Phase 2.

Intended to become standard for most cases; **content varies** by origin:

| Origin | Typical preparation |
|--------|---------------------|
| **Ad-hoc / post-process** (e.g. human revision after lake ingest) | Annotation sample, QA cut, triage lists |
| **Purchase** | Acquisition list + delivered metadata; drop md5s already in lake / purchased sets |
| **Crawl** | Acquisition inputs; crawler input checks / coverage cuts when that prep lives in-repo rather than Box alone |

Document prep (and where acquisition data lives) in the collection README. Example: `collections/refinitiv_revision_20260928/preparation/`. Skill: `new-collection`.

## Where to find input / output files

Collection I/O is **not** under `collections/` (that folder is research + registry manifests). Look here:

| Kind | Location |
|------|----------|
| **Collection manifest (SoT)** | `collections/registry/{name}.json` → `name`, `description`, `priority_level`, `input_table_file_name`, path hints, `box_folder_name`, … |
| **Core `collection_registry.json`** | **Discontinued** as roster SoT — historical seed only ([[2026-10-12-schemas-and-collection-manifests-sot]]) |
| **Marek Box crawl inputs/outputs** | `Box: Leonardo Data/Dataset development and Research/davinci_metadata_collection/{davinci\|davinci_gen2}/<box_folder>/input/` and `…/output/` |
| **Purchased / manual deliveries** | `Box: …/report_purchase_orders/delivered_metadata/` (SR/CR/Nikkei workbooks) |
| **Lake metadata (offline data)** | `leonardo-core/assets/data_lake_metadata/json_metadata_*.parquet` (not the collection roster) |
| **Lake objects (JSON/PDF)** | `golden-data-lake/davinci/<pdf_collection_name>/{json\|pdf}/…` (server paths often `/srv/data/mrei/davinci/…`) |
| **Workspace artifacts** | `collections/<id>/` (annotation samples, merge scripts, local parquets — usually gitignored) |

Notes:

- `.env` `BOX_DATA_PATH` often points at `…/Leonardo Data/Data`. The davinci_metadata_collection tree is under **`Leonardo Data/Dataset development and Research/`** (sibling of `Data/`), not under `Data/`. Prefer the absolute Box path above when resolving registry hints that start with `{BOX_DATA_PATH}/Dataset development…`.
- Box folder name can differ from `pdf_collection_name` (e.g. Refinitiv folder `refinitiv_urls_to_crawl_20250711` → collection `refinitiv_urls_to_crawl_20250702`). See `BOX_FOLDER_ALIASES` in `collections/registry/enrich_input_tables.py`.
- Marek’s prose runbook for names/descriptions: `Box: …/davinci_metadata_collection/davinci/README.md`.

## Documentation bar

Work under `collections/` must be well documented in-repo:

1. Folder contract: `collections/README.md`
2. Collection **manifest** `collections/registry/{name}.json` for each lake collection (SoT — not core registry)
3. Per-workspace `README.md` when building maps (inputs, outputs, how to run, blockers)
4. Script/notebook docstrings
5. Wiki `log/*.json` + `hot.json` on progress; expand skill `new-collection` when procedures stabilize

## Development workspaces

| Id | Path | Role |
|----|------|------|
| `sr_metadata_20260827` | `collections/sr_metadata_20260827/` | SR 20260827 × lake metadata merge; supports path-2 / Marek md5→metadata deliverable |
| `sr_20260929` | `collections/sr_20260929/` | Purchase/swap; `preparation/` EN IR/SR null-md5 list vs purchased gpt2 SR/IR |
| `refinitiv_revision_20260928` | `collections/refinitiv_revision_20260928/` | Ad-hoc; multi-URL annotation sample (~37 md5; ~35 also year-mismatch) |
| `refinitiv_year_mismatch_revision_20260929` | `collections/refinitiv_year_mismatch_revision_20260929/` | Ad-hoc; year-mismatch annotation sample (~9.4k md5) |
| `davinci_data_v11_2022_update_split` | `collections/davinci_data_v11_2022_update_split/` | Rebase v11 → url (`…_refinitiv`) + crawl (`…_crawl`) Marek request tables |
| `large_companies_crawl_revision_20261015` | `collections/large_companies_crawl_revision_20261015/` | Ad-hoc; v14+ large-firm (`at_usd>500`) cover-QA sample (100 md5; registered in delivered_metadata) |
| `refinitiv_20261015` | `collections/registry/refinitiv_20261015.json` | URL basic: v5 ∪ v11 `search_rank=-1`; null-gvkey audit → [[refinitiv-20261015-v5-null-gvkey]] |

## Related

- Hub: [[dataset-release-slice]]; cortex cycle: [[dataset-release]]
- Frozen inputs: skill `frozen-universes`
- Schema SoT: `schemas/` only ([[2026-10-12-schemas-and-collection-manifests-sot]]); start at `schemas/lake_stages.md`, `schemas/collection_manifest.schema.json`
- Logs: `wiki/log/2026-09-28-boot-new-collections.json`, `wiki/log/2026-09-28-collections-registry.json`, `wiki/log/2026-09-28-refinitiv-revision-annotation-sample.json`, `wiki/log/2026-09-28-refinitiv-year-mismatch-sample.json`, `wiki/log/2026-09-28-refinitiv-sample-script-priority-convention.json`, `wiki/log/2026-09-29-collections-preparation-step.json`, `wiki/log/2026-09-29-refinitiv-split-year-mismatch.json`
