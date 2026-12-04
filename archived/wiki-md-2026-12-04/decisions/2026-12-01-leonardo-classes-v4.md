---
id: decision:2026-12-01-leonardo-classes-v4
isPartOf: service:leonardo-wiki
type: Decision
title: Leonardo classes v4
decidedOn: 2026-12-01
owner: person:llohann
isAbout:
  - event:2026-12-01-package-3
externalRefs:
  - chat · cursor · 7a4cd7e9-495a-4b6c-9028-f291b095516a · 2026-12-01 · session 7a4cd7e9-495a-4b6c-9028-f291b095516a · title "Package 3"
supersedes:
  - determination:2026-12-01-sectio-mondayitem
---
# Leonardo classes v4

The vendored Sectio schema is a Leonardo deployment profile. Class names are the words a person uses to file a page. gist names (`KnowledgeConcept`, `System`, `Determination`, `SourceDocument`) are retired.

**Decision.**

1. Eleven classes, first match wins: Event, Decision, Person, Team, Task, Project, Programme, Service, Hub, Proposal, Reference. There is no Guide, Source, or Repository class.
2. Only a Hub may be a root.
3. One property, `externalRefs`, holds Monday items, GitHub repos, skills, Box files, websites, and a cited chat. It replaces `mondayItem` and `sources`. The kind of each entry is derived. Git paths stay in the write log.
4. A Task needs a Monday reference and an owner. It does not carry status or dates.
5. A Decision needs `isAbout` an Event, or one external reference.
6. `owner` may sit on any page and must be a Person page. It is required on Task, Hub, Programme, Project, Service, and Decision.
7. Trust is a verification (a person, or an agent that names the check it ran), not a citation on every page.
8. Which conversation touched a page is recorded on each write, not on the page.

`determination:2026-12-01-sectio-mondayitem` is superseded. Existing `mondayItem` values migrate into `externalRefs`.

Plan: `wiki/plans/2026-12-01-package-3-human-classes.md`.
