#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# ///
"""Checklist for the wiki cutoff. This script does not take the cutoff.

The cutoff is a human decision that the live wiki replaces stored markdown.
Finishing an ingest does not take it. `--take` is refused.

What has to happen, in order:

1. `lt4/main` is merged onto `leonardo` before any full ingest.
2. Agents and skills are pointers. A wiki page names the GitHub file.
   The skill text and the agent code stay in the repo.
3. Person pages carry an email. Lisa is `lisa@golden-ratio.it`.
4. Run a full ingest (`deploy/ingest-federated-wiki.py`).
5. If the cutoff is decided: archive `leonardo-*/wiki/**/*.md` into a
   dated git archive. Do not delete the files. Skills, `AGENTS.md`,
   `wiki/hot.json`, and `wiki/log/*.json` stay in git.
6. In that same decision, flip `AGENTS.md` and the soul rule so the live
   wiki is the source of truth.
7. After cutoff: a person reviews every `isPartOf` and moves wrong
   parents live (no wipe-reingest). Then re-verify moved pages.
   (Amended 2026-12-04 — parent review is post-cutoff.)

Run from leonardo-wiki: `uv run --script deploy/cutoff.py`
"""

from __future__ import annotations

import subprocess
import sys
from pathlib import Path

CODEBASE = Path("/home/leonardo.data/leonardo/codebase")
WIKI = CODEBASE / "leonardo-wiki"
INTERNAL = CODEBASE / "leonardo-internal"
LISA = INTERNAL / "wiki/entities/lisa.md"
SKILLS = INTERNAL / "wiki/skills"


def git(*args: str, cwd: Path = WIKI) -> str:
    return subprocess.check_output(["git", *args], cwd=cwd, text=True).strip()


def check() -> list[str]:
    problems: list[str] = []
    try:
        git("merge-base", "--is-ancestor", "lt4/main", "HEAD")
    except subprocess.CalledProcessError:
        problems.append(
            "lt4/main is not contained in leonardo. Catch up before a full ingest."
        )
    text = LISA.read_text(encoding="utf-8") if LISA.is_file() else ""
    if "lisa@golden-ratio.it" not in text:
        problems.append("lisa.md has no lisa@golden-ratio.it")
    copied = 0
    pointed = 0
    for path in SKILLS.glob("*.md"):
        body = path.read_text(encoding="utf-8").split("\n---\n", 1)[-1]
        if "The skill text is in the repo" in body:
            pointed += 1
        if "Use when" in body:
            copied += 1
    if copied:
        problems.append(f"{copied} skill pages still copy the skill text")
    if pointed == 0:
        problems.append("no skill page points at its repo")
    print(f"skill pages pointing at a repo: {pointed}")
    return problems


def main() -> None:
    archive = WIKI / "archived" / "wiki-md-2026-12-04"
    if archive.is_dir():
        print("Cutoff taken 2026-12-04. Live wiki is SoT.")
        print(f"Markdown archive: {archive}")
        print("Still open after cutoff (live tree):")
        print("- Review every isPartOf and move wrong parents live.")
        print("- Re-verify the pages that were moved.")
        if "--take" in sys.argv:
            raise SystemExit("Cutoff already taken; this script does not re-archive.")
        return
    if "--take" in sys.argv:
        raise SystemExit(
            "Refusing to take the cutoff. It is a human decision, and this script does not archive markdown."
        )
    problems = check()
    print("Still to do, by a person, and not by this script:")
    print("- Decide the cutoff. Then archive the markdown and flip AGENTS.md.")
    print("- After cutoff: review every isPartOf and move wrong parents live.")
    print("- After cutoff: re-verify the pages that were moved.")
    if problems:
        print("Not ready:")
        for item in problems:
            print(f"- {item}")
        raise SystemExit(1)
    print("The checks that can be done before the cutoff are in place.")


if __name__ == "__main__":
    main()
