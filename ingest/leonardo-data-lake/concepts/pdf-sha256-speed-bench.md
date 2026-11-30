---
kind: page
hub:
  - dataset-release-slice
repo:
  - leonardo-data-lake
---
> Ingest copy of `leonardo-data-lake/wiki/concepts/pdf-sha256-speed-bench.md` (original federated wiki is never modified).

# PDF SHA-256 speed bench (strip vs GS)

Hub: [[dataset-release-slice]]. Related: [[cloud-pipeline-start-and-processes]], idea [[2026-09-16-pdf-render-ppm-sha256-pymupdf]].

**Instance rate:** US\$0.52 / hour (Linode). Cost column = `(min / 1000) / 60 × \$0.52`. Local benches are hash-only (or stream-only) wall times; production also pays for stream+overhead on the same clock.

## GS combined estimate (canonical)

**n-weighted average of GS hash-only min / 1000 across both local benches:**

| Bench | folder | n_ok | min / 1000 | US\$ / 1000 |
|-------|--------|------|------------|-------------|
| Head-1000 (mostly `20260408`) | mixed | 774 | 7.7 | 0.067 |
| First 500 of second Nikkei folder | `sr_20260522` | 500 | 11.7 | 0.101 |
| **Weighted average** | — | **1274** | **9.27** | **0.080** |

Formula: `(774 × 7.7 + 500 × 11.7) / 1274` (same as combined wall / n). Use **9.27 min / 1000** (**\$0.080 / 1000**) as the planning figure for `pdf_sha256_gs` on mixed Nikkei.

## Local head-1000 (2026-09-16)

Roster: first **1000** paths from `dataset_releases/sha256_nikkei_20260915/instance_0/json_list.parquet` (almost entirely folder `20260408`). Host: local Mac (not Linode). Stream from Nikkei iDrive e2, then hash in RAM with **4** joblib workers, chunk **50**.

| Step | n_ok | wall | s/PDF | **min / 1000** | PDF / min | US\$ / 1000 |
|------|------|------|-------|----------------|-----------|-------------|
| S3 stream | 774 | 747.2 s | 0.965 | 16.1 | 62 | 0.140 |
| **g1** — `garbage=1`, `deflate=False` (old strip) | 771 | 16.6 s | 0.022 | **0.36** | 2785 | **0.003** |
| **g4** — `garbage=4`, `deflate=True` (current `pdf_sha256`) | 771 | 452.1 s | 0.586 | **9.77** | 102 | **0.085** |
| **gs** — Ghostscript `ppmraw` @ 72 DPI stdin (`pdf_sha256_gs`) | 774 | 357.5 s | 0.462 | **7.7** | 130 | **0.067** |

- Stream failures: **226** (endpoint connect errors mid-run); hash fail: **3** (g1/g4), **0** (gs).
- Bytes streamed: ~**5.1 GB**. Total wall (stream + three hash passes): **~26.2 min**.
- Hash-only ranking: **g1 ≫ gs > g4**. GS is ~**1.3×** faster than g4 on this sample; g1 is ~**27×** faster than g4 (hash phase only). Digests are **not** interchangeable across methods.

## Local GS — first 500 of `sr_20260522` (2026-09-16)

Tougher second Nikkei folder (heavy SR PDFs). Same host / 4 workers / chunk 50; GS only (`sha256_gs_ppmraw`).

| Step | n_ok | wall | s/PDF | **min / 1000** | PDF / min | US\$ / 1000 |
|------|------|------|-------|----------------|-----------|-------------|
| S3 stream | 500 | 112.6 s | 0.225 | 3.75 | 266 | 0.033 |
| **gs** — `ppmraw` @ 72 | 500 | 351.1 s | 0.702 | **11.7** | 85.5 | **0.101** |

- Stream / hash failures: **0**. Bytes streamed: ~**4.7 GB** (≈ same mass as the 774 lighter PDFs above).
- GS here is ~**1.5×** slower than the head-1000 GS rate (11.7 vs 7.7), consistent with Linode’s slow `sr_20260522` stretch under g4.

## Linode production context (g4 only)

`sha256_nikkei_20260915` single Linode (`g6-standard-8`), process `pdf_sha256` with **g4+deflate**, 4 workers, `CHUNK_SIZE=50`. Destroyed after **~18h 42m**; partial outputs on `data-lake-eda`. Rate **US\$0.52 / h**.

Live inter-chunk means (stream+hash together):

| Window | Mean min / 1000 | US\$ / 1000 |
|--------|-----------------|-------------|
| Early `20260408` after 4-worker restart | ~16–18 | ~0.14–0.16 |
| Last 30 chunks on heavier `sr_20260522` | ~69 (median ~40) | ~0.60 (median ~0.35) |

Local hash-only g4 (~10 min/1000, ~\$0.085) is in the same ballpark as the faster Linode stretches once stream is excluded; heavy SR folders dominate wall time on the box.

## Takeaway

- Old **g1** strip is the fast path for a rewrite hash (~**\$0.003 / 1000** hash-only at \$0.52/h).
- Current **g4+deflate** is the slow path used for the Nikkei run (~**\$0.085 / 1000** hash-only).
- **GS ppmraw@72** planning: **9.27 min / 1000** → **\$0.080 / 1000** (weighted). On light folders it beats g4; on `sr_20260522` it is slower than the light-folder GS rate. Different digest semantics — see idea page.
