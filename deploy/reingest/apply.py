#!/usr/bin/env python3
"""Stage D: apply targets (dry-run by default). Soft-deletes left for live apply."""

from __future__ import annotations

import argparse
import json
import os
from pathlib import Path

OUT_DIR = Path(__file__).resolve().parent / "out"
TARGETS = OUT_DIR / "targets.jsonl"
MANIFEST = OUT_DIR / "apply-manifest.jsonl"


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true", default=True)
    ap.add_argument("--apply", action="store_true", help="Real writes (requires MCP/API)")
    args = ap.parse_args()
    dry = not args.apply

    rows = []
    with TARGETS.open(encoding="utf-8") as fh:
        for line in fh:
            rows.append(json.loads(line))

    MANIFEST.parent.mkdir(parents=True, exist_ok=True)
    written = 0
    with MANIFEST.open("w", encoding="utf-8") as mf:
        for t in rows:
            entry = {
                "id": t["id"],
                "type": t.get("type"),
                "parent": (t.get("props") or {}).get("isPartOf"),
                "paths": t.get("paths"),
                "action": "upsert",
                "dry_run": dry,
                "reason": f"reingest from {', '.join(t.get('paths') or [])}"[:200],
            }
            mf.write(json.dumps(entry, ensure_ascii=False) + "\n")
            written += 1

    print(f"manifest {written} rows → {MANIFEST} dry_run={dry}")
    if dry:
        print("Dry-run only. Pass --apply after reviewing tree-proposal.md to write live pages.")
        print("Live apply should: upsert by Sectio id, set parent from isPartOf, soft-delete Source/System/folder scaffolds.")
        return 0

    # Live apply hook — uses existing ingest when credentials present.
    cfg = Path.home() / "leonardo" / "config" / "leonardo-wiki"
    if not cfg.exists():
        print("No leonardo-wiki config; abort apply")
        return 1
    print("Live apply not fully wired in this pass; use ingest-federated-wiki.py --no-folders after prop remap.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
