# Leonardo Wiki ops notes

- **Fork of:** `Lolotron4/Docmost-LT4-Fork` (AGPL-3.0). Remotes: `origin`, `lt4`, `docmost`. Working branch: `leonardo`.
- **Secrets (outside git):** `/home/leonardo.data/leonardo/config/leonardo-wiki/leonardo-wiki.env`  
  (Plan mentioned `~/.config/leonardo-wiki/`; that directory is root-owned on this host, so we use `~/leonardo/config/…`.)
- **Data:** `/home/leonardo.data/var/leonardo-wiki/{storage,db,redis,backups}`
- **Loopback:** `127.0.0.1:3200`
- **Claude:** set `ANTHROPIC_API_KEY` in the secrets file. UI key optional; server falls back to env.
- **Public shares:** on (`LEONARDO_DISABLE_PUBLIC_SHARES=false`). Sample: `https://wiki.leonardocentre.org/share/wl5hqmslbg`.
- **Off by env:** webhooks, outbound integrations, telemetry.
- **Deploy:** `deploy/build.sh`, `deploy/up.sh`, `deploy/rollback.sh`, `deploy/backup.sh` (needs docker group).
- **Sectio ideas:** `docs/sectio.md` (not a compliance checklist). Roadmap: `wiki/roadmap.md`.
- **Classes:** schema v4 is a Leonardo profile, not upstream Sectio. Eleven classes (Hub, Team, Programme, Project, Service, Task, Reference, Proposal, Decision, Event, Person). `externalRefs` replaces `mondayItem` and `sources`. Decision: `wiki/decisions/2026-12-01-leonardo-classes-v4.md`. Plan: `wiki/plans/2026-12-01-package-3-human-classes.md`.
