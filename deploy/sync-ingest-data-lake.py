#!/usr/bin/env python3
"""Refresh leonardo-wiki/ingest/leonardo-data-lake from the federated lobe wiki.

READ-ONLY on leonardo-data-lake/wiki. Overwrites the ingest copy only.
"""

from __future__ import annotations

import re
import shutil
from pathlib import Path

SRC = Path("/home/leonardo.data/leonardo/codebase/leonardo-data-lake/wiki")
DST = Path(
    "/home/leonardo.data/leonardo/codebase/leonardo-wiki/ingest/leonardo-data-lake"
)

TYPE_TO_KIND = {
    "decision": "decision",
    "concept": "page",
    "idea": "page",
    "project": "page",
    "source": "page",
    "note": "page",
    "contribution": "page",
    "log": "log",
}

FM_RE = re.compile(r"^---\n(.*?)\n---\n", re.DOTALL)


def parse_fm(text: str) -> tuple[dict, str]:
    m = FM_RE.match(text)
    if not m:
        return {}, text
    out: dict = {}
    pending = None
    for line in m.group(1).splitlines():
        if pending and line.strip().startswith("- "):
            out.setdefault(pending, []).append(line.strip()[2:].strip().strip("\"'"))
            continue
        pending = None
        if not line.strip() or line.startswith(" "):
            continue
        if ":" not in line:
            continue
        k, v = line.split(":", 1)
        k, v = k.strip(), v.strip()
        if v == "" or v == "|" or (v.startswith("[") and not v.endswith("]")):
            pending = k
            out[k] = []
            continue
        if v.startswith("[") and v.endswith("]"):
            inner = v[1:-1].strip()
            out[k] = (
                [] if not inner else [x.strip().strip("\"'") for x in inner.split(",")]
            )
            continue
        out[k] = v.strip("\"'")
    return out, text[m.end() :]


def as_list(val) -> list[str]:
    if val is None:
        return []
    if isinstance(val, list):
        return [str(x) for x in val if str(x).strip()]
    s = str(val).strip()
    return [s] if s else []


def yaml_escape(s: str) -> str:
    if re.search(r"[:#\[\]{}\n]", s) or s.startswith(
        ("*", "&", "!", "|", ">", "%", "@", "`")
    ):
        return '"' + s.replace("\\", "\\\\").replace('"', '\\"') + '"'
    return s


def emit_fm(props: dict) -> str:
    lines = ["---"]
    for k, v in props.items():
        if isinstance(v, list):
            if not v:
                continue
            lines.append(f"{k}:")
            for item in v:
                lines.append(f"  - {yaml_escape(str(item))}")
        else:
            lines.append(f"{k}: {yaml_escape(str(v))}")
    lines.append("---")
    lines.append("")
    return "\n".join(lines)


def main() -> None:
    if not SRC.is_dir():
        raise SystemExit(f"missing source wiki: {SRC}")

    if DST.exists():
        shutil.rmtree(DST)
    DST.mkdir(parents=True)

    copied = 0
    for path in sorted(SRC.rglob("*.md")):
        rel = path.relative_to(SRC)
        dest = DST / rel
        dest.parent.mkdir(parents=True, exist_ok=True)
        raw = path.read_text(encoding="utf-8", errors="replace")
        fm, body = parse_fm(raw)

        props: dict = {}
        t = str(fm.get("type") or "").strip()
        if t in TYPE_TO_KIND:
            props["kind"] = TYPE_TO_KIND[t]
        elif fm.get("kind") in ("page", "decision", "log"):
            props["kind"] = fm["kind"]

        hubs = as_list(fm.get("hub")) + as_list(fm.get("hubs"))
        if hubs:
            props["hub"] = list(dict.fromkeys(hubs))

        repos = as_list(fm.get("repo")) + as_list(fm.get("repos"))
        if repos:
            props["repo"] = list(dict.fromkeys(repos))

        date = fm.get("date") or fm.get("created")
        if date and re.match(r"^\d{4}-\d{2}-\d{2}", str(date)):
            props["date"] = str(date)[:10]

        if fm.get("owner"):
            props["owner"] = str(fm["owner"])

        origin = f"leonardo-data-lake/wiki/{rel.as_posix()}"
        header = (
            f"> Ingest copy of `{origin}` "
            "(original federated wiki is never modified).\n\n"
        )

        if props:
            content = emit_fm(props) + header + body.lstrip("\n")
        else:
            content = header + (raw if not fm else body.lstrip("\n"))

        dest.write_text(content, encoding="utf-8")
        copied += 1

    (DST / "INGEST.md").write_text(
        """# Ingest copy — leonardo-data-lake

This tree is a **transformed copy** of `leonardo-data-lake/wiki/**/*.md`
for Docmost ingestion.

- **Never write** to `~/leonardo/codebase/leonardo-data-lake/wiki/`.
- Refresh by re-running `deploy/sync-ingest-data-lake.py` (overwrites this folder).
- Frontmatter here uses only Leonardo Wiki declared keys:
  `kind`, `hub`, `repo`, `date`, `owner`.
- Obsidian `type` → R7 `kind` (`decision` stays; other types → `page`).
  `status` is omitted (use verification / labels).
""",
        encoding="utf-8",
    )
    print(f"copied {copied} md files -> {DST}")


if __name__ == "__main__":
    main()
