export const FORMAT = 'tabula';
export const CURRENT_VERSION = 2;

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

export interface ArchivedGroup extends Group {
  archivedAt: number;
}

/** A tile archived on its own, with the group it came from, for Restore. */
export interface ArchivedTile extends Tile {
  groupId: string;
  groupName: string;
  archivedAt: number;
}

export interface Archive {
  groups: ArchivedGroup[];
  tiles: ArchivedTile[];
}

export interface TabulaDocument {
  format: typeof FORMAT;
  version: typeof CURRENT_VERSION;
  groups: Group[];
  archive: Archive;
}

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };
