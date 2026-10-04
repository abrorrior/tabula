/** Room kept between a revealed element and the bar's edge, so it clears the edge fade. */
const FADE_ROOM = 24;

/** Lets an ordinary mouse wheel scroll a one-line bar sideways. At either end the wheel stops
    there instead of scrolling the page; a bar with nothing hidden leaves the wheel to the page.
    Trackpad swipes and pinch zoom are left alone. */
export function wheelSideways(node: HTMLElement): { destroy: () => void } {
  const onWheel = (event: WheelEvent) => {
    if (event.ctrlKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
    if (node.scrollWidth <= node.clientWidth) return;
    event.preventDefault();
    node.scrollLeft += event.deltaY;
  };
  node.addEventListener('wheel', onWheel, { passive: false });
  return { destroy: () => node.removeEventListener('wheel', onWheel) };
}

/** Scrolls `bar` the least needed to show `target` whole and clear of the edge fades. */
export function revealInBar(bar: HTMLElement, target: HTMLElement, smooth: boolean): void {
  const edges = bar.getBoundingClientRect();
  const box = target.getBoundingClientRect();
  let delta = 0;
  if (box.left < edges.left + FADE_ROOM) delta = box.left - edges.left - FADE_ROOM;
  else if (box.right > edges.right - FADE_ROOM) delta = box.right - edges.right + FADE_ROOM;
  if (delta === 0) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  bar.scrollBy({ left: delta, behavior: smooth && !reduce ? 'smooth' : 'instant' });
}
