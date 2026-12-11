import { describe, expect, it } from 'vitest';
import {
  cropRect,
  currentFailure,
  currentImage,
  failureText,
  hidesCaptureWindow,
  isRunState,
  isScreenshot,
  isShotFailure,
  missingTargets,
  orphanIds,
  progressLabel,
  type RunState,
  runSummary,
  SHOT_WIDTH,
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
        { id: 't2', url: 'https://b.com', title: '' },
      ],
    },
    {
      id: 'g2',
      name: 'Work',
      tiles: [
        { id: 't3', url: 'https://a.com', title: 'A again' },
        { id: 't4', url: 'https://c.com', title: 'C' },
      ],
    },
  ],
};

const index = (entries: Array<[string, string]>) =>
  new Map<string, { url: string; width?: number }>(
    entries.map(([id, url]) => [id, { url, width: SHOT_WIDTH }]),
  );

const run = (changes: Partial<RunState>): RunState => ({
  status: 'running',
  total: 10,
  done: 3,
  added: 2,
  failed: 1,
  title: null,
  ...changes,
});

describe('missingTargets', () => {
  it('lists every tile without a screenshot, one target per address, in owner order', () => {
    expect(missingTargets(doc, new Map())).toEqual([
      { url: 'https://a.com', tileIds: ['t1', 't3'] },
      { url: 'https://b.com', tileIds: ['t2'] },
      { url: 'https://c.com', tileIds: ['t4'] },
    ]);
  });

  it('skips tiles whose screenshot shows their current address', () => {
    const shots = index([
      ['t1', 'https://a.com'],
      ['t3', 'https://a.com'],
      ['t4', 'https://c.com'],
    ]);
    expect(missingTargets(doc, shots)).toEqual([{ url: 'https://b.com', tileIds: ['t2'] }]);
  });

  it('includes a tile whose screenshot was taken of another address', () => {
    const shots = index([
      ['t1', 'https://a.com'],
      ['t2', 'https://old-b.com'],
      ['t3', 'https://a.com'],
      ['t4', 'https://c.com'],
    ]);
    expect(missingTargets(doc, shots)).toEqual([{ url: 'https://b.com', tileIds: ['t2'] }]);
  });

  it('includes a tile whose screenshot is of an older, smaller size', () => {
    const shots = index([
      ['t1', 'https://a.com'],
      ['t2', 'https://b.com'],
      ['t3', 'https://a.com'],
      ['t4', 'https://c.com'],
    ]);
    shots.set('t2', { url: 'https://b.com', width: 480 });
    shots.set('t4', { url: 'https://c.com' });
    expect(missingTargets(doc, shots)).toEqual([
      { url: 'https://b.com', tileIds: ['t2'] },
      { url: 'https://c.com', tileIds: ['t4'] },
    ]);
  });
});

describe('orphanIds', () => {
  it('returns stored ids that no tile has', () => {
    expect(orphanIds(doc, ['t1', 'gone', 't4', 'old'])).toEqual(['gone', 'old']);
  });
});

describe('currentImage', () => {
  const tile = { id: 't1', url: 'https://a.com', title: 'A' };

  it('returns the image when it shows the tile address', () => {
    expect(currentImage(tile, { url: 'https://a.com', capturedAt: 1, image: 'data:x' })).toBe(
      'data:x',
    );
  });

  it('returns null when the address changed or there is no screenshot', () => {
    expect(currentImage(tile, { url: 'https://z.com', capturedAt: 1, image: 'data:x' })).toBeNull();
    expect(currentImage(tile, undefined)).toBeNull();
  });
});

describe('currentFailure', () => {
  const tile = { id: 't1', url: 'https://a.com', title: 'A' };
  const failure = { url: 'https://a.com', reason: 'no-answer', at: 1 } as const;

  it('returns the failure while the tile keeps that address', () => {
    expect(currentFailure(tile, failure)).toBe(failure);
  });

  it('returns null when the address changed or nothing failed', () => {
    expect(currentFailure(tile, { ...failure, url: 'https://z.com' })).toBeNull();
    expect(currentFailure(tile, undefined)).toBeNull();
  });
});

describe('failureText', () => {
  const at = Date.UTC(2026, 11, 11, 12);

  it('says why and when, for each reason', () => {
    const text = (reason: 'no-answer' | 'error-page' | 'no-picture' | 'hidden' | 'too-slow') =>
      failureText({ url: 'https://a.com', reason, at });
    expect(text('no-answer')).toBe("No screenshot (11 Dec): the site didn't answer.");
    expect(text('error-page')).toBe('No screenshot (11 Dec): Chrome showed an error page.');
    expect(text('no-picture')).toBe("No screenshot (11 Dec): Chrome couldn't take the picture.");
    expect(text('hidden')).toBe(
      'No screenshot (11 Dec): the screenshot window was covered or minimized.',
    );
    expect(text('too-slow')).toBe('No screenshot (11 Dec): the page took too long.');
  });
});

describe('hidesCaptureWindow', () => {
  it('minimizes the capture window except on Linux, where Wayland draws no minimized window', () => {
    expect(hidesCaptureWindow('win')).toBe(true);
    expect(hidesCaptureWindow('mac')).toBe(true);
    expect(hidesCaptureWindow('linux')).toBe(false);
  });
});

describe('cropRect', () => {
  it('cuts a 16:10 area from the left of a wide page, leaving out the scrollbar', () => {
    expect(cropRect(1280, 720, 16)).toEqual({ sx: 0, sy: 0, sw: 1152, sh: 720 });
  });

  it('scales with high-DPI captures', () => {
    expect(cropRect(2560, 1440, 32)).toEqual({ sx: 0, sy: 0, sw: 2304, sh: 1440 });
  });

  it('uses the full usable width of a tall page', () => {
    expect(cropRect(800, 1000, 16)).toEqual({ sx: 0, sy: 0, sw: 784, sh: 490 });
  });
});

describe('progressLabel', () => {
  it('counts tiles during a batch', () => {
    expect(progressLabel(run({ done: 42, total: 174 }))).toBe('Taking screenshots: 42 of 174');
  });

  it('names the tile during a single retake', () => {
    expect(progressLabel(run({ title: 'GitHub', total: 1, done: 0 }))).toBe(
      'Taking a screenshot of GitHub…',
    );
  });
});

describe('runSummary', () => {
  it('reports added screenshots and failed sites', () => {
    expect(runSummary(run({ status: 'finished', added: 170, failed: 4 }))).toBe(
      "Added 170 screenshots. 4 sites couldn't be captured.",
    );
    expect(runSummary(run({ status: 'finished', added: 1, failed: 0 }))).toBe(
      'Added 1 screenshot.',
    );
  });

  it('says when the run was stopped', () => {
    expect(runSummary(run({ status: 'stopped', added: 2, failed: 1 }))).toBe(
      "Stopped. Added 2 screenshots. 1 site couldn't be captured.",
    );
  });

  it('speaks about the tile after a single retake', () => {
    expect(runSummary(run({ status: 'finished', title: 'GitHub', added: 1, failed: 0 }))).toBe(
      'Screenshot of GitHub updated.',
    );
    expect(runSummary(run({ status: 'finished', title: 'GitHub', added: 0, failed: 1 }))).toBe(
      "Couldn't capture GitHub.",
    );
  });
});

describe('validators', () => {
  it('accepts a stored failure and rejects damaged ones', () => {
    expect(isShotFailure({ url: 'https://a.com', reason: 'too-slow', at: 1 })).toBe(true);
    expect(isShotFailure({ url: 'https://a.com', reason: 'bored', at: 1 })).toBe(false);
    expect(isShotFailure({ url: 'https://a.com', reason: 'too-slow' })).toBe(false);
  });

  it('accepts a stored screenshot and rejects anything else', () => {
    expect(
      isScreenshot({ url: 'https://a.com', capturedAt: 1, image: 'data:image/webp;base64,AA' }),
    ).toBe(true);
    expect(isScreenshot({ url: 'https://a.com', capturedAt: 1, image: 'https://evil' })).toBe(
      false,
    );
    expect(isScreenshot(null)).toBe(false);
  });

  it('accepts a run state and rejects anything else', () => {
    expect(isRunState(run({}))).toBe(true);
    expect(isRunState({ ...run({}), status: 'paused' })).toBe(false);
    expect(isRunState('running')).toBe(false);
  });
});
