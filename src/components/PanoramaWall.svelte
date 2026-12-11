<script lang="ts">
import TileView from '@/components/Tile.svelte';
import { placeholderHue } from '@/lib/model/display';
import type { Tile } from '@/lib/model/types';
import {
  type ArcSlot,
  arcSlots,
  columnsFor,
  eyeAt,
  GAP,
  tileWidthFor,
  tiltFor,
} from '@/lib/ui/arc';
import { type Point, stableOrder } from '@/lib/ui/drag-order';
import { LiveDrag } from '@/lib/ui/live-drag.svelte';

interface Props {
  label: string;
  tiles: Tile[];
  perRow: number;
  /** The open group's id, or a fixed key for search: a change redraws the wall at once. */
  switchKey: string;
  imageFor: (tile: Tile) => string | null;
  problemFor: (tile: Tile) => string | null;
  onEdit: (tileId: string) => void;
  onRetake: (tileId: string) => void;
  onArchive: (tileId: string) => void;
  onDelete: (tileId: string) => void;
  /** Group view only: "+" boxes fill the rest of the last row. */
  onAdd?: () => void;
  /** Group view only: tiles can be dragged to a new place. */
  onMove?: (tileId: string, toIndex: number) => void;
  /** Search only: the group name under each tile. */
  groupOf?: (tileId: string) => string;
}

let {
  label,
  tiles,
  perRow,
  switchKey,
  imageFor,
  problemFor,
  onEdit,
  onRetake,
  onArchive,
  onDelete,
  onAdd,
  onMove,
  groupOf,
}: Props = $props();

const FLAT: ArcSlot = { x: 0, z: 0, angle: 0, centre: 0, zoom: 1 };
/** How long the wall must be still before the DOM order catches up with the shown order. */
const SETTLE = 700;

let list: HTMLUListElement;
/** The empty line before the list: where the list stands. */
let ruler: HTMLDivElement;
let width = $state(0);
/** Height of one tile item (they are all the same); 0 until the first one is laid out. */
let measured = $state(0);
/** The viewer's eye height in the wall's coordinates (eyeAt); it follows scrolling. */
let eye = $state(0);
/** Transitions stay off until the first layout is known, so nothing flies in on page load. */
let ready = $state(false);

const drag = new LiveDrag({
  // Every slot, the add box included: dropping on "+" means "move to the end".
  slots: () => {
    const box = ruler.getBoundingClientRect();
    return Array.from({ length: count }, (_, index) => {
      const point = centre(index);
      return { x: box.left + window.scrollX + point.x, y: box.top + window.scrollY + point.y };
    });
  },
  onMove: (id, toIndex) => onMove?.(id, toIndex),
});

const ids = $derived(tiles.map((tile) => tile.id));
const byId = $derived(new Map(tiles.map((tile) => [tile.id, tile])));
const slotOf = $derived(new Map(drag.order(ids).map((id, index) => [id, index])));

/** The tiles' DOM order. Moving a node cancels its running CSS transitions, so tiles keep their
    DOM places while they glide; once the wall has been still for SETTLE the DOM catches up with
    the real order, so Tab follows the wall. */
let kept = $state<string[]>([]);
const domTiles = $derived(stableOrder(kept, ids).flatMap((id) => byId.get(id) ?? []));

const columns = $derived(columnsFor(width, perRow));
const arc = $derived(arcSlots(columns, tileWidthFor(width, columns)));
const tileWidth = $derived(arc.tileWidth);
/** "+" boxes from the first empty slot to the end of the last row (a full row of them when the
    last row of tiles is full). */
const addBoxes = $derived(onAdd ? columns - (tiles.length % columns) : 0);
const count = $derived(tiles.length + addBoxes);
const pictureHeight = $derived((tileWidth * 10) / 16);
const itemHeight = $derived(measured || pictureHeight);
const pitch = $derived(itemHeight + GAP);
const rows = $derived(Math.max(1, Math.ceil(count / columns)));
/** The last row of slots, counting the "+" boxes: its tiles are mirrored below them. */
const lastRow = $derived(Math.max(0, Math.floor((count - 1) / columns)));
/** The reflection starts just under the item, below its title. */
const reflectGap = $derived(itemHeight - pictureHeight + 12);
const wallHeight = $derived((rows - 1) * pitch + itemHeight + reflectGap + pictureHeight / 2);
const wallStyle = $derived(
  [
    `height: ${wallHeight}px`,
    `perspective: ${arc.perspective}px`,
    `perspective-origin: 50% ${eye}px`,
    `--perspective: ${arc.perspective}px`,
    `--reflect-gap: ${reflectGap}px`,
  ].join('; '),
);

function slotAt(index: number): ArcSlot {
  return arc.slots[index % columns] ?? FLAT;
}

function rowTop(index: number): number {
  return Math.floor(index / columns) * pitch;
}

/** Stands an item in slot `index`. Its box sits at the middle of its row; the transform puts it
    on the arc, and the wall's `perspective` shows the whole wall from the one eye. */
function standAt(index: number): string {
  const slot = slotAt(index);
  return [
    `width: ${tileWidth}px`,
    `translate: ${(width - tileWidth) / 2}px ${rowTop(index)}px`,
    `transform: translate3d(${slot.x}px, 0, calc(${slot.z}px + var(--lift, 0px))) rotateX(0deg) rotateY(${slot.angle}deg)`,
  ].join('; ');
}

/** Where slot `index` appears, from the wall's top left corner: perspective pulls a point
    further away towards the eye. */
function centre(index: number): Point {
  const slot = slotAt(index);
  const y = rowTop(index) + itemHeight / 2;
  return { x: width / 2 + slot.centre, y: eye + (y - eye) * slot.zoom };
}

/** The held tile: facing the viewer, leaning into the move, at the depth it was picked up from,
    so it keeps its size. `translate` stays where the tile stands, so only `transform` changes on
    pick-up, and it carries the tile to the pointer, trailing it by the 50 ms smoothing. That
    depth is magnified by `zoom` around the eye, so the shift is worked out back from there.
    Same transform functions as `standAt`, so the drop springs smoothly back into the slot. */
function held(id: string, index: number): string {
  const from = ids.indexOf(id);
  const point = centre(index);
  const base = { x: width / 2, y: rowTop(from) + itemHeight / 2 };
  const depth = slotAt(from).z;
  const zoom = arc.perspective / (arc.perspective - depth);
  const dx = (point.x + drag.offset.x - base.x) / zoom;
  const dy = (point.y + drag.offset.y - eye) / zoom + eye - base.y;
  const tilt = tiltFor(drag.velocity);
  return [
    `width: ${tileWidth}px`,
    `translate: ${(width - tileWidth) / 2}px ${rowTop(from)}px`,
    `transform: translate3d(${dx}px, ${dy}px, ${depth}px) rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`,
  ].join('; ');
}

function indexOf(id: string): number {
  return slotOf.get(id) ?? 0;
}

function styleFor(id: string): string {
  return drag.isDragging(id) ? held(id, indexOf(id)) : standAt(indexOf(id));
}

function isLastRow(id: string): boolean {
  return Math.floor(indexOf(id) / columns) === lastRow;
}

/** Puts the eye EYE_LEVEL down the window, as the page scrolls and the wall moves or grows. */
function placeEye(): void {
  if (ruler) eye = eyeAt(window.innerHeight, ruler.getBoundingClientRect().top, wallHeight);
}

/** Keeps `measured` up to date with the item's height (titles below, window width). */
function measure(node: HTMLElement) {
  const observer = new ResizeObserver(() => {
    if (node.offsetHeight > 0) measured = node.offsetHeight;
  });
  observer.observe(node);
  return { destroy: () => observer.disconnect() };
}

// A group switch replaces the wall at once, as in Classic: transitions pause until the next
// frame, so the add box does not glide to its new slot.
let shownKey: string | null = null;
$effect.pre(() => {
  if (shownKey !== null && switchKey !== shownKey) ready = false;
  shownKey = switchKey;
});

$effect(() => {
  if (ready || width === 0 || (measured === 0 && tiles.length > 0)) return;
  const frame = requestAnimationFrame(() => {
    ready = true;
  });
  return () => cancelAnimationFrame(frame);
});

$effect(() => {
  const next = ids;
  let timer = 0;
  const catchUp = () => {
    if (drag.active) timer = window.setTimeout(catchUp, SETTLE);
    else kept = next;
  };
  timer = window.setTimeout(catchUp, SETTLE);
  return () => clearTimeout(timer);
});

$effect(() => {
  void [width, wallHeight];
  placeEye();
});

$effect(() => drag.sync(ids));
$effect(() => () => drag.cancel());
</script>

<svelte:window onscroll={placeEye} onresize={placeEye} />

<!-- The wall's width comes from this empty line, not the list: the list's height follows the
     measured tiles, and a size change it caused inside a ResizeObserver callback would be a
     "ResizeObserver loop" error. Its place is also the list's place. -->
<div bind:this={ruler} bind:clientWidth={width} aria-hidden="true"></div>
<ul
  bind:this={list}
  aria-label={label}
  class="panorama-wall"
  data-ready={ready ? '' : undefined}
  style={wallStyle}
>
  {#each domTiles as tile (tile.id)}
    <li
      data-tile-id={tile.id}
      data-slot={indexOf(tile.id)}
      use:measure
      {...onMove ? drag.handlers(tile.id, ids) : {}}
      class={['wall-item', drag.isDragging(tile.id) ? 'is-lifted' : isLastRow(tile.id) && 'is-last-row']}
      style="--hue: {placeholderHue(tile.url)}; {styleFor(tile.id)}"
    >
      <div class="wall-glow" aria-hidden="true"></div>
      <TileView
        {tile}
        image={imageFor(tile)}
        problem={problemFor(tile)}
        onEdit={() => onEdit(tile.id)}
        onRetake={() => onRetake(tile.id)}
        onArchive={() => onArchive(tile.id)}
        onDelete={() => onDelete(tile.id)}
      />
      {#if groupOf}
        <p data-testid="search-hit-group" class="truncate px-1 pt-2 text-xs text-muted">
          {groupOf(tile.id)}
        </p>
      {/if}
    </li>
  {/each}
  {#each { length: addBoxes } as _, index}
    <li
      data-slot={tiles.length + index}
      class="wall-item add-box"
      style={standAt(tiles.length + index)}
    >
      <!-- Every box adds a tile; only the first is a stop for the keyboard and screen readers. -->
      <button
        type="button"
        aria-label={index === 0 ? 'Add tile' : undefined}
        aria-hidden={index === 0 ? undefined : 'true'}
        tabindex={index === 0 ? undefined : -1}
        onclick={onAdd}
      >
        <svg
          viewBox="0 0 24 24"
          class="size-8"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          aria-hidden="true"
        >
          <path d="M12 5v14M5 12h14" />
        </svg>
      </button>
    </li>
  {/each}
</ul>
{#if onAdd && tiles.length === 0}
  <p class="mt-6 text-center text-sm text-muted">
    This group is empty. Add your first tile with the + button.
  </p>
{/if}
