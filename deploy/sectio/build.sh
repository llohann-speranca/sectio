#!/usr/bin/env bash
# Build and tag the Sectio image. Does not start containers.
set -euo pipefail

if [[ "${1:-}" == "--help" ]]; then
  cat <<'EOF'
Usage: build.sh [--help]

Build sectio:<version> from deploy/sectio/VERSION and tag it sectio:latest.
Reads secrets from SECTIO_ENV_FILE (default: the host sectio-deploy env file)
and writes image data under DATA_DIR.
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

mkdir -p "$DATA_DIR"/{storage,db,redis} "$DEPLOY_DIR/backups"
export VERSION DATA_DIR SECTIO_ENV_FILE="$ENV_FILE"

echo "Building sectio:${VERSION} …"
docker compose -p sectio -f "$COMPOSE_FILE" --env-file "$ENV_FILE" build sectio
docker tag "sectio:${VERSION}" "sectio:latest"
if docker image inspect "sectio:${VERSION}" >/dev/null 2>&1; then
  echo "$VERSION" > "$ROOT/deploy/sectio/VERSION.prev" || true
fi
echo "Built sectio:${VERSION}"
