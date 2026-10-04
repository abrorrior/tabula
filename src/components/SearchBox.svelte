<script lang="ts">
interface Props {
  query: string;
  onOpenFirst: () => void;
}

let { query = $bindable(), onOpenFirst }: Props = $props();

let input: HTMLInputElement;

function isEditable(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    (target instanceof HTMLElement && target.isContentEditable)
  );
}

function pageKey(event: KeyboardEvent): void {
  if (event.ctrlKey || event.altKey || event.metaKey) return;
  if (isEditable(event.target) || document.querySelector('dialog[open]')) return;
  if (event.key === 'Escape') {
    if (!document.querySelector(':popover-open')) query = '';
    return;
  }
  if (event.key !== '/' && !(event.code === 'Slash' && event.key === '.')) return;
  event.preventDefault();
  for (const menu of document.querySelectorAll<HTMLElement>(':popover-open')) menu.hidePopover();
  input.focus();
}

function boxKey(event: KeyboardEvent): void {
  if (event.isComposing) return;
  if (event.key === 'Enter') {
    event.preventDefault();
    onOpenFirst();
  } else if (event.key === 'Escape') {
    event.preventDefault();
    if (query !== '') query = '';
    else input.blur();
  }
}

function clear(): void {
  query = '';
  input.focus();
}
</script>

<svelte:document onkeydown={pageKey} />

<search class="relative">
  <svg
    viewBox="0 0 24 24"
    class="pointer-events-none absolute top-1/2 left-4 z-10 size-4 -translate-y-1/2 text-muted"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    aria-hidden="true"
  >
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </svg>
  <input
    bind:this={input}
    bind:value={query}
    type="text"
    aria-label="Search tiles"
    placeholder="Search tiles"
    autocomplete="off"
    spellcheck="false"
    onkeydown={boxKey}
    class="block w-full rounded-full bg-pill py-2.5 pr-12 pl-11 text-fg ring-1 ring-pill-ring backdrop-blur-lg outline-none placeholder:text-muted focus:bg-pill-active focus:ring-accent"
  >
  {#if query !== ''}
    <button
      type="button"
      aria-label="Clear search"
      onclick={clear}
      class="absolute top-1/2 right-2 grid size-8 -translate-y-1/2 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-fg"
    >
      <svg
        viewBox="0 0 24 24"
        class="size-4"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        aria-hidden="true"
      >
        <path d="M6 6l12 12M18 6 6 18" />
      </svg>
    </button>
  {:else}
    <kbd
      aria-hidden="true"
      class="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 rounded border border-border px-1.5 text-xs text-muted"
      >/</kbd
    >
  {/if}
</search>
