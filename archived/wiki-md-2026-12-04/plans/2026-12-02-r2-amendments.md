---
type: plan
id: plan:2026-12-02-r2-amendments
date: 2026-12-02
status: in progress
hub: leonardo-wiki
---

# R2 — amendment register

Branch `wp/r2-amendments`.

## Acceptance

A note written before a version is cut lands on that version. Two editors' notes become `name: reason; name: reason`, and the first author is kept. An agent write without a reason is refused under the default policy. A contributor can set a reason within 24 hours. Someone who can read the audit log can set one later. The register never includes a page the caller cannot read. The page body does not contain the reason.

## This step

- Table `page_amend_notes`. The history recorder joins pending notes onto the next version, then deletes them.
- `POST /api/pages/amend-note`, `POST /api/pages/history/reason`, `POST /api/amendments/list`.
- MCP `list_amendments` and `set_version_reason`. `get_history` now checks that the caller can read the page.
- The page menu "Describe change" saves a note. History shows the reason, or "no reason". `/amendments` lists versions.
- Workspace setting `settings.amendReasonPolicy`: `optional`, `required_for_agents` (the default), or `required_for_all`.

## Not in this step

- A toast when someone leaves a page they edited, and the blocking modal for `required_for_all`.
- The running image. The table is created on the next deploy.

## Tests

`amend-reason.spec.ts`: 4 passed (join, policy, 24-hour window, restricted page dropped). `page-history-recorder.service.spec.ts`: 13 passed, including notes written onto the new version.
