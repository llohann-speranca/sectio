---
id: decision:2026-12-02-wiki-content-not-moved
isPartOf: service:leonardo-wiki
type: Decision
title: Wiki markdown stays in git
decidedOn: 2026-12-02
owner: person:llohann
isAbout:
  - hub:leonardo-wiki
externalRefs:
  - chat · cursor · 7a4cd7e9-495a-4b6c-9028-f291b095516a · 2026-12-02 · session 7a4cd7e9-495a-4b6c-9028-f291b095516a · title "R9 skills"
---
# Wiki markdown stays in git

`brain-query` and `brain-contribute` read and write the Leonardo Wiki through its MCP. They no longer drop files in `/srv/brain-inbox`.

**Decision.** Federated `wiki/**/*.md` stays in git. Pointing a skill at the MCP does not move a markdown page. A later move of one page is its own decision. The cutoff that would make the live wiki the only copy is not taken.

The MCP key stays in `/home/leonardo.data/leonardo/config/leonardo-wiki/lian-api-key`. A repo config names the loopback URL and does not contain the key. `scripts/install_lian_wiki_mcp.py` in leonardo-internal writes a gitignored `.mcp.json` from that file.
