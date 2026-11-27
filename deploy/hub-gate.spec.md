# Hub gate checks

- UI: create root page as admin → allowed (no `requested_by`).
- MCP `create_page` without `parentPageId` and without `requested_by`/`request` → error `HUB_REQUEST_REQUIRED`.
- MCP `create_page` with `requested_by` (admin email) + `request` → hub created; audit event `page.hub_created`.
- MCP `create_page` with `parentPageId` → allowed without request fields.
