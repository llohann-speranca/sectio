---
kind: page
hub:
  - davinci
  - dataset-release-slice
date: 2026-08-21
---
> Ingest copy of `leonardo-data-lake/wiki/concepts/crawled-pdf-filename-disambiguator.md` (original federated wiki is never modified).

# Crawled PDF/JSON filename disambiguator

Findings from inspecting `DataLakeConnector._json_metadata`, `json_sample` (non-null `searched_company_name`), and Marek’s crawl code in Box `davinci_gen1/davinci-master`.

Hub: [[davinci]]. Collection name = `pdf_folder_name` ([[metadata_utils]] `ExpressionUtils.pdf_folder_name_expr`: `/mrei/davinci/([^/]+)/` or `/srv/data/davinci_gen2/processed_data/([^/]+)/`).

## What the trailing 8 characters are

**Not** related to `md5_fingerprint` (0 hits as prefix/suffix/substring; URL/company hashes also 0).

They are an opaque random salt from `Manager.generate_random_string(length=8)` in:

`Box: …/davinci_gen1/davinci-master/manager.py`

```python
letters = string.ascii_lowercase + string.digits  # [a-z0-9]
return ''.join(random.choice(letters) for i in range(length))
```

Final save name:

```text
simplify(predicted_company|Unknown + "_" + url_basename)[:100] + "_" + rand8
```

Temp downloads use the same helper with **length 14**. Docstring: “random string for a unique ID” — collision guard only.

## Are they good disambiguators?

Scope: `search_rank != -1`, non-null `searched_company_name`, non-null collection. Metadata: `leonardo-core/assets/data_lake_metadata/json_metadata_20260707.parquet` (~818k crawled rows; 57.5% of `(collection, company)` groups have >1 file).

| Key within `(collection, searched_company_name)` | Perfect multi-file groups | Collision keys | Notes |
|---|---|---|---|
| full `pdf_stem` | 100% | 0 | tautological file id |
| **rand8** | 99.98% | 44 (~68 files) | birthday collisions; different md5s |
| **md5_fingerprint** | 99.87% | 224 (~465 files) | same bytes, often same URL re-saved |
| `pdfurl` | 99.70% | 522 | worse than both |

Head-to-head: no multi-file group fails both rand8 and md5. Where they disagree, md5 fails more (220 vs 27).

### Recommendation

- **Content identity** (dedupe document for a company in a collection) → **`md5_fingerprint`**. Collisions are duplicate instances of the same bytes (143× same URL with new rand8; 81× different URLs).
- **Saved file instance** → full **`pdf_stem`** (or rand8). Rand8 is empirically almost unique here but is only 8×`random.choice`, not a hash; ~71 rows lack the `_xxxxxxxx.pdf` pattern (mostly `cr_reports_*` purchased-style names that still have `search_rank != -1`).

## Why `pdf_stem` is so unique

Ablation within multi-file `(collection, company)` groups:

| Component | Perfect groups | Role |
|---|---|---|
| stem **without** rand8 | **97.7%** | URL basename does most of the work |
| rand8 alone | 99.98% | backstop |
| raw URL basename | 90.5% | main varying part |
| `predicted_company_name` | ~10% | almost useless alone |

Different search hits → different URL basenames → different stems **before** the random suffix. Rand8 is necessary in ~2.3% of multi-file groups (generic names like `download`, `file`, empty stems, or same URL re-saved). In ~610 groups every file shares the same prefix and **only** rand8 separates them.

## Related logs

- `wiki/log/2026-08-21-json-filename-8char-suffix.json`
- `wiki/log/2026-08-21-json-filename-8char-suffix-confirmed.json`
- `wiki/log/2026-08-21-disambiguator-collection-company.json`
