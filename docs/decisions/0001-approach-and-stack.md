# 0001 — A local-only Chrome extension built with WXT and Svelte

Status: accepted (0.1.0, 2026-10-04; recorded 2026-12-11 from the code, after the original design docs were lost)

## Context

The owner wants big link tiles in groups on Chrome's New Tab page, with nothing stored outside their computer. A public beta comes later, so the code is public from the start.

## Decision

- Chrome extension, Manifest V3, that overrides the New Tab page. Chrome only; other browsers are not a goal.
- No server, account or analytics. The only network traffic is opening the owner's own tile addresses during a screenshot run they started (decision 0003).
- Stack:
  - **WXT** builds the extension.
  - **Svelte 5** and **Tailwind** for the page.
  - **TypeScript**, kept on 6.x until `svelte-check` supports 7.x.
  - **Bun** runs scripts and installs packages.
  - **Biome** formats and lints.
  - **Vitest** for unit tests with a fake `browser`, and **Playwright** for end-to-end tests in Chromium with the extension loaded.
- Layers: pure model (`src/lib/model/`), storage, Svelte store classes, components. Components never change data directly; every change is a model function `(doc, args) → newDoc` (layout in `AGENTS.md`).
- Published on the Chrome Web Store (public, 0.1.0 since 2026-10-06); the same build is also offered as a zip on GitHub releases to load unpacked.

## Consequences

- Tile addresses are opened only by the owner's own browser, during a screenshot run, so private or login-only sites stay private.
- The store copy and an unpacked copy are separate extensions with separate storage; only one can own the New Tab page at a time. Test builds go in another Chrome profile, or with the store copy turned off; tiles move between them by backup.
- Loading unpacked ties the data to the folder: another folder is a new extension with empty storage (see README).
