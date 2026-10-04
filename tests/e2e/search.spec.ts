import type { Page } from '@playwright/test';
import { expect, openGroupMenu, sample, samplePath, seed, test } from './fixtures';

const box = (page: Page) => page.getByRole('textbox', { name: 'Search tiles' });
const tab = (page: Page, name: string) => page.getByRole('tab', { name, exact: true });

test('/ focuses the search box from the page', async ({ newTab }) => {
  await seed(newTab, sample);
  await tab(newTab, 'Main').click();
  await newTab.keyboard.press('/');
  await expect(box(newTab)).toBeFocused();
  await expect(box(newTab)).toHaveValue('');
});

test('the / key focuses the box on a Russian layout, where it types a dot', async ({ newTab }) => {
  await seed(newTab, sample);
  await tab(newTab, 'Main').click();
  await newTab.evaluate(() => {
    document.activeElement?.dispatchEvent(
      new KeyboardEvent('keydown', { key: '.', code: 'Slash', bubbles: true }),
    );
  });
  await expect(box(newTab)).toBeFocused();
});

test('/ is typed normally in fields and ignored while a dialog is open', async ({ newTab }) => {
  await seed(newTab, sample);
  await newTab.getByRole('button', { name: 'Add tile' }).click();
  await newTab.getByLabel('Web address').press('/');
  await expect(newTab.getByLabel('Web address')).toHaveValue('/');
  await expect(box(newTab)).not.toBeFocused();
  await newTab.keyboard.press('Escape');

  await tab(newTab, 'Main').dblclick();
  await newTab.getByLabel('Group name', { exact: true }).press('/');
  await expect(newTab.getByLabel('Group name', { exact: true })).toHaveValue('/');
  await expect(box(newTab)).not.toBeFocused();
  await newTab.getByLabel('Group name', { exact: true }).press('Escape');

  await tab(newTab, 'Yandex').click();
  await newTab.keyboard.press('Delete');
  await expect(newTab.getByRole('dialog')).toBeVisible();
  await newTab.keyboard.press('/');
  await expect(newTab.getByRole('dialog')).toBeVisible();
  await expect(box(newTab)).not.toBeFocused();
});

test('Escape clears the box, a second Escape leaves it', async ({ newTab }) => {
  await box(newTab).fill('git');
  await box(newTab).press('Escape');
  await expect(box(newTab)).toHaveValue('');
  await expect(box(newTab)).toBeFocused();
  await box(newTab).press('Escape');
  await expect(box(newTab)).not.toBeFocused();
});

test('the clear button empties the box and keeps focus there', async ({ newTab }) => {
  const clear = newTab.getByRole('button', { name: 'Clear search' });
  await expect(clear).toHaveCount(0);
  await box(newTab).fill('git');
  await clear.click();
  await expect(box(newTab)).toHaveValue('');
  await expect(box(newTab)).toBeFocused();
  await expect(clear).toHaveCount(0);
});

test('Enter opens the first result', async ({ context, newTab }) => {
  await context.route('https://music.yandex.com/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<title>stub</title>' }),
  );
  await seed(newTab, sample);
  await box(newTab).fill('music');
  await box(newTab).press('Enter');
  await newTab.waitForURL('https://music.yandex.com/');
  await expect(newTab).toHaveTitle('stub');
});

const results = (page: Page) => page.getByRole('list', { name: 'Search results' });

test('typing shows matching tiles from every group with their group names', async ({ newTab }) => {
  await seed(newTab, sample);
  await box(newTab).fill('go');
  await expect(results(newTab).getByTestId('tile-title')).toHaveText([
    'Google Drive',
    'Google Docs',
    'Google Translate',
    /^Yandex Maps/,
  ]);
  await expect(results(newTab).getByTestId('search-hit-group')).toHaveText([
    'Google',
    'Google',
    'Google',
    'Yandex',
  ]);
  await expect(newTab.getByRole('button', { name: 'Add tile' })).toHaveCount(0);
});

test('shows a message when nothing matches', async ({ newTab }) => {
  await seed(newTab, sample);
  await box(newTab).fill('  zzz ');
  await expect(newTab.getByText('No tiles match "zzz"')).toBeVisible();
  await expect(newTab.getByTestId('tile')).toHaveCount(0);
});

test('selecting a tab clears the search and opens that group', async ({ newTab }) => {
  await seed(newTab, sample);
  await box(newTab).fill('go');
  await tab(newTab, 'Social').click();
  await expect(box(newTab)).toHaveValue('');
  await expect(tab(newTab, 'Social')).toHaveAttribute('aria-selected', 'true');
  await expect(newTab.getByTestId('tile-title')).toHaveText(['LinkedIn', 'Reddit', 'Medium']);
});

test('clearing the search returns to the group that was open', async ({ newTab }) => {
  await seed(newTab, sample);
  await tab(newTab, 'Google').click();
  await box(newTab).fill('music');
  await expect(results(newTab).getByTestId('tile-title')).toHaveText(['Yandex Music']);
  await box(newTab).press('Escape');
  await expect(newTab.getByTestId('tile-title')).toHaveText([
    'Google Drive',
    'Google Docs',
    'Google Translate',
  ]);
});

test('editing a tile from the results updates them', async ({ newTab }) => {
  await seed(newTab, sample);
  await box(newTab).fill('music');
  await newTab.getByRole('button', { name: 'Edit Yandex Music' }).click();
  const dialog = newTab.getByRole('dialog', { name: 'Edit tile' });
  await dialog.getByLabel('Title (optional)').fill('Yandex Muzyka');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(results(newTab).getByTestId('tile-title')).toHaveText(['Yandex Muzyka']);
});

test('a tile deleted from the results comes back with Undo', async ({ newTab }) => {
  await seed(newTab, sample);
  await box(newTab).fill('music');
  await newTab.getByRole('button', { name: 'Edit Yandex Music' }).click();
  await newTab.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(newTab.getByText('No tiles match "music"')).toBeVisible();
  await newTab.getByRole('button', { name: 'Undo' }).click();
  await expect(results(newTab).getByTestId('tile-title')).toHaveText(['Yandex Music']);
});

test('the trash button deletes a search result; Undo brings it back', async ({ newTab }) => {
  await seed(newTab, sample);
  await box(newTab).fill('music');
  await results(newTab).getByTestId('tile').hover();
  await newTab.getByRole('button', { name: 'Delete Yandex Music' }).click();
  await expect(newTab.getByText('No tiles match "music"')).toBeVisible();
  await newTab.getByRole('button', { name: 'Undo' }).click();
  await expect(results(newTab).getByTestId('tile-title')).toHaveText(['Yandex Music']);
});

test('Enter and Escape that finish IME text input are left to the input method', async ({
  context,
  newTab,
}) => {
  await context.route('https://music.yandex.com/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<title>stub</title>' }),
  );
  await seed(newTab, sample);
  await box(newTab).fill('music');
  for (const key of ['Enter', 'Escape']) {
    await box(newTab).evaluate((input, k) => {
      input.dispatchEvent(
        new KeyboardEvent('keydown', { key: k, isComposing: true, bubbles: true }),
      );
    }, key);
  }
  await expect(box(newTab)).toHaveValue('music');
  await expect(newTab).not.toHaveURL(/music\.yandex/);
});

test('/ closes an open menu before jumping to the box', async ({ newTab }) => {
  await seed(newTab, sample);
  const openMenus = () => newTab.evaluate(() => document.querySelectorAll(':popover-open').length);
  const openers = [
    () => openGroupMenu(newTab),
    () => newTab.getByRole('button', { name: 'Settings', exact: true }).click(),
  ];
  for (const open of openers) {
    await open();
    expect(await openMenus()).toBe(1);
    await newTab.keyboard.press('/');
    await expect(box(newTab)).toBeFocused();
    expect(await openMenus()).toBe(0);
  }
});

test('Escape clears the search even when the box is not focused', async ({ newTab }) => {
  await seed(newTab, sample);
  await box(newTab).fill('go');
  await newTab.mouse.click(5, 700);
  await expect(box(newTab)).not.toBeFocused();
  await newTab.keyboard.press('Escape');
  await expect(box(newTab)).toHaveValue('');
  await expect(newTab.getByTestId('tile-title').first()).toHaveText(
    'Internet Speed Test | Fast.com',
  );
});

test('Escape closes a dialog or a menu first and keeps the search', async ({ newTab }) => {
  await seed(newTab, sample);
  await box(newTab).fill('music');
  await newTab.getByRole('button', { name: 'Edit Yandex Music' }).click();
  await newTab.keyboard.press('Escape');
  await expect(newTab.getByRole('dialog')).toBeHidden();
  await expect(box(newTab)).toHaveValue('music');

  await newTab.getByRole('button', { name: 'Settings' }).click();
  await newTab.keyboard.press('Escape');
  expect(await newTab.evaluate(() => document.querySelectorAll(':popover-open').length)).toBe(0);
  await expect(box(newTab)).toHaveValue('music');
});

test('Escape in a group name field cancels the rename and keeps the search', async ({ newTab }) => {
  await seed(newTab, sample);
  await box(newTab).fill('music');
  await openGroupMenu(newTab);
  await newTab.getByRole('button', { name: 'Rename' }).click();
  await newTab.getByLabel('Group name', { exact: true }).press('Escape');
  await expect(newTab.getByLabel('Group name', { exact: true })).toHaveCount(0);
  await expect(box(newTab)).toHaveValue('music');
});

test('other characters on the / key do not jump to the box', async ({ newTab }) => {
  await seed(newTab, sample);
  await tab(newTab, 'Main').click();
  for (const key of ['?', '-', '!']) {
    await newTab.evaluate((k) => {
      document.activeElement?.dispatchEvent(
        new KeyboardEvent('keydown', { key: k, code: 'Slash', bubbles: true }),
      );
    }, key);
    await expect(box(newTab)).not.toBeFocused();
  }
});

test('importing a backup clears the search', async ({ newTab }) => {
  await seed(newTab, sample);
  await box(newTab).fill('go');
  await newTab.getByTestId('import-input').setInputFiles(samplePath);
  await newTab
    .getByRole('dialog', { name: 'Replace your setup?' })
    .getByRole('button', { name: 'Replace' })
    .click();
  await expect(box(newTab)).toHaveValue('');
  await expect(results(newTab)).toHaveCount(0);
  await expect(tab(newTab, 'Main')).toHaveAttribute('aria-selected', 'true');
});

test('clicking the already-active tab clears the search', async ({ newTab }) => {
  await seed(newTab, sample);
  await box(newTab).fill('go');
  await tab(newTab, 'Main').click();
  await expect(box(newTab)).toHaveValue('');
  await expect(newTab.getByTestId('tile-title').first()).toHaveText(
    'Internet Speed Test | Fast.com',
  );
});

test('the clear button returns to the group that was open', async ({ newTab }) => {
  await seed(newTab, sample);
  await tab(newTab, 'Google').click();
  await box(newTab).fill('music');
  await expect(results(newTab).getByTestId('tile-title')).toHaveText(['Yandex Music']);
  await newTab.getByRole('button', { name: 'Clear search' }).click();
  await expect(newTab.getByTestId('tile-title')).toHaveText([
    'Google Drive',
    'Google Docs',
    'Google Translate',
  ]);
});

test('/ with Ctrl, Alt or Meta held does not jump to the box', async ({ newTab }) => {
  await seed(newTab, sample);
  await tab(newTab, 'Main').click();
  for (const modifier of ['Control', 'Alt', 'Meta']) {
    await newTab.keyboard.press(`${modifier}+Slash`);
    await expect(box(newTab)).not.toBeFocused();
  }
});
