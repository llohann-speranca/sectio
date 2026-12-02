# MCP-Schnittstelle

Über das Model Context Protocol (MCP) können KI-Werkzeuge wie Claude Code,
Claude Desktop, Cursor oder VS Code direkt mit LT4-Docs arbeiten: Seiten
suchen, lesen, anlegen und ergänzen.

## Einschalten

1. Als Admin **Einstellungen → API-Schlüssel** öffnen.
2. Unten bei **MCP-Schnittstelle** den Schalter einschalten (Standard: aus).
3. Jedes Mitglied legt dort einen eigenen API-Schlüssel an.
   - *Lesen und schreiben*: alle Werkzeuge.
   - *Nur lesen*: nur suchen und lesen.

Die Seite zeigt die Serveradresse (`https://<deine-adresse>/mcp`) und fertige
Konfigurationen zum Kopieren.

## Werkzeuge

| Werkzeug | Was es tut |
| --- | --- |
| `list_spaces` | Bereiche, in denen man Mitglied ist |
| `search_pages` | Volltextsuche |
| `list_pages` | Seitenbaum eines Bereichs oder Unterseiten einer Seite |
| `get_page` | Seite als Markdown lesen |
| `create_page` | Neue Seite (Markdown), optional unter einer Elternseite |
| `update_page` | Titel ändern, Markdown anhängen, voranstellen oder ersetzen |

## Rechte

Das Werkzeug hat genau die Rechte des Schlüssel-Besitzers: nur seine Bereiche,
gesperrte Seiten bleiben gesperrt, Nur-Lese-Schlüssel können nichts ändern.
Ist "Nur Admins dürfen die API nutzen" an, funktioniert MCP nur mit Schlüsseln
von Admins. Ein widerrufener Schlüssel wirkt sofort.

## Leonardo-Werkzeuge

Die englische Liste steht in `docs/leonardo/mcp.md`.

`list_spaces` `search_pages` `list_pages` `get_page` `get_tree` `get_children` `get_breadcrumbs` `get_history` `get_version` `list_recent` `list_trash` `list_labels` `get_backlinks` `get_properties` `list_property_definitions` `query_pages` `list_saved_queries` `run_saved_query` `list_amendments` `list_comments` `get_comment` `get_page_access` `list_page_access` `list_attachments` `get_attachment` `create_page` `update_page` `set_properties` `verify_page` `set_version_reason` `add_label` `remove_label` `trash_page` `restore_page` `move_page` `move_page_to_space` `duplicate_page` `add_comment` `reply_comment` `update_comment` `resolve_comment` `delete_comment` `restrict_page` `unrestrict_page` `grant_page_access` `revoke_page_access` `set_page_role` `create_saved_query` `update_saved_query` `delete_saved_query` `get_supersession_chain` `supersede_page` `unsupersede_page` `get_owner` `list_conflicts` `open_conflict` `resolve_conflict`

## Beispiel Claude Code

```
claude mcp add --transport http lt4-docs https://docs.example.de/mcp --header "Authorization: Bearer <API-Schlüssel>"
```
