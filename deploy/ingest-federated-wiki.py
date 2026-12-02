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
    is_section_folder,
    map_frontmatter,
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
                lines.append(f"  - {item}")
        elif isinstance(v, bool):
            lines.append(f"{k}: {'true' if v else 'false'}")
        else:
            lines.append(f"{k}: {v}")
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


def lift_off_section_folder(
    dm: Docmost,
    page_id: str,
    wanted_parent: str | None,
    placement: tuple[str, str, str, str] | None,
    move_n: list[int],
) -> bool:
    """Move a page whose sidebar parent is an empty section directory."""
    if not placement:
        return False
    _parent_id, title, sectio_id, grandparent = placement
    if not is_section_folder(title, sectio_id):
        return False
    target = wanted_parent or grandparent or None
    if not target or target == page_id:
        return False
    move_n[0] += 1
    dm.call(
        "POST",
        "pages/move",
        json={
            "pageId": page_id,
            "parentPageId": target,
            "position": f"a9{move_n[0]:03d}",
        },
    )
    return True


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--rewrite-only", action="store_true")
    ap.add_argument(
        "--no-folders",
        action="store_true",
        help="Accepted for old commands. Section directories are never pages.",
    )
    args = ap.parse_args()
    dm = Docmost()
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
        existing = sectio_index.get(sectio_id) if sectio_id else None
        if waiting and not existing:
            reports.append(
                f"{d.source}: skipped create, parent {d.props.get('isPartOf')!r} "
                "not in the space (use deploy/reingest/apply.py for tree-ordered upserts)"
            )
            continue
        md = emit_markdown(d)
        if existing:
            page_id, slug_id = existing
            dm.call(
                "POST",
                "pages/update",
                json={
                    "pageId": page_id,
                    "title": d.title,
                    "content": md,
                    "format": "markdown",
                    "operation": "replace",
                    "reason": "ingest: sectio re-map upsert",
                },
            )
            if lift_off_section_folder(
                dm, page_id, parent, placements.get(page_id), move_n
            ):
                lifted += 1
            d.page_id = page_id
            d.slug_id = slug_id
            updated += 1
        else:
            payload: dict = {
                "spaceId": space_id,
                "title": d.title,
                "content": md,
                "format": "markdown",
            }
            if parent:
                payload["parentPageId"] = parent
            page = dm.call("POST", "pages/create", json=payload)
            d.page_id = page["id"]
            d.slug_id = page.get("slugId")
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
            dm.call(
                "POST",
                "pages/update",
                json={
                    "pageId": d.page_id,
                    "content": md,
                    "format": "markdown",
                    "operation": "replace",
                    "reason": "ingest: rewrite wikilinks to internal links",
                },
            )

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
