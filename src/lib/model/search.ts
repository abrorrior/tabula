import { displayTitle } from './display';
import type { TabulaDocument, Tile } from './types';

export interface SearchHit {
  tile: Tile;
  groupId: string;
  groupName: string;
}

const LEADING_SCHEME = /^https?:\/\//;
const LEADING_WWW = /^www\./;

function stripAddress(value: string): string {
  return value.replace(LEADING_SCHEME, '').replace(LEADING_WWW, '');
}

function normalizeQuery(query: string): string {
  return stripAddress(query.trim().toLowerCase()).replace(/\/$/, '');
}

/** Matching hits, those whose shown title starts with the query first. */
function search(candidates: SearchHit[], query: string): SearchHit[] {
  const q = normalizeQuery(query);
  if (q === '') return [];
  const first: SearchHit[] = [];
  const rest: SearchHit[] = [];
  for (const hit of candidates) {
    const title = hit.tile.title.toLowerCase();
    const address = stripAddress(hit.tile.url.toLowerCase());
    if (!title.includes(q) && !address.includes(q)) continue;
    (displayTitle(hit.tile).toLowerCase().startsWith(q) ? first : rest).push(hit);
  }
  return [...first, ...rest];
}

export function searchTiles(doc: TabulaDocument, query: string): SearchHit[] {
  const candidates = doc.groups.flatMap((group) =>
    group.tiles.map((tile) => ({ tile, groupId: group.id, groupName: group.name })),
  );
  return search(candidates, query);
}

/** Archived tiles, named by the group they came from or are archived in. */
export function searchArchive(doc: TabulaDocument, query: string): SearchHit[] {
  const inGroups = doc.archive.groups.flatMap((group) =>
    group.tiles.map((tile) => ({ tile, groupId: group.id, groupName: group.name })),
  );
  const single = doc.archive.tiles.map((tile) => ({
    tile,
    groupId: tile.groupId,
    groupName: tile.groupName,
  }));
  return search([...inGroups, ...single], query);
}
