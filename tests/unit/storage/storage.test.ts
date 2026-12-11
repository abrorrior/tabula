import { beforeEach, describe, expect, it } from 'vitest';
import { browser } from 'wxt/browser';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import type { TabulaDocument } from '@/lib/model/types';
import { ERRORS } from '@/lib/model/validate';
import {
  type LoadResult,
  loadDocument,
  loadUi,
  onDocumentChanged,
  saveDocument,
  saveUi,
} from '@/lib/storage/storage';

const doc: TabulaDocument = {
  format: 'tabula',
  version: 2,
  archive: { groups: [], tiles: [] },
  groups: [
    { id: 'g1', name: 'Main', tiles: [{ id: 't1', url: 'https://github.com', title: 'GitHub' }] },
  ],
};

beforeEach(() => {
  fakeBrowser.reset();
});

describe('loadDocument', () => {
  it('creates, saves and returns the initial document on first run', async () => {
    const result = await loadDocument();
    if (result.status !== 'ok') throw new Error('expected ok');
    expect(result.doc.groups.map((g) => g.name)).toEqual(['Main']);
    expect((await browser.storage.local.get('data')).data).toEqual(result.doc);
  });

  it('returns stored data', async () => {
    await browser.storage.local.set({ data: doc });
    expect(await loadDocument()).toEqual({ status: 'ok', doc });
  });

  it('loads data saved by Tabula 0.1.0, in format version 1', async () => {
    const { archive: _, ...saved } = { ...doc, version: 1 };
    await browser.storage.local.set({ data: saved });
    expect(await loadDocument()).toEqual({ status: 'ok', doc });
  });

  it('reports invalid stored data and leaves it untouched', async () => {
    await browser.storage.local.set({ data: { format: 'tabula', version: 99, groups: [] } });
    expect(await loadDocument()).toEqual({ status: 'invalid', error: ERRORS.newerVersion });
    expect((await browser.storage.local.get('data')).data).toEqual({
      format: 'tabula',
      version: 99,
      groups: [],
    });
  });
});

describe('saveDocument', () => {
  it('writes the document under the data key', async () => {
    await saveDocument(doc);
    expect((await browser.storage.local.get('data')).data).toEqual(doc);
  });
});

describe('ui state', () => {
  it('defaults to no last group', async () => {
    expect(await loadUi()).toEqual({ lastGroupId: null });
  });

  it('round-trips', async () => {
    await saveUi({ lastGroupId: 'g1' });
    expect(await loadUi()).toEqual({ lastGroupId: 'g1' });
  });

  it('ignores malformed ui data', async () => {
    await browser.storage.local.set({ ui: { lastGroupId: 5 } });
    expect(await loadUi()).toEqual({ lastGroupId: null });
  });
});

describe('onDocumentChanged', () => {
  it('reports parsed data changes and stops after unsubscribe', async () => {
    const seen: LoadResult[] = [];
    const stop = onDocumentChanged((result) => seen.push(result));
    await saveDocument(doc);
    await saveUi({ lastGroupId: 'g1' });
    stop();
    await saveDocument({ ...doc, groups: [{ id: 'g2', name: 'X', tiles: [] }] });
    expect(seen).toEqual([{ status: 'ok', doc }]);
  });
});
