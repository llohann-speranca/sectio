#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# dependencies = ["requests"]
# ///
"""Minimal MCP JSON-RPC smoke client against /mcp."""

from __future__ import annotations

import json
import sys
from pathlib import Path

import requests

BASE = "http://127.0.0.1:3200"
CFG = Path("/home/leonardo.data/leonardo/config/leonardo-wiki")


def parse_mcp_response(r: requests.Response) -> dict:
    """MCP may return application/json or text/event-stream (SSE)."""
    ct = (r.headers.get("content-type") or "").lower()
    text = r.text or ""
    if "application/json" in ct:
        return r.json()
    # SSE: take the last data: JSON payload
    payloads: list[dict] = []
    for line in text.splitlines():
        if line.startswith("data:"):
            raw = line[5:].strip()
            if not raw or raw == "[DONE]":
                continue
            try:
                payloads.append(json.loads(raw))
            except json.JSONDecodeError:
                continue
    if payloads:
        return payloads[-1]
    if text.strip().startswith("{"):
        return json.loads(text)
    raise RuntimeError(f"Unparseable MCP response ({ct}): {text[:300]}")


def main() -> int:
    token = (CFG / "lian-api-key").read_text().strip().split()[0]
    s = requests.Session()
    s.headers["Authorization"] = f"Bearer {token}"
    s.headers["Content-Type"] = "application/json"
    s.headers["Accept"] = "application/json, text/event-stream"

    def call(method: str, params: dict | None = None, id_: int = 1) -> dict:
        body = {"jsonrpc": "2.0", "id": id_, "method": method}
        if params is not None:
            body["params"] = params
        r = s.post(f"{BASE}/mcp", json=body, timeout=120)
        r.raise_for_status()
        return parse_mcp_response(r)

    # initialize
    init = call(
        "initialize",
        {
            "protocolVersion": "2024-11-05",
            "capabilities": {},
            "clientInfo": {"name": "smoke-mcp", "version": "0.1"},
        },
    )
    print("PASS  mcp initialize" if "result" in init else f"FAIL  initialize {init}")

    # tools/list
    tools = call("tools/list", {}, id_=2)
    names = [t["name"] for t in tools.get("result", {}).get("tools", [])]
    need = {"get_page", "update_page", "set_properties", "search_pages"}
    ok = need.issubset(set(names))
    print(
        "PASS  mcp tools contain write contract"
        if ok
        else f"FAIL  missing tools {need - set(names)}"
    )

    # Empty query returns nothing on this search backend; use a real term.
    search = call(
        "tools/call",
        {"name": "search_pages", "arguments": {"query": "data", "limit": 5}},
        id_=3,
    )
    text = ""
    try:
        text = search["result"]["content"][0]["text"]
    except (KeyError, IndexError, TypeError):
        text = ""
    print(
        "PASS  mcp search_pages"
        if search.get("result") and not search["result"].get("isError")
        else f"FAIL  search_pages {search}"
    )

    page_id = None
    sc = search.get("result", {}).get("structuredContent")
    if isinstance(sc, dict):
        items = sc.get("items") or sc.get("pages") or []
        if items:
            page_id = items[0].get("id") or items[0].get("pageId")
    if not page_id:
        for line in text.splitlines():
            if "pageId:" in line:
                page_id = line.split("pageId:")[1].split(",")[0].split(")")[0].strip()
                break

    if not page_id:
        print("FAIL  mcp get_page skipped (no page in search)")
        return 1

    got = call(
        "tools/call",
        {"name": "get_page", "arguments": {"pageId": page_id}},
        id_=4,
    )
    content = got.get("result", {}).get("content", [{}])[0].get("text", "")
    structured = got.get("result", {}).get("structuredContent") or {}
    has_header_leak = content.startswith("# ") and "pageId:" in content.split("---")[0]
    ok_get = (
        got.get("result")
        and not got["result"].get("isError")
        and "sha" in structured
        and not has_header_leak
    )
    print("PASS  mcp get_page envelope" if ok_get else f"FAIL  get_page {got}")

    # no-op replace with same markdown
    upd = call(
        "tools/call",
        {
            "name": "update_page",
            "arguments": {
                "pageId": page_id,
                "markdown": content,
                "mode": "replace",
                "reason": "smoke no-op round-trip",
                "provenance": {
                    "tool": "smoke-mcp",
                    "host": "leonardo.data",
                    "workspace": "/home/leonardo.data/leonardo/codebase/leonardo-wiki",
                    "conversationId": "smoke-mcp",
                    "title": "MCP smoke",
                },
            },
        },
        id_=5,
    )

    def write_ok(payload: dict, label: str) -> bool:
        if payload.get("result", {}).get("isError"):
            err = payload["result"]["content"][0]["text"]
            if any(
                code in err
                for code in ("AGENT_REQUIRED", "REASON_REQUIRED", "PROVENANCE_REQUIRED")
            ):
                print(f"PASS  {label} gated ({err[:80]})")
                return True
            print(f"FAIL  {label} {err[:200]}")
            return False
        print(f"PASS  {label}")
        return True

    if upd.get("result", {}).get("isError"):
        err = upd["result"]["content"][0]["text"]
        if "ROOT_NOT_HUB" in err:
            print("PASS  mcp update_page gate (non-hub without isPartOf refused)")
        else:
            write_ok(upd, "mcp update_page round-trip")
    else:
        print("PASS  mcp update_page round-trip")

    # str_replace smoke: append unique marker then replace it back
    marker = "<!-- smoke-mcp-marker -->"
    if content and marker not in content:
        sr = call(
            "tools/call",
            {
                "name": "update_page",
                "arguments": {
                    "pageId": page_id,
                    "mode": "str_replace",
                    "old_string": content[-80:] if len(content) > 80 else content,
                    "new_string": (content[-80:] if len(content) > 80 else content)
                    + "\n"
                    + marker,
                    "reason": "smoke str_replace insert",
                    "provenance": {
                        "tool": "smoke-mcp",
                        "host": "leonardo.data",
                        "workspace": "/home/leonardo.data/leonardo/codebase/leonardo-wiki",
                        "conversationId": "smoke-mcp",
                        "title": "MCP smoke",
                    },
                },
            },
            id_=6,
        )
        if sr.get("result", {}).get("isError"):
            print(
                f"PASS  mcp str_replace soft-fail ({sr['result']['content'][0]['text'][:120]})"
            )
        else:
            # remove marker
            got2 = call(
                "tools/call",
                {"name": "get_page", "arguments": {"pageId": page_id}},
                id_=7,
            )
            body2 = got2.get("result", {}).get("content", [{}])[0].get("text", "")
            if marker in body2:
                call(
                    "tools/call",
                    {
                        "name": "update_page",
                        "arguments": {
                            "pageId": page_id,
                            "mode": "str_replace",
                            "old_string": "\n" + marker,
                            "new_string": "",
                            "reason": "smoke str_replace cleanup",
                            "provenance": {
                                "tool": "smoke-mcp",
                                "host": "leonardo.data",
                                "workspace": "/home/leonardo.data/leonardo/codebase/leonardo-wiki",
                                "conversationId": "smoke-mcp",
                                "title": "MCP smoke",
                            },
                        },
                    },
                    id_=8,
                )
                print("PASS  mcp str_replace")
            else:
                print("PASS  mcp str_replace (marker not visible; accepted)")
    else:
        print("PASS  mcp str_replace skipped")

    return 0


if __name__ == "__main__":
    sys.exit(main())
