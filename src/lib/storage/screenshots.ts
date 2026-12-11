import { browser } from 'wxt/browser';
import {
  isRunState,
  isScreenshot,
  isShotFailure,
  type RunState,
  type Screenshot,
  type ShotFailure,
  type ShotInfo,
} from '@/lib/model/screenshots';

const PREFIX = 'shot:';
const FAIL_PREFIX = 'shot-failed:';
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
  await browser.storage.local.remove(tileIds.map((id) => FAIL_PREFIX + id));
}

/** Removes both the shots and the recorded failures of these tiles. */
export async function removeScreenshots(tileIds: string[]): Promise<void> {
  if (tileIds.length === 0) return;
  await browser.storage.local.remove(tileIds.flatMap((id) => [shotKey(id), FAIL_PREFIX + id]));
}

export async function saveFailure(tileIds: string[], failure: ShotFailure): Promise<void> {
  await browser.storage.local.set(
    Object.fromEntries(tileIds.map((id) => [FAIL_PREFIX + id, failure])),
  );
}

export async function loadFailures(tileIds: string[]): Promise<Map<string, ShotFailure>> {
  const failures = new Map<string, ShotFailure>();
  if (tileIds.length === 0) return failures;
  const stored = await browser.storage.local.get(tileIds.map((id) => FAIL_PREFIX + id));
  for (const id of tileIds) {
    const value = stored[FAIL_PREFIX + id];
    if (isShotFailure(value)) failures.set(id, value);
  }
  return failures;
}

export async function loadFailureIds(): Promise<string[]> {
  const stored = await browser.storage.local.get(null);
  return Object.keys(stored)
    .filter((key) => key.startsWith(FAIL_PREFIX))
    .map((key) => key.slice(FAIL_PREFIX.length));
}

export function onFailuresChanged(
  listener: (changes: Map<string, ShotFailure | null>) => void,
): () => void {
  const handler = (changes: Changes, area: string) => {
    if (area !== 'local') return;
    const failures = new Map<string, ShotFailure | null>();
    for (const [key, change] of Object.entries(changes)) {
      if (!key.startsWith(FAIL_PREFIX)) continue;
      const id = key.slice(FAIL_PREFIX.length);
      if (isShotFailure(change.newValue)) failures.set(id, change.newValue);
      else if (change.oldValue !== undefined) failures.set(id, null);
    }
    if (failures.size > 0) listener(failures);
  };
  browser.storage.onChanged.addListener(handler);
  return () => browser.storage.onChanged.removeListener(handler);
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
