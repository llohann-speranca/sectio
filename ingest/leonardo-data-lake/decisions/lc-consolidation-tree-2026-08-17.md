---
kind: decision
date: 2026-08-17
---
> Ingest copy of `leonardo-data-lake/wiki/decisions/lc-consolidation-tree-2026-08-17.md` (original federated wiki is never modified).

# LC consolidation hub; development and AI-automation as peer trees

User 2026-08-17 (authoritative).

1. **Create [[lc-consolidation]].** Owns `leonardo-davinci-consolidation` completely. Connects to [[company-matching]] and to [[leonardo-nodes]]. Consolidation *code* leaves [[davinci]] (Gen2 model / inference / GPU only).
2. **Create [[ai-automation]]** as parent hub of the `leonardo-nodes` repository. Child [[leonardo-nodes]] stays the skill family.
3. **[[development]] is a tree**, same hierarchy as [[data-delivery]] — **not** branch B of data-delivery. Children: [[lc-consolidation]] and [[company-matching]].
4. **[[ai-automation]] is the same hierarchical level** as [[development]] (and [[data-delivery]] / [[labs-discovery]]).
5. **LC ingest** stays [[dataset-release]] on [[data-delivery]]: *run* consolidated processes after a crawl or a report-batch purchase. Do not put consolidation *code* or matcher *algorithm* on that checklist.

Related: [[dataset-release-ontology]], [[lc-ingest-name-2026-08-13]], [[data-platforms-2026-08-13]].
