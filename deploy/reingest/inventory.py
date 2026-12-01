#!/usr/bin/env python3
"""Stage A. Inventory: read every federated wiki file, extract subjects.

For each ``~/leonardo/codebase/leonardo-*/wiki/**/*.md`` (the `.json` logs are skipped):

- subjects: the file's own id, stem, aliases, and the subject of each section;
- sections: heading, line range, subject, and kind (knowledge | process-rule |
  skill-pointer | monday-link | graph-links);
- mentions: wikilinked ids, repos, Box refs, skills, Monday URLs;
- class candidate through ``ontology_map`` (v4 classes).

Output: ``deploy/reingest/out/subjects.jsonl`` (one row per file, read only).
"""

from __future__ import annotations

import argparse
import hashlib
import re
from collections import Counter
from pathlib import Path
from typing import Any

from common import (
    BOX_RE,
    FENCE_RE,
    H1_RE,
    HEADING_RE,
    MONDAY_RE,
    SKILL_PATH_RE,
    SUBJECTS,
    WIKILINK_RE,
    git_path,
    iter_wiki_files,
    known_repo_names,
    parse_file,
    repo_remotes,
    skill_index,
    slug,
    write_jsonl,
)

from ontology_map import as_list, map_frontmatter, norm_key, type_from_path

# Sections that are process rules / procedures: they belong in AGENTS.md or a skill.
PROCESS_HEADING_RE = re.compile(
    r"\b(procedures?|runbook|how[- ]?to|step[- ]by[- ]step|checklist|session (start|end)|"
    r"ways of working|process rules?|workflow|commands?)\b",
    re.IGNORECASE,
)
PROCESS_TYPES = {"project", "concept", "note", "plan", "tree", "process"}
# Sections that restate metadata which is now a property or a link.
SKILL_HEADING_RE = re.compile(
    r"\b(repo skills? to load|local dispatcher|skills?)\b", re.IGNORECASE
)
MONDAY_HEADING_RE = re.compile(r"^monday\b", re.IGNORECASE)
GRAPH_HEADING_RE = re.compile(r"^graph\b", re.IGNORECASE)
SOURCES_HEADING_RE = re.compile(r"^(sources?|source files?)$", re.IGNORECASE)


def parse_sections(body: str, line_offset: int) -> list[dict[str, Any]]:
    """Split a body at headings (outside code fences). Lines are 1-based file lines."""
    lines = body.splitlines()
    marks: list[tuple[int, int, str]] = []  # (index, level, heading)
    in_fence = False
    for i, line in enumerate(lines):
        if FENCE_RE.match(line):
            in_fence = not in_fence
            continue
        if in_fence:
            continue
        m = HEADING_RE.match(line)
        if m:
            marks.append((i, len(m.group(1)), m.group(2).strip()))
    sections: list[dict[str, Any]] = []
    first = marks[0][0] if marks else len(lines)
    if first > 0 and any(ln.strip() for ln in lines[:first]):
        sections.append(
            {
                "heading": "",
                "level": 0,
                "start_line": line_offset + 1,
                "end_line": line_offset + first,
                "text": "\n".join(lines[:first]),
            }
        )
    for n, (idx, level, heading) in enumerate(marks):
        end = marks[n + 1][0] if n + 1 < len(marks) else len(lines)
        sections.append(
            {
                "heading": heading,
                "level": level,
                "start_line": line_offset + idx + 1,
                "end_line": line_offset + end,
                "text": "\n".join(lines[idx:end]),
            }
        )
    return sections


def section_kind(heading: str, ftype: str, is_process_file: bool) -> str:
    if is_process_file:
        return "process-rule"
    h = heading.strip()
    if MONDAY_HEADING_RE.match(h):
        return "monday-link"
    if GRAPH_HEADING_RE.match(h):
        return "graph-links"
    if SOURCES_HEADING_RE.match(h) and ftype == "project":
        return "source-paths"  # git paths: reported in the manifest, never on the page
    if SKILL_HEADING_RE.search(h) and ftype == "project":
        return "skill-pointer"
    if ftype in PROCESS_TYPES and PROCESS_HEADING_RE.search(h):
        return "process-rule"
    return "knowledge"


def clean_box(raw: str) -> str:
    """Cut a Box path match at prose punctuation."""
    out = re.split(r";|\. |, | — | - ", raw.strip())[0]
    return out.strip().rstrip(".,:)")


def link_counts(text: str) -> dict[str, int]:
    c: Counter[str] = Counter(norm_key(m.group(1)) for m in WIKILINK_RE.finditer(text))
    return dict(c)


def link_keys(text: str) -> list[str]:
    return list(dict.fromkeys(norm_key(m.group(1)) for m in WIKILINK_RE.finditer(text)))


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--out", default=str(SUBJECTS))
    args = ap.parse_args()

    remotes = repo_remotes()
    repo_urls = {r: v["url"] for r, v in remotes.items()}
    skills = skill_index(remotes)
    skill_urls = {n: v["url"] for n, v in skills.items()}
    repo_names = known_repo_names()

    # ---- pass 1: read everything, build the known-subject index
    files: list[dict[str, Any]] = []
    for repo, rel, path in iter_wiki_files():
        fm, body, offset = parse_file(path)
        h1 = H1_RE.search(body)
        stem = rel.stem
        title = str(fm.get("title") or (h1.group(1) if h1 else stem))
        files.append(
            {
                "repo": repo,
                "rel": rel,
                "path": path,
                "fm": fm,
                "body": body,
                "offset": offset,
                "stem": stem,
                "title": title,
                "key": norm_key(str(fm.get("id") or stem)),
            }
        )

    title_count = Counter(slug(f["title"]) for f in files)
    known: dict[str, str] = {}  # norm key → primary key of the owning file
    for f in files:
        known.setdefault(f["key"], f["key"])
        known.setdefault(norm_key(f["stem"]), f["key"])
        for a in as_list(f["fm"].get("aliases")) + as_list(f["fm"].get("formerly")):
            known.setdefault(norm_key(a), f["key"])
        if title_count[slug(f["title"])] == 1:  # generic titles ("Moved") never match
            known.setdefault(slug(f["title"]), f["key"])

    hub_ids = {
        norm_key(str(f["fm"]["parent"]))
        for f in files
        if f["fm"].get("parent") and str(f["fm"].get("type")) == "project"
    }

    # ---- pass 2: per-file rows
    rows: list[dict[str, Any]] = []
    for f in files:
        repo, rel, fm, body = f["repo"], f["rel"], f["fm"], f["body"]
        ftype = str(fm.get("type") or "").strip() or type_from_path(rel.as_posix())
        is_process_file = ftype == "process"
        src = git_path(repo, rel)
        mapped = map_frontmatter(
            fm,
            repo=repo,
            stem=f["stem"],
            source_path=src,
            rel_path=rel.as_posix(),
            hub_ids=hub_ids,
            repo_urls=repo_urls,
            skill_urls=skill_urls,
        )
        first_h1 = H1_RE.search(body)
        redirect_to = None
        if (
            first_h1
            and first_h1.group(1).strip().lower() == "moved"
            and not is_process_file
        ):
            targets_ = [k for k in link_keys(body) if k != f["key"]]
            redirect_to = targets_[0] if targets_ else None
        if is_process_file:
            cls, cls_rule, disposition = None, "skip:process", "process-rules"
        elif redirect_to or (first_h1 and first_h1.group(1).strip().lower() == "moved"):
            # "# Moved" stubs: old ids keep resolving through altLabel on the new page
            cls, cls_rule, disposition = None, "skip:redirect-stub", "redirect"
        elif mapped.skip:
            disposition = "repo-page" if mapped.skip_reason == "repo-page" else "skip"
            cls, cls_rule = None, mapped.class_rule or f"skip:{mapped.skip_reason}"
            if mapped.alias_of:
                disposition = "alias"
        else:
            cls, cls_rule, disposition = mapped.props["type"], mapped.class_rule, "page"

        primary = f["key"]
        secs = []
        for s in parse_sections(body, f["offset"]):
            h_plain = re.sub(r"\[\[([^\]|]+)(?:\|[^\]]*)?\]\]", r"\1", s["heading"])
            hkey = slug(h_plain)
            subject = primary
            if hkey and hkey != primary and hkey in known:
                subject = known[hkey]
            else:
                m = WIKILINK_RE.match(s["heading"])
                if m and norm_key(m.group(1)) in known:
                    subject = known[norm_key(m.group(1))]
            secs.append(
                {
                    "heading": s["heading"],
                    "level": s["level"],
                    "start_line": s["start_line"],
                    "end_line": s["end_line"],
                    "chars": len(s["text"]),
                    "subject": subject,
                    "kind": section_kind(s["heading"], ftype, is_process_file),
                    "links": link_keys(s["text"]),
                }
            )

        wl = link_keys(body)
        id_counts = {k: n for k, n in link_counts(body).items() if k in known}
        ids_resolved = [k for k in wl if k in known]
        ids_unresolved = [k for k in wl if k not in known]
        body_repos = sorted(
            r
            for r in repo_names
            if re.search(rf"(?<![\w-]){re.escape(r)}(?![\w-])", body)
        )
        box = sorted(
            {clean_box(m.group(0)) for m in BOX_RE.finditer(body)}
            | {b for b in mapped.box_refs_needed}
        )
        box = [b for b in box if b and "high security" not in b.lower()]
        skill_names = set(as_list(fm.get("skills_local")) + as_list(fm.get("skill")))
        for entry in fm.get("skills_repo") or []:
            if isinstance(entry, dict) and entry.get("skill"):
                skill_names.add(str(entry["skill"]))
        skill_names |= {m.group(1) for m in SKILL_PATH_RE.finditer(body)}
        skill_names |= {n for n in skills if f"`{n}`" in body}
        monday = sorted({m.group(0) for m in MONDAY_RE.finditer(body)})

        subjects = [primary, norm_key(f["stem"])]
        subjects += [
            norm_key(a)
            for a in as_list(fm.get("aliases")) + as_list(fm.get("formerly"))
        ]
        subjects += [s["subject"] for s in secs if s["kind"] == "knowledge"]
        raw = f["path"].read_bytes()
        rows.append(
            {
                "path": src,
                "repo": repo,
                "rel": rel.as_posix(),
                "stem": f["stem"],
                "sha1": hashlib.sha1(raw).hexdigest(),
                "bytes": len(raw),
                "fm_type": ftype,
                "fm_inferred_type": not fm.get("type"),
                "id": primary,
                "title": f["title"],
                "aliases": as_list(fm.get("aliases")) + as_list(fm.get("formerly")),
                "wiki_lobe": fm.get("wiki_lobe"),
                "canonical": fm.get("canonical"),
                "redirect_to": redirect_to,
                "legacy_id": mapped.legacy_id,
                "disposition": disposition,
                "class_candidate": cls,
                "class_rule": cls_rule,
                "subjects": list(dict.fromkeys(s for s in subjects if s)),
                "sections": secs,
                "mentions": {
                    "ids": ids_resolved,
                    "id_counts": id_counts,
                    "ids_unresolved": ids_unresolved,
                    "repos": sorted(set(mapped.repos) | set(body_repos)),
                    "box": box,
                    "skills": sorted(skill_names),
                    "monday": monday,
                },
                "git_paths": mapped.git_paths,
                "map_reports": mapped.reports,
                "fm": fm,
            }
        )

    n = write_jsonl(Path(args.out), rows)

    by_class = Counter(r["class_candidate"] or f"({r['disposition']})" for r in rows)
    per_repo = Counter(r["repo"] for r in rows)
    kinds = Counter(s["kind"] for r in rows for s in r["sections"])
    print(f"inventory: {n} files from {len(per_repo)} repos → {args.out}")
    print(
        f"  class candidates: {dict(sorted(by_class.items(), key=lambda kv: -kv[1]))}"
    )
    print(f"  section kinds:    {dict(kinds)}")
    print(
        f"  skills indexed:   {len(skills)}; repos with github remote: {len(remotes)}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
