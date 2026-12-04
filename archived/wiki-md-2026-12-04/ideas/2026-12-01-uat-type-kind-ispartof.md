---
type: idea
id: 2026-12-01-uat-type-kind-ispartof
date: 2026-12-01
hub: leonardo-wiki
status: open
---

# UAT findings — type / kind / tree

From human UAT after Package 2 (`0.1.0-leonardo.9`).

## Type: fuse or rename

There are now two “types” in the UI:

1. **Sectio `type`** (ontology: `KnowledgeConcept`, `Determination`, `System`, …)
2. **Docmost / LT4 page type** (native Docmost type)

**Next:** either fuse them into one control, or **rename** the Sectio field so they are not both labelled “Type”. Sectio `type` currently does **not** appear as a search filter — it should (once naming is clear).

## Kind: narrow badge + filter

- Derived **kind** (`page` / `decision` / `log`) is too narrow for Sectio.
- UI shows `kind: {kind}` even on ordinary pages — **only show the kind badge when the node is not a page**.
- Kind values do **not** appear as a usable search filter today — fix filter options / wiring (search already has a Kind control that is empty or incomplete).

## Tree: `isPartOf` instead of folders

Ingest still builds a **folder structure** (`projects` / `concepts` / … under `system:*`). The intended hierarchy is **`isPartOf`** (and related refs), not Docmost parent folders.

**Next:** stop creating folder scaffolding on ingest; parent/sidebar tree (or a Sectio browser) should follow `isPartOf` (and backlinks), with folders only when a human makes them.
