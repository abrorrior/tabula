# 0005 — On Linux the capture window stays in front during a run

Status: accepted (2026-12-11)

## Context

Decision 0003 minimized the capture window, so runs stayed out of sight. On Ubuntu 26.04, Chrome runs as a native Wayland app by default, which Chrome 159 confirmed. There every capture failed: no picture at all. Probes in the owner's Chrome found:

- In a minimized window, `captureVisibleTab` never answers.
- In a normal window it works. GNOME puts the window on top and gives it focus, even when Chrome asks for neither.
- When another window covers it, `captureVisibleTab` again never answers.
- Chrome cannot hand focus back: GNOME refuses the request.

So on Wayland, only a visible window can be photographed. On X11, Windows and macOS a minimized window still works, as it did on Ubuntu 24.04. An extension cannot tell Wayland from X11; it can only tell the operating system.

## Decision

- On Linux the capture window opens normally and stays in front for the run. Elsewhere it is still minimized (`hidesCaptureWindow` in `src/lib/model/screenshots.ts`).
- A capture that gives no picture within 5 s fails as "the screenshot window was covered or minimized", and the run goes on.

## Consequences

- On Linux a window flips through the tile pages during a run. If the owner covers it, those tiles fail and show that reason; **Add missing screenshots** retries them later.
- Linux on X11 also shows the window, though a minimized one would work there. Telling them apart is not possible from an extension.
- The owner accepted the window in front (2026-12-11).
