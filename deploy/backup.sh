#!/usr/bin/env bash
# Nightly-friendly pg_dump into DATA_DIR/backups (outside the git repo).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
ENV_FILE="/home/leonardo.data/leonardo/config/leonardo-wiki/leonardo-wiki.env"
DATA_DIR="${DATA_DIR:-/home/leonardo.data/var/leonardo-wiki}"
# shellcheck disable=SC1090
set -a; source "$ENV_FILE"; set +a

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT="$DATA_DIR/backups/leonardo-wiki-${STAMP}.sql.gz"
mkdir -p "$DATA_DIR/backups"

docker compose -f "$ROOT/deploy/docker-compose.yml" --env-file "$ENV_FILE" exec -T db \
  pg_dump -U "${POSTGRES_USER:-leonardo_wiki}" -d "${POSTGRES_DB:-leonardo_wiki}" \
  | gzip > "$OUT"

# Keep last 14 dumps
ls -1t "$DATA_DIR/backups"/leonardo-wiki-*.sql.gz 2>/dev/null | tail -n +15 | xargs -r rm -f
echo "Wrote $OUT"
