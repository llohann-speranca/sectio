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

1. Ensure docker access for `leonardo.data` (or run `deploy/build.sh` + `deploy/up.sh` as a docker-group user).
2. Set `ANTHROPIC_API_KEY` in `/home/leonardo.data/leonardo/config/leonardo-wiki/leonardo-wiki.env`.
3. Bootstrap admin + `lian` API key (`deploy/bootstrap-admin.md`).
4. Re-measure ACL cache lag (`deploy/acl-measure.md`).
5. Enable Cloudflare Access + Caddy snippet `wiki.leonardocentre.org`, then flip `sites.json` wiki.enabled.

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
