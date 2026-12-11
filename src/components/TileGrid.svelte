<script lang="ts">
import { flip } from 'svelte/animate';
import { cubicOut } from 'svelte/easing';
import TileView from '@/components/Tile.svelte';
import type { Group, Tile } from '@/lib/model/types';
import type { Point } from '@/lib/ui/drag-order';
import { LiveDrag } from '@/lib/ui/live-drag.svelte';

interface Props {
  group: Group;
  onAdd: () => void;
  onEdit: (tileId: string) => void;
  onRetake: (tileId: string) => void;
  onArchive: (tileId: string) => void;
  onDelete: (tileId: string) => void;
  imageFor: (tile: Tile) => string | null;
  problemFor: (tile: Tile) => string | null;
  onMove: (tileId: string, toIndex: number) => void;
}

let { group, onAdd, onEdit, onRetake, onArchive, onDelete, imageFor, problemFor, onMove }: Props =
  $props();

let list: HTMLUListElement;

function centreOf(element: Element): Point {
  const box = element.getBoundingClientRect();
  return {
    x: box.left + box.width / 2 + window.scrollX,
    y: box.top + box.height / 2 + window.scrollY,
  };
}

const drag = new LiveDrag({
  // Every <li>, the add box included: dropping on "+" means "move to the end".
  slots: () => [...list.querySelectorAll(':scope > li')].map(centreOf),
  onMove: (id, toIndex) => onMove(id, toIndex),
});

/** How long a tile glides to its new slot: not at all while held, or with reduced motion. */
function glide(tileId: string): number {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  return drag.isDragging(tileId) || reduce ? 0 : 250;
}

const ids = $derived(group.tiles.map((tile) => tile.id));
const byId = $derived(new Map(group.tiles.map((tile) => [tile.id, tile])));
const shown = $derived(drag.order(ids).flatMap((id) => byId.get(id) ?? []));

$effect(() => drag.sync(ids));
$effect(() => () => drag.cancel());
</script>

<ul bind:this={list} aria-label="Tiles" class="tile-grid">
  {#each shown as tile (tile.id)}
    <li
      data-tile-id={tile.id}
      animate:flip={{ duration: glide(tile.id), easing: cubicOut }}
      {...drag.handlers(tile.id, ids)}
      class={['live-tile', drag.isDragging(tile.id) && 'is-lifted']}
      style:translate={drag.isDragging(tile.id) ? `${drag.offset.x}px ${drag.offset.y}px` : undefined}
    >
      <TileView
        {tile}
        image={imageFor(tile)}
        problem={problemFor(tile)}
        onEdit={() => onEdit(tile.id)}
        onRetake={() => onRetake(tile.id)}
        onArchive={() => onArchive(tile.id)}
        onDelete={() => onDelete(tile.id)}
      />
    </li>
  {/each}
  <li>
    <button
      type="button"
      aria-label="Add tile"
      onclick={onAdd}
      class="grid aspect-[16/10] w-full place-items-center rounded-xl border-2 border-dashed border-border bg-pill text-muted backdrop-blur-lg transition hover:border-accent hover:text-accent"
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
</ul>
{#if group.tiles.length === 0}
  <p class="mt-6 text-center text-sm text-muted">
    This group is empty. Add your first tile with the + button.
  </p>
{/if}
