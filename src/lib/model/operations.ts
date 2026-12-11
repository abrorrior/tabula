import { collectIds, newId } from './ids';
import { CURRENT_VERSION, FORMAT, type Group, type TabulaDocument, type Tile } from './types';
import { isHttpUrl } from './url';

export interface TileInput {
  url: string;
  title: string;
}

export interface TileLocation {
  tile: Tile;
  groupId: string;
  index: number;
}

export interface RemovedGroup {
  group: Group;
  index: number;
}

function withGroups(doc: TabulaDocument, groups: Group[]): TabulaDocument {
  return { ...doc, groups };
}

function requireGroup(doc: TabulaDocument, groupId: string): Group {
  const group = doc.groups.find((g) => g.id === groupId);
  if (!group) throw new Error(`Unknown group ${groupId}`);
  return group;
}

function requireTile(doc: TabulaDocument, tileId: string): TileLocation {
  const location = findTile(doc, tileId);
  if (!location) throw new Error(`Unknown tile ${tileId}`);
  return location;
}

function mapGroup(
  doc: TabulaDocument,
  groupId: string,
  fn: (group: Group) => Group,
): TabulaDocument {
  requireGroup(doc, groupId);
  return withGroups(
    doc,
    doc.groups.map((g) => (g.id === groupId ? fn(g) : g)),
  );
}

function insertAt<T>(items: readonly T[], index: number, item: T): T[] {
  const at = Math.max(0, Math.min(index, items.length));
  return [...items.slice(0, at), item, ...items.slice(at)];
}

function moveItem<T>(items: readonly T[], from: number, to: number): T[] {
  const rest = items.filter((_, i) => i !== from);
  const item = items[from];
  return item === undefined ? rest : insertAt(rest, to, item);
}

function requireUrl(url: string): string {
  if (!isHttpUrl(url)) throw new Error(`Invalid URL: ${url}`);
  return url;
}

function requireName(name: string): string {
  const trimmed = name.trim();
  if (trimmed === '') throw new Error('Group name cannot be empty');
  return trimmed;
}

export function createInitialDocument(): TabulaDocument {
  return {
    format: FORMAT,
    version: CURRENT_VERSION,
    groups: [{ id: newId(new Set()), name: 'Main', tiles: [] }],
    archive: { groups: [], tiles: [] },
  };
}

export function findTile(doc: TabulaDocument, tileId: string): TileLocation | undefined {
  for (const group of doc.groups) {
    for (const [index, tile] of group.tiles.entries()) {
      if (tile.id === tileId) return { tile, groupId: group.id, index };
    }
  }
  return undefined;
}

export function addTile(
  doc: TabulaDocument,
  groupId: string,
  input: TileInput,
): { doc: TabulaDocument; tileId: string } {
  const tileId = newId(collectIds(doc));
  const tile: Tile = { id: tileId, url: requireUrl(input.url), title: input.title.trim() };
  return { doc: mapGroup(doc, groupId, (g) => ({ ...g, tiles: [...g.tiles, tile] })), tileId };
}

export function updateTile(
  doc: TabulaDocument,
  tileId: string,
  changes: TileInput & { groupId: string },
): TabulaDocument {
  const location = requireTile(doc, tileId);
  const updated: Tile = { id: tileId, url: requireUrl(changes.url), title: changes.title.trim() };
  if (changes.groupId === location.groupId) {
    return mapGroup(doc, location.groupId, (g) => ({
      ...g,
      tiles: g.tiles.map((t) => (t.id === tileId ? updated : t)),
    }));
  }
  requireGroup(doc, changes.groupId);
  return withGroups(
    doc,
    doc.groups.map((g) => {
      if (g.id === location.groupId) return { ...g, tiles: g.tiles.filter((t) => t.id !== tileId) };
      if (g.id === changes.groupId) return { ...g, tiles: [...g.tiles, updated] };
      return g;
    }),
  );
}

export function removeTile(
  doc: TabulaDocument,
  tileId: string,
): { doc: TabulaDocument; removed: TileLocation } {
  const removed = requireTile(doc, tileId);
  return {
    doc: mapGroup(doc, removed.groupId, (g) => ({
      ...g,
      tiles: g.tiles.filter((t) => t.id !== tileId),
    })),
    removed,
  };
}

export function restoreTile(doc: TabulaDocument, removed: TileLocation): TabulaDocument {
  if (!doc.groups.some((g) => g.id === removed.groupId)) return doc;
  if (findTile(doc, removed.tile.id)) return doc;
  return mapGroup(doc, removed.groupId, (g) => ({
    ...g,
    tiles: insertAt(g.tiles, removed.index, removed.tile),
  }));
}

export function moveTile(doc: TabulaDocument, tileId: string, toIndex: number): TabulaDocument {
  const location = requireTile(doc, tileId);
  return mapGroup(doc, location.groupId, (g) => ({
    ...g,
    tiles: moveItem(g.tiles, location.index, toIndex),
  }));
}

export function addGroup(
  doc: TabulaDocument,
  name: string,
): { doc: TabulaDocument; groupId: string } {
  const groupId = newId(collectIds(doc));
  return {
    doc: withGroups(doc, [...doc.groups, { id: groupId, name: requireName(name), tiles: [] }]),
    groupId,
  };
}

export function renameGroup(doc: TabulaDocument, groupId: string, name: string): TabulaDocument {
  const trimmed = requireName(name);
  return mapGroup(doc, groupId, (g) => ({ ...g, name: trimmed }));
}

export function removeGroup(
  doc: TabulaDocument,
  groupId: string,
): { doc: TabulaDocument; removed: RemovedGroup } {
  if (doc.groups.length <= 1) throw new Error('Cannot delete the last group');
  const group = requireGroup(doc, groupId);
  const index = doc.groups.indexOf(group);
  return {
    doc: withGroups(
      doc,
      doc.groups.filter((g) => g.id !== groupId),
    ),
    removed: { group, index },
  };
}

export function restoreGroup(doc: TabulaDocument, removed: RemovedGroup): TabulaDocument {
  if (doc.groups.some((g) => g.id === removed.group.id)) return doc;
  return withGroups(doc, insertAt(doc.groups, removed.index, removed.group));
}

export function moveGroup(doc: TabulaDocument, groupId: string, toIndex: number): TabulaDocument {
  const from = doc.groups.indexOf(requireGroup(doc, groupId));
  return withGroups(doc, moveItem(doc.groups, from, toIndex));
}
