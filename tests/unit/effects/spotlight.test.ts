import { describe, expect, it } from 'vitest';
import { Spotlight } from '@/lib/effects/spotlight';
import { fakeContext, framesToRest, input } from './fake-canvas';

const make = (light = false) => {
  const spotlight = new Spotlight({ light, layer: () => null });
  spotlight.resize(1000, 600);
  return spotlight;
};

describe('Spotlight', () => {
  it('draws once and rests while the pointer is away', () => {
    const spotlight = make();
    expect(spotlight.step(fakeContext(), 0, 16)).toBe(false);
    expect(spotlight.brightness).toBe(0);
  });

  it('lights up under the pointer, then rests once the light has caught up', () => {
    const spotlight = make();
    spotlight.pointer(input('move', 200, 100));
    expect(spotlight.step(fakeContext(), 16, 16)).toBe(true);
    expect(framesToRest(spotlight, 16)).toBeLessThan(200);
    expect(spotlight.brightness).toBeGreaterThan(0.98);
  });

  it('fades out and rests when the pointer leaves the window', () => {
    const spotlight = make();
    spotlight.pointer(input('move', 200, 100));
    framesToRest(spotlight);
    spotlight.pointer(input('leave', 0, 0));
    expect(framesToRest(spotlight, 4000)).toBeLessThan(200);
    expect(spotlight.brightness).toBeLessThan(0.02);
  });

  it('draws the light palette too', () => {
    const spotlight = make(true);
    spotlight.pointer(input('move', 900, 500));
    expect(spotlight.step(fakeContext(), 16, 16)).toBe(true);
  });
});
