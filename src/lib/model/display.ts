import { hostnameOf } from './url';

export function displayTitle(tile: { url: string; title: string }): string {
  return tile.title.trim() || hostnameOf(tile.url);
}

export function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? '' : 's'}`;
}

export function placeholderLetter(url: string): string {
  return hostnameOf(url).charAt(0).toUpperCase() || '?';
}

export function placeholderHue(url: string): number {
  const host = hostnameOf(url);
  let hash = 0x811c9dc5;
  for (let i = 0; i < host.length; i++) {
    hash ^= host.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0) % 360;
}

/** A day as "11 Dec", the same in every locale. */
export function shortDate(at: number): string {
  return new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}
