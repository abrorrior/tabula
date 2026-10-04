<script lang="ts">
import { onMount } from 'svelte';
import { plural } from '@/lib/model/display';
import type { Group } from '@/lib/model/types';

interface Props {
  group: Group;
  onConfirm: (groupId: string) => void;
  onClose: () => void;
}

let { group, onConfirm, onClose }: Props = $props();

let dialog: HTMLDialogElement;

onMount(() => dialog.showModal());

/* Report closing right away on every path instead of waiting for the dialog's "close" event:
   that event arrives a moment later, and a Delete pressed in between would have its new
   dialog cleared by this old one. */
function cancel(): void {
  dialog.close();
  onClose();
}

/* Escape: close it ourselves first so focus returns to the tab before the dialog unmounts. */
function closeOnEscape(event: Event): void {
  event.preventDefault();
  cancel();
}

function confirm(): void {
  dialog.close();
  onConfirm(group.id);
  onClose();
}
</script>

<dialog
  bind:this={dialog}
  class="sheet"
  aria-labelledby="delete-group-title"
  oncancel={closeOnEscape}
>
  <h2 id="delete-group-title" class="text-lg font-semibold">
    Delete "{group.name}" and its {plural(group.tiles.length, 'tile')}?
  </h2>
  <div class="mt-6 flex justify-end gap-2">
    <button type="button" class="btn" onclick={cancel}>Cancel</button>
    <button type="button" class="btn-primary bg-danger" onclick={confirm}>Delete</button>
  </div>
</dialog>
