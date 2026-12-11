<script lang="ts">
import PanoramaWall from '@/components/PanoramaWall.svelte';
import TileView from '@/components/Tile.svelte';
import type { TileStyle } from '@/lib/model/appearance';
import { displayTitle } from '@/lib/model/display';
import type { SearchHit } from '@/lib/model/search';
import type { Tile } from '@/lib/model/types';
import { hostnameOf } from '@/lib/model/url';

interface Props {
  hits: SearchHit[];
  /** Matching archived tiles, listed under the active ones. */
  archiveHits: SearchHit[];
  query: string;
  tileStyle: TileStyle;
  perRow: number;
  onEdit: (tileId: string) => void;
  onRetake: (tileId: string) => void;
  onArchive: (tileId: string) => void;
  onDelete: (tileId: string) => void;
  imageFor: (tile: Tile) => string | null;
  problemFor: (tile: Tile) => string | null;
}

let {
  hits,
  archiveHits,
  query,
  tileStyle,
  perRow,
  onEdit,
  onRetake,
  onArchive,
  onDelete,
  imageFor,
  problemFor,
}: Props = $props();

const groupNames = $derived(new Map(hits.map((hit) => [hit.tile.id, hit.groupName])));
</script>

{#if hits.length > 0 && tileStyle === 'panorama'}
  <PanoramaWall
    label="Search results"
    switchKey="search"
    tiles={hits.map((hit) => hit.tile)}
    {perRow}
    {imageFor}
    {problemFor}
    {onEdit}
    {onRetake}
    {onArchive}
    {onDelete}
    groupOf={(id) => groupNames.get(id) ?? ''}
  />
{:else if hits.length > 0}
  <ul aria-label="Search results" class="tile-grid">
    {#each hits as hit (hit.tile.id)}
      <li>
        <TileView
          tile={hit.tile}
          image={imageFor(hit.tile)}
          problem={problemFor(hit.tile)}
          onEdit={() => onEdit(hit.tile.id)}
          onRetake={() => onRetake(hit.tile.id)}
          onArchive={() => onArchive(hit.tile.id)}
          onDelete={() => onDelete(hit.tile.id)}
        />
        <p data-testid="search-hit-group" class="truncate px-1 pt-2 text-xs text-muted">
          {hit.groupName}
        </p>
      </li>
    {/each}
  </ul>
{:else if archiveHits.length === 0}
  <p class="mt-6 text-center text-sm text-muted">No tiles match "{query}"</p>
{/if}
{#if archiveHits.length > 0}
  <section aria-label="In archive" class="mx-auto mt-10 max-w-3xl">
    <h2 class="mb-2 text-sm font-semibold text-muted">In archive</h2>
    <ul class="divide-y divide-border rounded-xl bg-surface ring-1 ring-border">
      {#each archiveHits as hit (hit.tile.id)}
        <li>
          <a href={hit.tile.url} class="block px-4 py-3 hover:underline">
            <span class="block truncate text-base font-medium">{displayTitle(hit.tile)}</span>
            <span class="block truncate text-sm text-muted">
              {hostnameOf(hit.tile.url)}
              · from {hit.groupName}
            </span>
          </a>
        </li>
      {/each}
    </ul>
  </section>
{/if}
