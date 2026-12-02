"""Unit tests for deploy/ontology_map.py (schema v4)."""

from ontology_map import (
    box_ref,
    choose_sidebar_parent,
    classify_project,
    classify_ref,
    ingest_gate,
    is_section_folder,
    map_frontmatter,
    map_owner,
    monday_item_urls,
    repo_link,
    repo_system_page,
)

REPO_URLS = {"leonardo-core": "https://github.com/ImperialCollegeLondon/leonardo-core"}
SKILL_URLS = {
    "hub-megazord": "https://github.com/ImperialCollegeLondon/leonardo-internal/blob/main/.cursor/skills/hub-megazord/SKILL.md"
}


def _map(fm, stem, path, **kw):
    return map_frontmatter(
        fm, repo="leonardo-internal", stem=stem, source_path=path, **kw
    )


def test_project_becomes_project_with_links():
    r = _map(
        {
            "type": "project",
            "id": "megazord",
            "owner": "Llohann Dallagnol Speranca",
            "repos": ["leonardo-core"],
            "skills_local": ["hub-megazord"],
            "depends_on": ["dataset-release"],
            "monday_board": "1990090750",
            "monday_items": ["1991976138"],
            "status": "In Progress",
            "agent_ready": "ask-human",
        },
        "megazord",
        "leonardo-internal/wiki/projects/megazord.md",
        repo_urls=REPO_URLS,
        skill_urls=SKILL_URLS,
    )
    assert r.props["type"] == "Project"
    assert r.props["id"] == "project:megazord"
    assert r.props["owner"] == "person:llohann"
    refs = r.props["externalRefs"]
    assert REPO_URLS["leonardo-core"] in refs
    assert SKILL_URLS["hub-megazord"] in refs
    assert any(u.endswith("/pulses/1991976138") for u in refs)
    assert "hub:dataset-release" in r.props["isAbout"]
    for banned in ("mondayItem", "sources", "hub"):
        assert banned not in r.props
    assert any("Agent policy" in s for s in r.body_sections)


def test_git_path_is_reported_not_stored():
    r = _map(
        {"type": "concept", "id": "lid"},
        "lid",
        "leonardo-internal/wiki/concepts/lid.md",
    )
    assert r.props["type"] == "Reference"
    assert "leonardo-internal/wiki/concepts/lid.md" in r.git_paths
    assert "wiki/concepts" not in str(r.props)


def test_routing_hub_is_hub():
    r = _map(
        {"type": "project", "id": "data-lab", "wiki_lobe": "leonardo-internal"},
        "data-lab",
        "leonardo-internal/wiki/projects/data-lab.md",
    )
    assert r.props["type"] == "Hub"
    assert r.props["id"] == "hub:data-lab"


def test_decision():
    r = _map(
        {"type": "decision", "id": "x", "date": "2026-11-30"},
        "x",
        "leonardo-wiki/wiki/decisions/x.md",
    )
    assert r.props["type"] == "Decision"
    assert r.props["decidedOn"] == "2026-11-30"
    assert r.props["id"].startswith("decision:")


def test_idea_is_proposal():
    r = _map({"type": "idea"}, "i", "leonardo-eda/wiki/ideas/i.md")
    assert r.props["type"] == "Proposal"
    assert r.props["id"].startswith("proposal:")


def test_meeting_source_is_event_other_source_is_reference():
    ev = _map(
        {"type": "source"},
        "data-meeting-2026-10-22",
        "x/wiki/sources/data-meeting-2026-10-22.md",
    )
    assert ev.props["type"] == "Event"
    ref = _map({"type": "source"}, "some-paper", "x/wiki/sources/some-paper.md")
    assert ref.props["type"] == "Reference"


def test_skip_alias():
    r = _map({"type": "alias", "canonical": "y"}, "a", "r/wiki/a.md")
    assert r.skip and r.alias_of == "y"


def test_owner_multi():
    owner, reports = map_owner("A / B")
    assert owner.startswith("person:")
    assert reports


def test_owner_email_is_stripped():
    owner, _ = map_owner("Matteo Burato (m.burato@imperial.ac.uk)")
    assert owner == "person:matteo-burato"


def test_monday_urls():
    urls, _reports = monday_item_urls("1", ["2"])
    assert urls == ["https://leonardo-centre.monday.com/boards/1/pulses/2"]
    urls2, reports2 = monday_item_urls("", ["9"])
    assert not urls2 and reports2


def test_repos_are_links_only():
    assert repo_system_page("leonardo-eda") is None
    assert repo_link("leonardo-eda", None).startswith("https://github.com/")
    assert repo_link("leonardo-eda", "https://github.com/o/leonardo-eda") == (
        "https://github.com/o/leonardo-eda"
    )


def test_classify_ref():
    assert classify_ref("https://x.org/a") == "url"
    assert classify_ref("leonardo-core/wiki/a.md") == "git-path"
    assert box_ref("Leonardo Data/Data/x.parquet").startswith("box · ")


def test_section_directory_is_not_a_parent():
    assert is_section_folder("projects", "")
    assert is_section_folder("Projects", None)
    assert not is_section_folder("projects", "hub:leonardo-qualtrix")
    assert not is_section_folder("leonardo-qualtrix", "")


def test_ingest_gate_refuses_empty_and_root_non_hub():

    assert ingest_gate({}) == "EMPTY_PROPERTIES"
    assert ingest_gate({"id": "decision:x", "type": "Decision"}) == "ROOT_NOT_HUB"
    assert (
        ingest_gate(
            {
                "id": "decision:x",
                "type": "Decision",
                "isPartOf": "hub:data-architecture",
            }
        )
        is None
    )
    assert ingest_gate({"id": "hub:data-lab", "type": "Hub"}) is None


def test_sidebar_moves_follow_is_part_of_and_skip_cycles():
    from ontology_map import sidebar_moves

    current = {"child": "flat", "hub": "flat", "flat": "codebase"}
    wanted = {"child": "hub", "hub": "flat"}
    assert sidebar_moves(current, wanted) == [("child", "hub")]
    assert sidebar_moves({"a": "x", "b": "a"}, {"a": "b", "b": "a"}) == []


def test_sidebar_parent_follows_is_part_of():
    index = {"hub:data-lab": "page-data-lab", "hub:leonardo-wiki": "page-wiki"}
    parent, skip = choose_sidebar_parent("hub:data-lab", "Project", index)
    assert parent == "page-data-lab" and not skip
    parent, skip = choose_sidebar_parent("project:data-lab", "Hub", index)
    assert parent == "page-data-lab" and not skip
    parent, skip = choose_sidebar_parent("hub:missing", "Project", index)
    assert parent is None and skip
    parent, skip = choose_sidebar_parent(None, "Hub", index)
    assert parent is None and not skip


def test_strategy_pages_are_projects():
    assert classify_project({"id": "strategy-2030"}, "strategy-2030") == (
        "Project",
        "project:default",
    )
    assert classify_project({"id": "fashion-lab"}, "fashion-lab")[0] == "Programme"


def test_skill_page_keeps_a_repo_path():
    path = "leonardo-internal/.cursor/skills/wiki-day/SKILL.md"
    assert classify_ref(path) == "text"
    mapped = map_frontmatter(
        {
            "type": "skill",
            "id": "leonardo-internal/wiki-day",
            "title": "wiki-day",
            "isPartOf": "hub:skills",
            "externalRefs": [path],
        },
        repo="leonardo-internal",
        stem="leonardo-internal--wiki-day",
        source_path="leonardo-internal/wiki/skills/leonardo-internal--wiki-day.md",
    )
    assert mapped.props["id"] == "skill:leonardo-internal/wiki-day"
    assert mapped.props["type"] == "Reference"
    assert mapped.props["isPartOf"] == "hub:skills"
    assert path in mapped.props["externalRefs"]
