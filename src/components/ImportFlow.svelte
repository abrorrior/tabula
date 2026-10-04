<script lang="ts">
import { plural } from '@/lib/model/display';
import { type ImportFile, parseImportFile, summarize } from '@/lib/model/import-export';
import type { TabulaDocument } from '@/lib/model/types';

let { onReplace }: { onReplace: (doc: TabulaDocument) => void } = $props();

let input: HTMLInputElement;
let dialog: HTMLDialogElement;
let pending = $state.raw<(ImportFile & { groups: number; tiles: number }) | null>(null);
let error = $state<string | null>(null);

export function open(): void {
  input.click();
}

async function onFileChosen(): Promise<void> {
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  const result = parseImportFile(await file.text());
  if (result.ok) {
    pending = { ...result.value, ...summarize(result.value.doc) };
    error = null;
  } else {
    pending = null;
    error = result.error;
  }
  dialog.showModal();
}

function replace(): void {
  const doc = pending?.doc;
  dialog.close();
  if (doc) onReplace(doc);
}

function reset(): void {
  pending = null;
  error = null;
}
</script>

<input
  bind:this={input}
  data-testid="import-input"
  type="file"
  accept=".json,.html,.htm,application/json,text/html"
  class="hidden"
  onchange={onFileChosen}
>

<dialog bind:this={dialog} class="sheet" aria-labelledby="import-title" onclose={reset}>
  {#if error}
    <h2 id="import-title" class="text-lg font-semibold">Can't import this file</h2>
    <p role="alert" class="mt-2 text-sm text-muted">{error}</p>
    <div class="mt-6 flex justify-end">
      <button type="button" class="btn-primary" onclick={() => dialog.close()}>OK</button>
    </div>
  {:else if pending}
    <h2 id="import-title" class="text-lg font-semibold">Replace your setup?</h2>
    <p class="mt-2 text-sm text-muted">
      {#if pending.kind === 'backup'}
        This backup has {plural(pending.groups, 'group')} and {plural(pending.tiles, 'tile')}.
      {:else}
        This bookmarks file has {plural(pending.groups, 'folder')} with
        {plural(pending.tiles, 'link')}.
      {/if}
      Your current groups and tiles will be replaced.
    </p>
    {#if pending.kind === 'bookmarks' && pending.skipped > 0}
      <p class="mt-2 text-sm text-muted">
        {plural(pending.skipped, 'bookmark')}
        can't be opened from a tile and will be skipped.
      </p>
    {/if}
    <div class="mt-6 flex justify-end gap-2">
      <button type="button" class="btn" onclick={() => dialog.close()}>Cancel</button>
      <button type="button" class="btn-primary" onclick={replace}>Replace</button>
    </div>
  {/if}
</dialog>
