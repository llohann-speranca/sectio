"""Unit tests for deploy/ontology_map.py (schema v4)."""

from ontology_map import (
    map_frontmatter,
    monday_item_urls,
    map_owner,
    repo_system_page,
    repo_external_ref,
)


def test_project_hub():
    r = map_frontmatter(
        {
            "type": "project",
            "id": "megazord",
            "owner": "Llohann Dallagnol Speranca",
            "repos": ["leonardo-core"],
            "depends_on": ["dataset-release"],
            "monday_board": "1990090750",
            "monday_items": ["1991976138"],
            "status": "In Progress",
            "date": "2026-08-13",
            "agent_ready": "ask-human",
        },
        repo="leonardo-internal",
        stem="megazord",
        source_path="leonardo-internal/wiki/projects/megazord.md",
    )
    assert r.props["type"] == "Hub"
    assert r.props["id"] == "hub:megazord"
    assert r.props["owner"] == "person:llohann"
    assert "hub:dataset-release" in r.props["isAbout"]
    assert any("github.com" in u and "leonardo-core" in u for u in r.props["externalRefs"])
    assert any(u.endswith("/pulses/1991976138") for u in r.props["externalRefs"])
    assert "mondayItem" not in r.props
    assert "sources" not in r.props
    assert any("Agent policy" in s for s in r.body_sections)


def test_decision():
    r = map_frontmatter(
        {"type": "decision", "id": "x", "date": "2026-11-30"},
        repo="leonardo-wiki",
        stem="x",
        source_path="leonardo-wiki/wiki/decisions/x.md",
    )
    assert r.props["type"] == "Decision"
    assert r.props["decidedOn"] == "2026-11-30"
    assert r.props["id"].startswith("decision:")


def test_skip_alias():
    r = map_frontmatter(
        {"type": "alias", "canonical": "y"},
        repo="r",
        stem="a",
        source_path="r/wiki/a.md",
    )
    assert r.skip


def test_owner_multi():
    owner, reports = map_owner("A / B")
    assert owner.startswith("person:")
    assert reports


def test_monday_urls():
    urls, reports = monday_item_urls("1", ["2"])
    assert urls == ["https://leonardo-centre.monday.com/boards/1/pulses/2"]
    urls2, reports2 = monday_item_urls("", ["9"])
    assert not urls2 and reports2


def test_repo_system_page_gone():
    assert repo_system_page("leonardo-eda") is None
    assert "leonardo-eda" in repo_external_ref("leonardo-eda")
