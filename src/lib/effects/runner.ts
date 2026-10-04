export interface FrameScheduler {
  request(draw: (time: number) => void): number;
  cancel(frame: number): void;
}

/** The longest step one frame may take, and the step of a run's first frame (ms). */
export const MAX_STEP = 50;
export const FIRST_STEP = 16;

/** Runs frames while the effect moves and nothing while it rests or the page is hidden.
    `draw` draws one frame and returns whether anything still moves. */
export class EffectRunner {
  private frame: number | null = null;
  private last: number | null = null;
  private hidden = false;

  constructor(
    private readonly draw: (time: number, dt: number) => boolean,
    private readonly frames: FrameScheduler,
    private readonly onActive: (active: boolean) => void = () => {},
  ) {}

  get active(): boolean {
    return this.frame !== null;
  }

  /** Something changed (pointer, size): draw until the effect rests. */
  kick(): void {
    if (this.frame !== null || this.hidden) return;
    this.last = null;
    this.frame = this.frames.request(this.tick);
    this.onActive(true);
  }

  setHidden(hidden: boolean): void {
    this.hidden = hidden;
    if (hidden) this.stop();
  }

  stop(): void {
    if (this.frame === null) return;
    this.frames.cancel(this.frame);
    this.frame = null;
    this.onActive(false);
  }

  private readonly tick = (time: number): void => {
    const dt = this.last === null ? FIRST_STEP : Math.min(MAX_STEP, time - this.last);
    this.last = time;
    if (this.draw(time, dt)) {
      this.frame = this.frames.request(this.tick);
    } else {
      this.frame = null;
      this.onActive(false);
    }
  };
}
