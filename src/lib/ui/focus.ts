export function focusOnMount(node: HTMLInputElement): void {
  node.focus();
  node.select();
}

/** The first link or button of the list item after `element`'s (the next tile, or "+"), or of
    the one before when it is the last: where focus goes when that item goes. */
export function neighbourOf(element: Element): HTMLElement | null {
  const item = element.closest('li');
  const next = item?.nextElementSibling ?? item?.previousElementSibling;
  return next?.querySelector<HTMLElement>('a, button') ?? null;
}

export function focusNeighbour(element: Element): void {
  neighbourOf(element)?.focus();
}
