<script lang="ts">
import { displayTitle, placeholderHue, placeholderLetter } from '@/lib/model/display';
import type { Tile } from '@/lib/model/types';
import { hostnameOf } from '@/lib/model/url';
import { focusNeighbour } from '@/lib/ui/focus';

let {
  tile,
  image,
  problem,
  onEdit,
  onRetake,
  onArchive,
  onDelete,
}: {
  tile: Tile;
  image: string | null;
  /** Why the last screenshot attempt failed, shown while the tile has no picture. */
  problem: string | null;
  onEdit: () => void;
  onRetake: () => void;
  onArchive: () => void;
  onDelete: () => void;
} = $props();

const title = $derived(displayTitle(tile));

/** Deleting or archiving from the keyboard hands focus on, so it does not vanish with the tile. */
function handOff(event: MouseEvent, action: () => void): void {
  const button = event.currentTarget as HTMLElement;
  if (button.matches(':focus-visible')) focusNeighbour(button);
  action();
}
</script>

<div data-testid="tile" data-hue={placeholderHue(tile.url)} class="tile group/tile relative">
  <a
    href={tile.url}
    aria-label={title}
    {title}
    draggable="false"
    class="relative block rounded-xl transition duration-150 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
  >
    <div
      class="tile-picture @container overflow-hidden rounded-xl bg-surface ring-1 ring-border transition-shadow duration-150 group-hover/tile:shadow-lg"
    >
      {#if image}
        <img
          data-testid="tile-image"
          draggable="false"
          src={image}
          alt=""
          class="aspect-[16/10] w-full object-cover object-top"
        >
      {:else}
        <div
          data-testid="tile-placeholder"
          aria-hidden="true"
          class="grid aspect-[16/10] place-content-center justify-items-center gap-1"
          style="background-color: oklch(var(--ph-l) var(--ph-c) {placeholderHue(tile.url)}); color: var(--ph-fg)"
        >
          <span class="text-[min(3.75rem,18cqw)] leading-none font-semibold"
            >{placeholderLetter(tile.url)}</span
          >
          <span class="max-w-[85cqw] truncate text-[min(0.875rem,6cqw)] opacity-80"
            >{hostnameOf(tile.url)}</span
          >
        </div>
      {/if}
    </div>
    <div data-testid="tile-title" class="tile-label">{title}</div>
  </a>
  {#if problem && !image}
    <span
      data-testid="tile-problem"
      role="img"
      aria-label={problem}
      title={problem}
      class="absolute top-2 left-2 grid size-6 place-items-center rounded-full bg-surface/90 text-xs font-bold text-danger shadow"
      >!</span
    >
  {/if}
  <button
    type="button"
    aria-label="Delete {title}"
    onclick={(event) => handOff(event, onDelete)}
    class="absolute top-2 right-29 grid size-8 place-items-center rounded-full bg-surface/90 text-muted opacity-0 shadow transition group-hover/tile:opacity-100 hover:text-danger focus-visible:text-danger focus-visible:opacity-100"
  >
    <svg
      viewBox="0 0 24 24"
      class="size-4"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d="M4 7h16" />
      <path d="M9 7V4h6v3" />
      <path d="M6 7l1 13h10l1-13" />
      <path d="M10 11v6M14 11v6" />
    </svg>
  </button>
  <button
    type="button"
    aria-label="Archive {title}"
    onclick={(event) => handOff(event, onArchive)}
    class="absolute top-2 right-20 grid size-8 place-items-center rounded-full bg-surface/90 text-muted opacity-0 shadow transition group-hover/tile:opacity-100 hover:text-fg focus-visible:opacity-100"
  >
    <svg
      viewBox="0 0 24 24"
      class="size-4"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="4" width="18" height="4" rx="1" />
      <path d="M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8" />
      <path d="M10 12h4" />
    </svg>
  </button>
  <button
    type="button"
    aria-label="Retake screenshot of {title}"
    onclick={onRetake}
    class="absolute top-2 right-11 grid size-8 place-items-center rounded-full bg-surface/90 text-muted opacity-0 shadow transition group-hover/tile:opacity-100 hover:text-fg focus-visible:opacity-100"
  >
    <svg
      viewBox="0 0 24 24"
      class="size-4"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d="M21 12a9 9 0 1 1-2.64-6.36L21 8" />
      <path d="M21 3v5h-5" />
    </svg>
  </button>
  <button
    type="button"
    aria-label="Edit {title}"
    onclick={onEdit}
    class="absolute top-2 right-2 grid size-8 place-items-center rounded-full bg-surface/90 text-muted opacity-0 shadow transition group-hover/tile:opacity-100 hover:text-fg focus-visible:opacity-100"
  >
    <svg
      viewBox="0 0 24 24"
      class="size-4"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  </button>
</div>
