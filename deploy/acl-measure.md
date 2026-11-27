# ACL re-measure (live stack)

After `deploy/up.sh` and bootstrap:

1. As admin, create page P, restrict it to admin only (LT4 page permissions).
2. As `reader` (space member, not on the grant), immediately:
   - `POST /api/pages/info` with P → expect 403
   - `POST /api/search` query that would match P → P absent
   - MCP `search_pages` / `get_page` with reader key → absent / 403
3. Time from restrict to first 403 (cache). LT4 invalidates on grant change; TTL is 5s. Record p50/p95 in `wiki/log/`.
4. Run through every path in `apps/server/src/leonardo/acl/acl-leak.paths.ts`.
5. Confirm `LEONARDO_DISABLE_PUBLIC_SHARES=true` makes `POST /shares/create` return 403.
