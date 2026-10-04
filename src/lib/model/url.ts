const HTTP_PROTOCOLS = new Set(['http:', 'https:']);
const HAS_SCHEME = /^[a-z][a-z0-9+.-]*:\/\//i;
const HAS_HTTP_SCHEME = /^https?:\/\//i;

function parse(value: string): URL | null {
  try {
    return new URL(value);
  } catch {
    return null;
  }
}

export function isHttpUrl(value: string): boolean {
  if (value === '' || value.trim() !== value) return false;
  const url = parse(value);
  return url !== null && HTTP_PROTOCOLS.has(url.protocol) && url.hostname !== '';
}

export function normalizeUrl(input: string): string | null {
  const trimmed = input.trim();
  if (trimmed === '') return null;
  const explicit = HAS_HTTP_SCHEME.test(trimmed);
  if (HAS_SCHEME.test(trimmed) && !explicit) return null;
  const candidate = explicit ? trimmed : `https://${trimmed}`;
  if (!isHttpUrl(candidate)) return null;
  const url = parse(candidate);
  if (!explicit && (url?.username || url?.password)) return null;
  return candidate;
}

export function hostnameOf(url: string): string {
  const parsed = parse(url);
  return parsed ? parsed.hostname.replace(/^www\./, '') : url;
}
