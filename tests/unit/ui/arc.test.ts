import { describe, expect, it } from 'vitest';
import {
  arcSlots,
  COLUMN_STEP,
  columnsFor,
  DISTANCE,
  EYE_LEVEL,
  eyeAt,
  GAP,
  stepDegrees,
  tileWidthFor,
  tiltFor,
} from '@/lib/ui/arc';

const counts = [1, 2, 3, 4, 5, 6, 7];
const half = (columns: number, tileWidth: number) =>
  (columns * tileWidth + (columns - 1) * GAP) / 2;
const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

/** Depth of a tile's outer and inner side edges, from its centre and its turn. */
function edges(slot: { z: number; angle: number }, tileWidth: number) {
  const reachZ = (tileWidth / 2) * Math.abs(Math.sin(toRadians(slot.angle)));
  return { front: slot.z + reachZ, back: slot.z - reachZ };
}

describe('columnsFor', () => {
  it('shows Tiles per row while tiles stay at least 192 px wide', () => {
    expect(columnsFor(1536, 3)).toBe(3);
    expect(columnsFor(1536, 7)).toBe(7);
    expect(columnsFor(1216, 5)).toBe(5);
  });

  it('drops columns in a narrow area, like the Classic grid', () => {
    expect(columnsFor(736, 7)).toBe(3);
    expect(columnsFor(408, 3)).toBe(2);
    expect(columnsFor(407, 3)).toBe(1);
  });

  it('always shows at least one column', () => {
    expect(columnsFor(0, 3)).toBe(1);
    expect(columnsFor(100, 1)).toBe(1);
  });
});

describe('tileWidthFor', () => {
  it('shares the width between the columns and their gaps', () => {
    expect(tileWidthFor(1536, 3)).toBe(496);
    expect(tileWidthFor(408, 2)).toBe(192);
    expect(tileWidthFor(500, 1)).toBe(500);
  });
});

describe('stepDegrees', () => {
  it('turns neighbouring columns the same at every column count', () => {
    expect(COLUMN_STEP).toBe(12);
    expect(stepDegrees(1)).toBe(0);
    for (const columns of counts.slice(1)) expect(stepDegrees(columns)).toBe(12);
  });
});

describe('arcSlots', () => {
  it('keeps one column flat, at Classic size', () => {
    expect(arcSlots(1, 496)).toEqual({
      slots: [{ x: 0, z: 0, angle: 0, centre: 0, zoom: 1 }],
      tileWidth: 496,
      perspective: DISTANCE * 496,
    });
  });

  it('puts the viewer DISTANCE times the row width from the front of the wall', () => {
    for (const columns of counts) {
      expect(arcSlots(columns, 300).perspective).toBeCloseTo(DISTANCE * 2 * half(columns, 300));
    }
  });

  it('is symmetric around the middle of the row', () => {
    for (const columns of counts) {
      const { slots } = arcSlots(columns, 300);
      for (const [i, slot] of slots.entries()) {
        const mirror = slots[columns - 1 - i];
        expect(slot.x).toBeCloseTo(-(mirror?.x ?? Number.NaN));
        expect(slot.z).toBeCloseTo(mirror?.z ?? Number.NaN);
        expect(slot.angle).toBeCloseTo(-(mirror?.angle ?? Number.NaN));
        expect(slot.centre).toBeCloseTo(-(mirror?.centre ?? Number.NaN));
      }
    }
  });

  it('puts the middle furthest away and only the outer edges on the front', () => {
    const { slots, tileWidth } = arcSlots(6, 300);
    const depths = slots.map((slot) => slot.z);
    expect(depths[1]).toBeLessThan(depths[0] ?? Number.NaN);
    expect(depths[2]).toBeLessThan(depths[1] ?? Number.NaN);
    expect(depths[3]).toBeCloseTo(depths[2] ?? Number.NaN);
    for (const columns of counts) {
      const row = arcSlots(columns, 300);
      const fronts = row.slots.map((slot) => edges(slot, row.tileWidth).front);
      expect(Math.max(...fronts)).toBeCloseTo(0);
      expect(fronts[0]).toBeCloseTo(0);
    }
    expect(tileWidth).toBeGreaterThan(300);
  });

  it('turns neighbouring columns by the step, every tile facing the middle', () => {
    for (const columns of counts.slice(1)) {
      const { slots } = arcSlots(columns, 300);
      for (let i = 1; i < columns; i += 1) {
        const difference = (slots[i - 1]?.angle ?? Number.NaN) - (slots[i]?.angle ?? Number.NaN);
        expect(difference).toBeCloseTo(stepDegrees(columns));
      }
      expect(slots[0]?.angle).toBeGreaterThan(0);
      expect(slots[columns - 1]?.angle).toBeLessThan(0);
    }
  });

  it('places the centres left to right inside the row', () => {
    for (const columns of counts) {
      const { slots } = arcSlots(columns, 300);
      for (let i = 1; i < columns; i += 1) {
        expect(slots[i]?.centre).toBeGreaterThan(slots[i - 1]?.centre ?? Number.POSITIVE_INFINITY);
      }
      expect(Math.abs(slots[0]?.centre ?? Number.POSITIVE_INFINITY)).toBeLessThan(
        half(columns, 300),
      );
    }
  });

  it('projects every point towards the eye by its depth', () => {
    const { slots, perspective } = arcSlots(5, 300);
    for (const slot of slots) {
      expect(slot.zoom).toBeCloseTo(perspective / (perspective - slot.z));
      expect(slot.centre).toBeCloseTo(slot.x * slot.zoom);
    }
  });

  it('lands the outer edges exactly on the edges of the area', () => {
    for (const columns of counts.slice(1)) {
      for (const tileWidth of [192, 496, 938]) {
        const row = arcSlots(columns, tileWidth);
        const last = row.slots[columns - 1];
        if (!last) throw new Error('no slot');
        const cornerX = last.x + (row.tileWidth / 2) * Math.cos(toRadians(last.angle));
        // The corner is on the front (depth 0), where the projection changes nothing.
        expect(cornerX).toBeCloseTo(half(columns, tileWidth));
      }
    }
  });

  it('places neighbouring centres one tile plus one gap apart along the arc, at wall size', () => {
    for (const columns of counts.slice(1)) {
      for (const tileWidth of [192, 496, 938]) {
        const row = arcSlots(columns, tileWidth);
        const gap = (GAP * row.tileWidth) / tileWidth;
        for (let i = 1; i < columns; i += 1) {
          const curr = row.slots[i];
          const prev = row.slots[i - 1];
          const dx = (curr?.x ?? Number.NaN) - (prev?.x ?? Number.NaN);
          const dz = (curr?.z ?? Number.NaN) - (prev?.z ?? Number.NaN);
          expect(Math.hypot(dx, dz)).toBeCloseTo(row.tileWidth + gap);
        }
      }
    }
  });

  it('bends more the more columns a row has, clearly at 7', () => {
    // How much taller the outer edges look than the deepest point of the row.
    const bend = (columns: number, tileWidth: number) => {
      const row = arcSlots(columns, tileWidth);
      const back = Math.min(...row.slots.map((slot) => edges(slot, row.tileWidth).back));
      return (row.perspective - back) / row.perspective;
    };
    for (const tileWidth of [192, 496, 938]) {
      for (const columns of counts.slice(2)) {
        expect(bend(columns, tileWidth)).toBeGreaterThan(bend(columns - 1, tileWidth));
      }
      expect(bend(7, tileWidth)).toBeGreaterThanOrEqual(1.25);
    }
  });
});

describe('eyeAt', () => {
  it('stands the eye EYE_LEVEL down the window, in the wall coordinates', () => {
    expect(EYE_LEVEL).toBe(0.45);
    expect(eyeAt(1000, 200, 2000)).toBeCloseTo(250);
    expect(eyeAt(1000, -600, 2000)).toBeCloseTo(1050);
  });

  it('keeps the eye level with the wall', () => {
    expect(eyeAt(1000, 800, 2000)).toBe(0);
    expect(eyeAt(1000, -3000, 2000)).toBe(2000);
  });
});

describe('tiltFor', () => {
  it('stays flat while the pointer rests', () => {
    const tilt = tiltFor({ x: 0, y: 0 });
    expect(tilt.x).toBeCloseTo(0);
    expect(tilt.y).toBeCloseTo(0);
  });

  it('leans into the movement', () => {
    expect(tiltFor({ x: 10, y: 0 }).y).toBeCloseTo(6);
    expect(tiltFor({ x: 0, y: 10 }).x).toBeCloseTo(-6);
  });

  it('never leans more than 10°', () => {
    expect(tiltFor({ x: 100, y: -100 })).toEqual({ x: 10, y: 10 });
    expect(tiltFor({ x: -100, y: 100 })).toEqual({ x: -10, y: -10 });
  });
});
