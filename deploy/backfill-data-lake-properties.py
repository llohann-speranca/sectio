#!/usr/bin/env python3
"""Declare property keys and backfill Docmost pages from the ingest copy.

READ-ONLY on leonardo-data-lake/wiki. Source of truth for this script is
`leonardo-wiki/ingest/leonardo-data-lake/` (refresh via sync-ingest-data-lake.py).

Idempotent: re-running sets the same properties and strips YAML fences if present.
"""

from __future__ import annotations

import http.cookiejar
import json
import re
import subprocess
import urllib.error
import urllib.request
from pathlib import Path

BASE = "http://127.0.0.1:3200"
CFG = Path("/home/leonardo.data/leonardo/config/leonardo-wiki")
# Transformed copy only — never the federated lobe wiki.
WIKI = Path(
    "/home/leonardo.data/leonardo/codebase/leonardo-wiki/ingest/leonardo-data-lake"
)
ADMIN_PASS = (CFG / "admin-password").read_text().strip()
EMAIL = "admin@leonardocentre.local"

FM_RE = re.compile(r"^---\n(.*?)\n---\n", re.DOTALL)
YAML_FENCE_RE = re.compile(
    r"^```yaml\n.*?\n```\n+(?:> Source: `[^`]+`\n+)?",
    re.DOTALL,
)
SOURCE_ONLY_RE = re.compile(r"^> Source: `([^`]+)`\n+", re.MULTILINE)


def api(opener, method: str, path: str, body=None):
    data = None
    headers = {"Content-Type": "application/json", "Accept": "application/json"}
    if body is not None:
        data = json.dumps(body).encode()
    req = urllib.request.Request(BASE + path, data=data, headers=headers, method=method)
    try:
        with opener.open(req, timeout=120) as resp:
            raw = resp.read().decode()
            code = resp.status
    except urllib.error.HTTPError as e:
        raw = e.read().decode()
        code = e.code
    parsed = json.loads(raw) if raw else None
    if (
        isinstance(parsed, dict)
        and "data" in parsed
        and ("success" in parsed or "status" in parsed)
    ):
        parsed = parsed["data"]
    return code, parsed


def parse_fm(text: str) -> dict:
    m = FM_RE.match(text)
    if not m:
        return {}
    out: dict = {}
    pending_list_key = None
    for line in m.group(1).splitlines():
        if pending_list_key and line.strip().startswith("- "):
            out.setdefault(pending_list_key, []).append(
                line.strip()[2:].strip().strip("\"'")
            )
            continue
        pending_list_key = None
        if not line.strip() or line.startswith(" "):
            continue
        if ":" not in line:
            continue
        k, v = line.split(":", 1)
        k = k.strip()
        v = v.strip()
        if v == "" or v == "|" or v.startswith("["):
            if v.startswith("[") and v.endswith("]"):
                inner = v[1:-1].strip()
                if not inner:
                    out[k] = []
                else:
                    out[k] = [x.strip().strip("\"'") for x in inner.split(",")]
            else:
                pending_list_key = k
                out[k] = []
            continue
        out[k] = v.strip("\"'")
    return out


def as_list(val) -> list[str]:
    if val is None:
        return []
    if isinstance(val, list):
        return [str(x).strip() for x in val if str(x).strip()]
    s = str(val).strip()
    return [s] if s else []


def map_props(fm: dict) -> dict:
    """Ingest copy already has Docmost-shaped keys; pass through declared only."""
    props: dict = {}
    kind = fm.get("kind")
    if kind in ("page", "decision", "log"):
        props["kind"] = kind
    hubs = as_list(fm.get("hub"))
    if hubs:
        props["hub"] = list(dict.fromkeys(hubs))
    repos = as_list(fm.get("repo"))
    if repos:
        props["repo"] = list(dict.fromkeys(repos))
    date = fm.get("date")
    if date and re.match(r"^\d{4}-\d{2}-\d{2}", str(date)):
        props["date"] = str(date)[:10]
    if fm.get("owner"):
        props["owner"] = str(fm["owner"])
    return props


def strip_yaml_fence(md: str) -> str:
    m = YAML_FENCE_RE.match(md)
    if not m:
        return md
    rest = md[m.end() :]
    # Keep Source line if fence regex consumed it — re-check
    src = re.search(r"leonardo-data-lake/wiki/[^\s`]+", m.group(0))
    if src and not rest.lstrip().startswith("> Source:"):
        return f"> Source: `{src.group(0)}`\n\n{rest.lstrip()}"
    return rest.lstrip()


def main() -> None:
    if not WIKI.is_dir():
        raise SystemExit(
            f"missing ingest copy {WIKI}; run deploy/sync-ingest-data-lake.py first"
        )

    cj = http.cookiejar.CookieJar()
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
    code, _ = api(
        opener, "POST", "/api/auth/login", {"email": EMAIL, "password": ADMIN_PASS}
    )
    assert code == 200, "login failed"

    defs = [
        {
            "key": "kind",
            "label": "Kind",
            "type": "text",
            "sortOrder": 0,
            "options": ["page", "decision", "log"],
        },
        {"key": "hub", "label": "Hub", "type": "text[]", "sortOrder": 1},
        {"key": "repo", "label": "Repo", "type": "text[]", "sortOrder": 2},
        {"key": "date", "label": "Date", "type": "date", "sortOrder": 3},
    ]
    for d in defs:
        code, body = api(
            opener, "POST", "/api/leonardo/properties/definitions/create", d
        )
        if code == 200:
            print(f"declared {d['key']}")
        else:
            # already exists — try update options for kind
            print(f"declare {d['key']}: {code} (may already exist)")
            if d["key"] == "kind":
                code, items = api(
                    opener, "POST", "/api/leonardo/properties/definitions/list", {}
                )
                for it in (items or {}).get("items") or []:
                    if it.get("key") == "kind":
                        api(
                            opener,
                            "POST",
                            "/api/leonardo/properties/definitions/update",
                            {
                                "id": it["id"],
                                "options": ["page", "decision", "log"],
                            },
                        )
                        print("updated kind options")

    map_out = subprocess.check_output(
        [
            "sg",
            "docker",
            "-c",
            "docker exec -i leonardo-wiki-db-1 psql -U leonardo_wiki -d leonardo_wiki -tA -F'|'",
        ],
        input=(
            "SELECT id, substring(content::text from "
            "'leonardo-data-lake/wiki/[a-zA-Z0-9_./-]+\\.md') "
            "FROM pages WHERE deleted_at IS NULL "
            "AND content::text LIKE '%leonardo-data-lake/wiki/%';\n"
        ),
        text=True,
    )
    path_to_id = {}
    for ln in map_out.splitlines():
        if "|" not in ln.strip():
            continue
        pid, src = ln.strip().split("|", 1)
        if src:
            path_to_id[src] = pid
    print(f"mapped {len(path_to_id)} pages")

    kind_counts: dict[str, int] = {}
    updated = 0
    for path in sorted(WIKI.rglob("*.md")):
        if path.name in ("AGENTS.md", "INGEST.md") and path.parent == WIKI:
            continue
        if path.name == "INGEST.md":
            continue
        # Docmost Source: lines still point at the federated path (provenance).
        rel = f"leonardo-data-lake/wiki/{path.relative_to(WIKI).as_posix()}"
        pid = path_to_id.get(rel)
        if not pid:
            continue
        fm = parse_fm(path.read_text(encoding="utf-8", errors="replace"))
        props = map_props(fm)
        if props:
            code, body = api(
                opener,
                "POST",
                "/api/leonardo/properties/set",
                {"pageId": pid, "properties": props, "merge": True},
            )
            if code != 200:
                print(f"FAIL set {rel}: {code} {body}")
                continue
            k = props.get("kind")
            if k:
                kind_counts[k] = kind_counts.get(k, 0) + 1

        code, page = api(
            opener,
            "POST",
            "/api/pages/info",
            {"pageId": pid, "includeContent": True, "format": "markdown"},
        )
        if code != 200 or not isinstance(page, dict):
            print(f"FAIL info {rel}: {code}")
            continue
        content = page.get("content")
        if not isinstance(content, str):
            continue
        cleaned = strip_yaml_fence(content)
        if cleaned != content:
            code, _ = api(
                opener,
                "POST",
                "/api/pages/update",
                {
                    "pageId": pid,
                    "content": cleaned,
                    "format": "markdown",
                    "operation": "replace",
                },
            )
            if code != 200:
                print(f"FAIL strip {rel}: {code}")
                continue
            print(f"stripped yaml fence {rel}")
        updated += 1
        print(f"OK {rel} props={props}")

    print("---")
    print(f"pages touched: {updated}")
    print("kind counts:", kind_counts)

    fence_sql = (
        "SELECT count(*) FROM pages WHERE deleted_at IS NULL "
        "AND content::text LIKE '%' || chr(96) || chr(96) || chr(96) || 'yaml%';\n"
    )
    fence_left = subprocess.check_output(
        [
            "sg",
            "docker",
            "-c",
            "docker exec -i leonardo-wiki-db-1 psql -U leonardo_wiki -d leonardo_wiki -tA",
        ],
        input=fence_sql,
        text=True,
    ).strip()
    print("pages still containing yaml fence:", fence_left)


if __name__ == "__main__":
    main()
