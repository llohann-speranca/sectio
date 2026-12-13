#!/usr/bin/env bash
# Roll back to the previously recorded VERSION.prev image tag.
set -euo pipefail

if [[ "${1:-}" == "--help" ]]; then
  cat <<'EOF'
Usage: rollback.sh [--help]

Restart project sectio on the image tag recorded in deploy/sectio/VERSION.prev.
The tag must already exist locally. Writes that tag back to deploy/sectio/VERSION.
EOF
  exit 0
fi

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
DEPLOY_DIR="${SECTIO_DEPLOY_DIR:-/home/golden-ratio/golden-ratio-data/sectio-deploy}"
ENV_FILE="${SECTIO_ENV_FILE:-$DEPLOY_DIR/sectio.env}"
DATA_DIR="${DATA_DIR:-$DEPLOY_DIR/data}"
COMPOSE_FILE="$ROOT/deploy/sectio/docker-compose.yml"
PREV_FILE="$ROOT/deploy/sectio/VERSION.prev"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "Missing secrets file: $ENV_FILE" >&2
  exit 1
fi
if [[ ! -f "$PREV_FILE" ]]; then
  echo "No VERSION.prev — cannot roll back." >&2
  exit 1
fi
PREV="$(tr -d '[:space:]' < "$PREV_FILE")"
if ! docker image inspect "sectio:${PREV}" >/dev/null 2>&1; then
  echo "Image sectio:${PREV} not found locally." >&2
  exit 1
fi

# shellcheck disable=SC1090
set -a; source "$ENV_FILE"; set +a
export VERSION="$PREV" DATA_DIR SECTIO_ENV_FILE="$ENV_FILE"
echo "Rolling back to sectio:${PREV}"
docker compose -p sectio -f "$COMPOSE_FILE" --env-file "$ENV_FILE" up -d --pull never
echo "$PREV" > "$ROOT/deploy/sectio/VERSION"
echo "Now running ${PREV}"
