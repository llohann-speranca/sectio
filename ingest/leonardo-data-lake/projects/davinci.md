---
kind: page
repo:
  - leonardo-data-lake
  - rivellino-gpu
  - leo_pdf_parser
owner: Llohann Dallagnol Speranca / Marek Rei
---
> Ingest copy of `leonardo-data-lake/wiki/projects/davinci.md` (original federated wiki is never modified).

# DaVinci development

**Gen2 / DaVinci model work** — inference, training, GPU export. **Imperial on-prem GPU** is **exclusively** crawling + DaVinci inference + training new DaVinci models — not lake/platforms hosting ([[data-architecture]]).

GOLDEN / LC consolidation *code* (`leonardo-davinci-consolidation`) is **[[lc-consolidation]]**, not this hub. Path 1 of [[dataset-release]] *runs* that repo. [[company-matching]] *algorithm* stays on [[development]]. Decision: [[lc-consolidation-tree-2026-08-17]].

Monday To-Do left: **manual comparison** only (shareholder returns / optimal portfolio). Inference, pipeline troubleshooting, and post-catastrophe are Completed.

## Next agent action

User briefing 2026-08-13 (Monday writes authorized): lake inference + troubleshooting + post-catastrophe marked Completed. Remaining Monday To-Do is **manual comparison** (`1991969516`) — keep open. Automated SD comparison (`2830275844`) added as a sibling and marked Completed (Bharat/Sanjali; no Monday user ids). Live GOLDEN: Box `Leonardo Data / Data / GOLDEN Dataset`; **V2A = first DaVinci Gen2**. Model *code* to redeploy: Box `Leonardo Data / Dataset development and Research / davinci_gen2`. Consolidation *code* is [[lc-consolidation]]. Do not treat matcher *algorithm* work as an intake checklist item.

**Readiness:** `ask-human`  
**Definition of done:** Inference remainder done; QA tests; GPU code exported. This hub is Gen2 model / inference / training (code). GOLDEN consolidation *code* is [[lc-consolidation]]. Path 1 of [[dataset-release]] *runs* consolidation to integrate crawled reports into the dataset.

## Graph

- Depends on: _none_
- Blocks: [[dataset-release]]
- Tree: [[data-delivery]]
- Repos: `leonardo-data-lake`, `rivellino-gpu`, `leo_pdf_parser` (`leonardo-davinci-consolidation` moved to [[lc-consolidation]])

## Monday

- Board: https://leonardo-centre.monday.com/boards/1991942137
- Item ids: 1991969686, 1991969516, 1994094867, 2540916445, 2830275844
- Notes: Live write-back 2026-08-13 from user briefing. Hub status **In Progress** (parent-rollup): only the manual comparison remains To-Do. Bharat/Sanjali are not Monday users — automated comparison owners named in the update only.

| Parent | Status | Subitems / notes |
|--------|--------|------------------|
| [Inference on data lake](https://leonardo-centre.monday.com/boards/1991942137/pulses/1991969686) | **Completed** (group Completed) | All four subitems Completed (incl. 2nd list + remainder of lake) |
| [Manual comparison new vs old](https://leonardo-centre.monday.com/boards/1991942137/pulses/1991969516) | **KEEP OPEN** (To-Do, Not Started) | Shareholder returns / optimal portfolio — both Not Started |
| [Automated comparison new vs old](https://leonardo-centre.monday.com/boards/1991942137/pulses/2830275844) | **Completed** (sibling, not a replacement) | Bharat + Sanjali SD analysis vs old numbers; no Monday user ids to assign |
| [Things to be done post-catastrophe](https://leonardo-centre.monday.com/boards/1991942137/pulses/1994094867) | **Completed** | Model re-deployable from Box files + Marek's repo |
| [Troubleshooting the new pipeline](https://leonardo-centre.monday.com/boards/1991942137/pulses/2540916445) | **Completed** | Missing gvkeys + QA design/implement/run all Completed |

Completed earlier on this board: wait for DSI server, Bocconi files, train/test, architecture, training, pipeline integration, **Deployment**.

Raw inventury: `old/PM/briefings/monday-inventory.md`

## Repo skills to load

- `leonardo-data-lake` — `leonardo-data-lake` — `/home/llohann/leonardo/codebase/leonardo-data-lake/.cursor/skills/leonardo-data-lake/SKILL.md`
- `data-lake-pipeline` — `leonardo-data-lake` — `/home/llohann/leonardo/codebase/leonardo-data-lake/.cursor/skills/data-lake-pipeline/SKILL.md`

Local dispatcher: `.cursor/skills/hub-davinci/SKILL.md`

GOLDEN consolidation: `.cursor/skills/hub-lc-consolidation/SKILL.md`

## Sources

- `old/PM/briefings/monday-inventory.md`
- `old/PM/briefings/codebase-todos.md`
- `old/PM/briefings/sync-log.md`
- `old/RIVELLINO.md`, `old/KPIs_AND_STRATEGY.md`, `old/README.md` as relevant

## GOLDEN / Box (live)

Live GOLDEN datasets: Box **`Leonardo Data / Data / GOLDEN Dataset`**. **V2A is the first DaVinci Gen2 GOLDEN publish** (folder `v2A`, briefing 2026-08-13). Model *code* to redeploy is Box `Leonardo Data / Dataset development and Research / davinci_gen2` (not V2A). Consolidation pipelines that assemble GOLDEN rows are [[lc-consolidation]]. Do not copy GOLDEN files into git.
