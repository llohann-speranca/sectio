---
type: plan
id: plan:2026-12-01-r1-phase-2-saved-queries
date: 2026-12-01
status: in progress
hub: leonardo-wiki
---

# R1 phase 2 — saved queries

Branch `wp/r1-saved-queries`.

## Acceptance

Met when a person in the query view and an agent calling `query_pages` or `run_saved_query` get the same pages for the same filters, and a restricted page never appears in either.

## This step

- Table `saved_queries`.
- `POST /api/pages/query` and `POST /api/saved-queries/create|update|delete|list|run`.
- MCP `query_pages`, `list_saved_queries`, `run_saved_query`.
- A saved run calls `SearchService.searchPage` with the stored filters, so the access check is the search check.
- Private queries are visible to the owner. Space queries are visible to members of that space. A space query with no space is visible to any member of the workspace. Only the owner can change or delete one.
- Browse sort: `updatedAt`, `title`, `createdAt`, or a text, date, or bool property.

## Not in this step

- The query view route and the Save button are `wiki/plans/2026-12-01-r1-query-view.md`.
- The Tiptap query block is `wiki/plans/2026-12-01-r1-query-block.md`.
- OR groups (R1 phase 3).
- The running image. The table migration runs on the next deploy.

## Tests

`src/leonardo/query`: visibility, sort refusals, and that `query` passes the same filters to search.
