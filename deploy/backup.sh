#!/usr/bin/env bash
# Nightly-friendly pg_dump into DATA_DIR/backups (outside the git repo).
# Dumps leonardo_wiki, leonardo_library, and leonardo_literature_review.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
ENV_FILE="/home/leonardo.data/leonardo/config/leonardo-wiki/leonardo-wiki.env"
DATA_DIR="${DATA_DIR:-/home/leonardo.data/var/leonardo-wiki}"
# shellcheck disable=SC1090
set -a; source "$ENV_FILE"; set +a

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "$DATA_DIR/backups"

dump_one() {
  local db="$1"
  local out="$DATA_DIR/backups/${db}-${STAMP}.sql.gz"
  docker compose -f "$ROOT/deploy/docker-compose.yml" --env-file "$ENV_FILE" exec -T db \
    pg_dump -U "${POSTGRES_USER:-leonardo_wiki}" -d "$db" \
    | gzip > "$out"
  echo "Wrote $out"
  # Keep last 14 dumps per database
  ls -1t "$DATA_DIR/backups"/"${db}"-*.sql.gz 2>/dev/null | tail -n +15 | xargs -r rm -f
}

dump_one "${POSTGRES_DB:-leonardo_wiki}"
# Sibling databases on the same instance (roles created by hand; may be absent early).
for db in leonardo_library leonardo_literature_review; do
  if docker compose -f "$ROOT/deploy/docker-compose.yml" --env-file "$ENV_FILE" exec -T db \
      psql -U "${POSTGRES_USER:-leonardo_wiki}" -d postgres -tAc \
      "SELECT 1 FROM pg_database WHERE datname='${db}'" | grep -q 1; then
    dump_one "$db"
  else
    echo "skip ${db} (database not present yet)"
  fi
done
