---
kind: decision
hub:
  - data-architecture
date: 2026-10-12
---
> Ingest copy of `leonardo-data-lake/wiki/decisions/2026-10-12-davinci-metadata-sources-protocol.md` (original federated wiki is never modified).

# DaVinci metadata / sources protocol (2026-10-12)

Hub: [[data-architecture]] (cortex). Owning dump: `schemas/lake_stages.md`. Amends deferred DaVinci / metadata notes from [[lake-object-model-2026-09-29]] (cortex). Related: [[new-collections]], skill `frozen-universes`.

**Two different “metadata” concepts — do not conflate:**

| Concept | What it is |
|---------|------------|
| Lake **`metadata_entry` / `metadata_final` schemas** | **Used in lake-final** — document-level claims under `metadata/` (and preferred claim when that returns). **Not** the DaVinci JSON field below. |
| **`metadata` payload on davinci_output** | Dict inside Marek’s DaVinci JSON (name may change). Carries request passthrough fields. |

## Locked for now

1. **Davinci_output carries a metadata-like payload for sure** — currently thought of as `metadata`, but the **key name may change**. Shape = **one dict** (direct content, **no envelope**, **not** a list of dicts).
2. **`sources` on that payload:** filename only; file at:
   ```
   s3://frozen-universes/{collection_name}/sources/{filename}
   ```
   Keep this protocol until explicitly changed. Every request nature includes `sources`.
3. **Input-table mandatory columns vary by request nature**, then **passthrough** into the davinci_output metadata payload (whatever named):

   | Request nature | Nature-specific mandatory | Common (all natures) |
   |----------------|---------------------------|----------------------|
   | PDF onboarding | S3 path to PDF | `sources`, company id (`gvkey` or other agreed id), `report_type`, `rfyear` |
   | URL | URL | same common set |
   | Crawl | company + target year | same common set; year field may be `target_year` instead of `rfyear` |

4. **`company_identifiers` schema / object:** unused as a separate design — company id lives on the input row / metadata payload, not a parallel envelope.

## Open

- Final **key name** of the davinci_output metadata payload (`metadata` vs something else).
- Whether davinci_output will carry **`schema_version`**.
- Exact agreed company-identifier column (`gvkey` vs other).

## Dependents

`schemas/` (only schema SoT — [[2026-10-12-schemas-and-collection-manifests-sot]]), request / davinci schema pass, cortex [[lake-object-model-2026-09-29]], [[data-architecture]].
