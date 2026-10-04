import { PointerTracker } from './pointer';
import { type Effect, type EffectOptions, ease, type PointerInput } from './types';

/** The mockup's window: star and bokeh counts scale with the real window's area. */
const BASE_AREA = 1280 * 800;
/** Dark sky: soft nebulae, as shares of the window, radius px, colour, opacity, depth. */
const NEBULAE = [
  { x: 0.234, y: 0.275, r: 380, rgb: '90,70,200', a: 0.18, depth: 0.1 },
  { x: 0.766, y: 0.2125, r: 320, rgb: '40,120,210', a: 0.14, depth: 0.13 },
  { x: 0.547, y: 0.8, r: 440, rgb: '120,60,170', a: 0.1, depth: 0.07 },
];
const BOKEH_HUES = [230, 262, 200, 292, 182, 320];

interface Star {
  x: number;
  y: number;
  z: number;
  r: number;
  phase: number;
}

interface Bokeh {
  x: number;
  y: number;
  z: number;
  r: number;
  hue: number;
  a: number;
}

/** The same numbers on every rebuild, so a resize does not reshuffle the sky. */
function seeded(seed: number): () => number {
  let value = seed;
  return () => {
    value = (value * 16807) % 2147483647;
    return value / 2147483647;
  };
}

const clamp = (value: number) => Math.max(-1, Math.min(1, value));

/** Stars (dark) or pastel bokeh with depth stars (light) drift with the pointer by depth. */
export class Stars implements Effect {
  private readonly m = new PointerTracker();
  private readonly light: boolean;
  private width = 0;
  private height = 0;
  private stars: Star[] = [];
  private bokeh: Bokeh[] = [];
  private readonly cam = { x: 0, y: 0 };

  constructor(options: EffectOptions) {
    this.light = options.light;
  }

  get starCount(): number {
    return this.stars.length;
  }

  /** The view direction, each −1…1, that the layers drift by. */
  camera(): { x: number; y: number } {
    return { x: this.cam.x, y: this.cam.y };
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.m.centre(width, height);
    const random = seeded(7);
    const area = (width * height) / BASE_AREA;
    this.stars = Array.from({ length: Math.round(280 * area) }, () => ({
      x: random() * (width + 160) - 80,
      y: random() * (height + 120) - 60,
      z: 0.15 + random() * 0.85,
      r: 0.5 + random() * 1.1,
      phase: random() * 6.28,
    }));
    this.bokeh = Array.from({ length: Math.round(18 * area) }, (_, index) => {
      const z = 0.1 + random() * 0.9;
      return {
        x: random() * (width + 120) - 60,
        y: random() * (height + 20) - 10,
        z,
        r: 40 + z * 120,
        hue: BOKEH_HUES[index % BOKEH_HUES.length] ?? 230,
        a: 0.2 - z * 0.1,
      };
    });
  }

  pointer(input: PointerInput): void {
    this.m.update(input);
  }

  step(c: CanvasRenderingContext2D, time: number, dt: number): boolean {
    const m = this.m;
    const cam = this.cam;
    const halfWidth = this.width / 2;
    const halfHeight = this.height / 2;
    const follow = m.inside && halfWidth > 0 && halfHeight > 0;
    const tx = follow ? clamp((m.x - halfWidth) / halfWidth) : 0;
    const ty = follow ? clamp((m.y - halfHeight) / halfHeight) : 0;
    const k = ease(0.06, dt);
    cam.x += (tx - cam.x) * k;
    cam.y += (ty - cam.y) * k;
    if (this.light) this.drawLight(c);
    else this.drawDark(c, time);
    return Math.abs(tx - cam.x) + Math.abs(ty - cam.y) > 0.002;
  }

  private drawDark(c: CanvasRenderingContext2D, time: number): void {
    const cam = this.cam;
    for (const n of NEBULAE) {
      const x = n.x * this.width - cam.x * n.depth * 260;
      const y = n.y * this.height - cam.y * n.depth * 160;
      const glow = c.createRadialGradient(x, y, 0, x, y, n.r);
      glow.addColorStop(0, `rgba(${n.rgb},${n.a})`);
      glow.addColorStop(1, `rgba(${n.rgb},0)`);
      c.fillStyle = glow;
      c.fillRect(x - n.r, y - n.r, n.r * 2, n.r * 2);
    }
    for (const s of this.stars) {
      const twinkle = 0.7 + 0.3 * Math.sin(time * 0.0015 * (0.5 + s.z) + s.phase);
      c.fillStyle = `rgba(210,220,255,${(0.2 + s.z * 0.65) * twinkle})`;
      c.beginPath();
      c.arc(
        s.x - cam.x * s.z * 70,
        s.y - cam.y * s.z * 45,
        s.r * (0.6 + s.z * 0.7),
        0,
        Math.PI * 2,
      );
      c.fill();
    }
  }

  private drawLight(c: CanvasRenderingContext2D): void {
    const cam = this.cam;
    for (const b of this.bokeh) {
      const x = b.x - cam.x * b.z * 90;
      const y = b.y - cam.y * b.z * 60;
      const glow = c.createRadialGradient(x, y, 0, x, y, b.r);
      glow.addColorStop(0, `hsla(${b.hue},85%,72%,${b.a})`);
      glow.addColorStop(0.7, `hsla(${b.hue},85%,72%,${b.a * 0.5})`);
      glow.addColorStop(1, `hsla(${b.hue},85%,72%,0)`);
      c.fillStyle = glow;
      c.fillRect(x - b.r, y - b.r, b.r * 2, b.r * 2);
    }
    for (const s of this.stars) {
      const x = s.x - cam.x * s.z * 70;
      const y = s.y - cam.y * s.z * 45;
      const r = s.r * (0.7 + s.z * 0.9);
      c.fillStyle = `rgba(45,55,125,${0.2 + s.z * 0.45})`;
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
      if (s.z > 0.8) {
        c.fillStyle = 'rgba(70,90,200,0.12)';
        c.beginPath();
        c.arc(x, y, r * 3, 0, Math.PI * 2);
        c.fill();
      }
    }
  }
}
