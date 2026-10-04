export interface Point {
  x: number;
  y: number;
}

/** Which distances count when choosing the nearest slot: both, or only the horizontal one. */
export type Axis = 'both' | 'x';

/** Index of the centre nearest to `point`; -1 when there are no centres. With axis `'x'` only
    the horizontal distance counts (a one-line bar). */
export function nearestIndex(centres: readonly Point[], point: Point, axis: Axis = 'both'): number {
  let best = -1;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const [index, centre] of centres.entries()) {
    const dy = axis === 'x' ? 0 : centre.y - point.y;
    const distance = (centre.x - point.x) ** 2 + dy ** 2;
    if (distance < bestDistance) {
      best = index;
      bestDistance = distance;
    }
  }
  return best;
}

/** `ids` with `id` moved to `toIndex` (clamped), the same rule as the store's move. */
export function moveId(ids: readonly string[], id: string, toIndex: number): string[] {
  if (!ids.includes(id)) return [...ids];
  const rest = ids.filter((other) => other !== id);
  const at = Math.max(0, Math.min(toIndex, rest.length));
  return [...rest.slice(0, at), id, ...rest.slice(at)];
}

/** Height of the band at the top and bottom of the window that scrolls during a drag. */
export const EDGE = 64;
/** Fastest auto-scroll, in pixels per frame. */
export const MAX_SPEED = 20;

/** Auto-scroll step for a pointer at `position` along a box `length` long (the window's height
    by default): negative scrolls back (up or left). `edge` is the band that scrolls, `max` the
    fastest step in pixels per frame. */
export function edgeSpeed(position: number, length: number, edge = EDGE, max = MAX_SPEED): number {
  const depth =
    position < edge ? edge - position : position > length - edge ? position - (length - edge) : 0;
  const speed = Math.min(max, Math.ceil((max * depth) / edge));
  return position < edge ? -speed : speed;
}

/** `next` in the order the DOM already has: ids still shown keep their places, new ids follow
    in `next` order. */
export function stableOrder(previous: readonly string[], next: readonly string[]): string[] {
  const wanted = new Set(next);
  const kept = previous.filter((id) => wanted.has(id));
  const known = new Set(kept);
  return [...kept, ...next.filter((id) => !known.has(id))];
}

/** Pointer velocity smoothed over the last moves, in pixels per move. */
export function smoothVelocity(previous: Point, step: Point): Point {
  return { x: (previous.x + step.x) / 2, y: (previous.y + step.y) / 2 };
}
