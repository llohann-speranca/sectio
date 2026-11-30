# Ingest staging

Transformed copies of federated lobe wikis for Docmost ingestion.

| Path | Source (read-only) | Refresh |
|------|--------------------|---------|
| `ingest/leonardo-data-lake/` | `leonardo-data-lake/wiki/**/*.md` | `deploy/sync-ingest-data-lake.py` |

**Rule:** never modify the original lobe `wiki/` trees. Always copy → transform here → ingest into Leonardo Wiki.
