---
type: idea
id: 2026-12-01-conversation-export
date: 2026-12-01
hub: leonardo-wiki
status: open
---

# Export conversations so provenance opens from any machine

Package 3 records, on each wiki write, which conversation touched the page: tool, host, workspace, conversation id, optional title. The seat comes from the API key.

Those ids only open on the machine that holds the transcript. Exporting and archiving conversations (Box or S3, keyed by conversation id) would let any reader open one from any host. That export is a large piece of work and is **not** part of Package 3.

Plan: `wiki/plans/2026-12-01-package-3-human-classes.md`.
