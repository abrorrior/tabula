import { findTile, removeTile } from './operations';
import type { Group, TabulaDocument } from './types';

/** How many archived groups and single tiles there are. */
export function archiveCount(doc: TabulaDocument): number {
  return doc.archive.groups.length + doc.archive.tiles.length;
}

export function archiveTile(doc: TabulaDocument, tileId: string, now: number): TabulaDocument {
  const location = findTile(doc, tileId);
  if (!location) throw new Error(`Unknown tile ${tileId}`);
  const group = doc.groups.find((g) => g.id === location.groupId);
  const { doc: next } = removeTile(doc, tileId);
  const archived = {
    ...location.tile,
    groupId: location.groupId,
    groupName: group?.name ?? '',
    archivedAt: now,
  };
  return { ...next, archive: { ...next.archive, tiles: [...next.archive.tiles, archived] } };
}

/** The active group an archived tile came from, or null when that group is gone. */
export function tileOrigin(doc: TabulaDocument, tileId: string): Group | null {
  const tile = doc.archive.tiles.find((t) => t.id === tileId);
  return doc.groups.find((g) => g.id === tile?.groupId) ?? null;
}

/** Puts an archived tile back at the end of its group, or of `groupId` when given. */
export function restoreArchivedTile(
  doc: TabulaDocument,
  tileId: string,
  groupId?: string,
): TabulaDocument {
  const archived = doc.archive.tiles.find((t) => t.id === tileId);
  if (!archived) throw new Error(`Unknown archived tile ${tileId}`);
  const targetId = groupId ?? archived.groupId;
  if (!doc.groups.some((g) => g.id === targetId)) throw new Error(`Unknown group ${targetId}`);
  const tile = { id: archived.id, url: archived.url, title: archived.title };
  return {
    ...doc,
    groups: doc.groups.map((g) => (g.id === targetId ? { ...g, tiles: [...g.tiles, tile] } : g)),
    archive: { ...doc.archive, tiles: doc.archive.tiles.filter((t) => t.id !== tileId) },
  };
}

export function deleteArchivedTile(doc: TabulaDocument, tileId: string): TabulaDocument {
  if (!doc.archive.tiles.some((t) => t.id === tileId)) {
    throw new Error(`Unknown archived tile ${tileId}`);
  }
  return {
    ...doc,
    archive: { ...doc.archive, tiles: doc.archive.tiles.filter((t) => t.id !== tileId) },
  };
}
