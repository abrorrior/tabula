import { readFileSync } from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import {
  type BrowserContext,
  test as base,
  chromium,
  type Locator,
  type Page,
} from '@playwright/test';

const extensionPath = path.resolve('.output/chrome-mv3');

export const samplePath = path.resolve('tests/fixtures/sample-backup.json');
export const sample: unknown = JSON.parse(readFileSync(samplePath, 'utf8'));

type ExtensionGlobal = {
  chrome: {
    storage: {
      local: {
        get(key: string): Promise<Record<string, unknown>>;
        set(items: Record<string, unknown>): Promise<void>;
      };
      session: { get(key: string): Promise<Record<string, unknown>> };
    };
    runtime: { sendMessage(message: unknown): Promise<unknown> };
    windows: { getAll(): Promise<unknown[]> };
  };
};

export async function waitReady(page: Page): Promise<void> {
  await page.locator('[data-status="ready"], [data-status="invalid"]').waitFor();
}

/** Stores appearance choices the way the panel does, then reloads. */
export async function setAppearance(page: Page, value: object): Promise<void> {
  await page.evaluate((v) => localStorage.setItem('tabula-appearance', JSON.stringify(v)), value);
  await page.reload();
  await waitReady(page);
}

export async function openNewTab(context: BrowserContext): Promise<Page> {
  const page = await context.newPage();
  await page.goto('chrome://newtab/');
  await waitReady(page);
  return page;
}

export async function seed(page: Page, data: unknown): Promise<void> {
  await page.evaluate(async (value) => {
    await (globalThis as unknown as ExtensionGlobal).chrome.storage.local.set({ data: value });
  }, data);
  await page.reload();
  await waitReady(page);
}

export async function readStorage(page: Page, key: 'data' | 'ui'): Promise<unknown> {
  return page.evaluate(
    async (k) => (await (globalThis as unknown as ExtensionGlobal).chrome.storage.local.get(k))[k],
    key,
  );
}

/** Writes the document the way another tab would: no reload. */
export async function writeData(page: Page, data: unknown): Promise<void> {
  await page.evaluate(async (value) => {
    await (globalThis as unknown as ExtensionGlobal).chrome.storage.local.set({ data: value });
  }, data);
}

/** Presses the mouse on the centre of `from`, glides to the centre of `to` in small steps,
    and releases unless `release` is false. */
export async function dragWithMouse(
  page: Page,
  from: Locator,
  to: Locator,
  options: { release?: boolean } = {},
): Promise<void> {
  const a = await from.boundingBox();
  const b = await to.boundingBox();
  if (!a || !b) throw new Error('drag source or target is not visible');
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 12 });
  if (options.release !== false) await page.mouse.up();
}

/** Records every click that reaches a link (and stops the navigation) from now on. */
export async function watchLinkClicks(page: Page): Promise<void> {
  await page.evaluate(() => {
    const log: string[] = [];
    (globalThis as unknown as { linkClicks: string[] }).linkClicks = log;
    document.addEventListener('click', (event) => {
      const link = event.target instanceof Element ? event.target.closest('a') : null;
      if (!link) return;
      log.push(link.getAttribute('href') ?? '');
      event.preventDefault();
    });
  });
}

export async function linkClicks(page: Page): Promise<string[]> {
  return page.evaluate(() => (globalThis as unknown as { linkClicks: string[] }).linkClicks);
}

/** Right-clicks a group tab (the selected one when no name is given) to open its menu. */
export async function openGroupMenu(page: Page, name?: string): Promise<void> {
  const tab = name
    ? page.getByRole('tab', { name, exact: true })
    : page.getByRole('tab', { selected: true });
  await tab.click({ button: 'right' });
}

export const DEAD_URL = 'http://127.0.0.1:1/';

export interface TestSite {
  url(path: string): string;
  setColor(path: string, color: string): void;
}

export function docWith(tiles: Array<{ id: string; url: string; title: string }>): unknown {
  return { format: 'tabula', version: 1, groups: [{ id: 'g1', name: 'Main', tiles }] };
}

export async function readSession(page: Page, key: string): Promise<unknown> {
  return page.evaluate(
    async (k) =>
      (await (globalThis as unknown as ExtensionGlobal).chrome.storage.session.get(k))[k],
    key,
  );
}

export async function windowCount(page: Page): Promise<number> {
  return page.evaluate(
    async () => (await (globalThis as unknown as ExtensionGlobal).chrome.windows.getAll()).length,
  );
}

/** Center pixel of a tile's stored screenshot as [r, g, b], or null when it has none. */
export async function shotColor(page: Page, tileId: string): Promise<number[] | null> {
  return page.evaluate(async (key) => {
    const stored = await (globalThis as unknown as ExtensionGlobal).chrome.storage.local.get(key);
    const shot = stored[key] as { image: string } | undefined;
    if (!shot) return null;
    const image = new Image();
    image.src = shot.image;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    const context = canvas.getContext('2d') as CanvasRenderingContext2D;
    context.drawImage(image, 240, 150, 1, 1, 0, 0, 1, 1);
    return [...context.getImageData(0, 0, 1, 1).data].slice(0, 3);
  }, `shot:${tileId}`);
}

export const test = base.extend<{
  /** Show classic scrollbars, which take up width, as on the owner's Linux desktop. */
  scrollbars: boolean;
  context: BrowserContext;
  newTab: Page;
  site: TestSite;
}>({
  scrollbars: [false, { option: true }],
  context: async ({ scrollbars }, use) => {
    const context = await chromium.launchPersistentContext('', {
      channel: 'chromium',
      ignoreDefaultArgs: scrollbars ? ['--hide-scrollbars'] : [],
      args: [
        `--disable-extensions-except=${extensionPath}`,
        `--load-extension=${extensionPath}`,
        // Headless Chromium rejects the 1280 × 880 capture window on its default small screen.
        '--screen-info={1920x1080}',
      ],
    });
    await use(context);
    await context.close();
  },
  newTab: async ({ context }, use) => {
    await use(await openNewTab(context));
  },
  // biome-ignore lint/correctness/noEmptyPattern: Playwright fixture signature requires a destructuring pattern
  site: async ({}, use) => {
    const colors = new Map<string, string>();
    const server = http.createServer((request, response) => {
      // Like an address that needs a network the computer is not on: no answer at all.
      if (request.url === '/silent') return;
      if (request.url === '/endless') {
        response.setHeader('content-type', 'text/html');
        response.write(
          '<!doctype html><title>Endless</title><body style="margin:0;background:#cc3333">',
        );
        return;
      }
      const color = colors.get(request.url ?? '') ?? '#cc3333';
      response.setHeader('content-type', 'text/html');
      response.end(`<!doctype html><title>Test</title><body style="margin:0;background:${color}">`);
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as AddressInfo;
    await use({
      url: (path) => `http://127.0.0.1:${port}${path}`,
      setColor: (path, color) => colors.set(path, color),
    });
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  },
});

export const expect = test.expect;
