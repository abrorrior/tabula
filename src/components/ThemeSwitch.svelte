<script lang="ts">
import { onMount } from 'svelte';
import { loadTheme, onThemeChanged, saveTheme, type Theme } from '@/lib/storage/theme';
import { applyTheme } from '@/lib/ui/theme';

const options: { value: Theme; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

let theme = $state<Theme>(loadTheme());

onMount(() =>
  onThemeChanged((next) => {
    theme = next;
    applyTheme(next);
  }),
);

function choose(next: Theme): void {
  theme = next;
  applyTheme(next);
  saveTheme(next);
}
</script>

<fieldset aria-label="Theme" class="mb-1 flex gap-0.5 rounded-lg bg-surface-2 p-0.5">
  {#each options as option (option.value)}
    <button
      type="button"
      aria-label={option.label}
      title={option.label}
      aria-pressed={option.value === theme}
      onclick={() => choose(option.value)}
      class={[
  'grid h-8 flex-1 place-items-center rounded-md transition',
  option.value === theme ? 'bg-surface text-fg shadow-sm' : 'text-muted hover:text-fg',
]}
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
        {#if option.value === 'light'}
          <circle cx="12" cy="12" r="4" />
          <path
            d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"
          />
        {:else if option.value === 'dark'}
          <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z" />
        {:else}
          <rect x="3" y="4" width="18" height="12" rx="2" />
          <path d="M8 20h8M12 16v4" />
        {/if}
      </svg>
    </button>
  {/each}
</fieldset>
