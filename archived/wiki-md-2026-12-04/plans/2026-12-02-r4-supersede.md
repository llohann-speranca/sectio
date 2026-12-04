---
type: plan
id: plan:2026-12-02-r4-supersede
date: 2026-12-02
status: in progress
hub: leonardo-wiki
---

# R4 — supersede

Branch `wp/r4-supersede`.

## Acceptance

One transaction writes `supersedes` on the new page and `supersededBy` plus `actualEndDate` on the old page. A second claim is refused. Default search, query, and `list_pages` leave superseded pages out. The chain never shows the title of a page the caller cannot read.

## This step

- `POST /pages/supersede`, `POST /pages/unsupersede`, `POST /pages/supersession-chain`.
- The old page row is locked `FOR UPDATE` before the second write, so two claims cannot both succeed.
- A hub, or a page with no parent, is refused with `UNRESOLVED_TARGET`. A page that already has a successor, or an end date before today, is `SUPERSEDES_CLOSED`. A successor that starts before that end date is `SUPERSEDES_DATE_CONFLICT`. A loop is `CYCLE`.
- When the old page has no end date, the server sets it to the successor's start date, or today. An existing end date is kept.
- A property edit cannot change `supersededBy` or `supersedes`.
- MCP `supersede_page` and `unsupersede_page` need a write key, a reason, and `confirm: true`. `get_supersession_chain` is a read.
- The page banner reads the chain. A superseded sidebar row is grey. The query page has an "Include superseded" toggle.

## Not in this step

- The page-menu action that opens a new page already filled with the parent and properties. `supersede_page` can still create that page from `newPage`, as its own write, and then link the two pages in one transaction.
- The running image.

## Tests

`supersede-rules.spec.ts`: refusal codes, the second claim loses, the chain order, a restricted title, and a direct edit of the inverse. `parity.spec.ts` still passes.
