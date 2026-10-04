import { describe, expect, it } from 'vitest';
import { displayTitle, placeholderHue, placeholderLetter, plural } from '@/lib/model/display';

describe('displayTitle', () => {
  it('uses the title when present', () => {
    expect(displayTitle({ url: 'https://github.com', title: 'GitHub' })).toBe('GitHub');
  });

  it.each(['', '   '])('falls back to the hostname without www. for title %j', (title) => {
    expect(displayTitle({ url: 'https://www.youtube.com/watch', title })).toBe('youtube.com');
  });
});

describe('placeholderLetter', () => {
  it('is the uppercase first letter of the hostname without www.', () => {
    expect(placeholderLetter('https://www.github.com')).toBe('G');
    expect(placeholderLetter('https://music.yandex.com/')).toBe('M');
  });
});

describe('placeholderHue', () => {
  it('is stable for known hosts (FNV-1a of the hostname, mod 360)', () => {
    expect(placeholderHue('https://github.com')).toBe(41);
    expect(placeholderHue('https://gitlab.com')).toBe(9);
    expect(placeholderHue('https://google.com')).toBe(277);
  });

  it('ignores path and www.', () => {
    expect(placeholderHue('https://www.github.com/a/b')).toBe(placeholderHue('https://github.com'));
  });
});

describe('plural', () => {
  it('uses the singular only for exactly one', () => {
    expect(plural(1, 'tile')).toBe('1 tile');
    expect(plural(4, 'tile')).toBe('4 tiles');
    expect(plural(0, 'tile')).toBe('0 tiles');
  });
});
