# Ingest copy — leonardo-data-lake

This tree is a **transformed copy** of `leonardo-data-lake/wiki/**/*.md` for Docmost ingestion.

- **Never write** to `~/leonardo/codebase/leonardo-data-lake/wiki/`.
- Refresh by re-running `deploy/sync-ingest-data-lake.py` (overwrites this folder).
- Frontmatter here uses only Leonardo Wiki declared keys: `kind`, `hub`, `repo`, `date`, `owner`.
- Obsidian `type` → R7 `kind` (`decision` stays; other types → `page`). `status` is omitted (use verification / labels).
