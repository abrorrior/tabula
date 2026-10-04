import { SvelteMap } from 'svelte/reactivity';
import { currentImage, type RunState, runSummary, type Screenshot } from '@/lib/model/screenshots';
import type { Tile } from '@/lib/model/types';
import {
  loadRun,
  loadScreenshots,
  onRunChanged,
  onScreenshotsChanged,
} from '@/lib/storage/screenshots';

export class ScreenshotStore {
  run = $state.raw<RunState | null>(null);
  private readonly shots = new SvelteMap<string, Screenshot>();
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
      stopRun();
    };
  }

  async load(tileIds: string[]): Promise<void> {
    const ids = tileIds.filter((id) => !this.requested.has(id));
    if (ids.length === 0) return;
    for (const id of ids) this.requested.add(id);
    const loaded = await loadScreenshots(ids);
    for (const [id, shot] of loaded) if (!this.shots.has(id)) this.shots.set(id, shot);
  }

  imageFor(tile: Tile): string | null {
    return currentImage(tile, this.shots.get(tile.id));
  }
}
