#!/usr/bin/env bash
# Start the Sectio stack from the local image. Does not pull.
set -euo pipefail

if [[ "${1:-}" == "--help" ]]; then
  cat <<'EOF'
Usage: up.sh [--help]

Start project sectio from deploy/sectio/docker-compose.yml.
Loopback only: app on 127.0.0.1:3210, Postgres on 127.0.0.1:5443.
EOF
  exit 0
fi

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
VERSION="$(tr -d '[:space:]' < "$ROOT/deploy/sectio/VERSION")"
DEPLOY_DIR="${SECTIO_DEPLOY_DIR:-/home/golden-ratio/golden-ratio-data/sectio-deploy}"
ENV_FILE="${SECTIO_ENV_FILE:-$DEPLOY_DIR/sectio.env}"
DATA_DIR="${DATA_DIR:-$DEPLOY_DIR/data}"
COMPOSE_FILE="$ROOT/deploy/sectio/docker-compose.yml"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "Missing secrets file: $ENV_FILE" >&2
  exit 1
fi
# shellcheck disable=SC1090
set -a; source "$ENV_FILE"; set +a
export VERSION DATA_DIR SECTIO_ENV_FILE="$ENV_FILE"
export APP_SECRET POSTGRES_PASSWORD POSTGRES_USER POSTGRES_DB APP_URL

# Local image only — never pull sectio from a registry.
docker compose -p sectio -f "$COMPOSE_FILE" --env-file "$ENV_FILE" up -d --pull never
echo "Sectio listening on ${APP_URL:-http://127.0.0.1:3210}"
