import { describe, expect, it } from 'vitest';
import {
  addGroup,
  addTile,
  createInitialDocument,
  findTile,
  moveGroup,
  moveTile,
  removeGroup,
  removeTile,
  renameGroup,
  restoreGroup,
  restoreTile,
  updateTile,
} from '@/lib/model/operations';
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
          { id: 'c', url: 'https://c.com', title: 'C' },
        ],
      },
      { id: 'g2', name: 'Other', tiles: [{ id: 'd', url: 'https://d.com', title: 'D' }] },
      { id: 'g3', name: 'Third', tiles: [] },
    ],
  };
}

const tileIds = (doc: TabulaDocument, groupIndex: number) =>
  doc.groups[groupIndex]?.tiles.map((t) => t.id);
const groupIds = (doc: TabulaDocument) => doc.groups.map((g) => g.id);

describe('createInitialDocument', () => {
  it('has one empty group named Main and is valid', () => {
    const doc = createInitialDocument();
    expect(doc.groups).toHaveLength(1);
    expect(doc.groups[0]?.name).toBe('Main');
    expect(doc.groups[0]?.tiles).toEqual([]);
    expect(parseDocument(doc).ok).toBe(true);
  });
});

describe('tiles', () => {
  it('adds a tile at the end of the group with a new unique id and trimmed title', () => {
    const before = sample();
    const { doc, tileId } = addTile(before, 'g1', { url: 'https://e.com/', title: '  E  ' });
    expect(tileIds(doc, 0)).toEqual(['a', 'b', 'c', tileId]);
    expect(findTile(doc, tileId)?.tile).toEqual({ id: tileId, url: 'https://e.com/', title: 'E' });
    expect(['a', 'b', 'c', 'd', 'g1', 'g2', 'g3']).not.toContain(tileId);
    expect(before).toEqual(sample());
  });

  it('refuses a non-http url', () => {
    expect(() => addTile(sample(), 'g1', { url: 'javascript:alert(1)', title: '' })).toThrow();
  });

  it('refuses an unknown group', () => {
    expect(() => addTile(sample(), 'nope', { url: 'https://e.com', title: '' })).toThrow();
  });

  it('updates a tile in place when the group is unchanged', () => {
    const doc = updateTile(sample(), 'b', { url: 'https://bb.com/', title: 'BB', groupId: 'g1' });
    expect(tileIds(doc, 0)).toEqual(['a', 'b', 'c']);
    expect(findTile(doc, 'b')?.tile).toEqual({ id: 'b', url: 'https://bb.com/', title: 'BB' });
  });

  it('moves a tile to the end of another group when the group changes', () => {
    const doc = updateTile(sample(), 'a', { url: 'https://a.com', title: 'A', groupId: 'g2' });
    expect(tileIds(doc, 0)).toEqual(['b', 'c']);
    expect(tileIds(doc, 1)).toEqual(['d', 'a']);
  });

  it('removes a tile and remembers where it was', () => {
    const { doc, removed } = removeTile(sample(), 'b');
    expect(tileIds(doc, 0)).toEqual(['a', 'c']);
    expect(removed).toEqual({
      tile: { id: 'b', url: 'https://b.com', title: 'B' },
      groupId: 'g1',
      index: 1,
    });
  });

  it('restores a removed tile at its original position', () => {
    const { doc, removed } = removeTile(sample(), 'b');
    expect(restoreTile(doc, removed)).toEqual(sample());
  });

  it('restoring twice does not duplicate the tile', () => {
    const { doc, removed } = removeTile(sample(), 'b');
    const once = restoreTile(doc, removed);
    expect(restoreTile(once, removed)).toEqual(once);
  });

  it('restoring into a group that no longer exists changes nothing', () => {
    const { doc, removed } = removeTile(sample(), 'd');
    const withoutGroup = removeGroup(doc, 'g2').doc;
    expect(restoreTile(withoutGroup, removed)).toEqual(withoutGroup);
  });

  it.each([
    ['a', 2, ['b', 'c', 'a']],
    ['c', 0, ['c', 'a', 'b']],
    ['b', 1, ['a', 'b', 'c']],
    ['a', 99, ['b', 'c', 'a']],
    ['c', -5, ['c', 'a', 'b']],
  ] as const)('moves %s to index %i', (id, toIndex, expected) => {
    expect(tileIds(moveTile(sample(), id, toIndex), 0)).toEqual(expected);
  });
});

describe('groups', () => {
  it('adds a group at the end with a trimmed name', () => {
    const { doc, groupId } = addGroup(sample(), '  Reading ');
    expect(groupIds(doc)).toEqual(['g1', 'g2', 'g3', groupId]);
    expect(doc.groups[3]).toEqual({ id: groupId, name: 'Reading', tiles: [] });
  });

  it('refuses an empty name', () => {
    expect(() => addGroup(sample(), '   ')).toThrow();
    expect(() => renameGroup(sample(), 'g1', '')).toThrow();
  });

  it('renames a group', () => {
    expect(renameGroup(sample(), 'g2', ' Home ').groups[1]?.name).toBe('Home');
  });

  it('removes a group with its tiles and restores it at the same position', () => {
    const { doc, removed } = removeGroup(sample(), 'g1');
    expect(groupIds(doc)).toEqual(['g2', 'g3']);
    expect(removed.index).toBe(0);
    expect(restoreGroup(doc, removed)).toEqual(sample());
  });

  it('refuses to remove the last group', () => {
    const doc = createInitialDocument();
    expect(() => removeGroup(doc, doc.groups[0]?.id ?? '')).toThrow();
  });

  it('moves a group', () => {
    expect(groupIds(moveGroup(sample(), 'g3', 0))).toEqual(['g3', 'g1', 'g2']);
    expect(groupIds(moveGroup(sample(), 'g1', 2))).toEqual(['g2', 'g3', 'g1']);
  });
});
