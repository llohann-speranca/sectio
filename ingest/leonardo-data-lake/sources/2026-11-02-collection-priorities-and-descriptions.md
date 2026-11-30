---
kind: page
hub:
  - dataset-release
date: 2026-11-02
---
> Ingest copy of `leonardo-data-lake/wiki/sources/2026-11-02-collection-priorities-and-descriptions.md` (original federated wiki is never modified).

# Collection descriptions

Generated **2026-11-03** from lake roster SoT `leonardo-data-lake/collections/registry/`.

Per collection: **collection_type**, optional **note**, and **description**.

Includes all registry collections, including the five tables delivered 2026-10-29 (`refinitiv_20261015`, `vendors_v5_20261015`, `pre_v14_crawl_20261015`, `large_companies_crawl_revision_20261015`, `vendors_20261008`) — marked **★** / noted below.

`davinci_data_v2` description left **blank** in this document (user request 2026-11-02).

SR.com batch descriptions refreshed 2026-11-03 from delivery-email dates — see [[mail-sr-com-deliveries-2025-2026]].

Companion CSV: `wiki/sources/2026-11-02-collection-priorities-and-descriptions.csv`.

## Roster

### `davinci_data_v9_manual_corrections`

- **collection_type:** `manual`

**Description**

> Manual PDF corrections batch (2023-09-26). Lake folder /srv/data/mrei/davinci/davinci_data_v9_manual_corrections (15 PDFs). Ad-hoc human fixes, not a purchase delivery — no match in report_purchase_orders/delivered_metadata. Priority 999 (preferred claim over crawled).

### `nikkei_20260408`

- **collection_type:** `manual`

**Description**

> Nikkei ESG / Japan corporate reports — first lake ingest batch (2026-04-08). Lake folder under davinci_gen2/processed_data/nikkei_20260408 (~15944 PDFs / 15874 unique md5). Partition of the Box delivered_metadata nikkei_metadata_*.parquet tables: md5 ∩ latest nikkei_metadata_20260622.parquet = 15866 (99.9% of collection; ~70% of delivered table). Priority 999. Companion batch: nikkei_part3_20260505 (union of both collections covers 100% of delivered md5s).

### `nikkei_part3_20260505`

- **collection_type:** `manual`

**Description**

> Nikkei ESG / Japan corporate reports — part-3 lake ingest batch (2026-05-05). Lake folder under davinci_gen2/processed_data/nikkei_part3_20260505 (~6925 PDFs / 6909 unique md5). Partition of the same Box delivered_metadata nikkei_metadata_*.parquet tables as nikkei_20260408: md5 ∩ latest nikkei_metadata_20260622.parquet = 6886 (99.7% of collection; ~30% of delivered table). Priority 999. Together with nikkei_20260408 covers 100% of delivered md5s (29 md5s in both collections).

### `refinitiv_revision_20260928`

- **collection_type:** `manual`

**Description**

> Manual-revision sample over refinitiv_urls_to_crawl_20250702: md5s not in purchased/annotated collections (priority_level > 100) that appear under multiple distinct pdfurls. Year mismatches are in refinitiv_year_mismatch_revision_20260929. Deliverable is an annotation-app path table (one row per md5), not yet the hash→(company, year, report_type) map.

### `refinitiv_year_mismatch_revision_20260929`

- **collection_type:** `manual`

**Description**

> Manual-revision sample over refinitiv_urls_to_crawl_20250702: md5s not in purchased/annotated collections (priority_level > 100) where input roster fyear ≠ lake predicted_report_year. Multi-URL collisions are in refinitiv_revision_20260928. Deliverable is an annotation-app path table (one row per md5), not yet the hash→(company, year, report_type) map.

### `sr_20260522`

- **collection_type:** `manual`

**Description**

> SustainabilityReports.com Enhanced Search Batch 1 — reports already present in their database (vendor metadata workbook SR_20260518.xlsx). Lake processed 2026-05-22; folder davinci_gen2/processed_data/sr_20260522 (7,250 PDFs). Download links for Batch 1 (and Batch 2) reissued by email on 22 June 2026 after original links expired. Matched to delivered_metadata/SR_20260518.xlsx via report_key = lake pdffilename stem = table filename stem (100% of collection; report_key column 97.4%).

### `sr_20260601`

- **collection_type:** `manual`

**Description**

> SustainabilityReports.com Enhanced Search Batch 2 — email received 1 June 2026 (Delivery: enhanced search results (batch 2)). Vendor package: 1,659 PDFs + metadata workbook metadata-b2.xlsx; bundle ~9.0 GB (enhanced-search verified set). Lake folder davinci_gen2/processed_data/sr_20260601 (1,658 PDFs). Fresh download links reissued 22 June 2026 after original links expired. Later related: 17 July 2026 supplemental recovery SR26-M016.zip (233 additional reports, full metadata spreadsheet; not charged) — not a separate lake collection yet. Matched to delivered_metadata/SR_20260601.xlsx via report_key = lake pdffilename stem = table filename stem (100% of collection; report_key column 99.0%).

### `sr_20260929`

- **collection_type:** `manual`

**Description**

> SustainabilityReports.com swap delivery for purchase-order cut sr_20260929 — vendor email thread RE: sr_20260929 Swap (delivery ~6 October 2026): 14,918 files of 16,107 requested + metadata (CSV and XLSX) + list of 1,189 omitted/superseded reports. Classification follow-up email ~18 October 2026: sr_20261018_classification.xlsx (~16,000 swap files). Upstream coverage package emailed 4 September 2026 (RE: Purchase order sr_20260827): sr_20260827_coverage_v2.zip (corrected coverage results / rematched figures / report manifests) — preparation workspace sr_metadata_20260827. Preparation selects null-md5 English IR/SR (gvkey, rfyear≥2018) from sr_metadata_20260827_merged not already covered by a purchased gpt2 Sustainability/Integrated Report in GOLDEN v2A1 (sr_*/cr_*/susreps_*). Consumer CSV rfyear follows the 28.10.2026 rule (leonardo-core rfyear-period-end-month-le-6-2026-10-28): prefer period_end/period_start; if period_end missing, vendors_fiscal_year then vendors_year. Frozen delivered swap metadata: s3://frozen-universes/sr_20260929/.

### `susreps_20250913`

- **collection_type:** `manual`

**Description**

> SustainabilityReports.com initial report delivery — email received 4 September 2025 (thread: Re: New inquiry SustainabilityReports.com). Package SR2025-1018.zip: vendor confirmed 5,443 files + metadata (ISINs, tickers, company information). Lake folder /srv/data/mrei/davinci/susreps_20250913 (5,439 PDFs; filenames ISIN_year). Matched to delivered_metadata/SR_20250708.xlsx via lake pdffilename stem = table filename (100% of collection; md5↔report_hash 99.9%). Note: table report_key uses company_key_year form and only overlaps ~10% — use filename, not report_key, for this batch.

### `cr_august_20250908`

- **collection_type:** `manual`

**Description**

> Corporate Register (CR) purchased reports — August 2025 coverage-gap delivery. Lake folder /srv/data/mrei/davinci/cr_august_20250908 (8588 PDFs). Matched to the union of delivered_metadata/CR_20250714 Incomplete Coverage.xlsx + CR_20250714 No Coverage .xlsx via report_key = PDF File Name stem (∩ 8573/8588 = 99.8% of collection; covers 99.7%+ of each table). Priority 888. Overlaps cr_reports_20250414 on ~1637 report_keys.

### `cr_reports_20250414`

- **collection_type:** `manual`

**Description**

> Corporate Register (CR) purchased reports — first delivery batch. Lake folder /srv/data/mrei/davinci/cr_reports_20250414 (9681 PDFs). Matched to delivered_metadata/CR_20250315.xlsx via report_key = PDF File Name stem = lake pdffilename stem (intersect 9658/9681 = 99.8% of collection; 99.8% of table). Priority 888. Overlaps cr_august_20250908 on ~1637 report_keys (re-deliveries / shared keys).

### `davinci_data_v11_2022_update_refinitiv`

- **collection_type:** `url`

**Description**

> Rebase of davinci_data_v11_2022_update Refinitiv/known-URL slice (search_rank=-1). Original nature: URL list from Simone 2022 update (refinitiv_pdfurl_updated_1023.csv). Replaces the mixed v11 collection for this slice — not a reprocess. Keep all URLs; existing PDF + gen1/gen2 JSON paths attached on the request table.

### `davinci_data_v5`

- **collection_type:** `url`

**Description**

> New reset of the DaVinci data.
> Starting clean with the Refinitiv list.
> This database includes only manually chosen URLs, no searching from Google.
>
> 2023-03-29 Added Refinitiv_updated_0223 as requested by Simone.

### `refinitiv_20261015` ★

- **collection_type:** `url`
- **note:** Included in 2026-10-29 Marek `v2A2_tables` delivery

**Description**

> Prepared as basic for releases after v2A1. Refinitiv-list / lookup md5s from davinci_data_v5 and the 2022 Refinitiv URL slice of davinci_data_v11_2022_update (search_rank = -1). Non-Refinitiv v5 remainder split to vendors_v5_20261015.

### `vendors_20261008` ★

- **collection_type:** `manual`
- **note:** Included in 2026-10-29 Marek `v2A2_tables` delivery

**Description**

> 2026-10-08 vendor high-trust release handoff to Marek. Unifies purchased/annotated vendor identity (CR/SR/Nikkei/susreps) as the current release collection replacing those source collections while they are under audition. Does not replace refinitiv_urls_to_crawl_20250702. Frozen at s3://frozen-universes/vendors_20261008/ (isin_md5_gvkey_high_trust.csv + gvkey-stripped sources/). Box packages under Shared Data for marek.rei@imperial.ac.uk. Recipe: leonardo-eda data_requests/marek.rei@imperial.ac.uk/20261010_vendors-20261008/.

### `vendors_v5_20261015` ★

- **collection_type:** `manual`
- **note:** Included in 2026-10-29 Marek `v2A2_tables` delivery

**Description**

> Prepared as basic for releases after v2A1. v5 lake md5s that are not Refinitiv-list matched (mostly Scenci CR_* basename fills from the former combined refinitiv_20261015 roster).

### `davinci_data_v11_2022_update_crawl`

- **collection_type:** `crawled`

**Description**

> Rebase of davinci_data_v11_2022_update crawl remainder (search_rank != -1). Original nature: company-name crawl list from Simone 2022 update (List_for_crawler_2022only_update.csv). Replaces the mixed v11 collection for this slice — not a reprocess. Existing PDF + gen1/gen2 JSON paths attached on the request table.

### `davinci_data_v13_2022_update_vol3`

- **collection_type:** `crawled`

**Description**

> Simone sent a list of companies on 27 May 2024 that should be re-crawled in order to try and find new reports from 2022.
> I will recrawl these, searching for both 2022 and 2023, as reports labeled 2023 can often be about 2022.
> Saving into a separate database.

### `davinci_data_v14_2023_update`

- **collection_type:** `crawled`

**Description**

> Crawling for 2023 now (+ putting 2024 into the search range)
> Received the input company list from Filippo on 6 Nov 2024.

### `davinci_data_v15_2024_update`

- **collection_type:** `crawled`

**Description**

> Crawling for 2024 now (+ putting 2025 into the search range)
> Received the input company list from Llohann on 7 August 2025.

### `davinci_data_v16_2024_update_part2`

- **collection_type:** `crawled`

**Description**

> 18 Sept 2025
>
> This is the second part of the 2024 update.
> Llohann sent the second batch of company names separately.
> This is for crawler_input_20250807_1.csv

### `davinci_data_v6_crawl`

- **collection_type:** `crawled`

**Description**

> First crawl. Company list from Simone. Multi years. Lake n=175080. search_rank value_counts (json_metadata_20260929): 1→45174, 2→57487, 3→72419. Priority 1, process_order 2.

### `davinci_data_v8_public_2021`

- **collection_type:** `crawled`

**Description**

> 2021 crawl. Company list from Simone. Lake n=33118. search_rank value_counts (json_metadata_20260929): 1→12448, 2→9466, 3→11204. Priority 1, process_order 3.

### `davinci_gen2_v2_crawl_2025_update_20251218`

- **collection_type:** `crawled`

**Description**

> 18 Dec 2025
>
> Llohann sent me two lists to crawl.

### `davinci_gen2_v3_crawl_2025_update_part_2_20260104`

- **collection_type:** `crawled`

**Description**

> Part 2 of 2025 crawling (companies not in the list yet)
>
> Input company list from Llohann (part 2 of 2025 crawling).

### `large_companies_crawl_revision_20261015` ★

- **collection_type:** `manual`
- **note:** Included in 2026-10-29 Marek `v2A2_tables` delivery

**Description**

> Prepared as basic for releases after v2A1. v14+ large-firm crawl revision (at_usd > 500) with governmental, educational, and other non-business pdfurl hosts removed.

### `pre_v14_crawl_20261015` ★

- **collection_type:** `crawled`
- **note:** Included in 2026-10-29 Marek `v2A2_tables` delivery

**Description**

> Prepared as basic for releases after v2A1. Crawl collections strictly between v5 and v14 (v6, v8, v11 crawl, v12, v13), annotation-pack quality filters without Compustat universe or at_usd, then governmental/educational/non-business pdfurl hosts removed.

### `bad_half_of_reports_not_reprocessed_20260523`

- **collection_type:** `reprocessing`

**Description**

> Final part of gen1-processed reports to be reprocessed. Reports with report_type_gpt2 == "Other". Lake folder davinci_gen2/processed_data/bad_half_of_reports_not_reprocessed_20260523 (~75431 PDFs).

### `davinci_data_v10_manual_private`

- **collection_type:** `manual_private`

**Description**

> 2023-10-19
> Data provided by Simone. Manually selected reports for private companies.
> Adding them into database v10
> /srv/data/scenci/CR_Sept_2023

### `davinci_data_v12_private_universe_2022_update`

- **collection_type:** `crawled_private`

**Description**

> 2023-12-18
>
> On 7 Dec 2023 Simone wrote:
> "Here is the list of the private firms to update the private universe for the reports referring to 2022. Could you create, like before, an additional output dataset with just these reports (calling it something like "private_universe_2022_update")?"

### `davinci_data_v7_private_firms`

- **collection_type:** `crawled_private`

**Description**

_(blank)_

### `davinci_gen2_v1_reprocessing_20251106`

- **collection_type:** `reprocessing`

**Description**

> 2025-11-06
>
> Reprocessing files from davinci gen1 with Davinci gen2.
> Llohann sent a list of file paths.

### `davinci_gen2_v4_reprocessing2_part1`

- **collection_type:** `reprocessing`

**Description**

> Llohann sent a list of file paths.

### `davinci_gen2_v5_reprocessing2_part2`

- **collection_type:** `reprocessing`

**Description**

> Llohann sent a list of file paths.

### `good_half_of_reports_not_reprocessed_20260523`

- **collection_type:** `reprocessing`

**Description**

> Final part of gen1-processed reports to be reprocessed. Reports with report_type_gpt2 != "Other". Lake folder davinci_gen2/processed_data/good_half_of_reports_not_reprocessed_20260523 (~65113 PDFs).

### `probs_for_llohann_20240611`

- **collection_type:** `reprocessing`

**Description**

> 2024-06-11
> Llohann gave me a file with paths to local pdfs, for which he would like output that contains sentence-level probabilities.
>
> Once done, I deleted the json and pdf files.

### `sdg_bias_investigation_20221122`

- **collection_type:** `evaluation`

**Description**

> Evaluation in order to break down identification and classification by SDG type.
>
> Crashes as the meta-classifier but that's fine, don't need it.
>
> Need to set whether to process over all documents or just those containing SDG annotation

### `walter_pdfs_20251205`

- **collection_type:** `reprocessing`

**Description**

> 2025-12-05
>
> Llohann sent an email with 23k pdf paths that Walter requested to be processed by davinci gen2

### `walter_probabilities_20250624`

- **collection_type:** `reprocessing`

**Description**

> 2025-06-24
> Llohann sent me a list of pdfs for which I'll generate sentence-level probabilities, for Walter.

### `walter_probabilities_20250925`

- **collection_type:** `reprocessing`

**Description**

> 2025-09-25
>
> Llohann sent a link to a zip file, to process with probabilities for Walter.
>
> https://imperiallondon.sharepoint.com/:u:/r/sites/data-team-MS/Shared%20Documents/Shared%20Data/IRP%202025/w.lerchner@imperial.ac.uk/Website%20Crawling%20for%20the%20158%20Companies/Web_crawling_only_pdfs.zip?csf=1&web=1&e=qVagN8

### `walter_probabilities_20250928`

- **collection_type:** `reprocessing`

**Description**

> 2025-09-28
>
> Llohann sent a file with file paths, to output probabilities for Walter

### `walter_reports_20250808`

- **collection_type:** `reprocessing`

**Description**

> 11 August 2025
>
> Walter asked me to process some pdfs.
> No probabilities required.
> Llohann put them into a single file all together.
>
> Note: later turned out that probabilities were required so the files were processed again

### `walter_reports_canonical_20261029`

- **collection_type:** `reprocessing`

**Description**

> 2026-10-29
>
> Walter reports_canonical (104,056 md5s) with fiscal_period_* / fiscal_year joined from reports. Frozen for lake-final metadata claims (inferred Walter classification).

### `82_reports_for_llohann_20240711`

- **collection_type:** `manual`

**Description**

> 11 July 2024
> Llohann asked me to process 82 missing reports.

### `cdnr_reports_20260219`

- **collection_type:** `manual`

**Description**

> Ad-hoc / private-firm PDF batch (Clayton Dubilier & Rice and related) sent by Llohann 2026-02-19 for davinci gen2 processing. Lake folder davinci_gen2/processed_data/cdnr_reports_20260219 (282 PDFs). Not present in report_purchase_orders/delivered_metadata — provenance is Box davinci_metadata_collection/davinci_gen2/cdnr_reports_20260219.

### `cdnr_reports_second_try_20260302`

- **collection_type:** `manual`

**Description**

> Remaining CDNR / private PDFs sent by Llohann 2026-03-02 after cdnr_reports_20260219. Lake folder davinci_gen2/processed_data/cdnr_reports_second_try_20260302 (6 PDFs). Not present in report_purchase_orders/delivered_metadata — provenance is Box davinci_metadata_collection/davinci_gen2/cdnr_reports_second_try_20260302.

### `davinci_data_v11_2022_update`

- **collection_type:** `crawled`

**Description**

> 2023-10-30
>
> Simone asked to run an update for 2022 reports.
>
> He is sending a list of known pdfs, along with a list of company names to recrawl.
>
> Have to do URLs and crawling separately, because need to keep all URLs but discard irrelevant crawling results.
>
> 2026-10-12: superseded as a living collection by rebase split → davinci_data_v11_2022_update_refinitiv (url) + davinci_data_v11_2022_update_crawl (crawl). See collections/davinci_data_v11_2022_update_split/.

### `davinci_data_v2`

- **collection_type:** `crawled`

**Description**

_(blank)_

### `futureio_for_llohann_20240801`

- **collection_type:** `manual`

**Description**

> 2024-08-01
> Llohann sent me a file called futureio.zip with some pdfs and asked me to process them.i

### `huawei_20220214`

- **collection_type:** `manual`

**Description**

> Marina sent some individual initiatives. I processed them throuh the system to get initiative type and SDG predictions.

### `kavin_lavazza_20230522`

- **collection_type:** `manual`

**Description**

> 15 May 2023 Kavin asked me to process some Lavazza reports

### `llohann_abb_20231129`

- **collection_type:** `manual`

**Description**

> 29.11.2023
> Llohann asked me to prcess this one file urgently.

### `llohann_europe_csp_futureio_20241125`

- **collection_type:** `manual`

**Description**

> 25.11.2024
> Llohann sent me a zip file of reports to process.
>
> 10 files were not processed because they did not end in pdf. Llohan sent those again separately. I moved the original files to pdf_0 and json_0

### `llohann_kluber_20241220`

- **collection_type:** `manual`

**Description**

> 20.12.2024
> Llohann sent me 2 files to process.

### `marina_20230202`

- **collection_type:** `manual`

**Description**

> Some pdf files Marina sent in order to convert them to csv lines for annotation.

### `refinitiv_urls_to_crawl_20250702`

- **collection_type:** `refinitiv`

**Description**

_(blank)_

