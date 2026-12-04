---
type: plan
id: plan:2026-12-01-r1-query-view
date: 2026-12-01
status: in progress
hub: leonardo-wiki
---

# R1 phase 2 — query view

Branch `wp/r1-query-view`.

## Acceptance

A person opens `/query` or `/s/:spaceSlug/query`, runs a property filter, and sees the pages `POST /api/pages/query` returns. Saving that filter and running it again calls `POST /api/saved-queries/run`, which uses the same search access check as MCP `query_pages` and `run_saved_query`.

A restricted page stays out of both. That check lives in `SearchService.searchPage`, which both paths call.

## This step

- Sidebar entry Query, routes `/query` and `/s/:spaceSlug/query`.
- One property filter (key, operator, value), sort, Run, Save, and a list of saved queries with Run.
- The request body is `queryRequest()` in `apps/client/src/leonardo/query/query-request.ts`. The page and a saved query send that same body.
- On a space route, sharing is limited to members of that space. On `/query`, the shared option is everyone in the workspace.

## Not in this step

- The Tiptap block `leonardoQueryBlock`. It stores only a saved query id and fetches under the viewer's access.
- OR groups (R1 phase 3).
- The running image. `/query` appears after the next deploy.

## Tests

`apps/client` `src/leonardo/query/query-request.test.ts`: equal filter, exists, comma list, boolean. 3 passed in the builder image (vitest 4.1.12). Client `tsc` reported no error in these files. The image's copy of the client is missing `agents-page`, which is a pre-existing import in `App.tsx`, not this page.
