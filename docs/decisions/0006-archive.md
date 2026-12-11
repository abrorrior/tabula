# 0006 — Archive: a third state for tiles and groups, between active and deleted

Status: accepted (2026-12-11)

## Context

The owner wants to put away tiles and whole groups without deleting them: links not needed now (such as work links needing a network the computer is not on), and paused or finished projects that clutter the group bar. Delete is final apart from a 10-second undo. A plain group named "Archive" would lose where each tile came from, mix groups together, and still get screenshot runs.

Established practice: Gmail (archived mail leaves the inbox but stays searchable) and Trello (archived cards and lists sit in an "Archived items" panel with Restore and Delete) treat archive as a soft step before delete.

## Decision

- One concept, **Archive**, for both tiles and groups.
  - **Tile:** an **Archive** button on hover, next to Delete, with a 10-second Undo.
  - **Group:** **Archive group** in the group tab's menu. The last active group cannot be archived, just as it cannot be deleted.
- **Archive view:** opened from **⋮ → Archive (N)**, not a tab in the group bar, which stays clean. It lists archived groups with their tiles, then single archived tiles labeled with the group they came from. Each has **Restore** and **Delete forever**; Delete forever has the usual Undo.
- **Restore:**
  - A tile goes back to the end of its original group.
  - If that group no longer exists, Tabula asks which group to use.
  - A group returns to the end of the bar.
- **Search:** results include archived tiles in a separate "In archive" section.
- **Screenshots:** runs skip archived tiles, and their existing pictures are kept.
- **Export:**
  - The backup includes the archive.
  - The bookmarks export puts it in an "Archive" folder: archived groups as subfolders, single tiles loose.
- **Data:** `archive: { groups, tiles }` in the document (`src/lib/model/types.ts`).
  - An archived group is a group plus `archivedAt`.
  - An archived tile is a tile plus `groupId`, `groupName` and `archivedAt`.
  - Ids stay unique across active and archived items.
  - Format version 2. The step from version 1 adds an empty archive. It is kept, against the owner's first suggestion to skip it, because data already saved in Chrome, the owner's and store users', is version 1 and would otherwise show as unreadable after the update.

## Consequences

- An older Tabula cannot import a version-2 backup; it says the file is from a newer version.
- Archived tiles keep their screenshots, which take storage space until they are deleted forever.
- Archiving suggestions based on use are a candidate feature (backlog); they need click counts first.
