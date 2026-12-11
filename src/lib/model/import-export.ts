import {
  type BookmarksImport,
  looksLikeBookmarks,
  NOT_BOOKMARKS,
  parseBookmarksHtml,
} from './bookmarks';
import type { Result, TabulaDocument } from './types';
import { parseDocument } from './validate';

export const NOT_JSON = 'This file is not a valid backup (it is not JSON).';

export function parseImportText(text: string): Result<TabulaDocument> {
  let data: unknown;
  try {
    data = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    return { ok: false, error: NOT_JSON };
  }
  return parseDocument(data);
}

export function toExportJson(doc: TabulaDocument, now: Date): string {
  const file = {
    format: doc.format,
    version: doc.version,
    exportedAt: now.toISOString(),
    groups: doc.groups.map((g) => ({
      id: g.id,
      name: g.name,
      tiles: g.tiles.map((t) => ({ id: t.id, url: t.url, title: t.title })),
    })),
    archive: {
      groups: doc.archive.groups.map((g) => ({
        id: g.id,
        name: g.name,
        archivedAt: g.archivedAt,
        tiles: g.tiles.map((t) => ({ id: t.id, url: t.url, title: t.title })),
      })),
      tiles: doc.archive.tiles.map((t) => ({
        id: t.id,
        url: t.url,
        title: t.title,
        groupId: t.groupId,
        groupName: t.groupName,
        archivedAt: t.archivedAt,
      })),
    },
  };
  return `${JSON.stringify(file, null, 2)}\n`;
}

export function exportFileName(now: Date): string {
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `tabula-backup-${now.getFullYear()}-${month}-${day}.json`;
}

export function summarize(doc: TabulaDocument): { groups: number; tiles: number } {
  return {
    groups: doc.groups.length,
    tiles: doc.groups.reduce((sum, g) => sum + g.tiles.length, 0),
  };
}

export type ImportFile =
  | { kind: 'backup'; doc: TabulaDocument }
  | ({ kind: 'bookmarks' } & BookmarksImport);

/** Reads either file Import accepts: JSON content as a backup, otherwise a bookmarks file. */
export function parseImportFile(text: string): Result<ImportFile> {
  const backup = parseImportText(text);
  if (backup.ok) return { ok: true, value: { kind: 'backup', doc: backup.value } };
  if (backup.error !== NOT_JSON) return backup;
  const content = text.replace(/^\uFEFF/, '');
  // Broken JSON is a damaged backup, not a bookmarks file: keep the backup's message.
  if (/^\s*[{[]/.test(content)) return backup;
  if (!looksLikeBookmarks(content)) return { ok: false, error: NOT_BOOKMARKS };
  const bookmarks = parseBookmarksHtml(content);
  return bookmarks.ok ? { ok: true, value: { kind: 'bookmarks', ...bookmarks.value } } : bookmarks;
}
