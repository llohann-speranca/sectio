#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# dependencies = ["pyyaml", "requests"]
# ///
"""Ingest all leonardo-*/wiki/**/*.md into Docmost **Data Lab** space for UAT.

The federated git markdown remains SoT until cutover; this is a transformed copy.
Data Lab is its own space (not a per-lab space pattern — only Data Lab gets one).

READ-ONLY on federated source wikis. Creates under space slug `data-lab`:
  hub page per repo → section page per top-level folder → page per .md

Frontmatter keys that match declared properties (kind/hub/repo/date/owner) are
sent as markdown YAML so create applies them. Other FM is kept in a fence.
[[wikilinks]] rewritten in a second pass to /p/{slugId} when resolvable.

  uv run deploy/ingest-federated-wiki.py [--rewrite-only]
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

CODEBASE = Path("/home/leonardo.data/leonardo/codebase")
CFG = Path("/home/leonardo.data/leonardo/config/leonardo-wiki")
BASE = "http://127.0.0.1:3200"
CORTEX = "leonardo-internal"
SPACE_NAME = "Data Lab"
SPACE_SLUG = "data-lab"
ROOT_TITLE = "federated-wiki"
DECLARED = {"kind", "hub", "repo", "date", "owner"}
TYPE_TO_KIND = {
    "decision": "decision",
    "concept": "page",
    "idea": "page",
    "project": "page",
    "source": "page",
    "note": "page",
    "contribution": "page",
    "log": "log",
    "entity": "page",
    "tree": "page",
    "index": "page",
}
FM_RE = re.compile(r"\A---\n(.*?)\n---\n?", re.DOTALL)
H1_RE = re.compile(r"^#\s+(.+?)\s*$", re.MULTILINE)
# Docmost markdown round-trip often escapes Obsidian links as \[\[...\]\]
WIKILINK_RE = re.compile(
    r"(?:\\\[\\\[|\[\[)([^\]|#\\]+)(#[^\]|\\]*)?(?:\|([^\]]+?))?(?:\\\]\\\]|\]\])"
)
SOURCE_TAG = "source_path"


@dataclass
class Doc:
    repo: str
    rel: Path
    title: str
    body: str
    props: dict = field(default_factory=dict)
    extra_fm: dict = field(default_factory=dict)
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
            # smoke that the key works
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
        if repo == "leonardo-wiki":
            # skip the wiki product's own thin lobe (roadmap etc.) to avoid recursion noise
            pass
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
            props: dict = {}
            t = str(fm.get("type") or "").strip()
            if t in TYPE_TO_KIND:
                props["kind"] = TYPE_TO_KIND[t]
            elif fm.get("kind") in ("page", "decision", "log"):
                props["kind"] = fm["kind"]
            for key in ("hub", "repo"):
                val = fm.get(key) or fm.get(key + "s")
                if val is None:
                    continue
                if isinstance(val, list):
                    props[key] = [str(x) for x in val if str(x).strip()]
                else:
                    props[key] = [str(val)]
            if not props.get("repo"):
                props["repo"] = [repo]
            date = fm.get("date") or fm.get("created")
            if date and re.match(r"^\d{4}-\d{2}-\d{2}", str(date)):
                props["date"] = str(date)[:10]
            if fm.get("owner"):
                props["owner"] = str(fm["owner"])
            extra = {k: v for k, v in fm.items() if k not in DECLARED and k != "type"}
            docs.append(Doc(repo, rel, title, body, props, extra))
    return docs


def emit_markdown(doc: Doc) -> str:
    lines = ["---"]
    for k, v in doc.props.items():
        if isinstance(v, list):
            lines.append(f"{k}:")
            for item in v:
                lines.append(f"  - {item}")
        else:
            lines.append(f"{k}: {v}")
    lines.append("---")
    lines.append("")
    lines.append(
        f"> Ingest copy of `{doc.source}`. Git markdown remains SoT until cutover."
    )
    lines.append("")
    if doc.extra_fm:
        lines.append("```yaml")
        lines.append(yaml.safe_dump(doc.extra_fm, sort_keys=False).rstrip())
        lines.append("```")
        lines.append("")
    return "\n".join(lines) + doc.body.lstrip("\n")


def ensure_space(dm: Docmost) -> tuple[str, str]:
    """Return (space_id, slug) for Data Lab; create if missing."""
    data = dm.call("POST", "spaces", json={"query": ""})
    items = data if isinstance(data, list) else data.get("items") or []
    for s in items:
        if s.get("slug") == SPACE_SLUG or s.get("name") == SPACE_NAME:
            return s["id"], s.get("slug") or SPACE_SLUG
    created = dm.call(
        "POST",
        "spaces/create",
        json={
            "name": SPACE_NAME,
            "slug": SPACE_SLUG,
            "description": "Federated Leonardo wiki ingest (git markdown remains SoT until cutover).",
        },
    )
    return created["id"], created.get("slug") or SPACE_SLUG


def ensure_child(dm: Docmost, space_id: str, parent_id: str | None, title: str) -> dict:
    """Find existing child by title under parent, or create."""
    # sidebar-pages under parent
    body: dict = {"spaceId": space_id}
    if parent_id:
        body["pageId"] = parent_id
    try:
        tree = dm.call("POST", "pages/sidebar-pages", json=body)
    except RuntimeError:
        tree = {"items": []}
    items = (
        tree if isinstance(tree, list) else tree.get("items") or tree.get("pages") or []
    )
    for it in items:
        if it.get("title") == title:
            return it
    payload = {
        "spaceId": space_id,
        "title": title,
        "content": f"# {title}\n",
        "format": "markdown",
    }
    if parent_id:
        payload["parentPageId"] = parent_id
    else:
        payload["requestedBy"] = "admin@leonardocentre.local"
        payload["request"] = f"Federated wiki UAT ingest hub: {title}"
    return dm.call("POST", "pages/create", json=payload)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument(
        "--reset-repos",
        action="store_true",
        help="trash existing repo hub pages named like leonardo-* before ingest",
    )
    ap.add_argument(
        "--rewrite-only",
        action="store_true",
        help="only rewrite [[wikilinks]] on an existing federated-wiki tree in Data Lab",
    )
    args = ap.parse_args()
    dm = Docmost()
    if args.rewrite_only:
        rewrite_existing(dm)
        return
    space_id, space_slug = ensure_space(dm)
    docs = load_docs()
    print(f"loaded {len(docs)} markdown files → space {SPACE_NAME} ({space_slug})")

    root = ensure_child(dm, space_id, None, ROOT_TITLE)
    root_id = root["id"]
    print(f"root hub {root_id}")

    by_stem: dict[str, list[Doc]] = {}
    repo_hubs: dict[str, str] = {}
    section_ids: dict[tuple[str, str], str] = {}

    repos = sorted({d.repo for d in docs}, key=lambda r: (r != CORTEX, r))
    for repo in repos:
        hub = ensure_child(dm, space_id, root_id, repo)
        repo_hubs[repo] = hub["id"]
        print(f"repo hub {repo} -> {hub['id']}")

    created = 0
    for d in sorted(docs, key=lambda x: (x.repo != CORTEX, x.repo, x.rel.as_posix())):
        parent = repo_hubs[d.repo]
        if len(d.rel.parts) > 1:
            section = d.rel.parts[0]
            key = (d.repo, section)
            if key not in section_ids:
                sec = ensure_child(dm, space_id, parent, section)
                section_ids[key] = sec["id"]
            parent = section_ids[key]
        md = emit_markdown(d)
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
        by_stem.setdefault(d.stem.lower(), []).append(d)
        created += 1
        if created % 25 == 0:
            print(f"  created {created}/{len(docs)}")

    # Second pass: rewrite wikilinks to relative Docmost page URLs where possible
    resolved = unresolved = 0

    def pick(src: Doc, target: str) -> Doc | None:
        stem = Path(target.strip()).name.removesuffix(".md").lower()
        cands = by_stem.get(stem, [])
        if not cands:
            return None
        same = [c for c in cands if c.repo == src.repo]
        return (same or cands)[0]

    for d in docs:

        def repl(m: re.Match, _d=d) -> str:
            nonlocal resolved, unresolved
            target, anchor, label = m.group(1), m.group(2) or "", m.group(3)
            hit = pick(_d, target)
            text = label or target.strip()
            if hit and hit.slug_id:
                resolved += 1
                return f"[{text}](/p/{hit.slug_id}{anchor})"
            unresolved += 1
            return f"*{text}*"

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
                },
            )

    report = {
        "pages_created": created,
        "repos": len(repos),
        "links_resolved": resolved,
        "links_unresolved": unresolved,
        "root_page_id": root_id,
        "space": SPACE_SLUG,
        "browse": f"https://wiki.leonardocentre.org/s/{SPACE_SLUG}",
    }
    print(json.dumps(report, indent=2))
    (CFG / "last-federated-ingest.json").write_text(json.dumps(report, indent=2))


def rewrite_existing(dm: Docmost) -> None:
    """Second-pass wikilink rewrite for an already-created federated-wiki tree."""
    space_id, space_slug = ensure_space(dm)
    roots = dm.call("POST", "pages/sidebar-pages", json={"spaceId": space_id})
    items = roots.get("items") or []
    root = next(
        (x for x in items if x.get("title") in (ROOT_TITLE, "federated-wiki-uat")),
        None,
    )
    if not root:
        raise SystemExit(
            f"{ROOT_TITLE} hub not found in {SPACE_NAME} — run a full ingest first"
        )

    # Collect all descendant page ids via recursive sidebar
    page_ids: list[str] = []

    def walk(pid: str) -> None:
        tree = dm.call("POST", "pages/sidebar-pages", json={"pageId": pid})
        for it in tree.get("items") or []:
            page_ids.append(it["id"])
            walk(it["id"])

    walk(root["id"])
    print(f"rewriting links on {len(page_ids)} pages under {ROOT_TITLE}")

    # Build stem → (pageId, slugId) from ingest banners + filesystem stems
    {d.source: d for d in load_docs()}
    by_stem: dict[
        str, list[tuple[str, str, str]]
    ] = {}  # stem -> [(repo, pageId, slugId)]
    banner = re.compile(r"> Ingest copy of `([^`]+)`\.")
    pages: list[tuple[str, str, str, str]] = []  # pageId, slugId, source, markdown

    for pid in page_ids:
        info = dm.call(
            "POST",
            "pages/info",
            json={"pageId": pid, "includeContent": True, "format": "markdown"},
        )
        content = info.get("content") or ""
        if isinstance(content, dict):
            # unexpected json — skip
            continue
        m = banner.search(content)
        if not m:
            continue
        source = m.group(1)
        slug = info.get("slugId") or ""
        stem = Path(source).stem.lower()
        by_stem.setdefault(stem, []).append((source.split("/", 1)[0], pid, slug))
        pages.append((pid, slug, source, content))

    resolved = unresolved = updated = 0

    def pick(source: str, target: str) -> tuple[str, str] | None:
        stem = Path(target.strip()).name.removesuffix(".md").lower()
        cands = by_stem.get(stem, [])
        if not cands:
            return None
        repo = source.split("/", 1)[0]
        same = [c for c in cands if c[0] == repo]
        hit = (same or cands)[0]
        return hit[1], hit[2]

    for pid, slug, source, content in pages:

        def repl(m: re.Match, _src=source) -> str:
            nonlocal resolved, unresolved
            target, anchor, label = m.group(1), m.group(2) or "", m.group(3)
            hit = pick(_src, target)
            text = label or target.strip()
            if hit and hit[1]:
                resolved += 1
                return f"[{text}](/p/{hit[1]}{anchor})"
            unresolved += 1
            return f"*{text}*"

        new_content = WIKILINK_RE.sub(repl, content)
        if new_content == content:
            continue
        dm.call(
            "POST",
            "pages/update",
            json={
                "pageId": pid,
                "content": new_content,
                "format": "markdown",
                "operation": "replace",
            },
        )
        updated += 1
        if updated % 25 == 0:
            print(f"  updated {updated}")

    report = {
        "pages_scanned": len(pages),
        "pages_updated": updated,
        "links_resolved": resolved,
        "links_unresolved": unresolved,
        "root_page_id": root["id"],
        "space": space_slug,
        "browse": f"https://wiki.leonardocentre.org/s/{space_slug}",
    }
    print(json.dumps(report, indent=2))
    (CFG / "last-federated-ingest.json").write_text(json.dumps(report, indent=2))


if __name__ == "__main__":
    sys.exit(main() or 0)
