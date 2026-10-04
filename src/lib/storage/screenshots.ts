import { browser } from 'wxt/browser';
import {
  isRunState,
  isScreenshot,
  type RunState,
  type Screenshot,
  type ShotInfo,
} from '@/lib/model/screenshots';

const PREFIX = 'shot:';
export const RUN_KEY = 'shots-run';

type Changes = Record<string, { oldValue?: unknown; newValue?: unknown }>;

export function shotKey(tileId: string): string {
  return PREFIX + tileId;
}

export async function loadScreenshots(tileIds: string[]): Promise<Map<string, Screenshot>> {
  const shots = new Map<string, Screenshot>();
  if (tileIds.length === 0) return shots;
  const stored = await browser.storage.local.get(tileIds.map(shotKey));
  for (const id of tileIds) {
    const value = stored[shotKey(id)];
    if (isScreenshot(value)) shots.set(id, value);
  }
  return shots;
}

export async function loadScreenshotIndex(): Promise<Map<string, ShotInfo>> {
  const stored = await browser.storage.local.get(null);
  const index = new Map<string, ShotInfo>();
  for (const [key, value] of Object.entries(stored)) {
    if (key.startsWith(PREFIX) && isScreenshot(value)) {
      index.set(key.slice(PREFIX.length), { url: value.url, width: value.width });
    }
  }
  return index;
}

export async function saveScreenshot(tileIds: string[], shot: Screenshot): Promise<void> {
  await browser.storage.local.set(Object.fromEntries(tileIds.map((id) => [shotKey(id), shot])));
}

export async function removeScreenshots(tileIds: string[]): Promise<void> {
  if (tileIds.length > 0) await browser.storage.local.remove(tileIds.map(shotKey));
}

export function onScreenshotsChanged(
  listener: (changes: Map<string, Screenshot | null>) => void,
): () => void {
  const handler = (changes: Changes, area: string) => {
    if (area !== 'local') return;
    const shots = new Map<string, Screenshot | null>();
    for (const [key, change] of Object.entries(changes)) {
      if (!key.startsWith(PREFIX)) continue;
      const id = key.slice(PREFIX.length);
      if (change.newValue === undefined || change.newValue === null) shots.set(id, null);
      else if (isScreenshot(change.newValue)) shots.set(id, change.newValue);
    }
    if (shots.size > 0) listener(shots);
  };
  browser.storage.onChanged.addListener(handler);
  return () => browser.storage.onChanged.removeListener(handler);
}

export async function loadRun(): Promise<RunState | null> {
  const value = (await browser.storage.session.get(RUN_KEY))[RUN_KEY];
  return isRunState(value) ? value : null;
}

export async function saveRun(run: RunState): Promise<void> {
  await browser.storage.session.set({ [RUN_KEY]: run });
}

export function onRunChanged(
  listener: (run: RunState | null, previous: RunState | null) => void,
): () => void {
  const handler = (changes: Changes, area: string) => {
    const change = changes[RUN_KEY];
    if (area !== 'session' || !change) return;
    const run = isRunState(change.newValue) ? change.newValue : null;
    const previous = isRunState(change.oldValue) ? change.oldValue : null;
    listener(run, previous);
  };
  browser.storage.onChanged.addListener(handler);
  return () => browser.storage.onChanged.removeListener(handler);
}

export async function clearStaleRun(): Promise<void> {
  const run = await loadRun();
  if (run?.status === 'running') await saveRun({ ...run, status: 'stopped' });
}
