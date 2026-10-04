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

export function searchTiles(doc: TabulaDocument, query: string): SearchHit[] {
  const q = normalizeQuery(query);
  if (q === '') return [];
  const first: SearchHit[] = [];
  const rest: SearchHit[] = [];
  for (const group of doc.groups) {
    for (const tile of group.tiles) {
      const title = tile.title.toLowerCase();
      const address = stripAddress(tile.url.toLowerCase());
      if (!title.includes(q) && !address.includes(q)) continue;
      const hit = { tile, groupId: group.id, groupName: group.name };
      (displayTitle(tile).toLowerCase().startsWith(q) ? first : rest).push(hit);
    }
  }
  return [...first, ...rest];
}
