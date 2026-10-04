import { PointerTracker } from './pointer';
import { type Effect, type EffectOptions, ease, type PointerInput } from './types';

const SPACING = 26;

/** A soft light pool follows the pointer over a grid of small dots that brighten near it. */
export class Spotlight implements Effect {
  private readonly m = new PointerTracker();
  private readonly light: boolean;
  private width = 0;
  private height = 0;
  /** Where the light is (easing after the pointer) and how bright, 0 off … 1 on. */
  private readonly lamp = { x: 0, y: 0, a: 0 };

  constructor(options: EffectOptions) {
    this.light = options.light;
  }

  get brightness(): number {
    return this.lamp.a;
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.m.centre(width, height);
    if (this.lamp.a === 0) {
      this.lamp.x = this.m.x;
      this.lamp.y = this.m.y;
    }
  }

  pointer(input: PointerInput): void {
    this.m.update(input);
  }

  step(c: CanvasRenderingContext2D, _time: number, dt: number): boolean {
    const m = this.m;
    const lamp = this.lamp;
    const target = m.inside ? 1 : 0;
    const follow = ease(0.14, dt);
    lamp.x += (m.x - lamp.x) * follow;
    lamp.y += (m.y - lamp.y) * follow;
    lamp.a += (target - lamp.a) * ease(0.08, dt);
    const rgb = this.light ? '100,120,240' : '130,150,255';
    const peak = this.light ? 0.11 : 0.17;
    const pool = c.createRadialGradient(lamp.x, lamp.y, 0, lamp.x, lamp.y, 360);
    pool.addColorStop(0, `rgba(${rgb},${peak * lamp.a})`);
    pool.addColorStop(0.5, `rgba(${rgb},${peak * 0.3 * lamp.a})`);
    pool.addColorStop(1, `rgba(${rgb},0)`);
    c.fillStyle = pool;
    c.fillRect(0, 0, this.width, this.height);
    for (let y = SPACING / 2; y < this.height; y += SPACING) {
      for (let x = SPACING / 2; x < this.width; x += SPACING) {
        const near = Math.max(0, 1 - Math.hypot(x - lamp.x, y - lamp.y) / 300) * lamp.a;
        const size = 1.2 + near * 1.6;
        c.fillStyle = this.light
          ? `rgba(40,55,120,${0.07 + near * near * 0.5})`
          : `rgba(190,200,255,${0.05 + near * near * 0.6})`;
        c.fillRect(x - size / 2, y - size / 2, size, size);
      }
    }
    return (
      Math.abs(m.x - lamp.x) + Math.abs(m.y - lamp.y) > 0.5 || Math.abs(target - lamp.a) > 0.01
    );
  }
}
