#!/usr/bin/env bash
# Roll back to the previously recorded VERSION.prev image tag.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
ENV_FILE="/home/leonardo.data/leonardo/config/leonardo-wiki/leonardo-wiki.env"
DATA_DIR="${DATA_DIR:-/home/leonardo.data/var/leonardo-wiki}"
PREV_FILE="$ROOT/deploy/VERSION.prev"

if [[ ! -f "$PREV_FILE" ]]; then
  echo "No VERSION.prev — cannot roll back." >&2
  exit 1
fi
PREV="$(tr -d '[:space:]' < "$PREV_FILE")"
if ! docker image inspect "leonardo-wiki:${PREV}" >/dev/null 2>&1; then
  echo "Image leonardo-wiki:${PREV} not found locally." >&2
  exit 1
fi

# shellcheck disable=SC1090
set -a; source "$ENV_FILE"; set +a
export VERSION="$PREV" DATA_DIR
echo "Rolling back to leonardo-wiki:${PREV}"
docker compose -f "$ROOT/deploy/docker-compose.yml" --env-file "$ENV_FILE" up -d
echo "$PREV" > "$ROOT/deploy/VERSION"
echo "Now running ${PREV}"
