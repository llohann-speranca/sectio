#!/usr/bin/env bash
# Restore the latest wiki dump into a scratch Postgres and count pages.
# The scratch container is removed afterwards. The live database is not touched.
set -euo pipefail

DATA_DIR="${DATA_DIR:-/home/leonardo.data/var/leonardo-wiki}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DUMP="$(ls -1t "$DATA_DIR/backups"/leonardo-wiki-*.sql.gz 2>/dev/null | head -1 || true)"

if [[ -z "$DUMP" ]]; then
  echo "NO_DUMP no file in $DATA_DIR/backups"
  exit 2
fi

NAME="leonardo-wiki-drill-$$"
cleanup() { docker rm -f "$NAME" >/dev/null 2>&1 || true; }
trap cleanup EXIT

docker run -d --name "$NAME" \
  -e POSTGRES_PASSWORD=drill \
  -e POSTGRES_USER=drill \
  -e POSTGRES_DB=drill \
  postgres:18 >/dev/null

for _ in $(seq 1 30); do
  if docker exec "$NAME" pg_isready -U drill -d drill >/dev/null 2>&1; then
    break
  fi
  sleep 1
done

gunzip -c "$DUMP" | docker exec -i "$NAME" psql -U drill -d drill -v ON_ERROR_STOP=1 >/dev/null
COUNT="$(docker exec "$NAME" psql -U drill -d drill -tAc 'SELECT count(*) FROM pages')"
echo "RESTORED $DUMP pages=$COUNT"

cd "$ROOT/apps/server"
./node_modules/.bin/jest src/leonardo/acl/acl-leak.spec.ts --watchman=false --no-coverage
echo "LEAK_SUITE ok"
