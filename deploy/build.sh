#!/usr/bin/env bash
# Build and tag the Leonardo Wiki image.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
VERSION="$(tr -d '[:space:]' < "$ROOT/deploy/VERSION")"
ENV_FILE="/home/leonardo.data/leonardo/config/leonardo-wiki/leonardo-wiki.env"
DATA_DIR="${DATA_DIR:-/home/leonardo.data/var/leonardo-wiki}"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "Missing secrets file: $ENV_FILE" >&2
  exit 1
fi
# shellcheck disable=SC1090
set -a; source "$ENV_FILE"; set +a

mkdir -p "$DATA_DIR"/{storage,db,redis,backups}
export VERSION DATA_DIR

echo "Building leonardo-wiki:${VERSION} …"
docker compose -f "$ROOT/deploy/docker-compose.yml" --env-file "$ENV_FILE" build docmost
docker tag "leonardo-wiki:${VERSION}" "leonardo-wiki:latest"
# Keep previous tag name for rollback when rebuilding same VERSION.
if docker image inspect "leonardo-wiki:${VERSION}" >/dev/null 2>&1; then
  echo "$VERSION" > "$ROOT/deploy/VERSION.prev" || true
fi
echo "Built leonardo-wiki:${VERSION}"
