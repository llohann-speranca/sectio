"""Map federated wiki frontmatter onto the Sectio schema (Package 2 Sprint 1).

Pure functions + data; used by ingest-federated-wiki.py.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Any

TYPE_MAP: dict[str, str] = {
    "project": "KnowledgeConcept",
    "concept": "KnowledgeConcept",
    "idea": "KnowledgeConcept",
    "note": "KnowledgeConcept",
    "tree": "KnowledgeConcept",
    "decision": "Determination",
    "contribution": "Event",
    "log": "Event",
    "index": "OrderedCollection",
    "skill-map": "OrderedCollection",
    "source": "SourceDocument",  # may be overridden to Event
    "entity": "KnowledgeConcept",  # refined by caller
}

SKIP_TYPES = {"alias", "day", "hot"}

STATUS_END = {"Completed", "done", "archived", "Archived", "Done"}

PERSON_NAME_TO_ID = {
    "Llohann Dallagnol Speranca": "person:llohann",
    "Llohann": "person:llohann",
}


@dataclass
class MapResult:
    props: dict[str, Any] = field(default_factory=dict)
    body_sections: list[str] = field(default_factory=list)
    reports: list[str] = field(default_factory=list)
    skip: bool = False
    skip_reason: str = ""


def sectio_id(prefix: str, stem: str) -> str:
    stem = re.sub(r"[^A-Za-z0-9_./:-]+", "-", stem).strip("-")
    return f"{prefix}:{stem}"


def map_type(fm: dict[str, Any], *, entity_hint: str | None = None) -> tuple[str | None, list[str]]:
    reports: list[str] = []
    t = str(fm.get("type") or "").strip()
    if t in SKIP_TYPES:
        return None, [f"skip type={t}"]
    if t == "entity":
        if entity_hint == "person":
            return "Person", reports
        if entity_hint == "system":
            return "System", reports
        return "KnowledgeConcept", reports
    if t == "source":
        # Default SourceDocument; meeting/mail notes become Event at call site.
        return "SourceDocument", reports
    if t in TYPE_MAP:
        return TYPE_MAP[t], reports
    if not t:
        return "KnowledgeConcept", ["missing type → KnowledgeConcept"]
    reports.append(f"unmapped type={t}")
    return "KnowledgeConcept", reports


def map_owner(raw: Any) -> tuple[str | None, list[str]]:
    reports: list[str] = []
    if raw is None:
        return None, reports
    s = str(raw).strip()
    if not s or s.lower() == "unknown":
        return None, reports
    if " / " in s:
        reports.append(f"owner multi-valued; took first: {s}")
        s = s.split(" / ", 1)[0].strip()
    if s in PERSON_NAME_TO_ID:
        return PERSON_NAME_TO_ID[s], reports
    slug = re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")
    return f"person:{slug}", reports


def monday_item_urls(board: Any, items: Any) -> tuple[list[str], list[str]]:
    reports: list[str] = []
    urls: list[str] = []
    board_s = str(board or "").strip()
    item_list: list[str] = []
    if isinstance(items, list):
        item_list = [str(x).strip() for x in items if str(x).strip()]
    elif items:
        item_list = [str(items).strip()]
    if not item_list:
        return [], reports
    for item in item_list:
        if item.startswith("http"):
            urls.append(item)
            continue
        if not board_s:
            reports.append(f"monday item {item} missing board")
            continue
        urls.append(
            f"https://leonardo-centre.monday.com/boards/{board_s}/pulses/{item}"
        )
    return urls, reports


def as_list(val: Any) -> list[str]:
    if val is None:
        return []
    if isinstance(val, list):
        return [str(x).strip() for x in val if str(x).strip()]
    s = str(val).strip()
    return [s] if s else []


def map_frontmatter(
    fm: dict[str, Any],
    *,
    repo: str,
    stem: str,
    source_path: str,
    entity_hint: str | None = None,
    source_as_event: bool = False,
) -> MapResult:
    out = MapResult()
    t = str(fm.get("type") or "").strip()
    if t in SKIP_TYPES or fm.get("canonical"):
        out.skip = True
        out.skip_reason = "alias/day/hot/canonical"
        return out

    typ, treports = map_type(fm, entity_hint=entity_hint)
    out.reports.extend(treports)
    if source_as_event and typ == "SourceDocument":
        typ = "Event"
        out.reports.append("source → Event (meeting/mail)")
    if typ is None:
        out.skip = True
        out.skip_reason = "skip type"
        return out

    prefix = {
        "Determination": "determination",
        "Person": "person",
        "System": "system",
        "Event": "event",
        "SourceDocument": "source",
        "OrderedCollection": "collection",
        "Project": "project",
        "Task": "task",
        "Agreement": "agreement",
        "Conflict": "conflict",
    }.get(typ, "hub" if t == "project" else "page")

    fid = str(fm.get("id") or stem)
    out.props["id"] = sectio_id(prefix, fid)
    out.props["type"] = typ
    if fm.get("title"):
        out.props["title"] = str(fm["title"])

    # Structure
    hub = fm.get("hub") or fm.get("parent")
    if hub:
        out.props["isPartOf"] = sectio_id("hub", str(hub))
    hubs = as_list(fm.get("hubs")) + as_list(fm.get("also_hub"))
    if hubs:
        if "isPartOf" not in out.props:
            out.props["isPartOf"] = sectio_id("hub", hubs[0])
            hubs = hubs[1:]
        about = as_list(out.props.get("isAbout"))
        about.extend(sectio_id("hub", h) for h in hubs)
        out.props["isAbout"] = about

    repos = as_list(fm.get("repos")) + as_list(fm.get("repo"))
    if repos:
        about = as_list(out.props.get("isAbout"))
        about.extend(sectio_id("system", r) for r in repos)
        out.props["isAbout"] = list(dict.fromkeys(about))

    tree = fm.get("tree")
    if tree:
        about = as_list(out.props.get("isAbout"))
        if str(tree) == "both":
            about.extend(
                [
                    sectio_id("tree", "data-delivery"),
                    sectio_id("tree", "labs-discovery"),
                ]
            )
        else:
            about.append(sectio_id("tree", str(tree)))
        out.props["isAbout"] = list(dict.fromkeys(about))

    # depends_on → isAbout
    for dep in as_list(fm.get("depends_on")):
        about = as_list(out.props.get("isAbout"))
        about.append(sectio_id("hub", dep) if ":" not in dep else dep)
        out.props["isAbout"] = list(dict.fromkeys(about))

    for rel in as_list(fm.get("related")):
        if "/" in rel or rel.endswith(".md") or rel.endswith(".json"):
            sources = as_list(out.props.get("sources"))
            sources.append(rel)
            out.props["sources"] = sources
        else:
            about = as_list(out.props.get("isAbout"))
            about.append(sectio_id("page", rel) if ":" not in rel else rel)
            out.props["isAbout"] = list(dict.fromkeys(about))

    # Dates / status
    date = fm.get("date") or fm.get("created")
    if date and re.match(r"^\d{4}-\d{2}-\d{2}", str(date)):
        out.props["actualStartDate"] = str(date)[:10]
        if typ == "Determination":
            out.props["decidedOn"] = str(date)[:10]
    for end_key in ("archived", "frozen"):
        if fm.get(end_key) and re.match(r"^\d{4}-\d{2}-\d{2}", str(fm[end_key])):
            out.props["actualEndDate"] = str(fm[end_key])[:10]
    status = fm.get("status")
    if status in STATUS_END and "actualEndDate" not in out.props:
        out.props["actualEndDate"] = out.props.get("actualStartDate") or "2026-12-01"
    elif status and status not in ("In Progress", "active", "Not Started", "Planning"):
        out.body_sections.append(f"Status (legacy): {status}")

    # Supersession
    if fm.get("supersedes"):
        val = fm["supersedes"]
        if isinstance(val, list):
            out.props["supersedes"] = [
                sectio_id("page", str(x)) if ":" not in str(x) else str(x) for x in val
            ]
        elif val:
            out.props["supersedes"] = (
                sectio_id("page", str(val)) if ":" not in str(val) else str(val)
            )
    for key in ("superseded_by", "promoted_to"):
        if fm.get(key):
            v = str(fm[key])
            out.props["supersededBy"] = sectio_id("page", v) if ":" not in v else v

    owner, orep = map_owner(fm.get("owner") or fm.get("decided_by"))
    out.reports.extend(orep)
    if owner:
        out.props["owner"] = owner

    # sources
    sources = as_list(out.props.get("sources"))
    sources.append(source_path)
    for key in (
        "source_id",
        "source",
        "sources",
        "raw",
        "origin",
        "mail_thread",
        "ref",
        "from_chat",
        "attachment",
        "slides",
    ):
        for item in as_list(fm.get(key)):
            sources.append(item)
    out.props["sources"] = list(dict.fromkeys(sources))

    if typ == "SourceDocument" and not fm.get("scope"):
        # outside material default
        if any("http" in s or "vendor" in s.lower() for s in sources):
            out.props["scope"] = "learned"

    # mondayItem
    urls, mrep = monday_item_urls(fm.get("monday_board"), fm.get("monday_items"))
    out.reports.extend(mrep)
    if urls:
        out.props["mondayItem"] = urls

    aliases = as_list(fm.get("aliases")) + as_list(fm.get("formerly"))
    if aliases:
        out.props["altLabel"] = aliases

    # Body sections for operational keys
    if fm.get("agent_ready"):
        out.body_sections.append(f"Agent policy: `{fm['agent_ready']}`")
    if fm.get("definition_of_done"):
        out.body_sections.append(f"## Definition of done\n\n{fm['definition_of_done']}")
    if fm.get("intention"):
        out.body_sections.append(f"Intention: {fm['intention']}")
    skills = as_list(fm.get("skills_local")) + as_list(fm.get("skill"))
    if skills:
        out.body_sections.append("Skills: " + ", ".join(f"`{s}`" for s in skills))
    for key in ("audience", "notes", "annotation_method"):
        if fm.get(key):
            out.body_sections.append(f"{key}: {fm[key]}")

    # Lobe pages without hub → isPartOf system:repo
    if "isPartOf" not in out.props and repo:
        # Only for pages that live under a lobe and aren't cortex hubs
        if t not in ("project",) and repo != "leonardo-internal":
            out.props["isPartOf"] = sectio_id("system", repo)

    return out


def repo_system_page(repo: str, remote_url: str | None = None) -> dict[str, Any]:
    props: dict[str, Any] = {
        "id": sectio_id("system", repo),
        "type": "System",
        "title": repo,
        "isPartOf": "hub:leonardo-codebase",
        "sources": [remote_url or f"git:{repo}"],
    }
    return props
