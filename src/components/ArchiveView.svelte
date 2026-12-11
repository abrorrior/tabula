<script lang="ts">
import { displayTitle, plural, shortDate } from '@/lib/model/display';
import type { Archive, ArchivedTile, Group } from '@/lib/model/types';
import { hostnameOf } from '@/lib/model/url';

interface Props {
  archive: Archive;
  groups: Group[];
  onRestoreGroup: (groupId: string) => void;
  onDeleteGroup: (groupId: string) => void;
  onRestoreTile: (tileId: string, groupId?: string) => void;
  onDeleteTile: (tileId: string) => void;
  onClose: () => void;
}

let {
  archive,
  groups,
  onRestoreGroup,
  onDeleteGroup,
  onRestoreTile,
  onDeleteTile,
  onClose,
}: Props = $props();

const archivedGroups = $derived([...archive.groups].sort((a, b) => b.archivedAt - a.archivedAt));
const tiles = $derived([...archive.tiles].sort((a, b) => b.archivedAt - a.archivedAt));
const empty = $derived(archive.tiles.length === 0 && archive.groups.length === 0);

const hasOrigin = (tile: ArchivedTile) => groups.some((g) => g.id === tile.groupId);
</script>

<section aria-label="Archive" class="mx-auto max-w-3xl">
  <div class="mb-6 flex items-center justify-between gap-4">
    <h2 class="text-xl font-semibold">Archive</h2>
    <button type="button" class="btn" onclick={onClose}>Back to tiles</button>
  </div>
  {#if empty}
    <p class="text-muted">
      Nothing archived. Archive a tile or a group to put it away without deleting it.
    </p>
  {/if}
  {#if archivedGroups.length > 0}
    <h3 class="mb-2 text-sm font-semibold text-muted">Groups</h3>
    <ul class="mb-8 divide-y divide-border rounded-xl bg-surface ring-1 ring-border">
      {#each archivedGroups as group (group.id)}
        <li class="flex items-center gap-3 px-4 py-3">
          <div class="min-w-0 flex-1">
            <span class="block truncate text-base font-medium">{group.name}</span>
            <span class="block truncate text-sm text-muted">
              {plural(group.tiles.length, 'tile')}
              · {shortDate(group.archivedAt)}
              {#if group.tiles.length > 0}
                · {group.tiles.map((tile) => displayTitle(tile)).join(', ')}
              {/if}
            </span>
          </div>
          <button
            type="button"
            class="btn"
            aria-label="Restore group {group.name}"
            onclick={() => onRestoreGroup(group.id)}
          >
            Restore
          </button>
          <button
            type="button"
            class="btn text-danger"
            aria-label="Delete group {group.name} forever"
            onclick={() => onDeleteGroup(group.id)}
          >
            Delete forever
          </button>
        </li>
      {/each}
    </ul>
  {/if}
  {#if tiles.length > 0}
    <h3 class="mb-2 text-sm font-semibold text-muted">Tiles</h3>
    <ul class="divide-y divide-border rounded-xl bg-surface ring-1 ring-border">
      {#each tiles as tile (tile.id)}
        <li class="flex items-center gap-3 px-4 py-3">
          <a href={tile.url} class="min-w-0 flex-1 hover:underline">
            <span class="block truncate text-base font-medium">{displayTitle(tile)}</span>
            <span class="block truncate text-sm text-muted">
              {hostnameOf(tile.url)}
              · from {tile.groupName} · {shortDate(tile.archivedAt)}
            </span>
          </a>
          {#if hasOrigin(tile)}
            <button
              type="button"
              class="btn"
              aria-label="Restore {displayTitle(tile)}"
              onclick={() => onRestoreTile(tile.id)}
            >
              Restore
            </button>
          {:else}
            <select
              class="field w-auto"
              aria-label="Restore {displayTitle(tile)} to"
              onchange={(event) => onRestoreTile(tile.id, event.currentTarget.value)}
            >
              <option value="" selected disabled>Restore to…</option>
              {#each groups as group (group.id)}
                <option value={group.id}>{group.name}</option>
              {/each}
            </select>
          {/if}
          <button
            type="button"
            class="btn text-danger"
            aria-label="Delete {displayTitle(tile)} forever"
            onclick={() => onDeleteTile(tile.id)}
          >
            Delete forever
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</section>
