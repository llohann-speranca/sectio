> Ingest copy of `leonardo-data-lake/wiki/ideas/2026-09-16-pdf-render-ppm-sha256-pymupdf.md` (original federated wiki is never modified).

# PDF visual hash via ppmraw / PyMuPDF (vs strip-rewrite)

**Hub:** [[dataset-release-slice]]  
**Filed:** 2026-09-16  
**Source:** chat (after slow Nikkei `pdf_sha256` strip run)

Ghostscript reference (hash of **raster**, not PDF bytes):

```bash
gs -q -dSAFER -dBATCH -dNOPAUSE -sDEVICE=ppmraw -r72 -sOutputFile=- input.pdf | sha256sum
```

Closest PyMuPDF shape (page pixmap @ 72 DPI → PPM bytes → SHA-256):

```python
import hashlib
import pymupdf

def sha256_ppmraw_72(raw: bytes) -> str:
    h = hashlib.sha256()
    with pymupdf.open(stream=raw, filetype="pdf") as doc:
        for page in doc:
            pix = page.get_pixmap(dpi=72)
            h.update(pix.tobytes("ppm"))
    return h.hexdigest()
```

**Not** the same as current `sha256_stripped_metadata` (`doc.save(garbage=4, deflate=True, …)`). Digests will not match GS bit-for-bit (renderer differences). Motivation: strip+deflate on Nikkei was too slow; a low-DPI render hash may be a faster content-stability key.

## Bench (2026-09-16)

Local hash-only **min / 1000** (and **US\$ / 1000** at \$0.52/h): g1 **0.36** (\$0.003) · gs head-1000 **7.7** (\$0.067) · gs `sr_20260522`×500 **11.7** (\$0.101) · **gs weighted avg 9.27 (\$0.080)** · g4 **9.77** (\$0.085). Full table: [[pdf-sha256-speed-bench]]. Process registered as `pdf_sha256_gs`.

Not promoted to hub next-action until asked.
