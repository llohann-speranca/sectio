---
type: idea
id: 2026-12-01-organization-tree-general
date: 2026-12-01
hub: leonardo-wiki
status: open
---

# Organization tree in the General space

Leonardo Centre, then Labs as Teams, then People with `isPartOf` set to their Lab.

The Data Lab space links to its Lab page through `isAbout`. `isPartOf` stays within one space, so a person page in General is not a child of a Data Lab hub.

Person pages carry `email`, which maps to the workspace user so verification requests reach a real account. `owner` on any page is a reference to a Person page, not a parent link, so owners can live in General while the pages they audit live in Data Lab.

Filed from Package 3. Not built in that package. Plan: `wiki/plans/2026-12-01-package-3-human-classes.md`.
