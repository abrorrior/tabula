import {
  archiveGroup,
  archiveTile,
  deleteArchivedGroup,
  deleteArchivedTile,
  restoreArchivedGroup,
  restoreArchivedTile,
} from '@/lib/model/archive';
import { displayTitle, plural } from '@/lib/model/display';
import { summarize } from '@/lib/model/import-export';
import {
  addGroup,
  addTile,
  findTile,
  moveGroup,
  moveTile,
  type RemovedGroup,
  removeGroup,
  removeTile,
  renameGroup,
  restoreGroup,
  restoreTile,
  type TileInput,
  type TileLocation,
  updateTile,
} from '@/lib/model/operations';
import type { Group, TabulaDocument } from '@/lib/model/types';
import {
  type LoadResult,
  loadDocument,
  loadUi,
  onDocumentChanged,
  saveDocument,
  saveUi,
} from '@/lib/storage/storage';

export type Undo =
  | { kind: 'tile'; removed: TileLocation; label: string }
  | { kind: 'group'; removed: RemovedGroup; label: string }
  | { kind: 'replace'; previous: TabulaDocument; groupId: string | null; label: string }
  /** Undo puts back the whole document as it was before the action. */
  | { kind: 'snapshot'; previous: TabulaDocument; groupId: string | null; label: string };

export class TabulaStore {
  status = $state<'loading' | 'ready' | 'invalid'>('loading');
  error = $state<string | null>(null);
  doc = $state.raw<TabulaDocument | null>(null);
  activeGroupId = $state<string | null>(null);
  notice = $state<string | null>(null);
  undo = $state.raw<Undo | null>(null);

  activeGroup: Group | null = $derived(
    this.doc?.groups.find((g) => g.id === this.activeGroupId) ?? this.doc?.groups[0] ?? null,
  );

  async init(): Promise<() => void> {
    let loaded = false;
    let pending: LoadResult | null = null;
    const unsubscribe = onDocumentChanged((next) => {
      if (loaded) this.apply(next, this.activeGroupId);
      else pending = next;
    });
    try {
      const [result, ui] = await Promise.all([loadDocument(), loadUi()]);
      this.apply(pending ?? result, ui.lastGroupId);
    } catch {
      this.status = 'invalid';
      this.error = 'Tabula could not read its saved data.';
    }
    loaded = true;
    return unsubscribe;
  }

  selectGroup(groupId: string): void {
    this.activeGroupId = groupId;
    void saveUi({ lastGroupId: groupId });
  }

  clearNotice(): void {
    this.notice = null;
  }

  showNotice(message: string): void {
    this.notice = message;
  }

  addTile(groupId: string, input: TileInput): Promise<boolean> {
    return this.commit(this.run((doc) => addTile(doc, groupId, input).doc));
  }

  updateTile(tileId: string, changes: TileInput & { groupId: string }): Promise<boolean> {
    return this.commit(this.run((doc) => updateTile(doc, tileId, changes)));
  }

  moveTile(tileId: string, toIndex: number): Promise<boolean> {
    return this.commit(this.run((doc) => moveTile(doc, tileId, toIndex)));
  }

  async deleteTile(tileId: string): Promise<void> {
    const result = this.run((doc) => removeTile(doc, tileId));
    if (!result || !(await this.commit(result.doc))) return;
    const { removed } = result;
    this.undo = { kind: 'tile', removed, label: `Deleted "${displayTitle(removed.tile)}"` };
  }

  async archiveTile(tileId: string): Promise<void> {
    const location = this.doc ? findTile(this.doc, tileId) : undefined;
    if (!location) return;
    await this.commitWithUndo(
      this.run((doc) => archiveTile(doc, tileId, Date.now())),
      `Archived "${displayTitle(location.tile)}"`,
    );
  }

  restoreArchivedTile(tileId: string, groupId?: string): Promise<boolean> {
    return this.commit(this.run((doc) => restoreArchivedTile(doc, tileId, groupId)));
  }

  async deleteArchivedTile(tileId: string): Promise<void> {
    const tile = this.doc?.archive.tiles.find((t) => t.id === tileId);
    if (!tile) return;
    await this.commitWithUndo(
      this.run((doc) => deleteArchivedTile(doc, tileId)),
      `Deleted "${displayTitle(tile)}" forever`,
    );
  }

  async undoLast(): Promise<void> {
    const undo = this.undo;
    if (!undo) return;
    this.undo = null;
    if (undo.kind === 'replace' || undo.kind === 'snapshot') {
      if (!(await this.commit(undo.previous))) return;
      const groups = undo.previous.groups;
      const shown = groups.some((g) => g.id === undo.groupId) ? undo.groupId : groups[0]?.id;
      if (shown) this.selectGroup(shown);
      return;
    }
    const doc = this.requireDoc();
    if (undo.kind === 'tile') {
      await this.commit(restoreTile(doc, undo.removed));
    } else if (await this.commit(restoreGroup(doc, undo.removed))) {
      this.selectGroup(undo.removed.group.id);
    }
  }

  dismissUndo(): void {
    this.undo = null;
  }

  async addGroup(name: string): Promise<void> {
    const result = this.run((doc) => addGroup(doc, name));
    if (result && (await this.commit(result.doc))) this.selectGroup(result.groupId);
  }

  renameGroup(groupId: string, name: string): Promise<boolean> {
    return this.commit(this.run((doc) => renameGroup(doc, groupId, name)));
  }

  moveGroup(groupId: string, toIndex: number): Promise<boolean> {
    return this.commit(this.run((doc) => moveGroup(doc, groupId, toIndex)));
  }

  async deleteGroup(groupId: string): Promise<void> {
    const result = this.run((doc) => removeGroup(doc, groupId));
    if (!result) return;
    const { doc, removed } = result;
    const previousActiveId = this.activeGroupId;
    const neighbour =
      previousActiveId === groupId
        ? doc.groups[Math.min(removed.index, doc.groups.length - 1)]
        : undefined;
    if (neighbour) this.activeGroupId = neighbour.id;
    if (!(await this.commit(doc))) {
      this.activeGroupId = previousActiveId;
      return;
    }
    if (neighbour) this.selectGroup(neighbour.id);
    const count = removed.group.tiles.length;
    const tiles = count > 0 ? ` and ${plural(count, 'tile')}` : '';
    this.undo = { kind: 'group', removed, label: `Deleted group "${removed.group.name}"${tiles}` };
  }

  async archiveGroup(groupId: string): Promise<void> {
    const before = this.doc;
    const group = before?.groups.find((g) => g.id === groupId);
    if (!before || !group) return;
    const next = this.run((doc) => archiveGroup(doc, groupId, Date.now()));
    if (!next) return;
    const index = before.groups.indexOf(group);
    const previousActiveId = this.activeGroupId;
    const neighbour =
      this.activeGroup?.id === groupId
        ? next.groups[Math.min(index, next.groups.length - 1)]
        : undefined;
    if (neighbour) this.activeGroupId = neighbour.id;
    const count = group.tiles.length;
    const tiles = count > 0 ? ` and ${plural(count, 'tile')}` : '';
    if (!(await this.commitWithUndo(next, `Archived group "${group.name}"${tiles}`, groupId))) {
      this.activeGroupId = previousActiveId;
      return;
    }
    if (neighbour) this.selectGroup(neighbour.id);
  }

  restoreArchivedGroup(groupId: string): Promise<boolean> {
    return this.commit(this.run((doc) => restoreArchivedGroup(doc, groupId)));
  }

  async deleteArchivedGroup(groupId: string): Promise<void> {
    const group = this.doc?.archive.groups.find((g) => g.id === groupId);
    if (!group) return;
    await this.commitWithUndo(
      this.run((doc) => deleteArchivedGroup(doc, groupId)),
      `Deleted group "${group.name}" forever`,
    );
  }

  async replaceDocument(doc: TabulaDocument): Promise<void> {
    // Unreadable data (the recovery panel) is not something to go back to.
    const previous = this.status === 'ready' ? this.doc : null;
    const groupId = this.activeGroupId;
    if (!(await this.commit(doc))) return;
    this.status = 'ready';
    this.error = null;
    const { groups, tiles } = summarize(doc);
    const label = `Replaced with ${plural(groups, 'group')} and ${plural(tiles, 'tile')}`;
    this.undo = previous ? { kind: 'replace', previous, groupId, label } : null;
    const first = doc.groups[0];
    if (first) this.selectGroup(first.id);
  }

  private apply(result: LoadResult, preferredGroupId: string | null): void {
    if (result.status === 'invalid') {
      this.status = 'invalid';
      this.error = result.error;
      return;
    }
    this.doc = result.doc;
    this.status = 'ready';
    this.error = null;
    const exists = result.doc.groups.some((g) => g.id === preferredGroupId);
    this.activeGroupId = exists ? preferredGroupId : (result.doc.groups[0]?.id ?? null);
  }

  private requireDoc(): TabulaDocument {
    if (!this.doc) throw new Error('Tabula data is not loaded');
    return this.doc;
  }

  private run<T>(operation: (doc: TabulaDocument) => T): T | false {
    try {
      return operation(this.requireDoc());
    } catch {
      this.notice = 'That item no longer exists.';
      return false;
    }
  }

  /** Undo reopens `groupId`, by default the group open now. */
  private async commitWithUndo(
    next: TabulaDocument | false,
    label: string,
    groupId = this.activeGroupId,
  ): Promise<boolean> {
    const previous = this.doc;
    if (!previous || !(await this.commit(next))) return false;
    this.undo = { kind: 'snapshot', previous, groupId, label };
    return true;
  }

  private async commit(next: TabulaDocument | false): Promise<boolean> {
    if (!next) return false;
    const previous = this.doc;
    this.doc = next;
    try {
      await saveDocument(next);
      return true;
    } catch {
      this.doc = previous;
      this.notice = 'Could not save your changes.';
      return false;
    }
  }
}
