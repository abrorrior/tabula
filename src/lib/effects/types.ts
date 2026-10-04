import type { BackgroundEffect } from '@/lib/model/appearance';

/** An effect that draws something: every choice but Off. */
export type EffectKind = Exclude<BackgroundEffect, 'off'>;

export interface PointerInput {
  kind: 'move' | 'down' | 'leave';
  /** Window coordinates in CSS pixels. */
  x: number;
  y: number;
  /** The event's time, on the frames' clock (`performance.now()`). */
  time: number;
  /** Hue of the tile under the pointer (its letter colour), or null over empty space. */
  hue: number | null;
}

/** One background effect. Pure: it never touches `window` or `document`. */
export interface Effect {
  /** Rebuilds whatever depends on the window's size (CSS pixels). */
  resize(width: number, height: number): void;
  pointer(input: PointerInput): void;
  /** Draws one frame on a cleared, transparent canvas; returns whether anything still moves. */
  step(ctx: CanvasRenderingContext2D, time: number, dt: number): boolean;
}

export interface EffectOptions {
  light: boolean;
  /** A spare offscreen canvas (Horizon draws its lit grid there first); null if unavailable. */
  layer: () => CanvasRenderingContext2D | null;
}

/** Share of the remaining distance covered in `dt` ms by an easing tuned to cover `rate` of it
    per 16 ms frame (the mockups' 60 fps), so the feel is the same at any refresh rate. */
export function ease(rate: number, dt: number): number {
  return 1 - (1 - rate) ** (dt / 16);
}

/** A per-16-ms-frame `factor` (damping, growth) scaled to `dt` ms. */
export function decay(factor: number, dt: number): number {
  return factor ** (dt / 16);
}
