---
kind: decision
hub:
  - dataset-release-slice
date: 2026-10-13
---
> Ingest copy of `leonardo-data-lake/wiki/decisions/2026-10-13-collection-status-and-priority.md` (original federated wiki is never modified).

# Collection `status` + priority rules for Marek handoff

User (authoritative) 2026-10-13. Roster SoT: `collections/registry/{name}.json`. Marek handoff for now: **collection name + priority_level**.

## Decisions

1. **`status` key** on every collection manifest that has a known lifecycle (schema documents the field).
2. **CDNR** (`cdnr_reports_20260219`, `cdnr_reports_second_try_20260302`): erase `priority_level`; `status: deferred` — not integrating soon.
3. **Refinitiv revision samples** (`refinitiv_revision_20260928`, `refinitiv_year_mismatch_revision_20260929`): `status: preparation` (keep intended high priority when they land).
4. **Vendor source collections under audition** (being replaced by `vendors_20261008` for current release): `nikkei_20260408`, `nikkei_part3_20260505`, `sr_20260522`, `sr_20260601`, `sr_20260929`, `susreps_20250913`, `cr_august_20250908`, `cr_reports_20250414` → `status: audition`.
5. **`refinitiv_urls_to_crawl_20250702`**: `status: audition` but **not** replaced by `vendors_20261008`.
6. **`vendors_20261008`**: new registry manifest; `status: active`; `priority_level: 999`; current Marek handoff collection.
7. **Reprocessing** (incl. all `walter_*`): `priority_level: -1`; `status: never_release` — never enters a release; JSON outputs may still be used.
8. **`davinci_data_v11_2022_update`**: `status: retired`; `priority_level: null` — superseded by `davinci_data_v11_2022_update_crawl` + `davinci_data_v11_2022_update_refinitiv`.
9. **Deferred ad-hoc manuals** (2026-10-13): `82_reports_for_llohann_20240711`, `futureio_for_llohann_20240801`, `huawei_20220214`, `kavin_lavazza_20230522`, `llohann_abb_20231129`, `llohann_europe_csp_futureio_20241125`, `llohann_kluber_20241220`, `marina_20230202` → `status: deferred`.
10. **URL band `priority_level: 10`**: URL-based collections not under audition — `davinci_data_v5`, `davinci_data_v11_2022_update_refinitiv` (`collection_type: url`).
11. **`davinci_gen2_v3_crawl_2025_update_part_2_20260104`**: input list by **Llohann** (noted in description).
12. **`sdg_bias_investigation_20221122`**: evaluation; `priority_level: -1`; `status: never_release`.
13. **Private-firm collections**: `davinci_data_v7_private_firms`, `davinci_data_v10_manual_private`, `davinci_data_v12_private_universe_2022_update` → `priority_level: -1`; `status: deferred` until ready to use private firms.
14. **`davinci_data_v2`**: description `Superseded by v5. Not in data lake.`; `status: retired` (v5 reset).

## Priority bands (confirmed)

| Value | Role |
|-------|------|
| `999` / `888` | Purchased / annotated preferred claim |
| `10` | URL-based, not under audition |
| `1` | Public crawls |
| `-1` | Never-release / evaluation / deferred private (do not compete in release) |
| `null` | Unset — decide before sending to Marek |

## Follow-up TODO leaves (personal board trunk 2852533441)

- `2879462627` — Verify futureio reports / stored data
- `2879446696` — Audit gvkeys in crawl lists created by Llohann (v14+)
