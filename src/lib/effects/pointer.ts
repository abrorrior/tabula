import type { PointerInput } from './types';

/** Where the pointer is, where it was one event earlier, and when it last moved. */
export class PointerTracker {
  x = 0;
  y = 0;
  px = 0;
  py = 0;
  inside = false;
  at = Number.NEGATIVE_INFINITY;

  /** Before the first event the pointer counts as resting in the middle, outside. */
  centre(width: number, height: number): void {
    if (this.at !== Number.NEGATIVE_INFINITY) return;
    this.x = width / 2;
    this.y = height / 2;
    this.px = this.x;
    this.py = this.y;
  }

  update(input: PointerInput): void {
    if (input.kind === 'leave') {
      this.inside = false;
      return;
    }
    this.px = this.inside ? this.x : input.x;
    this.py = this.inside ? this.y : input.y;
    this.x = input.x;
    this.y = input.y;
    this.inside = true;
    this.at = input.time;
  }

  /** Distance covered by the last event. */
  get travel(): number {
    return Math.hypot(this.x - this.px, this.y - this.py);
  }
}
