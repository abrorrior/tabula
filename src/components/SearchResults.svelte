<script lang="ts">
import PanoramaWall from '@/components/PanoramaWall.svelte';
import TileView from '@/components/Tile.svelte';
import type { TileStyle } from '@/lib/model/appearance';
import type { SearchHit } from '@/lib/model/search';
import type { Tile } from '@/lib/model/types';

interface Props {
  hits: SearchHit[];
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
{:else}
  <p class="mt-6 text-center text-sm text-muted">No tiles match "{query}"</p>
{/if}
