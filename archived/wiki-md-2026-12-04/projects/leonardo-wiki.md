---
type: project
id: leonardo-wiki
status: In Progress
priority: High
owner: Llohann Dallagnol Speranca
monday_board: "5030711294"
monday_items: ["2922328547"]
repos: ["leonardo-wiki"]
skills_local: []
skills_repo: []
agent_ready: ask-human
definition_of_done: "Empty Docmost LT4-based Leonardo Wiki running on leonardo.data :3200 with Claude AI, structured properties, hub gate, ACL leak inventory green; Access-gated wiki.leonardocentre.org; contribution started."
depends_on: []
blocks: []
tree: ai-automation
---

# Leonardo Wiki

Centre knowledge wiki based on **Docmost LT4** (AGPL). Code is public (`lsperanca-imperial/leonardo-wiki`); **content is internal**. Sectio paradigms are a source of ideas — see [[../roadmap|roadmap]] — not a ground-up rewrite.

Parent routing: cortex [[ai-automation]] (knowledge-database lane).

## Next agent action

The instance is up. Loopback `http://127.0.0.1:3200` answers, and the live hub is [Leonardo Wiki](https://wiki.leonardocentre.org/s/data-lab/p/MkUzWiX5Vx) (`01a230ff-e725-745e-8b4a-6df9aedaac6e`) under `hub:ai-automation` in Data Lab. The running image is `leonardo-wiki:0.1.0-leonardo.12`, built 2 December 2026. `leonardo` has moved on (R1–R9 are in that image; the 3 December upstream merge and the project-page helper are not).

**Cutoff taken 2026-12-04.** Live wiki is SoT. Federated markdown archived under `archived/wiki-md-2026-12-04/`.

1. Rebuild and roll (`deploy/build.sh`, then `deploy/up.sh`) so loopback serves the current tree, including the MCP helper that tells an agent to register this page in `AGENTS.md`. Ask first. Recreating the container takes the wiki down briefly.
2. After-cutoff parent review: read every `isPartOf` and move wrong parents **live**. Checklist archive: `archived/wiki-md-2026-12-04/plans/2026-12-03-cutoff-checklist.md`.
3. Still open: a real backup (the restore drill found no dump), Imperial sign-in.

## Ops

| What | Path |
|------|------|
| Repo | `/home/leonardo.data/leonardo/codebase/leonardo-wiki` |
| Secrets | `/home/leonardo.data/leonardo/config/leonardo-wiki/leonardo-wiki.env` |
| Data | `/home/leonardo.data/var/leonardo-wiki` |
| Loopback | `http://127.0.0.1:3200` |
| Edge snippet | `leonardo-caddy/leonardo/snippets/wiki.leonardocentre.org.caddyfile.snippet` |
| Spec (ideas) | `docs/sectio.md` |
| Roadmap | `wiki/roadmap.md` |
