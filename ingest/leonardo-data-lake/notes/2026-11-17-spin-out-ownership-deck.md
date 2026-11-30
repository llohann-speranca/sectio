---
kind: page
hub:
  - dataset-release
  - data-architecture
  - davinci
date: 2026-11-19
---
> Ingest copy of `leonardo-data-lake/wiki/notes/2026-11-17-spin-out-ownership-deck.md` (original federated wiki is never modified).

# Deck — Dataset release and ownership

**Audience file:** final human revision, 19 November 2026 (7 slides).  
**Process SoT:** `schemas/lake_stages.md` (slides 1–5). This note records what the revision adds on top of that file.  
**Builder:** `wiki/notes/build_ownership_deck.py` does not yet match this revision (roadmap “why”, GDPR line, leftovers slide removed, “what we deliver”).

## Slides

1. Title — Dataset release and ownership. Locked baseline from Llohann, Marek, and Matteo. Spin-out and customers extend it.
2. **Overall flow** — Acquire → DaVinci process → Conflict resolution → QA → Release (or iterate). Same-priority clash → quarantine.
3. **Tasks by person** — Llohann (Bookkeeper) / Marek (ML) / Matteo (QA).
4. Loose coupling — `davinci-output` (Marek), `staging` (Matteo), `lake-final` (Llohann). `outputs/` = derived / decision-oriented data; contents not defined; may never be used.
5. Metadata quality today — high / low / discarded / quarantined bands. QA owns the metrics.

## Roadmap (slide 6) — not in `lake_stages.md`

| Step | Why it matters |
|------|----------------|
| Validate Walter processes | Company × report type × year claims (`walter_reports_canonical`). Already done and might be used in production. CEO-letter extraction is a later step, not this one. |
| Complete the annotation platform | Streamline QA and ingest annotation into the release. |
| Validate gen2 | Matteo still finds unexpected results. |
| Develop / adopt new company identifier (high priority) | Low-hanging fruit — vendor independence. |
| Develop / adopt new year and type identifier | Year is not a reliable DaVinci output. Type is unreliable and has high impact (Walter). |
| Further steps (lake migration, CEO letters, KPI extraction) | The 3-bucket design is not implemented yet, nor are those processes. |
| Documentation on server (internal + external-facing) | Single host for ops docs and customer-facing docs. |

**Data — GDPR.** GDPR on the lake, Box, and OneDrive. Claude processes data in the US on the fly; it is not retained for training.

## Monday ask (slide 7)

Leonardo operations only. Vehicles and customers are not in the model yet.

| Gap | Why it matters |
|-----|----------------|
| Define what we deliver | We sell indexes, not text and not raw reports. |
| Ownership, coverage, update frequency, recall | Contract attachment / third-party book. |
| Past report sources + future bridge | Contracts cannot rest on an undefined supplier. |
| Research and commercial quality | Same data stream, two uses. |
| Named lead + fixed decision windows | Bottom-up ownership debates took too long. |

Ask: which of these go on Thursday’s agenda, and who owns each by when.

## Left off this deck

Design leftovers stay in `schemas/lake_stages.md` → Open / next (davinci_output key name and `schema_version`, request-table schema, staging JSON mirror, same-model rerun preference, `provenance/` move). They are not Monday slides.
