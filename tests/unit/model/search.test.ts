import { describe, expect, it } from 'vitest';
import { searchArchive, searchTiles } from '@/lib/model/search';
import type { TabulaDocument } from '@/lib/model/types';

const doc: TabulaDocument = {
  format: 'tabula',
  version: 2,
  archive: { groups: [], tiles: [] },
  groups: [
    {
      id: 'g1',
      name: 'Main',
      tiles: [
        { id: 'gmail', url: 'https://gmail.com', title: 'Gmail' },
        { id: 'github', url: 'https://github.com', title: 'GitHub' },
        { id: 'notes', url: 'https://docs.google.com/', title: 'Work Notes' },
        { id: 'music', url: 'https://music.youtube.com', title: 'My Music' },
        { id: 'youtube', url: 'https://www.youtube.com/', title: '' },
      ],
    },
    {
      id: 'g2',
      name: 'Yandex',
      tiles: [
        { id: 'mail', url: 'https://mail.yandex.ru', title: 'Yandex Mail' },
        {
          id: 'practicum',
          url: 'http://practicum.yandex.ru',
          title: 'Онлайн-курсы Яндекс Практикум',
        },
        { id: 'cpp', url: 'https://isocpp.org', title: 'C++ (ISO)' },
      ],
    },
    {
      id: 'g3',
      name: 'Mail',
      tiles: [{ id: 'proton', url: 'https://proton.me/mail', title: 'Mail — Proton' }],
    },
  ],
};

const ids = (query: string) => searchTiles(doc, query).map((hit) => hit.tile.id);

describe('searchArchive', () => {
  const withArchive: TabulaDocument = {
    ...doc,
    archive: {
      groups: [
        {
          id: 'ag',
          name: 'Thesis',
          archivedAt: 1,
          tiles: [{ id: 'scholar', url: 'https://scholar.google.com', title: 'Scholar' }],
        },
      ],
      tiles: [
        {
          id: 'jira',
          url: 'https://jira.work.example',
          title: 'Jira',
          groupId: 'g1',
          groupName: 'Main',
          archivedAt: 2,
        },
      ],
    },
  };

  it('finds archived tiles, alone and in archived groups, named by where they came from', () => {
    expect(searchArchive(withArchive, 'jira').map((hit) => [hit.tile.id, hit.groupName])).toEqual([
      ['jira', 'Main'],
    ]);
    expect(
      searchArchive(withArchive, 'scholar').map((hit) => [hit.tile.id, hit.groupName]),
    ).toEqual([['scholar', 'Thesis']]);
  });

  it('keeps archived tiles out of the main results', () => {
    expect(searchTiles(withArchive, 'jira')).toEqual([]);
    expect(searchArchive(withArchive, '')).toEqual([]);
  });
});

describe('searchTiles', () => {
  it('matches the title, ignoring case', () => {
    expect(ids('NOTES')).toEqual(['notes']);
  });

  it('matches the address', () => {
    expect(ids('google')).toEqual(['notes']);
  });

  it('ignores case in Cyrillic titles', () => {
    expect(ids('яНДЕКС')).toEqual(['practicum']);
  });

  it('ignores the scheme and www. of stored addresses', () => {
    expect(ids('youtube.com')).toEqual(['youtube', 'music']);
    expect(ids('www')).toEqual([]);
    expect(ids('https')).toEqual([]);
    expect(ids('http')).toEqual([]);
  });

  it('ignores the scheme, www. and a trailing slash in a pasted address', () => {
    expect(ids('HTTPS://WWW.YouTube.com/')).toEqual(['youtube', 'music']);
    expect(ids('https://gmail.com/')).toEqual(['gmail']);
  });

  it('returns nothing for a query that is blank after normalization', () => {
    for (const query of ['', '   ', 'https://', 'www.', '/', 'http://www./']) {
      expect(ids(query)).toEqual([]);
    }
  });

  it('treats punctuation literally', () => {
    expect(ids('c++')).toEqual(['cpp']);
    expect(ids('(')).toEqual(['cpp']);
    expect(ids('.*')).toEqual([]);
  });

  it('matches spaces literally', () => {
    expect(ids('yandex mail')).toEqual(['mail']);
    expect(ids('mail yandex')).toEqual([]);
  });

  it('lists titles starting with the query first, then the rest in group and tile order', () => {
    expect(ids('mail')).toEqual(['proton', 'gmail', 'mail']);
  });

  it('uses the hostname as the title for the starts-with rule when the title is empty', () => {
    expect(ids('youtube')).toEqual(['youtube', 'music']);
  });

  it('returns the group id and name with each tile', () => {
    expect(searchTiles(doc, 'proton')).toEqual([
      { tile: doc.groups[2]?.tiles[0], groupId: 'g3', groupName: 'Mail' },
    ]);
  });
});
