import { describe, expect, it } from 'vitest';
import { EffectRunner, type FrameScheduler } from '@/lib/effects/runner';

class FakeFrames implements FrameScheduler {
  private next = 1;
  private readonly waiting = new Map<number, (time: number) => void>();
  request(draw: (time: number) => void): number {
    const frame = this.next++;
    this.waiting.set(frame, draw);
    return frame;
  }
  cancel(frame: number): void {
    this.waiting.delete(frame);
  }
  /** Runs the frames waiting now, at `time`. */
  flush(time: number): void {
    const draws = [...this.waiting.values()];
    this.waiting.clear();
    for (const draw of draws) draw(time);
  }
  get pending(): number {
    return this.waiting.size;
  }
}

function setup(movingFrames = Number.POSITIVE_INFINITY) {
  const frames = new FakeFrames();
  const steps: number[] = [];
  const active: boolean[] = [];
  let left = movingFrames;
  const runner = new EffectRunner(
    (_time, dt) => {
      steps.push(dt);
      left -= 1;
      return left > 0;
    },
    frames,
    (on) => active.push(on),
  );
  return { frames, steps, active, runner };
}

describe('EffectRunner', () => {
  it('draws nothing until kicked, then runs while the effect moves and stops when it rests', () => {
    const { frames, steps, active, runner } = setup(2);
    expect(frames.pending).toBe(0);
    runner.kick();
    expect(frames.pending).toBe(1);
    expect(runner.active).toBe(true);
    frames.flush(100);
    frames.flush(116);
    expect(steps).toEqual([16, 16]);
    expect(frames.pending).toBe(0);
    expect(runner.active).toBe(false);
    expect(active).toEqual([true, false]);
  });

  it('asks for no extra frame when kicked while running', () => {
    const { frames, runner } = setup();
    runner.kick();
    runner.kick();
    expect(frames.pending).toBe(1);
  });

  it('counts the real gap between frames, at most 50 ms', () => {
    const { frames, steps, runner } = setup();
    runner.kick();
    frames.flush(0);
    frames.flush(8);
    frames.flush(10_008);
    expect(steps).toEqual([16, 8, 50]);
  });

  it('starts every new run with a 16 ms frame', () => {
    const { frames, steps, runner } = setup(1);
    runner.kick();
    frames.flush(0);
    runner.kick();
    frames.flush(60_000);
    expect(steps).toEqual([16, 16]);
  });

  it('pauses while hidden and stays paused until kicked after coming back', () => {
    const { frames, active, runner } = setup();
    runner.kick();
    runner.setHidden(true);
    expect(frames.pending).toBe(0);
    expect(active).toEqual([true, false]);
    runner.kick();
    expect(frames.pending).toBe(0);
    runner.setHidden(false);
    expect(frames.pending).toBe(0);
    runner.kick();
    expect(frames.pending).toBe(1);
  });

  it('stop cancels the waiting frame', () => {
    const { frames, steps, runner } = setup();
    runner.kick();
    runner.stop();
    frames.flush(0);
    expect(steps).toEqual([]);
    expect(runner.active).toBe(false);
  });
});
