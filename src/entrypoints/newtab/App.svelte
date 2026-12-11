<script lang="ts">
import { onMount, tick } from 'svelte';
import ArchiveView from '@/components/ArchiveView.svelte';
import BackgroundEffect from '@/components/BackgroundEffect.svelte';
import GroupTabs from '@/components/GroupTabs.svelte';
import ImportFlow from '@/components/ImportFlow.svelte';
import InvalidDataPanel from '@/components/InvalidDataPanel.svelte';
import PanoramaWall from '@/components/PanoramaWall.svelte';
import SearchBox from '@/components/SearchBox.svelte';
import SearchResults from '@/components/SearchResults.svelte';
import SettingsMenu from '@/components/SettingsMenu.svelte';
import TileForm, { type TileFormValues } from '@/components/TileForm.svelte';
import TileGrid from '@/components/TileGrid.svelte';
import Toast from '@/components/Toast.svelte';
import {
  addMissingScreenshots,
  requestCaptureAccess,
  retakeScreenshot,
  stopScreenshots,
} from '@/lib/capture/messages';
import { runningEffect } from '@/lib/model/appearance';
import { archiveCount } from '@/lib/model/archive';
import { bookmarksFileName, toBookmarksHtml } from '@/lib/model/bookmarks';
import { exportFileName, toExportJson } from '@/lib/model/import-export';
import { findTile } from '@/lib/model/operations';
import { progressLabel } from '@/lib/model/screenshots';
import { searchArchive, searchTiles } from '@/lib/model/search';
import type { TabulaDocument } from '@/lib/model/types';
import { AppearanceStore } from '@/lib/state/appearance.svelte';
import { ScreenshotStore } from '@/lib/state/screenshots.svelte';
import { TabulaStore } from '@/lib/state/tabula.svelte';
import { downloadText } from '@/lib/ui/download';
import { focusNeighbour, neighbourOf } from '@/lib/ui/focus';

type FormState =
  | { mode: 'add'; initial: TileFormValues }
  | { mode: 'edit'; tileId: string; initial: TileFormValues };

const store = new TabulaStore();
const look = new AppearanceStore();
let form = $state.raw<FormState | null>(null);
/** What had focus when the tile form opened: the tile's ✎ button, or "+". */
let opener: Element | null = null;
let importFlow: ReturnType<typeof ImportFlow> | undefined = $state();
let query = $state('');
let showingArchive = $state(false);
const hits = $derived(store.doc ? searchTiles(store.doc, query) : []);
const archiveHits = $derived(store.doc ? searchArchive(store.doc, query) : []);

function openFirstHit(): void {
  const first = hits[0];
  if (first) location.assign(first.tile.url);
}

const searching = $derived(query.trim() !== '');

const NO_ACCESS = 'Screenshots need access to websites. Nothing was captured.';
const shots = new ScreenshotStore((message) => store.showNotice(message));
let shotsReady = $state(false);
const visibleTiles = $derived(
  searching ? hits.map((hit) => hit.tile) : (store.activeGroup?.tiles ?? []),
);

$effect(() => {
  if (store.status !== 'ready') return;
  const ids = visibleTiles.map((tile) => tile.id);
  void shots.load(ids).finally(() => {
    shotsReady = true;
  });
});

async function addScreenshots(): Promise<void> {
  if (!(await requestCaptureAccess())) {
    store.showNotice(NO_ACCESS);
    return;
  }
  if ((await addMissingScreenshots()) === 'nothing') {
    store.showNotice('All tiles already have screenshots.');
  }
}

async function retake(tileId: string): Promise<void> {
  if (!(await requestCaptureAccess())) {
    store.showNotice(NO_ACCESS);
    return;
  }
  await retakeScreenshot(tileId);
}

function selectGroup(groupId: string): void {
  query = '';
  showingArchive = false;
  store.selectGroup(groupId);
}

onMount(() => {
  const stopLook = look.init();
  let stop: (() => void) | undefined;
  const stopShots = shots.init();
  void store.init().then((unsubscribe) => {
    stop = unsubscribe;
  });
  return () => {
    stop?.();
    stopShots();
    stopLook();
  };
});

function openAddForm(): void {
  const groupId = store.activeGroup?.id;
  if (!groupId) return;
  opener = document.activeElement;
  form = { mode: 'add', initial: { url: '', title: '', groupId } };
}

function openEditForm(tileId: string): void {
  const location = store.doc ? findTile(store.doc, tileId) : undefined;
  if (!location) return;
  const { tile, groupId } = location;
  opener = document.activeElement;
  form = { mode: 'edit', tileId, initial: { url: tile.url, title: tile.title, groupId } };
}

async function saveForm(values: TileFormValues): Promise<void> {
  const current = form;
  form = null;
  if (!current) return;
  // Focus can leave the form only once it is gone; the tile's neighbour is found while it is
  // there, for when the save moves the tile out of view.
  await tick();
  const back = opener;
  const neighbour = back ? neighbourOf(back) : null;
  if (current.mode === 'add') {
    await store.addTile(values.groupId, { url: values.url, title: values.title });
  } else {
    await store.updateTile(current.tileId, values);
  }
  await tick();
  if (back instanceof HTMLElement && back.isConnected) back.focus();
  else neighbour?.focus();
}

async function deleteFromForm(): Promise<void> {
  const current = form;
  form = null;
  // Once the form is gone (it blocks focus outside it while open), hand focus to the tile's
  // neighbour while the tile is still there: closing the form would put it on the deleted tile.
  await tick();
  if (opener) focusNeighbour(opener);
  if (current?.mode === 'edit') await store.deleteTile(current.tileId);
}

function exportBackup(): void {
  if (!store.doc) return;
  const now = new Date();
  downloadText(exportFileName(now), toExportJson(store.doc, now), 'application/json');
}

function exportBookmarks(): void {
  if (!store.doc) return;
  const now = new Date();
  downloadText(bookmarksFileName(now), toBookmarksHtml(store.doc, now), 'text/html');
}

function startImport(): void {
  importFlow?.open();
}

function replaceDocument(doc: TabulaDocument): Promise<void> {
  query = '';
  return store.replaceDocument(doc);
}
</script>

<div
  data-status={store.status === 'ready' && !shotsReady ? 'loading' : store.status}
  class="min-h-screen"
>
  <BackgroundEffect running={runningEffect(look.current)} />
  {#if store.status === 'ready' && store.doc && shotsReady}
    <header class="page flex items-center gap-3 pt-8">
      <div class="me-5 flex min-w-1/2 flex-1">
        <GroupTabs
          groups={store.doc.groups}
          activeId={store.activeGroup?.id ?? null}
          dimmed={searching || showingArchive}
          onSelect={selectGroup}
          onAdd={(name) => store.addGroup(name)}
          onRename={(id, name) => store.renameGroup(id, name)}
          onDelete={(id) => store.deleteGroup(id)}
          onArchive={(id) => store.archiveGroup(id)}
          onMove={(id, index) => store.moveGroup(id, index)}
        />
      </div>
      <div class="w-72 min-w-40">
        <SearchBox bind:query onOpenFirst={openFirstHit} />
      </div>
      <SettingsMenu
        {look}
        archiveCount={archiveCount(store.doc)}
        onOpenArchive={() => (showingArchive = true)}
        onAddScreenshots={addScreenshots}
        onExportBackup={exportBackup}
        onExportBookmarks={exportBookmarks}
        onImport={startImport}
      />
    </header>
    <main class="page py-10">
      {#if searching}
        <SearchResults
          {hits}
          {archiveHits}
          query={query.trim()}
          tileStyle={look.current.tileStyle}
          perRow={look.current.perRow}
          imageFor={(tile) => shots.imageFor(tile)}
          problemFor={(tile) => shots.problemFor(tile)}
          onEdit={openEditForm}
          onRetake={retake}
          onArchive={(id) => store.archiveTile(id)}
          onDelete={(id) => store.deleteTile(id)}
        />
      {:else if showingArchive}
        <ArchiveView
          archive={store.doc.archive}
          groups={store.doc.groups}
          onRestoreGroup={(id) => store.restoreArchivedGroup(id)}
          onDeleteGroup={(id) => store.deleteArchivedGroup(id)}
          onRestoreTile={(id, groupId) => store.restoreArchivedTile(id, groupId)}
          onDeleteTile={(id) => store.deleteArchivedTile(id)}
          onClose={() => (showingArchive = false)}
        />
      {:else if store.activeGroup}
        {#if look.current.tileStyle === 'panorama'}
          <PanoramaWall
            label="Tiles"
            tiles={store.activeGroup.tiles}
            perRow={look.current.perRow}
            switchKey={store.activeGroup.id}
            onAdd={openAddForm}
            onEdit={openEditForm}
            onRetake={retake}
            onArchive={(id) => store.archiveTile(id)}
            onDelete={(id) => store.deleteTile(id)}
            onMove={(id, index) => store.moveTile(id, index)}
            imageFor={(tile) => shots.imageFor(tile)}
            problemFor={(tile) => shots.problemFor(tile)}
          />
        {:else}
          <TileGrid
            group={store.activeGroup}
            onAdd={openAddForm}
            onEdit={openEditForm}
            onRetake={retake}
            onArchive={(id) => store.archiveTile(id)}
            onDelete={(id) => store.deleteTile(id)}
            imageFor={(tile) => shots.imageFor(tile)}
            problemFor={(tile) => shots.problemFor(tile)}
            onMove={(id, index) => store.moveTile(id, index)}
          />
        {/if}
      {/if}
    </main>
    {#if form}
      {#key form}
        <TileForm
          mode={form.mode}
          groups={store.doc.groups}
          initial={form.initial}
          onSave={saveForm}
          onDelete={form.mode === 'edit' ? deleteFromForm : undefined}
          onClose={() => (form = null)}
        />
      {/key}
    {/if}
  {/if}
  {#if store.status === 'invalid'}
    <InvalidDataPanel message={store.error ?? ''} onImport={startImport} />
  {/if}
  <ImportFlow bind:this={importFlow} onReplace={replaceDocument} />
  <div class="pointer-events-none fixed inset-x-0 bottom-6 flex flex-col items-center gap-2">
    {#if shots.run}
      <Toast
        message={progressLabel(shots.run)}
        actionLabel="Stop"
        duration={null}
        onAction={() => void stopScreenshots()}
        onDismiss={() => {}}
      />
    {/if}
    {#if store.notice}
      {#key store.notice}
        <Toast message={store.notice} onDismiss={() => store.clearNotice()} />
      {/key}
    {/if}
    {#if store.undo}
      {#key store.undo}
        <Toast
          message={store.undo.label}
          actionLabel="Undo"
          duration={10_000}
          onAction={() => store.undoLast()}
          onDismiss={() => store.dismissUndo()}
        />
      {/key}
    {/if}
  </div>
</div>
