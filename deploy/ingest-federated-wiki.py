#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# dependencies = ["pyyaml", "requests"]
# ///
"""Ingest leonardo-*/wiki/**/*.md into Docmost Data Lab using the Sectio ontology map.

READ-ONLY on federated source wikis. Creates under space slug `data-lab`.
The sidebar parent is the page named by `isPartOf`. A directory such as
`wiki/projects/` is not a page. Body [[wikilinks]] become Docmost internal
links (/s/data-lab/p/<slugId>).
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import time
from dataclasses import dataclass, field
from pathlib import Path

import requests
import yaml
from ontology_map import (
    choose_sidebar_parent,
    ingest_gate,
    is_section_folder,
    map_frontmatter,
    sidebar_moves,
)

CODEBASE = Path("/home/leonardo.data/leonardo/codebase")
CFG = Path("/home/leonardo.data/leonardo/config/leonardo-wiki")
BASE = "http://127.0.0.1:3200"
CORTEX = "leonardo-internal"
SPACE_NAME = "Data Lab"
SPACE_SLUG = "data-lab"

FM_RE = re.compile(r"\A---\n(.*?)\n---\n?", re.DOTALL)
H1_RE = re.compile(r"^#\s+(.+?)\s*$", re.MULTILINE)
WIKILINK_RE = re.compile(
    r"(?:\\\[\\\[|\[\[)([^\]|#\\]+)(#[^\]|\\]*)?(?:\|([^\]]+?))?(?:\\\]\\\]|\]\])"
)


@dataclass
class Doc:
    repo: str
    rel: Path
    title: str
    body: str
    props: dict = field(default_factory=dict)
    body_sections: list[str] = field(default_factory=list)
    reports: list[str] = field(default_factory=list)
    skip: bool = False
    page_id: str | None = None
    slug_id: str | None = None

    @property
    def stem(self) -> str:
        return self.rel.stem

    @property
    def source(self) -> str:
        return f"{self.repo}/wiki/{self.rel.as_posix()}"


class Docmost:
    def __init__(self) -> None:
        self.s = requests.Session()
        key_path = CFG / "lian-api-key"
        if key_path.is_file():
            token = key_path.read_text().strip().split()[0]
            self.s.headers["Authorization"] = f"Bearer {token}"
            r = self.s.post(f"{BASE}/api/spaces", json={"query": ""}, timeout=60)
            if r.status_code < 400:
                return
        email = "admin@leonardocentre.local"
        password = (CFG / "admin-password").read_text().strip()
        r = self.s.post(
            f"{BASE}/api/auth/login",
            json={"email": email, "password": password},
            timeout=60,
        )
        r.raise_for_status()
        tok = r.cookies.get("authToken")
        if tok:
            self.s.cookies.set("authToken", tok, domain="127.0.0.1", path="/")
            self.s.headers["Authorization"] = f"Bearer {tok}"

    def call(self, method: str, path: str, **kw) -> dict:
        for attempt in range(5):
            r = self.s.request(method, f"{BASE}/api/{path}", timeout=120, **kw)
            if r.status_code == 429:
                time.sleep(2 + attempt)
                continue
            if r.status_code >= 400:
                raise RuntimeError(
                    f"{method} {path} -> {r.status_code}: {r.text[:400]}"
                )
            data = r.json() if r.text.strip() else {}
            if (
                isinstance(data, dict)
                and "data" in data
                and ("success" in data or "status" in data)
            ):
                return data["data"]
            return data
        raise RuntimeError(f"{method} {path} rate limited")

    @classmethod
    def admin(cls) -> Docmost:
        """Session that can see every space. The API key is a member of Data Lab only."""
        dm = cls.__new__(cls)
        dm.s = requests.Session()
        password = (CFG / "admin-password").read_text().strip()
        response = dm.s.post(
            f"{BASE}/api/auth/login",
            json={"email": "admin@leonardocentre.local", "password": password},
            timeout=60,
        )
        response.raise_for_status()
        token = response.cookies.get("authToken") or dm.s.cookies.get("authToken")
        if not token:
            raise RuntimeError("admin login returned no auth token")
        dm.s.cookies.set("authToken", token, domain="127.0.0.1", path="/")
        dm.s.headers["Authorization"] = f"Bearer {token}"
        return dm


PROVENANCE = {
    "tool": "ingest-federated-wiki",
    "host": "leonardo.data",
    "workspace": "/home/leonardo.data/leonardo/codebase/leonardo-wiki",
    "conversationId": "7a4cd7e9-495a-4b6c-9028-f291b095516a",
    "title": "federated wiki ingest",
}


class Mcp:
    """Wiki writes go through /mcp so the writer gate actually runs."""

    def __init__(self, session: requests.Session) -> None:
        self.s = session
        self.s.headers["Accept"] = "application/json, text/event-stream"
        self.s.headers["Content-Type"] = "application/json"
        self._n = 0
        self._ready = False

    def _parse(self, response: requests.Response) -> dict:
        ct = (response.headers.get("content-type") or "").lower()
        text = response.text or ""
        if "application/json" in ct:
            return response.json()
        payloads: list[dict] = []
        for line in text.splitlines():
            if not line.startswith("data:"):
                continue
            raw = line[5:].strip()
            if raw and raw != "[DONE]":
                payloads.append(json.loads(raw))
        if payloads:
            return payloads[-1]
        if text.strip().startswith("{"):
            return json.loads(text)
        raise RuntimeError(f"Unparseable MCP response: {text[:300]}")

    def call(self, name: str, arguments: dict) -> dict:
        if not self._ready:
            self._rpc(
                "initialize",
                {
                    "protocolVersion": "2024-11-05",
                    "capabilities": {},
                    "clientInfo": {"name": "ingest-federated-wiki", "version": "1"},
                },
            )
            self._ready = True
        result = self._rpc("tools/call", {"name": name, "arguments": arguments}).get(
            "result", {}
        )
        if result.get("isError"):
            text = (result.get("content") or [{}])[0].get("text", "")
            raise RuntimeError(text)
        return result

    def _rpc(self, method: str, params: dict) -> dict:
        self._n += 1
        response = self.s.post(
            f"{BASE}/mcp",
            json={"jsonrpc": "2.0", "id": self._n, "method": method, "params": params},
            timeout=120,
        )
        response.raise_for_status()
        # text/event-stream has no charset. requests would read it as latin-1
        # and turn an em dash into a character YAML refuses.
        response.encoding = "utf-8"
        return self._parse(response)


def write_page(
    mcp: Mcp,
    *,
    markdown: str,
    title: str,
    space_id: str,
    page_id: str | None,
    parent_page_id: str | None,
) -> str:
    """Create or replace one page through the gated MCP tools. Returns page id."""
    if page_id:
        result = mcp.call(
            "update_page",
            {
                "pageId": page_id,
                "title": title,
                "markdown": markdown,
                "mode": "replace",
                "reason": "ingest: sectio upsert",
                "provenance": PROVENANCE,
            },
        )
        return str((result.get("structuredContent") or {}).get("pageId") or page_id)
    args: dict = {
        "spaceId": space_id,
        "title": title,
        "markdown": markdown,
        "reason": "ingest: sectio create",
        "provenance": PROVENANCE,
    }
    if parent_page_id:
        args["parentPageId"] = parent_page_id
    result = mcp.call("create_page", args)
    created = (result.get("structuredContent") or {}).get("pageId")
    if not created:
        raise RuntimeError(f"create_page returned no pageId: {result}")
    return str(created)


def load_docs() -> list[Doc]:
    docs: list[Doc] = []
    for wiki in sorted(CODEBASE.glob("leonardo-*/wiki")):
        repo = wiki.parent.name
        for path in sorted(wiki.rglob("*.md")):
            if ".obsidian" in path.parts:
                continue
            rel = path.relative_to(wiki)
            raw = path.read_text(encoding="utf-8", errors="replace")
            fm: dict = {}
            body = raw
            m = FM_RE.match(raw)
            if m:
                try:
                    loaded = yaml.safe_load(m.group(1))
                    fm = loaded if isinstance(loaded, dict) else {}
                except yaml.YAMLError:
                    fm = {}
                body = raw[m.end() :]
            h1 = H1_RE.search(body)
            title = str(fm.get("title") or (h1.group(1) if h1 else rel.stem))[:250]
            mapped = map_frontmatter(
                fm,
                repo=repo,
                stem=rel.stem,
                source_path=f"{repo}/wiki/{rel.as_posix()}",
                rel_path=f"wiki/{rel.as_posix()}",
            )
            docs.append(
                Doc(
                    repo,
                    rel,
                    title,
                    body,
                    mapped.props,
                    mapped.body_sections,
                    mapped.reports,
                    mapped.skip,
                )
            )
    return docs


def yaml_scalar(value: object) -> str:
    """Quote a frontmatter value so a backtick or a colon cannot drop the properties."""
    if isinstance(value, bool):
        return "true" if value else "false"
    return json.dumps(str(value), ensure_ascii=False)


def emit_markdown(doc: Doc) -> str:
    props = dict(doc.props)
    # Sectio requires title in frontmatter; Docmost title alone is not enough.
    if not props.get("title"):
        props["title"] = doc.title
    lines = ["---"]
    for k, v in props.items():
        if isinstance(v, list):
            lines.append(f"{k}:")
            for item in v:
                lines.append(f"  - {yaml_scalar(item)}")
        else:
            lines.append(f"{k}: {yaml_scalar(v)}")
    lines.append("---")
    lines.append("")
    for section in doc.body_sections:
        lines.append(section)
        lines.append("")
    return "\n".join(lines) + doc.body.lstrip("\n")


def ensure_space(dm: Docmost) -> tuple[str, str]:
    data = dm.call("POST", "spaces", json={"query": ""})
    items = data.get("items") or data.get("spaces") or []
    for s in items:
        if s.get("slug") == SPACE_SLUG:
            return s["id"], s["slug"]
    created = dm.call(
        "POST",
        "spaces/create",
        json={"name": SPACE_NAME, "slug": SPACE_SLUG},
    )
    return created["id"], created.get("slug", SPACE_SLUG)


def _db(sql: str) -> str:
    """Read-only helper for Sectio-id lookups during re-ingest."""
    import subprocess

    user = subprocess.check_output(
        ["docker", "exec", "leonardo-wiki-db-1", "printenv", "POSTGRES_USER"],
        text=True,
    ).strip()
    db = subprocess.check_output(
        ["docker", "exec", "leonardo-wiki-db-1", "printenv", "POSTGRES_DB"],
        text=True,
    ).strip()
    pw = subprocess.check_output(
        ["docker", "exec", "leonardo-wiki-db-1", "printenv", "POSTGRES_PASSWORD"],
        text=True,
    ).strip()
    return subprocess.check_output(
        [
            "docker",
            "exec",
            "-e",
            f"PGPASSWORD={pw}",
            "leonardo-wiki-db-1",
            "psql",
            "-U",
            user,
            "-d",
            db,
            "-At",
            "-F",
            "\t",
            "-c",
            sql,
        ],
        text=True,
    ).strip()


def load_sectio_index(space_id: str) -> dict[str, tuple[str, str]]:
    """Map properties.id → (page_id, slug_id) for pages already in the space."""
    rows = _db(
        "SELECT properties->>'id', id::text, slug_id "
        "FROM pages "
        f"WHERE space_id = '{space_id}'::uuid "
        "AND deleted_at IS NULL "
        "AND properties ? 'id';"
    )
    out: dict[str, tuple[str, str]] = {}
    for line in rows.splitlines():
        if not line.strip():
            continue
        parts = line.split("\t")
        if len(parts) >= 3 and parts[0]:
            out[parts[0]] = (parts[1], parts[2])
    return out


def load_placements(
    space_id: str,
) -> dict[str, tuple[str, str, str, str]]:
    """page id → (parent id, parent title, parent sectio id, grandparent id)."""
    rows = _db(
        "SELECT p.id::text, "
        "coalesce(par.id::text, ''), "
        "coalesce(par.title, ''), "
        "coalesce(par.properties->>'id', ''), "
        "coalesce(par.parent_page_id::text, '') "
        "FROM pages p "
        "LEFT JOIN pages par ON par.id = p.parent_page_id AND par.deleted_at IS NULL "
        f"WHERE p.space_id = '{space_id}'::uuid AND p.deleted_at IS NULL;"
    )
    out: dict[str, tuple[str, str, str, str]] = {}
    for line in rows.splitlines():
        if not line.strip():
            continue
        parts = line.split("\t")
        if len(parts) >= 5 and parts[0]:
            out[parts[0]] = (parts[1], parts[2], parts[3], parts[4])
    return out


MANIFEST = Path(__file__).resolve().parent / "reingest" / "out" / "manifest.jsonl"
# Left where they are until the Data Development / Data Delivery clash is decided.
HELD_TAILS = frozenset({"megazord", "sql-database"})
# Mention rules attach a page to whichever hub it names most. They are not isPartOf.
STRUCTURAL_RULES = frozenset(
    {
        "fm-hub",
        "fm-parent",
        "root-score",
        "hub-repo-overlap",
        "key-contains-subject",
        "repo-match",
        "entity-hint",
        "repo-name-root",
    }
)
REPO_IN_URL = re.compile(r"github\.com/[^/]+/(leonardo-[A-Za-z0-9._-]+)")


def lift_to_root(dm: Docmost, page_id: str, move_n: list[int]) -> None:
    """Make a Hub a root. pages/move with a null parent clears isPartOf."""
    move_n[0] += 1
    dm.call(
        "POST",
        "pages/move",
        json={
            "pageId": page_id,
            "parentPageId": None,
            "position": f"b2{move_n[0]:04d}",
        },
    )


def move_page(dm: Docmost, page_id: str, parent_id: str, move_n: list[int]) -> None:
    move_n[0] += 1
    dm.call(
        "POST",
        "pages/move",
        json={
            "pageId": page_id,
            "parentPageId": parent_id,
            "position": f"b2{move_n[0]:04d}",
        },
    )


def lift_off_section_folder(
    dm: Docmost,
    page_id: str,
    wanted_parent: str | None,
    placement: tuple[str, str, str, str] | None,
    move_n: list[int],
) -> bool:
    """Move a page onto its isPartOf parent, or off an empty section directory."""
    if not placement:
        return False
    current, title, sectio_id, grandparent = placement
    target = wanted_parent
    if not target and is_section_folder(title, sectio_id):
        target = grandparent or None
    if not target or target == page_id or target == current:
        return False
    move_page(dm, page_id, target, move_n)
    return True


def _resolve_sectio(key: str, index: dict[str, str]) -> str | None:
    if key in index:
        return index[key]
    tail = key.split(":", 1)[-1]
    return next(
        (pid for sid, pid in index.items() if sid.split(":", 1)[-1] == tail),
        None,
    )


def wanted_sidebar_parents(
    docs: list[Doc],
    sectio_index: dict[str, tuple[str, str]],
) -> tuple[dict[str, str], dict[str, str]]:
    """page id → parent page id, and page id → why.

    Markdown ``isPartOf`` wins. The reviewed manifest fills a page that has
    none. A repo page named by exactly one hub's GitHub link uses that hub.
    """
    id_to_page = {sid: pair[0] for sid, pair in sectio_index.items()}
    page_to_sid = {pair[0]: sid for sid, pair in sectio_index.items()}
    wanted: dict[str, str] = {}
    why: dict[str, str] = {}

    if MANIFEST.is_file():
        for line in MANIFEST.read_text(encoding="utf-8").splitlines():
            if not line.strip():
                continue
            row = json.loads(line)
            sid = str(row.get("id") or "")
            parent_sid = row.get("parent")
            if (
                not sid
                or not isinstance(parent_sid, str)
                or row.get("parent_rule") not in STRUCTURAL_RULES
                or sid.split(":", 1)[-1] in HELD_TAILS
            ):
                continue
            page_id = _resolve_sectio(sid, id_to_page)
            parent_id = _resolve_sectio(parent_sid, id_to_page)
            if page_id and parent_id:
                wanted[page_id] = parent_id
                rule = "manifest" if row.get("parent_inferred") else "frontmatter"
                why[page_id] = f"{rule}:{row.get('parent_rule')}"

    for doc in docs:
        sid = str(doc.props.get("id") or "")
        page_id = _resolve_sectio(sid, id_to_page) if sid else None
        if not page_id or sid.split(":", 1)[-1] in HELD_TAILS:
            continue
        parent, _skip = choose_sidebar_parent(
            doc.props.get("isPartOf")
            if isinstance(doc.props.get("isPartOf"), str)
            else None,
            str(doc.props.get("type") or ""),
            id_to_page,
        )
        if parent:
            wanted[page_id] = parent
            why[page_id] = "markdown:isPartOf"

    repo_hubs: dict[str, set[str]] = {}
    if MANIFEST.is_file():
        for line in MANIFEST.read_text(encoding="utf-8").splitlines():
            if not line.strip():
                continue
            row = json.loads(line)
            if row.get("class") != "Hub":
                continue
            for ref in (row.get("props") or {}).get("externalRefs") or []:
                match = REPO_IN_URL.search(str(ref))
                if match:
                    repo_hubs.setdefault(match.group(1), set()).add(str(row["id"]))
    for page_id, sid in page_to_sid.items():
        if page_id in wanted:
            continue
        tail = sid.split(":", 1)[-1]
        hubs = repo_hubs.get(tail) or set()
        if len(hubs) != 1:
            continue
        parent_id = _resolve_sectio(next(iter(hubs)), id_to_page)
        if parent_id and parent_id != page_id:
            wanted[page_id] = parent_id
            why[page_id] = "unique-repo"

    return wanted, why


# Parents taken from leonardo-internal/wiki/trees/*.md and the locks already
# reviewed (four roots under Data Lab; dashboards under Data Lab platforms).
# A repo page goes under the hub that tree names for that repo.
TREE_PARENT_OF = {
    "hub:megazord": "hub:data-delivery",
    "hub:sql-database": "hub:data-delivery",
    "page:data-delivery": "hub:data-delivery",
    "page:development": "hub:data-development",
    "page:ai-automation": "hub:ai-automation",
    "page:labs-discovery": "hub:skills",
    "page:data-platforms": "hub:data-platforms",
    "page:lc-ingest": "hub:dataset-release",
    "determination:lc-ingest-name-2026-08-13": "hub:dataset-release",
    "determination:json-to-parquet-dropped-2026-08-13": "hub:dataset-release",
    "determination:text-pipeline-dropped-2026-08-13": "hub:dataset-release",
    "determination:data-deliveries-monday-2026-08-17": "hub:data-delivery",
    "determination:tbl-detached-2026-08-13": "hub:tbl-platform",
    "page:retired-lake-consolidation": "hub:lc-consolidation",
    "hub:json-to-parquet": "hub:dataset-release",
    "hub:text-pipeline": "hub:dataset-release",
    "hub:crawl-release": "hub:dataset-release",
    "page:dataset-intake": "hub:dataset-release",
    "hub:dashboard": "hub:data-platforms",
    "hub:relational-database": "hub:sql-database",
    "hub:leonardo-core": "hub:data-development",
    "hub:leonardo-data-lake": "hub:dataset-release",
    "hub:leonardo-post-crawler-processing": "hub:dataset-release",
    "hub:leonardo-golden-retriever": "hub:data-platforms",
    "hub:leonardo-dashboard-backend": "hub:data-platforms",
    "hub:leonardo-dashboard-backend-fastapi": "hub:data-platforms",
    "hub:leonardo-visualizations": "hub:data-platforms",
    "hub:leonardo-visualization-v1": "hub:data-platforms",
    "page:README": "hub:caddy",
    "page:AGENTS": "hub:data-platforms",
}


def place_parents(dm: Docmost, dry_run: bool) -> dict:
    space_id, _slug = ensure_space(dm)
    docs = [d for d in load_docs() if not d.skip]
    sectio_index = load_sectio_index(space_id)
    placements = load_placements(space_id)
    wanted, why = wanted_sidebar_parents(docs, sectio_index)
    current = {pid: place[0] or None for pid, place in placements.items()}
    parked = {
        pid
        for pid, (parent_id, title, sectio_id, _grand) in placements.items()
        if title == "federated-wiki" or is_section_folder(title, sectio_id)
    }
    moves = [
        (page_id, dest)
        for page_id, dest in sidebar_moves(current, wanted)
        if page_id in parked
    ]
    titles = {
        line.split("\t")[0]: line.split("\t")[1]
        for line in _db(
            "SELECT id::text, title FROM pages WHERE deleted_at IS NULL "
            f"AND space_id = '{space_id}'::uuid;"
        ).splitlines()
        if "\t" in line
    }
    samples = [
        {
            "title": titles.get(page_id, page_id),
            "from": titles.get(current.get(page_id) or "", ""),
            "to": titles.get(dest, dest),
            "why": why.get(page_id, ""),
        }
        for page_id, dest in moves[:20]
    ]
    moved = 0
    move_n = [0]
    if not dry_run:
        for page_id, dest in moves:
            move_page(dm, page_id, dest, move_n)
            moved += 1
            if moved % 25 == 0:
                print(f"  moved {moved}/{len(moves)}")
    fw_ids = {pid for pid, title in titles.items() if title == "federated-wiki"}
    return {
        "dry_run": dry_run,
        "moves": len(moves),
        "moved": moved,
        "leaving_federated_wiki": sum(
            1 for page_id, _dest in moves if current.get(page_id) in fw_ids
        ),
        "held": sorted(HELD_TAILS),
        "samples": samples,
    }


def place_tree(dm: Docmost, dry_run: bool) -> dict:
    """Move pages the four tree files name, off the flat federated-wiki list."""
    space_id, _slug = ensure_space(dm)
    sectio_index = load_sectio_index(space_id)
    placements = load_placements(space_id)
    id_to_page = {sid: pair[0] for sid, pair in sectio_index.items()}
    wanted: dict[str, str] = {}
    missing: list[str] = []
    for sid, parent_sid in TREE_PARENT_OF.items():
        page_id = id_to_page.get(sid)
        parent_id = id_to_page.get(parent_sid)
        if not page_id or not parent_id:
            missing.append(f"{sid} → {parent_sid}")
            continue
        wanted[page_id] = parent_id
    current = {pid: place[0] or None for pid, place in placements.items()}
    parked = {
        pid
        for pid, (_parent, title, sectio_id, _grand) in placements.items()
        if title == "federated-wiki" or is_section_folder(title, sectio_id)
    }
    moves = [
        (page_id, dest)
        for page_id, dest in sidebar_moves(current, wanted)
        if page_id in parked
    ]
    titles = {
        line.split("\t")[0]: line.split("\t")[1]
        for line in _db(
            "SELECT id::text, title FROM pages WHERE deleted_at IS NULL "
            f"AND space_id = '{space_id}'::uuid;"
        ).splitlines()
        if "\t" in line
    }
    samples = [
        {
            "title": titles.get(page_id, page_id),
            "to": titles.get(dest, dest),
        }
        for page_id, dest in moves
    ]
    moved = 0
    move_n = [0]
    if not dry_run:
        for page_id, dest in moves:
            move_page(dm, page_id, dest, move_n)
            moved += 1
    return {
        "dry_run": dry_run,
        "moves": len(moves),
        "moved": moved,
        "missing": missing,
        "samples": samples,
    }


UNDER_DATA_PLATFORMS = ("hub:caddy", "hub:tbl-platform")
FLAT_DECISION_PARENT = (
    ("assimilate PLAN", "hub:leonardo-wiki"),
    ("Standing duties", "hub:dataset-release"),
    ("rfyear", "hub:dataset-release"),
    ("Rfyear", "hub:dataset-release"),
)


def place_decisions(dm: Docmost, dry_run: bool) -> dict:
    """Caddy and TBL under Data Lab platforms. Decisions under {hub}/Decisions."""
    space_id, _slug = ensure_space(dm)
    index = load_sectio_index(space_id)
    id_to_page = {sid: pair[0] for sid, pair in index.items()}
    platforms = id_to_page["hub:data-platforms"]
    placements = load_placements(space_id)
    move_n = [0]
    moved_hubs: list[str] = []
    for sid in UNDER_DATA_PLATFORMS:
        page_id = id_to_page.get(sid)
        if not page_id:
            continue
        current = placements.get(page_id, ("", "", "", ""))[0]
        if current == platforms:
            continue
        moved_hubs.append(sid)
        if not dry_run:
            move_page(dm, page_id, platforms, move_n)

    rows = _db(
        "SELECT p.id::text, coalesce(p.parent_page_id::text, ''), "
        "coalesce(p.properties->>'type', ''), p.title, "
        "coalesce(par.title, ''), coalesce(par.properties->>'id', ''), "
        "coalesce(par.properties->>'owner', '') "
        "FROM pages p "
        "LEFT JOIN pages par ON par.id = p.parent_page_id AND par.deleted_at IS NULL "
        f"WHERE p.space_id = '{space_id}'::uuid AND p.deleted_at IS NULL "
        "AND (p.properties->>'type' = 'Decision' "
        "OR p.title ILIKE 'Decision:%' OR p.title ILIKE 'Decision —%' "
        "OR p.title ILIKE 'Decision -%' OR p.title ILIKE '%rfyear%');"
    )
    by_hub: dict[str, list[str]] = {}
    hub_owner: dict[str, str] = {}
    hub_sid: dict[str, str] = {}
    skipped: list[str] = []
    for line in rows.splitlines():
        page_id, parent_id, _typ, title, parent_title, parent_sid, owner = (
            line.split("\t") + [""] * 7
        )[:7]
        if parent_title.strip().lower() == "decisions":
            continue
        if not parent_sid or parent_title == "federated-wiki":
            parent_sid = next(
                (dest for needle, dest in FLAT_DECISION_PARENT if needle in title),
                "",
            )
            parent_id = id_to_page.get(parent_sid, "")
        if not parent_id or not parent_sid:
            skipped.append(title)
            continue
        by_hub.setdefault(parent_id, []).append(page_id)
        hub_sid[parent_id] = parent_sid
        if owner.startswith("person:"):
            hub_owner.setdefault(parent_id, owner)

    created: list[str] = []
    moved_decisions = 0
    for hub_id, decision_ids in by_hub.items():
        sid = hub_sid[hub_id]
        tail = sid.split(":", 1)[-1]
        decisions_sid = f"reference:decisions-{tail}"
        existing = index.get(decisions_sid)
        if existing:
            decisions_id = existing[0]
        else:
            child = _db(
                "SELECT id::text FROM pages WHERE deleted_at IS NULL "
                f"AND parent_page_id = '{hub_id}'::uuid AND lower(title) = 'decisions';"
            ).strip()
            if child:
                decisions_id = child.splitlines()[0]
            elif dry_run:
                decisions_id = ""
                created.append(decisions_sid)
            else:
                owner = hub_owner.get(hub_id, "person:llohann")
                body = (
                    f"---\nid: {decisions_sid}\ntype: Reference\ntitle: Decisions\n"
                    f"isPartOf: {sid}\nowner: {owner}\n---\n\n"
                    "Decisions about this page.\n"
                )
                page = dm.call(
                    "POST",
                    "pages/create",
                    json={
                        "spaceId": space_id,
                        "title": "Decisions",
                        "content": body,
                        "format": "markdown",
                        "parentPageId": hub_id,
                    },
                )
                decisions_id = page["id"]
                created.append(decisions_sid)
                got = _db(
                    "SELECT coalesce(properties->>'id','') FROM pages "
                    f"WHERE id = '{decisions_id}'::uuid;"
                ).strip()
                if got != decisions_sid:
                    dm.call(
                        "POST",
                        "leonardo/properties/set",
                        json={
                            "pageId": decisions_id,
                            "properties": {
                                "id": decisions_sid,
                                "type": "Reference",
                                "title": "Decisions",
                                "isPartOf": sid,
                                "owner": owner,
                            },
                            "merge": True,
                        },
                    )
        if not decisions_id and not dry_run:
            continue
        for page_id in decision_ids:
            if decisions_id and page_id == decisions_id:
                continue
            moved_decisions += 1
            if not dry_run:
                move_page(dm, page_id, decisions_id, move_n)
    return {
        "dry_run": dry_run,
        "caddy_tbl_moved": moved_hubs,
        "decisions_pages": created,
        "decisions_moved": moved_decisions,
        "skipped": skipped,
    }


def _page_id_from_search(result: dict, title: str) -> str | None:
    structured = result.get("structuredContent") or {}
    items = structured.get("items") or structured.get("pages") or []
    for item in items:
        if isinstance(item, dict) and item.get("title") == title:
            return str(item.get("pageId") or item.get("id") or "")
    text = (result.get("content") or [{}])[0].get("text", "")
    for block in text.split("\n\n"):
        if title in block and "pageId:" in block:
            return block.split("pageId:")[1].split(",")[0].split(")")[0].strip()
    return None


def reingest_one(dm: Docmost, stem: str) -> None:
    """Write one federated page through the MCP gate, then park a decision."""
    docs = [d for d in load_docs() if not d.skip and d.stem == stem]
    if len(docs) != 1:
        raise SystemExit(f"expected one page named {stem}, found {len(docs)}")
    doc = docs[0]
    gate = ingest_gate(doc.props)
    if gate:
        print(json.dumps({"source": doc.source, "refused_locally": gate}, indent=2))
        return
    md = emit_markdown(doc)
    mcp = Mcp(dm.s)
    found = mcp.call("search_pages", {"query": doc.title, "limit": 10})
    page_id = _page_id_from_search(found, doc.title)
    if not page_id:
        raise SystemExit(f"API search did not find {doc.title!r}")
    bad = "\n".join(
        line for line in md.splitlines() if not line.startswith("isPartOf:")
    )
    refused = ""
    try:
        write_page(
            mcp,
            markdown=bad,
            title=doc.title,
            space_id="",
            page_id=page_id,
            parent_page_id=None,
        )
    except RuntimeError as exc:
        refused = str(exc)
    if "ROOT_NOT_HUB" not in refused:
        raise SystemExit(f"expected the API to refuse a root Decision, got {refused!r}")
    write_page(
        mcp,
        markdown=md,
        title=doc.title,
        space_id="",
        page_id=page_id,
        parent_page_id=None,
    )
    space_id, _slug = ensure_space(dm)
    index = load_sectio_index(space_id)
    parent_sid = str(doc.props.get("isPartOf") or "")
    decisions = index.get(f"reference:decisions-{parent_sid.split(':', 1)[-1]}")
    moved = False
    if decisions:
        move_page(dm, page_id, decisions[0], [0])
        moved = True
    print(
        json.dumps(
            {
                "source": doc.source,
                "pageId": page_id,
                "api_refused_without_parent": "ROOT_NOT_HUB",
                "written_via": "mcp update_page",
                "id": doc.props.get("id"),
                "isPartOf": parent_sid,
                "moved_under_decisions": moved,
            },
            indent=2,
        )
    )


REVIEW_DIR = Path(__file__).resolve().parent / "reingest" / "out" / "review"
# The page reviews put Caddy and TBL on Platforms and infrastructure.
# A later instruction keeps both under Data Lab platforms.
PARENT_OVERRIDE = {
    "service:caddy": "hub:data-platforms",
    "hub:caddy": "hub:data-platforms",
    "service:tbl-platform": "hub:data-platforms",
    "hub:tbl-platform": "hub:data-platforms",
}
# Facts that exist only on a page the review merges away.
CARRY_ONTO = {
    "decision:2026-10-12-schemas-and-collection-manifests-sot": (
        "The collection registry JSON was deleted on 2026-11-17 and must not be restored. "
        "DataLakeConnector.collection_registry and folder_registry load collections/registry/*.json."
    ),
    "decision:2026-12-01-leonardo-classes-v4": (
        "depends_on and blocks are not relations on a page."
    ),
}


def load_review_verdicts() -> tuple[
    dict[str, str], dict[str, str], dict[str, str], list[str]
]:
    """Parents, classes, merges, and drops from the page-review verdict files."""
    parents: dict[str, str] = {}
    classes: dict[str, str] = {}
    merges: dict[str, str] = {}
    drops: list[str] = []
    for path in sorted(REVIEW_DIR.glob("verdicts-*.yaml")):
        data = yaml.safe_load(path.read_text(encoding="utf-8")) or {}
        for key, value in (data.get("parents") or {}).items():
            if isinstance(value, dict):
                parent = value.get("parent")
                if parent:
                    parents[str(key)] = str(parent)
                if value.get("class"):
                    classes[str(key)] = str(value["class"])
            elif value:
                parents[str(key)] = str(value)
        for key, value in (data.get("classes") or {}).items():
            classes[str(key)] = str(value)
        for key, value in (data.get("merges") or {}).items():
            merges[str(key)] = str(value)
        drops.extend(str(item) for item in (data.get("drops") or []))
    for key, parent in PARENT_OVERRIDE.items():
        if key in parents:
            parents[key] = parent
    return parents, classes, merges, drops


def _resolve_page(
    key: str, index: dict[str, tuple[str, str]]
) -> tuple[str | None, str]:
    if key in index:
        return index[key][0], "exact"
    tail = key.split(":", 1)[-1]
    hits = list(
        dict.fromkeys(
            pair[0] for sid, pair in index.items() if sid.split(":", 1)[-1] == tail
        )
    )
    if len(hits) == 1:
        return hits[0], "tail"
    if len(hits) > 1:
        return None, "ambiguous"
    return None, "missing"


def _mcp_text(result: dict) -> str:
    content = result.get("content") or []
    if content and isinstance(content[0], dict):
        return str(content[0].get("text") or "")
    return ""


def _set_type(markdown: str, new_type: str) -> str:
    match = FM_RE.match(markdown)
    if not match:
        return markdown
    front = match.group(1)
    line = f"type: {yaml_scalar(new_type)}"
    if re.search(r"(?m)^type:", front):
        front = re.sub(r"(?m)^type:.*$", line, front, count=1)
    else:
        front = line + "\n" + front
    if (
        new_type == "Person"
        and "lian" in front
        and not re.search(r"(?m)^email:", front)
    ):
        front += '\nemail: "lian@golden-ratio.it"'
        if not re.search(r"(?m)^externalRefs:", front):
            front += '\nexternalRefs:\n  - "other · lian@golden-ratio.it"'
    return f"---\n{front}\n---\n" + markdown[match.end() :]


def _set_is_part_of(markdown: str, parent_sid: str) -> str:
    match = FM_RE.match(markdown)
    if not match:
        return markdown
    front = match.group(1)
    line = f"isPartOf: {yaml_scalar(parent_sid)}"
    if re.search(r"(?m)^isPartOf:", front):
        front = re.sub(r"(?m)^isPartOf:.*$", line, front, count=1)
    else:
        front = front.rstrip() + "\n" + line
    return f"---\n{front}\n---\n" + markdown[match.end() :]


def _front_type(markdown: str) -> str:
    match = FM_RE.match(markdown)
    if not match:
        return ""
    loaded = yaml.safe_load(match.group(1)) or {}
    return str(loaded.get("type") or "") if isinstance(loaded, dict) else ""


def _ensure_decisions(
    dm: Docmost,
    mcp: Mcp,
    space_id: str,
    index: dict[str, tuple[str, str]],
    parent_id: str,
    parent_sid: str,
    dry_run: bool,
) -> str:
    tail = parent_sid.split(":", 1)[-1]
    decisions_sid = f"reference:decisions-{tail}"
    existing = index.get(decisions_sid)
    if existing:
        return existing[0]
    child = _db(
        "SELECT id::text FROM pages WHERE deleted_at IS NULL "
        f"AND parent_page_id = '{parent_id}'::uuid AND lower(title) = 'decisions' LIMIT 1;"
    ).strip()
    if child:
        return child.splitlines()[0]
    if dry_run:
        return ""
    markdown = (
        f"---\nid: {yaml_scalar(decisions_sid)}\ntype: {yaml_scalar('Reference')}\n"
        f"title: {yaml_scalar('Decisions')}\nisPartOf: {yaml_scalar(parent_sid)}\n"
        f"owner: {yaml_scalar('person:llohann')}\n---\n\nDecisions about this page.\n"
    )
    created = write_page(
        mcp,
        markdown=markdown,
        title="Decisions",
        space_id=space_id,
        page_id=None,
        parent_page_id=parent_id,
    )
    index[decisions_sid] = (created, "")
    return created


UTILS_SENTENCE = (
    "The leonardo-utils checkout was archived on 2026-10-05 at "
    "~/leonardo/codebase/archived/leonardo-utils.tar.gz. "
    "The GitHub repo lsperanca-imperial/leonardo-utils is still there. "
    "Do not clone it onto leonardo.data."
)
DEPENDS_SENTENCE = "depends_on and blocks are not relations on a page."


def _append_sentence(markdown: str, sentence: str) -> str:
    if sentence in markdown:
        return markdown
    return markdown.rstrip() + "\n\n" + sentence + "\n"


def merge_left_behind(
    dm: Docmost,
    mcp: Mcp,
    space_id: str,
    index: dict[str, tuple[str, str]],
    dry_run: bool,
) -> dict:
    """The three merges whose target page was not in the space."""
    done: list[str] = []
    errors: list[str] = []

    def sid_page(key: str) -> str | None:
        page_id, _how = _resolve_page(key, index)
        return page_id

    host_parent = sid_page("hub:services-and-infrastructure")
    host = sid_page("service:leonardo-data")
    if host_parent and not host:
        markdown = (
            "---\n"
            f"id: {yaml_scalar('service:leonardo-data')}\n"
            f"type: {yaml_scalar('Service')}\n"
            f"title: {yaml_scalar('leonardo.data')}\n"
            f"isPartOf: {yaml_scalar('hub:services-and-infrastructure')}\n"
            f"owner: {yaml_scalar('person:llohann')}\n"
            "---\n\n"
            "# leonardo.data\n\n"
            "Hetzner host for Data Lab file ops. The Box mirror is the default read path.\n\n"
            f"{UTILS_SENTENCE}\n"
        )
        if dry_run:
            done.append("create service:leonardo-data with the leonardo-utils sentence")
        else:
            try:
                created = write_page(
                    mcp,
                    markdown=markdown,
                    title="leonardo.data",
                    space_id=space_id,
                    page_id=None,
                    parent_page_id=host_parent,
                )
                index["service:leonardo-data"] = (created, "")
                done.append("created service:leonardo-data")
            except RuntimeError as exc:
                errors.append(f"leonardo-data: {exc}")

    wiki = sid_page("hub:leonardo-wiki")
    classes = sid_page("decision:2026-12-01-leonardo-classes-v4")
    if wiki and not classes:
        source = (
            CODEBASE / "leonardo-wiki/wiki/decisions/2026-12-01-leonardo-classes-v4.md"
        )
        body = source.read_text(encoding="utf-8")
        body = _append_sentence(body, DEPENDS_SENTENCE)
        if "isPartOf:" not in body.split("---", 2)[1]:
            body = body.replace(
                "owner: person:llohann\n",
                "owner: person:llohann\nisPartOf: hub:leonardo-wiki\n",
                1,
            )
        if dry_run:
            done.append("create decision:2026-12-01-leonardo-classes-v4")
        else:
            try:
                created = write_page(
                    mcp,
                    markdown=body,
                    title="Leonardo classes v4",
                    space_id=space_id,
                    page_id=None,
                    parent_page_id=wiki,
                )
                index["decision:2026-12-01-leonardo-classes-v4"] = (created, "")
                container = _ensure_decisions(
                    dm,
                    mcp,
                    space_id,
                    index,
                    wiki,
                    "hub:leonardo-wiki",
                    False,
                )
                if container:
                    move_page(dm, created, container, [9100])
                done.append("created classes v4 under Leonardo Wiki / Decisions")
            except RuntimeError as exc:
                errors.append(f"classes v4: {exc}")

    october = _db(
        "SELECT id::text FROM pages WHERE deleted_at IS NULL "
        f"AND space_id = '{space_id}'::uuid "
        "AND title = 'TBL: Moji designed; Leonardo maintains' LIMIT 1;"
    ).strip()
    tbl = sid_page("hub:tbl-platform")
    if october and tbl and not dry_run:
        try:
            current = _mcp_text(mcp.call("get_page", {"pageId": october}))
            fenced = (
                "---\n"
                f"id: {yaml_scalar('decision:tbl-maintenance-ours-2026-10-26')}\n"
                f"type: {yaml_scalar('Decision')}\n"
                f"title: {yaml_scalar('TBL: Moji designed; Leonardo maintains')}\n"
                f"isPartOf: {yaml_scalar('hub:tbl-platform')}\n"
                f"owner: {yaml_scalar('person:llohann')}\n"
                "externalRefs:\n"
                '  - "other · user correction 2026-10-26"\n'
                "---\n\n"
            )
            body = (
                current.split("---\n", 2)[-1]
                if current.startswith("---\n")
                else current
            )
            write_page(
                mcp,
                markdown=fenced + body.lstrip("\n"),
                title="TBL: Moji designed; Leonardo maintains",
                space_id=space_id,
                page_id=october,
                parent_page_id=None,
            )
            index["decision:tbl-maintenance-ours-2026-10-26"] = (october, "")
            container = _ensure_decisions(
                dm, mcp, space_id, index, tbl, "hub:tbl-platform", False
            )
            if container and container != october:
                move_page(dm, october, container, [9101])
            done.append("filed the October TBL decision")
        except RuntimeError as exc:
            errors.append(f"tbl october: {exc}")
    elif october and dry_run:
        done.append(
            "file the October TBL page as decision:tbl-maintenance-ours-2026-10-26"
        )

    for source_key in (
        "determination:tbl-detached-2026-08-13",
        "decision:tbl-detached-2026-08-13",
        "determination:2026-12-01-sectio-mondayitem",
    ):
        source = sid_page(source_key)
        if not source:
            continue
        if dry_run:
            done.append(f"trash {source_key} after its target exists")
            continue
        if "tbl-detached" in source_key and not sid_page(
            "decision:tbl-maintenance-ours-2026-10-26"
        ):
            continue
        if "mondayitem" in source_key and not sid_page(
            "decision:2026-12-01-leonardo-classes-v4"
        ):
            continue
        try:
            dm.call("POST", "pages/delete", json={"pageId": source})
            done.append(f"trashed {source_key}")
        except RuntimeError as exc:
            errors.append(f"{source_key}: {exc}")

    return {"done": done, "errors": errors}


# Pages left as direct children of federated-wiki. Parent is the subject from the
# page review, or the hub named on the source file. Decisions go under Decisions.
LOOSE_PARENTS: tuple[tuple[str, str, bool], ...] = (
    ("Add mondayItem to the Sectio schema", "hub:leonardo-wiki", True),
    ("Box Sign — GOLDEN NDA templates", "hub:data-sharing", False),
    ("Box Transverse: Tier A vectorized, operated by Lian", "hub:embeddings", False),
    ("Catastrophe recovery: three SoTs + live hosts", "hub:catastrophe-recovery", True),
    (
        "Cloud pipeline: start command + process registry",
        "project:dataset-release-slice",
        False,
    ),
    ("`collection_registry.json` discontinued as SoT", "hub:data-architecture", True),
    (
        "Contribution — [[data-lab]] ← [[data-meeting-2026-11-19]]",
        "hub:data-lab",
        False,
    ),
    ("Day page template", "hub:ai-automation", False),
    (
        "Docs platform: evaluate WeKnora (editing + external) vs BookStack",
        "hub:ai-automation",
        False,
    ),
    (
        "Gas Town ground-down: Beads SoT, Monday start/end, knowledge MCP",
        "hub:ai-automation",
        True,
    ),
    ("Imperial personal OneDrive (rclone)", "service:leonardo-data", False),
    (
        "Leonardo Wiki: Tier A as independent pages + Box pointer standard",
        "hub:leonardo-wiki",
        False,
    ),
    ('Leonardo Wiki: "Using Leonardo" documentation', "hub:leonardo-wiki", False),
    (
        "Live architecture: iDrive e2 + Hetzner×2 + Linode + Imperial GPU",
        "hub:data-architecture",
        True,
    ),
    ("LLMPod: vLLM Inference Pod Manager", "hub:embeddings", False),
    ("Llohann Dallagnol Speranca", "hub:data-lab", False),
    ("Members roster (Box) — Data Lab people data", "hub:data-lab", False),
    ("Monday.com — Leonardo Centre", "hub:data-lab", False),
    ("Monday MCP auth (Cursor Desktop vs agent CLI)", "service:leonardo-data", False),
    (
        "OpenMirror: OpenAlex mirror + literature-review MCP as a service + skills",
        "hub:ai-automation",
        False,
    ),
    ("Rename repo → `leonardo-data-lake`", "hub:leonardo-data-lake", False),
    ("Skills map", "hub:leonardo-wiki", False),
    (
        "Source: No ssh annotators (Matteo ↔ Llohann + CEO scope adds)",
        "hub:annotation-platform",
        False,
    ),
    ("Wiki index", "hub:leonardo-wiki", False),
)


def place_loose(dm: Docmost, dry_run: bool) -> dict:
    """Move the leftover federated-wiki children onto the parent named above."""
    space_id, _slug = ensure_space(dm)
    index = load_sectio_index(space_id)
    rows = _db(
        "SELECT p.id::text, p.title FROM pages p "
        "JOIN pages fw ON fw.id = p.parent_page_id "
        f"WHERE p.space_id = '{space_id}'::uuid AND p.deleted_at IS NULL "
        "AND fw.deleted_at IS NULL AND fw.title = 'federated-wiki' "
        "AND fw.parent_page_id IS NOT NULL AND p.title <> 'Data Lab';"
    )
    by_title = {
        line.split("\t", 1)[1]: line.split("\t", 1)[0]
        for line in rows.splitlines()
        if "\t" in line
    }
    mcp = Mcp(dm.s)
    move_n = [9200]
    moved: list[str] = []
    missing_page: list[str] = []
    missing_parent: list[str] = []
    errors: list[str] = []
    for title, parent_sid, is_decision in LOOSE_PARENTS:
        page_id = by_title.get(title)
        if not page_id:
            missing_page.append(title)
            continue
        parent_id, how = _resolve_page(parent_sid, index)
        if not parent_id or how == "ambiguous":
            missing_parent.append(f"{title} → {parent_sid}")
            continue
        dest = parent_id
        if is_decision:
            try:
                dest = _ensure_decisions(
                    dm, mcp, space_id, index, parent_id, parent_sid, dry_run
                )
            except RuntimeError as exc:
                errors.append(f"{title}: {exc}")
                continue
            if not dest:
                moved.append(f"{title} → {parent_sid}/Decisions")
                continue
        label = f"{title} → {parent_sid}" + ("/Decisions" if is_decision else "")
        if dry_run:
            moved.append(label)
            continue
        try:
            move_page(dm, page_id, dest, move_n)
            moved.append(label)
        except RuntimeError as exc:
            errors.append(f"{title}: {exc}")
    return {
        "dry_run": dry_run,
        "moved": moved,
        "not_under_federated_wiki": missing_page,
        "missing_parent": missing_parent,
        "errors": errors,
    }


PEOPLE_SID = "hub:people"
PEOPLE_REQUEST = (
    "Can you move the Person pages to General? They should sit in a People Hub"
)


def space_by_slug(dm: Docmost, slug: str) -> tuple[str, str] | None:
    data = dm.call("POST", "spaces", json={"query": ""})
    items = data.get("items") or data.get("spaces") or []
    for space in items:
        if space.get("slug") == slug:
            return space["id"], space["slug"]
    return None


def place_people(dm: Docmost, dry_run: bool) -> dict:
    """Move every Person page into General, under a People hub.

    The ingest API key is a member of Data Lab only, so this uses the admin
    session that can open General.
    """
    dm = Docmost.admin()
    general = space_by_slug(dm, "general")
    if not general:
        return {"errors": ["General space is missing"]}
    general_id, _slug = general
    hub_row = _db(
        "SELECT id::text, space_id::text FROM pages "
        "WHERE deleted_at IS NULL AND properties->>'id' = 'hub:people' LIMIT 1;"
    ).strip()
    hub_id = ""
    hub_space = ""
    if hub_row:
        hub_id, hub_space = hub_row.split("\t", 1)
    created = False
    if not hub_id and not dry_run:
        mcp = Mcp(dm.s)
        markdown = (
            f"---\nid: {yaml_scalar(PEOPLE_SID)}\ntype: {yaml_scalar('Hub')}\n"
            f"title: {yaml_scalar('People')}\n"
            f"owner: {yaml_scalar('person:llohann')}\n---\n\n"
            "People of the Leonardo Centre. Person pages sit here.\n"
        )
        result = mcp.call(
            "create_page",
            {
                "spaceId": general_id,
                "title": "People",
                "markdown": markdown,
                "requested_by": "l.dallagnol-speranca@imperial.ac.uk",
                "request": PEOPLE_REQUEST,
                "reason": "ingest: People hub in General",
                "provenance": PROVENANCE,
            },
        )
        hub_id = str((result.get("structuredContent") or {}).get("pageId") or "")
        if not hub_id:
            return {"errors": [f"create_page returned no pageId: {result}"]}
        created = True
        hub_space = general_id
    if not hub_id and dry_run:
        created = True
        hub_space = general_id

    rows = _db(
        "SELECT p.id::text, coalesce(p.properties->>'id',''), p.title, "
        "s.slug, coalesce(par.properties->>'type','') "
        "FROM pages p "
        "JOIN spaces s ON s.id = p.space_id "
        "LEFT JOIN pages par ON par.id = p.parent_page_id AND par.deleted_at IS NULL "
        "WHERE p.deleted_at IS NULL AND p.properties->>'type' = 'Person' "
        "ORDER BY CASE WHEN par.properties->>'type' = 'Person' THEN 0 ELSE 1 END, "
        "p.title;"
    )
    people: list[tuple[str, str, str, str]] = []
    for line in rows.splitlines():
        parts = line.split("\t")
        if len(parts) >= 4:
            people.append((parts[0], parts[1], parts[2], parts[3]))
    moved_space: list[str] = []
    moved_under: list[str] = []
    errors: list[str] = []
    if dry_run:
        return {
            "dry_run": True,
            "hub": PEOPLE_SID,
            "create_hub": created or not hub_id,
            "people": [f"{sid or title} ({slug})" for _pid, sid, title, slug in people],
            "errors": errors,
        }
    if hub_id and hub_space != general_id:
        try:
            dm.call(
                "POST",
                "pages/move-to-space",
                json={"pageId": hub_id, "spaceId": general_id},
            )
            moved_space.append("People hub → general")
        except RuntimeError as exc:
            errors.append(f"People hub: {exc}")
            return {"errors": errors}
    move_n = [0]
    for page_id, sid, title, slug in people:
        label = sid or title
        if slug != "general":
            try:
                dm.call(
                    "POST",
                    "pages/move-to-space",
                    json={"pageId": page_id, "spaceId": general_id},
                )
                moved_space.append(label)
            except RuntimeError as exc:
                errors.append(f"{label}: {exc}")
                continue
        if not hub_id:
            errors.append(f"{label}: People hub was not created")
            continue
        try:
            move_page(dm, page_id, hub_id, move_n)
            moved_under.append(label)
        except RuntimeError as exc:
            errors.append(f"{label}: {exc}")
    return {
        "dry_run": False,
        "hub": PEOPLE_SID,
        "created_hub": created,
        "moved_to_general": moved_space,
        "under_people": moved_under,
        "errors": errors,
    }


LABS_SID = "hub:labs"
LABS_REQUEST = "move the lab pages to General as well."


def place_labs(dm: Docmost, dry_run: bool) -> dict:
    """Move the lab programmes into General, and rename the Leonardo space to Public."""
    dm = Docmost.admin()
    renamed: str | None = None
    space_row = _db(
        "SELECT id::text, slug, name FROM spaces WHERE deleted_at IS NULL "
        "AND (slug IN ('leonardo', 'public') OR name IN ('Leonardo', 'Public')) "
        "ORDER BY CASE slug WHEN 'leonardo' THEN 0 WHEN 'public' THEN 1 ELSE 2 END "
        "LIMIT 1;"
    ).strip()
    if space_row:
        space_id, slug, name = space_row.split("\t", 2)
        if name != "Public" or slug != "public":
            renamed = f"{name} ({slug}) → Public (public)"
            if not dry_run:
                dm.call(
                    "POST",
                    "spaces/update",
                    json={"spaceId": space_id, "name": "Public", "slug": "public"},
                )

    general = space_by_slug(dm, "general")
    if not general:
        return {"renamed": renamed, "errors": ["General space is missing"]}
    general_id, _slug = general
    hub_row = _db(
        "SELECT id::text, space_id::text FROM pages "
        "WHERE deleted_at IS NULL AND properties->>'id' = 'hub:labs' LIMIT 1;"
    ).strip()
    hub_id = ""
    hub_space = ""
    created = False
    if hub_row:
        hub_id, hub_space = hub_row.split("\t", 1)
    if not hub_id and not dry_run:
        mcp = Mcp(dm.s)
        markdown = (
            f"---\nid: {yaml_scalar(LABS_SID)}\ntype: {yaml_scalar('Hub')}\n"
            f"title: {yaml_scalar('Labs')}\n"
            f"owner: {yaml_scalar('person:llohann')}\n---\n\n"
            "Labs of the Leonardo Centre. Lab pages sit here.\n"
        )
        result = mcp.call(
            "create_page",
            {
                "spaceId": general_id,
                "title": "Labs",
                "markdown": markdown,
                "requested_by": "l.dallagnol-speranca@imperial.ac.uk",
                "request": LABS_REQUEST,
                "reason": "ingest: Labs hub in General",
                "provenance": PROVENANCE,
            },
        )
        hub_id = str((result.get("structuredContent") or {}).get("pageId") or "")
        if not hub_id:
            return {
                "renamed": renamed,
                "errors": [f"create_page returned no pageId: {result}"],
            }
        created = True
        hub_space = general_id
    if not hub_id and dry_run:
        created = True
        hub_space = general_id

    rows = _db(
        "SELECT p.id::text, coalesce(p.properties->>'id',''), p.title, s.slug "
        "FROM pages p "
        "JOIN spaces s ON s.id = p.space_id "
        "WHERE p.deleted_at IS NULL AND p.properties->>'type' = 'Programme' "
        "AND (coalesce(p.properties->>'id','') LIKE '%-lab' OR p.title LIKE '% Lab') "
        "ORDER BY p.title;"
    )
    labs: list[tuple[str, str, str, str]] = []
    for line in rows.splitlines():
        parts = line.split("\t")
        if len(parts) >= 4:
            labs.append((parts[0], parts[1], parts[2], parts[3]))
    if dry_run:
        return {
            "dry_run": True,
            "renamed": renamed,
            "hub": LABS_SID,
            "create_hub": created or not hub_id,
            "labs": [f"{sid or title} ({slug})" for _pid, sid, title, slug in labs],
            "errors": [],
        }
    if hub_id and hub_space != general_id:
        dm.call(
            "POST",
            "pages/move-to-space",
            json={"pageId": hub_id, "spaceId": general_id},
        )
    moved_space: list[str] = []
    moved_under: list[str] = []
    errors: list[str] = []
    move_n = [0]
    for page_id, sid, title, slug in labs:
        label = sid or title
        if slug != "general":
            try:
                dm.call(
                    "POST",
                    "pages/move-to-space",
                    json={"pageId": page_id, "spaceId": general_id},
                )
                moved_space.append(label)
            except RuntimeError as exc:
                errors.append(f"{label}: {exc}")
                continue
        if not hub_id:
            errors.append(f"{label}: Labs hub was not created")
            continue
        try:
            move_page(dm, page_id, hub_id, move_n)
            moved_under.append(label)
        except RuntimeError as exc:
            errors.append(f"{label}: {exc}")
    return {
        "dry_run": False,
        "renamed": renamed,
        "hub": LABS_SID,
        "created_hub": created,
        "moved_to_general": moved_space,
        "under_labs": moved_under,
        "errors": errors,
    }


OLD_SERVICES_ID = "hub:platforms-and-infrastructure"
NEW_SERVICES_ID = "hub:services-and-infrastructure"
OLD_SERVICES_TITLE = "Platforms and infrastructure"
NEW_SERVICES_TITLE = "Services and infrastructure"


def rename_services(dm: Docmost, dry_run: bool) -> dict:
    """Rename the hub id and the name everywhere a page still cites it."""
    rows = _db(
        "SELECT id::text, coalesce(properties->>'id',''), title FROM pages "
        "WHERE deleted_at IS NULL AND ("
        "coalesce(properties::text,'') LIKE '%platforms-and-infrastructure%' "
        "OR coalesce(text_content,'') LIKE '%Platforms and infrastructure%');"
    )
    pages: list[tuple[str, str, str]] = []
    for line in rows.splitlines():
        parts = line.split("\t")
        if len(parts) >= 3:
            pages.append((parts[0], parts[1], parts[2]))
    if dry_run:
        return {
            "dry_run": True,
            "id": f"{OLD_SERVICES_ID} → {NEW_SERVICES_ID}",
            "pages": [f"{sid or title}" for _pid, sid, title in pages],
        }
    mcp = Mcp(dm.s)
    updated: list[str] = []
    errors: list[str] = []
    for page_id, sid, title in pages:
        label = sid or title
        try:
            markdown = _mcp_text(mcp.call("get_page", {"pageId": page_id}))
        except RuntimeError as exc:
            errors.append(f"{label}: {exc}")
            continue
        new = markdown.replace(OLD_SERVICES_ID, NEW_SERVICES_ID).replace(
            OLD_SERVICES_TITLE, NEW_SERVICES_TITLE
        )
        if new == markdown:
            continue
        page_title = NEW_SERVICES_TITLE if sid == OLD_SERVICES_ID else title
        try:
            write_page(
                mcp,
                markdown=new,
                title=page_title,
                space_id="",
                page_id=page_id,
                parent_page_id=None,
            )
            updated.append(label)
        except RuntimeError as exc:
            errors.append(f"{label}: {exc}")
    return {"dry_run": False, "updated": updated, "errors": errors}


def apply_reviews(dm: Docmost, dry_run: bool) -> dict:
    """Parent, merge, and drop pages from the review verdicts. Decisions stay under {subject}/Decisions."""
    space_id, _slug = ensure_space(dm)
    index = load_sectio_index(space_id)
    placements = load_placements(space_id)
    parents, classes, merges, drops = load_review_verdicts()
    page_sid = {pair[0]: sid for sid, pair in index.items()}
    current = {pid: place[0] or None for pid, place in placements.items()}
    titles = {
        line.split("\t")[0]: line.split("\t")[1]
        for line in _db(
            "SELECT id::text, title FROM pages WHERE deleted_at IS NULL "
            f"AND space_id = '{space_id}'::uuid;"
        ).splitlines()
        if "\t" in line
    }
    missing: list[str] = []
    ambiguous: list[str] = []
    wanted: dict[str, str] = {}
    why: dict[str, str] = {}
    decision_keys = [key for key in parents if key.split(":", 1)[0] == "decision"]
    other_keys = [key for key in parents if key.split(":", 1)[0] != "decision"]

    def resolve(key: str) -> str | None:
        page_id, how = _resolve_page(key, index)
        if how == "missing":
            missing.append(key)
        elif how == "ambiguous":
            ambiguous.append(key)
        return page_id

    for key in other_keys:
        page_id = resolve(key)
        parent_id = resolve(parents[key])
        if page_id and parent_id:
            wanted[page_id] = parent_id
            why[page_id] = f"{key} → {parents[key]}"
    moves = sidebar_moves(current, wanted)
    moved: list[str] = []
    move_errors: list[str] = []
    move_n = [8000]
    if not dry_run:
        for page_id, dest in moves:
            try:
                move_page(dm, page_id, dest, move_n)
                moved.append(titles.get(page_id, page_id))
                current[page_id] = dest
            except RuntimeError as exc:
                move_errors.append(f"{titles.get(page_id, page_id)}: {exc}")

    mcp = Mcp(dm.s)
    decisions_moved: list[str] = []
    decisions_created: list[str] = []
    for key in decision_keys:
        page_id = resolve(key)
        parent_id = resolve(parents[key])
        if not page_id or not parent_id:
            continue
        parent_sid = page_sid.get(parent_id) or parents[key]
        before = len(index)
        try:
            container = _ensure_decisions(
                dm, mcp, space_id, index, parent_id, parent_sid, dry_run
            )
        except RuntimeError as exc:
            move_errors.append(f"Decisions for {parents[key]}: {exc}")
            continue
        if len(index) > before:
            decisions_created.append(parent_sid)
        if not container:
            decisions_created.append(parent_sid)
            continue
        if current.get(page_id) == container:
            continue
        label = titles.get(page_id, key)
        if dry_run:
            decisions_moved.append(f"{label} → {parent_sid}/Decisions")
            continue
        try:
            move_page(dm, page_id, container, move_n)
            decisions_moved.append(f"{label} → {parent_sid}/Decisions")
            current[page_id] = container
        except RuntimeError as exc:
            move_errors.append(f"{label}: {exc}")

    class_changed: list[str] = []
    class_refused: list[str] = []
    for key, new_type in classes.items():
        page_id = resolve(key)
        if not page_id:
            continue
        if dry_run:
            class_changed.append(f"{key} → {new_type}")
            continue
        try:
            markdown = _mcp_text(mcp.call("get_page", {"pageId": page_id}))
            try:
                current_type = _front_type(markdown)
            except yaml.YAMLError as exc:
                class_refused.append(f"{key}: frontmatter not rewritten ({exc})")
                continue
            if current_type == new_type:
                continue
            write_page(
                mcp,
                markdown=_set_type(markdown, new_type),
                title=titles.get(page_id, key),
                space_id=space_id,
                page_id=page_id,
                parent_page_id=None,
            )
            class_changed.append(f"{key} → {new_type}")
        except RuntimeError as exc:
            class_refused.append(f"{key} → {new_type}: {exc}")

    carried: list[str] = []
    for key, sentence in CARRY_ONTO.items():
        page_id = resolve(key)
        if not page_id:
            continue
        if dry_run:
            carried.append(key)
            continue
        try:
            markdown = _mcp_text(mcp.call("get_page", {"pageId": page_id}))
            if sentence in markdown:
                continue
            write_page(
                mcp,
                markdown=markdown.rstrip() + "\n\n" + sentence + "\n",
                title=titles.get(page_id, key),
                space_id=space_id,
                page_id=page_id,
                parent_page_id=None,
            )
            carried.append(key)
        except RuntimeError as exc:
            move_errors.append(f"carry {key}: {exc}")

    trash_ids: list[tuple[str, str]] = []
    trash_skipped: list[str] = []
    for key in drops:
        page_id = resolve(key)
        if page_id:
            trash_ids.append((key, page_id))
    for key, target in merges.items():
        if resolve(target) is None:
            trash_skipped.append(f"{key}: merge target {target} was not found")
            continue
        page_id = resolve(key)
        if page_id:
            trash_ids.append((key, page_id))
    keep_ids = set(wanted) | {
        pid for key in (*merges.values(), *parents, *classes) if (pid := resolve(key))
    }
    trashed: list[str] = []
    for key, page_id in trash_ids:
        if page_id in keep_ids:
            trash_skipped.append(f"{key}: it is also a page the review keeps")
            continue
        kids = _db(
            "SELECT count(*) FROM pages WHERE deleted_at IS NULL "
            f"AND parent_page_id = '{page_id}'::uuid;"
        ).strip()
        if kids not in {"", "0"}:
            trash_skipped.append(f"{key}: {kids} child pages")
            continue
        if dry_run:
            trashed.append(key)
            continue
        try:
            dm.call("POST", "pages/delete", json={"pageId": page_id})
            trashed.append(key)
        except RuntimeError as exc:
            move_errors.append(f"drop {key}: {exc}")

    samples = [
        {
            "title": titles.get(page_id, page_id),
            "to": titles.get(dest, dest),
            "why": why.get(page_id, ""),
        }
        for page_id, dest in moves[:30]
    ]
    left = merge_left_behind(dm, mcp, space_id, index, dry_run)
    return {
        "dry_run": dry_run,
        "parent_moves": len(moves),
        "moved": moved if not dry_run else [row["title"] for row in samples],
        "move_samples": samples,
        "decisions_moved": decisions_moved,
        "decisions_containers": decisions_created,
        "classes": class_changed,
        "class_refused": class_refused,
        "carried": carried,
        "trashed": trashed,
        "trash_skipped": trash_skipped,
        "missing": list(dict.fromkeys(missing)),
        "ambiguous": list(dict.fromkeys(ambiguous)),
        "errors": move_errors,
        "left_merges": left,
        "kept_under_data_platforms": sorted(PARENT_OVERRIDE),
        "note": "Decisions stay in {subject}/Decisions. Programme space stays Data Lab.",
    }


DATA_LAB_SID = "hub:data-lab"
STRATEGY_SID = "hub:strategy"
SKILLS_SID = "hub:skills"
STRATEGY_REQUEST = "Make new Strategy and Skills subhubs of Data Lab."


def _create_hub(
    mcp: Mcp,
    *,
    space_id: str,
    parent_id: str,
    sid: str,
    title: str,
    body: str,
) -> str:
    markdown = (
        f"---\nid: {yaml_scalar(sid)}\ntype: {yaml_scalar('Hub')}\n"
        f"title: {yaml_scalar(title)}\n"
        f"owner: {yaml_scalar('person:llohann')}\n"
        f"isPartOf: {yaml_scalar(DATA_LAB_SID)}\n---\n\n{body}\n"
    )
    result = mcp.call(
        "create_page",
        {
            "spaceId": space_id,
            "title": title,
            "markdown": markdown,
            "parentPageId": parent_id,
            "requested_by": "l.dallagnol-speranca@imperial.ac.uk",
            "request": STRATEGY_REQUEST,
            "reason": f"ingest: {title} hub under Data Lab",
            "provenance": PROVENANCE,
        },
    )
    page_id = str((result.get("structuredContent") or {}).get("pageId") or "")
    if not page_id:
        raise RuntimeError(f"create_page returned no pageId: {result}")
    return page_id


def place_data_lab(dm: Docmost, dry_run: bool) -> dict:
    """Lift Data Lab to a root. File Strategy, Skills, the discovery tree, and skills."""
    dm = Docmost.admin()
    space_id, _slug = ensure_space(dm)
    row = _db(
        "SELECT p.id::text, coalesce(p.parent_page_id::text, '') "
        "FROM pages p WHERE p.deleted_at IS NULL "
        f"AND p.properties->>'id' = '{DATA_LAB_SID}' LIMIT 1;"
    ).strip()
    if not row:
        return {"errors": ["hub:data-lab is missing"]}
    data_lab_id, parent_id = row.split("\t", 1)
    index = load_sectio_index(space_id)
    skill_docs = [
        d
        for d in load_docs()
        if not d.skip and d.repo == CORTEX and d.rel.parts[:1] == ("skills",)
    ]
    plan = {
        "dry_run": dry_run,
        "lift_data_lab": bool(parent_id),
        "create_strategy": STRATEGY_SID not in index,
        "create_skills": SKILLS_SID not in index,
        "skills": len(skill_docs),
        "errors": [],
    }
    if dry_run:
        return plan

    move_n = [0]
    errors: list[str] = []
    if parent_id:
        try:
            lift_to_root(dm, data_lab_id, move_n)
        except RuntimeError as exc:
            return {"errors": [f"lift Data Lab: {exc}"]}

    mcp = Mcp(dm.s)

    def hub_id(sid: str, title: str, body: str) -> str:
        found = load_sectio_index(space_id).get(sid)
        if found:
            return found[0]
        return _create_hub(
            mcp,
            space_id=space_id,
            parent_id=data_lab_id,
            sid=sid,
            title=title,
            body=body,
        )

    try:
        strategy_id = hub_id(
            STRATEGY_SID,
            "Strategy",
            "Strategy of the Data Lab. Research collaborations and "
            "Strategy 2030 sit here as projects.",
        )
        skills_id = hub_id(
            SKILLS_SID,
            "Skills",
            "Skills of the Data Lab, and the labs discovery tree. "
            "Each skill path starts at the repo name.",
        )
    except RuntimeError as exc:
        return {"errors": [f"hub: {exc}"]}

    index = load_sectio_index(space_id)
    moved: list[str] = []

    def retype_and_move(
        sid: str, dest_id: str, parent_sid: str, new_type: str | None
    ) -> None:
        page = index.get(sid)
        if not page:
            errors.append(f"{sid}: page is missing")
            return
        page_id = page[0]
        if new_type:
            try:
                markdown = _set_is_part_of(
                    _set_type(
                        _mcp_text(mcp.call("get_page", {"pageId": page_id})),
                        new_type,
                    ),
                    parent_sid,
                )
                current_title = _db(
                    "SELECT title FROM pages WHERE id = "
                    f"'{page_id}'::uuid AND deleted_at IS NULL;"
                ).strip()
                write_page(
                    mcp,
                    markdown=markdown,
                    title=current_title or sid,
                    space_id=space_id,
                    page_id=page_id,
                    parent_page_id=None,
                )
            except RuntimeError as exc:
                errors.append(f"{sid}: {exc}")
                return
        try:
            move_page(dm, page_id, dest_id, move_n)
            moved.append(sid)
        except RuntimeError as exc:
            errors.append(f"{sid}: {exc}")

    retype_and_move("hub:research-collaborations", strategy_id, STRATEGY_SID, "Project")
    retype_and_move("hub:strategy-2030", strategy_id, STRATEGY_SID, None)
    retype_and_move("page:labs-discovery", skills_id, SKILLS_SID, None)

    created_skills = 0
    updated_skills = 0
    id_to_page = {sid: pair[0] for sid, pair in load_sectio_index(space_id).items()}
    for doc in skill_docs:
        sid = str(doc.props.get("id") or "")
        if not sid:
            errors.append(f"{doc.rel}: no id")
            continue
        md = emit_markdown(doc)
        existing = id_to_page.get(sid)
        try:
            if existing:
                write_page(
                    mcp,
                    markdown=md,
                    title=doc.title,
                    space_id=space_id,
                    page_id=existing,
                    parent_page_id=None,
                )
                move_page(dm, existing, skills_id, move_n)
                updated_skills += 1
            else:
                new_id = write_page(
                    mcp,
                    markdown=md,
                    title=doc.title,
                    space_id=space_id,
                    page_id=None,
                    parent_page_id=skills_id,
                )
                id_to_page[sid] = new_id
                created_skills += 1
        except RuntimeError as exc:
            errors.append(f"{sid}: {exc}")
        done = created_skills + updated_skills
        if done and done % 25 == 0:
            print(f"  skills {done}/{len(skill_docs)}", flush=True)

    return {
        "dry_run": False,
        "lifted": bool(parent_id),
        "strategy": strategy_id,
        "skills": skills_id,
        "moved": moved,
        "skills_created": created_skills,
        "skills_updated": updated_skills,
        "errors": errors,
    }


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--rewrite-only", action="store_true")
    ap.add_argument(
        "--place-parents",
        action="store_true",
        help="Move existing pages so the sidebar parent matches isPartOf.",
    )
    ap.add_argument(
        "--place-tree",
        action="store_true",
        help="Parent pages named by wiki/trees/*.md under the four roots.",
    )
    ap.add_argument(
        "--place-decisions",
        action="store_true",
        help="Put Caddy and TBL under Data Lab platforms, and decisions under {hub}/Decisions.",
    )
    ap.add_argument(
        "--apply-reviews",
        action="store_true",
        help="Apply the page-review verdicts: parents, classes, merges, and drops.",
    )
    ap.add_argument(
        "--place-loose",
        action="store_true",
        help="Move the leftover federated-wiki children onto their subject pages.",
    )
    ap.add_argument(
        "--place-people",
        action="store_true",
        help="Move Person pages into General, under the People hub.",
    )
    ap.add_argument(
        "--place-labs",
        action="store_true",
        help="Move lab programmes into General, and rename the Leonardo space to Public.",
    )
    ap.add_argument(
        "--rename-services",
        action="store_true",
        help="Rename Platforms and infrastructure, and move Industry Report under it.",
    )
    ap.add_argument(
        "--place-data-lab",
        action="store_true",
        help="Make Data Lab a root, and file Strategy, Skills, and the skill pages.",
    )
    ap.add_argument(
        "--only",
        default="",
        help="Ingest one page stem through the MCP writer gate.",
    )
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument(
        "--no-folders",
        action="store_true",
        help="Accepted for old commands. Section directories are never pages.",
    )
    args = ap.parse_args()
    dm = Docmost()
    if args.only:
        reingest_one(dm, args.only)
        return
    if args.rename_services:
        report = rename_services(dm, args.dry_run)
        print(json.dumps(report, indent=2))
        return
    if args.place_data_lab:
        report = place_data_lab(dm, args.dry_run)
        print(json.dumps(report, indent=2))
        return
    if args.place_labs:
        report = place_labs(dm, args.dry_run)
        print(json.dumps(report, indent=2))
        return
    if args.place_people:
        report = place_people(dm, args.dry_run)
        print(json.dumps(report, indent=2))
        return
    if args.place_loose:
        report = place_loose(dm, args.dry_run)
        print(json.dumps(report, indent=2))
        return
    if args.apply_reviews:
        report = apply_reviews(dm, args.dry_run)
        print(json.dumps(report, indent=2))
        return
    if args.place_decisions:
        report = place_decisions(dm, args.dry_run)
        print(json.dumps(report, indent=2))
        return
    if args.place_tree:
        report = place_tree(dm, args.dry_run)
        print(json.dumps(report, indent=2))
        return
    if args.place_parents:
        report = place_parents(dm, args.dry_run)
        print(json.dumps(report, indent=2))
        return
    if args.rewrite_only:
        print("rewrite-only: use second-pass logic via full ingest for now")
        return

    space_id, _space_slug = ensure_space(dm)
    docs = load_docs()
    active = [d for d in docs if not d.skip]
    skipped = [d for d in docs if d.skip]
    print(
        f"loaded {len(docs)} md ({len(active)} active, {len(skipped)} skipped) → {SPACE_NAME}"
    )

    by_stem: dict[str, list[Doc]] = {}
    created = 0
    updated = 0
    lifted = 0
    reports: list[str] = []
    sectio_index = load_sectio_index(space_id)
    placements = load_placements(space_id)
    move_n = [0]
    print(f"existing sectio ids in space: {len(sectio_index)}")
    if args.no_folders:
        print("--no-folders is the only ingest path")
    print("section directories are not pages; parent follows isPartOf")
    mcp = Mcp(dm.s)

    for d in sorted(active, key=lambda x: (x.repo != CORTEX, x.repo, x.rel.as_posix())):
        reports.extend(f"{d.source}: {r}" for r in d.reports)
        id_to_page = {sid: pair[0] for sid, pair in sectio_index.items()}
        parent, waiting = choose_sidebar_parent(
            d.props.get("isPartOf")
            if isinstance(d.props.get("isPartOf"), str)
            else None,
            str(d.props.get("type") or ""),
            id_to_page,
        )
        sectio_id = str(d.props.get("id") or "")
        if (
            str(d.props.get("type") or "") == "Person"
            or sectio_id in (PEOPLE_SID, LABS_SID)
            or d.props.get("isPartOf") == LABS_SID
        ):
            reports.append(
                f"{d.source}: lives in General (use --place-people or --place-labs)"
            )
            continue
        existing = sectio_index.get(sectio_id) if sectio_id else None
        if waiting and not existing:
            reports.append(
                f"{d.source}: skipped create, parent {d.props.get('isPartOf')!r} "
                "not in the space (use deploy/reingest/apply.py for tree-ordered upserts)"
            )
            continue
        md = emit_markdown(d)
        gate = ingest_gate(d.props)
        if gate:
            reports.append(f"{d.source}: refused {gate}")
            continue
        if existing:
            page_id, slug_id = existing
            try:
                write_page(
                    mcp,
                    markdown=md,
                    title=d.title,
                    space_id=space_id,
                    page_id=page_id,
                    parent_page_id=parent,
                )
            except RuntimeError as exc:
                reports.append(f"{d.source}: api refused {exc}")
                continue
            if lift_off_section_folder(
                dm, page_id, parent, placements.get(page_id), move_n
            ):
                lifted += 1
            d.page_id = page_id
            d.slug_id = slug_id
            updated += 1
        else:
            try:
                new_id = write_page(
                    mcp,
                    markdown=md,
                    title=d.title,
                    space_id=space_id,
                    page_id=None,
                    parent_page_id=parent,
                )
            except RuntimeError as exc:
                reports.append(f"{d.source}: api refused {exc}")
                continue
            d.page_id = new_id
            d.slug_id = None
            if sectio_id:
                sectio_index[sectio_id] = (d.page_id, d.slug_id or "")
            created += 1
        by_stem.setdefault(d.stem.lower(), []).append(d)
        done = created + updated
        if done % 25 == 0:
            print(
                f"  upserted {done}/{len(active)} (created={created}, updated={updated})"
            )

    resolved = unresolved = 0
    unresolved_links: list[str] = []

    def pick(src: Doc, target: str) -> Doc | None:
        stem = Path(target.strip()).name.removesuffix(".md").lower()
        cands = by_stem.get(stem, [])
        if not cands:
            return None
        same = [c for c in cands if c.repo == src.repo]
        return (same or cands)[0]

    for d in active:

        def repl(m: re.Match, _d=d) -> str:
            nonlocal resolved, unresolved
            target, anchor, label = m.group(1), m.group(2) or "", m.group(3)
            hit = pick(_d, target)
            text = label or target.strip()
            if hit and hit.slug_id:
                resolved += 1
                # Internal Docmost link (space-qualified) so backlinks fill in.
                return f"[{text}](/s/{SPACE_SLUG}/p/{hit.slug_id}{anchor})"
            unresolved += 1
            unresolved_links.append(f"{_d.source} -> [[{target}]]")
            return f"[[{target}{anchor}]]"  # keep visible, do not italicise

        new_body = WIKILINK_RE.sub(repl, d.body)
        if new_body != d.body and d.page_id:
            d.body = new_body
            md = emit_markdown(d)
            try:
                write_page(
                    mcp,
                    markdown=md,
                    title=d.title,
                    space_id=space_id,
                    page_id=d.page_id,
                    parent_page_id=None,
                )
            except RuntimeError as exc:
                reports.append(f"{d.source}: api refused link rewrite {exc}")

    report = {
        "pages_created": created,
        "pages_updated": updated,
        "pages_lifted_off_section_folders": lifted,
        "skipped": len(skipped),
        "repos": len({d.repo for d in active}),
        "links_resolved": resolved,
        "links_unresolved": unresolved,
        "unresolved_samples": unresolved_links[:40],
        "map_reports_sample": reports[:40],
        "space": SPACE_SLUG,
        "browse": f"https://wiki.leonardocentre.org/s/{SPACE_SLUG}",
    }
    print(json.dumps(report, indent=2))
    (CFG / "last-ingest-report.json").write_text(json.dumps(report, indent=2))


if __name__ == "__main__":
    # Allow importing ontology_map from deploy/
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    main()
