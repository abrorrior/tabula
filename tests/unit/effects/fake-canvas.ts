import type { Effect, PointerInput } from '@/lib/effects/types';

/** A 2D context that accepts every call and draws nothing (Vitest runs without a DOM). */
export function fakeContext(): CanvasRenderingContext2D {
  const gradient = { addColorStop: () => {} };
  const state: Record<string | symbol, unknown> = { canvas: { width: 0, height: 0 } };
  return new Proxy(state, {
    get: (target, key) => {
      if (key in target) return target[key];
      if (key === 'createRadialGradient' || key === 'createLinearGradient') return () => gradient;
      return () => {};
    },
    set: (target, key, value) => {
      target[key] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
}

export function input(
  kind: PointerInput['kind'],
  x: number,
  y: number,
  extra: Partial<PointerInput> = {},
): PointerInput {
  return { kind, x, y, time: 0, hue: null, ...extra };
}

const ctx = fakeContext();

/** Runs `frames` frames `dt` ms apart after `start`; returns whether the last one still moved. */
export function runFrames(effect: Effect, frames: number, start = 0, dt = 16): boolean {
  let moving = false;
  for (let frame = 1; frame <= frames; frame++) moving = effect.step(ctx, start + frame * dt, dt);
  return moving;
}

/** 16 ms frames after `start` until the effect rests (the frame that returns false), or
    Infinity when it is still moving after `limit` frames. */
export function framesToRest(effect: Effect, start = 0, limit = 1000): number {
  for (let frame = 1; frame <= limit; frame++) {
    if (!effect.step(ctx, start + frame * 16, 16)) return frame;
  }
  return Number.POSITIVE_INFINITY;
}
