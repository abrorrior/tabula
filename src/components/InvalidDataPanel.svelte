<script lang="ts">
let { message, onImport }: { message: string; onImport: () => void } = $props();
</script>

<section class="mx-auto mt-24 max-w-md rounded-2xl border border-border bg-surface p-8 text-center">
  <h1 class="text-lg font-semibold">Your Tabula data can't be read</h1>
  <p class="mt-2 text-sm text-muted">{message}</p>
  <p class="mt-2 text-sm text-muted">Nothing has been changed. You can restore a backup file.</p>
  <button type="button" class="btn-primary mt-6" onclick={onImport}>Import a backup</button>
</section>
