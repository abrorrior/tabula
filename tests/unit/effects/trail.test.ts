import { describe, expect, it } from 'vitest';
import { Trail } from '@/lib/effects/trail';
import { fakeContext, framesToRest, input } from './fake-canvas';

const make = (light = false) => {
  const trail = new Trail({ light, layer: () => null });
  trail.resize(1000, 600);
  return trail;
};

describe('Trail', () => {
  it('rests while nothing happens', () => {
    expect(make().step(fakeContext(), 1000, 16)).toBe(false);
  });

  it('leaves glows behind a moving pointer, which fade, and then rests', () => {
    const trail = make();
    trail.pointer(input('move', 100, 100));
    trail.pointer(input('move', 300, 100));
    expect(trail.glowCount).toBe(22);
    expect(framesToRest(trail)).toBeLessThan(200);
    expect(trail.glowCount).toBe(0);
  });

  it('never keeps more than 180 glows', () => {
    const trail = make();
    for (let i = 0; i < 40; i++) trail.pointer(input('move', (i % 2) * 900, 100));
    expect(trail.glowCount).toBe(180);
  });

  it('bursts a ring of 16 glows on a click', () => {
    const trail = make(true);
    trail.pointer(input('down', 500, 300));
    expect(trail.glowCount).toBe(16);
    expect(trail.step(fakeContext(), 16, 16)).toBe(true);
  });

  it('eases to the hovered tile’s colour, and to blue over empty space', () => {
    const trail = make();
    expect(trail.hue).toBe(235);
    trail.pointer(input('move', 100, 100, { hue: 30 }));
    framesToRest(trail);
    expect(Math.abs(trail.hue - 30)).toBeLessThan(1);
    trail.pointer(input('move', 100, 100, { hue: null, time: 10_000 }));
    framesToRest(trail, 10_000);
    expect(Math.abs(trail.hue - 235)).toBeLessThan(1);
  });
});
