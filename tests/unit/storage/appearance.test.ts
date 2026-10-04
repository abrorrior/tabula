import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_APPEARANCE } from '@/lib/model/appearance';
import {
  APPEARANCE_KEY,
  loadAppearance,
  onAppearanceChanged,
  saveAppearance,
} from '@/lib/storage/appearance';

function memoryStorage(): Storage {
  const items = new Map<string, string>();
  return {
    get length() {
      return items.size;
    },
    clear: () => items.clear(),
    getItem: (key) => items.get(key) ?? null,
    key: (index) => [...items.keys()][index] ?? null,
    removeItem: (key) => void items.delete(key),
    setItem: (key, value) => void items.set(key, value),
  };
}

const throwing = {
  getItem: () => {
    throw new Error('blocked');
  },
  setItem: () => {
    throw new Error('blocked');
  },
} as unknown as Storage;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('appearance storage', () => {
  it('saves and loads the choices', () => {
    vi.stubGlobal('localStorage', memoryStorage());
    expect(loadAppearance()).toEqual(DEFAULT_APPEARANCE);
    const choice = {
      tileStyle: 'panorama',
      perRow: 4,
      titles: 'hover',
      width: 'normal',
      effect: 'magnet',
    } as const;
    expect(saveAppearance(choice)).toBe(true);
    expect(localStorage.getItem(APPEARANCE_KEY)).toBe(JSON.stringify(choice));
    expect(loadAppearance()).toEqual(choice);
  });

  it('survives blocked storage', () => {
    vi.stubGlobal('localStorage', throwing);
    expect(loadAppearance()).toEqual(DEFAULT_APPEARANCE);
    expect(saveAppearance(DEFAULT_APPEARANCE)).toBe(false);
  });

  it('reports changes made in other tabs', () => {
    const target = new EventTarget();
    vi.stubGlobal('window', target);
    const listener = vi.fn();
    const stop = onAppearanceChanged(listener);
    const event = (key: string, newValue: string | null) =>
      Object.assign(new Event('storage'), { key, newValue });
    target.dispatchEvent(event('tabula-theme', 'dark'));
    expect(listener).not.toHaveBeenCalled();
    target.dispatchEvent(event(APPEARANCE_KEY, '{"perRow":6}'));
    expect(listener).toHaveBeenCalledWith({ ...DEFAULT_APPEARANCE, perRow: 6 });
    stop();
    target.dispatchEvent(event(APPEARANCE_KEY, '{"perRow":5}'));
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
