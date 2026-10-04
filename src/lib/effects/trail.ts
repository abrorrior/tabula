import { PointerTracker } from './pointer';
import { decay, type Effect, type EffectOptions, ease, type PointerInput } from './types';

const MAX_GLOWS = 180;
/** One glow every STRIDE px of pointer travel. */
const STRIDE = 9;
/** The colour over empty space. */
const BLUE = 235;

interface Glow {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  r: number;
  hue: number;
  /** Life lost per millisecond. */
  fade: number;
}

/** Soft glows trail the pointer, drift up and fade, in the hovered tile's colour; a click
    bursts a ring of them. Dark adds light ("lighter"), light mixes like watercolour. */
export class Trail implements Effect {
  private readonly m = new PointerTracker();
  private readonly light: boolean;
  private glows: Glow[] = [];
  private colour = BLUE;
  private target = BLUE;
  private travelled = 0;

  constructor(options: EffectOptions) {
    this.light = options.light;
  }

  get hue(): number {
    return this.colour;
  }

  get glowCount(): number {
    return this.glows.length;
  }

  resize(width: number, height: number): void {
    this.m.centre(width, height);
  }

  pointer(input: PointerInput): void {
    const m = this.m;
    m.update(input);
    if (input.kind === 'leave') return;
    this.target = input.hue ?? BLUE;
    if (input.kind === 'down') {
      for (let k = 0; k < 16; k++) {
        const angle = (k / 16) * Math.PI * 2;
        this.glows.push({
          x: input.x,
          y: input.y,
          vx: Math.cos(angle) * 2.6,
          vy: Math.sin(angle) * 2.6,
          life: 1,
          r: 40,
          hue: this.colour,
          fade: 1 / 900,
        });
      }
    } else {
      this.travelled += m.travel;
      while (this.travelled > STRIDE) {
        this.travelled -= STRIDE;
        this.glows.push({
          x: input.x + (Math.random() - 0.5) * 8,
          y: input.y + (Math.random() - 0.5) * 8,
          vx: (Math.random() - 0.5) * 0.4,
          vy: -0.15 - Math.random() * 0.35,
          life: 1,
          r: 46 + Math.random() * 36,
          hue: this.colour,
          fade: 1 / 1200,
        });
      }
    }
    if (this.glows.length > MAX_GLOWS) this.glows.splice(0, this.glows.length - MAX_GLOWS);
  }

  step(c: CanvasRenderingContext2D, time: number, dt: number): boolean {
    const m = this.m;
    const light = this.light;
    const turn = ((this.target - this.colour + 540) % 360) - 180;
    this.colour = (this.colour + turn * ease(0.08, dt) + 360) % 360;
    const k = dt / 16;
    const slow = decay(0.97, dt);
    const grow = decay(1.006, dt);
    c.globalCompositeOperation = light ? 'multiply' : 'lighter';
    for (let i = this.glows.length - 1; i >= 0; i--) {
      const p = this.glows[i];
      if (!p) continue;
      p.life -= dt * p.fade;
      if (p.life <= 0) {
        this.glows.splice(i, 1);
        continue;
      }
      p.x += p.vx * k;
      p.y += p.vy * k;
      p.vx *= slow;
      p.vy *= slow;
      p.r *= grow;
      const alpha = p.life * p.life * (light ? 0.32 : 0.2);
      const colour = `hsla(${p.hue},${light ? '85%,70%' : '90%,62%'},`;
      const glow = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
      glow.addColorStop(0, `${colour}${alpha})`);
      glow.addColorStop(1, `${colour}0)`);
      c.fillStyle = glow;
      c.fillRect(p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
    }
    if (m.inside && time - m.at < 400) {
      const colour = `hsla(${this.colour},${light ? '80%,45%' : '100%,85%'},`;
      const tip = c.createRadialGradient(m.x, m.y, 0, m.x, m.y, 14);
      tip.addColorStop(0, `${colour}0.5)`);
      tip.addColorStop(1, `${colour}0)`);
      c.fillStyle = tip;
      c.fillRect(m.x - 14, m.y - 14, 28, 28);
    }
    c.globalCompositeOperation = 'source-over';
    return this.glows.length > 0 || Math.abs(turn) > 0.5 || time - m.at < 450;
  }
}
