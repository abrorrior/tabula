export type Theme = 'system' | 'light' | 'dark';

export const THEME_KEY = 'tabula-theme';

function toTheme(value: unknown): Theme {
  return value === 'light' || value === 'dark' ? value : 'system';
}

export function loadTheme(): Theme {
  try {
    return toTheme(localStorage.getItem(THEME_KEY));
  } catch {
    return 'system';
  }
}

export function saveTheme(theme: Theme): boolean {
  try {
    localStorage.setItem(THEME_KEY, theme);
    return true;
  } catch {
    return false;
  }
}

export function onThemeChanged(listener: (theme: Theme) => void): () => void {
  const handler = (event: StorageEvent) => {
    if (event.key === THEME_KEY) listener(toTheme(event.newValue));
  };
  window.addEventListener('storage', handler);
  return () => window.removeEventListener('storage', handler);
}
