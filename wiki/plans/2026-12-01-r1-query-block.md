---
type: plan
id: plan:2026-12-01-r1-query-block
date: 2026-12-01
status: in progress
hub: leonardo-wiki
---

# R1 phase 2 — query block

Branch `wp/r1-query-block`.

## Acceptance

A page can contain a `leonardoQueryBlock`. The document stores `savedQueryId` and nothing else. Opening the page runs `POST /api/saved-queries/run` as the viewer, so a restricted page stays out. A public share does not contain the block or the id.

## This step

- Editor node `leonardoQueryBlock`, slash menu "Saved query".
- The node view lists saved queries when the block is empty, then renders the run as links.
- Server schema keeps the node. Search text and Word/Markdown export do not include the result rows.
- `ShareService` deletes the node before a page is published, the same way it deletes "recently updated" and "pages by label".

## Not in this step

- OR groups (R1 phase 3).
- The running image. The block appears after the next deploy.

## Tests

`apps/server` `src/leonardo/query/query-block.spec.ts` and `src/core/share/share.service.content.spec.ts`: 5 passed in the builder image. A uuid is kept, any other id becomes empty, search text omits the id, and a public copy omits the block. Client `tsc` reported no error in the new view.
