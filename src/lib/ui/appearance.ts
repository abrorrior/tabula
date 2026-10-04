import { type Appearance, runningEffect } from '@/lib/model/appearance';

export function applyAppearance(appearance: Appearance): void {
  const root = document.documentElement;
  root.dataset.tileStyle = appearance.tileStyle;
  root.dataset.perRow = String(appearance.perRow);
  root.dataset.titles = appearance.titles;
  root.dataset.width = appearance.width;
  root.dataset.effect = runningEffect(appearance);
}
