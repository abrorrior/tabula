<script lang="ts">
import {
  type BackgroundEffect,
  EFFECT_CHOICES,
  effectAllowed,
  type PageWidth,
  PER_ROW_CHOICES,
  TILE_STYLE_CHOICES,
  TITLE_CHOICES,
  type TileStyle,
  type TitlePlacement,
  WIDTH_CHOICES,
} from '@/lib/model/appearance';
import type { AppearanceStore } from '@/lib/state/appearance.svelte';

let { look }: { look: AppearanceStore } = $props();

const STYLE_LABELS: Record<TileStyle, string> = { classic: 'Classic', panorama: 'Panorama' };
const TITLE_LABELS: Record<TitlePlacement, string> = {
  picture: 'On picture',
  hover: 'On hover',
  below: 'Below',
};
const WIDTH_LABELS: Record<PageWidth, string> = { normal: 'Normal', wide: 'Wide', full: 'Full' };
const EFFECT_LABELS: Record<BackgroundEffect, string> = {
  off: 'Off',
  spotlight: 'Spotlight',
  magnet: 'Magnet',
  stars: 'Stars',
  trail: 'Trail',
  horizon: 'Horizon',
};

let panel: HTMLDivElement;
const appearance = $derived(look.current);

/** Placed under the ⋮ button once, not anchored live: the button moves when the page width changes. */
export function open(anchor: HTMLElement): void {
  const box = anchor.getBoundingClientRect();
  panel.style.top = `${box.bottom}px`;
  panel.style.right = `${document.documentElement.clientWidth - box.right}px`;
  panel.showPopover();
}

function choosePerRow(value: number): void {
  const perRow = PER_ROW_CHOICES.find((choice) => choice === value);
  if (perRow) look.choose({ perRow });
}
</script>

<div
  bind:this={panel}
  id="appearance-panel"
  popover
  role="dialog"
  aria-labelledby="appearance-title"
  class="menu w-96 space-y-3 p-4"
>
  <h2 id="appearance-title" class="text-sm font-semibold">Appearance</h2>
  <fieldset>
    <legend class="mb-1.5 text-xs text-muted">Tile style</legend>
    <div class="segmented">
      {#each TILE_STYLE_CHOICES as choice (choice)}
        <label>
          <input
            type="radio"
            name="tile-style"
            checked={appearance.tileStyle === choice}
            onchange={() => look.choose({ tileStyle: choice })}
          >
          <span>{STYLE_LABELS[choice]}</span>
        </label>
      {/each}
    </div>
  </fieldset>
  <fieldset>
    <legend class="mb-1.5 text-xs text-muted">Background effect</legend>
    <div class="segmented grid grid-cols-3">
      {#each EFFECT_CHOICES as choice (choice)}
        <label>
          <input
            type="radio"
            name="effect"
            checked={appearance.effect === choice}
            disabled={!effectAllowed(choice, appearance.tileStyle)}
            onchange={() => look.choose({ effect: choice })}
          >
          <span>{EFFECT_LABELS[choice]}</span>
        </label>
      {/each}
    </div>
    {#if !effectAllowed('horizon', appearance.tileStyle)}
      <p class="mt-1.5 text-xs text-muted">Horizon is Panorama only.</p>
    {/if}
  </fieldset>
  <div>
    <label for="appearance-per-row" class="mb-1.5 block text-xs text-muted">Tiles per row</label>
    <input
      id="appearance-per-row"
      type="range"
      min={PER_ROW_CHOICES[0]}
      max={PER_ROW_CHOICES.at(-1)}
      step="1"
      value={appearance.perRow}
      oninput={(event) => choosePerRow(Number(event.currentTarget.value))}
      class="block w-full accent-accent"
    >
    <div class="flex justify-between px-1 text-xs text-muted" aria-hidden="true">
      {#each PER_ROW_CHOICES as choice (choice)}
        <span class={['w-2 text-center', choice === appearance.perRow && 'font-semibold text-fg']}>
          {choice}
        </span>
      {/each}
    </div>
  </div>
  <fieldset>
    <legend class="mb-1.5 text-xs text-muted">Titles</legend>
    <div class="segmented">
      {#each TITLE_CHOICES as choice (choice)}
        <label>
          <input
            type="radio"
            name="titles"
            checked={appearance.titles === choice}
            onchange={() => look.choose({ titles: choice })}
          >
          <span>{TITLE_LABELS[choice]}</span>
        </label>
      {/each}
    </div>
  </fieldset>
  <fieldset>
    <legend class="mb-1.5 text-xs text-muted">Page width</legend>
    <div class="segmented">
      {#each WIDTH_CHOICES as choice (choice)}
        <label>
          <input
            type="radio"
            name="width"
            checked={appearance.width === choice}
            onchange={() => look.choose({ width: choice })}
          >
          <span>{WIDTH_LABELS[choice]}</span>
        </label>
      {/each}
    </div>
  </fieldset>
</div>
