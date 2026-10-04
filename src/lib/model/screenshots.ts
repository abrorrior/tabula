import { plural } from './display';
import type { TabulaDocument, Tile } from './types';
import { isRecord } from './validate';

export interface Screenshot {
  url: string;
  capturedAt: number;
  /** Pixel width of `image`; missing on shots taken before sizes were recorded. */
  width?: number;
  image: string;
}

export type ShotInfo = Pick<Screenshot, 'url' | 'width'>;

export interface CaptureTarget {
  url: string;
  tileIds: string[];
}

export interface RunState {
  status: 'running' | 'finished' | 'stopped';
  total: number;
  done: number;
  added: number;
  failed: number;
  title: string | null;
}

export interface CropRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

export const SHOT_WIDTH = 800;
export const SHOT_HEIGHT = 500;
const RATIO = SHOT_WIDTH / SHOT_HEIGHT;

export function missingTargets(
  doc: TabulaDocument,
  shots: ReadonlyMap<string, ShotInfo>,
): CaptureTarget[] {
  const byUrl = new Map<string, CaptureTarget>();
  for (const group of doc.groups) {
    for (const tile of group.tiles) {
      const shot = shots.get(tile.id);
      if (shot?.url === tile.url && shot.width === SHOT_WIDTH) continue;
      const target = byUrl.get(tile.url);
      if (target) target.tileIds.push(tile.id);
      else byUrl.set(tile.url, { url: tile.url, tileIds: [tile.id] });
    }
  }
  return [...byUrl.values()];
}

export function orphanIds(doc: TabulaDocument, storedIds: Iterable<string>): string[] {
  const live = new Set(doc.groups.flatMap((g) => g.tiles.map((t) => t.id)));
  return [...storedIds].filter((id) => !live.has(id));
}

export function currentImage(tile: Tile, shot: Screenshot | undefined): string | null {
  return shot?.url === tile.url ? shot.image : null;
}

export function cropRect(width: number, height: number, scrollbar: number): CropRect {
  const usable = Math.max(1, width - scrollbar);
  if (usable / height > RATIO) return { sx: 0, sy: 0, sw: Math.round(height * RATIO), sh: height };
  return { sx: 0, sy: 0, sw: usable, sh: Math.round(usable / RATIO) };
}

export function progressLabel(run: RunState): string {
  return run.title
    ? `Taking a screenshot of ${run.title}…`
    : `Taking screenshots: ${run.done} of ${run.total}`;
}

export function runSummary(run: RunState): string {
  if (run.title) {
    return run.added > 0 ? `Screenshot of ${run.title} updated.` : `Couldn't capture ${run.title}.`;
  }
  const added = `Added ${plural(run.added, 'screenshot')}.`;
  const failed = run.failed > 0 ? ` ${plural(run.failed, 'site')} couldn't be captured.` : '';
  return `${run.status === 'stopped' ? 'Stopped. ' : ''}${added}${failed}`;
}

export function isScreenshot(value: unknown): value is Screenshot {
  return (
    isRecord(value) &&
    typeof value.url === 'string' &&
    typeof value.capturedAt === 'number' &&
    (value.width === undefined || typeof value.width === 'number') &&
    typeof value.image === 'string' &&
    value.image.startsWith('data:image/')
  );
}

const STATUSES: readonly string[] = ['running', 'finished', 'stopped'];

export function isRunState(value: unknown): value is RunState {
  return (
    isRecord(value) &&
    typeof value.status === 'string' &&
    STATUSES.includes(value.status) &&
    ['total', 'done', 'added', 'failed'].every((key) => typeof value[key] === 'number') &&
    (value.title === null || typeof value.title === 'string')
  );
}
