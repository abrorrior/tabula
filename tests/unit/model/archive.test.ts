import { describe, expect, it } from 'vitest';
import {
  archiveCount,
  archiveGroup,
  archiveTile,
  deleteArchivedGroup,
  deleteArchivedTile,
  restoreArchivedGroup,
  restoreArchivedTile,
  tileOrigin,
} from '@/lib/model/archive';
import { orphanIds } from '@/lib/model/screenshots';
import type { TabulaDocument } from '@/lib/model/types';
import { parseDocument } from '@/lib/model/validate';

function sample(): TabulaDocument {
  return {
    format: 'tabula',
    version: 2,
    archive: { groups: [], tiles: [] },
    groups: [
      {
        id: 'g1',
        name: 'Main',
        tiles: [
          { id: 'a', url: 'https://a.com', title: 'A' },
          { id: 'b', url: 'https://b.com', title: 'B' },
        ],
      },
      { id: 'g2', name: 'Other', tiles: [{ id: 'c', url: 'https://c.com', title: 'C' }] },
    ],
  };
}

describe('archiveTile', () => {
  it('moves the tile out of its group into the archive, remembering where it came from', () => {
    const doc = archiveTile(sample(), 'a', 50);
    expect(doc.groups[0]?.tiles.map((t) => t.id)).toEqual(['b']);
    expect(doc.archive.tiles).toEqual([
      {
        id: 'a',
        url: 'https://a.com',
        title: 'A',
        groupId: 'g1',
        groupName: 'Main',
        archivedAt: 50,
      },
    ]);
    expect(parseDocument(doc)).toEqual({ ok: true, value: doc });
    expect(archiveCount(doc)).toBe(1);
  });

  it('throws for an unknown tile', () => {
    expect(() => archiveTile(sample(), 'zz', 1)).toThrow();
  });
});

describe('restoreArchivedTile', () => {
  it('puts the tile back at the end of its group', () => {
    const doc = restoreArchivedTile(archiveTile(sample(), 'a', 1), 'a');
    expect(doc.groups[0]?.tiles.map((t) => t.id)).toEqual(['b', 'a']);
    expect(doc.groups[0]?.tiles[1]).toEqual({ id: 'a', url: 'https://a.com', title: 'A' });
    expect(doc.archive.tiles).toEqual([]);
  });

  it('puts the tile in another group when asked', () => {
    const doc = restoreArchivedTile(archiveTile(sample(), 'a', 1), 'a', 'g2');
    expect(doc.groups[1]?.tiles.map((t) => t.id)).toEqual(['c', 'a']);
  });

  it('refuses when the group it came from is gone and no other is given', () => {
    const archived = archiveTile(sample(), 'c', 1);
    const doc = { ...archived, groups: archived.groups.filter((g) => g.id !== 'g2') };
    expect(tileOrigin(doc, 'c')).toBeNull();
    expect(() => restoreArchivedTile(doc, 'c')).toThrow();
    expect(tileOrigin(archiveTile(sample(), 'a', 1), 'a')?.name).toBe('Main');
  });
});

describe('deleteArchivedTile', () => {
  it('removes the tile for good', () => {
    const doc = deleteArchivedTile(archiveTile(sample(), 'a', 1), 'a');
    expect(doc.archive.tiles).toEqual([]);
    expect(archiveCount(doc)).toBe(0);
  });
});

describe('archiveGroup', () => {
  it('moves the whole group, with its tiles, into the archive', () => {
    const doc = archiveGroup(sample(), 'g1', 9);
    expect(doc.groups.map((g) => g.id)).toEqual(['g2']);
    expect(doc.archive.groups).toEqual([{ ...sample().groups[0], archivedAt: 9 }]);
    expect(parseDocument(doc)).toEqual({ ok: true, value: doc });
    expect(archiveCount(doc)).toBe(1);
  });

  it('refuses to archive the last active group', () => {
    const doc = archiveGroup(sample(), 'g1', 1);
    expect(() => archiveGroup(doc, 'g2', 1)).toThrow();
  });
});

describe('restoreArchivedGroup', () => {
  it('puts the group back at the end of the bar', () => {
    const doc = restoreArchivedGroup(archiveGroup(sample(), 'g1', 1), 'g1');
    expect(doc.groups.map((g) => g.id)).toEqual(['g2', 'g1']);
    expect(doc.groups[1]).toEqual(sample().groups[0]);
    expect(doc.archive.groups).toEqual([]);
  });
});

describe('deleteArchivedGroup', () => {
  it('removes the group and its tiles for good', () => {
    const doc = deleteArchivedGroup(archiveGroup(sample(), 'g1', 1), 'g1');
    expect(doc.archive.groups).toEqual([]);
    expect(doc.groups.map((g) => g.id)).toEqual(['g2']);
  });
});

describe('screenshots of archived tiles', () => {
  it('are kept: archived tiles are not orphans', () => {
    expect(orphanIds(archiveTile(sample(), 'a', 1), ['a', 'gone'])).toEqual(['gone']);
    expect(orphanIds(archiveGroup(sample(), 'g1', 1), ['a', 'b', 'gone'])).toEqual(['gone']);
  });
});
