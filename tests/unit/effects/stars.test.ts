import { describe, expect, it } from 'vitest';
import { Stars } from '@/lib/effects/stars';
import { fakeContext, framesToRest, input } from './fake-canvas';

const make = (light = false) => {
  const stars = new Stars({ light, layer: () => null });
  stars.resize(1000, 600);
  return stars;
};

describe('Stars', () => {
  it('rests at once with the camera in the middle while the pointer is away', () => {
    const stars = make();
    expect(stars.step(fakeContext(), 0, 16)).toBe(false);
    expect(stars.camera()).toEqual({ x: 0, y: 0 });
  });

  it('turns the camera towards the pointer and rests there', () => {
    const stars = make();
    stars.pointer(input('move', 1000, 0));
    expect(framesToRest(stars)).toBeLessThan(400);
    expect(stars.camera().x).toBeGreaterThan(0.98);
    expect(stars.camera().y).toBeLessThan(-0.98);
  });

  it('never turns further than the window’s edge', () => {
    const stars = make();
    stars.pointer(input('move', 5000, -900));
    framesToRest(stars);
    expect(stars.camera().x).toBeLessThanOrEqual(1);
    expect(stars.camera().y).toBeGreaterThanOrEqual(-1);
  });

  it('comes back to the middle when the pointer leaves', () => {
    const stars = make();
    stars.pointer(input('move', 1000, 300));
    framesToRest(stars);
    stars.pointer(input('leave', 0, 0));
    framesToRest(stars);
    expect(Math.abs(stars.camera().x)).toBeLessThan(0.01);
  });

  it('fills the window it is given with stars', () => {
    const stars = new Stars({ light: true, layer: () => null });
    stars.resize(1280, 800);
    expect(stars.starCount).toBe(280);
    stars.resize(2560, 800);
    expect(stars.starCount).toBe(560);
  });

  it('draws the light palette too', () => {
    const stars = make(true);
    stars.pointer(input('move', 0, 0));
    expect(stars.step(fakeContext(), 16, 16)).toBe(true);
  });
});
