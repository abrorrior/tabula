import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { NOT_BOOKMARKS } from '@/lib/model/bookmarks';
import {
  exportFileName,
  NOT_JSON,
  parseImportFile,
  parseImportText,
  summarize,
  toExportJson,
} from '@/lib/model/import-export';
import type { TabulaDocument } from '@/lib/model/types';
import { ERRORS } from '@/lib/model/validate';

const fixtureText = readFileSync('tests/fixtures/sample-backup.json', 'utf8');

function fixtureDoc(): TabulaDocument {
  const result = parseImportText(fixtureText);
  if (!result.ok) throw new Error(result.error);
  return result.value;
}

describe('sample fixture', () => {
  it('is a valid backup with 4 groups and 16 tiles', () => {
    expect(summarize(fixtureDoc())).toEqual({ groups: 4, tiles: 16 });
  });
});

describe('toExportJson', () => {
  const now = new Date('2026-09-26T15:00:00.000Z');

  it('writes format, version, exportedAt, groups and archive, pretty-printed with 2 spaces', () => {
    const json = toExportJson(fixtureDoc(), now);
    const parsed = JSON.parse(json);
    expect(Object.keys(parsed)).toEqual(['format', 'version', 'exportedAt', 'groups', 'archive']);
    expect(parsed.exportedAt).toBe('2026-09-26T15:00:00.000Z');
    expect(json.startsWith('{\n  "format": "tabula",\n  "version": 2,')).toBe(true);
    expect(json.endsWith('}\n')).toBe(true);
  });

  it('round-trips through import unchanged', () => {
    const doc = fixtureDoc();
    expect(parseImportText(toExportJson(doc, now))).toEqual({ ok: true, value: doc });
  });

  it('round-trips the archive', () => {
    const doc: TabulaDocument = {
      ...fixtureDoc(),
      archive: {
        groups: [{ id: 'ag1', name: 'Old', archivedAt: 3, tiles: [] }],
        tiles: [
          {
            id: 'at1',
            url: 'https://work.example',
            title: 'Work',
            groupId: 'gone',
            groupName: 'Work',
            archivedAt: 4,
          },
        ],
      },
    };
    expect(parseImportText(toExportJson(doc, now))).toEqual({ ok: true, value: doc });
  });

  it('stays small: the 16-tile sample is under 4 KB', () => {
    expect(new TextEncoder().encode(toExportJson(fixtureDoc(), now)).length).toBeLessThan(4096);
  });
});

describe('exportFileName', () => {
  it('uses the local date', () => {
    expect(exportFileName(new Date(2026, 8, 6, 23, 59))).toBe('tabula-backup-2026-09-06.json');
    expect(exportFileName(new Date(2026, 8, 6, 0, 1))).toBe('tabula-backup-2026-09-06.json');
  });
});

describe('parseImportText', () => {
  it('rejects text that is not JSON', () => {
    expect(parseImportText('hello')).toEqual({ ok: false, error: NOT_JSON });
  });

  it('rejects JSON that is not a Tabula file', () => {
    expect(parseImportText('{"db":{"dials":[]}}')).toEqual({ ok: false, error: ERRORS.notTabula });
  });

  it('accepts a file that starts with a UTF-8 byte order mark', () => {
    expect(parseImportText(`\uFEFF${fixtureText}`)).toEqual({ ok: true, value: fixtureDoc() });
  });
});

describe('parseImportFile', () => {
  const chrome = readFileSync('tests/fixtures/bookmarks-chrome.html', 'utf8');

  it('reads JSON as a backup', () => {
    const result = parseImportFile(fixtureText);
    expect(result).toEqual({ ok: true, value: { kind: 'backup', doc: fixtureDoc() } });
  });

  it('keeps the backup messages for JSON that is not a Tabula backup', () => {
    expect(parseImportFile('{"db":{"dials":[]}}')).toEqual({ ok: false, error: ERRORS.notTabula });
  });

  it('reads a bookmarks file, with or without a byte order mark', () => {
    for (const text of [chrome, `﻿${chrome}`]) {
      const result = parseImportFile(text);
      if (!result.ok || result.value.kind !== 'bookmarks') throw new Error('expected bookmarks');
      expect(summarize(result.value.doc)).toEqual({ groups: 4, tiles: 8 });
      expect(result.value.skipped).toBe(3);
    }
  });

  it('keeps the not-JSON message for a broken backup', () => {
    expect(parseImportFile('{"format":"tabula","version":1,"groups":[')).toEqual({
      ok: false,
      error: NOT_JSON,
    });
  });

  it('refuses anything else with one message', () => {
    for (const text of ['hello', '<html><body><p>Hi</p></body></html>', '']) {
      expect(parseImportFile(text)).toEqual({ ok: false, error: NOT_BOOKMARKS });
    }
  });
});
