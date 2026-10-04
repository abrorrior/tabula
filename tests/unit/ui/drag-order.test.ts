import { describe, expect, it } from 'vitest';
import { edgeSpeed, moveId, nearestIndex, smoothVelocity, stableOrder } from '@/lib/ui/drag-order';

const slots = [
  { x: 100, y: 50 },
  { x: 300, y: 50 },
  { x: 500, y: 50 },
  { x: 100, y: 250 },
];

describe('nearestIndex', () => {
  it('finds the slot the point is on', () => {
    expect(nearestIndex(slots, { x: 310, y: 60 })).toBe(1);
  });

  it('picks the closer of two neighbouring slots', () => {
    expect(nearestIndex(slots, { x: 390, y: 50 })).toBe(1);
    expect(nearestIndex(slots, { x: 410, y: 50 })).toBe(2);
  });

  it('takes the nearest slot for points outside the grid', () => {
    expect(nearestIndex(slots, { x: -500, y: 400 })).toBe(3);
    expect(nearestIndex(slots, { x: 2000, y: 0 })).toBe(2);
  });

  it('returns -1 when there are no slots', () => {
    expect(nearestIndex([], { x: 0, y: 0 })).toBe(-1);
  });

  it('with axis x ignores the vertical distance', () => {
    const row = [
      { x: 100, y: 0 },
      { x: 300, y: 500 },
    ];
    expect(nearestIndex(row, { x: 260, y: 0 })).toBe(0);
    expect(nearestIndex(row, { x: 260, y: 0 }, 'x')).toBe(1);
  });

  it('with axis x takes the first or last slot beyond the ends', () => {
    const row = [
      { x: 100, y: -800 },
      { x: 200, y: 20 },
      { x: 300, y: 800 },
    ];
    expect(nearestIndex(row, { x: -50, y: 900 })).toBe(2);
    expect(nearestIndex(row, { x: -50, y: 900 }, 'x')).toBe(0);
    expect(nearestIndex(row, { x: 900, y: -900 })).toBe(0);
    expect(nearestIndex(row, { x: 900, y: -900 }, 'x')).toBe(2);
  });
});

describe('moveId', () => {
  const ids = ['a', 'b', 'c', 'd'];

  it('moves forwards', () => {
    expect(moveId(ids, 'a', 2)).toEqual(['b', 'c', 'a', 'd']);
  });

  it('moves backwards', () => {
    expect(moveId(ids, 'd', 0)).toEqual(['d', 'a', 'b', 'c']);
  });

  it('returns an equal copy when the id stays in place', () => {
    const result = moveId(ids, 'b', 1);
    expect(result).toEqual(ids);
    expect(result).not.toBe(ids);
  });

  it('clamps the target index', () => {
    expect(moveId(ids, 'a', 99)).toEqual(['b', 'c', 'd', 'a']);
    expect(moveId(ids, 'c', -3)).toEqual(['c', 'a', 'b', 'd']);
  });

  it('returns an unchanged copy for an unknown id', () => {
    expect(moveId(ids, 'x', 0)).toEqual(ids);
  });
});

describe('edgeSpeed', () => {
  it('is zero away from the edges', () => {
    expect(edgeSpeed(300, 600)).toBe(0);
    expect(edgeSpeed(64, 600)).toBe(0);
    expect(edgeSpeed(536, 600)).toBe(0);
  });

  it('scrolls up near the top, faster closer to the edge', () => {
    expect(edgeSpeed(32, 600)).toBe(-10);
    expect(edgeSpeed(0, 600)).toBe(-20);
    expect(edgeSpeed(-50, 600)).toBe(-20);
  });

  it('scrolls down near the bottom, at most 20 px per frame', () => {
    expect(edgeSpeed(568, 600)).toBe(10);
    expect(edgeSpeed(600, 600)).toBe(20);
    expect(edgeSpeed(900, 600)).toBe(20);
  });

  it('takes a custom band and top speed', () => {
    expect(edgeSpeed(100, 400, 48, 12)).toBe(0);
    expect(edgeSpeed(48, 400, 48, 12)).toBe(0);
    expect(edgeSpeed(24, 400, 48, 12)).toBe(-6);
    expect(edgeSpeed(0, 400, 48, 12)).toBe(-12);
    expect(edgeSpeed(376, 400, 48, 12)).toBe(6);
    expect(edgeSpeed(500, 400, 48, 12)).toBe(12);
  });
});

describe('stableOrder', () => {
  it('keeps the places the DOM already has', () => {
    expect(stableOrder(['a', 'b', 'c'], ['c', 'a', 'b'])).toEqual(['a', 'b', 'c']);
  });

  it('drops removed ids and adds new ones at the end, in their order', () => {
    expect(stableOrder(['a', 'b', 'c'], ['e', 'c', 'a', 'd'])).toEqual(['a', 'c', 'e', 'd']);
  });

  it('follows the new order when nothing is in the DOM yet', () => {
    expect(stableOrder([], ['b', 'a'])).toEqual(['b', 'a']);
  });
});

describe('smoothVelocity', () => {
  it('averages the last step with the previous velocity', () => {
    expect(smoothVelocity({ x: 0, y: 0 }, { x: 30, y: -10 })).toEqual({ x: 15, y: -5 });
    expect(smoothVelocity({ x: 15, y: -5 }, { x: 30, y: -10 })).toEqual({ x: 22.5, y: -7.5 });
  });
});
