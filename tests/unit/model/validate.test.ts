import { describe, expect, it } from 'vitest';
import { migrate } from '@/lib/model/migrate';
import { ERRORS, parseDocument } from '@/lib/model/validate';

function validRaw() {
  return {
    format: 'tabula',
    version: 2,
    groups: [
      {
        id: 'g1',
        name: 'Main',
        tiles: [
          { id: 't1', url: 'https://github.com', title: 'GitHub' },
          { id: 't2', url: 'http://youtube.com', title: '' },
        ],
      },
      { id: 'g2', name: 'Empty', tiles: [] },
    ],
    archive: {
      groups: [
        {
          id: 'g3',
          name: 'Old project',
          archivedAt: 7,
          tiles: [{ id: 't3', url: 'https://old.example', title: 'Old' }],
        },
      ],
      tiles: [
        {
          id: 't4',
          url: 'https://work.example',
          title: 'Work',
          groupId: 'g1',
          groupName: 'Main',
          archivedAt: 8,
        },
      ],
    },
  };
}

function errorOf(input: unknown): string {
  const result = parseDocument(input);
  if (result.ok) throw new Error('expected a validation error');
  return result.error;
}

function at<T>(items: readonly T[], index: number): T {
  const item = items[index];
  if (item === undefined) throw new Error(`no item at index ${index}`);
  return item;
}

describe('parseDocument', () => {
  it('accepts a valid document unchanged', () => {
    expect(parseDocument(validRaw())).toEqual({ ok: true, value: validRaw() });
  });

  it('treats a missing title as empty', () => {
    const raw = validRaw();
    at(raw.groups, 0).tiles[0] = { id: 't1', url: 'https://github.com' } as never;
    const result = parseDocument(raw);
    expect(result.ok && result.value.groups[0]?.tiles[0]?.title).toBe('');
  });

  it('drops unknown fields, including exportedAt', () => {
    const raw = {
      ...validRaw(),
      exportedAt: '2026-09-26T15:00:00Z',
      theme: 'x',
      groups: validRaw().groups.map((g) => ({
        ...g,
        color: 'red',
        tiles: g.tiles.map((t) => ({ ...t, clicks: 5 })),
      })),
    };
    expect(parseDocument(raw)).toEqual({ ok: true, value: validRaw() });
  });

  it('trims group names', () => {
    const raw = validRaw();
    at(raw.groups, 0).name = '  Main  ';
    const result = parseDocument(raw);
    expect(result.ok && result.value.groups[0]?.name).toBe('Main');
  });

  it.each([null, [], 'tabula', 42])('rejects non-object %j', (input) => {
    expect(errorOf(input)).toBe(ERRORS.notTabula);
  });

  it('rejects another format', () => {
    expect(errorOf({ ...validRaw(), format: 'other' })).toBe(ERRORS.notTabula);
  });

  it.each([undefined, 0, 1.5, '1'])('rejects version %j', (version) => {
    expect(errorOf({ ...validRaw(), version })).toBe(ERRORS.badVersion);
  });

  it('rejects a newer version with a clear message', () => {
    expect(errorOf({ ...validRaw(), version: 3 })).toBe(ERRORS.newerVersion);
  });

  it.each([undefined, [], 'x'])('rejects groups %j', (groups) => {
    expect(errorOf({ ...validRaw(), groups })).toBe(ERRORS.noGroups);
  });

  it('rejects a group without a name', () => {
    const raw = validRaw();
    at(raw.groups, 1).name = '   ';
    expect(errorOf(raw)).toBe('Group 2 has no name.');
  });

  it('rejects a group without a tile list', () => {
    const raw = validRaw();
    at(raw.groups, 1).tiles = 'none' as never;
    expect(errorOf(raw)).toBe('The file is damaged: group "Empty" has no tile list.');
  });

  it.each(['javascript:alert(1)', 'data:text/html,hi', 'chrome://settings', 'github.com', 42])(
    'rejects tile url %j',
    (url) => {
      const raw = validRaw();
      at(at(raw.groups, 0).tiles, 1).url = url as never;
      expect(errorOf(raw)).toBe('Tile 2 in group "Main" has an invalid web address.');
    },
  );

  it('rejects a non-string title', () => {
    const raw = validRaw();
    at(at(raw.groups, 0).tiles, 0).title = 7 as never;
    expect(errorOf(raw)).toBe('The file is damaged: tile 1 in group "Main" has an invalid title.');
  });

  it('rejects a missing id', () => {
    const raw = validRaw();
    at(at(raw.groups, 0).tiles, 0).id = '';
    expect(errorOf(raw)).toBe('The file is damaged: an item is missing its id.');
  });

  it('rejects an id used by both a group and a tile', () => {
    const raw = validRaw();
    at(at(raw.groups, 0).tiles, 0).id = 'g2';
    expect(errorOf(raw)).toBe('The file is damaged: the id "g2" is used twice.');
  });
});

describe('archive', () => {
  it('imports a version-1 file with an empty archive', () => {
    const { archive: _, ...raw } = { ...validRaw(), version: 1 };
    const result = parseDocument(raw);
    expect(result.ok && result.value.version).toBe(2);
    expect(result.ok && result.value.archive).toEqual({ groups: [], tiles: [] });
  });

  it('rejects an archived tile without the group it came from', () => {
    const raw = validRaw();
    const { groupName: _, ...tile } = at(raw.archive.tiles, 0);
    expect(errorOf({ ...raw, archive: { ...raw.archive, tiles: [tile] } })).toBe(
      'The file is damaged: archived tile 1 is invalid.',
    );
  });

  it('rejects an archived group without its date', () => {
    const raw = validRaw();
    const { archivedAt: _, ...group } = at(raw.archive.groups, 0);
    expect(errorOf({ ...raw, archive: { ...raw.archive, groups: [group] } })).toBe(
      'The file is damaged: archived group 1 is invalid.',
    );
  });

  it('rejects an id used by both an active and an archived tile', () => {
    const raw = validRaw();
    at(raw.archive.tiles, 0).id = 't1';
    expect(errorOf(raw)).toBe('The file is damaged: the id "t1" is used twice.');
  });
});

describe('migrate', () => {
  it('returns a current-version document as is', () => {
    const raw = validRaw();
    expect(migrate(raw, 2)).toBe(raw);
  });

  it('adds an empty archive to a version-1 document', () => {
    expect(migrate({ groups: [] }, 1)).toEqual({ groups: [], archive: { groups: [], tiles: [] } });
  });
});
