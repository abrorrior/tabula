# 0003 — Screenshots are taken in a minimized window on request

Status: accepted (0.1.0, 2026-10-04; recorded 2026-12-11 from the code)

## Context

A tile looks best with a picture of its site. Taking one means opening the page, which is the extension's only network activity, so it happens only when the owner asks.

## Decision

- Triggers: **⋮ → Add missing screenshots** (every tile without a current shot) and **↻** on a tile (retake one).
- Permissions: `scripting` and `<all_urls>` are optional and requested on first use, from the click itself (Chrome shows the prompt only during a user gesture).
- The background script runs the queue (`src/lib/capture/run.ts`):
  - Tiles with the same address share one capture.
  - It opens one window of 1280 × 880, then minimizes it, except on Linux (decision 0005). Chrome refuses a size on a window created minimized.
  - For each tile it waits for the page to load (at most 20 s) plus 1.5 s to settle; limits for pages that never load are in decision 0004.
  - It skips Chrome error pages: a page that refuses an injected script counts as failed.
  - It captures the visible tab and crops it to 800 × 500 WebP.
  - The next three addresses load in background tabs while the current one is captured (one until 2026-12-11).
- Progress is saved in `chrome.storage.session` (`shots-run`), so every open New Tab page shows it, with a **Stop** button. Closing the capture window also stops the run. A run left "running" when the background restarts is marked stopped.
- A failed capture is stored per tile (`shot-failed:<tileId>`) with its reason and date: the site didn't answer, an error page, no picture, or too slow. The tile shows a **!** with that text until a screenshot succeeds or the address changes, and the background script logs each failure to its console. Added 2026-12-11.
- A shot belongs to the address it was taken of: editing a tile's address brings back the letter until a new shot is taken.

## Consequences

- Visits appear in browser history like any other.
- Sites that need a login or a private network capture whatever they show to this browser, or fail.
- Pages that never load, and Stop during a capture: decision 0004.
