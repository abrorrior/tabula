import { beforeEach, describe, expect, it, vi } from 'vitest';
import { browser } from 'wxt/browser';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import type { RunState, Screenshot, ShotFailure } from '@/lib/model/screenshots';
import {
  clearStaleRun,
  loadFailureIds,
  loadFailures,
  loadRun,
  loadScreenshotIndex,
  loadScreenshots,
  onFailuresChanged,
  onRunChanged,
  onScreenshotsChanged,
  removeScreenshots,
  saveFailure,
  saveRun,
  saveScreenshot,
} from '@/lib/storage/screenshots';

const shot: Screenshot = {
  url: 'https://a.com',
  capturedAt: 5,
  width: 800,
  image: 'data:image/webp;base64,AA',
};
const running: RunState = {
  status: 'running',
  total: 3,
  done: 1,
  added: 1,
  failed: 0,
  title: null,
};

beforeEach(() => {
  fakeBrowser.reset();
});

describe('screenshots', () => {
  it('saves one shot under every given tile id and reads them back', async () => {
    await saveScreenshot(['t1', 't2'], shot);
    expect(await loadScreenshots(['t1', 't2', 't3'])).toEqual(
      new Map([
        ['t1', shot],
        ['t2', shot],
      ]),
    );
  });

  it('ignores damaged entries', async () => {
    await browser.storage.local.set({ 'shot:t1': { url: 'x' } });
    expect(await loadScreenshots(['t1'])).toEqual(new Map());
  });

  it('lists the address and width of every stored shot, ignoring other keys', async () => {
    await browser.storage.local.set({ data: { anything: true } });
    await saveScreenshot(['t1'], shot);
    await browser.storage.local.set({
      'shot:t2': { url: 'https://b.com', capturedAt: 1, image: 'data:image/webp;base64,AA' },
    });
    expect(await loadScreenshotIndex()).toEqual(
      new Map([
        ['t1', { url: 'https://a.com', width: 800 }],
        ['t2', { url: 'https://b.com', width: undefined }],
      ]),
    );
  });

  it('removes shots', async () => {
    await saveScreenshot(['t1', 't2'], shot);
    await removeScreenshots(['t1']);
    expect([...(await loadScreenshots(['t1', 't2'])).keys()]).toEqual(['t2']);
  });

  it('reports saved and removed shots', async () => {
    const listener = vi.fn();
    const stop = onScreenshotsChanged(listener);
    await saveScreenshot(['t1'], shot);
    expect(listener).toHaveBeenLastCalledWith(new Map([['t1', shot]]));
    await removeScreenshots(['t1']);
    expect(listener).toHaveBeenLastCalledWith(new Map([['t1', null]]));
    stop();
  });

  it('does not report unrelated changes', async () => {
    const listener = vi.fn();
    const stop = onScreenshotsChanged(listener);
    await browser.storage.local.set({ data: {} });
    expect(listener).not.toHaveBeenCalled();
    stop();
  });
});

describe('failures', () => {
  const failure: ShotFailure = { url: 'https://a.com', reason: 'no-answer', at: 5 };

  it('saves a failure under every given tile id and reads them back', async () => {
    await saveFailure(['t1', 't2'], failure);
    expect(await loadFailures(['t1', 't3'])).toEqual(new Map([['t1', failure]]));
    expect((await loadFailureIds()).sort()).toEqual(['t1', 't2']);
  });

  it('forgets the failure once a screenshot of the tile is saved', async () => {
    await saveFailure(['t1'], failure);
    await saveScreenshot(['t1'], shot);
    expect(await loadFailures(['t1'])).toEqual(new Map());
  });

  it('removes failures together with shots', async () => {
    await saveFailure(['t1'], failure);
    await removeScreenshots(['t1']);
    expect(await loadFailureIds()).toEqual([]);
  });

  it('reports saved and cleared failures', async () => {
    const listener = vi.fn();
    const stop = onFailuresChanged(listener);
    await saveFailure(['t1'], failure);
    expect(listener).toHaveBeenLastCalledWith(new Map([['t1', failure]]));
    await saveScreenshot(['t1'], shot);
    expect(listener).toHaveBeenLastCalledWith(new Map([['t1', null]]));
    stop();
  });
});

describe('run state', () => {
  it('saves and loads the run in session storage', async () => {
    expect(await loadRun()).toBeNull();
    await saveRun(running);
    expect(await loadRun()).toEqual(running);
    expect((await browser.storage.session.get('shots-run'))['shots-run']).toEqual(running);
  });

  it('reports run changes with the previous state', async () => {
    const listener = vi.fn();
    const stop = onRunChanged(listener);
    await saveRun(running);
    expect(listener).toHaveBeenLastCalledWith(running, null);
    const finished: RunState = { ...running, status: 'finished' };
    await saveRun(finished);
    expect(listener).toHaveBeenLastCalledWith(finished, running);
    stop();
  });

  it('marks a run left "running" by a killed background script as stopped', async () => {
    await saveRun(running);
    await clearStaleRun();
    expect(await loadRun()).toEqual({ ...running, status: 'stopped' });
  });

  it('leaves a finished run alone', async () => {
    const finished: RunState = { ...running, status: 'finished' };
    await saveRun(finished);
    await clearStaleRun();
    expect(await loadRun()).toEqual(finished);
  });
});
