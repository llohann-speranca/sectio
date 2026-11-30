---
kind: page
hub:
  - dataset-release
  - data-architecture
  - company-matching
date: 2026-10-08
---
> Ingest copy of `leonardo-data-lake/wiki/sources/mail-data-infra-new-collections-2026-10-08.md` (original federated wiki is never modified).

# Re: Data infrastructure meeting (2026-10-08)

**From:** Llohann (to thread; Lian instructed to add TODO items)  
**Also on thread:** Matteo Burato, Marek Rei, Sazina Azam  
**Hub:** [[dataset-release]] (slice); related [[data-architecture]] / [[2026-09-23-marek-lake-handover]]

## Claims (mail only)

1. **Option 2 chosen** (Llohann): map Matteo’s md5→gvkey/year table onto existing davinci2 output using md5 keys — not a full reprocess / new-collection rebuild of those PDFs. Marek had proposed this; Matteo OK with Option 2.
2. **Hashing still open:** Llohann asked Matteo/Marek to decide; suggested Marek may decide because he will own the process.
3. **Year convention:** normal convention = fiscal year; period end useful as metadata if repackaged as a new ship (Matteo); Llohann called adding period end a good point.
4. **Matteo high-trust subsample:** ~40k md5→gvkey/year; ~2–3% error estimate; original file >100k with duplicates; ~10–15k md5s left out; further sample locked behind manual annotation; release can happen without those.
5. **New batch:** ~14k new SR.com reports waiting to be processed; delivered a few days ago.
6. **Compustat universe:** Llohann needs Matteo’s Compustat universe used for ISIN→GVKEY on Matteo’s shared Box folder.
7. **Marek waits** for Llohann’s tables; release will also use crawled collections, not only the purchased whitelist.
8. **Lian:** add all items to the TODO list (personal board).

## Not invented

No Box paths, SR delivery folder names, trust scores, or file names beyond what the mail states.
