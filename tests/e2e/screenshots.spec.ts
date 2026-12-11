import type { Page } from '@playwright/test';
import {
  DEAD_URL,
  docWith,
  expect,
  readSession,
  seed,
  shotColor,
  test,
  waitReady,
  windowCount,
} from './fixtures';

type ExtensionPage = { chrome: { runtime: { sendMessage(m: unknown): Promise<unknown> } } };

function isRed(rgb: number[] | null): boolean {
  const [r = 0, g = 255, b = 255] = rgb ?? [];
  return r > 150 && g < 100 && b < 100;
}

test.setTimeout(60_000);

test('the background captures missing tiles and skips a dead site', async ({ newTab, site }) => {
  await seed(
    newTab,
    docWith([
      { id: 't1', url: site.url('/red'), title: 'Red' },
      { id: 't2', url: site.url('/red'), title: 'Red again' },
      { id: 't3', url: DEAD_URL, title: 'Dead' },
    ]),
  );
  const result = await newTab.evaluate(() =>
    (globalThis as unknown as ExtensionPage).chrome.runtime.sendMessage({
      type: 'screenshots:add-missing',
    }),
  );
  expect(result).toBe('started');
  await expect
    .poll(async () => ((await readSession(newTab, 'shots-run')) as { status?: string })?.status, {
      timeout: 30_000,
    })
    .toBe('finished');
  expect(await readSession(newTab, 'shots-run')).toMatchObject({
    total: 3,
    done: 3,
    added: 2,
    failed: 1,
  });
  expect(isRed(await shotColor(newTab, 't1'))).toBe(true);
  expect(isRed(await shotColor(newTab, 't2'))).toBe(true);
  expect(await shotColor(newTab, 't3')).toBeNull();
  expect(await windowCount(newTab)).toBe(1);
});

test('pages that never finish loading do not stall the run', async ({ newTab, site }) => {
  test.setTimeout(90_000);
  await seed(
    newTab,
    docWith([
      { id: 't1', url: site.url('/silent'), title: 'Silent' },
      { id: 't2', url: site.url('/endless'), title: 'Endless' },
      { id: 't3', url: site.url('/red'), title: 'Red' },
    ]),
  );
  await newTab.evaluate(() =>
    (globalThis as unknown as ExtensionPage).chrome.runtime.sendMessage({
      type: 'screenshots:add-missing',
    }),
  );
  await expect
    .poll(async () => ((await readSession(newTab, 'shots-run')) as { status?: string })?.status, {
      // Each page gets its 20 s load wait; the silent one must not also run out the capture limit.
      timeout: 55_000,
    })
    .toBe('finished');
  expect(await readSession(newTab, 'shots-run')).toMatchObject({ done: 3, failed: 1, added: 2 });
  expect(await shotColor(newTab, 't1')).toBeNull();
  expect(isRed(await shotColor(newTab, 't2'))).toBe(true);
  expect(isRed(await shotColor(newTab, 't3'))).toBe(true);
  await expect(newTab.getByTestId('tile-problem')).toHaveAttribute('title', /didn't answer/);
});

async function addMissing(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Add missing screenshots' }).click();
}

test('Add missing screenshots fills tiles and reports the result', async ({ newTab, site }) => {
  await seed(
    newTab,
    docWith([
      { id: 't1', url: site.url('/red'), title: 'Red' },
      { id: 't2', url: DEAD_URL, title: 'Dead' },
    ]),
  );
  await addMissing(newTab);
  await expect(newTab.getByText(/^Taking screenshots: \d of 2$/)).toBeVisible();
  await expect(newTab.getByText("Added 1 screenshot. 1 site couldn't be captured.")).toBeVisible({
    timeout: 30_000,
  });
  await expect(newTab.getByText(/^Taking screenshots/)).toHaveCount(0);
  await expect(newTab.getByTestId('tile-image')).toHaveCount(1);
  await expect(newTab.getByTestId('tile-placeholder')).toHaveCount(1);
});

test('images show on the first paint after a reload', async ({ newTab, site }) => {
  await seed(newTab, docWith([{ id: 't1', url: site.url('/red'), title: 'Red' }]));
  await addMissing(newTab);
  await expect(newTab.getByTestId('tile-image')).toHaveCount(1, { timeout: 30_000 });
  await newTab.reload();
  await waitReady(newTab);
  expect(await newTab.getByTestId('tile-image').count()).toBe(1);
  expect(await newTab.getByTestId('tile-placeholder').count()).toBe(0);
});

test('says so when nothing is missing', async ({ newTab, site }) => {
  await seed(newTab, docWith([{ id: 't1', url: site.url('/red'), title: 'Red' }]));
  await addMissing(newTab);
  await expect(newTab.getByText('Added 1 screenshot.')).toBeVisible({ timeout: 30_000 });
  await addMissing(newTab);
  await expect(newTab.getByText('All tiles already have screenshots.')).toBeVisible();
});

test('Retake replaces one tile screenshot', async ({ newTab, site }) => {
  await seed(newTab, docWith([{ id: 't1', url: site.url('/red'), title: 'Red' }]));
  await addMissing(newTab);
  await expect(newTab.getByTestId('tile-image')).toHaveCount(1, { timeout: 30_000 });
  site.setColor('/red', '#3333cc');
  await newTab.getByTestId('tile').hover();
  await newTab.getByRole('button', { name: 'Retake screenshot of Red' }).click();
  await expect(newTab.getByText('Screenshot of Red updated.')).toBeVisible({ timeout: 30_000 });
  const rgb = await shotColor(newTab, 't1');
  expect(rgb?.[2]).toBeGreaterThan(150);
  expect(rgb?.[0]).toBeLessThan(100);
});

test('Stop ends the run, keeps saved images and closes the window', async ({ newTab, site }) => {
  await seed(
    newTab,
    docWith(
      ['/a', '/b', '/c', '/d', '/e'].map((path, i) => ({
        id: `t${i}`,
        url: site.url(path),
        title: `Site ${i}`,
      })),
    ),
  );
  await addMissing(newTab);
  await expect(newTab.getByText(/^Taking screenshots: 1 of 5$/)).toBeVisible({ timeout: 30_000 });
  await newTab.getByRole('button', { name: 'Stop' }).click();
  await expect(newTab.getByText(/^Stopped\. Added \d screenshots?\./)).toBeVisible({
    timeout: 30_000,
  });
  expect(await windowCount(newTab)).toBe(1);
  expect(await newTab.getByTestId('tile-image').count()).toBeLessThan(5);
});

test('editing the address brings back the letter', async ({ newTab, site }) => {
  await seed(newTab, docWith([{ id: 't1', url: site.url('/red'), title: 'Red' }]));
  await addMissing(newTab);
  await expect(newTab.getByTestId('tile-image')).toHaveCount(1, { timeout: 30_000 });
  await newTab.getByTestId('tile').hover();
  await newTab.getByRole('button', { name: 'Edit Red' }).click();
  await newTab.getByLabel('Web address').fill(site.url('/other'));
  await newTab.getByRole('button', { name: 'Save' }).click();
  await expect(newTab.getByTestId('tile-placeholder')).toHaveCount(1);
  await expect(newTab.getByTestId('tile-image')).toHaveCount(0);
});

test('screenshots show in search results', async ({ newTab, site }) => {
  await seed(newTab, docWith([{ id: 't1', url: site.url('/red'), title: 'Red' }]));
  await addMissing(newTab);
  await expect(newTab.getByTestId('tile-image')).toHaveCount(1, { timeout: 30_000 });
  await newTab.getByRole('textbox', { name: 'Search tiles' }).fill('red');
  await expect(
    newTab.getByRole('list', { name: 'Search results' }).getByTestId('tile-image'),
  ).toHaveCount(1);
});
