---
type: plan
id: 2026-12-01-package-3-human-classes
created: 2026-12-01
updated: 2026-12-01
hub: leonardo-wiki
repos: ["leonardo-wiki"]
agent_ready: ask-human
chat: 7a4cd7e9-495a-4b6c-9028-f291b095516a
sources:
  - "wiki/ideas/2026-12-01-uat-type-kind-ispartof.md"
  - "docs/sectio.md"
  - "docs/leonardo/schema.yaml"
---

# Package 3: Human classes, isPartOf tree, subject-first re-ingest

Classes a human can decide (Hub, Team, Programme, Project, Service, Task, Reference, Proposal, Decision, Event, Person). Procedures are skills, not pages. Box files and GitHub repos are links on the pages that need them. Only Hubs are roots; the tree follows `isPartOf` with no folders. Monday holds task status and dates; the wiki holds task details, how they were done, and the page owner. An Ontology glossary page is generated from the schema and the MCP points to it. Re-ingest is subject-first with a human gate. Skills stay in git and are linked from hubs. Trust comes from verification (human, or agent with a named programmatic check) and a page owner who is a Person page. Chat provenance is recorded per write.

## Why (Sectio check of the live Data Lab space)

- 107 roots (rule 9), 90 parent/isPartOf mismatches, 69 folder scaffolds (rule 25, P4).
- P2 duplicates: `hub:` vs `system:` for 10 repos, plus "Moved" stubs. Knowledge is split by git folder, not by subject.
- gist class names make no sense to people. Class and Kind cannot be filtered.

## 0. Ideas filed (decided later)

No Monday pulse. See `wiki/ideas/`:

- **Organization tree in General:** Leonardo Centre, then Labs (as Teams), then People with `isPartOf` set to their Lab. The Data Lab space links to its Lab page through `isAbout`, because `isPartOf` stays within a space. `wiki/ideas/2026-12-01-organization-tree-general.md`
- **Top hubs:** decide later whether they mirror Box. The Data Lab roots below are provisional. `wiki/ideas/2026-12-01-top-hubs-vs-box.md`
- **Skills and AGENTS.md as wiki source of truth:** later, consider writing skills in the wiki and syncing them to `~/.cursor/skills`. Until then git stays their source of truth. `wiki/ideas/2026-12-01-skills-agents-wiki-sot.md`
- **Conversation export:** conversation ids recorded per write only resolve on the machine that holds the transcript. Exporting conversations is out of scope for this package. `wiki/ideas/2026-12-01-conversation-export.md`

## 1. Classes (schema v4)

Edit only `docs/leonardo/schema.yaml`. Drop gist. Each class has `label`, `id_prefix`, `kind` and `pick_when`. First match wins:

1. Did it happen at a point in time (meeting, mail, release)? Then **Event** (kind log).
2. Does it settle a choice that binds future work? Then **Decision** (kind decision).
3. Is it a person? Then **Person**.
4. Is it a group of people (lab, office)? Then **Team**.
5. Is it one unit of work tracked by a Monday item? Then **Task** (kind log).
6. Is it time-bound work toward an owned outcome? Then **Project**.
7. Is it ongoing work that spans several projects? Then **Programme**.
8. Does it serve a stakeholder on an ongoing basis (data lake, Retriever, help desk, dashboards, the wiki)? Then **Service**.
9. Is its job to say what goes under it? Then **Hub**. Only a Hub may be a root.
10. Is it an idea or plan not yet adopted? Then **Proposal**.
11. Otherwise, if it is a fact or definition someone looks up, it is a **Reference**.

There is **no Guide class**. A step-by-step procedure is a skill (git `SKILL.md`), linked from the page it operates through `externalRefs`.

Links, not pages:

- Everything that lives or is worked on outside the wiki goes in one property, **`externalRefs`** ("External references"). That covers GitHub repos, skills (`SKILL.md`), Monday items, Box folders, websites, and a cited chat. It replaces `mondayItem` and `sources`.
- The server derives each link's kind: `monday` (validated as `https://<tenant>.monday.com/boards/<b>/pulses/<i>`), `github-repo`, `github-skill` (path ends in `SKILL.md`), `box`, `chat`, or `other`. People see one field; machines filter with the virtual key `refKind`.
- Ingest provenance (git paths) is recorded in `page_history.reason` and the ingest manifest, never on the page.
- The gate applies only where it earns its keep: a Task needs a `monday` reference; a Decision needs `isAbout` an Event where it was decided, or one reference.

`wiki/decisions/2026-12-01-sectio-mondayitem.md` is superseded by the v4 Decision (`supersededBy`), and existing `mondayItem` values migrate into `externalRefs`.

Relation labels: Class, Part of, About, Also known as, Started, Ended, External references. Undeclare the relations nothing uses.

Record the deviation in `wiki/decisions/2026-12-01-leonardo-classes-v4.md` and in `docs/leonardo/README.md`.

## 2. Ontology glossary, skills, and process rules

- **Glossary.** On deploy, the ontology seeder upserts the Reference page `reference:ontology-glossary` from `schema.yaml`. The page is generated, never hand-edited. The MCP `instructions` and every typed Leonardo error include its URL.
- **Skills stay in git.** Each Hub, Project or Service lists the skills that operate it as `github-skill` links in `externalRefs`. No skill text is copied into the wiki.
- **Process rules** belong in AGENTS.md or a skill. There is no Ways-of-Working hub.

## 3. Tasks: Monday holds state, the wiki holds the work

- **Monday** holds dependencies, dates and status, and is where people get notified.
- **The Task page** holds the details, the dated updates and a closing "How it was done" section. It carries its Monday link in `externalRefs` and `isPartOf` its Project, Programme or Service.
- **Guardrails:**
  - The writer refuses status and date keys on a Task. A Task must have an `owner` (a Person page).
  - A page is created only when the item needs more than its title.
  - Task is kind log.
  - If "How it was done" repeats across tasks, it is promoted to a skill.

## 3a. Trust: verification and owner

- **Verification badge.** Reuses LT4 page verification (`page_verifications`).
  - A human verifies in the UI.
  - An agent verifies through MCP `verify_page`. It must state `method` and the check it ran, stored in `page_verifications.data`. Agent verification without a method is refused.
  - The badge reads "Verified by <name>" with a human or agent marker and the date.
- **Owner.** `owner` is the Person accountable for auditing the page. It must point at a Person page (`OWNER_NOT_PERSON` otherwise).
  - Every class may carry `owner`. It is required on Task, Hub, Programme, Project, Service and Decision. Where it is absent, the effective owner is the nearest ancestor's owner.
  - On a Task, `owner` is the accountable person; Monday's people column should name the same person.
  - A Person page carries `email`, which maps to the workspace user.

## 3b. Chat provenance: per write, many conversations

A page is touched by many chats. That is a property of each write, not of the page.

- **Migration:** add `page_history.provenance` (jsonb): `{ tool, host, workspace, conversationId, title? }`. Who acted is known from the API key (the seat and its agent).
- **MCP writes** require `provenance` next to `reason` (`PROVENANCE_REQUIRED`). The conversation id is mandatory; the title is optional.
- **Reading:** the page details panel and MCP `get_history` list the distinct conversations. The `externalRefs` chat kind stays for a human-cited origin chat.
- Conversation export is an idea only (section 0).

## 4. Roots and tree

- **Data Lab roots (provisional):** Data Delivery, Data Development, AI Automation, Platforms and infrastructure. There is no Codebase hub and no Ways-of-Working hub.
- Each root carries a "what goes here / what does not" paragraph, plus its repo and skill links in `externalRefs`.
- **Server:** the parent derives from `isPartOf` within the same space (`CROSS_SPACE_PARENT` otherwise). A root must be a Hub (`ROOT_NOT_HUB`). `MISSING_PARENT` returns suggestions.
- **UI:** a sidebar move sets `isPartOf`.
- **Agents:** MCP `get_tree(depth)` returns the outline; old ids resolve through `altLabel`.

## 5. Re-ingest: subject-first, then tree

**Original files** are the git markdown files under `leonardo-*/wiki/**`. **Target pages** are the pages after reorganisation, chosen by subject. One target can draw from several files (merge), and one file can feed several targets (split).

1. **A. Inventory.** Per file, extract subjects, sections, mentioned ids, repos, Box refs, skills, and a class candidate. Output: `subjects.jsonl`.
2. **B. Target pages.** Group sections by subject. Process-rule sections go to the AGENTS.md/skills report. Output: `targets.jsonl`.
3. **C. Hierarchy.** Seed the roots, then place each target under the narrowest Hub, Programme, Project, Service or Team it is about. `parent_rule` is recorded only in the manifest. Output: `tree-proposal.md`.
4. **Gate.** Human reviews roots, merges, splits, inferred parents. Accepted choices go into `deploy/organization.yaml`.
5. **D. Apply.** Upsert under old ids, with the new id plus `altLabel`; re-parent; soft-delete scaffolds, duplicates and Source/System pages.

## 6. Filters and badge

- A Class filter on `type`. The Docmost "Type" menu (Pages / Attachments) is unchanged.
- `kind` becomes a virtual filter key, also in MCP.
- Badge only "Decision" or "Log"; "Type" shown as "Class".

## 7. Tests, deploy, acceptance

- Specs for classes, gates, tree errors, owner, verification, provenance, `externalRefs`, glossary, filters.
- Live: roots match the approved list; 0 parent/isPartOf mismatches; 0 pages without an id; 0 duplicate subjects; 0 Source/System pages; glossary exists; filters work; smoke green.
- Bump to `0.1.0-leonardo.10` and deploy. Human UAT, then agent UAT: create a Task page from a Monday item using only the glossary and `get_tree`.
