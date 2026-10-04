import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, openGroupMenu, readStorage, sample, samplePath, seed, test } from './fixtures';

const chromePath = path.resolve('tests/fixtures/bookmarks-chrome.html');
const CHROME_GROUPS = ['Bookmarks bar', 'News', 'Dev & Docs', 'Other bookmarks'];

test('imports a bookmarks file after confirmation, replacing the setup', async ({ newTab }) => {
  await seed(newTab, sample);
  await newTab.getByTestId('import-input').setInputFiles(chromePath);
  const dialog = newTab.getByRole('dialog', { name: 'Replace your setup?' });
  await expect(dialog).toContainText('This bookmarks file has 4 folders with 8 links.');
  await expect(dialog).toContainText('Your current groups and tiles will be replaced.');
  await expect(dialog).toContainText(
    "3 bookmarks can't be opened from a tile and will be skipped.",
  );
  await dialog.getByRole('button', { name: 'Replace' }).click();
  await expect(newTab.getByRole('tab')).toHaveText(CHROME_GROUPS);
  await expect(newTab.getByRole('tab', { name: 'Bookmarks bar' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await newTab.getByRole('tab', { name: 'Dev & Docs' }).click();
  await expect(newTab.getByTestId('tile-title')).toHaveText([
    'MDN Web Docs',
    'Svelte docs',
    'Svelte 4',
    'TypeScript "Handbook"',
  ]);
  await newTab.reload();
  await expect(newTab.getByRole('tab')).toHaveText(CHROME_GROUPS);
});

test('Undo after a bookmarks import brings back the groups and the shown group', async ({
  newTab,
}) => {
  await seed(newTab, sample);
  await newTab.getByRole('tab', { name: 'Google' }).click();
  await newTab.getByTestId('import-input').setInputFiles(chromePath);
  await newTab.getByRole('button', { name: 'Replace' }).click();
  await expect(newTab.getByRole('tab')).toHaveText(CHROME_GROUPS);
  await newTab.getByRole('button', { name: 'Undo' }).click();
  await expect(newTab.getByRole('tab')).toHaveText(['Main', 'Yandex', 'Google', 'Social']);
  await expect(newTab.getByRole('tab', { name: 'Google' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
});

test('Undo after two imports goes back to the setup before the second one', async ({ newTab }) => {
  await newTab.getByTestId('import-input').setInputFiles(samplePath);
  await newTab.getByRole('button', { name: 'Replace' }).click();
  await newTab.getByTestId('import-input').setInputFiles(chromePath);
  await newTab.getByRole('button', { name: 'Replace' }).click();
  await expect(newTab.getByRole('tab')).toHaveText(CHROME_GROUPS);
  await newTab.getByRole('button', { name: 'Undo' }).click();
  await expect(newTab.getByRole('tab')).toHaveText(['Main', 'Yandex', 'Google', 'Social']);
  await expect(newTab.getByRole('button', { name: 'Undo' })).toHaveCount(0);
});

test('a file that is neither kind shows an error and changes nothing', async ({ newTab }) => {
  await seed(newTab, sample);
  const before = await readStorage(newTab, 'data');
  await newTab.getByTestId('import-input').setInputFiles({
    name: 'page.html',
    mimeType: 'text/html',
    buffer: Buffer.from('<html><body><p>Hello</p></body></html>'),
  });
  const dialog = newTab.getByRole('dialog', { name: "Can't import this file" });
  await expect(dialog.getByRole('alert')).toHaveText(
    'This file is neither a Tabula backup nor a bookmarks file. In your browser, open the bookmark manager and choose Export bookmarks.',
  );
  await dialog.getByRole('button', { name: 'OK' }).click();
  expect(await readStorage(newTab, 'data')).toEqual(before);
});

test('the menu offers Export backup, Export bookmarks and Import', async ({ newTab }) => {
  await newTab.getByRole('button', { name: 'Settings' }).click();
  const menu = newTab.locator('#settings-menu');
  await expect(menu.locator('.menu-item').filter({ hasText: /Export|Import/ })).toHaveText([
    'Export backup',
    'Export bookmarks',
    'Import',
  ]);
});

test('exported bookmarks import back to the same groups and tiles', async ({ newTab }) => {
  await seed(newTab, sample);
  type Stored = { groups: Array<{ name: string; tiles: Array<{ url: string }> }> };
  const outline = async () =>
    ((await readStorage(newTab, 'data')) as Stored).groups.map((g) => [
      g.name,
      g.tiles.map((t) => t.url),
    ]);
  const original = await outline();
  await newTab.getByRole('button', { name: 'Settings' }).click();
  const [download] = await Promise.all([
    newTab.waitForEvent('download'),
    newTab.getByRole('button', { name: 'Export bookmarks' }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^tabula-bookmarks-\d{4}-\d{2}-\d{2}\.html$/);
  const file = await download.path();
  expect(readFileSync(file, 'utf8').startsWith('<!DOCTYPE NETSCAPE-Bookmark-file-1>')).toBe(true);
  await newTab.getByRole('tab', { name: 'Yandex' }).click();
  await openGroupMenu(newTab);
  await newTab.getByRole('button', { name: 'Delete', exact: true }).click();
  await newTab.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(newTab.getByRole('tab')).toHaveCount(3);
  await newTab.getByTestId('import-input').setInputFiles(file);
  await newTab.getByRole('button', { name: 'Replace' }).click();
  await expect(newTab.getByRole('tab')).toHaveCount(4);
  expect(await outline()).toEqual(original);
});
