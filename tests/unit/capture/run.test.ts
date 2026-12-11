import { describe, expect, it } from 'vitest';
import { CAPTURE_LIMIT_MS, CaptureRunner, type Capturer, type RunDeps } from '@/lib/capture/run';
import {
  type RunState,
  type Screenshot,
  SHOT_WIDTH,
  type ShotFailure,
} from '@/lib/model/screenshots';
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
        { id: 't1', url: 'https://a.com', title: 'A' },
        { id: 't2', url: 'https://b.com', title: 'B' },
        { id: 't3', url: 'https://a.com', title: 'A2' },
      ],
    },
  ],
};

interface Setup {
  urls?: Map<string, string>;
  fail?: string[];
  storedFailures?: string[];
  gated?: boolean;
  hang?: string[];
  openFails?: boolean;
  document?: TabulaDocument | null;
}

function setup(options: Setup = {}) {
  const calls: Array<[string, string[]]> = [];
  const saved = new Map<string, Screenshot>();
  const failures = new Map<string, ShotFailure>();
  const removed: string[] = [];
  const runs: RunState[] = [];
  const events: string[] = [];
  const gates: Array<() => void> = [];
  const limits: Array<() => void> = [];
  const waits: number[] = [];
  let closeWindow: () => void = () => {};

  const capturer: Capturer = {
    async open(onClosed) {
      events.push('open');
      closeWindow = onClosed;
      if (options.openFails) throw new Error('no window');
    },
    async capture(url, upcoming) {
      calls.push([url, upcoming]);
      if (options.hang?.includes(url)) await new Promise(() => {});
      if (options.gated) await new Promise<void>((resolve) => gates.push(resolve));
      return options.fail?.includes(url)
        ? { failed: 'error-page' }
        : { image: `data:image/webp;base64,${url}` };
    },
    async close() {
      events.push('close');
    },
  };
  const deps: RunDeps = {
    capturer,
    loadDocument: async () => (options.document === undefined ? doc : options.document),
    loadScreenshotIndex: async () =>
      new Map(
        [...(options.urls ?? new Map())].map(([id, url]) => [id, { url, width: SHOT_WIDTH }]),
      ),
    saveScreenshot: async (ids, shot) => {
      for (const id of ids) saved.set(id, shot);
    },
    saveFailure: async (ids, failure) => {
      for (const id of ids) failures.set(id, failure);
    },
    loadFailureIds: async () => options.storedFailures ?? [],
    removeScreenshots: async (ids) => {
      removed.push(...ids);
    },
    saveRun: async (run) => {
      runs.push(run);
    },
    now: () => 1000,
    wait: (ms) => {
      waits.push(ms);
      return new Promise<void>((resolve) => limits.push(resolve));
    },
  };
  const capturing = async () => {
    while (gates.length === 0) await new Promise((r) => setTimeout(r, 0));
  };
  const release = async () => {
    await capturing();
    gates.shift()?.();
  };
  const expire = async () => {
    while (limits.length === 0) await new Promise((r) => setTimeout(r, 0));
    limits.shift()?.();
  };
  return {
    runner: new CaptureRunner(deps),
    calls,
    saved,
    failures,
    removed,
    runs,
    events,
    capturing,
    release,
    expire,
    waits,
    closeWindow: () => closeWindow(),
  };
}

describe('CaptureRunner.addMissing', () => {
  it('captures each missing address once, preloading the next ones, and saves it for every tile', async () => {
    const t = setup();
    expect(await t.runner.addMissing()).toBe('started');
    await t.runner.whenIdle();
    expect(t.calls).toEqual([
      ['https://a.com', ['https://b.com']],
      ['https://b.com', []],
    ]);
    expect([...t.saved.keys()].sort()).toEqual(['t1', 't2', 't3']);
    expect(t.saved.get('t3')).toEqual({
      url: 'https://a.com',
      capturedAt: 1000,
      width: SHOT_WIDTH,
      image: 'data:image/webp;base64,https://a.com',
    });
    expect(t.events).toEqual(['open', 'close']);
    expect(t.runs[0]).toEqual({
      status: 'running',
      total: 3,
      done: 0,
      added: 0,
      failed: 0,
      title: null,
    });
    expect(t.runs.at(-1)).toEqual({
      status: 'finished',
      total: 3,
      done: 3,
      added: 3,
      failed: 0,
      title: null,
    });
  });

  it('preloads at most three addresses ahead', async () => {
    const tiles = ['a', 'b', 'c', 'd', 'e'].map((n) => ({
      id: n,
      url: `https://${n}.com`,
      title: n,
    }));
    const t = setup({ document: { ...doc, groups: [{ id: 'g1', name: 'Main', tiles }] } });
    await t.runner.addMissing();
    await t.runner.whenIdle();
    expect(t.calls.slice(0, 2)).toEqual([
      ['https://a.com', ['https://b.com', 'https://c.com', 'https://d.com']],
      ['https://b.com', ['https://c.com', 'https://d.com', 'https://e.com']],
    ]);
  });

  it('skips tiles that already show their address', async () => {
    const t = setup({ urls: new Map([['t2', 'https://b.com']]) });
    await t.runner.addMissing();
    await t.runner.whenIdle();
    expect(t.calls.map(([url]) => url)).toEqual(['https://a.com']);
  });

  it('removes screenshots of tiles that no longer exist', async () => {
    const t = setup({ urls: new Map([['gone', 'https://x.com']]) });
    await t.runner.addMissing();
    await t.runner.whenIdle();
    expect(t.removed).toEqual(['gone']);
  });

  it('reports nothing to do without opening a window', async () => {
    const urls = new Map([
      ['t1', 'https://a.com'],
      ['t2', 'https://b.com'],
      ['t3', 'https://a.com'],
    ]);
    const t = setup({ urls });
    expect(await t.runner.addMissing()).toBe('nothing');
    expect(t.events).toEqual([]);
  });

  it('reports nothing when the stored data cannot be read', async () => {
    const t = setup({ document: null });
    expect(await t.runner.addMissing()).toBe('nothing');
    expect(t.events).toEqual([]);
  });

  it('records why an address failed, for every tile that shows it', async () => {
    const t = setup({ fail: ['https://a.com'] });
    await t.runner.addMissing();
    await t.runner.whenIdle();
    const failure = { url: 'https://a.com', reason: 'error-page', at: 1000 };
    expect(t.failures).toEqual(
      new Map([
        ['t1', failure],
        ['t3', failure],
      ]),
    );
  });

  it('removes failures of tiles that no longer exist', async () => {
    const t = setup({ storedFailures: ['t1', 'gone'] });
    await t.runner.addMissing();
    await t.runner.whenIdle();
    expect(t.removed).toEqual(['gone']);
  });

  it('counts a failed address and saves nothing for it', async () => {
    const t = setup({ fail: ['https://b.com'] });
    await t.runner.addMissing();
    await t.runner.whenIdle();
    expect(t.saved.has('t2')).toBe(false);
    expect(t.runs.at(-1)).toMatchObject({ status: 'finished', done: 3, added: 2, failed: 1 });
  });

  it('refuses a second run while one is going', async () => {
    const t = setup({ gated: true });
    expect(await t.runner.addMissing()).toBe('started');
    expect(await t.runner.addMissing()).toBe('busy');
    await t.release();
    await t.release();
    await t.runner.whenIdle();
  });

  it('stops at once, drops the page being captured and closes the window', async () => {
    const t = setup({ gated: true });
    await t.runner.addMissing();
    await t.capturing();
    t.runner.stop();
    await t.runner.whenIdle();
    await t.release();
    expect(t.calls).toHaveLength(1);
    expect(t.saved.size).toBe(0);
    expect(t.failures.size).toBe(0);
    expect(t.events).toEqual(['open', 'close']);
    expect(t.runs.at(-1)).toMatchObject({ status: 'stopped', done: 0, added: 0 });
  });

  it('gives up on a page that takes too long, counts it as failed and goes on', async () => {
    const t = setup({ hang: ['https://a.com'] });
    await t.runner.addMissing();
    await t.expire();
    await t.runner.whenIdle();
    expect(t.waits[0]).toBe(CAPTURE_LIMIT_MS);
    expect(t.calls.map(([url]) => url)).toEqual(['https://a.com', 'https://b.com']);
    expect([...t.saved.keys()]).toEqual(['t2']);
    expect(t.failures.get('t1')?.reason).toBe('too-slow');
    expect(t.runs.at(-1)).toMatchObject({ status: 'finished', done: 3, added: 1, failed: 1 });
  });

  it('stops when the owner closes the capture window', async () => {
    const t = setup({ gated: true });
    await t.runner.addMissing();
    await t.capturing();
    t.closeWindow();
    await t.release();
    await t.runner.whenIdle();
    expect(t.runs.at(-1)?.status).toBe('stopped');
  });

  it('ends the run and counts every address as failed when the window cannot open', async () => {
    const t = setup({ openFails: true });
    await t.runner.addMissing();
    await t.runner.whenIdle();
    expect(t.runs.at(-1)).toMatchObject({ status: 'finished', added: 0, failed: 2 });
    expect(await t.runner.addMissing()).toBe('started');
    await t.runner.whenIdle();
  });
});

describe('CaptureRunner.retake', () => {
  it('captures one tile while idle, named by its title, replacing its screenshot', async () => {
    const t = setup({ urls: new Map([['t2', 'https://b.com']]) });
    await t.runner.retake('t2');
    await t.runner.whenIdle();
    expect(t.calls).toEqual([['https://b.com', []]]);
    expect([...t.saved.keys()]).toEqual(['t2']);
    expect(t.runs[0]).toMatchObject({ total: 1, title: 'B' });
    expect(t.runs.at(-1)).toMatchObject({ status: 'finished', added: 1, title: 'B' });
  });

  it('puts the tile at the front of a running batch', async () => {
    const t = setup({ gated: true });
    await t.runner.addMissing();
    await t.capturing();
    await t.runner.retake('t2');
    await t.release();
    await t.release();
    await t.release();
    await t.runner.whenIdle();
    expect(t.calls.map(([url]) => url)).toEqual([
      'https://a.com',
      'https://b.com',
      'https://b.com',
    ]);
    expect(t.runs.at(-1)).toMatchObject({ total: 4, done: 4, title: null });
  });

  it('captures a tile retaken after Stop, in a run of its own', async () => {
    const t = setup({ gated: true });
    await t.runner.addMissing();
    await t.capturing();
    t.runner.stop();
    await t.runner.retake('t2');
    await t.release();
    await t.release();
    await t.runner.whenIdle();
    expect(t.calls.map(([url]) => url)).toEqual(['https://a.com', 'https://b.com']);
    expect(t.saved.has('t2')).toBe(true);
    expect(t.runs.map((run) => run.status)).toContain('stopped');
    expect(t.runs.at(-1)).toMatchObject({ status: 'finished', total: 1, added: 1, title: 'B' });
  });

  it('ignores a tile that no longer exists', async () => {
    const t = setup();
    await t.runner.retake('gone');
    expect(t.events).toEqual([]);
  });
});
