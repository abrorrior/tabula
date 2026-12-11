import { browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';
import { type CaptureMessage, isCaptureMessage } from '@/lib/capture/messages';
import { CaptureRunner } from '@/lib/capture/run';
import { CaptureWindow } from '@/lib/capture/window';
import { failureText } from '@/lib/model/screenshots';
import {
  clearStaleRun,
  loadFailureIds,
  loadScreenshotIndex,
  removeScreenshots,
  saveFailure,
  saveRun,
  saveScreenshot,
} from '@/lib/storage/screenshots';
import { loadDocument } from '@/lib/storage/storage';

export default defineBackground(() => {
  const ready = clearStaleRun();
  const runner = new CaptureRunner({
    capturer: new CaptureWindow(),
    loadDocument: async () => {
      const result = await loadDocument();
      return result.status === 'ok' ? result.doc : null;
    },
    loadScreenshotIndex,
    saveScreenshot,
    saveFailure: async (tileIds, failure) => {
      console.warn(`Tabula: ${failure.url} — ${failureText(failure)}`);
      await saveFailure(tileIds, failure);
    },
    loadFailureIds,
    removeScreenshots,
    saveRun,
    now: () => Date.now(),
    wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  });

  async function handle(message: CaptureMessage): Promise<unknown> {
    await ready;
    switch (message.type) {
      case 'screenshots:add-missing':
        return runner.addMissing();
      case 'screenshots:retake':
        await runner.retake(message.tileId);
        return null;
      case 'screenshots:stop':
        runner.stop();
        return null;
    }
  }

  browser.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
    if (!isCaptureMessage(message)) return false;
    handle(message).then(sendResponse, () => sendResponse(null));
    return true;
  });
});
