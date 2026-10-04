import type { Theme } from '@/lib/storage/theme';

export function applyTheme(theme: Theme): void {
  const pause = document.createElement('style');
  pause.textContent = '*, *::before, *::after { transition: none !important; }';
  document.head.append(pause);
  if (theme === 'system') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;
  getComputedStyle(document.body).backgroundColor;
  requestAnimationFrame(() => requestAnimationFrame(() => pause.remove()));
}
