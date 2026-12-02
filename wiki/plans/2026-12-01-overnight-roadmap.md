---
type: plan
id: plan:2026-12-01-overnight-roadmap
date: 2026-12-01
status: in progress
hub: leonardo-wiki
---

# Overnight: ingestion and roadmap

Chat `7a4cd7e9-495a-4b6c-9028-f291b095516a`. Cutoff is not taken. This file is the working record.

## UAT

A person runs this in the morning on https://wiki.leonardocentre.org. An item fails if the click and the MCP call disagree.

1. Sign in. Data Lab opens. The sidebar shows Data Lab, and under it Data Delivery, Data Development, AI automation, and Platforms and infrastructure.
2. Open Systems Lab. The page says Walter Lerchner is the owner. Open Walter's page. It has an email and a Monday link, and it does not say he owns the lab.
3. Search "data" in the UI and with MCP `search_pages`. The same pages come back for the same words.
4. Class filter: choose Decision. A Hub does not appear.
5. `deploy/smoke-mcp.py` exits 0 against `http://127.0.0.1:3200/mcp`.
6. The Ontology glossary page exists and opens: https://wiki.leonardocentre.org/s/data-lab/p/V5d272BrYm under Leonardo Wiki.

Agent UAT is that smoke script plus one `get_page` and one refused write (a non-hub with no `isPartOf` returns `ROOT_NOT_HUB`).

## Acceptance criteria

Met means tested on this host tonight. Not met means the package is not done.

| Package | Criterion | Tonight |
|---|---|---|
| MCP | Smoke exits 0. Read tools return pages. A write without `isPartOf` on a non-hub is refused. | Met for the script. Cursor must be reloaded to use the loopback URL. |
| Person contact | A Person write without email or an external reference is refused. The six people pages have both. | Gate is in code, not in the running image. Pages are live. |
| Ingestion | Reviewed parents that do not need a human are in the live tree. Unique sentences from dropped decisions are on the parent before any delete. | Partial. Drops not applied. |
| R1 phase 2–3 | Saved queries, query view, OR groups. Same results in UI and MCP. | Server, MCP, query view, editor block, and OR groups are in git. Not in the running image. |
| R2 | Every agent write in the amendment register has a reason. | Register, note, 24-hour edit, and the Describe change button are in git. The leave-page prompt is not. Not in the running image. |
| R3 | Parity test passes with written exemptions. | Parity test passes (4 tests). Not in the running image. `restore_version` and `get_attachment_text` have no server route, so they are not tools. The property-definition admin page and the API-key audit view are not built. |
| R4 | Supersede transaction, search hides superseded pages. | Transaction, search, query, and list_pages exclusion are in git. Not in the running image. The page menu that opens a pre-filled successor is not built. |
| R5 | Ended pages drop out of default search. Owner inherits. | Search, query, and list_pages exclusion, owner inheritance, and the daily notice are in git. Not in the running image. |
| R6 | `contradicts` opens a conflict page. An agent cannot resolve one alone. | Opening, the Conflicts list, and the resolve gate are in git. The nightly `asserts` comparison is not built. Not in the running image. |
| R7 | Default search is kind page and scope own. | Search, query, and suggestions hide decisions, logs, and learned pages unless asked. Not in the running image. The in-editor AI search does not retrieve pages. |
| R8 | Restore drill recorded. Upstream merge drill written. SSO. | The restore script found no dump. The upstream steps are written. Disk health and the Claude token cap are in git. SSO still needs Imperial IT. Not in the running image. |
| R9 | Skills point at this wiki. Content move is a cutoff decision. | Skills call the wiki MCP. Markdown stays in git. The key stays outside git. |

## Packages and branches

Each package is a branch off `leonardo`, one commit per step. `leonardo` receives a merge only when that package's criterion is met.

1. `wp/mcp-health` — smoke sends provenance and treats the root gate as a pass.
2. `wp/person-contact` — Person requires email and one external reference.
3. `wp/cross-space-parent` — a Hub in another space may be `isPartOf` without becoming the sidebar parent. Not deployed.
4. Ingestion of reviewed parents stays on the live wiki. Deletes wait until the five unique sentences are copied.
5. R1 through R9 are merged on `leonardo`. SSO is not built. The property-definition screen and the API-key audit view named in R3 are not built. The nightly asserts comparison named in R6 is not built. The leave-page prompt named in R2 is not built. The supersede menu named in R4 is not built. None of this is in the running image.
6. Upstream `lt4/main` merges last, after the malice review below, and only onto the integration branch once the packages above that are code are merged.

## Decisions taken

1. The cutoff is not taken. Markdown stays. Nothing is archived.
2. Cursor on this host uses `http://127.0.0.1:3200/mcp` instead of the public wiki URL. The public URL still serves everyone else.
3. The smoke test does not rewrite the Data Lab hub. A random search hit that fails `ROOT_NOT_HUB` counts as the writer gate working.
4. Megazord and the relational database are not moved. Their pages say Data Delivery. The accepted roots say Data Development.
5. Llohann named the programme owners. Business Impact is Mojtaba Nouri, Chemical is Noah Maurer, Country is Ibrat Djabbarov, and Leadership is Frank Brueck. Social Impact is Kevin. The Imperial people page lists no Kevin, so that owner is not written yet.
6. Llohann owns the Caddy page and maintains it. The system stays co-owned. The owner field is `person:llohann`.
7. `hub:data-lab` stays in the Data Lab space. Moving it to General needs a deploy of the cross-space rule and a membership the agent does not have.
8. Decision pages that only repeat their parent are not deleted. Five sentences exist only on those pages.
9. Upstream is not merged and not run. The fetched `lt4/main` is eight commits (v1.13.0 and v1.14.0): LT4-Docs client, Android packaging, and `.lt4docs` base export/import. The new server export/import has no `eval`, no shell, and no live network call. The only `base64 -d` is the Android workflow writing a keystore from a GitHub secret. That workflow is not run here.
10. `origin/main` is the old Docmost history. Integration stays on `leonardo` until these packages merge. Upstream is not pulled onto `origin/main` tonight.
11. A saved-query block stores only the query id. Each reader loads rows under their own access. A public share drops the block. Markdown export says "Saved query" and does not include the rows or the id.
12. A filter list is AND. `{ any: [...] }` is OR of single filters. `{ not: [...] }` excludes a page that matches every filter in the group. Groups do not nest.
13. A reason is written onto the next version, not into the page. A contributor can change it for 24 hours. Someone who can read the audit log can change it later. The register omits a page the caller cannot read. The default policy still requires a reason from an agent.
14. Agent page verbs call the existing controllers. A new POST fails the parity test until it has a tool or a written exemption. `trash_page` never deletes permanently. `move_page` takes the fractional position from a sibling. `restore_version` and `get_attachment_text` wait until a route exists. Destructive and access tools need a write key, `confirm: true`, and an audit line with the API key id.
15. `supersededBy` and `supersedes` are written only by the supersede transaction. A hub or a page with no parent cannot be superseded. A second successor is refused. Search, query, and `list_pages` hide a superseded page unless `includeSuperseded` is set. A chain entry the caller cannot read is titled "restricted page". Unsupersede clears the link and leaves `actualEndDate`.
16. A page whose `actualEndDate` is before today drops out of search, query, and `list_pages` unless `includeEnded` is set. Today is still current. An absent owner comes from the nearest ancestor the caller can read. A property key that names a status, state, or stage is refused. The daily notice runs on the notification queue and writes one inbox row for the user whose email matches the person page.
17. Setting `contradicts` opens a conflict page under a Conflicts hub a person already created. The page records both sides and does not say which is right. `between`, `detectedBy`, `resolvedOn`, and `resolvedBy` are written only by that transaction. An agent closes a conflict only with `requested_by` and `request`. A person closes it with a reason. The nightly comparison of `asserts` is not built.
18. Kind stays derived from the class and is not stored. Scope is stored as own or learned, and absent means own. Search, query, and suggestions return ordinary own pages unless `kinds` or `scopes` asks for more. A kind or scope filter already on the request is left to do that narrowing. The page sidebar still shows every class.
19. The health check reports the wiki disk. At 90 percent full the check fails, which fails the existing uptime probe. Claude calls stop when the workspace has used its monthly token cap. The default cap is 200,000. A missing scope setting uses that default. The restore drill does not touch the live database. There is no dump yet, so nothing was restored. Upstream is still not merged.
20. `brain-query` and `brain-contribute` call the Leonardo Wiki MCP. The key stays in the file outside git. A tracked MCP example has the loopback URL and no bearer token. Federated markdown is not moved. The cutoff is not taken.

## Tomorrow morning

Needs Llohann. Do not guess.

- Reload Cursor so the wiki MCP uses loopback.
- Choose Megazord's hub and the relational database's class and parent.
- Confirm which Kevin owns Social Impact. The Imperial people page lists no Kevin.
- Say whether Data Lab the hub moves to General.
- Run the UAT clicks above.
- Decide the cutoff. Until then, do not archive markdown.
- Imperial Entra ID for R8, if SSO is in scope.
- After the packages that are code have merged, agree to merge the reviewed `lt4/main` onto `leonardo`.
