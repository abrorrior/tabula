import { browser } from 'wxt/browser';
import { isRecord } from '@/lib/model/validate';
import type { StartResult } from './run';

export type CaptureMessage =
  | { type: 'screenshots:add-missing' }
  | { type: 'screenshots:retake'; tileId: string }
  | { type: 'screenshots:stop' };

export function isCaptureMessage(value: unknown): value is CaptureMessage {
  if (!isRecord(value)) return false;
  if (value.type === 'screenshots:retake') return typeof value.tileId === 'string';
  return value.type === 'screenshots:add-missing' || value.type === 'screenshots:stop';
}

/** Call before any other await in a click handler: Chrome shows the prompt only during a user gesture. */
export async function requestCaptureAccess(): Promise<boolean> {
  try {
    return await browser.permissions.request({
      permissions: ['scripting'],
      origins: ['<all_urls>'],
    });
  } catch {
    return false;
  }
}

function send(message: CaptureMessage): Promise<unknown> {
  return browser.runtime.sendMessage(message);
}

export async function addMissingScreenshots(): Promise<StartResult> {
  const result = await send({ type: 'screenshots:add-missing' });
  return result === 'started' || result === 'busy' ? result : 'nothing';
}

export async function retakeScreenshot(tileId: string): Promise<void> {
  await send({ type: 'screenshots:retake', tileId });
}

export async function stopScreenshots(): Promise<void> {
  await send({ type: 'screenshots:stop' });
}
