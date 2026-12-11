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

export function archiveGroup(doc: TabulaDocument, groupId: string, now: number): TabulaDocument {
  if (doc.groups.length <= 1) throw new Error('Cannot archive the last group');
  const group = doc.groups.find((g) => g.id === groupId);
  if (!group) throw new Error(`Unknown group ${groupId}`);
  return {
    ...doc,
    groups: doc.groups.filter((g) => g.id !== groupId),
    archive: { ...doc.archive, groups: [...doc.archive.groups, { ...group, archivedAt: now }] },
  };
}

/** Puts an archived group back at the end of the bar. */
export function restoreArchivedGroup(doc: TabulaDocument, groupId: string): TabulaDocument {
  const archived = doc.archive.groups.find((g) => g.id === groupId);
  if (!archived) throw new Error(`Unknown archived group ${groupId}`);
  const { archivedAt: _, ...group } = archived;
  return {
    ...doc,
    groups: [...doc.groups, group],
    archive: { ...doc.archive, groups: doc.archive.groups.filter((g) => g.id !== groupId) },
  };
}

export function deleteArchivedGroup(doc: TabulaDocument, groupId: string): TabulaDocument {
  if (!doc.archive.groups.some((g) => g.id === groupId)) {
    throw new Error(`Unknown archived group ${groupId}`);
  }
  return {
    ...doc,
    archive: { ...doc.archive, groups: doc.archive.groups.filter((g) => g.id !== groupId) },
  };
}
