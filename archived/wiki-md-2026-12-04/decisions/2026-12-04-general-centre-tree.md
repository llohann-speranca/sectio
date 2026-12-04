---
id: decision:2026-12-04-general-centre-tree
type: Decision
title: Centre tree in General before Box tier A
decidedOn: 2026-12-04
owner: person:llohann
isPartOf: hub:leonardo-wiki
isAbout:
  - hub:leonardo-centre
externalRefs:
  - chat · cursor · 7a4cd7e9-495a-4b6c-9028-f291b095516a · 2026-12-04 · session 7a4cd7e9-495a-4b6c-9028-f291b095516a · title "Centre tree before tier A"
---

# Centre tree in General before Box tier A

Box tier A is ingested as information into the General space. One batch becomes one page. The files are sources on that page. Nothing from these batches is ingested into the Data Lab space, and a file does not become a page.

The tree exists before that ingest. A batch page is part of the narrowest page below, not of a broader area when a narrower one exists.

Decided from the first batches (governance through RCL), then applied to the batcher parents.

## Tree

- Leonardo Centre
  - Governance — Centre monitoring / Imperial reporting (`01 Governance`)
  - Strategy — strategy days, IC strategy, partnerships, business development, loose strategy documents, and the five-year report (even though that Box path sits under Communications)
  - Labs
    - Business for Impact — case studies, tools, centre research under that folder. Not BIL.
    - Business Impact Lab — both `LABS/Business Impact Lab (BIL)/` and the nested copy under Business for Impact
    - Market for Impact — residual modelling under that folder
    - Social Impact Lab — Social Impact material that Box stored under Market for Impact
    - Impact Finance Lab — impact-finance maturity under Market for Impact Modelling
    - Leadership Lab — CSO, CD&R, LYS, assessments, literature, CEL, LIASE (batch pages hang here; no extra hub per stream yet)
    - Data Lab (`programme:centre-data-lab`) — Box Data Lab notes and annotation codebooks. Not the Data Lab space root.
    - Systems Lab → RCL pipeline — RCL project batches
    - Chemical, Country, Fashion (programmes already present; no tier-A batch in the first wave)
  - People
  - Research
    - Research agenda
    - Projects, including student projects
    - Papers
    - Grants
      - ERC 2025 — TRE application, interview, feedback
      - ERC 2026
      - BEST, ESRC, Made Smarter, and other grant packs hang on Grants (one batch = one programme page later)
      - Loose ERC files that are not year-scoped stay on Grants
    - Research data
      - Digital dataset — cleaned sustainability reports, sharing folder, residual digital-dataset notes
      - IRPs — student IRP data packs (not the Data Lab IRP 2026 product page)
      - Indices, dataplan, relational database, data reports, other residual data
  - Output
    - summaries, non-academic output, and loose output files hang on Output
    - Publications — Box `08 Output/Publications` batches
    - Reports — Box `08 Output/Research Reports` batches
      - Decarbonising Plastics — market-model and methodology report packs

Papers, Projects, and Publications for the same stem stay separate pages (working paper ≠ project folder ≠ published pack). Cross-links come at ingest, not by collapsing batches.

## Batcher rules that follow

1. Nested `Business for Impact/Business Impact Lab (BIL)/` joins the BIL batch, not Business for Impact.
2. Market for Impact is split: Social Impact Lab paths and Impact Finance maturity paths leave the MFI residual batch.
3. Parents use `programme:centre-data-lab`, never `programme:data-lab` (that id is reserved for the Data Lab space).
4. Governance monitoring parents `hub:governance`, not the Centre root.
5. ERC 2025 / 2026 batches parent those project pages under Grants.
6. Digital-dataset batches parent `hub:digital-dataset`; IRP data parents `project:irps-data`.
7. Auto `publication-*` parents `hub:publications`; auto `report-*` parents `hub:reports`.
8. The two Decarbonising Plastics report batches parent `project:decarbonising-plastics`.
