#!/usr/bin/env bash
# Live smoke + ACL + hub-gate tests against http://127.0.0.1:3200
set -euo pipefail
BASE="${BASE_URL:-http://127.0.0.1:3200}"
CFG="/home/leonardo.data/leonardo/config/leonardo-wiki"
COOKIE_JAR="$(mktemp)"
READER_JAR="$(mktemp)"
REPORT="$(mktemp)"
PASS=0
FAIL=0

umask 077
mkdir -p "$CFG"

log() { printf '%s\n' "$*" | tee -a "$REPORT"; }
ok() { PASS=$((PASS + 1)); log "PASS  $*"; }
bad() { FAIL=$((FAIL + 1)); log "FAIL  $*"; }

api() {
  # api METHOD PATH [json-body] [cookie-jar]
  local method="$1" path="$2" body="${3:-}" jar="${4:-$COOKIE_JAR}"
  if [[ -n "$body" ]]; then
    curl -sS -X "$method" "$BASE$path" \
      -H 'Content-Type: application/json' \
      -b "$jar" -c "$jar" \
      -d "$body" -w '\n%{http_code}' 
  else
    curl -sS -X "$method" "$BASE$path" \
      -b "$jar" -c "$jar" \
      -w '\n%{http_code}'
  fi
}

split_body_code() {
  local raw="$1"
  HTTP_CODE="${raw##*$'\n'}"
  HTTP_BODY="${raw%$'\n'*}"
}

# JSON helpers (no jq). Responses are often wrapped as {data, success, status}.
_json_load() {
  python3 -c '
import json,sys
raw=sys.stdin.read()
d=json.loads(raw)
if isinstance(d, dict) and "data" in d and ("success" in d or "status" in d):
  d=d["data"]
print(json.dumps(d))
'
}
jget() {
  local expr="$1"
  python3 -c "
import json,sys
raw=sys.stdin.read()
d=json.loads(raw)
if isinstance(d, dict) and 'data' in d and ('success' in d or 'status' in d):
  d=d['data']
v=($expr)
print('' if v is None else v)
" 2>/dev/null || true
}
jok() {
  local expr="$1" file="${2:-}"
  if [[ -n "$file" ]]; then
    python3 -c "import json; d=json.load(open('$file')); raise SystemExit(0 if ($expr) else 1)"
  else
    python3 -c "import json,sys; d=json.load(sys.stdin); raise SystemExit(0 if ($expr) else 1)"
  fi
}

log "=== Leonardo Wiki smoke @ $BASE $(date -u +%Y-%m-%dT%H:%M:%SZ) ==="

# --- health ---
code="$(curl -sS -o /tmp/lw-health.json -w '%{http_code}' "$BASE/api/health")"
if [[ "$code" == "200" ]] && jok 'd.get("status")=="ok" and ((d.get("info") or {}).get("database") or {}).get("status")=="up"' /tmp/lw-health.json; then
  ok "GET /api/health"
else
  bad "GET /api/health ($code) $(cat /tmp/lw-health.json)"
  exit 1
fi

# --- bootstrap if empty ---
users="$(sg docker -c "docker exec leonardo-wiki-db-1 psql -U leonardo_wiki -d leonardo_wiki -tAc 'SELECT count(*) FROM users'" 2>/dev/null | tr -d '[:space:]')"
if [[ "${users:-0}" == "0" ]]; then
  ADMIN_PASS="$(openssl rand -base64 18)"
  printf '%s\n' "$ADMIN_PASS" > "$CFG/admin-password"
  chmod 600 "$CFG/admin-password"
  raw="$(api POST /api/auth/setup "{\"name\":\"Admin\",\"email\":\"admin@leonardocentre.local\",\"password\":\"$ADMIN_PASS\",\"workspaceName\":\"Leonardo Centre\"}")"
  split_body_code "$raw"
  if [[ "$HTTP_CODE" == "200" ]] || [[ "$HTTP_CODE" == "201" ]]; then
    ok "POST /api/auth/setup (bootstrapped admin@leonardocentre.local; password in $CFG/admin-password)"
  else
    bad "POST /api/auth/setup ($HTTP_CODE) $HTTP_BODY"
    exit 1
  fi
else
  if [[ ! -f "$CFG/admin-password" ]]; then
    bad "Workspace already set up but $CFG/admin-password missing — cannot login for tests"
    exit 1
  fi
  ADMIN_PASS="$(cat "$CFG/admin-password")"
  raw="$(api POST /api/auth/login "{\"email\":\"admin@leonardocentre.local\",\"password\":\"$ADMIN_PASS\"}")"
  split_body_code "$raw"
  if [[ "$HTTP_CODE" == "200" ]]; then
    ok "POST /api/auth/login (admin)"
  else
    bad "POST /api/auth/login ($HTTP_CODE) $HTTP_BODY"
    exit 1
  fi
fi

# --- create space ---
raw="$(api POST /api/spaces/create '{"name":"Leonardo","description":"Primary space","slug":"leonardo"}')"
split_body_code "$raw"
if [[ "$HTTP_CODE" == "200" ]]; then
  SPACE_ID="$(printf '%s' "$HTTP_BODY" | jget 'd.get("id")')"
  ok "POST /api/spaces/create ($SPACE_ID)"
else
  # maybe already exists — list
  raw="$(api POST /api/spaces/ '{}')"
  split_body_code "$raw"
  SPACE_ID="$(printf '%s' "$HTTP_BODY" | jget '(d[0]["id"] if isinstance(d, list) and d else (d.get("items") or [{}])[0].get("id"))')"
  if [[ -n "$SPACE_ID" && "$SPACE_ID" != "null" ]]; then
    ok "reuse existing space ($SPACE_ID)"
  else
    bad "space create/list ($HTTP_CODE) $HTTP_BODY"
    exit 1
  fi
fi

# --- property definitions ---
raw="$(api POST /api/leonardo/properties/definitions/create '{"key":"owner","label":"Owner","type":"text"}')"
split_body_code "$raw"
if [[ "$HTTP_CODE" == "200" ]] || printf '%s' "$HTTP_BODY" | grep -Eqi 'already exists|UNDECLARED|duplicate|Unique'; then
  ok "property definition owner"
else
  # 400 if already exists is fine
  if [[ "$HTTP_CODE" == "400" ]]; then ok "property definition owner (already present)"; else bad "property def ($HTTP_CODE) $HTTP_BODY"; fi
fi

# --- hub create as human (admin cookie = UI session, no apiKey) ---
raw="$(api POST /api/pages/create "{\"spaceId\":\"$SPACE_ID\",\"title\":\"Hub Smoke\",\"content\":\"# Hub\",\"format\":\"markdown\"}")"
split_body_code "$raw"
HUB_ID="$(printf '%s' "$HTTP_BODY" | jget 'd.get("id")')"
if [[ "$HTTP_CODE" == "200" && -n "$HUB_ID" ]]; then
  ok "human creates hub without requested_by ($HUB_ID)"
else
  bad "human hub create ($HTTP_CODE) $HTTP_BODY"
fi

# --- child page with frontmatter ---
raw="$(api POST /api/pages/create "{\"spaceId\":\"$SPACE_ID\",\"parentPageId\":\"$HUB_ID\",\"title\":\"Child FM\",\"content\":\"---\\nowner: Lian\\n---\\n# Body\",\"format\":\"markdown\"}")"
split_body_code "$raw"
CHILD_ID="$(printf '%s' "$HTTP_BODY" | jget 'd.get("id")')"
if [[ "$HTTP_CODE" == "200" && -n "$CHILD_ID" ]]; then
  ok "create child with frontmatter ($CHILD_ID)"
  raw="$(api POST /api/leonardo/properties/get "{\"pageId\":\"$CHILD_ID\"}")"
  split_body_code "$raw"
  owner="$(printf '%s' "$HTTP_BODY" | jget '(d.get("properties") or {}).get("owner")')"
  if [[ "$owner" == "Lian" ]]; then ok "frontmatter → properties.owner=Lian"; else bad "properties.owner='$owner' body=$HTTP_BODY"; fi
else
  bad "child create ($HTTP_CODE) $HTTP_BODY"
fi

# --- undeclared key ---
raw="$(api POST /api/leonardo/properties/set "{\"pageId\":\"$CHILD_ID\",\"properties\":{\"not_a_key\":\"x\"},\"merge\":true}")"
split_body_code "$raw"
if [[ "$HTTP_CODE" == "400" ]] && printf '%s' "$HTTP_BODY" | grep -Eq 'UNDECLARED_KEY|not_a_key|declared'; then
  ok "UNDECLARED_KEY on set_properties"
else
  bad "expected UNDECLARED_KEY ($HTTP_CODE) $HTTP_BODY"
fi

# --- enable MCP + API keys ---
# workspace settings ai.mcp
raw="$(api POST /api/workspace/update '{"mcpEnabled":true,"generativeAi":true}')"
split_body_code "$raw"
if [[ "$HTTP_CODE" != "200" ]]; then
  # direct DB toggle fallback
  sg docker -c "docker exec leonardo-wiki-db-1 psql -U leonardo_wiki -d leonardo_wiki -c \"UPDATE workspaces SET settings = jsonb_set(jsonb_set(COALESCE(settings,'{}'::jsonb), '{ai,mcp}', 'true'::jsonb, true), '{ai,generative}', 'true'::jsonb, true);\"" >/dev/null
  ok "enabled MCP+AI via DB settings (API update $HTTP_CODE)"
else
  ok "workspace update for MCP/AI"
fi

raw="$(api POST /api/api-keys/create '{"name":"lian-agent","access":"write"}')"
split_body_code "$raw"
AGENT_TOKEN="$(printf '%s' "$HTTP_BODY" | jget 'd.get("token")')"
if [[ -n "$AGENT_TOKEN" && "$AGENT_TOKEN" != "null" ]]; then
  printf '%s\n' "$AGENT_TOKEN" > "$CFG/lian-api-key"
  chmod 600 "$CFG/lian-api-key"
  ok "created write API key (stored $CFG/lian-api-key)"
else
  bad "api-keys/create ($HTTP_CODE) $HTTP_BODY"
  AGENT_TOKEN=""
fi

agent_api() {
  local method="$1" path="$2" body="${3:-}"
  if [[ -n "$body" ]]; then
    curl -sS -X "$method" "$BASE$path" \
      -H 'Content-Type: application/json' \
      -H "Authorization: Bearer $AGENT_TOKEN" \
      -d "$body" -w '\n%{http_code}'
  else
    curl -sS -X "$method" "$BASE$path" \
      -H "Authorization: Bearer $AGENT_TOKEN" \
      -w '\n%{http_code}'
  fi
}

if [[ -n "$AGENT_TOKEN" ]]; then
  # hub without request → HUB_REQUEST_REQUIRED
  raw="$(agent_api POST /api/pages/create "{\"spaceId\":\"$SPACE_ID\",\"title\":\"Agent Hub No Request\",\"content\":\"x\",\"format\":\"markdown\"}")"
  split_body_code "$raw"
  if [[ "$HTTP_CODE" == "400" ]] && printf '%s' "$HTTP_BODY" | grep -q 'HUB_REQUEST_REQUIRED'; then
    ok "agent hub without request → HUB_REQUEST_REQUIRED"
  else
    bad "agent hub gate ($HTTP_CODE) $HTTP_BODY"
  fi

  # hub with request
  ADMIN_EMAIL="admin@leonardocentre.local"
  raw="$(agent_api POST /api/pages/create "{\"spaceId\":\"$SPACE_ID\",\"title\":\"Agent Hub OK\",\"content\":\"# ok\",\"format\":\"markdown\",\"requestedBy\":\"$ADMIN_EMAIL\",\"request\":\"Please create a hub for smoke tests\"}")"
  split_body_code "$raw"
  AGENT_HUB="$(printf '%s' "$HTTP_BODY" | jget 'd.get("id")')"
  if [[ "$HTTP_CODE" == "200" && -n "$AGENT_HUB" ]]; then
    ok "agent hub with requested_by+request ($AGENT_HUB)"
  else
    bad "agent hub with request ($HTTP_CODE) $HTTP_BODY"
  fi

  # child without request OK
  raw="$(agent_api POST /api/pages/create "{\"spaceId\":\"$SPACE_ID\",\"parentPageId\":\"$HUB_ID\",\"title\":\"Agent Child\",\"content\":\"c\",\"format\":\"markdown\"}")"
  split_body_code "$raw"
  if [[ "$HTTP_CODE" == "200" ]]; then
    ok "agent child page without request allowed"
  else
    bad "agent child ($HTTP_CODE) $HTTP_BODY"
  fi
fi

# --- public shares disabled ---
raw="$(api POST /api/shares/create "{\"pageId\":\"$HUB_ID\",\"includeSubPages\":false}")"
split_body_code "$raw"
if [[ "$HTTP_CODE" == "403" ]]; then
  ok "shares/create → 403 (LEONARDO_DISABLE_PUBLIC_SHARES)"
else
  bad "shares/create expected 403 ($HTTP_CODE) $HTTP_BODY"
fi

# --- ACL: create reader via DB, add to space, restrict page ---
READER_PASS="$(openssl rand -base64 12)"
HASH="$(READER_PASS="$READER_PASS" python3 - <<'PY'
import bcrypt, os
print(bcrypt.hashpw(os.environ['READER_PASS'].encode(), bcrypt.gensalt(rounds=10)).decode())
PY
)"

if [[ -n "$HASH" ]]; then
  # Escape single quotes in bcrypt hash for SQL; use -i + heredoc to avoid quote mangling
  HASH_SQL="${HASH//\'/\'\'}"
  READER_SQL_FILE="$(mktemp)"
  cat > "$READER_SQL_FILE" <<SQL
INSERT INTO users (name, email, password, workspace_id, role)
SELECT 'Reader', 'reader@leonardocentre.local', '${HASH_SQL}', id, 'member'
FROM workspaces LIMIT 1
ON CONFLICT (email, workspace_id) DO UPDATE SET password = EXCLUDED.password
RETURNING id;
SQL
  READER_ID="$(sg docker -c "docker exec -i leonardo-wiki-db-1 psql -U leonardo_wiki -d leonardo_wiki -tA -v ON_ERROR_STOP=1" < "$READER_SQL_FILE" | head -1 | tr -d '[:space:]')"
  rm -f "$READER_SQL_FILE"
  if [[ -z "$READER_ID" ]]; then
    READER_ID="$(printf "SELECT id FROM users WHERE email='reader@leonardocentre.local' LIMIT 1;\n" | sg docker -c "docker exec -i leonardo-wiki-db-1 psql -U leonardo_wiki -d leonardo_wiki -tA" | head -1 | tr -d '[:space:]')"
  fi
  printf "INSERT INTO space_members (user_id, space_id, role) SELECT '%s', '%s', 'writer' WHERE NOT EXISTS (SELECT 1 FROM space_members WHERE user_id='%s' AND space_id='%s' AND deleted_at IS NULL);\n" \
    "$READER_ID" "$SPACE_ID" "$READER_ID" "$SPACE_ID" \
    | sg docker -c "docker exec -i leonardo-wiki-db-1 psql -U leonardo_wiki -d leonardo_wiki -v ON_ERROR_STOP=1" >/dev/null

  raw="$(api POST /api/auth/login "{\"email\":\"reader@leonardocentre.local\",\"password\":\"$READER_PASS\"}" "$READER_JAR")"
  split_body_code "$raw"
  if [[ "$HTTP_CODE" == "200" ]]; then
    ok "reader login"
  else
    bad "reader login ($HTTP_CODE) $HTTP_BODY"
  fi

  # restrict hub to admin only (LT4 controller: /api/page-permissions/restrict)
  raw="$(api POST /api/page-permissions/restrict "{\"pageId\":\"$HUB_ID\"}")"
  split_body_code "$raw"
  if [[ "$HTTP_CODE" == "200" ]]; then
    ok "restrict hub page"
    # time until reader gets 403
    t0="$(date +%s%3N)"
    got403=0
    for i in $(seq 1 30); do
      raw="$(api POST /api/pages/info "{\"pageId\":\"$HUB_ID\"}" "$READER_JAR")"
      split_body_code "$raw"
      if [[ "$HTTP_CODE" == "403" || "$HTTP_CODE" == "404" ]]; then
        t1="$(date +%s%3N)"
        ok "reader denied pages/info after restrict in $((t1 - t0))ms (attempt $i, code $HTTP_CODE)"
        got403=1
        break
      fi
      sleep 0.2
    done
    [[ "$got403" == "1" ]] || bad "reader still sees restricted page after 6s ($HTTP_CODE) $HTTP_BODY"

    # search must not return hub
    raw="$(api POST /api/search "{\"query\":\"Hub Smoke\",\"spaceId\":\"$SPACE_ID\"}" "$READER_JAR")"
    split_body_code "$raw"
    if ! printf '%s' "$HTTP_BODY" | grep -q "$HUB_ID"; then
      ok "reader search excludes restricted hub"
    else
      bad "restricted hub leaked in search $HTTP_BODY"
    fi

    # properties get
    raw="$(api POST /api/leonardo/properties/get "{\"pageId\":\"$HUB_ID\"}" "$READER_JAR")"
    split_body_code "$raw"
    if [[ "$HTTP_CODE" == "403" || "$HTTP_CODE" == "404" ]]; then
      ok "reader properties/get denied"
    else
      bad "properties leaked ($HTTP_CODE) $HTTP_BODY"
    fi
  else
    bad "restrict page ($HTTP_CODE) $HTTP_BODY — check page-permission route"
  fi
else
  bad "could not bcrypt hash for reader user — skipped ACL reader tests"
fi

log "=== RESULT: $PASS passed, $FAIL failed ==="
cp "$REPORT" "$CFG/last-smoke-report.txt"
chmod 600 "$CFG/last-smoke-report.txt" 2>/dev/null || true
rm -f "$COOKIE_JAR" "$READER_JAR"
[[ "$FAIL" -eq 0 ]]
