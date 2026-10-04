export const FORMAT = 'tabula';
export const CURRENT_VERSION = 1;

export interface Tile {
  id: string;
  url: string;
  title: string;
}

export interface Group {
  id: string;
  name: string;
  tiles: Tile[];
}

export interface TabulaDocument {
  format: typeof FORMAT;
  version: typeof CURRENT_VERSION;
  groups: Group[];
}

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };
