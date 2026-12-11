import type { TabulaDocument } from './types';

export function newId(taken: ReadonlySet<string>): string {
  for (;;) {
    const bytes = crypto.getRandomValues(new Uint8Array(4));
    const id = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    if (!taken.has(id)) return id;
  }
}

export function collectIds(doc: TabulaDocument): Set<string> {
  const ids = new Set<string>();
  for (const group of [...doc.groups, ...doc.archive.groups]) {
    ids.add(group.id);
    for (const tile of group.tiles) ids.add(tile.id);
  }
  for (const tile of doc.archive.tiles) ids.add(tile.id);
  return ids;
}
