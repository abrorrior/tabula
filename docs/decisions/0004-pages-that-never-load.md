# 0004 — A page that never loads counts as failed; Stop acts at once

Status: accepted (2026-12-11)

## Context

A screenshot run froze on any tile whose page never finished loading, such as an address that needs a private network the computer is not on. Stop did nothing, and the capture window stayed open on a blank page. Probes in Chrome 159 found two calls that wait for a page with no time limit:

- `scripting.executeScript` waits for the page to load before it injects.
- Even with `injectImmediately`, it waits while the site has not answered at all and the tab still has a `pendingUrl`.

Stop was only checked between tiles.

## Decision

- After the 20 s load wait (decision 0003), a tab that still has a `pendingUrl` counts as failed at once.
- The error-page check injects with `injectImmediately: true`, so a page that started but never finished is still captured as it looks.
- Each address gets at most 45 s (`CAPTURE_LIMIT_MS`, `src/lib/capture/run.ts`); past that it counts as failed and the run goes on. This is a safety net for any other call that never answers.
- Stop, or closing the capture window, ends the run at once. The page being captured is dropped, not saved, and screenshots already saved stay.

## Consequences

- A site that never answers costs about 20 s and shows as failed.
- A slow page that answers but keeps loading is captured as it looks after 20 s, which may be half drawn.
- A capture that runs out of time may still finish in the background; its image is discarded and its tab closes with the window.
