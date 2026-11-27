---
id: spec:sectio
type: ContentExpression
title: "Sectio — the model"
isPartOf: hub:knowledge-systems
isAbout: [system:sectio, hub:knowledge-systems]
actualStartDate: 2026-11-08
sources:
  - chat, 2026-11-06 — the design session that set the rules
---

# Sectio — the model

What Sectio is, how a page is filed, what state means, and what a query may return. The interface is `door.md`; the
vocabulary is `schema/schema.yaml`.

## I — The rules

Requirements of the system. A rule stays in this document for as long as it holds: this is where its reader must see
it (P1), and a rule that lives only in a decision page is a rule nobody obeys. A rule is not a decision; a decision is
written only when a change binds future work or makes two pages disagree (rule 15).

### The paradigm

Four principles of placement. Every rule below is an instance of one of them; when a rule and a principle disagree, the
principle wins and the rule is rewritten.

- **P1 — Write it where it must be seen.** A statement lives in the document whose reader must open it to act on it. A
  change is made in the document where the change must be visible. Not in a log, not in a script, not in a decision
  that points back at the place it should have been written.
- **P2 — One subject, one page.** A page holds one thing, and that thing is written once. Two pages that describe the
  same subject are a defect, not a style.
- **P3 — As few documents as possible.** Prefer one long page to two short ones. Split only when a second reader must
  find a part without the whole, and split at the seam where that reader stops. Length is not the enemy; duplication is.
- **P4 — A node is earned.** A component stays a property of the page that states it until a second page points at it
  (rule 4). The tree carries finding, not prose.

### Store

1. **Markdown is the store.** One file, one node. The file is the truth; everything else is derived.
2. **Neo4j is the query engine.** It may be dropped and rebuilt from the files at any moment; nothing may be written
   there that is not in a file, except similarity edges and community labels.
3. **A single writer, exposed as a service** over stdio or HTTP. No free-hand edits to the vault by an agent.

### Nodes and edges

4. **One page yields one node.** A component inside a page (a behavior, a threshold, a row of a table) is a property
   of that page's node until a second page points at it (P4).
5. **Edges are declared in the page that asserts them**, in frontmatter, keyed by relation name.
6. **Targets are stable ids**, never titles: `hub:scrumban`, not `[[Scrumban]]`.
7. **One relation per meaning, and only one structural relation.** `isPartOf` = the part/whole relation, exactly
   one, and it carries the whole hierarchy. `isAbout` = subject matter, many.

### Hubs and filing

8. **A hub is a concept with no parent; a sub-hub is a concept with one.** Same type, same shape; "hub" is a
   position, not a class. **Depth is unlimited** — the tree is as deep as the material requires, and a part never
   appears as a top candidate in a query; it is reached through its parent.
   **Any page may own parts, and a part may own its parts.** `isPartOf` may name any page; depth is unlimited. There is
   no type for a part: a part is a page, and a page is a part only in virtue of the `isPartOf` it carries. A system may
   own parts, a document may own parts, and a part may own parts in turn.
   **The chain must end at a hub.** Every `isPartOf` chain ends at a page that is itself a hub — a page with no
   `isPartOf` of its own. A chain that closes on itself, or whose last link points at no page, is refused, not written.
   A corpus may have several hubs; a corpus is a container, not a page, so no corpus node is required or implied.
9. **Every page is either a hub or part of exactly one page.** A page with no `isPartOf` is a hub; a page with one is
   part of that page. It may point at many others.
10. **Narrower wins.** If a page could sit under two hubs, it belongs to the narrower one and points at the wider.
    "About us" is never a filing reason.
11. **A page that fits nowhere is a missing hub**, not a bad page. The writer proposes the hub; it never forces.
12. **Projects are Collections, not concepts. People are `Person` pages, not topics.**

### State and decisions

13. **A page states the current consequence; a decision holds the provenance.** The page says "the board is
    discontinued". Who, when and why live elsewhere.
14. **No status enums.** State is a dated fact, carried by `actualStartDate` and `actualEndDate`; `startDateTime` /
    `endDateTime` where the hour matters; the `planned*` variants where the date is a plan. A page writes the short
    name; `schema/schema.yaml` holds its provenance. A property named for a state is a status enum.
15. **A decision has one port, and the test picks it.** Two ports: the system's own documents, and a
    `Determination`/`Agreement` page.

    - **A rule of the system** is stated in the document that defines the system — this specification, the schema, or
      the door. A reader of that document must be able to obey it without following a link, and the commit carries why
      it changed. It is never a page.
    - **A `Determination` page** is written when the change binds future work or makes two pages disagree (§3.1 of the
      door): a policy, a scope, a reversal, an owner's call between options. The system's documents state what holds;
      they cannot record who chose it, when, or what lost.
    - **Everything else is a commit**: the reason is the commit message, and nothing goes in the page. A page carries no
      pointer to its commit and no pointer to a determination — git answers the first by path, and the second is an
      `isAbout` on a page of the `decision` class. A stored copy of either is a second statement of a fact that already
      has a home (P1, P3).

    The test is one question: **would this change make two pages disagree, or bind work not yet done?** If yes, it needs
    a page. If no, it is a commit, and the corpus gains nothing.
16. **Queries return the last valid record**, not the last written: `actualEndDate` absent or in the future, and no
    page claiming it as superseded.

### Truth and constraints

17. **Every rule, constraint and change is written where it must be seen** (P1): in the document whose reader must
    open it to act on it, in plain words. Never only in a script, never only in a decision, never only in a commit
    message. A rule found only by grepping another file is a documentation defect.
18. **Refusals.** No expansion of a source that says little. No prose about what could not be extracted. No type
    outside the closed list. No asserted edge without evidence.
19. **Mathematics is a top hub of its own**, not a sub-hub of data: it is a different mode of operation —
    supervision, long-form theory, teaching — with its own rhythm and its own artefacts.

20. **Sectio is the system, not a corpus.** Types, schema, writer, loader, query store — nothing else. Every
    corpus is a deployment: a `System` that `isBasedOn system:sectio`. Golden Ratio runs
    one, named **Sectio Empyrea** (nicknamed Empyrean, SE; formerly "brain"); the Leonardo Centre runs one, named
    **Leonardo Wiki**, on their own box, consent-gated.

21. **DEV is the source of truth; LIVE is a copy.** Sectio's specifications, schema, code, skills and tests live in
    the DEV tree and nowhere else. Deployment copies to a LIVE tree, atomically, stamped with `VERSION`, verified by
    the rejection suite and one smoke query, and reversible by a rollback verb. A hand edit on LIVE is a defect and
    the next deploy erases it. Data never deploys: every deployment rebuilds its graph from its own files.

22. **Ingestion and query run through an MCP.** Agents do not read the corpus with ad-hoc file access: they call the
    Sectio MCP for ingest, query and filing. Until the corpus has been ingested into the query store, queries read
    the Markdown files directly — the files are the truth, the MCP is the door, and the door opens when the graph is
    current.

23. **Hub creation is gated and loud, and a hub must justify itself.** No ingest, writer or agent creates a hub. A hub
    is added only together with an explanation of **what goes under it** and **why that cannot sit under an existing
    hub**; without that explanation it is not created. A page whose `isPartOf` names a hub
    that does not exist is refused with `UNRESOLVED_TARGET`, counted, and reported; a human creates the hub by writing
    its page, and the page is re-submitted. There is no quarantine bucket and no conversion path: a run that refuses
    any page exits non-zero. Silence is the failure mode this rule exists to prevent.

### The hub tree is corpus content

A deployment's tree of hubs belongs to that deployment. Sectio defines how a hub behaves — a concept with no parent,
exactly one `isPartOf`, no depth limit (rule 8) — and nothing about which hubs a corpus has.

### Provenance of this specification

Derived from the design session of 2026-11-06. The log events of that day are marked `op: design`; they record that the
requirements were set, and they are not Determinations.

---

24. **A chat source names where to find it.** A conversation source carries the platform, the chat and its thread, the
    date, the session id, and the session title. Without a session id the message cannot be found: write
    `session unknown`, and the gate refuses the page.
    `chat · telegram · 1181119868/28380 · 2026-11-08 · session 20261107_114412_e83da641 · title "Empyrea #1"`
    The title is the session's own title, read from the host's session store when the reference is written — never typed
    by hand, and `title unknown` when the store has none.

### What the corpus holds

25. **The corpus holds only what it must** (P3). A page exists for one of two reasons: a query must find it, or a
    citation must resolve to it. Anything else — a rule already stated, a draft, a document whose content the page that
    cites it already carries — is not a page. A rule is stated once, where its reader is (P2); a duplicate is closed,
    not kept in step.

### The two readers, the reason, and the grant

26. **Two readers, one surface.** Every capability serves a person and an agent. The door and the interface expose the
    same operations. A verb that exists only in a screen is not available to an agent; a verb that exists only as a
    call is not available to a person. Either one alone is a defect, not a limitation. Good user experience and good
    agent experience are requirements of the system, not of its front end.

27. **The reason for an amendment is registered, and it is not in the page.** Every write records why: the page id,
    the sha before and after, who wrote it, when it was written, and the reason in one sentence. The reason goes to an
    **amendment register** the door can query, and the interface never renders it inside a page — easy to reach, never
    in the front view. Git stays the truth of that reason; the register is a derived index over the commits and may be
    rebuilt from them. A page carries no copy of its own reason (rule 15).

28. **Access is granted per page.** A page carries its own access, and the door enforces it on read and on write. A
    corpus-level or notebook-level permission is not a substitute: a reader entitled to one page is not thereby
    entitled to its neighbours, and no query returns a page the caller may not read.

29. **Query filters on frontmatter, before it ranks.** Every query and every search may filter on any key the schema
    declares — one value, membership in a list, or a date range — and the filter is applied **before** ranking, never
    as a boost. A key the schema does not declare is refused with a typed error, not ignored. A filter that matches
    nothing returns nothing; it never silently widens the result set.

## II — Truth and resolution

**One rule, two moments.** Resolution is *recorded* at ingestion and *applied* at query.

- **At ingestion:** the **new page declares it** — `supersedes: <id>` in its frontmatter. The door never infers a
  supersession: not from a date, not from a title, not from a model.

  **The target is the page named in `supersedes` — never the id being ingested.** Two different pages are in play: the
  new one, whose id must not exist, and the older one it names. Ingest creates the first and does not replace either.
  An id that already exists is never overwritten: byte-identical content is skipped as `already-ingested`, different
  content is `OVERWRITE_REFUSED`. Supersession is not replacement; it is a recorded end on the old page and a link to
  the new one.

  On that declaration the door checks, and then writes both sides in one write:

  | Check | Refusal |
  |---|---|
  | the target exists and is a page that can be superseded — not a hub, not a log record | `UNRESOLVED_TARGET` |
  | the target is open: no `actualEndDate`, no `supersededBy` | `SUPERSEDES_CLOSED` |
  | the new page's `actualStartDate` is not before the old page's `actualEndDate`; when the old page has no end, the door writes the new page's `actualStartDate` as its `actualEndDate` | `SUPERSEDES_DATE_CONFLICT` |
  | the page is not its own target, and the chain does not loop | `CYCLE` |
  | the page declaring it is a `Determination` or `Agreement`, or names one in `determination:` | `DETERMINATION_REQUIRED` |

  The old page gains exactly two fields — `actualEndDate` and `supersededBy` — and loses none: its id, its type and its
  body are untouched. The new page keeps `actualStartDate` and `supersedes`. The pair is inverse, written together, and
  a half-written chain is refused rather than repaired. Nothing is deleted, and nothing is replaced.

  One target admits one successor: a second page that names an already-closed target is refused, so two claims to the
  same truth are a decision for the owner, not a race the writer settles.
- **At query:** the default returns the last **valid** record — `actualEndDate` absent or in the future, and not
  superseded.
  `history: true` returns the chain in order.
- **A conflict — how it is found.** Prose cannot be compared, so the system compares **keys**, and it says which of three
  levels it reached:

  | Level | Mechanism | What the answer says |
  |---|---|---|
  | **declared** | a page carries `contradicts: <id>` | `conflict: true`, both pages, the owner |
  | **keyed** | two valid pages assert the same `asserts` key with different values | `conflict: true`, both pages, the value each claims, the owner |
  | **overlap** | two valid pages share an `isAbout` subject and carry no keys | `overlap: true` — same subject, undecided; the system does not read the prose |

  `asserts` is a list of `{about, field, value}` on a page: the smallest unit a machine can compare. `contradicts` is a
  declaration, and a model may only *propose* one, marked as a proposal, never resolved by it.

  **A conflict is a page, not an edge.** It needs an owner, a detector, a date and a resolution, and an edge carries no
  properties — so the disagreement is written as `type: Conflict`, with `between: [<id>, <id>]`, `owner:`,
  `detectedBy:` and, when settled, `resolvedOn:` and `resolvedBy:`. Absence of `resolvedOn` means open. The flag a query
  returns is that page's id, so a conflict can be counted, assigned and closed like any other page.

  In all three the answer returns both pages and names the owner. It does not pick the newer one; recency is not truth.

**Owner.** Every subject has an owner: the role that holds the gate for it. The owner decides which document is
current. The owner is named on the page (`owner:`) or inherited from the hub's owning role.

**Edges carry no properties.** `isPartOf`, `isAbout`, `supersedes`, `contradicts` are named relations in frontmatter and
nothing more. A relation that needs an owner, a date, a state or a reason is a page that reifies it — a `Conflict`, a
`Determination` — and the pages it concerns point at it. That is rule 4 applied to relations.

**What may be automated:** three things only — expiry by date, traversal of `supersededBy`, and opening a `Conflict` from
keys or overlap. **What may not:** choosing the truth, and closing a `Conflict`. A machine may say "these
two disagree, and the owner is X"; it may not say "the newer one wins".

**Documents we cannot edit.** A document outside our control is ingested as a source page with `immutable: true`. It
is never edited. A determination that supersedes it points at it, and the immutable page is excluded from default
answers once superseded — that is how one clean documentation is kept when half the corpus cannot be touched.

---

## III — What a query may return

Two questions, asked separately: **what kind of page is it**, and **whose material does it hold**. One list cannot carry
both — it forces a precedence rule, and it leaves a decision about outside material unrepresentable, because a
`Determination` is not own or learned.

**Kind — `classes`, default `["page"]`.**

| Kind | What it holds | Derived from | Default |
|---|---|---|---|
| `page` | what the corpus asserts: concepts, systems, roadmaps, conflicts | any type not listed below | **returned** |
| `decision` | standing decisions and agreements | `Determination`, `Agreement` | asked for |
| `log` | what happened: events, contributions, ingest records | `Event` | asked for |

**Scope — `scope`, default `["own"]`, and it is asked only of kind `page`.**

| Scope | What it holds | Derived from | Default |
|---|---|---|---|
| `own` | the agency's own material | no `scope`, or `scope: own` | **returned** |
| `learned` | material taken from outside, with its source and review date | `scope: learned` | asked for |

**A decision is neither own nor learned.** It is ours by the act of deciding, whatever it decides about; a log record is
likewise what we observed or did. Scope describes material we hold, and a decision is not material we hold — it is what
we concluded from it. So the two axes never meet: `decision` and `log` are kinds, `own` and `learned` are scopes, and no
page is both.

**Why `learned` is not returned by default:** outside material informs an answer and does not stand as an answer. It is
one word — `scope: ["own", "learned"]` — and no default can add it for the caller.

**Why `decision` is not returned by default:** a decision is obtained deliberately, not blended into context. When the
question *is* about state — "what did we decide about X" — the caller asks `classes: ["decision"]` and gets the page, its
`actualStartDate`, and its owner.

**Why `log` is not returned by default:** an event says what happened, not what holds. A log answer is a search for a
record, and the caller must say so.

Aliases and pins are never returned. Consent-gated material returns `SCOPE_DENIED` without a grant.
