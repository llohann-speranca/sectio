#!/usr/bin/env python3
"""Stage B. Targets: cluster sections by subject into target pages.

Original files are the git markdown files; target pages are what we want after the
reorganisation. One target can draw from several files (merge); a file can feed
several targets (split candidates are flagged, never applied silently).

Clustering is by exact id / stem / alias only. Near-duplicates (similar ids) are
flagged for review; semantic (TEI) similarity is not run here.

Process-rule sections (AGENTS.md, step-by-step procedures) do not become pages. They
go to ``process-rules-report.md`` (move to AGENTS.md or a skill).

Output: ``out/targets.jsonl`` and ``out/process-rules-report.md``.
"""

from __future__ import annotations

import difflib
from collections import Counter, defaultdict
from typing import Any

from common import (
    PROCESS_REPORT,
    SUBJECTS,
    TARGETS,
    load_org,
    read_jsonl,
    repo_remotes,
    skill_index,
    slug,
    write_jsonl,
)

from ontology_map import CLASS_ORDER, as_list, map_frontmatter, norm_key, v4_id

CORTEX = "leonardo-internal"


def build_props(
    rows: list[dict[str, Any]],
    cls: str,
    *,
    id_resolver=None,
    repo_urls: dict[str, str] | None = None,
    skill_urls: dict[str, str] | None = None,
) -> dict[str, Any]:
    """Merge the page members of one target into v4 props (no isPartOf: see hierarchy)."""
    props: dict[str, Any] = {}
    list_keys = ("externalRefs", "isAbout", "altLabel", "supersedes")
    git_paths: list[str] = []
    reports: list[str] = []
    body_sections: list[str] = []
    repos: list[str] = []
    box_needed: list[str] = []
    unresolved_skills: list[str] = []
    hint_parent: str | None = None

    def order(r: dict[str, Any]) -> tuple[int, int, int]:
        return (
            1 if r.get("wiki_lobe") else 0,  # canonical before routing stubs
            1 if r["repo"] == CORTEX else 0,
            -r["bytes"],
        )

    for row in sorted(rows, key=order):
        m = map_frontmatter(
            row["fm"],
            repo=row["repo"],
            stem=row["stem"],
            source_path=row["path"],
            rel_path=row["rel"],
            id_resolver=id_resolver,
            repo_urls=repo_urls,
            skill_urls=skill_urls,
            class_override=cls,
        )
        if m.skip:
            continue
        for k, v in m.props.items():
            if k in list_keys:
                cur = as_list(props.get(k))
                props[k] = list(dict.fromkeys(cur + as_list(v)))
            elif k == "isPartOf":
                hint_parent = hint_parent or str(v)
            elif k not in props:
                props[k] = v
        git_paths.extend(m.git_paths)
        reports.extend(f"{row['path']}: {r}" for r in m.reports)
        body_sections.extend(s for s in m.body_sections if s not in body_sections)
        repos.extend(m.repos)
        box_needed.extend(m.box_refs_needed)
        unresolved_skills.extend(m.unresolved_skills)
        if m.legacy_id:
            props["altLabel"] = list(
                dict.fromkeys(as_list(props.get("altLabel")) + [m.legacy_id])
            )
    if "title" not in props and rows:
        props["title"] = rows[0]["title"]
    own = props.get("id")
    if "isAbout" in props:
        props["isAbout"] = [a for a in as_list(props["isAbout"]) if a != own]
        if not props["isAbout"]:
            del props["isAbout"]
    props["_hint_parent"] = hint_parent
    props["_git_paths"] = list(dict.fromkeys(git_paths))
    props["_reports"] = reports
    props["_body_sections"] = body_sections
    props["_repos"] = list(dict.fromkeys(repos))
    props["_box_refs_needed"] = list(dict.fromkeys(box_needed))
    props["_unresolved_skills"] = list(dict.fromkeys(unresolved_skills))
    return props


def role_of(row: dict[str, Any], canonical_path: str) -> str:
    if row["disposition"] == "alias":
        return "alias"
    if row["disposition"] == "repo-page":
        return "repo-page-fold"
    if row.get("wiki_lobe"):
        return "routing-stub"
    return "canonical" if row["path"] == canonical_path else "merge"


def main() -> int:
    rows = read_jsonl(SUBJECTS)
    org = load_org()
    ov = (org.get("overrides") or {}) if isinstance(org.get("overrides"), dict) else {}
    merges = {norm_key(k): norm_key(v) for k, v in (ov.get("merges") or {}).items()}
    drops = {norm_key(k) for k in (ov.get("drops") or [])}
    class_ov = {norm_key(k): v for k, v in (ov.get("classes") or {}).items()}

    remotes = repo_remotes()
    repo_urls = {r: v["url"] for r, v in remotes.items()}
    skills = skill_index(remotes)
    skill_urls = {n: v["url"] for n, v in skills.items()}

    by_key: dict[str, list[dict[str, Any]]] = defaultdict(list)
    redirects: list[dict[str, Any]] = []
    process_files: list[dict[str, Any]] = []
    skipped: list[dict[str, Any]] = []
    process_sections: list[tuple[dict[str, Any], dict[str, Any]]] = []
    compiled_away: Counter[str] = Counter()

    for r in rows:
        for s in r["sections"]:
            if r["disposition"] != "process-rules" and s["kind"] == "process-rule":
                process_sections.append((r, s))
            elif s["kind"] in (
                "skill-pointer",
                "monday-link",
                "graph-links",
                "source-paths",
            ):
                compiled_away[s["kind"]] += 1
        if r["disposition"] == "process-rules":
            process_files.append(r)
            continue
        if r["disposition"] == "skip":
            skipped.append(r)
            continue
        if r["disposition"] == "redirect":
            redirects.append(r)
            continue
        key = r["id"]
        if r["disposition"] == "alias":
            key = norm_key(str(r.get("canonical") or r["id"]))
        key = merges.get(key, key)
        if key in drops:
            skipped.append({**r, "disposition": "dropped (override)"})
            continue
        by_key[key].append(r)

    alias_keys: dict[str, str] = {}
    for key, members in by_key.items():
        for m in members:
            for a in m["aliases"]:
                alias_keys.setdefault(norm_key(a), key)
            if m["disposition"] == "alias":
                alias_keys.setdefault(norm_key(m["stem"]), key)

    # "# Moved" stubs fold into the page they point at (altLabel keeps old ids resolving)
    redirect_rows: dict[str, list[dict[str, Any]]] = defaultdict(list)
    unresolved_redirects: list[dict[str, Any]] = []
    for r in redirects:
        dest = r.get("redirect_to")
        dest = dest if dest in by_key else alias_keys.get(dest or "")
        if dest in by_key:
            redirect_rows[dest].append(r)
        else:
            unresolved_redirects.append(r)

    targets: list[dict[str, Any]] = []
    for key in sorted(by_key):
        members = by_key[key]
        page_rows = [m for m in members if m["disposition"] == "page"]
        repo_rows = [m for m in members if m["disposition"] == "repo-page"]
        alias_rows = [m for m in members if m["disposition"] == "alias"]
        stubs = [m for m in page_rows if m.get("wiki_lobe")]
        real = [m for m in page_rows if not m.get("wiki_lobe")] or page_rows

        classes = sorted({m["class_candidate"] for m in page_rows}, key=CLASS_ORDER.get)
        action = "create"
        cls: str | None = None
        if page_rows:
            cls = classes[0]
            cls = class_ov.get(key, cls)
        elif repo_rows:
            action = "fold-repo-link"
        else:
            action = "alias-only"

        canonical = None
        if real:
            canonical = min(
                real,
                key=lambda m: (1 if m["repo"] == CORTEX else 0, -m["bytes"], m["path"]),
            )["path"]

        tmembers = []
        for m in [*members, *redirect_rows.get(key, [])]:
            role = (
                "redirect-stub"
                if m["disposition"] == "redirect"
                else role_of(m, canonical or "")
            )
            tmembers.append(
                {
                    "path": m["path"],
                    "role": role,
                    "class": m["class_candidate"],
                    "class_rule": m["class_rule"],
                    "sha1": m["sha1"],
                }
            )

        # sections that survive: knowledge sections of real members. Stubs are routing
        # cards (duplicated by the canonical page); their sections are dropped.
        sections = []
        for m in real:
            for s in m["sections"]:
                if s["kind"] == "knowledge":
                    sections.append(
                        {
                            "path": m["path"],
                            "heading": s["heading"],
                            "start_line": s["start_line"],
                            "end_line": s["end_line"],
                            "chars": s["chars"],
                            "subject": s["subject"],
                        }
                    )
        split_candidates = [
            {**s, "to": s["subject"]}
            for s in sections
            if s["subject"] != key and s["subject"] in by_key and s["chars"] >= 200
        ]

        mention_ids: list[str] = []
        for m in real:
            mention_ids.extend(m["mentions"]["ids"])
        counts: Counter[str] = Counter()
        for m in real:
            counts.update(m["mentions"].get("id_counts") or {})
        counts.pop(key, None)
        mentions = {
            "ids": list(dict.fromkeys(i for i in mention_ids if i != key)),
            "id_counts": dict(counts),
            "repos": sorted({x for m in members for x in m["mentions"]["repos"]}),
            "skills": sorted({x for m in members for x in m["mentions"]["skills"]}),
            "box": sorted({x for m in members for x in m["mentions"]["box"]}),
        }

        t: dict[str, Any] = {
            "key": key,
            "id": v4_id(cls, key) if cls else None,
            "class": cls,
            "class_conflict": classes if len(classes) > 1 else [],
            "class_rule": next(
                (m["class_rule"] for m in real if m["class_candidate"] == cls), ""
            ),
            "action": action,
            "title": (
                canonical and next(m["title"] for m in real if m["path"] == canonical)
            )
            or members[0]["title"],
            "canonical": canonical,
            "members": tmembers,
            "merge": len(real) > 1,
            "routing_stubs": [m["path"] for m in stubs],
            "redirect_stubs": [m["path"] for m in redirect_rows.get(key, [])],
            "sections": sections,
            "split_candidates": split_candidates,
            "mentions": mentions,
            "fm_hubs": list(
                dict.fromkeys(
                    norm_key(h)
                    for m in real
                    for h in as_list(m["fm"].get("hub"))
                    + as_list(m["fm"].get("hubs"))
                    + as_list(m["fm"].get("also_hub"))
                )
            ),
            "fm_parent": list(
                dict.fromkeys(
                    norm_key(h)
                    for m in real
                    for h in as_list(m["fm"].get("parent"))
                    + as_list(m["fm"].get("isPartOf"))
                )
            ),
            "fm_tree": next(
                (m["fm"].get("tree") for m in real if m["fm"].get("tree")), None
            ),
            "repos_home": sorted({m["repo"] for m in members}),
        }
        if cls:
            p = build_props(
                real or page_rows,
                cls,
                repo_urls=repo_urls,
                skill_urls=skill_urls,
            )
            alias_stems = [m["stem"] for m in alias_rows]
            for rr in redirect_rows.get(key, []):
                alias_stems.append(rr["stem"])
                if rr.get("legacy_id"):
                    alias_stems.append(rr["legacy_id"])
            if alias_stems:
                p["altLabel"] = list(
                    dict.fromkeys(as_list(p.get("altLabel")) + alias_stems)
                )
            t["props_preview"] = {k: v for k, v in p.items() if not k.startswith("_")}
            t["git_paths"] = p["_git_paths"]
            t["repos"] = p["_repos"]
            t["box_refs_needed"] = p["_box_refs_needed"]
            t["unresolved_skills"] = p["_unresolved_skills"]
            t["hint_parent"] = p["_hint_parent"]
            t["reports"] = p["_reports"]
        else:
            t["git_paths"] = [m["path"] for m in members]
            t["repos"] = sorted(
                {x for m in repo_rows for x in m["fm"].get("repos") or []}
            )
            t["reports"] = []
        targets.append(t)

    # similar ids (review only; exact id/stem clustering is the rule)
    keys = [t["key"] for t in targets if t["class"]]
    title_slug = defaultdict(list)
    for t in targets:
        if t["class"]:
            title_slug[slug(t["title"])].append(t["key"])
    sims: dict[str, set[str]] = defaultdict(set)
    for i, a in enumerate(keys):
        for b in keys[i + 1 :]:
            if (
                (
                    difflib.SequenceMatcher(None, a, b).ratio() >= 0.88
                    and not (a[:10].isdigit() or b[:4].isdigit())
                )
                or a == f"leonardo-{b}"
                or b == f"leonardo-{a}"
            ):
                sims[a].add(b)
                sims[b].add(a)
    for ks in title_slug.values():
        if len(ks) > 1:
            for a in ks:
                sims[a].update(k for k in ks if k != a)
    by_target = {t["key"]: t for t in targets}
    for k, v in sims.items():
        by_target[k]["similar_to"] = sorted(v)
    for t in targets:
        t.setdefault("similar_to", [])
        t["alias_keys"] = sorted(a for a, k in alias_keys.items() if k == t["key"])

    n = write_jsonl(TARGETS, targets)
    write_process_report(
        process_files, process_sections, skills, compiled_away, targets
    )

    created = [t for t in targets if t["action"] == "create"]
    merged = [t for t in targets if t["merge"]]
    print(
        f"targets: {n} ({len(created)} pages, {n - len(created)} fold/alias) → {TARGETS}"
    )
    print(f"  by class: {dict(Counter(t['class'] for t in created))}")
    print(
        f"  merged (≥2 real files): {len(merged)}; routing-stub collapses: "
        f"{sum(1 for t in targets if t['routing_stubs'])}; "
        f"redirect stubs folded: {sum(len(t['redirect_stubs']) for t in targets)} "
        f"(unresolved {len(unresolved_redirects)}); "
        f"split candidates: {sum(len(t['split_candidates']) for t in targets)}"
    )
    print(
        f"  process files: {len(process_files)}; process sections in pages: "
        f"{len(process_sections)}; skipped files: {len(skipped)}"
    )
    return 0


def write_process_report(
    process_files: list[dict[str, Any]],
    process_sections: list[tuple[dict[str, Any], dict[str, Any]]],
    skills: dict[str, dict[str, str]],
    compiled_away: Counter[str],
    targets: list[dict[str, Any]],
) -> None:
    lines = [
        "# Process rules report (Package 3 re-ingest, stage B)",
        "",
        "Process rules and step-by-step procedures are **not** wiki pages (Sectio rule 15;",
        "plan §2). They belong in `AGENTS.md` or a skill (`SKILL.md` in git, linked from the",
        "hub that uses it). Nothing below was written to the wiki. Human gate: confirm where",
        "each item moves, then edit the git source.",
        "",
        "## Summary",
        "",
        f"- Process files (whole file → AGENTS.md / skill): {len(process_files)}",
        f"- Process sections inside pages: {len(process_sections)}",
        f"- Existing skills indexed (git): {len(skills)}",
        "- Sections compiled away because the data is now a property or a link: "
        + ", ".join(f"{k}={v}" for k, v in sorted(compiled_away.items())),
        "",
        "## 1. Whole files: lobe `AGENTS.md` / `README.md`",
        "",
        "| File | Lines | Headings | Suggested home |",
        "|------|-------|----------|----------------|",
    ]
    for r in sorted(process_files, key=lambda x: x["path"]):
        heads = ", ".join(s["heading"] for s in r["sections"] if s["heading"])[:90]
        lines_n = max((s["end_line"] for s in r["sections"]), default=0)
        home = (
            "repo `AGENTS.md` (lobe)"
            if r["rel"].startswith("AGENTS")
            else "repo `README.md`/`AGENTS.md`"
        )
        lines.append(f"| `{r['path']}` | {lines_n} | {heads or '(none)'} | {home} |")

    lines += [
        "",
        "## 2. Process sections found inside pages",
        "",
        "Each section stays out of the target page body. Existing skills are matched first",
        "(heading or file mentions); otherwise the suggestion is `AGENTS.md`.",
        "",
        "| Source | Section | Lines | Chars | Suggested home |",
        "|--------|---------|-------|-------|----------------|",
    ]
    for r, s in sorted(
        process_sections, key=lambda x: (x[0]["path"], x[1]["start_line"])
    ):
        hs = slug(s["heading"])
        match = [n for n in skills if n in hs or hs in n][:2]
        if not match:
            match = [n for n in r["mentions"]["skills"] if n in skills][:2]
        if match:
            home = "skill " + ", ".join(f"`{n}`" for n in match) + " (exists)"
        else:
            home = "`AGENTS.md` or a new skill"
        lines.append(
            f"| `{r['path']}` | {s['heading'] or '(intro)'} | "
            f"{s['start_line']}-{s['end_line']} | {s['chars']} | {home} |"
        )

    lines += [
        "",
        "## 3. Skills referenced by pages but without a git SKILL.md",
        "",
    ]
    missing: dict[str, list[str]] = defaultdict(list)
    for t in targets:
        for sk in t.get("unresolved_skills") or []:
            missing[sk].append(t["key"])
    if missing:
        for sk, ts in sorted(missing.items()):
            lines.append(
                f"- `{sk}`: named on {', '.join(sorted(ts)[:6])}; no github-skill link yet"
            )
    else:
        lines.append("_none_")
    lines.append("")
    PROCESS_REPORT.write_text("\n".join(lines), encoding="utf-8")


if __name__ == "__main__":
    raise SystemExit(main())
