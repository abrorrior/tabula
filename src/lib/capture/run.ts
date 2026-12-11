import { displayTitle } from '@/lib/model/display';
import { findTile } from '@/lib/model/operations';
import {
  type CaptureResult,
  type CaptureTarget,
  missingTargets,
  orphanIds,
  type RunState,
  type Screenshot,
  SHOT_WIDTH,
  type ShotFailure,
  type ShotInfo,
} from '@/lib/model/screenshots';
import type { TabulaDocument } from '@/lib/model/types';

export interface Capturer {
  open(onClosed: () => void): Promise<void>;
  /** `upcoming` are the next addresses, to load in the background meanwhile. */
  capture(url: string, upcoming: string[]): Promise<CaptureResult>;
  close(): Promise<void>;
}

export interface RunDeps {
  capturer: Capturer;
  loadDocument(): Promise<TabulaDocument | null>;
  loadScreenshotIndex(): Promise<Map<string, ShotInfo>>;
  saveScreenshot(tileIds: string[], shot: Screenshot): Promise<void>;
  saveFailure(tileIds: string[], failure: ShotFailure): Promise<void>;
  loadFailureIds(): Promise<string[]>;
  removeScreenshots(tileIds: string[]): Promise<void>;
  saveRun(run: RunState): Promise<void>;
  now(): number;
  wait(ms: number): Promise<void>;
}

/** How many addresses load in the background while one is captured. */
export const PRELOAD_COUNT = 3;

/** Longest one address may take, so a page that never answers cannot stall the run. */
export const CAPTURE_LIMIT_MS = 45_000;

export type StartResult = 'started' | 'nothing' | 'busy';

const tileCount = (targets: CaptureTarget[]) =>
  targets.reduce((sum, target) => sum + target.tileIds.length, 0);

export class CaptureRunner {
  private queue: CaptureTarget[] = [];
  private run: RunState | null = null;
  private busy = false;
  private stopped = false;
  private interrupt: (() => void) | null = null;
  private running: Promise<void> = Promise.resolve();
  private readonly titles = new Map<string, string>();

  constructor(private readonly deps: RunDeps) {}

  async addMissing(): Promise<StartResult> {
    if (this.busy) return 'busy';
    this.busy = true;
    try {
      const doc = await this.deps.loadDocument();
      if (!doc) return this.idle('nothing');
      const shots = await this.deps.loadScreenshotIndex();
      const stored = [...shots.keys(), ...(await this.deps.loadFailureIds())];
      await this.deps.removeScreenshots(orphanIds(doc, new Set(stored)));
      this.queue.push(...missingTargets(doc, shots));
    } catch {
      return this.idle('nothing');
    }
    if (this.queue.length === 0) return this.idle('nothing');
    this.running = this.loop(null);
    return 'started';
  }

  async retake(tileId: string): Promise<void> {
    const doc = await this.deps.loadDocument();
    const tile = doc ? findTile(doc, tileId)?.tile : undefined;
    if (!tile) return;
    const target = { url: tile.url, tileIds: [tile.id] };
    this.titles.set(tile.id, displayTitle(tile));
    if (this.busy) {
      this.queue.unshift(target);
      if (this.run) await this.report({ ...this.run, total: this.run.total + 1, title: null });
      return;
    }
    this.busy = true;
    this.queue.push(target);
    this.running = this.loop(displayTitle(tile));
  }

  stop(): void {
    if (!this.busy) return;
    this.stopped = true;
    // Drop the rest of the batch now, so anything queued from here on is a retake to keep.
    this.queue = [];
    this.interrupt?.();
  }

  async whenIdle(): Promise<void> {
    let running: Promise<void>;
    do {
      running = this.running;
      await running;
    } while (running !== this.running);
  }

  private idle(result: StartResult): StartResult {
    this.continueOrIdle();
    return result;
  }

  /** Tiles retaken after Stop, or while a run was ending, get a run of their own. */
  private continueOrIdle(): void {
    const [first, ...rest] = this.queue;
    if (!first) {
      this.busy = false;
      return;
    }
    const tileId = rest.length === 0 && first.tileIds.length === 1 ? first.tileIds[0] : undefined;
    this.running = this.loop(tileId ? (this.titles.get(tileId) ?? null) : null);
  }

  private async report(run: RunState): Promise<void> {
    this.run = run;
    await this.deps.saveRun(run);
  }

  private async loop(title: string | null): Promise<void> {
    const { capturer } = this.deps;
    this.stopped = false;
    await this.report({
      status: 'running',
      total: tileCount(this.queue),
      done: 0,
      added: 0,
      failed: 0,
      title,
    });
    try {
      await capturer.open(() => this.stop());
      while (!this.stopped) {
        const target = this.queue.shift();
        if (!target) break;
        await this.captureTarget(target);
      }
    } catch {
      if (this.run) await this.report({ ...this.run, failed: this.run.failed + this.queue.length });
      this.queue = [];
    } finally {
      await capturer.close();
      const run = this.run;
      this.run = null;
      if (run) await this.deps.saveRun({ ...run, status: this.stopped ? 'stopped' : 'finished' });
      this.stopped = false;
      this.continueOrIdle();
    }
  }

  /** The capture's result, or a failure when it runs out of time; null when the run is stopped. */
  private async captureWithinLimit(url: string, upcoming: string[]): Promise<CaptureResult | null> {
    const stopped = new Promise<null>((resolve) => {
      this.interrupt = () => resolve(null);
    });
    const late = async (): Promise<CaptureResult> => {
      await this.deps.wait(CAPTURE_LIMIT_MS);
      return { failed: 'too-slow' };
    };
    try {
      return await Promise.race([this.deps.capturer.capture(url, upcoming), late(), stopped]);
    } finally {
      this.interrupt = null;
    }
  }

  private async captureTarget(target: CaptureTarget): Promise<void> {
    const upcoming = this.queue.slice(0, PRELOAD_COUNT).map((next) => next.url);
    const result = await this.captureWithinLimit(target.url, upcoming);
    if (this.stopped || !result) return;
    const image = 'image' in result ? result.image : null;
    if ('image' in result) {
      await this.deps.saveScreenshot(target.tileIds, {
        url: target.url,
        capturedAt: this.deps.now(),
        width: SHOT_WIDTH,
        image: result.image,
      });
    } else {
      await this.deps.saveFailure(target.tileIds, {
        url: target.url,
        reason: result.failed,
        at: this.deps.now(),
      });
    }
    const run = this.run;
    if (!run) return;
    const count = target.tileIds.length;
    await this.report({
      ...run,
      done: run.done + count,
      added: run.added + (image ? count : 0),
      failed: run.failed + (image ? 0 : 1),
    });
  }
}
