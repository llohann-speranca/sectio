"""Shared helpers for the Package 3 subject-first re-ingest (stages A-D).

Original files are the git markdown files under ``~/leonardo/codebase/leonardo-*/wiki``.
They are read only. Everything written goes to ``deploy/reingest/out/``.
"""

from __future__ import annotations

import json
import re
import subprocess
import sys
from collections.abc import Iterable, Iterator
from pathlib import Path
from typing import Any

import yaml

DEPLOY = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(DEPLOY))

from ontology_map import norm_key

HERE = Path(__file__).resolve().parent
OUT = HERE / "out"
ORG_YAML = DEPLOY / "organization.yaml"
CODEBASE = Path.home() / "leonardo" / "codebase"
CFG = Path.home() / "leonardo" / "config" / "leonardo-wiki"

SUBJECTS = OUT / "subjects.jsonl"
TARGETS = OUT / "targets.jsonl"
MANIFEST = OUT / "manifest.jsonl"
PROCESS_REPORT = OUT / "process-rules-report.md"
TREE_PROPOSAL = OUT / "tree-proposal.md"

FM_RE = re.compile(r"\A---\n(.*?)\n---\n?", re.DOTALL)
H1_RE = re.compile(r"^#\s+(.+?)\s*$", re.MULTILINE)
HEADING_RE = re.compile(r"^(#{1,6})\s+(.+?)\s*#*\s*$")
WIKILINK_RE = re.compile(r"\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|[^\]]*)?\]\]")
FENCE_RE = re.compile(r"^\s*(```|~~~)")
SKILL_PATH_RE = re.compile(r"\.cursor/skills/([\w.-]+)/SKILL\.md")
MONDAY_RE = re.compile(r"https://[\w.-]+\.monday\.com/boards/\d+(?:/pulses/\d+)?")
BOX_RE = re.compile(
    r"(?:https://[\w.-]*app\.box\.com/\S+)"
    r"|(?:(?:~/)?box-mirror/[^`\n|)]+)"
    r"|(?:\{BOX_DATA_PATH\}[^`\n|)]*)"
    r"|(?:Leonardo Data/[^`\n|)]+)"
    r"|(?:GOLDEN Dataset/[^`\n|)]+)"
    r"|(?:Shared Data/[^`\n|)]+)"
)


def json_safe(obj: Any) -> Any:
    """Make YAML-loaded values JSON-serialisable (dates → ISO strings)."""
    if isinstance(obj, dict):
        return {str(k): json_safe(v) for k, v in obj.items()}
    if isinstance(obj, (list, tuple, set)):
        return [json_safe(v) for v in obj]
    if isinstance(obj, (str, int, float, bool)) or obj is None:
        return obj
    return str(obj)


def parse_file(path: Path) -> tuple[dict[str, Any], str, int]:
    """(frontmatter, body, body_start_line_offset). Never raises on bad YAML."""
    raw = path.read_text(encoding="utf-8", errors="replace")
    m = FM_RE.match(raw)
    if not m:
        return {}, raw, 0
    try:
        loaded = yaml.safe_load(m.group(1))
        fm = loaded if isinstance(loaded, dict) else {}
    except yaml.YAMLError:
        fm = {}
    return json_safe(fm), raw[m.end() :], raw[: m.end()].count("\n")


def iter_wiki_files() -> Iterator[tuple[str, Path, Path]]:
    """(repo, path relative to wiki/, absolute path) for every markdown file."""
    for wiki in sorted(CODEBASE.glob("leonardo-*/wiki")):
        repo = wiki.parent.name
        for path in sorted(wiki.rglob("*.md")):
            if ".obsidian" in path.parts:
                continue
            yield repo, path.relative_to(wiki), path


def git_path(repo: str, rel: Path | str) -> str:
    """The git path used only in manifests and history, never on a page."""
    rel_s = rel.as_posix() if isinstance(rel, Path) else str(rel)
    return f"{repo}/wiki/{rel_s}"


def _to_https(url: str) -> str | None:
    m = re.match(r"git@github\.com:(.+?)(?:\.git)?$", url)
    if m:
        return f"https://github.com/{m.group(1)}"
    m = re.match(r"https?://github\.com/(.+?)(?:\.git)?/?$", url)
    if m:
        return f"https://github.com/{m.group(1)}"
    return None


def _git(repo_dir: Path, *args: str) -> str:
    try:
        return subprocess.check_output(
            ["git", "-C", str(repo_dir), *args], text=True, stderr=subprocess.DEVNULL
        ).strip()
    except (subprocess.CalledProcessError, FileNotFoundError):
        return ""


def repo_remotes() -> dict[str, dict[str, str]]:
    """repo name → {url, branch}. `origin` wins; else the first github remote."""
    out: dict[str, dict[str, str]] = {}
    for d in sorted(CODEBASE.iterdir()):
        if not (d / ".git").exists():
            continue
        url = _to_https(_git(d, "remote", "get-url", "origin"))
        if not url:
            for line in _git(d, "remote", "-v").splitlines():
                parts = line.split()
                if len(parts) >= 2 and _to_https(parts[1]):
                    url = _to_https(parts[1])
                    break
        if not url:
            continue
        head = _git(d, "symbolic-ref", "--short", "refs/remotes/origin/HEAD")
        out[d.name] = {"url": url, "branch": head.split("/", 1)[-1] if head else "main"}
    return out


def skill_index(
    remotes: dict[str, dict[str, str]] | None = None,
) -> dict[str, dict[str, str]]:
    """skill name → {repo, path, url}. `leonardo-*/.cursor/skills/*/SKILL.md` in git.

    Skills stay in git; the page links them (github-skill). Names defined in several
    repos resolve to the first repo in sorted order (leonardo-internal wins).
    """
    remotes = remotes if remotes is not None else repo_remotes()
    out: dict[str, dict[str, str]] = {}
    repos = sorted(
        CODEBASE.iterdir(), key=lambda p: (p.name != "leonardo-internal", p.name)
    )
    for d in repos:
        if d.name not in remotes:
            continue
        for skill in sorted(d.glob(".cursor/skills/*/SKILL.md")):
            name = skill.parent.name
            if name in out:
                continue
            rel = skill.relative_to(d).as_posix()
            r = remotes[d.name]
            out[name] = {
                "repo": d.name,
                "path": rel,
                "url": f"{r['url']}/blob/{r['branch']}/{rel}",
            }
    return out


def known_repo_names() -> set[str]:
    return {d.name for d in CODEBASE.iterdir() if (d / ".git").exists()}


def write_jsonl(path: Path, rows: Iterable[dict[str, Any]]) -> int:
    path.parent.mkdir(parents=True, exist_ok=True)
    n = 0
    with path.open("w", encoding="utf-8") as fh:
        for row in rows:
            fh.write(json.dumps(row, ensure_ascii=False, sort_keys=False) + "\n")
            n += 1
    return n


def read_jsonl(path: Path) -> list[dict[str, Any]]:
    if not path.is_file():
        raise SystemExit(f"missing {path}; run the earlier stage first")
    with path.open(encoding="utf-8") as fh:
        return [json.loads(line) for line in fh if line.strip()]


def slug(value: str) -> str:
    return norm_key(value)


def load_org() -> dict[str, Any]:
    if ORG_YAML.is_file():
        loaded = yaml.safe_load(ORG_YAML.read_text(encoding="utf-8"))
        return loaded if isinstance(loaded, dict) else {}
    return {}
