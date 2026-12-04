---
id: determination:2026-12-01-sectio-mondayitem
isPartOf: hub:leonardo-wiki
type: Determination
title: Add mondayItem to the Sectio schema
actualStartDate: 2026-12-01
decidedOn: 2026-12-01
owner: person:llohann
supersededBy: decision:2026-12-01-leonardo-classes-v4
sources:
  - path: leonardo-wiki/docs/leonardo/schema.yaml
  - chat · cursor · package-2 · 2026-12-01 · session 7a4cd7e9-495a-4b6c-9028-f291b095516a · title "Package 2 agent contract"
---

# Add mondayItem to the Sectio schema

The Sectio vocabulary is closed. A new relation is added by decision.

**Decision:** declare `mondayItem` (kind `url`, cardinality many) on schema v3.

A value must be a full Monday.com item URL
`https://<tenant>.monday.com/boards/<board>/pulses/<item>`.
Work dependence is managed in Monday.com, not as a wiki relation
(`depends_on` / `blocks` are not schema relations).

This determination authorises the Leonardo Wiki vendored schema bump
and proposes the same change upstream to the Sectio DEV tree.
