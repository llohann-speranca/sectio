#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# dependencies = ["pyyaml", "requests"]
# ///
"""Ingest leonardo-*/wiki/**/*.md into Docmost Data Lab using the Sectio ontology map.

READ-ONLY on federated source wikis. Creates under space slug `data-lab`:
  hub:leonardo-codebase (must exist or created with human request) →
  System page per repo → section → page

Body [[wikilinks]] become Docmost internal links (/s/data-lab/p/<slugId>).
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

from ontology_map import map_frontmatter, repo_system_page

CODEBASE = Path("/home/leonardo.data/leonardo/codebase")
CFG = Path("/home/leonardo.data/leonardo/config/leonardo-wiki")
BASE = "http://127.0.0.1:3200"
CORTEX = "leonardo-internal"
SPACE_NAME = "Data Lab"
SPACE_SLUG = "data-lab"
ROOT_TITLE = "federated-wiki"
CODEBASE_HUB_ID = "hub:leonardo-codebase"
CODEBASE_HUB_TITLE = "leonardo-codebase"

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


NO_FOLDERS = False  # set from --no-folders in main()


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
    if not NO_FOLDERS:  # v4 pages never carry git paths
        lines.append(
            f"> Ingest copy of `{doc.source}`. Git markdown remains SoT until cutover."
        )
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


def ensure_child(
    dm: Docmost,
    space_id: str,
    parent_id: str | None,
    title: str,
    markdown: str | None = None,
) -> dict:
    # Try to find existing child by title via sidebar
    result = dm.call(
        "POST",
        "pages/sidebar-pages",
        json={"spaceId": space_id, **({"pageId": parent_id} if parent_id else {})},
    )
    for item in result.get("items") or []:
        if (item.get("title") or "") == title:
            return item
    payload: dict = {
        "spaceId": space_id,
        "title": title,
    }
    if markdown:
        payload["content"] = markdown
        payload["format"] = "markdown"
    if parent_id:
        payload["parentPageId"] = parent_id
    else:
        payload["requestedBy"] = "l.dallagnol-speranca@imperial.ac.uk"
        payload["request"] = f"Federated wiki UAT ingest hub: {title}"
    return dm.call("POST", "pages/create", json=payload)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--rewrite-only", action="store_true")
    ap.add_argument(
        "--no-folders",
        action="store_true",
        help="No folder scaffolds, System repo pages or git-path notes; parent follows isPartOf",
    )
    args = ap.parse_args()
    global NO_FOLDERS
    NO_FOLDERS = args.no_folders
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

    repo_hubs: dict[str, str] = {}
    root_id = None
    if not args.no_folders:
        # Legacy folder scaffold path (pre Package 3). Prefer --no-folders.
        hub_md = (
            "---\n"
            f"id: {CODEBASE_HUB_ID}\n"
            "type: Hub\n"
            f"title: {CODEBASE_HUB_TITLE}\n"
            "externalRefs:\n"
            "  - https://github.com/lsperanca-imperial\n"
            "---\n\n"
            "Legacy Codebase hub. Package 3 drops System pages; repos are links.\n"
        )
        codebase_hub = ensure_child(dm, space_id, None, CODEBASE_HUB_TITLE, hub_md)
        print(f"codebase hub {codebase_hub['id']}")

        root = ensure_child(dm, space_id, codebase_hub["id"], ROOT_TITLE)
        root_id = root["id"]

        repos = sorted({d.repo for d in active}, key=lambda r: (r != CORTEX, r))
        for repo in repos:
            props = repo_system_page(repo)
            if not props:
                print(f"skip System page for {repo} (links only)")
                continue
            md_lines = ["---"]
            for k, v in props.items():
                if isinstance(v, list):
                    md_lines.append(f"{k}:")
                    for item in v:
                        md_lines.append(f"  - {item}")
                else:
                    md_lines.append(f"{k}: {v}")
            md_lines.extend(["---", "", f"System page for git repo `{repo}`."])
            hub = ensure_child(dm, space_id, root_id, repo, "\n".join(md_lines))
            repo_hubs[repo] = hub["id"]
            print(f"system {repo} -> {hub['id']}")
    else:
        print("--no-folders: skipping Codebase/System scaffolds and section folders")

    section_ids: dict[tuple[str, str], str] = {}
    by_stem: dict[str, list[Doc]] = {}
    created = 0
    updated = 0
    reports: list[str] = []
    sectio_index = load_sectio_index(space_id)
    print(f"existing sectio ids in space: {len(sectio_index)}")

    for d in sorted(active, key=lambda x: (x.repo != CORTEX, x.repo, x.rel.as_posix())):
        reports.extend(f"{d.source}: {r}" for r in d.reports)
        parent = None
        if not args.no_folders:
            parent = repo_hubs.get(d.repo) or root_id
            if parent and len(d.rel.parts) > 1:
                section = d.rel.parts[0]
                key = (d.repo, section)
                if key not in section_ids:
                    sec = ensure_child(dm, space_id, parent, section)
                    section_ids[key] = sec["id"]
                parent = section_ids[key]
        else:
            # Resolve parent from isPartOf when the parent page already exists.
            # Exact id first, then same key under any prefix.
            part = d.props.get("isPartOf")
            if isinstance(part, str):
                if part in sectio_index:
                    parent = sectio_index[part][0]
                else:
                    tail = part.split(":", 1)[-1]
                    hit = next(
                        (
                            v
                            for k, v in sectio_index.items()
                            if k.split(":", 1)[-1] == tail
                        ),
                        None,
                    )
                    parent = hit[0] if hit else None
            if (
                not parent
                and d.props.get("type") != "Hub"
                and not (d.props.get("id") and d.props["id"] in sectio_index)
            ):
                reports.append(
                    f"{d.source}: skipped create, parent {part!r} not in the space "
                    "(use deploy/reingest/apply.py for tree-ordered upserts)"
                )
                continue
        md = emit_markdown(d)
        sectio_id = str(d.props.get("id") or "")
        existing = sectio_index.get(sectio_id) if sectio_id else None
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
            d.page_id = page_id
            d.slug_id = slug_id
            updated += 1
        else:
            page = dm.call(
                "POST",
                "pages/create",
                json={
                    "spaceId": space_id,
                    "parentPageId": parent,
                    "title": d.title,
                    "content": md,
                    "format": "markdown",
                },
            )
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
        if new_body != d.body:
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
        "skipped": len(skipped),
        "repos": len(repos),
        "links_resolved": resolved,
        "links_unresolved": unresolved,
        "unresolved_samples": unresolved_links[:40],
        "map_reports_sample": reports[:40],
        "root_page_id": root_id,
        "space": SPACE_SLUG,
        "browse": f"https://wiki.leonardocentre.org/s/{SPACE_SLUG}",
    }
    print(json.dumps(report, indent=2))
    (CFG / "last-ingest-report.json").write_text(json.dumps(report, indent=2))


if __name__ == "__main__":
    # Allow importing ontology_map from deploy/
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    main()
