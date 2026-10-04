import type { Locator, Page } from '@playwright/test';
import { docWith, expect, openNewTab, seed, test, waitReady } from './fixtures';

const PIXEL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

const tiles = (count: number) =>
  Array.from({ length: count }, (_, i) => ({
    id: `t${i}`,
    url: `https://site${i}.example.com`,
    title: `Site ${i}`,
  }));

async function setAppearance(page: Page, value: object): Promise<void> {
  await page.evaluate((v) => localStorage.setItem('tabula-appearance', JSON.stringify(v)), value);
  await page.reload();
  await waitReady(page);
}

async function firstRow(page: Page, list = page.getByRole('list', { name: 'Tiles' })) {
  const boxes = await list.getByTestId('tile').evaluateAll((elements) =>
    elements.map((e) => ({
      y: Math.round(e.getBoundingClientRect().y),
      w: e.getBoundingClientRect().width,
    })),
  );
  const top = boxes[0]?.y;
  return {
    count: boxes.filter((b) => b.y === top).length,
    narrowest: Math.min(...boxes.map((b) => b.w)),
  };
}

const opacity = (locator: Locator) => locator.evaluate((e) => getComputedStyle(e).opacity);

test.beforeEach(async ({ newTab }) => {
  await newTab.setViewportSize({ width: 1920, height: 1080 });
});

test('defaults keep today’s look', async ({ newTab }) => {
  await seed(newTab, docWith(tiles(7)));
  expect((await firstRow(newTab)).count).toBe(3);
  expect((await newTab.locator('main').boundingBox())?.width).toBe(1600);
});

test('tiles per row comes from the stored choice, from the first frame', async ({ newTab }) => {
  await seed(newTab, docWith(tiles(7)));
  await setAppearance(newTab, { perRow: 4 });
  expect(await newTab.evaluate(() => document.documentElement.dataset.perRow)).toBe('4');
  expect((await firstRow(newTab)).count).toBe(4);
  await setAppearance(newTab, { perRow: 7 });
  expect((await firstRow(newTab)).count).toBe(7);
  await setAppearance(newTab, { perRow: 1 });
  expect((await firstRow(newTab)).count).toBe(1);
});

test('a narrow window drops columns instead of shrinking tiles below 192 px', async ({
  newTab,
}) => {
  await newTab.setViewportSize({ width: 800, height: 900 });
  await seed(newTab, docWith(tiles(7)));
  await setAppearance(newTab, { perRow: 7 });
  const row = await firstRow(newTab);
  expect(row.count).toBeLessThanOrEqual(3);
  expect(row.narrowest).toBeGreaterThanOrEqual(192);
});

test('search results follow tiles per row', async ({ newTab }) => {
  await seed(newTab, docWith(tiles(7)));
  await setAppearance(newTab, { perRow: 5 });
  await newTab.getByRole('textbox', { name: 'Search tiles' }).fill('site');
  const results = newTab.getByRole('list', { name: 'Search results' });
  expect((await firstRow(newTab, results)).count).toBe(5);
});

test('On hover hides every title until hover or focus, letter tiles included', async ({
  newTab,
}) => {
  await seed(newTab, docWith(tiles(2)));
  await newTab.evaluate(
    (image) =>
      (
        globalThis as unknown as {
          chrome: { storage: { local: { set(items: object): Promise<void> } } };
        }
      ).chrome.storage.local.set({
        'shot:t0': { url: 'https://site0.example.com', capturedAt: 1, width: 800, image },
      }),
    PIXEL,
  );
  await setAppearance(newTab, { titles: 'hover' });
  const [withImage, letter] = [
    newTab.getByTestId('tile-title').nth(0),
    newTab.getByTestId('tile-title').nth(1),
  ];
  expect(await opacity(withImage)).toBe('0');
  expect(await opacity(letter)).toBe('0');
  await newTab.getByTestId('tile').nth(1).hover();
  await expect.poll(() => opacity(letter)).toBe('1');
  await newTab.getByTestId('tile').nth(0).hover();
  await expect.poll(() => opacity(withImage)).toBe('1');
  await newTab.mouse.move(1, 1);
  await expect.poll(() => opacity(withImage)).toBe('0');
  await newTab.getByRole('link', { name: 'Site 0' }).focus();
  await expect.poll(() => opacity(withImage)).toBe('1');
});

test('Below puts the title under the picture on one line', async ({ newTab }) => {
  const long = { id: 't0', url: 'https://long.example.com', title: 'A very long title '.repeat(8) };
  await seed(newTab, docWith([long]));
  await setAppearance(newTab, { titles: 'below' });
  const picture = await newTab.getByTestId('tile-placeholder').boundingBox();
  const title = await newTab.getByTestId('tile-title').boundingBox();
  if (!picture || !title) throw new Error('expected a picture and a title');
  expect(title.y).toBeGreaterThanOrEqual(picture.y + picture.height);
  expect(title.height).toBeLessThan(30);
  expect(title.width).toBeLessThanOrEqual(picture.width);
});

test('page width Normal and Full', async ({ newTab }) => {
  await seed(newTab, docWith(tiles(3)));
  await setAppearance(newTab, { width: 'normal' });
  expect((await newTab.locator('main').boundingBox())?.width).toBe(1280);
  await setAppearance(newTab, { width: 'full' });
  const viewport = await newTab.evaluate(() => document.documentElement.clientWidth);
  expect((await newTab.locator('main').boundingBox())?.width).toBe(viewport);
});

test('drag-and-drop still reorders with 5 per row', async ({ newTab }) => {
  await seed(newTab, docWith(tiles(7)));
  await setAppearance(newTab, { perRow: 5 });
  const items = newTab.getByTestId('tile');
  await items.nth(6).dragTo(items.nth(0));
  await expect(newTab.getByTestId('tile-title').first()).toHaveText('Site 6');
});

async function openAppearance(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Appearance' }).click();
  await expect(page.getByRole('heading', { name: 'Appearance' })).toBeVisible();
}

async function choose(page: Page, group: string, choice: string): Promise<void> {
  await page.getByRole('group', { name: group }).getByText(choice, { exact: true }).click();
}

test('the panel changes the page at once and remembers it', async ({ newTab }) => {
  await seed(newTab, docWith(tiles(7)));
  await openAppearance(newTab);
  await expect(newTab.getByRole('slider', { name: 'Tiles per row' })).toHaveValue('3');
  await expect(newTab.getByRole('radio', { name: 'On picture' })).toBeChecked();
  await expect(newTab.getByRole('radio', { name: 'Wide' })).toBeChecked();
  await newTab.getByRole('slider', { name: 'Tiles per row' }).fill('4');
  expect((await firstRow(newTab)).count).toBe(4);
  await choose(newTab, 'Page width', 'Normal');
  expect((await newTab.locator('main').boundingBox())?.width).toBe(1280);
  await expect(newTab.getByRole('heading', { name: 'Appearance' })).toBeVisible();
  await newTab.reload();
  await waitReady(newTab);
  expect((await firstRow(newTab)).count).toBe(4);
  await openAppearance(newTab);
  await expect(newTab.getByRole('slider', { name: 'Tiles per row' })).toHaveValue('4');
  await expect(newTab.getByRole('radio', { name: 'Normal' })).toBeChecked();
});

test('another open New Tab follows without a reload', async ({ context, newTab }) => {
  await seed(newTab, docWith(tiles(7)));
  const other = await openNewTab(context);
  await other.setViewportSize({ width: 1920, height: 1080 });
  await openAppearance(newTab);
  await newTab.getByRole('slider', { name: 'Tiles per row' }).fill('5');
  await expect.poll(async () => (await firstRow(other)).count).toBe(5);
});

test('arrow keys change a choice and Escape closes the panel', async ({ newTab }) => {
  await seed(newTab, docWith(tiles(7)));
  await openAppearance(newTab);
  await newTab.getByRole('slider', { name: 'Tiles per row' }).focus();
  await newTab.keyboard.press('ArrowRight');
  await expect(newTab.getByRole('slider', { name: 'Tiles per row' })).toHaveValue('4');
  expect((await firstRow(newTab)).count).toBe(4);
  await newTab.keyboard.press('Escape');
  await expect(newTab.getByRole('heading', { name: 'Appearance' })).toBeHidden();
});

test('the panel stays put while the page width changes', async ({ newTab }) => {
  await seed(newTab, docWith(tiles(3)));
  await openAppearance(newTab);
  const panel = newTab.getByRole('dialog', { name: 'Appearance' });
  const before = (await panel.boundingBox())?.x;
  await choose(newTab, 'Page width', 'Normal');
  expect((await panel.boundingBox())?.x).toBe(before);
  await choose(newTab, 'Page width', 'Full');
  expect((await panel.boundingBox())?.x).toBe(before);
});

test('the panel names the third title choice Below', async ({ newTab }) => {
  await seed(newTab, docWith(tiles(1)));
  await openAppearance(newTab);
  await choose(newTab, 'Titles', 'Below');
  await expect(newTab.getByRole('radio', { name: 'Below', exact: true })).toBeChecked();
});

test('a tile without a screenshot shows its address under the letter', async ({ newTab }) => {
  await seed(
    newTab,
    docWith([{ id: 't0', url: 'https://www.overleaf.com/project', title: 'Overleaf' }]),
  );
  await expect(newTab.getByTestId('tile-placeholder')).toHaveText(/^\s*O\s*overleaf\.com\s*$/);
});
