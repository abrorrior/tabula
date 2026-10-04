import type { Page } from '@playwright/test';
import { expect, sample, seed, test } from './fixtures';

const tab = (page: Page, name: string) => page.getByRole('tab', { name, exact: true });

async function expectSelected(page: Page, name: string): Promise<void> {
  await expect(tab(page, name)).toHaveAttribute('aria-selected', 'true');
  await expect(tab(page, name)).toBeFocused();
}

test('arrow keys switch groups and wrap around', async ({ newTab }) => {
  await seed(newTab, sample);
  await tab(newTab, 'Main').click();
  await newTab.keyboard.press('ArrowRight');
  await expectSelected(newTab, 'Yandex');
  await newTab.keyboard.press('ArrowLeft');
  await expectSelected(newTab, 'Main');
  await newTab.keyboard.press('ArrowLeft');
  await expectSelected(newTab, 'Social');
  await newTab.keyboard.press('ArrowRight');
  await expectSelected(newTab, 'Main');
});

test('Home and End jump to the first and last group', async ({ newTab }) => {
  await seed(newTab, sample);
  await tab(newTab, 'Google').click();
  await newTab.keyboard.press('End');
  await expectSelected(newTab, 'Social');
  await newTab.keyboard.press('Home');
  await expectSelected(newTab, 'Main');
});

test('the Tab key visits only the selected group', async ({ newTab }) => {
  await seed(newTab, sample);
  await tab(newTab, 'Main').click();
  await newTab.keyboard.press('Tab');
  await expect(newTab.getByRole('button', { name: 'Add group' })).toBeFocused();
});

test('Ctrl+Shift+arrows move the selected group and the order is saved', async ({ newTab }) => {
  await seed(newTab, sample);
  await tab(newTab, 'Yandex').click();
  await newTab.keyboard.press('Control+Shift+ArrowRight');
  await expect(newTab.getByRole('tab')).toHaveText(['Main', 'Google', 'Yandex', 'Social']);
  await expectSelected(newTab, 'Yandex');
  await newTab.keyboard.press('Control+Shift+ArrowLeft');
  await newTab.keyboard.press('Control+Shift+ArrowLeft');
  await newTab.keyboard.press('Control+Shift+ArrowLeft');
  await expect(newTab.getByRole('tab')).toHaveText(['Yandex', 'Main', 'Google', 'Social']);
  await expectSelected(newTab, 'Yandex');
  await newTab.reload();
  await expect(newTab.getByRole('tab')).toHaveText(['Yandex', 'Main', 'Google', 'Social']);
});

test('Delete asks before deleting a group with tiles', async ({ newTab }) => {
  await seed(newTab, sample);
  await tab(newTab, 'Yandex').click();
  await newTab.keyboard.press('Delete');
  const dialog = newTab.getByRole('dialog');
  await expect(dialog).toContainText('Delete "Yandex" and its 4 tiles?');
  await newTab.keyboard.press('Escape');
  await expect(newTab.getByRole('tab')).toHaveCount(4);
  await expectSelected(newTab, 'Yandex');
  await newTab.keyboard.press('Delete');
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(newTab.getByRole('tab')).toHaveText(['Main', 'Google', 'Social']);
  await expectSelected(newTab, 'Google');
});

test('Delete removes an empty group at once but never the last group', async ({ newTab }) => {
  await tab(newTab, 'Main').click();
  await newTab.keyboard.press('Delete');
  await expect(newTab.getByRole('tab')).toHaveText(['Main']);
  await expect(newTab.getByRole('status')).toHaveCount(0);
  await newTab.getByRole('button', { name: 'Add group' }).click();
  await newTab.getByLabel('New group name').fill('Reading');
  await newTab.getByLabel('New group name').press('Enter');
  await tab(newTab, 'Reading').click();
  await newTab.keyboard.press('Delete');
  await expect(newTab.getByRole('dialog')).toHaveCount(0);
  await expect(newTab.getByRole('tab')).toHaveText(['Main']);
  await expect(newTab.getByRole('status')).toContainText('Deleted group "Reading"');
  await expectSelected(newTab, 'Main');
});

test('while renaming, the keys edit the text instead', async ({ newTab }) => {
  await seed(newTab, sample);
  await tab(newTab, 'Main').dblclick();
  const field = newTab.getByLabel('Group name', { exact: true });
  for (const key of ['ArrowLeft', 'Control+Shift+ArrowRight', 'End', 'Home', 'Delete']) {
    await field.press(key);
  }
  await expect(field).toHaveValue('ain');
  await field.press('Escape');
  await expect(newTab.getByRole('tab')).toHaveText(['Main', 'Yandex', 'Google', 'Social']);
});

test('Delete right after Escape asks again, every time', async ({ newTab }) => {
  await seed(newTab, sample);
  await tab(newTab, 'Yandex').click();
  const dialog = newTab.getByRole('dialog');
  for (let round = 0; round < 5; round += 1) {
    await newTab.keyboard.press('Delete');
    await expect(dialog).toBeVisible();
    await newTab.keyboard.press('Escape');
    await newTab.keyboard.press('Delete');
    // Give a late "close" event from the old dialog time to arrive before checking.
    await newTab.waitForTimeout(150);
    await expect(dialog).toContainText('Delete "Yandex" and its 4 tiles?');
    await newTab.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  }
});
