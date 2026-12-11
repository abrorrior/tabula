<script lang="ts">
import { tick } from 'svelte';
import { flip } from 'svelte/animate';
import { cubicOut } from 'svelte/easing';
import ConfirmDeleteGroup from '@/components/ConfirmDeleteGroup.svelte';
import type { Group } from '@/lib/model/types';
import type { Point } from '@/lib/ui/drag-order';
import { focusOnMount } from '@/lib/ui/focus';
import { LiveDrag } from '@/lib/ui/live-drag.svelte';
import { revealInBar, wheelSideways } from '@/lib/ui/side-scroll';

interface Props {
  groups: Group[];
  activeId: string | null;
  onSelect: (groupId: string) => void;
  onAdd: (name: string) => void;
  onRename: (groupId: string, name: string) => void;
  onDelete: (groupId: string) => void;
  onArchive: (groupId: string) => void;
  onMove: (groupId: string, toIndex: number) => void;
  dimmed?: boolean;
}

let {
  groups,
  activeId,
  dimmed = false,
  onSelect,
  onAdd,
  onRename,
  onDelete,
  onArchive,
  onMove,
}: Props = $props();

let renamingId = $state<string | null>(null);
let adding = $state(false);
let confirming = $state.raw<Group | null>(null);
let menu: HTMLDivElement;
let menuGroupId: string | null = null;
let tablist: HTMLDivElement;
let scroller: HTMLDivElement;
let revealed = false;

/** A tab's centre in the bar's content coordinates (its scroll offset included). */
function slotOf(element: Element): Point {
  const bar = scroller.getBoundingClientRect();
  const box = element.getBoundingClientRect();
  return {
    x: box.left + box.width / 2 - bar.left + scroller.scrollLeft,
    y: box.top + box.height / 2 - bar.top,
  };
}

/** How long a tab glides to its new place: not at all while held, or with reduced motion. */
function glide(groupId: string): number {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  return drag.isDragging(groupId) || reduce ? 0 : 250;
}

const drag = new LiveDrag({
  axis: 'x',
  scroller: () => scroller,
  slots: () => [...scroller.querySelectorAll(':scope > [data-group-id]')].map(slotOf),
  onMove: (id, toIndex) => onMove(id, toIndex),
});

const ids = $derived(groups.map((group) => group.id));
const byId = $derived(new Map(groups.map((group) => [group.id, group])));
const shown = $derived(drag.order(ids).flatMap((id) => byId.get(id) ?? []));

$effect(() => drag.sync(ids));
$effect(() => () => drag.cancel());

// Keeps the selected group in view after a switch, a move or an add; instantly on first load.
$effect(() => {
  if (activeId === null || groups.length === 0) return;
  const active = scroller.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
  if (active) revealInBar(scroller, active, revealed);
  revealed = true;
});

const tabField =
  'field-sizing-content min-w-16 shrink-0 max-w-72 rounded-full bg-pill-active px-4 py-1.5 text-sm font-medium text-fg outline-none inset-ring-2 inset-ring-accent';

type InputEvent = { currentTarget: HTMLInputElement };

function renameKey(groupId: string, event: KeyboardEvent & InputEvent): void {
  if (event.key === 'Escape') renamingId = null;
  if (event.key !== 'Enter') return;
  const value = event.currentTarget.value;
  if (value.trim() === '') return;
  renamingId = null;
  onRename(groupId, value);
}

function renameBlur(groupId: string, event: FocusEvent & InputEvent): void {
  if (renamingId !== groupId || !document.hasFocus()) return;
  renamingId = null;
  const value = event.currentTarget.value;
  if (value.trim() !== '') onRename(groupId, value);
}

function addKey(event: KeyboardEvent & InputEvent): void {
  if (event.key === 'Escape') adding = false;
  if (event.key !== 'Enter') return;
  const value = event.currentTarget.value;
  if (value.trim() === '') return;
  adding = false;
  onAdd(value);
}

function addBlur(event: FocusEvent & InputEvent): void {
  if (!adding || !document.hasFocus()) return;
  adding = false;
  const value = event.currentTarget.value;
  if (value.trim() !== '') onAdd(value);
}

async function focusActiveTab(): Promise<void> {
  await tick();
  tablist.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus();
}

function deleteAndFocus(groupId: string): void {
  onDelete(groupId);
  void focusActiveTab();
}

function archiveAndFocus(groupId: string): void {
  onArchive(groupId);
  void focusActiveTab();
}

function requestDelete(groupId: string): void {
  const group = groups.find((g) => g.id === groupId);
  if (group && group.tiles.length > 0) confirming = group;
  else deleteAndFocus(groupId);
}

function selectAndFocus(index: number): void {
  const group = groups[index];
  if (!group) return;
  onSelect(group.id);
  void focusActiveTab();
}

function moveAndFocus(groupId: string, toIndex: number): void {
  if (toIndex < 0 || toIndex >= groups.length) return;
  onMove(groupId, toIndex);
  void focusActiveTab();
}

function tabKey(groupId: string, index: number, event: KeyboardEvent): void {
  if (event.altKey || event.metaKey) return;
  const shortcut = `${event.ctrlKey ? 'Ctrl+' : ''}${event.shiftKey ? 'Shift+' : ''}${event.key}`;
  const last = groups.length - 1;
  switch (shortcut) {
    case 'ArrowLeft':
      selectAndFocus(index === 0 ? last : index - 1);
      break;
    case 'ArrowRight':
      selectAndFocus(index === last ? 0 : index + 1);
      break;
    case 'Home':
      selectAndFocus(0);
      break;
    case 'End':
      selectAndFocus(last);
      break;
    case 'Ctrl+Shift+ArrowLeft':
      moveAndFocus(groupId, index - 1);
      break;
    case 'Ctrl+Shift+ArrowRight':
      moveAndFocus(groupId, index + 1);
      break;
    case 'Delete':
      if (groups.length > 1) requestDelete(groupId);
      break;
    case 'ContextMenu':
    case 'Shift+F10': {
      const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
      openMenu(groupId, box.left, box.bottom);
      menu.querySelector('button')?.focus();
      break;
    }
    default:
      return;
  }
  event.preventDefault();
}

function openMenu(groupId: string, x: number, y: number): void {
  menuGroupId = groupId;
  menu.style.left = `${x}px`;
  menu.style.top = `${y}px`;
  menu.showPopover();
}

/** On Linux and macOS the menu event comes while the button is still down; opening then would
    let the release close the menu again as a click outside, so wait for the release. */
function rightClick(groupId: string, event: MouseEvent): void {
  event.preventDefault();
  const { clientX, clientY } = event;
  if (event.buttons === 0) openMenu(groupId, clientX, clientY);
  else
    window.addEventListener('pointerup', () => openMenu(groupId, clientX, clientY), { once: true });
}

function menuAction(action: (groupId: string) => void): void {
  menu.hidePopover();
  if (menuGroupId) action(menuGroupId);
}
</script>

<div
  bind:this={tablist}
  role="tablist"
  aria-label="Groups"
  class={[
  'flex max-w-full min-w-0 items-center gap-1 rounded-full bg-pill p-1 ring-1 ring-pill-ring backdrop-blur-lg transition-opacity',
  dimmed && 'opacity-50 focus-within:opacity-100 hover:opacity-100',
]}
>
  <div
    bind:this={scroller}
    role="presentation"
    data-testid="group-scroller"
    use:wheelSideways
    class="edge-fade -mx-1 -my-3 flex min-w-0 gap-1 overflow-x-auto px-1 py-3 [scrollbar-width:none]"
  >
    {#each shown as group (group.id)}
      <div
        role="presentation"
        data-group-id={group.id}
        animate:flip={{ duration: glide(group.id), easing: cubicOut }}
        class={['live-tab flex shrink-0 items-center rounded-full', drag.isDragging(group.id) && 'is-lifted']}
        style:translate={drag.isDragging(group.id) ? `${drag.offset.x}px 0` : undefined}
      >
        {#if renamingId === group.id}
          <input
            aria-label="Group name"
            class={tabField}
            value={group.name}
            use:focusOnMount
            onkeydown={(e) => renameKey(group.id, e)}
            onblur={(e) => renameBlur(group.id, e)}
          >
        {:else}
          <button
            type="button"
            role="tab"
            aria-selected={group.id === activeId}
            tabindex={group.id === activeId ? 0 : -1}
            {...drag.handlers(group.id, ids)}
            onclick={() => onSelect(group.id)}
            onkeydown={(e) => tabKey(group.id, ids.indexOf(group.id), e)}
            ondblclick={() => (renamingId = group.id)}
            oncontextmenu={(e) => rightClick(group.id, e)}
            class={[
  'rounded-full px-4 py-1.5 text-sm font-medium whitespace-nowrap transition',
  group.id === activeId || drag.isDragging(group.id)
    ? 'bg-pill-active text-fg'
    : 'text-muted hover:text-fg',
  drag.isDragging(group.id) ? 'shadow-md' : group.id === activeId && 'shadow-sm',
]}
          >
            {group.name}
          </button>
        {/if}
      </div>
    {/each}
    {#if adding}
      <input
        aria-label="New group name"
        placeholder="Group name"
        class={tabField}
        use:focusOnMount
        onkeydown={addKey}
        onblur={addBlur}
      >
    {/if}
  </div>
  {#if !adding}
    <button
      type="button"
      aria-label="Add group"
      onclick={() => (adding = true)}
      class="grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-pill-active hover:text-fg"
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
        <path d="M12 5v14M5 12h14" />
      </svg>
    </button>
  {/if}
</div>

<div bind:this={menu} id="group-menu" popover class="menu">
  <button type="button" class="menu-item" onclick={() => menuAction((id) => (renamingId = id))}>
    Rename
  </button>
  <button
    type="button"
    class="menu-item"
    disabled={groups.length <= 1}
    onclick={() => menuAction(archiveAndFocus)}
  >
    Archive
  </button>
  <button
    type="button"
    class="menu-item text-danger"
    disabled={groups.length <= 1}
    onclick={() => menuAction(requestDelete)}
  >
    Delete
  </button>
</div>

{#if confirming}
  <ConfirmDeleteGroup
    group={confirming}
    onConfirm={deleteAndFocus}
    onClose={() => (confirming = null)}
  />
{/if}
