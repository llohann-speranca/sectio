---
type: plan
id: plan:2026-12-03-cutoff-checklist
date: 2026-12-03
status: completed
hub: leonardo-wiki
isPartOf: hub:leonardo-wiki
---

# Cutoff checklist

**Cutoff taken 2026-12-04.** Live wiki is SoT. Federated markdown archived under each repo’s `archived/wiki-md-2026-12-04/`.

Chat `7a4cd7e9-495a-4b6c-9028-f291b095516a`. Decision: [[wiki-md-until-cutoff-2026-12-01]]. Amended same day, chat `4bdcc786-8dbf-4b6d-a32e-4def6852be0a`: parent review after cutoff via live moves.

## Before cutoff (done)

- `lt4/main` through LT4-Docs client 0.3.3 merged onto `leonardo`.
- Lisa email / person mapper; agent and skill pages as repo pointers.
- Full federated ingest landed (gate-pass set matched live Sectio ids).

## When the cutoff is decided (done 2026-12-04)

- Archived every `leonardo-*/wiki/**/*.md` into `archived/wiki-md-2026-12-04/` (git move; not deleted).
- Skills, `AGENTS.md`, `wiki/hot.json`, and `wiki/log/*.json` stayed in place.
- Flipped `AGENTS.md` and the soul / cutoff rules so the live wiki is SoT.

## After cutoff (live tree — still open)

A person reads every page's `isPartOf`. A page sits on the narrowest Hub, Programme, Project, or Service it is about. Where a parent is wrong, **move the page live**. Do not wipe-reingest for placement. Then re-verify moved pages.
