import { readFileSync } from 'node:fs';
import { expect, openGroupMenu, readStorage, sample, samplePath, seed, test } from './fixtures';

test('exports a small, readable backup file', async ({ newTab }) => {
  await seed(newTab, sample);
  await newTab.getByRole('button', { name: 'Settings' }).click();
  const [download] = await Promise.all([
    newTab.waitForEvent('download'),
    newTab.getByRole('button', { name: 'Export backup' }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^tabula-backup-\d{4}-\d{2}-\d{2}\.json$/);
  const text = readFileSync(await download.path(), 'utf8');
  const file = JSON.parse(text);
  expect(file.format).toBe('tabula');
  expect(file.version).toBe(2);
  expect(file.archive).toEqual({ groups: [], tiles: [] });
  expect(file.groups).toEqual((sample as { groups: unknown }).groups);
  expect(text).toContain('\n  "groups": [');
});

test('imports a backup after confirmation', async ({ newTab }) => {
  await newTab.getByTestId('import-input').setInputFiles(samplePath);
  const dialog = newTab.getByRole('dialog', { name: 'Replace your setup?' });
  await expect(dialog).toContainText('This backup has 4 groups and 16 tiles.');
  await dialog.getByRole('button', { name: 'Replace' }).click();
  await expect(newTab.getByRole('tab')).toHaveText(['Main', 'Yandex', 'Google', 'Social']);
  await expect(newTab.getByRole('tab', { name: 'Main' })).toHaveAttribute('aria-selected', 'true');
});

test('the Import menu item opens a file picker', async ({ newTab }) => {
  await newTab.getByRole('button', { name: 'Settings' }).click();
  const [chooser] = await Promise.all([
    newTab.waitForEvent('filechooser'),
    newTab.getByRole('button', { name: 'Import' }).click(),
  ]);
  await chooser.setFiles(samplePath);
  await expect(newTab.getByRole('dialog', { name: 'Replace your setup?' })).toBeVisible();
});

test('cancelling an import changes nothing', async ({ newTab }) => {
  const before = await readStorage(newTab, 'data');
  await newTab.getByTestId('import-input').setInputFiles(samplePath);
  await newTab.getByRole('button', { name: 'Cancel' }).click();
  await expect(newTab.getByRole('tab')).toHaveText(['Main']);
  expect(await readStorage(newTab, 'data')).toEqual(before);
});

test('an invalid file shows an error and changes nothing', async ({ newTab }) => {
  await seed(newTab, sample);
  const before = await readStorage(newTab, 'data');
  await newTab.getByTestId('import-input').setInputFiles({
    name: 'speed-dial-backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"db":{"dials":[]}}'),
  });
  const dialog = newTab.getByRole('dialog', { name: "Can't import this file" });
  await expect(dialog.getByRole('alert')).toHaveText('This is not a Tabula backup file.');
  await dialog.getByRole('button', { name: 'OK' }).click();
  expect(await readStorage(newTab, 'data')).toEqual(before);
});

test('export then import restores the exact same setup', async ({ newTab }) => {
  await seed(newTab, sample);
  const groupsOf = async () => ((await readStorage(newTab, 'data')) as { groups: unknown }).groups;
  const original = await groupsOf();
  await newTab.getByRole('button', { name: 'Settings' }).click();
  const [download] = await Promise.all([
    newTab.waitForEvent('download'),
    newTab.getByRole('button', { name: 'Export backup' }).click(),
  ]);
  const backupPath = await download.path();
  await newTab.getByRole('tab', { name: 'Yandex' }).click();
  await openGroupMenu(newTab);
  await newTab.getByRole('button', { name: 'Delete', exact: true }).click();
  await newTab.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(newTab.getByRole('tab')).toHaveCount(3);
  await newTab.getByTestId('import-input').setInputFiles(backupPath);
  await newTab.getByRole('button', { name: 'Replace' }).click();
  await expect(newTab.getByRole('tab')).toHaveCount(4);
  expect(await groupsOf()).toEqual(original);
});

test('unreadable stored data shows a recovery panel and is never overwritten', async ({
  newTab,
}) => {
  const broken = { format: 'tabula', version: 99, groups: [] };
  await seed(newTab, broken);
  await expect(
    newTab.getByRole('heading', { name: "Your Tabula data can't be read" }),
  ).toBeVisible();
  await expect(newTab.getByText('This file was made by a newer version of Tabula.')).toBeVisible();
  expect(await readStorage(newTab, 'data')).toEqual(broken);
  await newTab.getByTestId('import-input').setInputFiles(samplePath);
  await newTab.getByRole('button', { name: 'Replace' }).click();
  await expect(newTab.getByRole('tab')).toHaveText(['Main', 'Yandex', 'Google', 'Social']);
  await expect(newTab.getByRole('button', { name: 'Undo' })).toHaveCount(0);
});

test('Undo after a backup import brings the previous setup back', async ({ newTab }) => {
  await newTab.getByTestId('import-input').setInputFiles(samplePath);
  await newTab.getByRole('button', { name: 'Replace' }).click();
  await expect(newTab.getByRole('status')).toContainText('Replaced with 4 groups and 16 tiles');
  await newTab.getByRole('button', { name: 'Undo' }).click();
  await expect(newTab.getByRole('tab')).toHaveText(['Main']);
});
