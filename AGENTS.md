# AGENTS.md

Tabula is a Chrome extension (Manifest V3) that replaces the New Tab page with big link tiles organized into groups, with a JSON backup and browser bookmarks import/export. Personal project of the repo owner; a public beta comes later.

## Read first

Before working on a topic, read the matching files in `docs/`. Record new findings and decisions there, not only in chat.

- Decisions, one per file: `docs/decisions/NNNN-name.md` (Context, Decision, Consequences)
- Undecided questions: `docs/open-questions.md`
- Known issues and candidate features: `docs/backlog.md`

`docs/` is public with the code: no personal data in it.

## Commands

| Command | Purpose |
|---|---|
| `bun install` | Install dependencies (also runs `wxt prepare`) |
| `bun run dev` | Launch a throwaway Chromium with Tabula loaded; live reload |
| `bun run format` | Auto-format and apply safe lint fixes (Biome) |
| `bun run check` | Type check + lint + unit tests: must pass before every commit |
| `bun run test:e2e` | Build, then run Playwright in Chromium with the extension loaded |
| `bun run build` | Production build to `.output/chrome-mv3/` |
| `bun run install:local` | Build and copy to `~/apps/tabula` for the owner's test copy in Chrome |

## Architecture

- `src/lib/model/`: pure TypeScript. Types, validation, migration, export/import, and every data mutation as `(doc, args) → newDoc`. No DOM, no `browser.*`.
- `src/lib/storage/`: the only code that touches `browser.storage` (data, screenshots, run progress) and `localStorage` (theme, appearance).
- `src/lib/state/`: Svelte 5 store classes. Applies model operations, saves via storage, holds undo; screenshots; the appearance choices shared by the Appearance panel and the page (`appearance.svelte.ts`).
- `src/lib/ui/`: small UI helpers (actions, the live drag `live-drag.svelte.ts` shared by tiles and group tabs, with its pure ordering logic `drag-order.ts`, the group bar's sideways wheel and reveal `side-scroll.ts`, the Panorama wall geometry `arc.ts`, download, applying theme and appearance to `<html>`).
- `src/lib/effects/`: Background effects, pure TypeScript: one class per effect (pointer in, one frame drawn on a given canvas context, "still moving?" out) and the frame runner that stops when idle or hidden. `src/components/BackgroundEffect.svelte` owns the canvas and its listeners.
- `src/lib/capture/`: page screenshots, run by the background script: the run queue (`run.ts`, unit-tested with a fake capturer), the minimized capture window (`window.ts`), and the messages New Tab pages send.
- `src/components/`: Svelte components. They call the store; they never mutate data.
- `src/entrypoints/newtab/`: the New Tab page. `src/entrypoints/background.ts`: background script (screenshot runs only).
- `tests/unit/` (Vitest, fake browser), `tests/e2e/` (Playwright), `tests/fixtures/` (public sample data only).

## Rules

- No network requests by the extension, except opening the owner's own tile addresses in the capture window after the owner starts a screenshot run.
- After pushing a user-facing change, agents run `bun run install:local` (it overwrites the owner's test copy in `~/apps/tabula`, loaded unpacked in Chrome) and tell the owner to reload Tabula in `chrome://extensions`.
- Permissions stay `storage`, `unlimitedStorage`, and optional `scripting` + `<all_urls>` (asked for on first screenshot use); adding one needs the owner's approval. `bun run test:e2e` builds with `TABULA_E2E=1`, which grants the optional ones up front.
- In `src/`, use `browser` from `wxt/browser`, never the `chrome` global.
- Changing the export format: bump `CURRENT_VERSION` in `src/lib/model/types.ts`, add a step in `src/lib/model/migrate.ts`, and add a test that an old-version file still imports.
- Write the failing test first, then the code.
- Commits follow `.claude/rules/git.md`.
- Fix warnings at the cause instead of suppressing them.
- Never copy code from other extensions.
- Each user-facing change gets an entry under `## [Unreleased]` at the top of `CHANGELOG.md` when it lands; a release renames that section to its version and date.
- TypeScript stays on 6.x until `svelte-check` supports 7.x.

## Working with the owner

The owner is not a frontend developer. Explain decisions and trade-offs in business terms. Decisions and questions go in chat, never only in files.
