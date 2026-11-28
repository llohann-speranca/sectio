#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
VERSION="$(tr -d '[:space:]' < "$ROOT/deploy/VERSION")"
ENV_FILE="/home/leonardo.data/leonardo/config/leonardo-wiki/leonardo-wiki.env"
DATA_DIR="${DATA_DIR:-/home/leonardo.data/var/leonardo-wiki}"
# shellcheck disable=SC1090
set -a; source "$ENV_FILE"; set +a
export VERSION DATA_DIR APP_SECRET POSTGRES_PASSWORD POSTGRES_USER POSTGRES_DB APP_URL ANTHROPIC_API_KEY

# Local image only — never pull leonardo-wiki from Docker Hub.
docker compose -f "$ROOT/deploy/docker-compose.yml" --env-file "$ENV_FILE" up -d --pull never
echo "Leonardo Wiki listening on ${APP_URL:-http://127.0.0.1:3200}"
