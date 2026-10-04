import { type Appearance, DEFAULT_APPEARANCE, parseAppearance } from '@/lib/model/appearance';

export const APPEARANCE_KEY = 'tabula-appearance';

export function loadAppearance(): Appearance {
  try {
    return parseAppearance(localStorage.getItem(APPEARANCE_KEY));
  } catch {
    return DEFAULT_APPEARANCE;
  }
}

export function saveAppearance(appearance: Appearance): boolean {
  try {
    localStorage.setItem(APPEARANCE_KEY, JSON.stringify(appearance));
    return true;
  } catch {
    return false;
  }
}

export function onAppearanceChanged(listener: (appearance: Appearance) => void): () => void {
  const handler = (event: StorageEvent) => {
    if (event.key === APPEARANCE_KEY) listener(parseAppearance(event.newValue));
  };
  window.addEventListener('storage', handler);
  return () => window.removeEventListener('storage', handler);
}
