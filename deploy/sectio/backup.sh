#!/usr/bin/env bash
# pg_dump the Sectio database into the host backup directory (outside the git repo).
set -euo pipefail

if [[ "${1:-}" == "--help" ]]; then
  cat <<'EOF'
Usage: backup.sh [--help]

Dump the sectio database to SECTIO_BACKUP_DIR/sectio-<UTC stamp>.sql.gz.
Default directory: /home/golden-ratio/golden-ratio-data/sectio-deploy/backups.
Keeps the newest 14 dumps. restore-drill.sh globs the same sectio-*.sql.gz name.
EOF
  exit 0
fi

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
DEPLOY_DIR="${SECTIO_DEPLOY_DIR:-/home/golden-ratio/golden-ratio-data/sectio-deploy}"
ENV_FILE="${SECTIO_ENV_FILE:-$DEPLOY_DIR/sectio.env}"
DATA_DIR="${DATA_DIR:-$DEPLOY_DIR/data}"
BACKUP_DIR="${SECTIO_BACKUP_DIR:-$DEPLOY_DIR/backups}"
COMPOSE_FILE="$ROOT/deploy/sectio/docker-compose.yml"
# Same prefix restore-drill.sh globs. Leonardo's deploy/backup.sh wrote
# leonardo_wiki-*.sql.gz while restore-drill.sh looked for leonardo-wiki-*.sql.gz.
DUMP_PREFIX="sectio"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "Missing secrets file: $ENV_FILE" >&2
  exit 1
fi
# shellcheck disable=SC1090
set -a; source "$ENV_FILE"; set +a
export DATA_DIR SECTIO_ENV_FILE="$ENV_FILE"

STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "$BACKUP_DIR"

out="$BACKUP_DIR/${DUMP_PREFIX}-${STAMP}.sql.gz"
docker compose -p sectio -f "$COMPOSE_FILE" --env-file "$ENV_FILE" exec -T db \
  pg_dump -U "${POSTGRES_USER:-sectio}" -d "${POSTGRES_DB:-sectio}" \
  | gzip > "$out"
echo "Wrote $out"
ls -1t "$BACKUP_DIR"/"${DUMP_PREFIX}"-*.sql.gz 2>/dev/null | tail -n +15 | xargs -r rm -f
