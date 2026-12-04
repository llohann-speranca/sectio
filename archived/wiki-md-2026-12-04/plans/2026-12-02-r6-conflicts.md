---
type: plan
id: plan:2026-12-02-r6-conflicts
date: 2026-12-02
status: in progress
hub: leonardo-wiki
---

# R6 — conflicts

Branch `wp/r6-conflicts`.

## Acceptance

Setting `contradicts` opens a conflict page. The page names both sides and an owner. It does not say which page is right. An agent cannot close one unless a person asked, in that person's words.

## This step

- A Conflicts hub is a Hub titled Conflicts, or a page whose id is `hub:conflicts`. A person creates it. The write does not.
- The conflict page is a Reference under that hub. `detectedBy` is `declared`. `between` holds the two ids. The owner is the effective owner of the page that declared the contradiction.
- `list_conflicts`, `open_conflict`, and `resolve_conflict`. The resolve tool requires `requested_by` and `request`.
- The page header shows a Conflict badge. The space list has a Resolve action with a reason.

## Not in this step

- The nightly job that compares `asserts`. That key stays undeclared.
- The running image.

## Tests

`conflict-rules.spec.ts`: a pair is the same in either order, a page cannot contradict itself, an agent cannot close without a person, and the close fields cannot be edited directly.
