<script module lang="ts">
export interface TileFormValues {
  url: string;
  title: string;
  groupId: string;
}
</script>

<script lang="ts">
import { onMount } from 'svelte';
import type { Group } from '@/lib/model/types';
import { normalizeUrl } from '@/lib/model/url';

interface Props {
  mode: 'add' | 'edit';
  groups: Group[];
  initial: TileFormValues;
  onSave: (values: TileFormValues) => void;
  onDelete?: () => void;
  onClose: () => void;
}

let { mode, groups, initial, onSave, onDelete, onClose }: Props = $props();

let dialog: HTMLDialogElement;
let error = $state<string | null>(null);

onMount(() => dialog.showModal());

function submit(event: SubmitEvent & { currentTarget: HTMLFormElement }): void {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  const url = normalizeUrl(String(data.get('url') ?? ''));
  if (!url) {
    error = 'Enter a web address, like github.com';
    return;
  }
  onSave({
    url,
    title: String(data.get('title') ?? ''),
    groupId: String(data.get('groupId') ?? initial.groupId),
  });
}
</script>

<dialog bind:this={dialog} class="sheet" aria-labelledby="tile-form-title" onclose={onClose}>
  <form onsubmit={submit} class="space-y-4">
    <h2 id="tile-form-title" class="text-lg font-semibold">
      {mode === 'add' ? 'Add tile' : 'Edit tile'}
    </h2>
    <label class="block text-sm">
      Web address
      <input name="url" class="field" value={initial.url} autocomplete="off" spellcheck="false">
    </label>
    {#if error}
      <p role="alert" class="text-sm text-danger">{error}</p>
    {/if}
    <label class="block text-sm">
      Title (optional)
      <input name="title" class="field" value={initial.title} autocomplete="off">
    </label>
    {#if mode === 'edit'}
      <label class="block text-sm">
        Group
        <select name="groupId" aria-label="Group" class="field">
          {#each groups as group (group.id)}
            <option value={group.id} selected={group.id === initial.groupId}>{group.name}</option>
          {/each}
        </select>
      </label>
    {/if}
    <div class="flex items-center gap-2 pt-2">
      {#if mode === 'edit' && onDelete}
        <button type="button" class="btn text-danger" onclick={onDelete}>Delete</button>
      {/if}
      <div class="ml-auto flex gap-2">
        <button type="button" class="btn" onclick={() => dialog.close()}>Cancel</button>
        <button type="submit" class="btn-primary">Save</button>
      </div>
    </div>
  </form>
</dialog>
