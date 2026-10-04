<script lang="ts">
import { untrack } from 'svelte';

interface Props {
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  onDismiss: () => void;
  duration?: number | null;
}

let { message, actionLabel, onAction, onDismiss, duration = 6000 }: Props = $props();

let hovered = $state(false);
let focused = $state(false);
let hidden = $state(document.hidden);
let remaining = untrack(() => duration ?? 0);

$effect(() => {
  if (duration === null || hovered || focused || hidden) return;
  const started = Date.now();
  const timer = setTimeout(() => onDismiss(), remaining);
  return () => {
    clearTimeout(timer);
    remaining -= Date.now() - started;
  };
});
</script>

<svelte:document onvisibilitychange={() => (hidden = document.hidden)} />

<div
  role="status"
  class="pointer-events-auto flex items-center gap-4 rounded-xl bg-fg px-4 py-3 text-sm text-bg shadow-lg"
  onpointerenter={() => (hovered = true)}
  onpointerleave={() => (hovered = false)}
  onfocusin={() => (focused = true)}
  onfocusout={() => (focused = false)}
>
  <span>{message}</span>
  {#if actionLabel && onAction}
    <button type="button" class="font-semibold underline underline-offset-2" onclick={onAction}>
      {actionLabel}
    </button>
  {/if}
</div>
