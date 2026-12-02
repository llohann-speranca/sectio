"""Map federated wiki frontmatter onto the Leonardo v4 classes (Package 3).

Pure functions + data; used by ingest-federated-wiki.py and deploy/reingest/*.

v4 classes (first match wins in schema.yaml): Event, Decision, Person, Team, Task,
Project, Programme, Service, Hub, Proposal, Reference.

Rules of this module:
- ``externalRefs`` replaces ``mondayItem`` and ``sources``. Monday URLs, GitHub repo
  and skill links, Box files and other URLs go there.
- Git paths are never stored on the page. They are returned in ``MapResult.git_paths``
  so the caller can put them in the write log / manifest.
- There are no Source, System or Repository pages. A repo is a github link on the
  Hub / Project / Programme / Service that uses it.
"""

from __future__ import annotations

import re
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any

# --------------------------------------------------------------------------- classes

CLASSES = (
    "Event",
    "Decision",
    "Person",
    "Team",
    "Task",
    "Project",
    "Programme",
    "Service",
    "Hub",
    "Proposal",
    "Reference",
)
CLASS_ORDER = {c: i for i, c in enumerate(CLASSES)}  # schema order: first match wins
ID_PREFIX = {c: c.lower() for c in CLASSES}

# Classes that carry repo / skill links (a repo is a link on a page that needs it).
LINK_HOLDERS = {"Hub", "Project", "Programme", "Service"}
# Classes where owner is required by the writer (schema.yaml owner_required).
OWNER_REQUIRED = {"Decision", "Task", "Project", "Programme", "Service", "Hub"}

# Old (pre-v4) class names accepted on input; mirrors schema.yaml `legacy_types`.
LEGACY_TYPES = {
    "KnowledgeConcept": "Reference",
    "System": "Service",
    "Determination": "Decision",
    "Agreement": "Decision",
    "SourceDocument": "Reference",
    "Conflict": "Reference",
    "OrderedCollection": "Reference",
}

# Federated `type:` frontmatter -> v4 class. A few are refined by classify_project /
# classify_entity (project -> Hub|Programme|Service|Project, entity -> Person|Service|
# Reference) and by map_type (source -> Event when meeting/mail).
TYPE_MAP: dict[str, str] = {
    "project": "Project",
    "concept": "Reference",
    "decision": "Decision",
    "contribution": "Event",
    "log": "Event",
    "idea": "Proposal",
    "plan": "Proposal",
    "note": "Reference",
    "tree": "Reference",
    "source": "Reference",  # SourceDocument -> Reference; Event if meeting/mail
    "entity": "Service",  # refined: Person | Service | Reference
    "skill": "Reference",
}

# Retired catalogs / session files: no page. index and skill-map are replaced by the
# isPartOf tree (the OrderedCollection class is retired).
SKIP_TYPES = {"alias", "day", "hot", "index", "skill-map"}

STATUS_END = {"Completed", "done", "archived", "Archived", "Done"}

PERSON_NAME_TO_ID = {
    "Llohann Dallagnol Speranca": "person:llohann",
    "Llohann": "person:llohann",
}

PERSON_STEMS = {"llohann", "lian", "lisa"}  # people and the two agents
REFERENCE_ENTITY_STEMS = {"monday-account"}  # an account record, looked up

# Project-page heuristics. Heuristic by design: a human reviews them at the gate and
# overrides through deploy/organization.yaml `overrides.classes`.
ROUTING_HUB_IDS = {"data-lab", "data-platforms", "ai-automation"}
SERVICE_IDS = {
    "retriever",
    "davinci",
    "embeddings",
    "caddy",
    "help-desk",
    "annotation-platform",
    "dynamic-dashboard",
    "static-dashboard",
    "leonardo-wiki",
    "tbl-platform",
    "cybersecurity",
    "data-requests",
    "leonardo-nodes",
}
# Strategy 2030 and research collaborations are Projects under hub:strategy.
PROGRAMME_IDS: set[str] = set()

KNOWN_ID_PREFIXES = set(ID_PREFIX.values()) | {
    "determination",
    "system",
    "source",
    "collection",
    "page",
    "tree",
    "agreement",
    "conflict",
}

# The origin remotes of the leonardo-* repos live under this org.
DEFAULT_GITHUB_ORG = "ImperialCollegeLondon"
MONDAY_TENANT = "leonardo-centre"

# A skill page keeps this path. It starts at the repo name, not a home directory.
SKILL_PATH_RE = re.compile(r"^leonardo-[\w.-]+/\.cursor/skills/.+/SKILL\.md$")
GIT_PATH_RE = re.compile(
    r"""^(
        (leonardo-[\w.-]+/)?wiki/ |
        raw/ | old/ | \.cursor/ | \.claude/ | deploy/ | docs/ | scripts/ |
        leonardo-[\w.-]+/ |
        [\w.-]+(/[\w.@-]+)+\.(md|json|py|ya?ml|txt|csv|parquet|pdf|docx|pptx|xlsx)$
    )""",
    re.VERBOSE,
)
URL_RE = re.compile(r"^https?://\S+$", re.IGNORECASE)
BOX_LIKE_RE = re.compile(
    r"(^box\s*·)|(app\.box\.com)|(box-mirror)|(\bBOX_DATA_PATH\b)|(^~?/?Box/)|"
    r"(^Leonardo Data/)|(^GOLDEN Dataset/)|(^Shared Data/)",
    re.IGNORECASE,
)


@dataclass
class MapResult:
    props: dict[str, Any] = field(default_factory=dict)
    body_sections: list[str] = field(default_factory=list)
    reports: list[str] = field(default_factory=list)
    skip: bool = False
    skip_reason: str = ""
    git_paths: list[str] = field(default_factory=list)  # never stored on the page
    legacy_id: str = ""  # pre-v4 id (becomes an altLabel so old ids resolve)
    alias_of: str = ""  # alias pages fold into their canonical target
    class_rule: str = ""  # how the class was chosen (reviewed at the gate)
    box_refs_needed: list[str] = field(default_factory=list)
    unresolved_skills: list[str] = field(default_factory=list)
    unresolved_repos: list[str] = field(default_factory=list)
    repos: list[str] = field(default_factory=list)  # repo names (links, not pages)


def sectio_id(prefix: str, stem: str) -> str:
    stem = re.sub(r"[^A-Za-z0-9_./:-]+", "-", stem).strip("-")
    return f"{prefix}:{stem}"


def v4_id(cls: str, stem: str) -> str:
    return sectio_id(ID_PREFIX[cls], stem)


def norm_key(value: str) -> str:
    """Normalised cluster key for an id / stem / alias (prefix and case dropped)."""
    v = str(value).strip().lower()
    if ":" in v:
        v = v.split(":", 1)[1]
    return re.sub(r"[^a-z0-9]+", "-", v).strip("-")


# --------------------------------------------------------------------- type mapping


SECTION_FOLDER_TITLES = frozenset(
    {
        "projects",
        "concepts",
        "decisions",
        "sources",
        "ideas",
        "notes",
        "days",
        "entities",
        "trees",
        "plans",
        "contributions",
    }
)


def is_section_folder(title: str | None, sectio_id: str | None = None) -> bool:
    """A wiki directory name with no Sectio id is a folder scaffold, not a page."""
    if (sectio_id or "").strip():
        return False
    return (title or "").strip().lower() in SECTION_FOLDER_TITLES


def choose_sidebar_parent(
    is_part_of: str | None,
    page_type: str | None,
    index: dict[str, str],
) -> tuple[str | None, bool]:
    """Parent page id from ``isPartOf``. Never a ``projects`` (or other section) page.

    Returns ``(parent_id, skip)``. ``skip`` means a non-hub whose parent is not
    in the space yet, so it must not be created under a directory folder.
    A hub with no resolved parent is ``(None, False)`` and may be a root.
    """
    parent_id = None
    if isinstance(is_part_of, str) and is_part_of.strip():
        key = is_part_of.strip()
        if key in index:
            parent_id = index[key]
        else:
            tail = key.split(":", 1)[-1]
            parent_id = next(
                (pid for sid, pid in index.items() if sid.split(":", 1)[-1] == tail),
                None,
            )
    if parent_id:
        return parent_id, False
    if (page_type or "") == "Hub":
        return None, False
    return None, True


def ingest_gate(props: dict) -> str | None:
    """Refuse a write the sidebar would show as an empty non-hub.

    ``EMPTY_PROPERTIES`` — no Sectio id. ``ROOT_NOT_HUB`` — not a Hub and no
    ``isPartOf``. The live writer uses the same rule on ``update_page``.
    """
    if not str(props.get("id") or "").strip():
        return "EMPTY_PROPERTIES"
    part = props.get("isPartOf")
    has_parent = isinstance(part, str) and bool(part.strip())
    if str(props.get("type") or "") != "Hub" and not has_parent:
        return "ROOT_NOT_HUB"
    return None


def sidebar_moves(
    current_parent: dict[str, str | None],
    wanted_parent: dict[str, str],
) -> list[tuple[str, str]]:
    """Pages to move so the sidebar matches ``isPartOf``.

    A move onto a missing page, onto itself, or onto a descendant is dropped.
    """
    parent: dict[str, str | None] = dict(current_parent)
    for page_id, dest in wanted_parent.items():
        if dest and dest != page_id:
            parent[page_id] = dest

    def ancestor_is(start: str, target: str) -> bool:
        seen: set[str] = set()
        cur = parent.get(start)
        while cur and cur not in seen:
            if cur == target:
                return True
            seen.add(cur)
            cur = parent.get(cur)
        return False

    moves: list[tuple[str, str]] = []
    for page_id, dest in wanted_parent.items():
        if not dest or dest == page_id:
            continue
        if current_parent.get(page_id) == dest:
            continue
        if ancestor_is(dest, page_id):
            continue
        moves.append((page_id, dest))
    return moves


def type_from_path(rel: str) -> str:
    """Infer the federated `type:` from the file location when frontmatter is missing."""
    parts = rel.replace("\\", "/").split("/")
    if "wiki" in parts:  # tolerate `repo/wiki/...` as well as `...` relative to wiki/
        parts = parts[parts.index("wiki") + 1 :]
    name = parts[-1]
    stem = name.rsplit(".", 1)[0]
    if len(parts) == 1:
        if name in ("AGENTS.md", "README.md"):
            return "process"
        return {
            "index": "index",
            "log": "log",
            "hot": "hot",
            "skills-map": "skill-map",
            "roadmap": "plan",
        }.get(stem, "note")
    return {
        "projects": "project",
        "decisions": "decision",
        "concepts": "concept",
        "contributions": "contribution",
        "ideas": "idea",
        "sources": "source",
        "entities": "entity",
        "plans": "plan",
        "trees": "tree",
        "notes": "note",
        "days": "day",
        "aliases": "alias",
    }.get(parts[0], "note")


def is_repo_page(fm: dict[str, Any], stem: str) -> bool:
    """`leonardo-<repo>.md` compiled from a README: replaced by a github link."""
    return bool(fm.get("readme")) and as_list(fm.get("repos")) == [stem]


def classify_project(
    fm: dict[str, Any], stem: str, *, hub_ids: set[str] | None = None
) -> tuple[str, str]:
    """Hub | Programme | Service | Project for a `type: project` page, plus the rule."""
    key = norm_key(str(fm.get("id") or stem))
    if key in ROUTING_HUB_IDS:
        return "Hub", "routing-hub:static"
    if hub_ids and key in hub_ids:
        return "Hub", "routing-hub:has-children(parent)"
    if key in PROGRAMME_IDS or key.endswith("-lab"):
        return "Programme", "programme:lab-or-strategy"
    if key in SERVICE_IDS:
        return "Service", "service:ongoing-platform"
    return "Project", "project:default"


def classify_entity(fm: dict[str, Any], stem: str) -> tuple[str, str]:
    key = norm_key(str(fm.get("id") or stem))
    if key in PERSON_STEMS or fm.get("email"):
        return "Person", "entity:person"
    if key in REFERENCE_ENTITY_STEMS:
        return "Reference", "entity:account-record"
    return "Service", "entity:system->Service"


def map_type(
    fm: dict[str, Any],
    *,
    entity_hint: str | None = None,
    stem: str = "",
    rel_path: str = "",
    hub_ids: set[str] | None = None,
    source_as_event: bool = False,
) -> tuple[str | None, list[str], str]:
    """(class | None, reports, rule). None = no page (skip / repo page / process)."""
    reports: list[str] = []
    t = str(fm.get("type") or "").strip()
    if not t and rel_path:
        t = type_from_path(rel_path)
        reports.append(f"type inferred from path: {t}")
    if t in SKIP_TYPES:
        return None, [f"skip type={t}"], f"skip:{t}"
    if t == "process":
        return None, ["process rules → AGENTS.md / skill report"], "skip:process"
    if t in CLASSES:  # already v4
        return t, reports, "already-v4"
    if t in LEGACY_TYPES:
        return (
            LEGACY_TYPES[t],
            [*reports, f"legacy class {t} → {LEGACY_TYPES[t]}"],
            "legacy-class",
        )
    if t == "project":
        if is_repo_page(fm, stem):
            return (
                None,
                ["repo page → github link on the hub that uses it"],
                "skip:repo-page",
            )
        cls, rule = classify_project(fm, stem, hub_ids=hub_ids)
        return cls, reports, rule
    if t == "entity":
        if entity_hint == "person":
            return "Person", reports, "entity:hint-person"
        if entity_hint == "system":
            return "Service", reports, "entity:hint-system"
        cls, rule = classify_entity(fm, stem)
        return cls, reports, rule
    if t == "source":
        low = f"{rel_path} {stem}".lower()
        if source_as_event or "mail" in low or "meeting" in low:
            return "Event", [*reports, "source → Event (meeting/mail)"], "source:event"
        return "Reference", [*reports, "SourceDocument → Reference"], "source:reference"
    if t in TYPE_MAP:
        return TYPE_MAP[t], reports, f"type-map:{t}"
    if not t:
        return "Reference", ["missing type → Reference"], "default:reference"
    reports.append(f"unmapped type={t}")
    return "Reference", reports, "default:reference"


# ----------------------------------------------------------------------- small utils


def map_owner(raw: Any) -> tuple[str | None, list[str]]:
    reports: list[str] = []
    if raw is None:
        return None, reports
    s = str(raw).strip()
    if not s or s.lower() == "unknown":
        return None, reports
    parts = re.split(r"\s*(?:/|,|&|\band\b)\s*", s)
    if len(parts) > 1 and parts[0]:
        reports.append(f"owner multi-valued; took first: {s}")
        s = parts[0].strip()
    s = re.sub(r"\s*[(<\[].*$", "", s).strip()  # "Name (email)" → "Name"
    if not s:
        return None, reports
    if s in PERSON_NAME_TO_ID:
        return PERSON_NAME_TO_ID[s], reports
    if s.startswith("person:"):
        return s, reports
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
            f"https://{MONDAY_TENANT}.monday.com/boards/{board_s}/pulses/{item}"
        )
    return urls, reports


def as_list(val: Any) -> list[str]:
    if val is None:
        return []
    if isinstance(val, list):
        return [str(x).strip() for x in val if str(x).strip()]
    s = str(val).strip()
    return [s] if s else []


def repo_link(repo: str, remote_url: str | None = None) -> str | None:
    """github URL for a repo, or None when it has no known remote.

    Repos are links on pages, never pages. Without a known remote, only
    `leonardo-*` names are guessed under the Centre's GitHub org.
    """
    if remote_url:
        return remote_url
    if repo.startswith("leonardo-"):
        return f"https://github.com/{DEFAULT_GITHUB_ORG}/{repo}"
    return None


# Backwards-compatible name for older callers.
repo_external_ref = repo_link


def repo_system_page(repo: str, remote_url: str | None = None) -> None:
    """There is no System/Repository page in v4: a repo is a github link on a hub.

    Kept so older callers fail soft. Use ``repo_link`` to get the externalRefs entry.
    """
    return


def classify_ref(item: str) -> str:
    """git-path | url | box | monday | chat | text, for one raw source string."""
    s = item.strip()
    if not s:
        return "text"
    if SKILL_PATH_RE.match(s):
        return "text"
    if s.startswith("chat ·"):
        return "chat"
    if BOX_LIKE_RE.search(s):
        return "box"
    if URL_RE.match(s):
        return "monday" if "monday.com/boards/" in s else "url"
    if s.startswith(("path:", "path ·", "git:")):
        return "git-path"
    if GIT_PATH_RE.match(s):
        return "git-path"
    return "text"


def box_ref(path: str) -> str:
    """Structured Box form. File id / etag / read date are unknown at ingest."""
    clean = re.sub(r"^box\s*·\s*", "", path.strip())
    return f"box · leonardo · unknown · {clean} · unknown · unknown"


def _dedupe(items: list[str]) -> list[str]:
    return list(dict.fromkeys(i for i in items if i))


# ---------------------------------------------------------------------- main mapper


def legacy_prefix(
    t: str, *, source_as_event: bool = False, entity: str | None = None
) -> str:
    """Prefix the pre-v4 ingest used for this page type (old ids stay resolvable)."""
    if t == "project":
        return "hub"
    if t == "decision":
        return "determination"
    if t in ("contribution", "log"):
        return "event"
    if t == "source":
        return "event" if source_as_event else "source"
    if t == "entity":
        return {"person": "person", "system": "system"}.get(entity or "", "page")
    if t in ("index", "skill-map"):
        return "collection"
    return "page"


def map_frontmatter(
    fm: dict[str, Any],
    *,
    repo: str,
    stem: str,
    source_path: str,
    entity_hint: str | None = None,
    source_as_event: bool = False,
    rel_path: str = "",
    hub_ids: set[str] | None = None,
    id_resolver: Callable[[str], str | None] | None = None,
    repo_urls: dict[str, str] | None = None,
    skill_urls: dict[str, str] | None = None,
    class_override: str | None = None,
) -> MapResult:
    """Map one federated page to v4 props.

    `id_resolver(stem)` returns the final v4 id for a bare stem (set by the hierarchy
    stage). When omitted, relations point at ``hub:<stem>``.
    `repo_urls` / `skill_urls` map repo / skill names to github URLs.
    `source_path` is a git path: it is returned in `git_paths`, never stored.
    """
    out = MapResult()
    t = str(fm.get("type") or "").strip() or type_from_path(rel_path or source_path)
    if t in SKIP_TYPES or fm.get("canonical"):
        out.skip = True
        if fm.get("canonical"):
            out.skip_reason = "alias → folds into canonical"
            out.alias_of = str(fm["canonical"])
        elif t in ("index", "skill-map"):
            out.skip_reason = "legacy catalog replaced by the isPartOf tree"
        else:
            out.skip_reason = f"{t} (not a page)"
        out.reports.append(f"skip: {out.skip_reason}")
        return out

    typ, treports, rule = map_type(
        fm,
        entity_hint=entity_hint,
        stem=stem,
        rel_path=rel_path or source_path,
        hub_ids=hub_ids,
        source_as_event=source_as_event,
    )
    out.reports.extend(treports)
    out.class_rule = rule
    if typ is not None and class_override and class_override in CLASSES:
        typ, out.class_rule = class_override, "override"
    if typ is None:
        out.skip = True
        out.skip_reason = rule.removeprefix("skip:") or "skip type"
        # repo pages still contribute their repo link (carried for the hub)
        out.repos = as_list(fm.get("repos"))
        return out

    def resolve(s: str) -> str:
        if id_resolver:
            hit = id_resolver(s)
            if hit:
                return hit
        if ":" in s:
            return s  # explicit id the resolver does not know: keep as written
        return sectio_id("hub", s)

    fid = str(fm.get("id") or stem)
    if ":" in fid and fid.split(":", 1)[0] in KNOWN_ID_PREFIXES:
        fid = fid.split(":", 1)[1]  # already-prefixed id (v3/v4 pages)
    if t == "skill":
        if fid.startswith("skill:"):
            fid = fid.split(":", 1)[1]
        out.props["id"] = f"skill:{fid}"
        out.props["type"] = "Reference"
    else:
        out.props["id"] = v4_id(typ, fid)
        out.props["type"] = typ
    if fm.get("title"):
        out.props["title"] = str(fm["title"])

    ent = None
    if t == "entity":
        ent = "person" if typ == "Person" else "system" if typ == "Service" else None
    if t != "skill":
        old_prefix = legacy_prefix(
            t, source_as_event=typ == "Event" and t == "source", entity=ent
        )
        legacy = sectio_id(old_prefix, fid)
        if legacy != out.props["id"]:
            out.legacy_id = legacy

    # -- structure (parent is finally decided by the hierarchy stage; this is a hint)
    hub = fm.get("hub") or fm.get("parent") or fm.get("isPartOf")
    if hub:
        out.props["isPartOf"] = resolve(str(hub))
    about: list[str] = []
    for h in as_list(fm.get("hubs")) + as_list(fm.get("also_hub")):
        if "isPartOf" not in out.props:
            out.props["isPartOf"] = resolve(h)
        else:
            about.append(resolve(h))

    for dep in as_list(fm.get("depends_on")):
        about.append(resolve(dep))
    about.extend(as_list(fm.get("isAbout")))  # pages already written in v4

    refs: list[str] = []
    for item in as_list(fm.get("externalRefs")):  # pages already written in v4
        if classify_ref(item) == "git-path":
            out.git_paths.append(item)
        else:
            refs.append(item)

    # -- repos → github links on hubs; never pages
    out.repos = list(dict.fromkeys(as_list(fm.get("repos")) + as_list(fm.get("repo"))))
    if out.repos:
        if typ in LINK_HOLDERS:
            for r in out.repos:
                url = repo_link(r, (repo_urls or {}).get(r))
                if url:
                    refs.append(url)
                else:
                    out.unresolved_repos.append(r)
                    out.reports.append(f"repo {r} has no github remote; not linked")
        else:
            out.reports.append(
                f"repos {out.repos} not linked: {typ} is not a link holder"
            )

    # -- skills → github-skill URLs when known
    skills = as_list(fm.get("skills_local")) + as_list(fm.get("skill"))
    for entry in fm.get("skills_repo") or []:
        if isinstance(entry, dict) and entry.get("skill"):
            skills.append(str(entry["skill"]))
        elif isinstance(entry, str):
            skills.append(entry)
    for sk in dict.fromkeys(skills):
        url = (skill_urls or {}).get(sk)
        if url:
            if typ in LINK_HOLDERS:
                refs.append(url)
        else:
            out.unresolved_skills.append(sk)
            out.reports.append(f"skill {sk} has no known github-skill URL")

    # -- related: git paths are reported, other ids become isAbout
    for rel in as_list(fm.get("related")):
        kind = classify_ref(rel)
        if kind == "git-path" or rel.endswith((".md", ".json")):
            out.git_paths.append(rel)
        elif kind in ("url", "box", "monday", "chat"):
            refs.append(
                box_ref(rel) if kind == "box" and not rel.startswith("box ·") else rel
            )
        else:
            about.append(resolve(rel))

    # -- dates / status
    date = fm.get("date") or fm.get("created")
    if date and re.match(r"^\d{4}-\d{2}-\d{2}", str(date)):
        out.props["actualStartDate"] = str(date)[:10]
        if typ == "Decision":
            out.props["decidedOn"] = str(date)[:10]
    for end_key in ("archived", "frozen"):
        if fm.get(end_key) and re.match(r"^\d{4}-\d{2}-\d{2}", str(fm[end_key])):
            out.props["actualEndDate"] = str(fm[end_key])[:10]
    status = fm.get("status")
    if status in STATUS_END and "actualEndDate" not in out.props:
        out.props["actualEndDate"] = out.props.get("actualStartDate") or "2026-12-01"
    elif status and status not in ("In Progress", "active", "Not Started", "Planning"):
        out.body_sections.append(f"Status (legacy): {status}")

    # -- supersession
    if fm.get("supersedes"):
        val = fm["supersedes"]
        if isinstance(val, list):
            out.props["supersedes"] = [resolve(str(x)) for x in val]
        elif val:
            out.props["supersedes"] = resolve(str(val))
    for key in ("superseded_by", "promoted_to"):
        if fm.get(key):
            out.props["supersededBy"] = resolve(str(fm[key]))

    owner, orep = map_owner(fm.get("owner") or fm.get("decided_by"))
    out.reports.extend(orep)
    if owner:
        out.props["owner"] = owner

    # -- sources → externalRefs (URLs, Box, Monday, chat); git paths reported only
    out.git_paths.append(source_path)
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
            if key == "source_id" and norm_key(item) == norm_key(fid):
                continue
            kind = classify_ref(item)
            if kind == "git-path":
                out.git_paths.append(item)
            elif kind == "box":
                refs.append(item if item.startswith("box ·") else box_ref(item))
                out.box_refs_needed.append(item)
            elif kind in ("url", "monday", "chat"):
                refs.append(item)
            else:
                out.reports.append(f"{key}: free text kept in body, not a reference")
                out.body_sections.append(f"{key}: {item}")

    # -- Monday
    urls, mrep = monday_item_urls(
        fm.get("monday_board"),
        as_list(fm.get("monday_items")) + as_list(fm.get("monday_item")),
    )
    out.reports.extend(mrep)
    refs.extend(urls)

    if refs:
        out.props["externalRefs"] = _dedupe(refs)
    if about:
        out.props["isAbout"] = _dedupe(about)

    # -- alternative labels: aliases + the old id so it still resolves
    aliases = as_list(fm.get("aliases")) + as_list(fm.get("formerly"))
    if out.legacy_id:
        aliases.append(out.legacy_id)
    if aliases:
        out.props["altLabel"] = _dedupe(aliases)

    # -- body sections for operational keys
    if fm.get("agent_ready"):
        out.body_sections.append(f"Agent policy: `{fm['agent_ready']}`")
    if fm.get("definition_of_done"):
        out.body_sections.append(f"## Definition of done\n\n{fm['definition_of_done']}")
    if fm.get("intention"):
        out.body_sections.append(f"Intention: {fm['intention']}")
    if out.unresolved_skills:
        out.body_sections.append(
            "Skills (no github URL yet): "
            + ", ".join(f"`{s}`" for s in out.unresolved_skills)
        )
    for key in ("audience", "notes", "annotation_method"):
        if fm.get(key):
            out.body_sections.append(f"{key}: {fm[key]}")

    return out
