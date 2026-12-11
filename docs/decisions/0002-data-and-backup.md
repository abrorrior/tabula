# 0002 — Data lives in Chrome storage; the backup is a small versioned JSON file

Status: accepted (0.1.0, 2026-10-04; recorded 2026-12-11 from the code)

## Context

Tiles must survive browser restarts and be portable between computers, without a server.

## Decision

- One document holds all tiles: `{ format: 'tabula', version, groups: [{ id, name, tiles: [{ id, url, title }] }] }` (`src/lib/model/types.ts`). It is stored under `data` in `chrome.storage.local`; UI state such as the open group under `ui`.
- Screenshots are stored separately, one key per tile (`shot:<tileId>`), and are not part of the backup.
- Theme and appearance choices live in the page's `localStorage`, so they apply before storage loads, and are not part of the backup either.
- Export writes the document plus `exportedAt` as indented JSON, named `tabula-backup-YYYY-MM-DD.json`. Import accepts that file or a browser bookmarks HTML file; importing can be undone.
- Format changes bump `CURRENT_VERSION`, add a step in `migrate.ts`, and add a test that an older file still imports.
- Bookmarks export writes groups as folders in the standard bookmarks HTML format.

## Consequences

- A backup is small and readable, but restoring one on a new computer brings back no screenshots; they are retaken with **Add missing screenshots**.
- Removing the extension deletes everything; the README tells the owner to export regularly.
