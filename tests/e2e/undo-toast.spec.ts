import type { Page } from '@playwright/test';
import { expect, sample, seed, test } from './fixtures';

async function deleteGmail(page: Page): Promise<void> {
  await page.clock.install();
  await seed(page, sample);
  await page.getByRole('button', { name: 'Edit Gmail' }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Deleted "Gmail"');
}

test('the Undo message stays for 10 seconds', async ({ newTab }) => {
  await deleteGmail(newTab);
  await newTab.clock.fastForward(9000);
  await expect(newTab.getByRole('status')).toBeVisible();
  await newTab.clock.fastForward(1500);
  await expect(newTab.getByRole('status')).toHaveCount(0);
});

test('the Undo message waits while the pointer is over it', async ({ newTab }) => {
  await deleteGmail(newTab);
  await newTab.getByRole('status').hover();
  await newTab.clock.fastForward(20_000);
  await expect(newTab.getByRole('status')).toBeVisible();
  await newTab.mouse.move(0, 0);
  await newTab.clock.fastForward(10_500);
  await expect(newTab.getByRole('status')).toHaveCount(0);
});

test('the Undo message waits while its button has keyboard focus', async ({ newTab }) => {
  await deleteGmail(newTab);
  const undo = newTab.getByRole('button', { name: 'Undo' });
  await undo.focus();
  await newTab.clock.fastForward(20_000);
  await expect(newTab.getByRole('status')).toBeVisible();
  await undo.blur();
  await newTab.clock.fastForward(10_500);
  await expect(newTab.getByRole('status')).toHaveCount(0);
});

test('the Undo message waits while the page is in the background', async ({ newTab }) => {
  await deleteGmail(newTab);
  const setHidden = (hidden: boolean) =>
    newTab.evaluate((value) => {
      Object.defineProperty(document, 'hidden', { value, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
  await setHidden(true);
  await newTab.clock.fastForward(20_000);
  await expect(newTab.getByRole('status')).toBeVisible();
  await setHidden(false);
  await newTab.clock.fastForward(10_500);
  await expect(newTab.getByRole('status')).toHaveCount(0);
});
