# Backlog

Known issues and candidate features. Remove an item once done; record the decision behind it in `decisions/` if there is one.

## Known issues

- **Screenshot run freezes on a page that never finishes loading** (found 2026-12-11, reproduced in Chrome 159 on Wayland and X11). Examples: an address that only works on a private network the computer is not on, or a page that keeps its connection open.
  - Cause: the error-page check (`showsErrorPage` in `src/lib/capture/window.ts`) calls `scripting.executeScript`, which by default waits until the page has loaded enough to run scripts. On a page still loading it never answers, so the run waits forever.
  - Stop only takes effect between tiles, so it does nothing while a tile is stuck.
  - Proposed fix, agreed in principle, not built:
    1. Inject with `injectImmediately: true`. A probe showed it answers at once on a loading page.
    2. Give each tile a time limit, about 45 s; over the limit counts as failed.
    3. Let Stop end the current tile.
  - Workaround: restart Chrome.
- **Flaky end-to-end test:** `panorama.spec.ts` "the held tile glides to a quick pointer move within 50 ms" failed once in a full run on 2026-12-11 and passed 3 of 3 alone. The 50 ms limit is likely too tight when the whole suite runs.

## Candidate features

None recorded yet; the list from 0.1.0 was lost with the old design docs.
