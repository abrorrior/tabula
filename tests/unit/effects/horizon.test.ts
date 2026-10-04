import { describe, expect, it } from 'vitest';
import { Horizon } from '@/lib/effects/horizon';
import { fakeContext, framesToRest, input, runFrames } from './fake-canvas';

const make = (light = false, layer: () => CanvasRenderingContext2D | null = fakeContext) => {
  const horizon = new Horizon({ light, layer });
  horizon.resize(1000, 800);
  return horizon;
};

describe('Horizon', () => {
  it('puts the horizon 70% of the way down the window', () => {
    const horizon = make();
    expect(horizon.horizon).toBe(560);
    horizon.resize(1000, 1000);
    expect(horizon.horizon).toBe(700);
  });

  it('rests at once while the pointer is away', () => {
    expect(make().step(fakeContext(), 0, 16)).toBe(false);
  });

  it('lights and runs the floor under a moving pointer, then rests', () => {
    const horizon = make();
    horizon.pointer(input('move', 400, 700));
    horizon.pointer(input('move', 600, 700));
    expect(horizon.step(fakeContext(), 16, 16)).toBe(true);
    expect(framesToRest(horizon, 16)).toBeLessThan(400);
  });

  it('sends a ripple across the floor on a click that lasts 1.6 s', () => {
    const horizon = make(true);
    horizon.pointer(input('down', 500, 100));
    expect(horizon.rippleCount).toBe(1);
    runFrames(horizon, 50);
    expect(horizon.rippleCount).toBe(1);
    runFrames(horizon, 50, 800);
    expect(horizon.rippleCount).toBe(0);
  });

  it('still draws without a spare canvas', () => {
    const horizon = make(false, () => null);
    horizon.pointer(input('move', 500, 700));
    expect(horizon.step(fakeContext(), 16, 16)).toBe(true);
  });
});
