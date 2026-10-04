import type { Point } from '@/lib/ui/drag-order';

/** Panorama wall geometry, pure. Distances are CSS pixels. */

/** Gap between tiles and the narrowest tile: the rule of `.tile-grid` in app.css
    (1.5rem and 12rem at the default 16 px font size). */
export const GAP = 24;
export const MIN_TILE = 192;
/** Turn between neighbouring columns, in degrees, at every column count: a row of a few big
    tiles stays nearly flat, a long row bends more (owner, 2026-10-04). */
export const COLUMN_STEP = 12;
/** How far the viewer stands from the front of the wall, as a share of the row's width: the
    CSS `perspective` distance. A share, so the wall looks the same at every page width. */
export const DISTANCE = 0.6;
/** Where the viewer's eye is, as a share of the window's height from its top. */
export const EYE_LEVEL = 0.45;

/** Columns the Classic grid shows in a `width` wide area: at most `perRow`, no tile narrower
    than MIN_TILE, at least one. */
export function columnsFor(width: number, perRow: number): number {
  return Math.max(1, Math.min(perRow, Math.floor((width + GAP) / (MIN_TILE + GAP))));
}

/** Width of each tile when `columns` tiles and their gaps fill `width`. */
export function tileWidthFor(width: number, columns: number): number {
  return (width - (columns - 1) * GAP) / columns;
}

/** Turn between neighbouring columns, in degrees. */
export function stepDegrees(columns: number): number {
  return columns <= 1 ? 0 : COLUMN_STEP;
}

export interface ArcSlot {
  /** Sideways offset of the tile's centre from the row's middle, before perspective. */
  x: number;
  /** Depth of the tile's centre: negative (further away) towards the middle of the row. */
  z: number;
  /** CSS `rotateY` in degrees that turns the tile to face the middle of the row. */
  angle: number;
  /** Where the tile's centre appears, from the row's middle, after perspective. */
  centre: number;
  /** How much the perspective enlarges the tile's centre and its distance from the eye. */
  zoom: number;
}

const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

/** The arc for one row of `columns` Classic tiles `tileWidth` wide. The outer edges of the row
    stand on the front of the wall (depth 0, where perspective changes nothing) exactly at the
    edges of the Classic row; everything else is further away. For that the arc is drawn a little
    larger than Classic: `tileWidth` is the width the wall's tiles get. `perspective` is the
    viewer's distance from the front. */
export function arcSlots(
  columns: number,
  tileWidth: number,
): { slots: ArcSlot[]; tileWidth: number; perspective: number } {
  const flatHalf = (columns * tileWidth + (columns - 1) * GAP) / 2;
  const perspective = DISTANCE * 2 * flatHalf;
  if (columns <= 1) {
    return { slots: [{ x: 0, z: 0, angle: 0, centre: 0, zoom: 1 }], tileWidth, perspective };
  }
  const step = toRadians(stepDegrees(columns));
  const outer = (step * (columns - 1)) / 2;
  const halfTile = tileWidth / 2;
  // Radius on which neighbouring centres are one tile and one gap apart.
  const radius = (tileWidth + GAP) / (2 * Math.sin(step / 2));
  const scale = flatHalf / (radius * Math.sin(outer) + halfTile * Math.cos(outer));
  const front = radius * (1 - Math.cos(outer)) + halfTile * Math.sin(outer);
  const slots = Array.from({ length: columns }, (_, column) => {
    const turn = (column - (columns - 1) / 2) * step;
    const x = scale * radius * Math.sin(turn);
    const z = scale * (radius * (1 - Math.cos(turn)) - front);
    const zoom = perspective / (perspective - z);
    return { x, z, angle: (-turn * 180) / Math.PI, centre: x * zoom, zoom };
  });
  return { slots, tileWidth: scale * tileWidth, perspective };
}

/** The eye's height in the wall's own coordinates, for a window `windowHeight` tall and a wall
    whose top is `wallTop` from the window's top: EYE_LEVEL down the window, kept within the
    wall's `wallHeight` so no row is pulled out of the wall. */
export function eyeAt(windowHeight: number, wallTop: number, wallHeight: number): number {
  return Math.max(0, Math.min(wallHeight, windowHeight * EYE_LEVEL - wallTop));
}

/** Steepest lean of the held tile, in degrees. */
export const MAX_TILT = 10;
const TILT_PER_PIXEL = 0.6;

const clampTilt = (degrees: number) => Math.max(-MAX_TILT, Math.min(MAX_TILT, degrees));

/** CSS `rotateX` / `rotateY` angles that lean the held tile into its movement: the leading
    edge goes away from the viewer. */
export function tiltFor(velocity: Point): { x: number; y: number } {
  return {
    x: clampTilt(-velocity.y * TILT_PER_PIXEL),
    y: clampTilt(velocity.x * TILT_PER_PIXEL),
  };
}
