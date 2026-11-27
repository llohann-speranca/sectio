# Bootstrap empty workspace (after first `deploy/up.sh`)

1. Open http://127.0.0.1:3200 and complete the Docmost setup wizard (creates the first **admin**).
2. Create a space (e.g. `Leonardo`).
3. Invite / create the **lian** agent user (`lian@leonardocentre.org` or local), grant space membership with edit.
4. As admin: **Settings → API keys → enable MCP**, create a read-write key for `lian`. Store the token outside git:
   `/home/leonardo.data/leonardo/config/leonardo-wiki/lian-api-key` (mode 600).
5. Enable AI (Claude): **Settings → AI**, turn generative on. Key comes from `ANTHROPIC_API_KEY` in the secrets file when the UI key is empty.
6. Declare property keys under **Settings** once the admin UI for definitions is used via API:

```bash
# Example: declare a text property (replace COOKIE / JWT)
curl -sS -X POST http://127.0.0.1:3200/api/leonardo/properties/definitions/create \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"key":"owner","label":"Owner","type":"text"}'
```

The wiki stays empty until people contribute.
