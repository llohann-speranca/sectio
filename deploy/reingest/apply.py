#!/usr/bin/env python3
"""Stage D. Apply: upsert the manifest into the Data Lab space (no folder scaffolds).

Follows the existing ``ingest-federated-wiki.py`` patterns (Docmost REST, Sectio-id
index, markdown with frontmatter) with these differences:

- no folder scaffolds, no Codebase hub, no System / Source pages;
- parent = the manifest's ``isPartOf`` (derived from the tree, parents created first);
- upsert under the old id: a live page found by its new id, or by a legacy id in
  ``altLabel``, is updated and keeps its slug; its props are rewritten (class remap,
  ``mondayItem`` / ``sources`` folded into ``externalRefs``);
- Source/System pages, folder scaffolds and the legacy Codebase hub are soft-deleted
  (trash, recoverable) only when not dry-run.

``--dry-run`` is complete: it plans every upsert from the manifest and, with
``--live``, compares against the live space read-only. It writes
``out/apply-plan.jsonl`` and ``out/apply-plan.md``.

A real apply needs ALL of: credentials in ~/leonardo/config/leonardo-wiki/ (lian-api-key
or admin-password), ``inferred_parents_accepted: true`` in deploy/organization.yaml
(the human gate), and ``--yes``. Without credentials it falls back to dry-run only.
The live path is a stub: it has not been exercised against the live space.
"""

from __future__ import annotations

import argparse
import importlib.util
import json
import re
import sys
from collections import Counter
from pathlib import Path
from typing import Any

import yaml
from common import (
    CFG,
    CODEBASE,
    MANIFEST,
    OUT,
    SUBJECTS,
    TARGETS,
    WIKILINK_RE,
    load_org,
    read_jsonl,
    write_jsonl,
)

from ontology_map import KNOWN_ID_PREFIXES, as_list, norm_key

PLAN_JSONL = OUT / "apply-plan.jsonl"
PLAN_MD = OUT / "apply-plan.md"
REPORT_JSON = OUT / "apply-report.json"
SPACE_SLUG = "data-lab"
LEGACY_TYPES = {
    "KnowledgeConcept",
    "System",
    "Determination",
    "Agreement",
    "SourceDocument",
    "Conflict",
    "OrderedCollection",
}
DEAD_TYPES = {"System", "SourceDocument"}
LEGACY_HUB_IDS = {"hub:leonardo-codebase"}  # "There is no Codebase hub"


def load_ingest():
    """The existing ingest module (Docmost client, `_db`, sectio index)."""
    path = Path(__file__).resolve().parents[1] / "ingest-federated-wiki.py"
    spec = importlib.util.spec_from_file_location("ingest_federated_wiki", path)
    mod = importlib.util.module_from_spec(spec)  # type: ignore[arg-type]
    sys.modules["ingest_federated_wiki"] = mod
    spec.loader.exec_module(mod)  # type: ignore[union-attr]
    return mod


def have_credentials() -> bool:
    return (CFG / "lian-api-key").is_file() or (CFG / "admin-password").is_file()


# ----------------------------------------------------------------------------- body


def read_lines(path: str) -> list[str]:
    """Lines of a git markdown file given its `repo/wiki/rel` path."""
    repo, rest = path.split("/wiki/", 1)
    f = CODEBASE / repo / "wiki" / rest
    return f.read_text(encoding="utf-8", errors="replace").splitlines()


def compose_body(row: dict[str, Any]) -> str:
    """Knowledge sections only, canonical first, exact-duplicate sections dropped.

    Routing stubs, `# Moved` stubs, repo pages and process rules are not included.
    Git paths are never written; they stay in the manifest and `page_history.reason`.
    """
    parts: list[str] = []
    seen: set[str] = set()
    rt = row.get("root_text")
    if rt:
        parts += ["## What goes here", "", rt["what_goes_here"], ""]
        parts += ["## What does not go here", "", rt["what_does_not"], ""]
    for bs in row.get("body_sections") or []:
        parts += [bs, ""]
    cache: dict[str, list[str]] = {}
    for sec in row["sections"]:
        lines = cache.setdefault(sec["path"], read_lines(sec["path"]))
        # line numbers are 1-based file lines
        text = "\n".join(lines[sec["start_line"] - 1 : sec["end_line"]]).strip("\n")
        if not text.strip():
            continue
        if sec["heading"] == row["title"] and text.lstrip().startswith("# "):
            text = "\n".join(text.splitlines()[1:]).strip(
                "\n"
            )  # the title is the page title
        norm = re.sub(r"\s+", " ", text).strip().lower()
        if not norm or norm in seen:
            continue
        seen.add(norm)
        parts += [text, ""]
    return "\n".join(parts).strip() + "\n"


def emit_markdown(row: dict[str, Any], body: str) -> str:
    props = dict(row["props"])
    props.setdefault("title", row["title"])
    # No git paths, no retired keys on the page.
    for k in ("sources", "mondayItem", "hub", "kind"):
        props.pop(k, None)
    fm = yaml.safe_dump(props, sort_keys=False, allow_unicode=True, width=120).rstrip()
    return f"---\n{fm}\n---\n\n{body}"


def reason_for(row: dict[str, Any]) -> str:
    """Commit-subject style reason; the git paths live here, not on the page."""
    paths = row["git_paths"]
    head = ", ".join(paths[:3]) + (
        f" (+{len(paths) - 3} more)" if len(paths) > 3 else ""
    )
    kind = (
        "merge"
        if len([m for m in row["members"] if m["role"] in ("canonical", "merge")]) > 1
        else "move"
    )
    return f"Re-ingest {row['id']} as {row['class']} ({kind}; {row['parent_rule']}) from {head}"[
        :480
    ]


def depth_of(row: dict[str, Any], by_id: dict[str, dict[str, Any]]) -> int:
    d, cur = 0, row
    while cur.get("parent") and cur["parent"] in by_id and d < 40:
        cur = by_id[cur["parent"]]
        d += 1
    return d


# ----------------------------------------------------------------------------- live


def live_pages(ingest: Any) -> list[dict[str, Any]]:
    """Read-only snapshot of the Data Lab space (same `_db` helper the ingest uses)."""
    space = ingest._db(f"SELECT id::text FROM spaces WHERE slug = '{SPACE_SLUG}';")
    if not space:
        raise RuntimeError("space data-lab not found")
    rows = ingest._db(
        "SELECT id::text, slug_id, COALESCE(parent_page_id::text,''), title, "
        "COALESCE(properties->>'id',''), COALESCE(properties->>'type',''), "
        "COALESCE(properties->'altLabel','[]'::jsonb)::text "
        "FROM pages "
        f"WHERE space_id = '{space}'::uuid AND deleted_at IS NULL;"
    )
    out = []
    for line in rows.splitlines():
        p = line.split("\t")
        if len(p) < 7:
            continue
        try:
            alts = json.loads(p[6]) if p[6] else []
        except json.JSONDecodeError:
            alts = []
        out.append(
            {
                "page_id": p[0],
                "slug_id": p[1],
                "parent": p[2] or None,
                "title": p[3],
                "sid": p[4],
                "type": p[5],
                "alt": alts if isinstance(alts, list) else [],
            }
        )
    return out


def tail_key(sid: str) -> str:
    """Key of a Sectio id with every known prefix stripped (page:determination:x → x)."""
    while ":" in sid and sid.split(":", 1)[0] in KNOWN_ID_PREFIXES:
        sid = sid.split(":", 1)[1]
    return norm_key(sid)


def folded_keys() -> dict[str, str]:
    """Old page keys that no longer get a page → why (from targets.jsonl)."""
    out: dict[str, str] = {}
    for t in read_jsonl(TARGETS):
        for m in t["members"]:
            stem = norm_key(m["path"].rsplit("/", 1)[-1].removesuffix(".md"))
            why = {
                "repo-page-fold": "repo page → github link on a hub",
                "redirect-stub": "`# Moved` stub → altLabel on the page it points to",
                "alias": "alias page → altLabel on its canonical page",
            }.get(m["role"])
            if why:
                out.setdefault(stem, why)
        if t["action"] == "fold-repo-link":
            out.setdefault(t["key"], "repo page → github link on a hub")
    for r in read_jsonl(SUBJECTS):
        if r["disposition"] in ("skip", "process-rules"):
            out.setdefault(
                norm_key(r["stem"]),
                f"not a page ({r['disposition']}: {r['class_rule']})",
            )
    return out


def plan_against_live(
    rows: list[dict[str, Any]], live: list[dict[str, Any]]
) -> tuple[dict[str, dict[str, Any]], list[dict[str, Any]], list[dict[str, Any]]]:
    """(match by manifest id, soft-delete list, unmatched-but-kept list)."""
    by_sid = {p["sid"]: p for p in live if p["sid"]}
    by_alt: dict[str, dict[str, Any]] = {}
    by_tail: dict[str, dict[str, Any]] = {}
    for p in live:
        for a in p["alt"]:
            by_alt.setdefault(str(a), p)
        if p["sid"]:
            by_tail.setdefault(tail_key(p["sid"]), p)
    match: dict[str, dict[str, Any]] = {}
    used: set[str] = set()
    for r in rows:
        hit, how = by_sid.get(r["id"]), "id"
        if not hit:
            for old in as_list(r["props"].get("altLabel")):
                hit = by_sid.get(old) or by_alt.get(old)
                if hit and hit["page_id"] not in used:
                    how = f"legacy:{old}"
                    break
                hit = None
        if not hit:
            hit = by_tail.get(r["key"])
            how = "same key, old prefix"
            if hit and hit["page_id"] in used:
                hit = None
        if hit:
            match[r["id"]] = {**hit, "matched_by": how}
            used.add(hit["page_id"])
    folded = folded_keys()
    row_keys = {r["key"] for r in rows}
    dead: list[dict[str, Any]] = []
    kept: list[dict[str, Any]] = []
    for p in live:
        if p["page_id"] in used:
            continue
        tail = tail_key(p["sid"]) if p["sid"] else ""
        if p["type"] in DEAD_TYPES:
            dead.append({**p, "why": f"{p['type']} page"})
        elif not p["sid"]:
            dead.append({**p, "why": "folder scaffold (no id)"})
        elif p["sid"] in LEGACY_HUB_IDS:
            dead.append({**p, "why": "legacy Codebase hub"})
        elif tail in folded:
            dead.append({**p, "why": folded[tail]})
        elif tail in row_keys:
            dead.append(
                {**p, "why": "duplicate of a manifest page (old id kept as altLabel)"}
            )
        else:
            kept.append(p)
    return match, dead, kept


# ----------------------------------------------------------------------------- main


def build_plan(
    rows: list[dict[str, Any]],
    match: dict[str, dict[str, Any]] | None,
) -> list[dict[str, Any]]:
    by_id = {r["id"]: r for r in rows}
    plan = []
    for r in sorted(rows, key=lambda r: (depth_of(r, by_id), r["id"])):
        body = compose_body(r)
        md = emit_markdown(r, body)
        live = (match or {}).get(r["id"])
        props = r["props"]
        entry = {
            "id": r["id"],
            "class": r["class"],
            "title": r["title"],
            "space": r["space"],
            "parent": r["parent"],
            "parent_rule": r["parent_rule"],
            "action": (
                "skip:general-space"
                if r["space"] != "data-lab"
                else ("update" if live else "create")
                if match is not None
                else "upsert"
            ),
            "matched_by": live["matched_by"] if live else None,
            "live_type": live["type"] if live else None,
            "type_remap": (
                f"{live['type']}→{r['class']}"
                if live and live["type"] and live["type"] != r["class"]
                else None
            ),
            "externalRefs": len(as_list(props.get("externalRefs"))),
            "altLabel": as_list(props.get("altLabel")),
            "body_chars": len(body),
            "markdown_chars": len(md),
            "wikilinks": len(WIKILINK_RE.findall(body)),
            "reason": reason_for(r),
            "sources": len(r["git_paths"]),
        }
        plan.append(entry)
    return plan


def write_plan(
    plan: list[dict[str, Any]],
    dead: list[dict[str, Any]] | None,
    kept: list[dict[str, Any]] | None,
    live_n: int | None,
    mode: str,
) -> None:
    write_jsonl(PLAN_JSONL, plan)
    acts = Counter(p["action"] for p in plan)
    remaps = Counter(p["type_remap"] for p in plan if p["type_remap"])
    L = [
        "# Apply plan (Package 3, stage D)",
        "",
        f"Mode: **{mode}**. Source: `out/manifest.jsonl` ({len(plan)} pages).",
        "No folder scaffolds are created; parent = `isPartOf` from the tree.",
        "",
        "## Summary",
        "",
        f"- Actions: {dict(acts)}",
        f"- Live pages read: {live_n if live_n is not None else 'not queried (use --live)'}",
        f"- Type remaps on update: {dict(remaps) or 'n/a'}",
        (
            f"- Pages with externalRefs: {sum(1 for p in plan if p['externalRefs'])}; "
            f"total refs: {sum(p['externalRefs'] for p in plan)}"
        ),
        (
            f"- Soft-delete candidates (Source/System, scaffolds, Codebase hub): "
            f"{len(dead) if dead is not None else 'unknown without --live'}"
        ),
        f"- Live pages kept but not in the manifest: {len(kept) if kept is not None else 'unknown'}",
        "",
    ]
    if dead is not None:
        L += ["## Soft-delete (only when not dry-run)", ""]
        why = Counter(d["why"] for d in dead)
        L += [f"- {k}: {v}" for k, v in why.most_common()]
        L.append("")
    if kept:
        L += ["## Live pages not in the manifest (kept; human decides)", ""]
        L += [f"- `{k['sid']}` {k['type']} “{k['title']}”" for k in kept[:80]]
        L.append("")
    L += [
        "## Pages",
        "",
        "| Action | Page | Class | Parent | Remap | Body | Refs |",
        "|---|---|---|---|---|---|---|",
    ]
    for p in plan:
        L.append(
            f"| {p['action']} | `{p['id']}` | {p['class']} | `{p['parent'] or ''}` | "
            f"{p['type_remap'] or ''} | {p['body_chars']} | {p['externalRefs']} |"
        )
    L.append("")
    PLAN_MD.write_text("\n".join(L), encoding="utf-8")


def real_apply(
    rows: list[dict[str, Any]],
    plan: list[dict[str, Any]],
    ingest: Any,
    live: list[dict[str, Any]],
    match: dict[str, dict[str, Any]],
    dead: list[dict[str, Any]],
) -> dict[str, Any]:
    """Upsert (parents first), rewrite props, re-parent, then soft-delete. Stub: unverified."""
    dm = ingest.Docmost()
    space_id, _ = ingest.ensure_space(dm)
    by_id = {r["id"]: r for r in rows}
    page_ids: dict[str, str] = {}
    slug_ids: dict[str, str] = {}
    created = updated = moved = deleted = 0
    for entry in plan:
        r = by_id[entry["id"]]
        if r["space"] != "data-lab":
            continue
        body = compose_body(r)
        md = emit_markdown(r, body)
        parent_pid = page_ids.get(r["parent"]) if r["parent"] else None
        if r["parent"] and not parent_pid:
            raise RuntimeError(f"parent {r['parent']} of {r['id']} not applied yet")
        hit = match.get(r["id"])
        if hit:
            dm.call(
                "POST",
                "pages/update",
                json={
                    "pageId": hit["page_id"],
                    "title": r["title"],
                    "content": md,
                    "format": "markdown",
                    "operation": "replace",
                    "reason": entry["reason"],
                },
            )
            # rewrite props in place: class remap, mondayItem/sources folded, retired keys gone
            dm.call(
                "POST",
                "leonardo/properties/set",
                json={
                    "pageId": hit["page_id"],
                    "properties": r["props"],
                    "merge": False,
                },
            )
            page_ids[r["id"]], slug_ids[r["id"]] = hit["page_id"], hit["slug_id"]
            if (hit["parent"] or None) != (parent_pid or None):
                dm.call(
                    "POST",
                    "pages/move",
                    json={
                        "pageId": hit["page_id"],
                        "parentPageId": parent_pid,
                        "position": f"a0{moved:03d}V",
                    },
                )
                moved += 1
            updated += 1
        else:
            payload: dict[str, Any] = {
                "spaceId": space_id,
                "title": r["title"],
                "content": md,
                "format": "markdown",
            }
            if parent_pid:
                payload["parentPageId"] = parent_pid
            else:  # only a Hub root reaches here (Hub gate)
                payload["requestedBy"] = "l.dallagnol-speranca@imperial.ac.uk"
                payload["request"] = f"Package 3 re-ingest root hub: {r['title']}"
            page = dm.call("POST", "pages/create", json=payload)
            page_ids[r["id"]], slug_ids[r["id"]] = page["id"], page.get("slugId", "")
            created += 1

    # second pass: [[wikilinks]] → internal links, like the legacy ingest
    key_to_slug = {norm_key(r["id"]): slug_ids.get(r["id"]) for r in rows}
    for r in rows:
        pid = page_ids.get(r["id"])
        if not pid:
            continue
        body = compose_body(r)

        def repl(m: re.Match[str]) -> str:
            slug = key_to_slug.get(norm_key(m.group(1)))
            text = m.group(1).strip()
            return f"[{text}](/s/{SPACE_SLUG}/p/{slug})" if slug else m.group(0)

        new_body = WIKILINK_RE.sub(repl, body)
        if new_body != body:
            dm.call(
                "POST",
                "pages/update",
                json={
                    "pageId": pid,
                    "content": emit_markdown(r, new_body),
                    "format": "markdown",
                    "operation": "replace",
                    "reason": f"Re-ingest {r['id']}: rewrite wikilinks to internal links",
                },
            )
    for d in dead:  # soft-delete = trash, recoverable
        dm.call("POST", "pages/delete", json={"pageId": d["page_id"]})
        deleted += 1
    return {
        "created": created,
        "updated": updated,
        "moved": moved,
        "soft_deleted": deleted,
    }


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument(
        "--dry-run", action="store_true", help="plan only; write out/apply-plan.*"
    )
    ap.add_argument(
        "--live", action="store_true", help="read the live space (read-only) to plan"
    )
    ap.add_argument(
        "--yes", action="store_true", help="confirm a real apply (with credentials)"
    )
    ap.add_argument(
        "--ignore-gate", action="store_true", help="skip the organization.yaml gate"
    )
    ap.add_argument("--limit", type=int, default=0, help="plan only the first N pages")
    args = ap.parse_args()

    rows = read_jsonl(MANIFEST)
    if args.limit:
        rows = rows[: args.limit]
    org = load_org()

    dry = args.dry_run
    notes: list[str] = []
    if not dry:
        if not have_credentials():
            notes.append(f"no credentials in {CFG}: dry-run only")
            dry = True
        elif not args.yes:
            notes.append("real apply needs --yes: dry-run only")
            dry = True
        elif not org.get("inferred_parents_accepted") and not args.ignore_gate:
            notes.append(
                "gate: organization.yaml inferred_parents_accepted is false "
                "(review out/tree-proposal.md first): dry-run only"
            )
            dry = True
    for n in notes:
        print(f"NOTE: {n}")

    ingest = None
    live: list[dict[str, Any]] | None = None
    match = dead = kept = None
    if args.live or not dry:
        try:
            ingest = load_ingest()
            live = live_pages(ingest)
            match, dead, kept = plan_against_live(rows, live)
        except Exception as exc:  # noqa: BLE001 - report and continue offline
            print(f"NOTE: live read failed ({exc}); planning offline")
            if not dry:
                return 1
            live = match = dead = kept = None

    plan = build_plan(rows, match)
    write_plan(
        plan,
        dead,
        kept,
        len(live) if live is not None else None,
        "dry-run" if dry else "APPLY",
    )
    print(f"plan: {len(plan)} pages → {PLAN_JSONL} / {PLAN_MD}")
    print(f"  actions: {dict(Counter(p['action'] for p in plan))}")
    if dead is not None:
        print(
            f"  soft-delete candidates: {len(dead)}; kept-but-unmatched: {len(kept or [])}"
        )
    if dry:
        print("dry-run: nothing was written to the wiki")
        return 0

    assert ingest and live is not None and match is not None and dead is not None
    result = real_apply(rows, plan, ingest, live, match, dead)
    REPORT_JSON.write_text(json.dumps(result, indent=2), encoding="utf-8")
    print(json.dumps(result, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
