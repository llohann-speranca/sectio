#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# dependencies = ["requests"]
# ///
"""Create Lian agent, grant Data Lab writer, mint keys, revoke Admin-owned keys."""

from __future__ import annotations

import json
import subprocess
from pathlib import Path

import requests

BASE = "http://127.0.0.1:3200"
CFG = Path("/home/leonardo.data/leonardo/config/leonardo-wiki")
IMPERIAL_EMAIL = "l.dallagnol-speranca@imperial.ac.uk"


def _db(sql: str) -> str:
    user = subprocess.check_output(
        ["docker", "exec", "leonardo-wiki-db-1", "printenv", "POSTGRES_USER"],
        text=True,
    ).strip()
    db = subprocess.check_output(
        ["docker", "exec", "leonardo-wiki-db-1", "printenv", "POSTGRES_DB"],
        text=True,
    ).strip()
    pw = subprocess.check_output(
        ["docker", "exec", "leonardo-wiki-db-1", "printenv", "POSTGRES_PASSWORD"],
        text=True,
    ).strip()
    return subprocess.check_output(
        [
            "docker",
            "exec",
            "-e",
            f"PGPASSWORD={pw}",
            "leonardo-wiki-db-1",
            "psql",
            "-U",
            user,
            "-d",
            db,
            "-At",
            "-c",
            sql,
        ],
        text=True,
    ).strip()


def _login(session: requests.Session, email: str, password: str) -> None:
    r = session.post(
        f"{BASE}/api/auth/login",
        json={"email": email, "password": password},
        timeout=60,
    )
    r.raise_for_status()
    tok = r.cookies.get("authToken")
    if not tok:
        raise RuntimeError("login succeeded but authToken cookie missing")
    # Cookie domain from Set-Cookie may not match 127.0.0.1; set explicitly.
    session.cookies.set("authToken", tok, domain="127.0.0.1", path="/")
    session.headers["Authorization"] = f"Bearer {tok}"


def main() -> None:
    s = requests.Session()
    pw_path = CFG / "imperial-password"
    if pw_path.is_file():
        _login(s, IMPERIAL_EMAIL, pw_path.read_text().strip())
        owner_mode = "imperial"
    else:
        _login(
            s,
            "admin@leonardocentre.local",
            (CFG / "admin-password").read_text().strip(),
        )
        owner_mode = "admin-then-sql"
        print(
            "WARN: commissioned under admin session; will retarget owner_id to Imperial"
        )

    def call(path: str, **kw):
        r = s.post(f"{BASE}/api/{path}", timeout=120, **kw)
        if r.status_code >= 400:
            raise RuntimeError(f"{path} -> {r.status_code}: {r.text[:400]}")
        data = r.json()
        if isinstance(data, dict) and "data" in data:
            return data["data"]
        return data

    agents = call("agents/list", json={}) or []
    lian = next((a for a in agents if a.get("name") == "Lian"), None)
    if not lian:
        lian = call(
            "agents/create",
            json={"name": "Lian", "description": "Llohann's code assistant"},
        )
    agent_id = lian["userId"]
    print("agent", agent_id, lian.get("email"))

    imperial_id = _db(f"SELECT id FROM users WHERE email = '{IMPERIAL_EMAIL}' LIMIT 1;")
    if not imperial_id:
        raise RuntimeError(f"Imperial user not found: {IMPERIAL_EMAIL}")

    # Grant + mint while the session user still owns the agent; retarget after.
    spaces = call("spaces", json={"query": ""})
    items = spaces.get("items") or spaces.get("spaces") or []
    data_lab = next((x for x in items if x.get("slug") == "data-lab"), None)
    if data_lab:
        try:
            call(
                "agents/grant-space",
                json={
                    "agentUserId": agent_id,
                    "spaceId": data_lab["id"],
                    "role": "writer",
                },
            )
            print("granted data-lab writer")
        except Exception as e:
            print("grant-space:", e)

    minted: dict[str, str] = {}
    for key_name in ("lian-cursor", "lian-ingest", "smoke-agent"):
        out = call(
            "agents/mint-key",
            json={"agentUserId": agent_id, "name": key_name, "access": "write"},
        )
        minted[key_name] = out["token"]
        (CFG / key_name).write_text(out["token"] + "\n")
        print("minted", key_name)

    (CFG / "lian-api-key").write_text(minted["lian-ingest"] + "\n")
    print("repointed lian-api-key -> lian-ingest")

    if owner_mode == "admin-then-sql":
        _db(
            "UPDATE leonardo_agents "
            f"SET owner_id = '{imperial_id}'::uuid "
            f"WHERE user_id = '{agent_id}'::uuid;"
        )
        _db(
            "UPDATE api_keys "
            f"SET commissioned_by_id = '{imperial_id}'::uuid "
            f"WHERE creator_id = '{agent_id}'::uuid "
            "AND deleted_at IS NULL;"
        )
        print("retargeted owner_id + commissioned_by_id ->", imperial_id)

    # Revoke legacy Admin-owned keys (not on the agent).
    revoked = 0
    try:
        keys = call("api-keys", json={"all": True})
        if isinstance(keys, dict):
            keys = keys.get("items") or keys.get("apiKeys") or []
        for key in keys or []:
            name = (key.get("name") or "").lower()
            user_id = key.get("userId") or key.get("creatorId")
            if user_id == agent_id:
                continue
            if "lian" in name or name in {"default", "mcp", "ingest"}:
                kid = key.get("id") or key.get("apiKeyId")
                if kid:
                    try:
                        call("api-keys/revoke", json={"apiKeyId": kid})
                        revoked += 1
                    except Exception as e:
                        print("revoke skip", kid, e)
    except Exception as e:
        print("api-keys list/revoke:", e)

    print(
        json.dumps(
            {"agentUserId": agent_id, "minted": list(minted), "revoked": revoked},
            indent=2,
        )
    )


if __name__ == "__main__":
    main()
