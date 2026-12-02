# Leonardo MCP tools

Agents call these tools on the Leonardo Wiki MCP server. A read key can call
the read tools. A write key is required for the rest. Tools that trash, move
across spaces, delete, or change who can read a page also require
`confirm: true`. Each of those calls is written to the audit log with the
API key id.

The access check stays in the existing page, comment, and permission
controllers. The tool does not open a second path around them.

There is no `restore_version` tool. The server has no route that restores a
history row. `get_version` reads one row. There is no `get_attachment_text`
tool. `get_attachment` returns the file name and url, not the bytes.

Search, query, and `list_pages` leave out a page that has `supersededBy`
unless `includeSuperseded` is true. They also leave out a page whose
`actualEndDate` is before today unless `includeEnded` is true. A page whose
class is a decision or a log stays out unless `kinds` asks for it. A page
with `scope: learned` stays out unless `scopes` asks for it. A page with no
class counts as an ordinary page. A page with no scope counts as own.

`resolve_conflict` does not choose which page is right. It records that a person asked to close the conflict. `open_conflict` needs a Conflicts hub in the space. A person creates that hub. The tool does not.

| Tool | What it does |
| --- | --- |
| `list_spaces` | Spaces the caller belongs to |
| `search_pages` | Full-text search |
| `list_pages` | Sidebar pages for a space or a parent |
| `get_page` | Page as markdown, plus the JSON envelope |
| `get_tree` | Ontology outline of a space |
| `get_children` | Child pages of one page |
| `get_breadcrumbs` | Ancestor chain |
| `get_history` | Recent versions, with reasons |
| `get_version` | One history row |
| `list_recent` | Pages the caller recently opened |
| `list_trash` | Trashed pages in one space |
| `list_labels` | Labels on a page |
| `get_backlinks` | Incoming or outgoing links |
| `get_properties` | Stored properties |
| `list_property_definitions` | Declared property keys |
| `query_pages` | Property query |
| `list_saved_queries` | Saved queries the caller may run |
| `run_saved_query` | Runs one saved query as the caller |
| `list_amendments` | History rows that have a reason |
| `list_comments` | Comments on a page |
| `get_comment` | One comment |
| `get_page_access` | Whether the page is restricted |
| `list_page_access` | People and groups on a restricted page |
| `list_attachments` | Files on a page |
| `get_attachment` | Name and url of one file |
| `create_page` | New page from markdown |
| `update_page` | Change title or markdown |
| `set_properties` | Set declared properties |
| `verify_page` | Check ontology grounding |
| `set_version_reason` | Set the reason on a history row |
| `add_label` | Add labels by name |
| `remove_label` | Remove one label |
| `trash_page` | Move a page to the trash (`confirm: true`) |
| `restore_page` | Restore a page from the trash (`confirm: true`) |
| `move_page` | Move a page under a parent |
| `move_page_to_space` | Move a page to another space (`confirm: true`) |
| `duplicate_page` | Copy a page |
| `add_comment` | Add a page comment |
| `reply_comment` | Reply to a top-level comment |
| `update_comment` | Replace comment text |
| `resolve_comment` | Resolve or reopen a comment |
| `delete_comment` | Delete a comment (`confirm: true`) |
| `restrict_page` | Turn on page access (`confirm: true`) |
| `unrestrict_page` | Return a page to space access (`confirm: true`) |
| `grant_page_access` | Grant reader or writer (`confirm: true`) |
| `revoke_page_access` | Remove one person or group (`confirm: true`) |
| `set_page_role` | Change reader or writer (`confirm: true`) |
| `create_saved_query` | Save a property query |
| `update_saved_query` | Update a saved query the caller owns |
| `delete_saved_query` | Delete a saved query (`confirm: true`) |
| `get_supersession_chain` | Oldest page first. A hidden page is titled "restricted page" |
| `supersede_page` | Replace a page. Writes both sides (`confirm: true`) |
| `unsupersede_page` | Clear a supersede link (`confirm: true`) |
| `get_owner` | The page owner, or the nearest ancestor owner |
| `list_conflicts` | Open conflict pages in a space, or the conflicts that name one page |
| `open_conflict` | Record a disagreement and open a conflict page |
| `resolve_conflict` | Close a conflict when a person asked (`requested_by` and `request`) |
