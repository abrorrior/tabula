import { describe, expect, it } from 'vitest';
import { hostnameOf, isHttpUrl, normalizeUrl } from '@/lib/model/url';

describe('isHttpUrl', () => {
  it.each([
    'https://github.com',
    'http://fast.com',
    'https://translate.google.com/?sl=en&tl=ru',
    'http://localhost:3000/x',
  ])('accepts %s', (value) => {
    expect(isHttpUrl(value)).toBe(true);
  });

  it.each([
    '',
    'github.com',
    'javascript:alert(1)',
    'data:text/html,hi',
    'ftp://example.com',
    'chrome://settings',
    ' https://github.com',
    'https://',
  ])('rejects %j', (value) => {
    expect(isHttpUrl(value)).toBe(false);
  });
});

describe('normalizeUrl', () => {
  it.each([
    ['github.com', 'https://github.com'],
    ['  github.com  ', 'https://github.com'],
    ['HTTPS://Example.com/Path', 'HTTPS://Example.com/Path'],
    ['http://fast.com', 'http://fast.com'],
    ['localhost:3000', 'https://localhost:3000'],
    ['translate.google.com/?sl=en&tl=ru', 'https://translate.google.com/?sl=en&tl=ru'],
    ['https://ru.wikipedia.org/wiki/Москва', 'https://ru.wikipedia.org/wiki/Москва'],
    ['yandex.ru/search/?text=погода', 'https://yandex.ru/search/?text=погода'],
    ['https://user@example.com', 'https://user@example.com'],
  ])('%j becomes %s', (input, expected) => {
    expect(normalizeUrl(input)).toBe(expected);
  });

  it.each([
    '',
    '   ',
    'javascript:alert(1)',
    'mailto:me@example.com',
    'ftp://example.com',
    'ftp://x.com',
    'chrome://settings',
    'not a url',
  ])('rejects %j', (input) => {
    expect(normalizeUrl(input)).toBeNull();
  });
});

describe('hostnameOf', () => {
  it('strips a leading www.', () => {
    expect(hostnameOf('https://www.github.com/x')).toBe('github.com');
  });

  it('keeps other subdomains', () => {
    expect(hostnameOf('https://music.yandex.com/')).toBe('music.yandex.com');
  });

  it('returns the input when it is not a URL', () => {
    expect(hostnameOf('not a url')).toBe('not a url');
  });
});
