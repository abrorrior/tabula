import { describe, expect, it } from 'vitest';
import { Magnet } from '@/lib/effects/magnet';
import { fakeContext, framesToRest, input, runFrames } from './fake-canvas';

const make = (light = false) => {
  const magnet = new Magnet({ light, layer: () => null });
  magnet.resize(480, 240);
  return magnet;
};

describe('Magnet', () => {
  it('lays one dot every 24 px and rebuilds the grid on resize', () => {
    const magnet = make();
    expect(magnet.dotCount).toBe(200);
    magnet.resize(240, 240);
    expect(magnet.dotCount).toBe(100);
  });

  it('rests while nothing touches it', () => {
    expect(make().step(fakeContext(), 1000, 16)).toBe(false);
  });

  it('pushes dots away from the pointer, and they settle', () => {
    const magnet = make();
    magnet.pointer(input('move', 240, 120));
    expect(magnet.step(fakeContext(), 16, 16)).toBe(true);
    expect(framesToRest(magnet, 16)).toBeLessThan(400);
  });

  it('sends a shockwave on a click, even after everything settled', () => {
    const magnet = make();
    magnet.pointer(input('move', 240, 120));
    framesToRest(magnet);
    magnet.pointer(input('down', 240, 120, { time: 20_000 }));
    expect(magnet.step(fakeContext(), 20_016, 16)).toBe(true);
    expect(framesToRest(magnet, 20_016)).toBeLessThan(400);
  });

  it('keeps moving through frames shorter than its 16 ms tick (120 Hz)', () => {
    const magnet = make(true);
    magnet.pointer(input('move', 240, 120));
    // Long after the pointer event, so only the dots' own motion can keep it going.
    expect(runFrames(magnet, 4, 1000, 8)).toBe(true);
  });
});
