<script lang="ts">
import AppearancePanel from '@/components/AppearancePanel.svelte';
import ThemeSwitch from '@/components/ThemeSwitch.svelte';
import type { AppearanceStore } from '@/lib/state/appearance.svelte';

let {
  look,
  archiveCount,
  onOpenArchive,
  onAddScreenshots,
  onExportBackup,
  onExportBookmarks,
  onImport,
}: {
  look: AppearanceStore;
  archiveCount: number;
  onOpenArchive: () => void;
  onAddScreenshots: () => void;
  onExportBackup: () => void;
  onExportBookmarks: () => void;
  onImport: () => void;
} = $props();

let menu: HTMLDivElement;
let button: HTMLButtonElement;
let appearance: ReturnType<typeof AppearancePanel> | undefined = $state();

function run(action: () => void): void {
  menu.hidePopover();
  action();
}
</script>

<button
  bind:this={button}
  type="button"
  aria-label="Settings"
  popovertarget="settings-menu"
  style="anchor-name: --settings-anchor"
  class="round-button"
>
  <svg viewBox="0 0 24 24" class="size-5" fill="currentColor" aria-hidden="true">
    <circle cx="12" cy="5" r="1.8" />
    <circle cx="12" cy="12" r="1.8" />
    <circle cx="12" cy="19" r="1.8" />
  </svg>
</button>
<div
  bind:this={menu}
  id="settings-menu"
  popover
  class="menu"
  style="position-anchor: --settings-anchor; position-area: bottom span-left"
>
  <ThemeSwitch />
  <button type="button" class="menu-item" onclick={() => run(() => appearance?.open(button))}>
    Appearance
  </button>
  <button type="button" class="menu-item" onclick={() => run(onOpenArchive)}>
    Archive ({archiveCount})
  </button>
  <button type="button" class="menu-item" onclick={() => run(onAddScreenshots)}>
    Add missing screenshots
  </button>
  <button type="button" class="menu-item" onclick={() => run(onExportBackup)}>Export backup</button>
  <button type="button" class="menu-item" onclick={() => run(onExportBookmarks)}>
    Export bookmarks
  </button>
  <button type="button" class="menu-item" onclick={() => run(onImport)}>Import</button>
</div>
<AppearancePanel bind:this={appearance} {look} />
