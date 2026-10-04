import { PointerTracker } from './pointer';
import type { Effect, EffectOptions, PointerInput } from './types';

const SPACING = 24;
/** How far the pointer pushes, and how far a click's shockwave reaches (px). */
const REACH = 150;
const SHOCK = 340;
/** The physics runs in steps of the mockup's 60 fps frame. */
const TICK = 16;

interface Dot {
  x: number;
  y: number;
  ox: number;
  oy: number;
  vx: number;
  vy: number;
}

/** A dot grid pushed away from the pointer that springs back; a click sends a shockwave. */
export class Magnet implements Effect {
  private readonly m = new PointerTracker();
  private readonly light: boolean;
  private width = 0;
  private dots: Dot[] = [];
  private boom: { x: number; y: number } | null = null;
  /** Milliseconds not yet simulated, and the dots' total speed after the last tick. */
  private spare = 0;
  private speed = 0;

  constructor(options: EffectOptions) {
    this.light = options.light;
  }

  get dotCount(): number {
    return this.dots.length;
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.m.centre(width, height);
    this.dots = [];
    for (let y = SPACING / 2; y < height; y += SPACING) {
      for (let x = SPACING / 2; x < width; x += SPACING) {
        this.dots.push({ x, y, ox: 0, oy: 0, vx: 0, vy: 0 });
      }
    }
    this.speed = 0;
  }

  pointer(input: PointerInput): void {
    this.m.update(input);
    if (input.kind === 'down') this.boom = { x: input.x, y: input.y };
  }

  private tick(): void {
    const m = this.m;
    const boom = this.boom;
    let speed = 0;
    for (const d of this.dots) {
      const px = d.x + d.ox;
      const py = d.y + d.oy;
      if (m.inside) {
        const dx = px - m.x;
        const dy = py - m.y;
        const q = dx * dx + dy * dy;
        if (q < REACH * REACH && q > 0.01) {
          const dist = Math.sqrt(q);
          const push = (1 - dist / REACH) ** 2 * 2.4;
          d.vx += (dx / dist) * push;
          d.vy += (dy / dist) * push;
        }
      }
      if (boom) {
        const bx = px - boom.x;
        const by = py - boom.y;
        const bd = Math.sqrt(bx * bx + by * by);
        if (bd < SHOCK && bd > 0.01) {
          const push = (1 - bd / SHOCK) * 16;
          d.vx += (bx / bd) * push;
          d.vy += (by / bd) * push;
        }
      }
      d.vx = (d.vx - d.ox * 0.06) * 0.84;
      d.vy = (d.vy - d.oy * 0.06) * 0.84;
      d.ox += d.vx;
      d.oy += d.vy;
      speed += Math.abs(d.vx) + Math.abs(d.vy);
    }
    this.boom = null;
    this.speed = speed;
  }

  step(c: CanvasRenderingContext2D, time: number, dt: number): boolean {
    this.spare += dt;
    while (this.spare >= TICK) {
      this.tick();
      this.spare -= TICK;
    }
    const light = this.light;
    const hue = 215 + (this.m.x / Math.max(1, this.width)) * 110;
    const hot: Dot[] = [];
    c.fillStyle = light ? 'rgba(40,55,120,0.14)' : 'rgba(150,165,220,0.16)';
    for (const d of this.dots) {
      if (Math.abs(d.ox) + Math.abs(d.oy) > 0.6) hot.push(d);
      else c.fillRect(d.x + d.ox - 0.7, d.y + d.oy - 0.7, 1.4, 1.4);
    }
    for (const d of hot) {
      const t = Math.min((Math.abs(d.ox) + Math.abs(d.oy)) / 24, 1);
      c.fillStyle = light
        ? `hsla(${hue},80%,${52 - t * 10}%,${0.25 + t * 0.75})`
        : `hsla(${hue},90%,${58 + t * 18}%,${0.25 + t * 0.75})`;
      c.beginPath();
      c.arc(d.x + d.ox, d.y + d.oy, 0.8 + t * 1.6, 0, Math.PI * 2);
      c.fill();
    }
    return this.speed > 0.3 || this.boom !== null || time - this.m.at < 120;
  }
}
