import { browser } from 'wxt/browser';
import {
  type CaptureResult,
  cropRect,
  hidesCaptureWindow,
  SHOT_HEIGHT,
  SHOT_WIDTH,
} from '@/lib/model/screenshots';
import { blobToDataUrl, dataUrlToBlob } from './data-url';
import type { Capturer } from './run';

const WINDOW_WIDTH = 1280;
const WINDOW_HEIGHT = 880;
const SETTLE_MS = 1500;
const LOAD_TIMEOUT_MS = 20_000;
/** A window Chrome does not draw never answers a capture. */
const PICTURE_TIMEOUT_MS = 5000;
const SCROLLBAR_CSS_PX = 16;
const WEBP_QUALITY = 0.8;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export class CaptureWindow implements Capturer {
  private windowId: number | null = null;
  /** Background tabs loading the next addresses, by address. */
  private preloaded = new Map<string, number>();
  private onClosed: (() => void) | null = null;

  private readonly handleRemoved = (windowId: number) => {
    if (windowId !== this.windowId) return;
    this.windowId = null;
    this.preloaded = new Map();
    this.onClosed?.();
  };

  async open(onClosed: () => void): Promise<void> {
    this.onClosed = onClosed;
    const hide = hidesCaptureWindow((await browser.runtime.getPlatformInfo()).os);
    // Chrome refuses a size on a window created minimized, so create it at full size, then minimize it.
    const win = await browser.windows.create({
      url: 'about:blank',
      focused: !hide,
      left: 0,
      top: 0,
      width: WINDOW_WIDTH,
      height: WINDOW_HEIGHT,
    });
    if (win?.id === undefined) throw new Error('Could not open the capture window');
    this.windowId = win.id;
    browser.windows.onRemoved.addListener(this.handleRemoved);
    if (hide) await browser.windows.update(win.id, { state: 'minimized' });
  }

  async capture(url: string, upcoming: string[]): Promise<CaptureResult> {
    const windowId = this.windowId;
    if (windowId === null) return { failed: 'no-picture' };
    let tabId: number | undefined;
    try {
      tabId = await this.takeTab(windowId, url);
      await this.preload(windowId, upcoming);
      await waitForLoad(tabId);
      // The site never answered, so Chrome has no page to show or check.
      if ((await browser.tabs.get(tabId)).pendingUrl) return { failed: 'no-answer' };
      await browser.tabs.update(tabId, { active: true });
      await sleep(SETTLE_MS);
      if (await showsErrorPage(tabId)) return { failed: 'error-page' };
      const tab = await browser.tabs.get(tabId);
      const png = await Promise.race([
        browser.tabs.captureVisibleTab(windowId, { format: 'png' }),
        sleep(PICTURE_TIMEOUT_MS).then(() => null),
      ]);
      if (png === null) return { failed: 'hidden' };
      return { image: await shrink(png, tab.width ?? WINDOW_WIDTH) };
    } catch {
      return { failed: 'no-picture' };
    } finally {
      if (tabId !== undefined) await browser.tabs.remove(tabId).catch(() => {});
    }
  }

  async close(): Promise<void> {
    const windowId = this.windowId;
    browser.windows.onRemoved.removeListener(this.handleRemoved);
    this.windowId = null;
    this.preloaded = new Map();
    this.onClosed = null;
    if (windowId !== null) await browser.windows.remove(windowId).catch(() => {});
  }

  private async takeTab(windowId: number, url: string): Promise<number> {
    const tabId = this.preloaded.get(url);
    if (tabId === undefined) return this.openTab(windowId, url, true);
    this.preloaded.delete(url);
    return tabId;
  }

  /** Keeps exactly the upcoming addresses loading: closes tabs no longer needed, opens the rest. */
  private async preload(windowId: number, upcoming: string[]): Promise<void> {
    for (const [url, tabId] of this.preloaded) {
      if (upcoming.includes(url)) continue;
      this.preloaded.delete(url);
      await browser.tabs.remove(tabId).catch(() => {});
    }
    for (const url of upcoming) {
      if (!this.preloaded.has(url))
        this.preloaded.set(url, await this.openTab(windowId, url, false));
    }
  }

  private async openTab(windowId: number, url: string, active: boolean): Promise<number> {
    const tab = await browser.tabs.create({ windowId, url, active });
    if (tab.id === undefined) throw new Error('The tab has no id');
    await browser.tabs.update(tab.id, { muted: true });
    return tab.id;
  }
}

function waitForLoad(tabId: number): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      browser.tabs.onUpdated.removeListener(listener);
      resolve();
    };
    const listener = (id: number, info: { status?: string }) => {
      if (id === tabId && info.status === 'complete') done();
    };
    const timer = setTimeout(done, LOAD_TIMEOUT_MS);
    browser.tabs.onUpdated.addListener(listener);
    browser.tabs.get(tabId).then((tab) => {
      if (tab.status === 'complete' && tab.url !== 'about:blank') done();
    }, done);
  });
}

/**
 * Chrome's "site can't be reached" page and pages extensions may not touch refuse scripts.
 * Injecting at once answers even for a page that never finishes loading; by default Chrome
 * waits for the load, which may never come.
 */
async function showsErrorPage(tabId: number): Promise<boolean> {
  try {
    await browser.scripting.executeScript({
      target: { tabId },
      func: () => true,
      injectImmediately: true,
    });
    return false;
  } catch {
    return true;
  }
}

async function shrink(png: string, cssWidth: number): Promise<string> {
  const bitmap = await createImageBitmap(dataUrlToBlob(png));
  const scrollbar = Math.round(SCROLLBAR_CSS_PX * (bitmap.width / cssWidth));
  const { sx, sy, sw, sh } = cropRect(bitmap.width, bitmap.height, scrollbar);
  const canvas = new OffscreenCanvas(SHOT_WIDTH, SHOT_HEIGHT);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('No 2D canvas');
  context.imageSmoothingQuality = 'high';
  context.drawImage(bitmap, sx, sy, sw, sh, 0, 0, SHOT_WIDTH, SHOT_HEIGHT);
  bitmap.close();
  return blobToDataUrl(await canvas.convertToBlob({ type: 'image/webp', quality: WEBP_QUALITY }));
}
