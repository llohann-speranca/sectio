#!/usr/bin/env python3
"""Stage C. Hierarchy: seed the roots, place every target under the narrowest parent.

Seeds the four provisional Data Lab roots (accepted from the Package 3 plan, §4):
Data Delivery, Data Development, AI Automation, Platforms and infrastructure.
Then places each target under the narrowest Hub / Programme / Project / Service it is
about. The rule that placed it (`parent_rule`) and its evidence are recorded in
``out/manifest.jsonl`` only (never on the page). Inferred parents are listed first in
``out/tree-proposal.md`` for the human gate. Accepted choices go into
``deploy/organization.yaml`` (`overrides`), so reruns are deterministic.

Outputs: ``out/manifest.jsonl``, ``out/tree-proposal.md``, ``deploy/organization.yaml``
(written only if missing or an older version; existing overrides are never discarded).
"""

from __future__ import annotations

import argparse
from collections import Counter, defaultdict
from typing import Any

import yaml
from common import (
    MANIFEST,
    ORG_YAML,
    SUBJECTS,
    TARGETS,
    TREE_PROPOSAL,
    load_org,
    read_jsonl,
    repo_remotes,
    skill_index,
    write_jsonl,
)
from targets import build_props

from ontology_map import (
    CLASS_ORDER,
    OWNER_REQUIRED,
    as_list,
    norm_key,
    repo_link,
)

STRUCTURAL = {"Hub", "Programme", "Project", "Service"}
UMBRELLA = {"data-lab"}  # pre-v4 root hub; replaced by the four roots (human decides)
ORG_VERSION = 2

ENTITY_ROOT_HINT = {
    "lian": "hub:ai-automation",
    "lisa": "hub:ai-automation",
    "leonardo-brain": "hub:ai-automation",
    "leonardo-data": "hub:platforms-and-infrastructure",
    "leonardo-utils": "hub:data-development",
}

DEFAULT_ROOTS: list[dict[str, Any]] = [
    {
        "id": "hub:data-delivery",
        "title": "Data Delivery",
        "absorbs": ["data-delivery"],
        "what_goes_here": (
            "Getting Leonardo datasets and shared data to the people who need them: LC "
            "ingest runs (dataset release), data requests and sharing, EDA deliveries, "
            "CEO letters, KPI extraction, IRP, and the labs whose outputs consume them."
        ),
        "what_does_not": (
            "Dataset product code (Data Development), the pipeline framework (AI "
            "Automation), and the serving infrastructure (Platforms and infrastructure)."
        ),
        "repos": [
            "leonardo-eda",
            "leonardo-data-lake",
            "leonardo-ceo-letters",
            "leonardo-ceo-letters-2025",
            "leonardo-kpi-extraction",
            "leonardo-IRP2025",
            "leonardo-qualtrix",
            "leonardo-social-impact",
            "leonardo-systems-lab",
        ],
        "skills": ["hub-dataset-release", "hub-data-requests", "hub-data-sharing"],
    },
    {
        "id": "hub:data-development",
        "title": "Data Development",
        "absorbs": ["development"],
        "what_goes_here": (
            "Product code for the LC dataset: consolidation, company matching, the core "
            "library, the relational database and Megazord ingest."
        ),
        "what_does_not": (
            "Running a dataset release or delivering data (Data Delivery), and serving "
            "platforms (Platforms and infrastructure)."
        ),
        "repos": [
            "leonardo-core",
            "leonardo-company-matching",
            "leonardo-davinci-consolidation",
            "leonardo-post-crawler-processing",
            "leonardo-dynamic-maturity",
            "rivellino-gpu",
            "leo_pdf_parser",
        ],
        "skills": ["hub-lc-consolidation", "hub-company-matching", "hub-megazord"],
    },
    {
        "id": "hub:ai-automation",
        "title": "AI Automation",
        "absorbs": ["ai-automation"],
        "what_goes_here": (
            "The auditable pipeline framework (leonardo-nodes), the wiki, and the agents "
            "that work on them."
        ),
        "what_does_not": (
            "The datasets those pipelines produce (Data Delivery / Data Development) and "
            "the hosts they run on (Platforms and infrastructure)."
        ),
        "repos": ["leonardo-nodes", "leonardo-wiki"],
        "skills": ["hub-ai-automation", "hub-leonardo-nodes"],
    },
    {
        "id": "hub:platforms-and-infrastructure",
        "title": "Platforms and infrastructure",
        "absorbs": [],
        "what_goes_here": (
            "What serves people and agents on an ongoing basis: the dashboards, Retriever, "
            "annotation platform, Caddy front door, embeddings / LLM deployment, auth and "
            "the hosts."
        ),
        "what_does_not": (
            "Dataset code (Data Development), data deliveries (Data Delivery) and the "
            "pipeline framework (AI Automation)."
        ),
        "repos": [
            "leonardo-visualizations",
            "leonardo-visualization-v1",
            "leonardo-dashboard-backend",
            "leonardo-dashboard-backend-fastapi",
            "leonardo-caddy",
            "leonardo-llm-deployment",
            "leonardo-annotation-platform",
            "leonardo-golden-retriever",
            "leonardo-golden-retriever-taipy",
        ],
        "skills": ["hub-data-platforms", "hub-caddy"],
    },
]


def default_org() -> dict[str, Any]:
    return {
        "version": ORG_VERSION,
        "status": "provisional",
        "accepted_from": "wiki/plans/2026-12-01-package-3-human-classes.md §4 (roots only)",
        "space": "data-lab",
        "default_owner": "person:llohann",
        "inferred_parents_accepted": False,
        "roots": DEFAULT_ROOTS,
        "overrides": {
            "parents": {},
            "classes": {},
            "merges": {},
            "drops": [],
        },
    }


def ensure_org(force: bool = False) -> dict[str, Any]:
    """Write organization.yaml when missing/old; never discard existing overrides."""
    cur = load_org()
    if cur.get("version") == ORG_VERSION and not force:
        return cur
    org = default_org()
    old = cur.get("overrides")
    if isinstance(old, dict) and cur.get("version") == ORG_VERSION:
        org["overrides"].update(old)
    header = (
        "# Leonardo Data Lab organization (Package 3, human gate).\n"
        "# `roots` are the provisional Data Lab roots accepted from the plan.\n"
        "# `overrides` stay EMPTY until a human reviews deploy/reingest/out/tree-proposal.md:\n"
        "#   parents: {<target id or key>: <parent id>}   classes: {<key>: <Class>}\n"
        "#   merges:  {<key>: <into key>}                  drops:   [<key>, ...]\n"
        "# Reruns of targets.py / hierarchy.py read this file, so accepted choices are\n"
        "# deterministic. Set inferred_parents_accepted: true after review (apply.py gates on it).\n"
    )
    ORG_YAML.write_text(
        header + yaml.safe_dump(org, sort_keys=False, allow_unicode=True, width=96),
        encoding="utf-8",
    )
    return org


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument(
        "--force-org", action="store_true", help="regenerate organization.yaml"
    )
    args = ap.parse_args()

    org = ensure_org(args.force_org)
    roots = org["roots"]
    default_owner = org.get("default_owner", "person:llohann")
    ov = org.get("overrides") or {}
    ov_parents = {
        norm_key(k) if ":" not in k else k: v
        for k, v in (ov.get("parents") or {}).items()
    }

    remotes = repo_remotes()
    repo_urls = {r: v["url"] for r, v in remotes.items()}
    skills = skill_index(remotes)
    skill_urls = {n: v["url"] for n, v in skills.items()}

    targets = read_jsonl(TARGETS)
    by_key: dict[str, dict[str, Any]] = {t["key"]: t for t in targets}
    pages = {k: t for k, t in by_key.items() if t["action"] == "create" and t["class"]}
    folds = [t for t in targets if t["action"] == "fold-repo-link"]

    # ---- roots + absorbed keys
    root_ids = [r["id"] for r in roots]
    root_by_id = {r["id"]: r for r in roots}
    repo_root: dict[str, str] = {}
    for r in roots:
        for repo in r.get("repos") or []:
            repo_root.setdefault(repo, r["id"])
    absorbed: dict[str, str] = {}
    for r in roots:
        absorbed[norm_key(r["id"])] = r["id"]
        for a in r.get("absorbs") or []:
            absorbed[norm_key(a)] = r["id"]

    # ---- final id of every page target (absorbed targets take the root id)
    final_id: dict[str, str] = {}
    for k, t in pages.items():
        final_id[k] = absorbed.get(k, t["id"])
    alias_to_key: dict[str, str] = {}
    for k, t in pages.items():
        for a in t.get("alias_keys") or []:
            alias_to_key.setdefault(a, k)

    def resolve_key(stem: str) -> str | None:
        """Final v4 id for a bare stem / id / alias, or None."""
        key = norm_key(stem)
        if key in absorbed:
            return absorbed[key]
        if key in final_id:
            return final_id[key]
        if key in alias_to_key:
            return final_id[alias_to_key[key]]
        return None

    def id_resolver(stem: str) -> str | None:
        hit = resolve_key(stem)
        if hit or ":" in stem:  # explicit ids the corpus does not know stay as written
            return hit
        return f"unresolved:{norm_key(stem)}"

    def target_for(stem: str) -> dict[str, Any] | None:
        key = norm_key(stem)
        key = alias_to_key.get(key, key)
        return pages.get(key)

    # ---- final props (relations resolved to final ids)
    built: dict[str, dict[str, Any]] = {}
    for k, t in pages.items():
        rows = read_member_rows(t)
        built[k] = build_props(
            rows,
            t["class"],
            id_resolver=id_resolver,
            repo_urls=repo_urls,
            skill_urls=skill_urls,
        )

    # ---- structural class index
    cls_of = {k: t["class"] for k, t in pages.items()}
    repos_of = {k: set(as_list(built[k].get("_repos"))) for k in pages}

    def root_scores(k: str) -> tuple[dict[str, float], list[str]]:
        t = pages[k]
        sc: dict[str, float] = defaultdict(float)
        ev: list[str] = []
        primary = (as_list(built[k].get("_repos")) or [""])[
            0
        ]  # first listed = owning repo
        for repo in as_list(built[k].get("_repos")):
            rid = repo_root.get(repo)
            if rid:
                w = 1.5 if repo == primary else 1.0
                sc[rid] += w
                ev.append(f"repo {repo}→{rid.split(':')[1]}(+{w:g})")
        tree = str(t.get("fm_tree") or "")
        tree_map = {
            "development": ("hub:data-development", 2.0),
            "ai-automation": ("hub:ai-automation", 2.0),
            "data-delivery": (
                "hub:data-delivery",
                0.5,
            ),  # the tree also covers platforms
            "both": ("hub:data-delivery", 0.25),
            "labs-discovery": ("hub:data-delivery", 1.0),
        }
        if tree in tree_map:
            rid, w = tree_map[tree]
            sc[rid] += w
            ev.append(f"tree={tree}→{rid.split(':')[1]}(+{w:g})")
        if not sc:
            for repo in t["mentions"]["repos"]:
                rid = repo_root.get(repo)
                if rid:
                    sc[rid] += 0.5
                    ev.append(f"body mentions {repo}→{rid.split(':')[1]}(+0.5)")
        return sc, ev

    order = list(root_ids)

    def best_root(k: str) -> tuple[str, str, str]:
        """(root id, rule, evidence)"""
        key = norm_key(k)
        hint = ENTITY_ROOT_HINT.get(key)
        if hint:
            return hint, "entity-hint", f"entity {key}"
        if key in repo_root and key.startswith("leonardo-"):
            return repo_root[key], "repo-name-root", f"page is about repo {key}"
        sc, ev = root_scores(k)
        if not sc:
            return (
                "hub:data-delivery",
                "fallback-root",
                "no repo/tree evidence; default root",
            )
        ranked = sorted(sc.items(), key=lambda kv: (-kv[1], order.index(kv[0])))
        tie = len(ranked) > 1 and ranked[0][1] == ranked[1][1]
        scores = ", ".join(f"{r.split(':')[1]}={v:g}" for r, v in ranked)
        rule = "root-score:tie" if tie else "root-score"
        return ranked[0][0], rule, f"{scores}; " + "; ".join(ev)

    # ---- parents
    parent: dict[str, str] = {}
    rule: dict[str, str] = {}
    evidence: dict[str, str] = {}
    confidence: dict[str, str] = {}

    def set_parent(k: str, pid: str | None, r: str, e: str, conf: str) -> None:
        if pid is None:
            return
        parent[k] = pid
        rule[k], evidence[k], confidence[k] = r, e, conf

    structural_keys = sorted(k for k in pages if cls_of[k] in STRUCTURAL)
    hub_keys = [k for k in structural_keys if cls_of[k] == "Hub" and k not in UMBRELLA]
    root_of: dict[str, str] = {}
    all_keys = sorted(pages)

    # pass 1: roots, overrides, people, structural pages (Hub/Programme/Project/Service)
    for k in all_keys:
        t = pages[k]
        fid = final_id[k]
        cls = cls_of[k]
        if fid in root_by_id:
            rule[k], evidence[k], confidence[k] = (
                "seed-root",
                "provisional root (plan §4)",
                "high",
            )
            continue
        ovp = ov_parents.get(k) or ov_parents.get(fid)
        if ovp:
            set_parent(
                k, resolve_key(ovp) or ovp, "override", "organization.yaml", "high"
            )
            continue
        if cls == "Person":
            rule[k], evidence[k], confidence[k] = (
                "person-in-general",
                "Person pages live in General (idea organization-tree-general); no Data Lab parent",
                "high",
            )
            continue
        if cls not in STRUCTURAL:
            continue
        for p in t.get("fm_parent") or []:  # explicit frontmatter parent
            pid = resolve_key(p)
            if pid and pid != fid:
                set_parent(k, pid, "fm-parent", f"frontmatter parent: {p}", "high")
                break
        if k in parent:
            continue
        rid, r, e = best_root(k)
        root_of[k] = rid
        conf = "low" if r in ("fallback-root", "root-score:tie") else "medium"
        set_parent(k, rid, r, e, conf)

    # narrowing: a structural page goes under a Hub that mentions it and covers its repos
    for k in structural_keys:
        if rule.get(k) not in (
            "root-score",
            "root-score:tie",
            "repo-name-root",
            "entity-hint",
        ):
            continue
        fid = final_id[k]
        cands: list[tuple[int, int, str]] = []
        for h in hub_keys:
            if h == k or final_id[h] in root_by_id or root_of.get(h) != root_of.get(k):
                continue
            overlap = repos_of[k] & repos_of[h]
            mentioned = norm_key(k) in pages[h]["mentions"]["ids"]
            cover = len(overlap) / len(repos_of[k]) if repos_of[k] else 0.0
            if (mentioned and overlap and cover >= 0.6) or cover >= 0.8:
                cands.append((0 if mentioned else 1, -len(overlap), h))
        if cands:
            h = min(cands)[2]
            if not is_descendant(final_id[h], fid, parent, final_id):
                set_parent(
                    k,
                    final_id[h],
                    "hub-repo-overlap",
                    f"hub {h} mentions/lists it and covers repos {sorted(repos_of[k] & repos_of[h])}",
                    "medium",
                )

    def ancestors(k: str) -> list[str]:
        """Page ids from k's parent up to its root (inclusive)."""
        chain: list[str] = []
        cur = parent.get(k)
        while cur and cur not in chain and len(chain) < 30:
            chain.append(cur)
            nxt = next((kk for kk, v in final_id.items() if v == cur), None)
            cur = parent.get(nxt) if nxt else None
        return chain

    # pass 2: everything else (Decision, Event, Proposal, Reference)
    for k in all_keys:
        if k in parent or k in rule:
            continue
        t = pages[k]
        fid = final_id[k]
        repo_hint: list[str] = []
        for h in [*t.get("fm_hubs", []), *t.get("fm_parent", [])]:
            pid = resolve_key(h)
            tgt = target_for(h)
            if (
                pid
                and pid != fid
                and (pid in root_by_id or (tgt and cls_of[tgt["key"]] in STRUCTURAL))
            ):
                set_parent(k, pid, "fm-hub", f"frontmatter hub: {h}", "high")
                break
            if h.startswith("leonardo-"):
                repo_hint.append(h)
        if k in parent:
            continue
        # the id names its subject (longest structural key contained in the page key)
        named = [
            s
            for s in structural_keys
            if s != k
            and len(s) >= 6
            and s not in UMBRELLA
            and (k.startswith(s) or f"-{s}-" in f"-{k}-")
        ]
        if named:
            s = max(named, key=len)
            set_parent(
                k, final_id[s], "key-contains-subject", f"id contains '{s}'", "medium"
            )
            continue
        # most-mentioned structural pages; ties resolve to their lowest common ancestor
        counts: Counter[str] = Counter()
        for i, n in (t["mentions"].get("id_counts") or {}).items():
            tgt = target_for(i)
            if (
                tgt
                and cls_of.get(tgt["key"]) in STRUCTURAL
                and tgt["key"] not in UMBRELLA
            ) and tgt["key"] != k:
                counts[tgt["key"]] += n
        if counts:
            ranked = counts.most_common()
            top_n = ranked[0][1]
            top = [m for m, n in ranked if n == top_n]
            summary = ", ".join(f"{m}×{n}" for m, n in ranked[:5])
            if len(top) == 1:
                second = ranked[1][1] if len(ranked) > 1 else 0
                conf = "medium" if top_n >= max(2, 2 * second) else "low"
                set_parent(
                    k, final_id[top[0]], "mention-dominant", f"mentions {summary}", conf
                )
                continue
            chains = [[final_id[m], *ancestors(m)] for m in top]
            common = [c for c in chains[0] if all(c in ch for ch in chains[1:])]
            set_parent(
                k,
                common[0] if common else final_id[min(top)],
                "mention-lca",
                f"tied mentions {summary}; lowest common ancestor",
                "low",
            )
            continue
        homes = [r for r in t["repos_home"] if r != "leonardo-internal"] + repo_hint
        match = sorted(
            (
                s
                for s in structural_keys
                if s not in UMBRELLA and repos_of[s] & set(homes)
            ),
            key=lambda s: (len(repos_of[s]), CLASS_ORDER[cls_of[s]], s),
        )
        if match:
            set_parent(
                k,
                final_id[match[0]],
                "repo-match",
                f"home repo {sorted(homes)}→{match[0]}",
                "low",
            )
            continue
        rid = next((repo_root[h] for h in homes if h in repo_root), None)
        if rid:
            set_parent(
                k,
                rid,
                "repo-root",
                f"home repo {sorted(homes)}→{rid.split(':')[1]}",
                "low",
            )
            continue
        set_parent(
            k,
            "hub:data-delivery",
            "fallback-root",
            "no hub, mention or repo evidence",
            "low",
        )

    # ---- cycles
    id_to_key = {v: k for k, v in final_id.items()}
    for k in sorted(parent):
        seen = []
        cur = k
        while cur in parent and parent[cur] not in root_by_id:
            seen.append(cur)
            nxt = id_to_key.get(parent[cur])
            if nxt is None or nxt in seen or len(seen) > 25:
                rid, _, e = best_root(k)
                set_parent(
                    k, rid, "cycle-broken", f"parent chain loops via {nxt}; {e}", "low"
                )
                break
            cur = nxt

    # ---- decision grounding + owners + manifest rows
    event_keys = {k for k, c in cls_of.items() if c == "Event"}
    event_mentions: dict[str, list[str]] = defaultdict(list)
    for ek in sorted(event_keys):
        for i in pages[ek]["mentions"]["ids"]:
            event_mentions[i].append(ek)

    rows: list[dict[str, Any]] = []
    people_needed: Counter[str] = Counter()
    person_ids = {final_id[k] for k, c in cls_of.items() if c == "Person"}
    dangling: list[tuple[str, str, str]] = []
    for k in sorted(pages):
        t = pages[k]
        cls = cls_of[k]
        fid = final_id[k]
        b = built[k]
        props = {kk: vv for kk, vv in b.items() if not kk.startswith("_")}
        props["id"] = fid
        if fid in root_by_id:  # a corpus page absorbed by a root becomes that Hub
            cls = "Hub"
            props["type"] = "Hub"
        reports = list(b["_reports"])
        # relation targets that did not resolve are dropped from the page and reported
        for rel in ("isAbout", "supersedes"):
            vals = as_list(props.get(rel))
            good = [v for v in vals if not v.startswith("unresolved:") and v != fid]
            for v in vals:
                if v.startswith("unresolved:"):
                    dangling.append((k, rel, v.split(":", 1)[1]))
            if good:
                props[rel] = list(dict.fromkeys(good))
            else:
                props.pop(rel, None)
        sb = props.get("supersededBy")
        if isinstance(sb, str) and sb.startswith("unresolved:"):
            dangling.append((k, "supersededBy", sb.split(":", 1)[1]))
            props.pop("supersededBy")
        # also-hubs → isAbout (the parent is the one isPartOf)
        pid = parent.get(k)
        extra_hubs = [
            resolve_key(h)
            for h in [*t.get("fm_hubs", [])]
            if resolve_key(h) and resolve_key(h) not in (pid, fid)
        ]
        if extra_hubs:
            props["isAbout"] = list(
                dict.fromkeys(as_list(props.get("isAbout")) + extra_hubs)
            )
        if pid:
            props["isPartOf"] = pid
        else:
            props.pop("isPartOf", None)

        owner_defaulted = False
        if cls in OWNER_REQUIRED and not props.get("owner"):
            props["owner"] = default_owner
            owner_defaulted = True
        if props.get("owner"):
            people_needed[props["owner"]] += 1

        gate: dict[str, Any] = {"owner_defaulted": owner_defaulted}
        if cls == "Decision":
            about_events = [
                a
                for a in as_list(props.get("isAbout"))
                if id_to_key.get(a) in event_keys
            ]
            refs = as_list(props.get("externalRefs"))
            if about_events:
                gate["decision_grounding"] = "isAbout-event"
            elif event_mentions.get(k):
                ev_id = final_id[event_mentions[k][0]]
                props["isAbout"] = list(
                    dict.fromkeys(as_list(props.get("isAbout")) + [ev_id])
                )
                gate["decision_grounding"] = "event-mentions-decision"
            elif refs:
                gate["decision_grounding"] = "externalRefs"
            else:
                gate["decision_grounding"] = "UNMET"
        if cls == "Task":
            gate["task"] = "needs monday ref"

        inferred = rule.get(k, "") not in (
            "override",
            "fm-parent",
            "fm-hub",
            "seed-root",
            "person-in-general",
        )
        rows.append(
            {
                "key": k,
                "id": fid,
                "class": cls,
                "title": props.get("title") or t["title"],
                "space": "general" if cls == "Person" else org.get("space", "data-lab"),
                "parent": pid,
                "parent_rule": rule.get(k),
                "parent_evidence": evidence.get(k),
                "parent_inferred": inferred,
                "confidence": confidence.get(k, "high"),
                "props": props,
                "class_rule": t["class_rule"],
                "class_conflict": t["class_conflict"],
                "members": t["members"],
                "sections": t["sections"],
                "git_paths": b["_git_paths"],
                "body_sections": b["_body_sections"],
                "box_refs_needed": b["_box_refs_needed"],
                "unresolved_skills": b["_unresolved_skills"],
                "similar_to": t["similar_to"],
                "split_candidates": t["split_candidates"],
                "gates": gate,
                "reports": reports,
                "absorbed_key": k if k in absorbed else None,
            }
        )

    # ---- roots (seeded; merge the absorbed target's content when present)
    row_by_id = {r["id"]: r for r in rows}
    for r in roots:
        links = [repo_link(x, repo_urls.get(x)) for x in r.get("repos") or []]
        links += [skill_urls[s] for s in r.get("skills") or [] if s in skill_urls]
        links = [x for x in links if x]
        existing = row_by_id.get(r["id"])
        if existing:
            existing["props"]["externalRefs"] = list(
                dict.fromkeys(as_list(existing["props"].get("externalRefs")) + links)
            )
            existing["props"].setdefault("owner", default_owner)
            old_title = existing["props"].get("title")
            if old_title and old_title != r["title"]:
                existing["props"]["altLabel"] = list(
                    dict.fromkeys(
                        as_list(existing["props"].get("altLabel")) + [old_title]
                    )
                )
            existing["props"]["title"] = r["title"]
            existing["title"] = r["title"]
            existing["root_text"] = {
                "what_goes_here": r["what_goes_here"],
                "what_does_not": r["what_does_not"],
            }
            existing["parent_rule"] = "seed-root"
            continue
        absorbed_targets = [
            k for k, rid in absorbed.items() if rid == r["id"] and k in pages
        ]
        members = [m for k in absorbed_targets for m in pages[k]["members"]]
        sections = [s for k in absorbed_targets for s in pages[k]["sections"]]
        legacy = [f"page:{k}" for k in absorbed_targets]
        rows.append(
            {
                "key": norm_key(r["id"]),
                "id": r["id"],
                "class": "Hub",
                "title": r["title"],
                "space": org.get("space", "data-lab"),
                "parent": None,
                "parent_rule": "seed-root",
                "parent_evidence": "provisional root (plan §4)",
                "parent_inferred": False,
                "confidence": "high",
                "props": {
                    "id": r["id"],
                    "type": "Hub",
                    "title": r["title"],
                    "owner": default_owner,
                    "externalRefs": links,
                    **({"altLabel": legacy} if legacy else {}),
                },
                "class_rule": "seed",
                "class_conflict": [],
                "members": members,
                "sections": sections,
                "git_paths": sorted({m["path"] for m in members}),
                "body_sections": [],
                "box_refs_needed": [],
                "unresolved_skills": [
                    s for s in r.get("skills") or [] if s not in skill_urls
                ],
                "similar_to": [],
                "split_candidates": [],
                "gates": {"owner_defaulted": True},
                "reports": [],
                "absorbed_key": None,
                "root_text": {
                    "what_goes_here": r["what_goes_here"],
                    "what_does_not": r["what_does_not"],
                },
                "absorbs": absorbed_targets,
            }
        )

    # ---- repo links for fold targets (repos nobody else links)
    linked_repos = {
        repo
        for row in rows
        for u in as_list(row["props"].get("externalRefs"))
        for repo in [u.rstrip("/").rsplit("/", 1)[-1]]
        if "github.com" in u and "/blob/" not in u
    }
    unlinked = sorted(
        {t["key"] for t in folds if t["key"] not in linked_repos}
        | {repo for t in folds for repo in t["repos"] if repo not in linked_repos}
    )

    n = write_jsonl(MANIFEST, sorted(rows, key=lambda r: (r["parent"] or "", r["id"])))
    write_proposal(
        rows=rows,
        roots=roots,
        folds=folds,
        unlinked=unlinked,
        dangling=dangling,
        people_needed=people_needed,
        person_ids=person_ids,
        org=org,
        targets=targets,
    )

    c = Counter(r["parent_rule"] for r in rows)
    roots_n = sum(1 for r in rows if not r["parent"] and r["class"] == "Hub")
    print(f"hierarchy: {n} manifest rows → {MANIFEST}")
    print(f"  roots (Hub, no parent): {roots_n}: {', '.join(r['id'] for r in roots)}")
    print(f"  parent_rule: {dict(c.most_common())}")
    print(
        f"  inferred parents: {sum(1 for r in rows if r['parent_inferred'])}; "
        f"low-confidence: {sum(1 for r in rows if r['confidence'] == 'low')}"
    )
    print(
        f"  decisions failing grounding: "
        f"{sum(1 for r in rows if r['gates'].get('decision_grounding') == 'UNMET')}; "
        f"owner defaulted: {sum(1 for r in rows if r['gates'].get('owner_defaulted'))}"
    )
    print(f"  proposal → {TREE_PROPOSAL}; organization → {ORG_YAML}")
    return 0


def is_descendant(
    maybe_child_id: str,
    ancestor_id: str,
    parent: dict[str, str],
    final_id: dict[str, str],
) -> bool:
    """True if `ancestor_id` is already on the parent chain of `maybe_child_id`."""
    id_to_key = {v: k for k, v in final_id.items()}
    cur = maybe_child_id
    for _ in range(30):
        if cur == ancestor_id:
            return True
        k = id_to_key.get(cur)
        if k is None or k not in parent:
            return False
        cur = parent[k]
    return True


_SUBJECTS_BY_PATH: dict[str, dict[str, Any]] = {}


def read_member_rows(t: dict[str, Any]) -> list[dict[str, Any]]:
    """Subject rows for the real (non-stub) page members of a target."""
    if not _SUBJECTS_BY_PATH:
        _SUBJECTS_BY_PATH.update({r["path"]: r for r in read_jsonl(SUBJECTS)})
    paths = [m["path"] for m in t["members"] if m["role"] in ("canonical", "merge")]
    if not paths:
        paths = [m["path"] for m in t["members"] if m["role"] == "routing-stub"]
    return [_SUBJECTS_BY_PATH[p] for p in paths]


def write_proposal(
    *,
    rows: list[dict[str, Any]],
    roots: list[dict[str, Any]],
    folds: list[dict[str, Any]],
    unlinked: list[str],
    dangling: list[tuple[str, str, str]],
    people_needed: Counter[str],
    person_ids: set[str],
    org: dict[str, Any],
    targets: list[dict[str, Any]],
) -> None:
    by_id = {r["id"]: r for r in rows}
    children: dict[str | None, list[dict[str, Any]]] = defaultdict(list)
    for r in rows:
        children[r["parent"]].append(r)
    for v in children.values():
        v.sort(key=lambda r: (CLASS_ORDER[r["class"]], r["id"]))

    L: list[str] = []
    classes = Counter(r["class"] for r in rows)
    inferred = [r for r in rows if r["parent_inferred"]]
    L += [
        "# Tree proposal (Package 3, stage C)",
        "",
        "Generated by `deploy/reingest/hierarchy.py` from `out/targets.jsonl`. **Proposal only:**",
        "nothing has been written to the wiki. `parent_rule` and evidence live only in",
        "`out/manifest.jsonl`; they are never stored on a page.",
        "",
        "Gate: review section 1 first (inferred parents), then 2-7. Accepted choices go into",
        "`deploy/organization.yaml` under `overrides` and `inferred_parents_accepted: true`.",
        "",
        "## Metrics",
        "",
        f"- Target pages: {len(rows)} ({', '.join(f'{c} {n}' for c, n in sorted(classes.items(), key=lambda kv: CLASS_ORDER[kv[0]]))})",
        f"- Roots (Hub without parent): {sum(1 for r in rows if not r['parent'] and r['class'] == 'Hub')}",
        (
            f"- Inferred parents (need a human look): {len(inferred)}; "
            f"of which low confidence: {sum(1 for r in inferred if r['confidence'] == 'low')}"
        ),
        f"- Explicit parents (frontmatter / override / seed): {len(rows) - len(inferred)}",
        f"- Merges (target drawn from ≥2 files): {sum(1 for t in targets if t['merge'])}",
        f"- Routing stubs collapsed into canonical pages: {sum(len(t['routing_stubs']) for t in targets)}",
        f"- `# Moved` redirect stubs folded into altLabel: {sum(len(t['redirect_stubs']) for t in targets)}",
        f"- Repo pages folded into github links: {len(folds) + sum(1 for t in targets if any(m['role'] == 'repo-page-fold' for m in t['members']))}",
        "",
        "## Roots (provisional, accepted from plan §4)",
        "",
        "| Root | Absorbs corpus pages | Repos linked | Skills linked | Direct children |",
        "|------|----------------------|--------------|---------------|-----------------|",
    ]
    for r in roots:
        kids = children.get(r["id"], [])
        L.append(
            f"| `{r['id']}` {r['title']} | {', '.join(r.get('absorbs') or []) or '-'} | "
            f"{len(r.get('repos') or [])} | {len(r.get('skills') or [])} | {len(kids)} |"
        )
    L += [
        "",
        "Each root carries a *what goes here / what does not* paragraph (see organization.yaml).",
        "",
    ]

    # 1 inferred
    L += [
        "## 1. Inferred parents (review first)",
        "",
        "Low confidence first. `rule` is the `parent_rule` stored in the manifest.",
        "",
        "| Confidence | Page | Class | Proposed parent | Rule | Evidence |",
        "|------------|------|-------|-----------------|------|----------|",
    ]
    conf_order = {"low": 0, "medium": 1, "high": 2}
    for r in sorted(
        inferred, key=lambda r: (conf_order[r["confidence"]], r["parent_rule"], r["id"])
    ):
        L.append(
            f"| {r['confidence']} | `{r['id']}` | {r['class']} | `{r['parent']}` | "
            f"{r['parent_rule']} | {(r['parent_evidence'] or '')[:110]} |"
        )

    # 2 classes
    L += ["", "## 2. Class choices to confirm", ""]
    L.append(
        "Heuristics (see `ontology_map.py`): overrides go in `organization.yaml` `classes`."
    )
    L.append("")
    for cls in ("Hub", "Programme", "Service"):
        ks = sorted(
            r["id"]
            for r in rows
            if r["class"] == cls and r["parent_rule"] != "seed-root"
        )
        L.append(f"- **{cls}** ({len(ks)}): " + ", ".join(f"`{k}`" for k in ks))
    conflicts = [r for r in rows if r["class_conflict"]]
    if conflicts:
        L += ["", "Pages whose files disagree on class (schema order wins):", ""]
        for r in conflicts:
            L.append(f"- `{r['id']}`: {r['class_conflict']} → {r['class']}")
    umb = [r for r in rows if norm_key(r["id"]) in UMBRELLA]
    for r in umb:
        L.append(
            f"- **Umbrella hub `{r['id']}`** is the pre-v4 root; it sits under "
            f"`{r['parent']}` for now. Decide: keep, demote to Reference, or merge into the roots."
        )
    L += [
        "- `data-platforms` (Hub) overlaps the root `hub:platforms-and-infrastructure`: merge candidate.",
        (
            "- Labs (`*-lab`, strategy, research) are Programmes under `hub:data-delivery` until the "
            "General organization tree exists (they become Teams there)."
        ),
        "",
    ]

    # 3 merges
    L += ["## 3. Merges (one target, several files)", ""]
    for t in sorted(targets, key=lambda t: t["key"]):
        if t["merge"]:
            real = [
                m["path"] for m in t["members"] if m["role"] in ("canonical", "merge")
            ]
            L.append(f"- `{t['id']}` ← " + "; ".join(f"`{p}`" for p in real))
    L += ["", "## 4. Folds", ""]
    L.append(
        "- Routing stubs (`wiki_lobe`) collapsed into the canonical lobe page: "
        + (", ".join(f"`{t['key']}`" for t in targets if t["routing_stubs"]) or "none")
    )
    L.append(
        "- `# Moved` stubs → altLabel on: "
        + (
            ", ".join(
                f"`{t['key']}` ← {', '.join(path_stem(p) for p in t['redirect_stubs'])}"
                for t in targets
                if t["redirect_stubs"]
            )
            or "none"
        )
    )
    L.append(
        "- Repo pages (README compiles) replaced by github links: "
        + ", ".join(sorted({t["key"] for t in folds}))
    )
    if unlinked:
        L.append(
            f"- Repos with no hub linking them (add to a root's `repos`): {', '.join(unlinked)}"
        )

    # 5 gates
    L += ["", "## 5. Gate items", ""]
    unmet = [r for r in rows if r["gates"].get("decision_grounding") == "UNMET"]
    L.append(
        f"- Decisions failing grounding (need `isAbout` an Event, or one external reference): {len(unmet)}"
    )
    for r in unmet[:60]:
        L.append(f"  - `{r['id']}`")
    if len(unmet) > 60:
        L.append(
            f"  - … {len(unmet) - 60} more in manifest `gates.decision_grounding == UNMET`"
        )
    defaulted = [r for r in rows if r["gates"].get("owner_defaulted")]
    legacy = [
        r for r in rows if any(m["path"].endswith("/wiki/log.md") for m in r["members"])
    ]
    for r in legacy:
        L.append(
            f"- `{r['id']}` is the legacy frozen `wiki/log.md` (type: log → Event by TYPE_MAP). "
            "New events are log JSON files; consider `overrides.drops: [log]`."
        )
    L.append(
        f"- Owner defaulted to `{org.get('default_owner')}` (required class, none in source): {len(defaulted)}"
    )
    needed = sorted(o for o in people_needed if o not in person_ids)
    L.append(
        "- Owners with no Person page yet (create or map): "
        + (", ".join(f"`{o}`" for o in needed) or "none")
    )
    L.append(
        "- Person pages (`space: general`): "
        + (", ".join(f"`{p}`" for p in sorted(person_ids)) or "none")
        + ". They need a parent in the General organization tree (idea, not built)."
    )

    # 6 box
    boxes = [(r["id"], b) for r in rows for b in r["box_refs_needed"]]
    L += ["", "## 6. `box-ref-needed`", ""]
    if boxes:
        L.append(
            "Box paths found in frontmatter. Written as `box · … · unknown` until a human resolves file id / etag:"
        )
        for i, b in boxes:
            L.append(f"- `{i}`: `{b}`")
    else:
        L.append(
            "No Box path in frontmatter (nothing written to `externalRefs` automatically)."
        )
    body_box = [
        (t["id"], b)
        for t in targets
        if t.get("id")
        for b in t["mentions"].get("box", [])
    ]
    if body_box:
        L += [
            "",
            "Box paths named in page bodies. A human decides which become `box ·` references:",
            "",
        ]
        for i, b in sorted(body_box):
            L.append(f"- `{i}`: `{b[:140]}`")

    # 7 duplicates, dangling
    L += ["", "## 7. Near-duplicate ids and dangling references", ""]
    seen_pairs: set[tuple[str, str]] = set()
    for r in rows:
        for o in r["similar_to"]:
            pair = tuple(sorted((r["key"], o)))
            if pair not in seen_pairs:
                seen_pairs.add(pair)
    for a, b in sorted(seen_pairs):
        L.append(
            f"- `{a}` ~ `{b}`: confirm they are different subjects (similarity is id/title only; TEI not run)"
        )
    if dangling:
        L += [
            "",
            "Relations dropped because the target is not a page (kept in the file, not on the page):",
            "",
        ]
        agg: dict[str, list[str]] = defaultdict(list)
        for k, rel, tgt in dangling:
            agg[tgt].append(k)
        for tgt, ks in sorted(agg.items(), key=lambda kv: -len(kv[1]))[:40]:
            L.append(f"- `[[{tgt}]]` ← {len(ks)} page(s), e.g. `{ks[0]}`")

    # outline
    L += [
        "",
        "## 8. Outline (all pages)",
        "",
        "`Class id (rule)`; leaves are grouped under their parent.",
        "",
    ]

    def walk(node_id: str, depth: int) -> None:
        r = by_id[node_id]
        kids = children.get(node_id, [])
        L.append(
            f"{'  ' * depth}- **{r['class']}** `{r['id']}` {r['title']!r} ({r['parent_rule']})"
        )
        for k in kids:
            walk(k["id"], depth + 1)

    for r in roots:
        walk(r["id"], 0)
    orphan = [
        r
        for r in rows
        if r["parent"] is None and r["id"] not in {x["id"] for x in roots}
    ]
    if orphan:
        L += ["", "Without parent (not in a root): "]
        L += [f"- `{r['id']}` ({r['class']}, {r['parent_rule']})" for r in orphan]
    L.append("")
    TREE_PROPOSAL.write_text("\n".join(L), encoding="utf-8")


def path_stem(p: str) -> str:
    return p.rsplit("/", 1)[-1].removesuffix(".md")


if __name__ == "__main__":
    raise SystemExit(main())
