import { browser } from 'wxt/browser';
import { createInitialDocument } from '@/lib/model/operations';
import type { TabulaDocument } from '@/lib/model/types';
import { isRecord, parseDocument } from '@/lib/model/validate';

export const DATA_KEY = 'data';
export const UI_KEY = 'ui';

export type LoadResult =
  | { status: 'ok'; doc: TabulaDocument }
  | { status: 'invalid'; error: string };

export interface UiState {
  lastGroupId: string | null;
}

function toLoadResult(raw: unknown): LoadResult {
  const parsed = parseDocument(raw);
  return parsed.ok
    ? { status: 'ok', doc: parsed.value }
    : { status: 'invalid', error: parsed.error };
}

export async function saveDocument(doc: TabulaDocument): Promise<void> {
  await browser.storage.local.set({ [DATA_KEY]: doc });
}

export async function loadDocument(): Promise<LoadResult> {
  const stored = await browser.storage.local.get(DATA_KEY);
  const raw = stored[DATA_KEY];
  if (raw === undefined) {
    const doc = createInitialDocument();
    await saveDocument(doc);
    return { status: 'ok', doc };
  }
  return toLoadResult(raw);
}

export async function loadUi(): Promise<UiState> {
  const stored = await browser.storage.local.get(UI_KEY);
  const raw = stored[UI_KEY];
  return {
    lastGroupId: isRecord(raw) && typeof raw.lastGroupId === 'string' ? raw.lastGroupId : null,
  };
}

export async function saveUi(ui: UiState): Promise<void> {
  await browser.storage.local.set({ [UI_KEY]: ui });
}

export function onDocumentChanged(listener: (result: LoadResult) => void): () => void {
  const handler = (changes: Record<string, { newValue?: unknown }>, area: string) => {
    if (area !== 'local') return;
    const change = changes[DATA_KEY];
    if (change?.newValue === undefined) return;
    listener(toLoadResult(change.newValue));
  };
  browser.storage.onChanged.addListener(handler);
  return () => browser.storage.onChanged.removeListener(handler);
}
