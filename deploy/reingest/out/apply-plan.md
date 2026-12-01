# Apply plan (Package 3, stage D)

Mode: **dry-run**. Source: `out/manifest.jsonl` (176 pages).
No folder scaffolds are created; parent = `isPartOf` from the tree.

## Summary

- Actions: {'update': 139, 'create': 36, 'skip:general-space': 1}
- Live pages read: 237
- Type remaps on update: {'Reference→Hub': 2, 'Reference→Event': 1, 'Hub→Programme': 10, 'Hub→Project': 27, 'Reference→Proposal': 15, 'Hub→Service': 13, 'Reference→Service': 2, 'Reference→Decision': 1}
- Pages with externalRefs: 59; total refs: 269
- Soft-delete candidates (Source/System, scaffolds, Codebase hub): 97
- Live pages kept but not in the manifest: 0

## Soft-delete (only when not dry-run)

- folder scaffold (no id): 69
- repo page → github link on a hub: 13
- `# Moved` stub → altLabel on the page it points to: 6
- duplicate of a manifest page (old id kept as altLabel): 3
- not a page (skip: skip:legacy catalog replaced by the isPartOf tree): 2
- not a page (process-rules: skip:process): 2
- legacy Codebase hub: 1
- not a page (skip: skip:day (not a page)): 1

## Pages

| Action | Page | Class | Parent | Remap | Body | Refs |
|---|---|---|---|---|---|---|
| update | `hub:ai-automation` | Hub | `` |  | 2249 | 5 |
| update | `hub:data-delivery` | Hub | `` | Reference→Hub | 5376 | 12 |
| update | `hub:data-development` | Hub | `` | Reference→Hub | 1425 | 8 |
| create | `hub:platforms-and-infrastructure` | Hub | `` |  | 321 | 11 |
| skip:general-space | `person:llohann` | Person | `` |  | 972 | 0 |
| update | `decision:data-deliveries-monday-2026-08-17` | Decision | `hub:data-delivery` |  | 2073 | 0 |
| update | `decision:docmost-lt4-sot-2026-11-30` | Decision | `hub:ai-automation` |  | 1212 | 0 |
| create | `decision:gastown-beads-sot-2026-11-28` | Decision | `hub:ai-automation` |  | 1601 | 0 |
| update | `decision:ideas-and-day-tree-2026-08-17` | Decision | `hub:ai-automation` |  | 2593 | 0 |
| update | `decision:wiki-cutover-and-public-welcome-2026-11-30` | Decision | `hub:ai-automation` |  | 1656 | 0 |
| update | `event:2026-08-26-friendly-point-ju` | Event | `hub:data-delivery` | Reference→Event | 1255 | 0 |
| update | `event:ai-integration-brainstorming-2026-10-23` | Event | `hub:ai-automation` |  | 6403 | 0 |
| update | `event:ai-integration-plan-proposal-2026-10` | Event | `hub:ai-automation` |  | 5560 | 0 |
| update | `event:ai-integration-plan-proposal-2026-11` | Event | `hub:ai-automation` |  | 7918 | 0 |
| update | `event:data-meeting-2026-10-22` | Event | `hub:ai-automation` |  | 7653 | 0 |
| create | `event:mail-nina-irp-kpi` | Event | `hub:data-delivery` |  | 723 | 0 |
| update | `hub:data-lab` | Hub | `hub:data-delivery` |  | 1372 | 8 |
| update | `hub:data-platforms` | Hub | `hub:platforms-and-infrastructure` |  | 4435 | 17 |
| update | `hub:dataset-release` | Hub | `hub:data-delivery` |  | 7626 | 17 |
| update | `hub:lc-consolidation` | Hub | `hub:data-development` |  | 2393 | 4 |
| update | `programme:business-impact-lab` | Programme | `hub:data-delivery` | Hub→Programme | 481 | 2 |
| update | `programme:chemical-lab` | Programme | `hub:data-delivery` | Hub→Programme | 516 | 2 |
| update | `programme:country-lab` | Programme | `hub:data-delivery` | Hub→Programme | 505 | 2 |
| update | `programme:fashion-lab` | Programme | `hub:data-delivery` | Hub→Programme | 546 | 2 |
| update | `programme:impact-finance-lab` | Programme | `hub:data-delivery` | Hub→Programme | 621 | 2 |
| update | `programme:leadership-lab` | Programme | `hub:data-delivery` | Hub→Programme | 988 | 2 |
| update | `programme:research-collaborations` | Programme | `hub:data-delivery` | Hub→Programme | 538 | 7 |
| update | `programme:social-impact-lab` | Programme | `hub:data-delivery` | Hub→Programme | 529 | 2 |
| update | `programme:strategy-2030` | Programme | `hub:data-delivery` | Hub→Programme | 626 | 4 |
| update | `programme:systems-lab` | Programme | `hub:data-delivery` | Hub→Programme | 722 | 4 |
| update | `project:audit` | Project | `hub:data-development` | Hub→Project | 583 | 1 |
| update | `project:catastrophe-recovery` | Project | `hub:data-development` | Hub→Project | 2554 | 3 |
| update | `project:ceo-letters` | Project | `hub:data-delivery` | Hub→Project | 866 | 5 |
| update | `project:company-matching` | Project | `hub:data-development` | Hub→Project | 1746 | 6 |
| update | `project:data-architecture` | Project | `hub:data-delivery` | Hub→Project | 3420 | 6 |
| update | `project:data-sharing` | Project | `hub:data-delivery` | Hub→Project | 2358 | 6 |
| update | `project:gvkey-matching` | Project | `hub:data-development` | Hub→Project | 716 | 1 |
| update | `project:industry-report` | Project | `hub:data-delivery` | Hub→Project | 750 | 5 |
| update | `project:irp-2026` | Project | `hub:data-delivery` | Hub→Project | 17274 | 10 |
| update | `project:kpi-extraction` | Project | `hub:data-delivery` | Hub→Project | 735 | 4 |
| update | `project:megazord` | Project | `hub:data-delivery` | Hub→Project | 960 | 4 |
| update | `project:name-matching` | Project | `hub:data-development` | Hub→Project | 1081 | 1 |
| update | `project:optimal-portfolio` | Project | `hub:data-development` | Hub→Project | 1059 | 1 |
| update | `project:sql-database` | Project | `hub:data-delivery` | Hub→Project | 1897 | 5 |
| update | `project:transferability` | Project | `hub:data-development` | Hub→Project | 975 | 7 |
| update | `proposal:2026-11-20-bookstack-federated-wiki` | Proposal | `hub:ai-automation` | Reference→Proposal | 3959 | 0 |
| update | `reference:gastown-adoption-scope-2026-11-28` | Reference | `hub:ai-automation` |  | 3507 | 0 |
| update | `reference:wordpress-mcp-auth` | Reference | `hub:platforms-and-infrastructure` |  | 3395 | 0 |
| update | `service:annotation-platform` | Service | `hub:platforms-and-infrastructure` | Hub→Service | 5632 | 2 |
| update | `service:data-requests` | Service | `hub:data-delivery` | Hub→Service | 3395 | 5 |
| update | `service:davinci` | Service | `hub:data-delivery` | Hub→Service | 2316 | 9 |
| update | `service:dynamic-dashboard` | Service | `hub:data-delivery` | Hub→Service | 3613 | 9 |
| update | `service:help-desk` | Service | `hub:data-delivery` | Hub→Service | 476 | 2 |
| create | `service:leonardo-brain` | Service | `hub:ai-automation` |  | 940 | 0 |
| create | `service:leonardo-caddy` | Service | `hub:platforms-and-infrastructure` |  | 536 | 0 |
| create | `service:leonardo-data` | Service | `hub:platforms-and-infrastructure` |  | 4309 | 0 |
| update | `service:leonardo-nodes` | Service | `hub:ai-automation` | Hub→Service | 486 | 14 |
| create | `service:leonardo-utils` | Service | `hub:data-development` |  | 250 | 0 |
| update | `service:leonardo-wiki` | Service | `hub:ai-automation` | Hub→Service | 1462 | 2 |
| update | `service:lian` | Service | `hub:ai-automation` | Reference→Service | 1252 | 0 |
| update | `service:lisa` | Service | `hub:ai-automation` | Reference→Service | 813 | 0 |
| update | `service:tbl-platform` | Service | `hub:data-delivery` | Hub→Service | 1274 | 1 |
| update | `decision:2026-09-23-marek-lake-handover` | Decision | `project:data-architecture` |  | 1061 | 0 |
| create | `decision:2026-10-12-collection-registry-discontinued` | Decision | `project:data-architecture` |  | 686 | 0 |
| update | `decision:2026-10-12-davinci-metadata-sources-protocol` | Decision | `project:data-architecture` |  | 3380 | 0 |
| update | `decision:2026-10-12-schemas-and-collection-manifests-sot` | Decision | `project:data-architecture` |  | 2579 | 0 |
| create | `decision:2026-12-01-leonardo-classes-v4` | Decision | `service:leonardo-wiki` |  | 1301 | 1 |
| update | `decision:2026-12-01-sectio-mondayitem` | Decision | `service:leonardo-wiki` | Reference→Decision | 566 | 1 |
| create | `decision:catastrophe-recovery-2026-08-13` | Decision | `project:catastrophe-recovery` |  | 3302 | 0 |
| create | `decision:codebase-rescan-2026-08-13` | Decision | `hub:dataset-release` |  | 2393 | 0 |
| create | `decision:data-architecture-2026-08-13` | Decision | `project:data-architecture` |  | 982 | 0 |
| create | `decision:data-path-scratch-2026-10-05` | Decision | `service:leonardo-data` |  | 767 | 0 |
| update | `decision:data-platforms-2026-08-13` | Decision | `hub:data-platforms` |  | 6623 | 0 |
| update | `decision:dataset-release-ontology` | Decision | `hub:dataset-release` |  | 2913 | 0 |
| update | `decision:identity-off-intake-2026-08-13` | Decision | `project:megazord` |  | 1463 | 0 |
| update | `decision:json-to-parquet-dropped-2026-08-13` | Decision | `hub:dataset-release` |  | 1276 | 0 |
| update | `decision:lake-object-model-2026-09-29` | Decision | `project:data-architecture` |  | 4646 | 0 |
| update | `decision:lc-consolidation-tree-2026-08-17` | Decision | `hub:lc-consolidation` |  | 1621 | 0 |
| update | `decision:lc-ingest-name-2026-08-13` | Decision | `hub:dataset-release` |  | 612 | 0 |
| create | `decision:llohann-duties-release-split-2026-11-05` | Decision | `hub:dataset-release` |  | 1058 | 0 |
| create | `decision:rfyear-period-end-month-le-6-2026-10-28` | Decision | `hub:dataset-release` |  | 2014 | 0 |
| create | `decision:rfyear-specified-or-jan-may-t-minus-1-2026-11-18` | Decision | `hub:dataset-release` |  | 5172 | 0 |
| update | `decision:tbl-detached-2026-08-13` | Decision | `service:tbl-platform` |  | 1003 | 0 |
| create | `decision:tbl-maintenance-ours-2026-10-26` | Decision | `service:tbl-platform` |  | 1114 | 0 |
| update | `decision:text-pipeline-dropped-2026-08-13` | Decision | `hub:dataset-release` |  | 1061 | 0 |
| update | `decision:wiki-day-always-log-2026-10-05` | Decision | `service:leonardo-data` |  | 1118 | 0 |
| update | `event:data-meeting-2026-11-05` | Event | `hub:data-lab` |  | 952 | 0 |
| update | `event:data-meeting-2026-11-19` | Event | `service:annotation-platform` |  | 10092 | 0 |
| update | `event:log` | Event | `hub:dataset-release` |  | 28939 | 0 |
| create | `event:mail-audition-web-platform` | Event | `service:annotation-platform` |  | 343 | 0 |
| update | `event:mail-data-infra-new-collections-2026-10-08` | Event | `hub:dataset-release` |  | 3144 | 0 |
| update | `event:mail-kevin-data-infrastructure-framework-2026-11-19` | Event | `project:data-architecture` |  | 6073 | 0 |
| update | `event:mail-sr-com-deliveries-2025-2026` | Event | `hub:dataset-release` |  | 1109 | 0 |
| update | `event:meeting-spin-out-2026-11-10` | Event | `hub:data-lab` |  | 4646 | 0 |
| update | `event:sr-20260827-coverage-analysis` | Event | `service:data-requests` |  | 4205 | 0 |
| update | `project:auth-unification` | Project | `hub:data-platforms` | Hub→Project | 1388 | 5 |
| update | `project:bleeding-edge-experiments` | Project | `hub:lc-consolidation` | Hub→Project | 753 | 1 |
| update | `project:database` | Project | `hub:data-platforms` | Hub→Project | 970 | 1 |
| update | `project:dataset-augmentation-pipeline` | Project | `hub:lc-consolidation` | Hub→Project | 1913 | 1 |
| update | `project:dataset-release-slice` | Project | `hub:dataset-release` | Hub→Project | 3100 | 1 |
| update | `project:frontend` | Project | `hub:data-platforms` | Hub→Project | 944 | 1 |
| update | `project:iretriever` | Project | `hub:data-platforms` | Hub→Project | 865 | 1 |
| update | `project:leonardo-davinci-consolidation` | Project | `hub:lc-consolidation` | Hub→Project | 431 | 0 |
| update | `project:nginx` | Project | `hub:data-platforms` | Hub→Project | 609 | 1 |
| update | `project:predicted-company-name-pipeline` | Project | `hub:lc-consolidation` | Hub→Project | 992 | 1 |
| update | `project:push-and-pull-to-lake` | Project | `hub:dataset-release` | Hub→Project | 1186 | 1 |
| update | `project:simone-pipeline` | Project | `hub:lc-consolidation` | Hub→Project | 1552 | 1 |
| update | `proposal:2026-08-21-rename-repo-leonardo-data-lake` | Proposal | `service:leonardo-data` | Reference→Proposal | 481 | 0 |
| update | `proposal:2026-08-24-four-stage-lake-json-schema` | Proposal | `project:data-architecture` | Reference→Proposal | 2393 | 0 |
| update | `proposal:2026-09-07-sr-purchase-sha256-lake-handoff` | Proposal | `service:data-requests` | Reference→Proposal | 4721 | 0 |
| update | `proposal:2026-09-15-marek-new-lake-architecture-awaiting-matteo` | Proposal | `project:data-architecture` | Reference→Proposal | 787 | 0 |
| update | `proposal:2026-09-23-marek-lake-handover-workflow` | Proposal | `project:data-architecture` | Reference→Proposal | 1246 | 0 |
| update | `proposal:2026-09-29-lake-object-model-final` | Proposal | `project:data-architecture` | Reference→Proposal | 562 | 0 |
| update | `proposal:2026-10-13-marek-handoff-collection-priority-list` | Proposal | `hub:dataset-release` | Reference→Proposal | 741 | 0 |
| update | `proposal:2026-11-02-frozen-universes-box-input-gaps` | Proposal | `hub:dataset-release` | Reference→Proposal | 1654 | 0 |
| update | `proposal:2026-11-25-4d-counts-duplicate-detection` | Proposal | `service:davinci` | Reference→Proposal | 2111 | 0 |
| create | `proposal:2026-11-25-weknora-docs-platform` | Proposal | `hub:dataset-release` |  | 1354 | 0 |
| create | `proposal:2026-12-01-conversation-export` | Proposal | `service:leonardo-wiki` |  | 502 | 0 |
| create | `proposal:2026-12-01-drop-empty-stakeholders` | Proposal | `hub:dataset-release` |  | 9258 | 0 |
| update | `proposal:2026-12-01-leonardo-datasets` | Proposal | `project:data-sharing` | Reference→Proposal | 23664 | 0 |
| create | `proposal:2026-12-01-openmirror` | Proposal | `programme:research-collaborations` |  | 8309 | 0 |
| create | `proposal:2026-12-01-organization-tree-general` | Proposal | `service:leonardo-wiki` |  | 628 | 0 |
| create | `proposal:2026-12-01-package-3-human-classes` | Proposal | `service:leonardo-wiki` |  | 8930 | 0 |
| create | `proposal:2026-12-01-skills-agents-wiki-sot` | Proposal | `service:leonardo-wiki` |  | 498 | 0 |
| create | `proposal:2026-12-01-tier-a-wiki-pages` | Proposal | `service:leonardo-wiki` |  | 4023 | 0 |
| create | `proposal:2026-12-01-top-hubs-vs-box` | Proposal | `service:leonardo-wiki` |  | 463 | 0 |
| create | `proposal:2026-12-01-uat-type-kind-ispartof` | Proposal | `service:leonardo-wiki` |  | 1268 | 0 |
| create | `proposal:2026-12-01-using-leonardo-docs` | Proposal | `service:leonardo-wiki` |  | 2432 | 0 |
| update | `proposal:roadmap` | Proposal | `service:leonardo-wiki` | Reference→Proposal | 19406 | 0 |
| update | `reference:2026-10-29-walter-ceo-letters-table-profiles` | Reference | `project:ceo-letters` |  | 2960 | 0 |
| create | `reference:2026-11-02-collection-priorities-and-descriptions` | Reference | `hub:dataset-release` |  | 19481 | 0 |
| update | `reference:2026-11-02-walter-ceo-letters-lake-final` | Reference | `project:ceo-letters` |  | 3734 | 0 |
| update | `reference:2026-11-17-spin-out-ownership-deck` | Reference | `hub:dataset-release` |  | 2412 | 0 |
| create | `reference:2026-11-18-rfyear-again-matteo-settled` | Reference | `hub:dataset-release` |  | 2460 | 0 |
| update | `reference:box-sign-ndas` | Reference | `service:data-requests` |  | 3248 | 0 |
| update | `reference:crawled-pdf-filename-disambiguator` | Reference | `service:davinci` |  | 3152 | 0 |
| update | `reference:hetzner-platforms-inventory` | Reference | `service:dynamic-dashboard` |  | 6317 | 0 |
| update | `reference:imperial-onedrive` | Reference | `service:leonardo-data` |  | 1401 | 0 |
| update | `reference:labs-discovery` | Reference | `hub:data-platforms` |  | 1243 | 0 |
| update | `reference:lc-ingest` | Reference | `hub:lc-consolidation` |  | 3164 | 0 |
| update | `reference:lid` | Reference | `project:company-matching` |  | 1907 | 0 |
| update | `reference:llohann-standing-duties` | Reference | `hub:dataset-release` |  | 11796 | 0 |
| update | `reference:members` | Reference | `project:data-architecture` |  | 1531 | 0 |
| update | `reference:monday-account` | Reference | `service:data-requests` |  | 1413 | 0 |
| update | `reference:monday-mcp-auth` | Reference | `service:leonardo-data` |  | 2780 | 0 |
| update | `reference:no-ssh-annotator-options-2026-10-26` | Reference | `service:annotation-platform` |  | 6007 | 0 |
| create | `reference:no-ssh-annotators-thread-2026-10-26` | Reference | `service:annotation-platform` |  | 1334 | 0 |
| update | `reference:purchase-order-manifest` | Reference | `hub:dataset-release` |  | 924 | 0 |
| update | `reference:retired-lake-consolidation` | Reference | `hub:lc-consolidation` |  | 789 | 0 |
| create | `reference:sr-20260827-coverage-v2-downloads` | Reference | `service:data-requests` |  | 540 | 0 |
| update | `service:caddy` | Service | `hub:data-platforms` | Hub→Service | 2407 | 4 |
| update | `service:cybersecurity` | Service | `hub:data-platforms` | Hub→Service | 2258 | 3 |
| update | `service:embeddings` | Service | `hub:data-platforms` | Hub→Service | 1220 | 5 |
| update | `service:retriever` | Service | `hub:data-platforms` | Hub→Service | 4321 | 13 |
| update | `service:static-dashboard` | Service | `hub:data-platforms` | Hub→Service | 5136 | 7 |
| update | `decision:2026-10-13-collection-status-and-priority` | Decision | `project:dataset-release-slice` |  | 3576 | 0 |
| update | `decision:dviz-wp-cutover-2026-09-21` | Decision | `project:frontend` |  | 640 | 0 |
| update | `decision:gp-premium-defer-contributor-2026-11-17` | Decision | `service:cybersecurity` |  | 1742 | 0 |
| create | `decision:parallel-linode-flat-shard-parquet-2026-09-04` | Decision | `project:dataset-release-slice` |  | 1428 | 0 |
| update | `decision:retriever-canonical-2026-08-13` | Decision | `service:retriever` |  | 2172 | 0 |
| update | `proposal:2026-09-16-pdf-render-ppm-sha256-pymupdf` | Proposal | `project:dataset-release-slice` | Reference→Proposal | 1301 | 0 |
| update | `proposal:2026-10-02-data-lake-process-registry` | Proposal | `project:dataset-release-slice` | Reference→Proposal | 1414 | 0 |
| update | `proposal:2026-10-02-lake-final-runs-process-name` | Proposal | `project:dataset-release-slice` | Reference→Proposal | 1550 | 0 |
| create | `proposal:2026-12-01-box-transverse` | Proposal | `service:embeddings` |  | 3216 | 0 |
| update | `reference:auth-stores` | Reference | `project:auth-unification` |  | 1271 | 0 |
| update | `reference:auth-unification-plan-2026-10-23` | Reference | `project:auth-unification` |  | 4662 | 0 |
| create | `reference:cloud-pipeline-start-and-processes` | Reference | `project:dataset-release-slice` |  | 4483 | 0 |
| update | `reference:data-inventory` | Reference | `project:auth-unification` |  | 3870 | 0 |
| update | `reference:dviz-production-deploy` | Reference | `project:frontend` |  | 5129 | 0 |
| update | `reference:new-collections` | Reference | `project:dataset-release-slice` |  | 9354 | 0 |
| update | `reference:pdf-sha256-speed-bench` | Reference | `project:dataset-release-slice` |  | 4002 | 0 |
| update | `reference:refinitiv-20261015-v5-null-gvkey` | Reference | `project:dataset-release-slice` |  | 3425 | 0 |
| update | `reference:retriever-production-deploy` | Reference | `service:retriever` |  | 7813 | 0 |
| update | `reference:visualization-v1-production` | Reference | `service:static-dashboard` |  | 5476 | 0 |
| update | `reference:wordfence-triage-2026-11-17` | Reference | `service:cybersecurity` |  | 4641 | 0 |
| update | `reference:wp-user-roles` | Reference | `service:cybersecurity` |  | 2733 | 0 |
