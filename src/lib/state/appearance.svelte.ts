import type { Appearance } from '@/lib/model/appearance';
import { loadAppearance, onAppearanceChanged, saveAppearance } from '@/lib/storage/appearance';
import { applyAppearance } from '@/lib/ui/appearance';

/** The appearance choices, shared by the Appearance panel and the page. */
export class AppearanceStore {
  current = $state<Appearance>(loadAppearance());

  /** Applies the stored choices and follows changes made on other New Tab pages. */
  init(): () => void {
    applyAppearance(this.current);
    return onAppearanceChanged((next) => {
      this.current = next;
      applyAppearance(next);
    });
  }

  /** Applies a change here at once and saves it, so other open pages follow. */
  choose(change: Partial<Appearance>): void {
    this.current = { ...this.current, ...change };
    applyAppearance(this.current);
    saveAppearance(this.current);
  }
}
