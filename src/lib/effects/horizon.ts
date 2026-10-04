import { PointerTracker } from './pointer';
import { decay, type Effect, type EffectOptions, ease, type PointerInput } from './types';

const ROWS = 28;
const RIPPLE_MS = 1600;

interface Ripple {
  x: number;
  y: number;
  age: number;
}

/** A neon perspective floor in the bottom 30% of the window: the pointer lights the grid
    around it and sets the floor running; a click sends a ripple across it. */
export class Horizon implements Effect {
  private readonly m = new PointerTracker();
  private readonly light: boolean;
  private readonly layer: CanvasRenderingContext2D | null;
  private width = 0;
  private height = 0;
  private line = 0;
  private phase = 0;
  private speed = 0;
  private readonly glow = { x: 0, y: 0, a: 0 };
  private ripples: Ripple[] = [];

  constructor(options: EffectOptions) {
    this.light = options.light;
    this.layer = options.layer();
  }

  /** The horizon's height from the window's top (px). */
  get horizon(): number {
    return this.line;
  }

  get rippleCount(): number {
    return this.ripples.length;
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.line = Math.round(height * 0.7);
    this.m.centre(width, height);
    if (this.glow.a === 0) {
      this.glow.x = this.m.x;
      this.glow.y = Math.max(this.m.y, this.line + 40);
    }
    if (this.layer) {
      this.layer.canvas.width = width;
      this.layer.canvas.height = height;
    }
  }

  pointer(input: PointerInput): void {
    const m = this.m;
    m.update(input);
    if (input.kind === 'down') {
      this.ripples.push({ x: input.x, y: Math.max(input.y, this.line + 30), age: 0 });
    } else if (input.kind === 'move') {
      this.speed = Math.min(this.speed + m.travel * 0.0001, 0.05);
    }
  }

  private grid(c: CanvasRenderingContext2D, colour: string, lineWidth: number): void {
    const top = this.line;
    const depth = this.height - top;
    const middle = this.width / 2;
    c.strokeStyle = colour;
    c.lineWidth = lineWidth;
    c.beginPath();
    for (let i = 0; i < ROWS; i++) {
      const z = i + 1 - this.phase;
      if (z < 0.3) continue;
      const y = top + depth / z;
      if (y > this.height) continue;
      c.moveTo(0, y);
      c.lineTo(this.width, y);
    }
    for (let x = -3000; x <= 3000; x += 120) {
      c.moveTo(middle + x / 40, top + 6);
      c.lineTo(middle + x / 0.3, top + 800);
    }
    c.stroke();
  }

  step(c: CanvasRenderingContext2D, _time: number, dt: number): boolean {
    const m = this.m;
    const glow = this.glow;
    const top = this.line;
    const width = this.width;
    const light = this.light;
    const rgb = light ? '90,110,220' : '110,130,255';
    this.phase = (this.phase + (this.speed * dt) / 16) % 1;
    this.speed *= decay(0.95, dt);
    const tx = m.x;
    const ty = Math.max(m.y, top + 40);
    const ta = m.inside ? 1 : 0;
    const follow = ease(0.15, dt);
    glow.x += (tx - glow.x) * follow;
    glow.y += (ty - glow.y) * follow;
    glow.a += (ta - glow.a) * ease(0.08, dt);

    const band = c.createLinearGradient(0, top - 140, 0, top + 60);
    band.addColorStop(0, `rgba(${rgb},0)`);
    band.addColorStop(0.7, `rgba(${rgb},0.10)`);
    band.addColorStop(1, `rgba(${rgb},0)`);
    c.fillStyle = band;
    c.fillRect(0, top - 140, width, 200);
    this.grid(c, light ? 'rgba(50,70,160,0.13)' : 'rgba(120,140,255,0.11)', 1);

    const layer = this.layer;
    if (layer) {
      layer.clearRect(0, 0, width, this.height);
      this.grid(layer, light ? 'rgba(60,90,235,0.9)' : 'rgba(175,195,255,0.95)', 1.4);
      layer.globalCompositeOperation = 'destination-in';
      layer.save();
      layer.translate(glow.x, glow.y);
      layer.scale(1, 0.45);
      const mask = layer.createRadialGradient(0, 0, 0, 0, 0, 260);
      mask.addColorStop(0, `rgba(0,0,0,${glow.a})`);
      mask.addColorStop(1, 'rgba(0,0,0,0)');
      layer.fillStyle = mask;
      layer.fillRect(-2 * width, -4 * this.height, 4 * width, 8 * this.height);
      layer.restore();
      layer.globalCompositeOperation = 'source-over';
      c.globalCompositeOperation = light ? 'source-over' : 'lighter';
      c.drawImage(layer.canvas, 0, 0, width, this.height);
      c.globalCompositeOperation = 'source-over';
    }

    c.save();
    c.beginPath();
    c.rect(0, top, width, this.height - top);
    c.clip();
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const p = this.ripples[i];
      if (!p) continue;
      p.age += dt;
      const q = p.age / RIPPLE_MS;
      if (q >= 1) {
        this.ripples.splice(i, 1);
        continue;
      }
      const radius = 650 * (1 - (1 - q) ** 3);
      c.strokeStyle = `rgba(${light ? '60,90,235' : '175,195,255'},${(1 - q) * 0.65})`;
      c.lineWidth = 2;
      c.beginPath();
      c.ellipse(p.x, p.y, radius, radius * 0.3, 0, 0, Math.PI * 2);
      c.stroke();
    }
    c.restore();

    // The floor fades in below the horizon: erased, so the page's own colour shows through.
    c.globalCompositeOperation = 'destination-out';
    const fade = c.createLinearGradient(0, top, 0, top + 70);
    fade.addColorStop(0, 'rgba(0,0,0,1)');
    fade.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = fade;
    c.fillRect(0, top, width, 70);
    c.globalCompositeOperation = 'source-over';
    c.fillStyle = light ? 'rgba(60,80,170,0.3)' : 'rgba(150,170,255,0.3)';
    c.fillRect(0, top, width, 1);

    return (
      this.speed > 0.0004 ||
      Math.abs(ta - glow.a) > 0.01 ||
      Math.abs(tx - glow.x) + Math.abs(ty - glow.y) > 0.5 ||
      this.ripples.length > 0
    );
  }
}
