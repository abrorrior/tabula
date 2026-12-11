import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  type BookmarksImport,
  bookmarksFileName,
  looksLikeBookmarks,
  NO_LINKS,
  NOT_BOOKMARKS,
  parseBookmarksHtml,
  toBookmarksHtml,
} from '@/lib/model/bookmarks';
import type { TabulaDocument } from '@/lib/model/types';
import { parseDocument } from '@/lib/model/validate';

const chrome = readFileSync('tests/fixtures/bookmarks-chrome.html', 'utf8');
const firefox = readFileSync('tests/fixtures/bookmarks-firefox.html', 'utf8');

function read(html: string): BookmarksImport {
  const result = parseBookmarksHtml(html);
  if (!result.ok) throw new Error(result.error);
  return result.value;
}

/** Group names with their tiles as "title url". */
function outline(html: string): Array<[string, string[]]> {
  return read(html).doc.groups.map((g) => [g.name, g.tiles.map((t) => `${t.title} ${t.url}`)]);
}

/** A bookmarks file whose root list holds `body`. */
const file = (body: string) =>
  `<!DOCTYPE NETSCAPE-Bookmark-file-1>\n<TITLE>Bookmarks</TITLE>\n<H1>Bookmarks</H1>\n<DL><p>\n${body}\n</DL><p>\n`;

describe('parseBookmarksHtml', () => {
  it('reads a Chrome file: bar folders become groups, nesting is flattened', () => {
    expect(outline(chrome)).toEqual([
      ['Bookmarks bar', ['Wikipedia https://www.wikipedia.org/']],
      ['News', ['BBC News https://www.bbc.com/news', 'Hacker News https://news.ycombinator.com/']],
      [
        'Dev & Docs',
        [
          'MDN Web Docs https://developer.mozilla.org/',
          'Svelte docs https://svelte.dev/docs',
          'Svelte 4 https://v4.svelte.dev/',
          'TypeScript "Handbook" https://www.typescriptlang.org/docs/?lang=en&v=6',
        ],
      ],
      ['Other bookmarks', ['Internet Archive https://archive.org/']],
    ]);
  });

  it('counts the bookmarks it cannot turn into tiles', () => {
    expect(read(chrome).skipped).toBe(3);
    expect(read(firefox).skipped).toBe(1);
  });

  it('reads a Firefox file: toolbar and Other Bookmarks are see-through', () => {
    expect(outline(firefox)).toEqual([
      ['Other bookmarks', ['Get Help https://support.mozilla.org/']],
      [
        'Reading',
        ['Project Gutenberg https://www.gutenberg.org/', 'Open Library https://openlibrary.org/'],
      ],
      ['Bookmarks Toolbar', ['OpenStreetMap https://www.openstreetmap.org/']],
      ['Other Bookmarks', ['W3C https://www.w3.org/']],
    ]);
  });

  it('makes a document that passes Tabula’s own checks, with unique ids', () => {
    const { doc } = read(chrome);
    expect(parseDocument(doc)).toEqual({ ok: true, value: doc });
    const ids = doc.groups.flatMap((g) => [g.id, ...g.tiles.map((t) => t.id)]);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('treats a folder of only folders as see-through, as Chrome’s "Imported" folder', () => {
    const html = file(`
      <DT><H3 PERSONAL_TOOLBAR_FOLDER="true">Bookmarks bar</H3>
      <DL><p>
        <DT><H3>Imported</H3>
        <DL><p>
          <DT><H3>Main</H3>
          <DL><p><DT><A HREF="https://a.example/">A</A></DL><p>
          <DT><H3>Work</H3>
          <DL><p><DT><A HREF="https://b.example/">B</A></DL><p>
        </DL><p>
      </DL><p>`);
    expect(outline(html)).toEqual([
      ['Main', ['A https://a.example/']],
      ['Work', ['B https://b.example/']],
    ]);
  });

  it('keeps repeated links and repeated group names', () => {
    const html = file(`
      <DT><H3>Daily</H3>
      <DL><p><DT><A HREF="https://a.example/">A</A><DT><A HREF="https://a.example/">A</A></DL><p>
      <DT><H3>Daily</H3>
      <DL><p><DT><A HREF="https://a.example/">A</A></DL><p>`);
    expect(outline(html)).toEqual([
      ['Daily', ['A https://a.example/', 'A https://a.example/']],
      ['Daily', ['A https://a.example/']],
    ]);
  });

  it('cleans names and titles', () => {
    const long = 'x'.repeat(250);
    const html = file(`
      <DT><H3></H3>
      <DL><p>
        <DT><A HREF="https://a.example/">  Spaced
           out&nbsp;title  </A>
        <DT><A HREF="https://b.example/">${long}</A>
        <DT><A HREF="https://c.example/">it&#39;s &lt;b&gt; &#x263A;</A>
        <DT><A HREF="https://d.example/"></A>
      </DL><p>`);
    const [group] = read(html).doc.groups;
    expect(group?.name).toBe('Untitled folder');
    expect(group?.tiles.map((t) => t.title)).toEqual([
      'Spaced out title',
      'x'.repeat(200),
      "it's <b> ☺",
      '',
    ]);
  });

  it('reads lower-case tags and single-quoted addresses', () => {
    const html = file(`<dt><h3>Mixed</h3><dl><p><dt><a href='https://a.example/'>A</a></dl><p>`);
    expect(outline(html)).toEqual([['Mixed', ['A https://a.example/']]]);
  });

  it('reads CRLF files and drops markup inside titles', () => {
    expect(outline(chrome.replace(/\n/g, '\r\n'))).toEqual(outline(chrome));
    const html = file(
      `<DT><H3>Tags</H3><DL><p><DT><A HREF="https://a.example/">Big <b>news</b></A></DL><p>`,
    );
    expect(outline(html)).toEqual([['Tags', ['Big news https://a.example/']]]);
  });

  it('reads a large file with icons', () => {
    const icon = `data:image/png;base64,${'A'.repeat(3000)}`;
    const links = Array.from(
      { length: 5000 },
      (_, i) => `<DT><A HREF="https://site${i}.example/" ICON="${icon}">Site ${i}</A>`,
    ).join('\n');
    const started = performance.now();
    const { doc } = read(file(`<DT><H3>Many</H3><DL><p>${links}</DL><p>`));
    expect(doc.groups[0]?.tiles).toHaveLength(5000);
    expect(performance.now() - started).toBeLessThan(2000);
  });

  it('refuses a file that is not a bookmarks file', () => {
    expect(parseBookmarksHtml('<html><body><p>Hello</p></body></html>')).toEqual({
      ok: false,
      error: NOT_BOOKMARKS,
    });
  });

  it('refuses a bookmarks file with no web links', () => {
    const html = file(`<DT><A HREF="javascript:void(0)">Tool</A><DT><H3>Empty</H3><DL><p></DL><p>`);
    expect(parseBookmarksHtml(html)).toEqual({ ok: false, error: NO_LINKS });
  });
});

describe('looksLikeBookmarks', () => {
  it('knows the bookmark file header and bookmark entries', () => {
    expect(looksLikeBookmarks(chrome)).toBe(true);
    expect(looksLikeBookmarks('<DL><p><DT><A HREF="https://a.example/">A</A></DL>')).toBe(true);
    expect(looksLikeBookmarks('<html><body><a href="https://a.example/">A</a></body></html>')).toBe(
      false,
    );
    expect(looksLikeBookmarks('hello')).toBe(false);
  });
});

describe('toBookmarksHtml', () => {
  const now = new Date('2026-10-04T12:00:00.000Z');
  const doc: TabulaDocument = {
    format: 'tabula',
    version: 2,
    archive: { groups: [], tiles: [] },
    groups: [
      {
        id: 'g1',
        name: 'Work & "Play"',
        tiles: [
          { id: 't1', url: 'https://a.example/?x=1&y=<2>', title: "It's <A>" },
          { id: 't2', url: 'https://www.b.example/', title: '' },
        ],
      },
      { id: 'g2', name: 'Empty', tiles: [] },
      { id: 'g3', name: 'Reading', tiles: [{ id: 't3', url: 'https://c.example/', title: 'C' }] },
    ],
  };

  it('writes a standard bookmarks file, one folder per group, everything escaped', () => {
    const html = toBookmarksHtml(doc, now);
    expect(html.startsWith('<!DOCTYPE NETSCAPE-Bookmark-file-1>\n')).toBe(true);
    expect(html).toContain('<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">');
    expect(html).toContain(
      '    <DT><H3 ADD_DATE="1791115200" LAST_MODIFIED="1791115200">Work &amp; &quot;Play&quot;</H3>',
    );
    expect(html).toContain(
      '        <DT><A HREF="https://a.example/?x=1&amp;y=&lt;2&gt;" ADD_DATE="1791115200">It&#39;s &lt;A&gt;</A>',
    );
    expect(html.endsWith('</DL><p>\n')).toBe(true);
  });

  it('names a bookmark with an empty title as Tabula shows it', () => {
    expect(toBookmarksHtml(doc, now)).toContain('>b.example</A>');
  });

  it('reads back as the same groups and tiles; empty groups are skipped', () => {
    expect(outline(toBookmarksHtml(doc, now))).toEqual([
      [
        'Work & "Play"',
        ["It's <A> https://a.example/?x=1&y=<2>", 'b.example https://www.b.example/'],
      ],
      ['Reading', ['C https://c.example/']],
    ]);
  });

  it('puts the archive last, in an Archive folder: groups as subfolders, single tiles loose', () => {
    const html = toBookmarksHtml(
      {
        ...doc,
        archive: {
          groups: [
            {
              id: 'ag',
              name: 'Thesis',
              archivedAt: 1,
              tiles: [{ id: 'a1', url: 'https://scholar.example/', title: 'Scholar' }],
            },
          ],
          tiles: [
            {
              id: 'a2',
              url: 'https://jira.example/',
              title: 'Jira',
              groupId: 'g1',
              groupName: 'Main',
              archivedAt: 2,
            },
          ],
        },
      },
      now,
    );
    expect(html).toContain(
      [
        '    <DT><H3 ADD_DATE="1791115200" LAST_MODIFIED="1791115200">Archive</H3>',
        '    <DL><p>',
        '        <DT><H3 ADD_DATE="1791115200" LAST_MODIFIED="1791115200">Thesis</H3>',
        '        <DL><p>',
        '            <DT><A HREF="https://scholar.example/" ADD_DATE="1791115200">Scholar</A>',
        '        </DL><p>',
        '        <DT><A HREF="https://jira.example/" ADD_DATE="1791115200">Jira</A>',
        '    </DL><p>',
        '</DL><p>',
      ].join('\n'),
    );
  });

  it('writes no Archive folder when nothing is archived', () => {
    expect(toBookmarksHtml(doc, now)).not.toContain('>Archive</H3>');
  });

  it('a file of only empty groups is refused instead of wiping the setup', () => {
    const empty: TabulaDocument = { ...doc, groups: [{ id: 'g2', name: 'Empty', tiles: [] }] };
    expect(parseBookmarksHtml(toBookmarksHtml(empty, now))).toEqual({ ok: false, error: NO_LINKS });
  });
});

describe('bookmarksFileName', () => {
  it('names the file by the local date', () => {
    expect(bookmarksFileName(new Date(2026, 0, 5, 23, 59))).toBe(
      'tabula-bookmarks-2026-01-05.html',
    );
  });
});
