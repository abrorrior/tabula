import {
  type Axis,
  edgeSpeed,
  moveId,
  nearestIndex,
  type Point,
  smoothVelocity,
} from '@/lib/ui/drag-order';

/** Pixels the pointer must travel before a press becomes a drag. */
const THRESHOLD = 6;
/** A pointer that has not moved for this long (ms) is resting: the velocity drops to zero. */
const REST = 90;
/** Band at either end of a scrolling bar that auto-scrolls it, and its fastest step per frame. */
const BAR_EDGE = 48;
const BAR_MAX_SPEED = 12;

export interface LiveDragOptions {
  /** Centres of the shown slots in display order, read once per drag: page coordinates, or the
      `scroller`'s content coordinates (its scroll offset included) when there is one.
      Extra trailing centres (the add box) mean "last": `moveId` clamps to the end. */
  slots: () => Point[];
  /** Called once, on a drop that changed the order. */
  onMove: (id: string, toIndex: number) => void;
  /** `'x'` keeps the dragged item on its row: vertical pointer movement is ignored. */
  axis?: Axis;
  /** The box whose scrolling moves the slots and that auto-scrolls sideways near its ends;
      the window, scrolling up and down, when absent. */
  scroller?: () => HTMLElement | undefined;
}

interface Session {
  id: string;
  ids: string[];
  from: number;
  startX: number;
  startY: number;
  startScroll: Point;
  x: number;
  y: number;
  slots: Point[];
  active: boolean;
}

function sameIds(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id, index) => id === b[index]);
}

/** `x` kept between the leftmost and rightmost slot centre. */
function clamp(x: number, slots: readonly Point[]): number {
  const xs = slots.map((slot) => slot.x);
  return Math.min(Math.max(x, Math.min(...xs)), Math.max(...xs));
}

function swallowClick(event: MouseEvent): void {
  event.preventDefault();
  event.stopPropagation();
}

/** Cancels the click the browser sends right after the current pointer release, and the
    double-click that follows when the drag began as a second press (it would rename a group);
    a new press or the next task ends it, so a later click always gets through. */
function swallowNextClick(): void {
  const stop = () => {
    window.removeEventListener('click', swallowClick, { capture: true });
    window.removeEventListener('dblclick', swallowClick, { capture: true });
    window.removeEventListener('pointerdown', stop, { capture: true });
  };
  window.addEventListener('click', swallowClick, { capture: true, once: true });
  window.addEventListener('dblclick', swallowClick, { capture: true, once: true });
  window.addEventListener('pointerdown', stop, { capture: true, once: true });
  setTimeout(stop, 0);
}

/** A drag cancelled while the button may still be down: its later release must not open a
    link, but a fresh press must not be affected. */
function swallowClickAfterRelease(): void {
  const done = () => {
    window.removeEventListener('pointerup', onUp, true);
    window.removeEventListener('pointerdown', done, true);
  };
  const onUp = () => {
    done();
    swallowNextClick();
  };
  window.addEventListener('pointerup', onUp, true);
  window.addEventListener('pointerdown', done, true);
}

/** Pointer-based drag with a live preview order, shared by tiles and group tabs. Views decide
    how items look and where they stand; this class only tracks the pointer and the order. */
export class LiveDrag {
  #draggingId = $state<string | null>(null);
  #order = $state<string[] | null>(null);
  #offset = $state<Point>({ x: 0, y: 0 });
  #velocity = $state<Point>({ x: 0, y: 0 });
  #session: Session | null = null;
  #options: LiveDragOptions;
  #frame = 0;
  #rest = 0;

  constructor(options: LiveDragOptions) {
    this.#options = options;
  }

  handlers(id: string, ids: string[]) {
    return { onpointerdown: (event: PointerEvent) => this.#start(id, ids, event) };
  }

  /** The order to show: the live preview while dragging, otherwise `ids`. */
  order(ids: string[]): string[] {
    return this.#order ?? ids;
  }

  isDragging(id: string): boolean {
    return this.#draggingId === id;
  }

  /** How far the pointer holds the dragged tile from its current preview slot. */
  get offset(): Point {
    return this.#offset;
  }

  /** Smoothed pointer movement per move while dragging; zero once the pointer rests. */
  get velocity(): Point {
    return this.#velocity;
  }

  /** Whether a tile is being dragged right now. */
  get active(): boolean {
    return this.#draggingId !== null;
  }

  /** Cancels the drag when the shown tiles change underneath it (another tab, an import). */
  sync(ids: string[]): void {
    if (this.#session && !sameIds(this.#session.ids, ids)) this.cancel();
  }

  cancel(): void {
    const wasActive = this.#session?.active ?? false;
    this.#end();
    if (wasActive) swallowClickAfterRelease();
  }

  #start(id: string, ids: string[], event: PointerEvent): void {
    if (event.button !== 0 || event.pointerType === 'touch') return;
    if (event.ctrlKey || event.shiftKey || event.altKey || event.metaKey) return;
    // Buttons inside the dragged element (a tile's edit button) never drag; the element itself
    // may be a button (a group tab).
    const button = event.target instanceof Element ? event.target.closest('button') : null;
    if (button && button !== event.currentTarget) return;
    this.cancel();
    // Stops text selection and the browser drag; that also stops the press from taking focus,
    // so let an open field (a group name being typed) lose focus and save as usual.
    event.preventDefault();
    const pressed = event.currentTarget;
    const focused = document.activeElement;
    if (focused instanceof HTMLElement && !(pressed as Node | null)?.contains(focused)) {
      focused.blur();
    }
    // A pressed button would take focus on its own; keep that (arrow keys work after a click),
    // without the keyboard focus ring a mouse press never shows.
    if (pressed instanceof HTMLButtonElement) {
      pressed.focus({ preventScroll: true, focusVisible: false });
    }
    this.#session = {
      id,
      ids,
      from: ids.indexOf(id),
      startX: event.clientX,
      startY: event.clientY,
      startScroll: this.#scrollPosition(),
      x: event.clientX,
      y: event.clientY,
      slots: [],
      active: false,
    };
    window.addEventListener('pointermove', this.#move);
    window.addEventListener('pointerup', this.#up);
    window.addEventListener('pointercancel', this.#abort);
    window.addEventListener('blur', this.#abort);
    window.addEventListener('resize', this.#abort);
    window.addEventListener('keydown', this.#key, true);
  }

  #move = (event: PointerEvent): void => {
    const session = this.#session;
    if (!session) return;
    const step = { x: event.clientX - session.x, y: event.clientY - session.y };
    session.x = event.clientX;
    session.y = event.clientY;
    if (!session.active) {
      const travelled = Math.hypot(session.x - session.startX, session.y - session.startY);
      if (travelled <= THRESHOLD) return;
      session.active = true;
      session.slots = this.#options.slots();
      document.documentElement.setAttribute('data-dragging', '');
      this.#draggingId = session.id;
    }
    this.#track(step);
    this.#update();
    this.#autoScroll();
  };

  #track(step: Point): void {
    this.#velocity = smoothVelocity(this.#velocity, step);
    clearTimeout(this.#rest);
    this.#rest = window.setTimeout(() => {
      this.#velocity = { x: 0, y: 0 };
    }, REST);
  }

  #update(): void {
    const session = this.#session;
    const home = session?.slots[session.from];
    if (!session?.active || !home) return;
    const scroll = this.#scrollPosition();
    const sideways = this.#options.axis === 'x';
    const x = home.x + session.x - session.startX + scroll.x - session.startScroll.x;
    const held = {
      // In a bar the item stays between the first and last slot: past them it would widen the
      // bar's scrollable area, and the auto-scroll would never reach an end.
      x: sideways ? clamp(x, session.slots) : x,
      y: sideways ? home.y : home.y + session.y - session.startY + scroll.y - session.startScroll.y,
    };
    const order = moveId(
      session.ids,
      session.id,
      nearestIndex(session.slots, held, this.#options.axis),
    );
    const slot = session.slots[order.indexOf(session.id)] ?? home;
    // A new array would re-render the list and restart the neighbours' glide on every move.
    if (!this.#order || !sameIds(order, this.#order)) this.#order = order;
    this.#offset = { x: held.x - slot.x, y: sideways ? 0 : held.y - slot.y };
  }

  /** How far the slots' box is scrolled now: the scroller's offset, or the window's. */
  #scrollPosition(): Point {
    const box = this.#options.scroller?.();
    return box ? { x: box.scrollLeft, y: box.scrollTop } : { x: window.scrollX, y: window.scrollY };
  }

  /** This frame's auto-scroll step: sideways near the scroller's ends, or up and down near the
      window's top and bottom. */
  #edgeSpeed(): number {
    const session = this.#session;
    if (!session) return 0;
    const box = this.#options.scroller?.();
    if (!box) return edgeSpeed(session.y, window.innerHeight);
    const edges = box.getBoundingClientRect();
    return edgeSpeed(session.x - edges.left, edges.width, BAR_EDGE, BAR_MAX_SPEED);
  }

  /** Scrolls by `speed`; false when already at that end. */
  #scrollBy(speed: number): boolean {
    const box = this.#options.scroller?.();
    if (!box) {
      const before = window.scrollY;
      window.scrollBy(0, speed);
      return window.scrollY !== before;
    }
    const before = box.scrollLeft;
    box.scrollLeft += speed;
    return box.scrollLeft !== before;
  }

  #autoScroll(): void {
    const session = this.#session;
    if (this.#frame !== 0 || !session?.active) return;
    if (this.#edgeSpeed() === 0) return;
    this.#frame = requestAnimationFrame(this.#scrollStep);
  }

  #scrollStep = (): void => {
    this.#frame = 0;
    if (!this.#session?.active) return;
    const speed = this.#edgeSpeed();
    if (speed === 0) return;
    if (!this.#scrollBy(speed)) return; // at that end; the next move retries
    this.#update();
    this.#frame = requestAnimationFrame(this.#scrollStep);
  };

  #up = (): void => {
    const session = this.#session;
    const order = this.#order;
    this.#end();
    if (!session?.active) return;
    swallowNextClick();
    if (order && !sameIds(order, session.ids)) {
      this.#options.onMove(session.id, order.indexOf(session.id));
    }
  };

  #abort = (): void => this.cancel();

  #key = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || !this.#session?.active) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    this.cancel();
  };

  #end(): void {
    cancelAnimationFrame(this.#frame);
    this.#frame = 0;
    clearTimeout(this.#rest);
    this.#velocity = { x: 0, y: 0 };
    this.#session = null;
    this.#draggingId = null;
    this.#order = null;
    this.#offset = { x: 0, y: 0 };
    document.documentElement.removeAttribute('data-dragging');
    window.removeEventListener('pointermove', this.#move);
    window.removeEventListener('pointerup', this.#up);
    window.removeEventListener('pointercancel', this.#abort);
    window.removeEventListener('blur', this.#abort);
    window.removeEventListener('resize', this.#abort);
    window.removeEventListener('keydown', this.#key, true);
  }
}
