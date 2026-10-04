import { describe, expect, it } from 'vitest';
import { PointerTracker } from '@/lib/effects/pointer';
import { decay, ease } from '@/lib/effects/types';
import { input } from './fake-canvas';

describe('ease and decay', () => {
  it('cover the tuned share in one 16 ms frame and nothing in no time', () => {
    expect(ease(0.1, 16)).toBeCloseTo(0.1);
    expect(ease(0.1, 0)).toBe(0);
    expect(decay(0.95, 16)).toBeCloseTo(0.95);
    expect(decay(0.95, 0)).toBe(1);
  });

  it('feel the same at 120 Hz: two 8 ms frames equal one 16 ms frame', () => {
    const left = (1 - ease(0.14, 8)) ** 2;
    expect(1 - left).toBeCloseTo(ease(0.14, 16));
    expect(decay(0.95, 8) ** 2).toBeCloseTo(decay(0.95, 16));
  });
});

describe('PointerTracker', () => {
  it('rests in the middle, outside, until the first event, and is not re-centred after it', () => {
    const m = new PointerTracker();
    m.centre(1000, 600);
    expect([m.x, m.y, m.inside]).toEqual([500, 300, false]);
    m.update(input('move', 10, 20, { time: 5 }));
    m.centre(800, 400);
    expect([m.x, m.y, m.inside, m.at]).toEqual([10, 20, true, 5]);
  });

  it('counts no travel for the first event after coming in, then the distance moved', () => {
    const m = new PointerTracker();
    m.update(input('move', 100, 100));
    expect(m.travel).toBe(0);
    m.update(input('move', 130, 140));
    expect(m.travel).toBe(50);
  });

  it('keeps the last position when the pointer leaves', () => {
    const m = new PointerTracker();
    m.update(input('move', 100, 100, { time: 3 }));
    m.update(input('leave', 0, 0, { time: 9 }));
    expect([m.x, m.y, m.inside, m.at]).toEqual([100, 100, false, 3]);
    m.update(input('move', 200, 100));
    expect(m.travel).toBe(0);
  });
});
