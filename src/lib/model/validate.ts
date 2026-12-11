import { migrate } from './migrate';
import {
  type Archive,
  type ArchivedGroup,
  type ArchivedTile,
  CURRENT_VERSION,
  FORMAT,
  type Group,
  type Result,
  type TabulaDocument,
  type Tile,
} from './types';
import { isHttpUrl } from './url';

export const ERRORS = {
  notTabula: 'This is not a Tabula backup file.',
  badVersion: 'This file has an unsupported version number.',
  newerVersion: 'This file was made by a newer version of Tabula. Update Tabula, then try again.',
  noGroups: 'This file contains no groups.',
} as const;

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function fail(error: string): { ok: false; error: string } {
  return { ok: false, error };
}

function takeId(id: unknown, seen: Set<string>): Result<string> {
  if (typeof id !== 'string' || id === '')
    return fail('The file is damaged: an item is missing its id.');
  if (seen.has(id)) return fail(`The file is damaged: the id "${id}" is used twice.`);
  seen.add(id);
  return { ok: true, value: id };
}

function parseTiles(raw: unknown[], groupName: string, seen: Set<string>): Result<Tile[]> {
  const tiles: Tile[] = [];
  for (const [index, item] of raw.entries()) {
    const where = `tile ${index + 1} in group "${groupName}"`;
    if (!isRecord(item)) return fail(`The file is damaged: ${where} is invalid.`);
    const id = takeId(item.id, seen);
    if (!id.ok) return id;
    if (typeof item.url !== 'string' || !isHttpUrl(item.url)) {
      return fail(`Tile ${index + 1} in group "${groupName}" has an invalid web address.`);
    }
    if (item.title !== undefined && typeof item.title !== 'string') {
      return fail(`The file is damaged: ${where} has an invalid title.`);
    }
    tiles.push({ id: id.value, url: item.url, title: item.title ?? '' });
  }
  return { ok: true, value: tiles };
}

function parseGroups(raw: unknown, seen: Set<string>): Result<Group[]> {
  if (!Array.isArray(raw) || raw.length === 0) return fail(ERRORS.noGroups);
  const groups: Group[] = [];
  for (const [index, item] of raw.entries()) {
    if (!isRecord(item)) return fail(`The file is damaged: group ${index + 1} is invalid.`);
    const id = takeId(item.id, seen);
    if (!id.ok) return id;
    if (typeof item.name !== 'string' || item.name.trim() === '') {
      return fail(`Group ${index + 1} has no name.`);
    }
    const name = item.name.trim();
    if (!Array.isArray(item.tiles)) {
      return fail(`The file is damaged: group "${name}" has no tile list.`);
    }
    const tiles = parseTiles(item.tiles, name, seen);
    if (!tiles.ok) return tiles;
    groups.push({ id: id.value, name, tiles: tiles.value });
  }
  return { ok: true, value: groups };
}

export function parseDocument(input: unknown): Result<TabulaDocument> {
  if (!isRecord(input) || input.format !== FORMAT) return fail(ERRORS.notTabula);
  const { version } = input;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    return fail(ERRORS.badVersion);
  }
  if (version > CURRENT_VERSION) return fail(ERRORS.newerVersion);
  const current = migrate(input, version);
  const seen = new Set<string>();
  const groups = parseGroups(current.groups, seen);
  if (!groups.ok) return groups;
  const archive = parseArchive(current.archive, seen);
  if (!archive.ok) return archive;
  return {
    ok: true,
    value: {
      format: FORMAT,
      version: CURRENT_VERSION,
      groups: groups.value,
      archive: archive.value,
    },
  };
}

const isTime = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

function parseArchive(raw: unknown, seen: Set<string>): Result<Archive> {
  if (raw === undefined) return { ok: true, value: { groups: [], tiles: [] } };
  if (!isRecord(raw) || !Array.isArray(raw.groups) || !Array.isArray(raw.tiles)) {
    return fail('The file is damaged: the archive is invalid.');
  }
  const groups: ArchivedGroup[] = [];
  for (const [index, item] of raw.groups.entries()) {
    const invalid = fail(`The file is damaged: archived group ${index + 1} is invalid.`);
    if (!isRecord(item) || !isTime(item.archivedAt)) return invalid;
    const parsed = parseGroups([item], seen);
    if (!parsed.ok) return parsed;
    const [group] = parsed.value;
    if (!group) return invalid;
    groups.push({ ...group, archivedAt: item.archivedAt });
  }
  const tiles: ArchivedTile[] = [];
  for (const [index, item] of raw.tiles.entries()) {
    if (
      !isRecord(item) ||
      typeof item.groupId !== 'string' ||
      typeof item.groupName !== 'string' ||
      !isTime(item.archivedAt)
    ) {
      return fail(`The file is damaged: archived tile ${index + 1} is invalid.`);
    }
    const parsed = parseTiles([item], 'Archive', seen);
    if (!parsed.ok) return parsed;
    const [tile] = parsed.value;
    if (!tile) return fail(`The file is damaged: archived tile ${index + 1} is invalid.`);
    tiles.push({
      ...tile,
      groupId: item.groupId,
      groupName: item.groupName,
      archivedAt: item.archivedAt,
    });
  }
  return { ok: true, value: { groups, tiles } };
}
