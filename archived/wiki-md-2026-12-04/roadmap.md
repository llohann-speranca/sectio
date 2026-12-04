---
type: plan
id: roadmap
isPartOf: service:leonardo-wiki
---

# Leonardo Wiki roadmap

Copied from the v1 build plan. Update in place as items ship.

## Status (2026-11-30)

- **Platform:** Docmost LT4 — decided [[docmost-lt4-sot-2026-11-30]] (BookStack = UX eval only). Cutover rule: [[wiki-cutover-and-public-welcome-2026-11-30]].
- **R1 phase 1:** landed on `leonardo` (`5df0a6958`) — property filters in search UI / REST / MCP; options on definitions; public shares on. Still open: R1 phase 2 (saved queries / query view) and phase 3 (OR groups).
- **Upstream LT4:** `lt4/main` is at **v1.14.0** (8 commits ahead of our merge base). New work is mostly **not** on our critical path:
  - LT4-Docs **client** 0.2 → 0.3.2 (web-like editor, columns, math, tabs, offline databases).
  - Android APK / installer; `client-latest` pre-release.
  - `.lt4docs` export/import now includes **Bases** (properties, views, rows).
  - No MCP / share / search / Leonardo-properties changes — merge is optional before cutover for offline Bases / `.lt4docs` parity; not required for UAT ingest.

## Roadmap (after v1)

At the end of v1, this section is copied to `wiki/roadmap.md` in the repo. Each item lists its goal, data, server, UI, agent surface, tests, acceptance criteria and size (S is a few days, M about a week, L two weeks or more).

```mermaid
flowchart LR
  v1[v1 properties]
  r1[R1 filters]
  r2[R2 amend reason]
  r3[R3 parity]
  r4[R4 supersession]
  r5[R5 valid records and owner]
  r6[R6 conflicts]
  r7[R7 kinds and scope]
  r8[R8 ops hardening]
  r9[R9 brain and skills cutover]
  v1 --> r1
  v1 --> r2
  r1 --> r4
  r1 --> r5
  r1 --> r7
  r2 --> r4
  r4 --> r6
  r5 --> r6
  r2 --> r3
  r1 --> r3
  r3 --> r9
```

**Shared rules for every roadmap item:**
- Every new endpoint goes through the same page-access check as Docmost. Restricted pages never appear, and the item's tests extend the v1 leak suite.
- Every new verb ships in both the UI and MCP/API, or R3's parity test fails.
- Errors are typed: `{ code, message, details }` with HTTP 400 or 403. Codes are listed in `apps/server/src/leonardo/errors.ts`.
- Server code lives in `apps/server/src/leonardo/<feature>/`, client code in `apps/client/src/leonardo/<feature>/`, and migrations are named `YYYYMMDDTHHMMSS-leonardo-<feature>.ts`.

---

### R1. Filters on search and query (UI and agents) — size L

**Goal:** narrow search and browsing by declared page properties. Filters apply before ranking, never as a boost.

**Data**
- Reuses v1's `pages.properties` jsonb and its GIN index (`jsonb_path_ops`) for equality, membership and contains.
- When an admin declares a `date` key, the server creates `CREATE INDEX CONCURRENTLY idx_pages_prop_<key> ON pages (((properties->>'<key>')::date))`, and drops it if the key is removed.
- New table `saved_queries`: `id`, `workspace_id`, `space_id` (null means all spaces the viewer can read), `name`, `filters` jsonb, `sort` jsonb, `columns` text[], `owner_id`, `visibility` (`private` or `space`), and timestamps.

**Filter shape (one shape for API, MCP and saved queries)**
```ts
type PropertyFilter =
  | { key: string; op: 'eq' | 'neq'; value: string | boolean }
  | { key: string; op: 'in'; value: string[] }
  | { key: string; op: 'contains'; value: string }
  | { key: string; op: 'between'; value: { from?: string; to?: string } }
  | { key: string; op: 'exists' | 'missing' };
// Filters in a list combine with AND. OR groups come in R1 phase 3.
```
- `contains` applies to `text[]` and `page[]`, `between` to `date`, `eq`/`neq` to `text`, `bool`, `url` and `page`, and `in` to `text`, `page` and `text[]`.

**Server**
- `apps/server/src/leonardo/properties/property-filter.builder.ts` validates each filter against `property_definitions` and returns Kysely `where` clauses.
- In `apps/server/src/core/search/search.service.ts`, `searchPage()` gains `filters`. The builder output is added beside the existing creator and label clauses, before `orderBy('rank')`, so a filtered-out page can never rank in.
- The existing "browse by filters" branch (no query text, ordered by `updatedAt`) also accepts property filters.
- New `POST /pages/query`: `{ spaceId?, filters, sort?: { key | 'updatedAt' | 'title', dir }, columns?, limit, cursor }`. It returns pages with the requested property columns. Properties are sortable when they are `date`, `text` or `bool`.
- Saved queries get endpoints: `POST /saved-queries/create|update|delete|list|run`.
- **Errors:**
  - `UNDECLARED_KEY` returns `{ key, declared: [...] }`.
  - `FILTER_TYPE_MISMATCH` covers an operator that doesn't fit the key's type.
  - `INVALID_FILTER_VALUE` covers values such as a malformed date.
  - An empty result returns `[]`, with no fallback to unfiltered search.

**UI**
- `apps/client/src/leonardo/search/property-filter-menu.tsx` sits next to `creator-filter-menu.tsx` and `label-filter-menu.tsx` in `search-spotlight-filters.tsx`. Each filter shows as a chip with a typed editor (date range picker, page picker, multi-select drawn from values already used).
- Clicking a property value in a page's property panel opens search filtered by that key and value.
- New query view, route `/s/:spaceSlug/query` and workspace-wide `/query`: a table with chosen property columns, sorting, the filter bar, a "Save query" button, and saved queries in the sidebar.
- **Phase 2:** a "Query" editor block, a Tiptap node `leonardoQueryBlock` that embeds a saved query in a page as a live table. The block stores only the saved query id, and results are fetched under the viewer's own access.

**Agents**
- MCP `search_pages` gains `filters`.
- New MCP tools: `query_pages` (`filters`, `sort`, `columns`, `limit`, `cursor`), `list_saved_queries` and `run_saved_query`.
- REST mirrors these for scripts.

**Phases**
1. Filters in API, MCP and the search UI.
2. Query view, saved queries and the query block.
3. OR groups (`{ any: PropertyFilter[] }`) and negated groups.

**Tests**
- Unit tests on the builder, one per operator and type, plus the error cases.
- Integration: a page that would top the ranking but fails the filter never appears. A filter that matches nothing returns empty. An undeclared key returns 400 with the declared list.
- Leak: a restricted page that matches the filter never appears, including through a saved query shared to the space or through a query block.
- Performance: a filtered query on 50k seeded pages returns in under 300 ms at p95 on leonardo.data.

**Done when** a person in the UI and an agent through MCP get identical result sets for the same filter and query text.

---

### R2. Amend reason (like a commit message) — size M

**Goal:** a short reason attached to each version, shown in history and kept out of the page body.

**How versions are cut today:** `page-history-recorder.service.ts` `recordPageHistory()` creates a `page_history` row when the content or title has changed since the last version. Collaborative edits from several people collapse into one version, with contributors taken from `collabHistory.popContributors`.

**Data**
- `page_history` gains `reason text null`, `reason_author_id uuid null` and `reason_set_at timestamptz null`. A check constraint limits `reason` to 200 characters.
- New table `page_amend_notes`: `id`, `page_id`, `user_id`, `reason`, `created_at`. These are reasons written before the version is cut.
- New workspace setting `amend_reason_policy`: one of `optional`, `required_for_agents` (the default) or `required_for_all`.

**Server**
- `recordPageHistory()` takes pending `page_amend_notes` for the page, the same way it takes contributors, and writes them into `reason`. When several people left notes, it joins them as `name: reason; name: reason` and records the first author.
- REST `POST /pages/update` and MCP `update_page`/`create_page` accept `reason`. A write with a reason cuts a version straight away, so each agent write is exactly one version with its own reason.
- Under `required_for_agents`, an API or MCP write without a reason is refused with `REASON_REQUIRED`. Under `required_for_all`, the UI must collect one before the version is cut (below).
- New endpoints:
  - `POST /pages/amend-note` with `{ pageId, reason }`
  - `POST /pages/history/reason` with `{ historyId, reason }`, which a contributor can use within 24 hours, and an admin at any time. It is logged to audit.
  - `POST /amendments/list` with `{ spaceId?, pageId?, userId?, from?, to?, hasReason?, cursor }`. This is the amendment register.

**UI**
- A "Describe change" button in the page header next to History opens a one-line input and saves an amend note.
- When someone leaves a page they edited without a note, a non-blocking toast offers to add one. Under `required_for_all`, that becomes a modal instead.
- `history-item.tsx` shows the reason under the timestamp and contributors. `history-modal-body.tsx` shows it above the diff, and versions without a reason are marked "no reason". Contributors can edit the reason inline within 24 hours.
- An Amendments page per space and workspace (`/s/:spaceSlug/amendments`) shows the register as a table: page, version, who, when, reason. It filters by page, person, date and missing reason.
- The page body never shows reasons.

**Agents**
- `update_page` and `create_page` take `reason`.
- New tools: `list_amendments`, `set_version_reason` and `get_history`. `get_history` returns versions with their reasons, and overlaps with R3.

**Tests**
- A reason recorded before a version is cut lands on that version.
- Two editors' notes are joined into one reason.
- An MCP write without a reason is refused under the default policy.
- A reason can't be edited after 24 hours by a non-admin.
- Leak: the register never lists a restricted page.

**Done when** every agent write in the register has a reason, and people can add one in two clicks.

---

### R3. People and agents can do the same things — size M

**Goal:** every verb exists both in the UI and for agents.

**Matrix**
- From `apps/server/src/core/page/page.controller.ts`: `info`, `labels`, `labels/add`, `labels/remove`, `backlinks`, `backlinks-count`, `create`, `update`, `delete`, `restore`, `recent`, `recently-updated`, `created-by-user`, `trash`, `history`, `history/info`, `sidebar-pages`, `move-to-space`, `duplicate`, `move`, `breadcrumbs`.
- Plus comments, page permissions (`lt4/page-permission`), attachments, spaces, search, properties (v1), query (R1) and amendments (R2).

**New MCP tools** (in `apps/server/src/lt4/mcp/mcp-tools.service.ts`, or registered from `apps/server/src/leonardo/mcp/` to keep merges easy):
- **Tree:** `move_page`, `move_page_to_space`, `duplicate_page`, `get_breadcrumbs`, `get_children` (alias of `list_pages` with a parent).
- **Lifecycle:** `trash_page`, `restore_page`, `list_trash`.
- **Links:** `get_backlinks`.
- **Labels:** `list_labels`, `add_label`, `remove_label`.
- **Comments:** `list_comments`, `add_comment`, `reply_comment`, `resolve_comment`.
- **History:** `get_history`, `get_version`, `restore_version` (restoring requires `reason`).
- **Access:** `get_page_access`, `restrict_page`, `grant_page_access`, `revoke_page_access`. These are only allowed when the key's owner can manage the page.
- **Recent:** `list_recent`.
- **Attachments:** `list_attachments` and `get_attachment_text`. Upload comes in a later phase.

**Safety for agent verbs**
- Destructive or access-changing tools (`trash_page`, `restore_version`, all access tools, `move_page_to_space`) need a read-write key and `confirm: true`. Each call is written to audit with `api_key_id`.
- Creating a hub still follows v1's `requested_by`/`request` rule.

**Parity check**
- `apps/server/src/leonardo/parity/verbs.ts` lists each verb as `{ verb, ui: '<route or component>', agent: '<tool name>', exempt?: '<reason>' }`.
- A CI test, `parity.spec.ts`, does three things:
  1. It scans controllers for `@Post` routes and fails on any route missing from the manifest.
  2. It reads the registered MCP tools and fails on any tool missing from the manifest.
  3. It fails on any verb that has only one side and no exemption.
- Exemptions are for operations that make no sense for an agent, such as editing a profile avatar, and each needs a written reason.

**UI for things that were API-only:** a property definitions admin page (v1), the amendments register (R2), and the API key audit view.

**Done when** the parity test passes with only written exemptions, and the MCP doc (`docs/lt4/mcp.md`, plus an English `docs/leonardo/mcp.md`) lists every tool.

---

### R4. Supersession — size M

**Goal:** a newer page declares that it replaces an older one. By default, readers see only the current page.

**Data**
- Declared keys: `supersedes` (`page`) is set on the new page. `supersededBy` (`page`) and `actualEndDate` (`date`) are set by the server on the old page.
- People cannot edit `supersededBy` directly.

**Server**
- `POST /pages/supersede` with `{ oldPageId, newPage: { title, parentPageId, content, properties }, reason }`, or with an `existingNewPageId` instead. It runs as one transaction:
  - It checks that the old page exists, that the caller can edit both pages, and that the old page is not a hub (root page). Otherwise `UNRESOLVED_TARGET`.
  - It checks that the old page has no `supersededBy` and no past `actualEndDate`. Otherwise `SUPERSEDES_CLOSED`.
  - If the new page has an `actualStartDate`, it must not be before the old page's `actualEndDate`. Otherwise `SUPERSEDES_DATE_CONFLICT`. When the old page has no end date, the server sets it to the new page's start date, or today.
  - Following `supersedes` links must not loop back. Otherwise `CYCLE`.
  - It writes both sides and one amendment each (R2 reason required).
- One successor per page. A second claim gets `SUPERSEDES_CLOSED`.
- `POST /pages/unsupersede` with `{ oldPageId, reason }` is for anyone who can edit both pages. It clears both sides and is logged.
- Search, `list_pages` and query exclude superseded pages unless `include_superseded: true` is passed.
- `POST /pages/supersession-chain` returns the chain in order.

**UI**
- A banner above the property panel on a superseded page reads "Superseded by **X** on 2027-01-12". It is page chrome, not body text.
- The new page shows "Replaces **Y**".
- A "Supersede this page" action in the page menu opens a new page pre-filled with the parent and properties.
- A chain view in page details, and an "Include superseded" toggle in search and the query view.
- Sidebar items for superseded pages are greyed out, with a setting to hide them.

**Agents:** `supersede_page`, `unsupersede_page` and `get_supersession_chain`, plus `include_superseded` on `search_pages` and `query_pages`.

**Tests:** each refusal code, a concurrent double-supersede (only one wins), exclusion from default search, and leaks (the chain view never reveals a restricted successor's title; it shows "restricted page" instead).

---

### R5. Current records and owners — size S

**Goal:** a page records when it starts and ends being true and who owns it. By default, ended pages drop out of search.

**Declared keys:** `actualStartDate`, `actualEndDate` (both `date`) and `owner` (`ref` to a `person:` id). Planned dates are not part of the Sectio schema and are not used. Admins cannot declare a key whose name describes a state (`status`, `state`, `stage` and similar); those are refused with `STATE_KEY_REFUSED`.

**Server**
- Default search, list and query exclude pages whose `actualEndDate` is before today, and superseded pages (R4). `include_ended: true` brings them back.
- An absent `owner` is inherited from the nearest ancestor that has one. The API returns `owner` and `ownerInheritedFrom`.
- A daily job notifies the owner on the day an `actualEndDate` passes. It uses the existing Docmost notification queue.

**UI:** an "Ended" badge and a filter toggle, and the owner shown in the property panel with "inherited from X".

**Agents:** `include_ended` on search and query, and `get_owner`.

---

### R6. Conflicts — size M

**Goal:** when two pages disagree, that is recorded and given an owner. The system never decides which page is right.

**Data**
- Declared keys: `contradicts` (`page[]`); and on conflict pages `between` (`page[]`), `owner`, `detectedBy` (`text`), `resolvedOn` (`date`) and `resolvedBy` (user).
- Conflict pages live under a "Conflicts" hub per space, created by a person once per space.
- **Phase 2:** an `asserts` key (`object[]` of `{ about, field, value }`) for comparing specific claims.

**Server**
- Setting `contradicts` opens a conflict page automatically. `detectedBy` is `declared`, and the owner comes from R5's inheritance on the first page.
- **Phase 2:** a nightly job compares `asserts` on current pages. If two pages give different values for the same `about` and `field`, it opens a conflict page with `detectedBy: keyed`.
- Closing a conflict (setting `resolvedOn` and `resolvedBy`) is done by a person in the UI. An agent may close one only through the v1 `requested_by` and `request` pattern, and never on its own judgement.

**UI:** a conflict badge on both pages, linked to the conflict page; a per-space Conflicts list (open and resolved); and a "Resolve" action with a reason.

**Agents:** `list_conflicts`, `open_conflict` (allowed without a person asking, since detecting a conflict is allowed), and `resolve_conflict` (requires `requested_by` and `request`).

---

### R7. Page kinds and outside material — size S

**Goal:** decisions, event logs and outside material are kept out of everyday answers unless asked for.

**Declared keys:** `kind` (`text`, chosen from `page`, `decision`, `log`), `scope` (`text`, chosen from `own`, `learned`) and `isAbout` (`page[]`, which pages a page concerns). `kind` and `scope` use fixed lists managed in settings, not free text.

**Server:** default search, query and AI-chat retrieval return `kind = page` (or none) and `scope = own` (or none). `kinds: [...]` and `scopes: [...]` widen the results explicitly.

**UI:** kind and scope chips in the search filter bar, and a "Decisions" tab in page details listing decision pages whose `isAbout` points at the page.

**Agents:** `kinds` and `scopes` on search and query.

---

### R8. Operations hardening — size M

- **Restore drill:** each month, restore the latest `pg_dump` into a scratch stack on leonardo.data and run the smoke query and leak suite. Record the result in `wiki/log/`.
- **Upstream merge drill:** merge `lt4/main` weekly on a branch, run CI and the leak suite, then fast-forward `leonardo`. The steps are written in `docs/leonardo/upstream.md`.
- **Sign-in:** Imperial Entra ID (Azure AD) single sign-on through LT4's `sso` module, with SCIM provisioning if Imperial IT allows it. Otherwise invite-only email accounts.
- **Monitoring:** a health endpoint checked by the existing host uptime check, plus disk alerts on `/srv/leonardo-wiki`.
- **AI cost guard:** a per-workspace monthly token cap on Claude calls, with usage visible in admin settings.

---

### R9. Agents and skills switch to Leonardo Wiki — size M

Done in git. Not in the running image.

- `brain-query` and `brain-contribute` call this wiki's MCP. They do not write `/srv/brain-inbox`.
- `docs/leonardo/mcp.cursor.example.json` names the loopback URL and has no key. The key stays in `/home/leonardo.data/leonardo/config/leonardo-wiki/lian-api-key`. `scripts/install_lian_wiki_mcp.py` in leonardo-internal writes only a gitignored config.
- No `wiki/` markdown moved. Decision: [[2026-12-02-wiki-content-not-moved]]. The cutoff is not taken.

---
