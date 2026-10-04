import { isRecord } from './validate';

export type TileStyle = 'classic' | 'panorama';
export type PerRow = 1 | 2 | 3 | 4 | 5 | 6 | 7;
export type TitlePlacement = 'picture' | 'hover' | 'below';
export type PageWidth = 'normal' | 'wide' | 'full';
export type BackgroundEffect = 'off' | 'spotlight' | 'magnet' | 'stars' | 'trail' | 'horizon';

export interface Appearance {
  tileStyle: TileStyle;
  perRow: PerRow;
  titles: TitlePlacement;
  width: PageWidth;
  effect: BackgroundEffect;
}

export const TILE_STYLE_CHOICES: readonly TileStyle[] = ['classic', 'panorama'];
export const PER_ROW_CHOICES: readonly PerRow[] = [1, 2, 3, 4, 5, 6, 7];
export const TITLE_CHOICES: readonly TitlePlacement[] = ['picture', 'hover', 'below'];
export const WIDTH_CHOICES: readonly PageWidth[] = ['normal', 'wide', 'full'];
export const EFFECT_CHOICES: readonly BackgroundEffect[] = [
  'off',
  'spotlight',
  'magnet',
  'stars',
  'trail',
  'horizon',
];

export const DEFAULT_APPEARANCE: Appearance = {
  tileStyle: 'classic',
  perRow: 3,
  titles: 'picture',
  width: 'wide',
  effect: 'off',
};

function pick<T>(choices: readonly T[], value: unknown, fallback: T): T {
  return choices.find((choice) => choice === value) ?? fallback;
}

export function parseAppearance(raw: string | null): Appearance {
  let data: unknown = null;
  try {
    data = raw === null ? null : JSON.parse(raw);
  } catch {
    data = null;
  }
  const record = isRecord(data) ? data : {};
  return {
    tileStyle: pick(TILE_STYLE_CHOICES, record.tileStyle, DEFAULT_APPEARANCE.tileStyle),
    perRow: pick(PER_ROW_CHOICES, record.perRow, DEFAULT_APPEARANCE.perRow),
    titles: pick(TITLE_CHOICES, record.titles, DEFAULT_APPEARANCE.titles),
    width: pick(WIDTH_CHOICES, record.width, DEFAULT_APPEARANCE.width),
    effect: pick(EFFECT_CHOICES, record.effect, DEFAULT_APPEARANCE.effect),
  };
}

/** Whether `effect` can run with `tileStyle`: Horizon needs the Panorama wall. */
export function effectAllowed(effect: BackgroundEffect, tileStyle: TileStyle): boolean {
  return effect !== 'horizon' || tileStyle === 'panorama';
}

/** The effect the page runs: the stored one, or Off when the tile style cannot run it. */
export function runningEffect(appearance: Appearance): BackgroundEffect {
  return effectAllowed(appearance.effect, appearance.tileStyle) ? appearance.effect : 'off';
}
