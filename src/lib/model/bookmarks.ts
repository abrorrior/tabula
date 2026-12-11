import { displayTitle } from './display';
import { newId } from './ids';
import {
  CURRENT_VERSION,
  FORMAT,
  type Group,
  type Result,
  type TabulaDocument,
  type Tile,
} from './types';
import { isHttpUrl } from './url';

/** Reads and writes the bookmarks file every browser exports (the Netscape bookmark file). */

export const NOT_BOOKMARKS =
  'This file is neither a Tabula backup nor a bookmarks file. In your browser, open the bookmark manager and choose Export bookmarks.';
export const NO_LINKS = 'This bookmarks file has no web links Tabula can add.';

/** Names and titles from a bookmarks file are cut to this many characters. */
const MAX_TEXT = 200;
const ROOT_LINKS = 'Other bookmarks';
const UNTITLED = 'Untitled folder';
/** How browsers mark their own top-level folders (Chrome's bar, Firefox's toolbar and Other Bookmarks). */
const SPECIAL = /\b(?:PERSONAL_TOOLBAR_FOLDER|UNFILED_BOOKMARKS_FOLDER)\s*=/i;
const TOKENS =
  /<DL\b[^>]*>|<\/DL\s*>|<H3\b([^>]*)>([\s\S]*?)<\/H3\s*>|<A\b([^>]*)>([\s\S]*?)<\/A\s*>/gi;
const NAMED: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

interface Link {
  kind: 'link';
  url: string;
  title: string;
}

interface Folder {
  kind: 'folder';
  name: string;
  special: boolean;
  items: Array<Link | Folder>;
}

interface Draft {
  name: string;
  links: Link[];
}

export interface BookmarksImport {
  doc: TabulaDocument;
  skipped: number;
}

function decode(html: string): string {
  return html.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (entity, code: string) => {
    if (code.startsWith('#')) {
      const hex = code[1] === 'x' || code[1] === 'X';
      const point = Number.parseInt(code.slice(hex ? 2 : 1), hex ? 16 : 10);
      return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : entity;
    }
    return NAMED[code.toLowerCase()] ?? entity;
  });
}

/** What a name or title shows: inner tags dropped, escapes decoded, whitespace collapsed. */
function text(html: string): string {
  const plain = decode(html.replace(/<[^>]*>/g, ''))
    .replace(/\s+/g, ' ')
    .trim();
  return Array.from(plain).slice(0, MAX_TEXT).join('');
}

function attribute(attributes: string, name: string): string {
  const match = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(
    attributes,
  );
  return decode(match?.[1] ?? match?.[2] ?? match?.[3] ?? '').trim();
}

/** The file's folders and links as a tree. A list (`<DL>`) belongs to the folder named just
    before it; the first list is the root's. */
function readTree(html: string): Folder {
  const root: Folder = { kind: 'folder', name: '', special: true, items: [] };
  const open: Folder[] = [];
  let named: Folder | null = null;
  for (const [tag, folderAttributes, folderName, linkAttributes, linkTitle] of html.matchAll(
    TOKENS,
  )) {
    const inside = open.at(-1) ?? root;
    if (folderAttributes !== undefined) {
      named = {
        kind: 'folder',
        name: text(folderName ?? '') || UNTITLED,
        special: SPECIAL.test(folderAttributes),
        items: [],
      };
      inside.items.push(named);
    } else if (linkAttributes !== undefined) {
      inside.items.push({
        kind: 'link',
        url: attribute(linkAttributes, 'HREF'),
        title: text(linkTitle ?? ''),
      });
      named = null;
    } else if (tag.startsWith('</')) {
      open.pop();
      named = null;
    } else {
      open.push(named ?? (open.length === 0 ? root : inside));
      named = null;
    }
  }
  return root;
}

function linksIn(folder: Folder): Link[] {
  return folder.items.flatMap((item) => (item.kind === 'link' ? [item] : linksIn(item)));
}

function seeThrough(folder: Folder, inRoot: boolean): boolean {
  if (inRoot && folder.special) return true;
  return folder.items.length > 0 && folder.items.every((item) => item.kind === 'folder');
}

/** Groups from a see-through folder: one per folder inside it, and one for its loose links,
    named `looseName`, where the first of them lies. */
function collect(folder: Folder, looseName: string, isRoot: boolean, out: Draft[]): void {
  let loose: Draft | null = null;
  for (const item of folder.items) {
    if (item.kind === 'link') {
      if (!loose) {
        loose = { name: looseName, links: [] };
        out.push(loose);
      }
      loose.links.push(item);
    } else if (seeThrough(item, isRoot)) {
      collect(item, item.name, false, out);
    } else {
      out.push({ name: item.name, links: linksIn(item) });
    }
  }
}

export function looksLikeBookmarks(html: string): boolean {
  return /<!DOCTYPE\s+NETSCAPE-Bookmark-file-1\s*>/i.test(html) || /<DT>\s*<(?:H3|A)\b/i.test(html);
}

export function parseBookmarksHtml(html: string): Result<BookmarksImport> {
  if (!looksLikeBookmarks(html)) return { ok: false, error: NOT_BOOKMARKS };
  const drafts: Draft[] = [];
  collect(readTree(html), ROOT_LINKS, true, drafts);
  const taken = new Set<string>();
  const take = () => {
    const id = newId(taken);
    taken.add(id);
    return id;
  };
  const groups: Group[] = [];
  let skipped = 0;
  for (const draft of drafts) {
    const usable = draft.links.filter((link) => isHttpUrl(link.url));
    skipped += draft.links.length - usable.length;
    if (usable.length === 0) continue;
    groups.push({
      id: take(),
      name: draft.name,
      tiles: usable.map((link) => ({ id: take(), url: link.url, title: link.title })),
    });
  }
  if (groups.length === 0) return { ok: false, error: NO_LINKS };
  return {
    ok: true,
    value: {
      doc: { format: FORMAT, version: CURRENT_VERSION, groups, archive: { groups: [], tiles: [] } },
      skipped,
    },
  };
}

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => ESCAPES[char] ?? char);

/** One folder per group, no wrapper: browsers put an imported file in a folder of their own. */
export function toBookmarksHtml(doc: TabulaDocument, now: Date): string {
  const date = Math.floor(now.getTime() / 1000);
  const lines = [
    '<!DOCTYPE NETSCAPE-Bookmark-file-1>',
    '<!-- This is an automatically generated file.',
    '     It will be read and overwritten.',
    '     DO NOT EDIT! -->',
    '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">',
    '<TITLE>Bookmarks</TITLE>',
    '<H1>Bookmarks</H1>',
    '<DL><p>',
  ];
  const folder = (name: string, indent: string) => [
    `${indent}<DT><H3 ADD_DATE="${date}" LAST_MODIFIED="${date}">${escapeHtml(name)}</H3>`,
    `${indent}<DL><p>`,
  ];
  const link = (tile: Tile, indent: string) =>
    `${indent}<DT><A HREF="${escapeHtml(tile.url)}" ADD_DATE="${date}">${escapeHtml(displayTitle(tile))}</A>`;
  for (const group of doc.groups) {
    lines.push(...folder(group.name, '    '));
    for (const tile of group.tiles) lines.push(link(tile, '        '));
    lines.push('    </DL><p>');
  }
  const { archive } = doc;
  if (archive.groups.length > 0 || archive.tiles.length > 0) {
    lines.push(...folder('Archive', '    '));
    for (const group of archive.groups) {
      lines.push(...folder(group.name, '        '));
      for (const tile of group.tiles) lines.push(link(tile, '            '));
      lines.push('        </DL><p>');
    }
    for (const tile of archive.tiles) lines.push(link(tile, '        '));
    lines.push('    </DL><p>');
  }
  lines.push('</DL><p>', '');
  return lines.join('\n');
}

export function bookmarksFileName(now: Date): string {
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `tabula-bookmarks-${now.getFullYear()}-${month}-${day}.html`;
}
