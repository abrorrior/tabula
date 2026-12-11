import { SvelteMap } from 'svelte/reactivity';
import {
  currentFailure,
  currentImage,
  failureText,
  type RunState,
  runSummary,
  type Screenshot,
  type ShotFailure,
} from '@/lib/model/screenshots';
import type { Tile } from '@/lib/model/types';
import {
  loadFailures,
  loadRun,
  loadScreenshots,
  onFailuresChanged,
  onRunChanged,
  onScreenshotsChanged,
} from '@/lib/storage/screenshots';

export class ScreenshotStore {
  run = $state.raw<RunState | null>(null);
  private readonly shots = new SvelteMap<string, Screenshot>();
  private readonly failures = new SvelteMap<string, ShotFailure>();
  private readonly requested = new Set<string>();

  constructor(private readonly notify: (message: string) => void) {}

  init(): () => void {
    let changed = false;
    const stopShots = onScreenshotsChanged((changes) => {
      for (const [id, shot] of changes) {
        if (shot) this.shots.set(id, shot);
        else this.shots.delete(id);
      }
    });
    const stopFailures = onFailuresChanged((changes) => {
      for (const [id, failure] of changes) {
        if (failure) this.failures.set(id, failure);
        else this.failures.delete(id);
      }
    });
    const stopRun = onRunChanged((run, previous) => {
      changed = true;
      this.run = run?.status === 'running' ? run : null;
      if (run && run.status !== 'running' && previous?.status === 'running') {
        this.notify(runSummary(run));
      }
    });
    void loadRun().then((run) => {
      if (!changed && run?.status === 'running') this.run = run;
    });
    return () => {
      stopShots();
      stopFailures();
      stopRun();
    };
  }

  async load(tileIds: string[]): Promise<void> {
    const ids = tileIds.filter((id) => !this.requested.has(id));
    if (ids.length === 0) return;
    for (const id of ids) this.requested.add(id);
    const [loaded, failed] = await Promise.all([loadScreenshots(ids), loadFailures(ids)]);
    for (const [id, shot] of loaded) if (!this.shots.has(id)) this.shots.set(id, shot);
    for (const [id, failure] of failed) if (!this.failures.has(id)) this.failures.set(id, failure);
  }

  imageFor(tile: Tile): string | null {
    return currentImage(tile, this.shots.get(tile.id));
  }

  problemFor(tile: Tile): string | null {
    const failure = currentFailure(tile, this.failures.get(tile.id));
    return failure ? failureText(failure) : null;
  }
}
