#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# dependencies = ["pyyaml", "requests"]
# ///
"""Trash the empty leonardo-codebase shell and the empty federated-wiki pages.

Those pages were the first ingest's directory scaffold. Data Lab is the root.
A page is left in place if it still has a live child that is not part of the shell.
"""

from __future__ import annotations

import importlib.util
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("ing", HERE / "ingest-federated-wiki.py")
ing = importlib.util.module_from_spec(spec)
sys.modules["ing"] = ing
spec.loader.exec_module(ing)


def shells() -> list[tuple[str, str, str, int]]:
    rows = ing._db(
        "SELECT p.id::text, left(replace(p.title, chr(9), ' '), 80), "
        "coalesce(p.properties->>'id',''), "
        "(SELECT count(*) FROM pages c WHERE c.deleted_at IS NULL "
        "AND c.parent_page_id = p.id) "
        "FROM pages p "
        "JOIN spaces s ON s.id = p.space_id "
        "WHERE p.deleted_at IS NULL AND s.slug = 'data-lab' "
        "AND (p.properties->>'id' = 'hub:leonardo-codebase' "
        "OR p.title = 'federated-wiki');"
    )
    found: list[tuple[str, str, str, int]] = []
    for line in rows.splitlines():
        page_id, title, sid, kids = line.split("\t")
        if not re.fullmatch(r"[0-9a-f-]{36}", page_id):
            continue
        found.append((page_id, title, sid, int(kids)))
    return found


def main() -> None:
    found = shells()
    if not found:
        print("nothing to remove")
        return
    ids = {page_id for page_id, *_rest in found}
    blocked = []
    for page_id, title, sid, kids in found:
        if not kids:
            continue
        others = ing._db(
            "SELECT c.id::text FROM pages c WHERE c.deleted_at IS NULL "
            f"AND c.parent_page_id = '{page_id}'::uuid;"
        ).split()
        outside = [item for item in others if item not in ids]
        if outside:
            blocked.append(
                f"{title} ({sid or 'no id'}) still has {len(outside)} live children"
            )
    if blocked:
        raise SystemExit("refusing to trash:\n" + "\n".join(blocked))
    dm = ing.Docmost.admin()
    # Children first, then the hub.
    ordered = sorted(found, key=lambda row: row[2] == "hub:leonardo-codebase")
    for page_id, title, sid, _kids in ordered:
        dm.call("POST", "pages/delete", json={"pageId": page_id})
        print(f"trashed {title} {sid}")


if __name__ == "__main__":
    main()
