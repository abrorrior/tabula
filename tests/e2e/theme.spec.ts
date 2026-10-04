import type { Page } from '@playwright/test';
import { expect, openNewTab, sample, seed, test, waitReady } from './fixtures';

const background = (page: Page) =>
  page.evaluate(() => getComputedStyle(document.body).backgroundColor);

type ThemeName = 'System' | 'Light' | 'Dark';

async function pickTheme(page: Page, name: ThemeName): Promise<void> {
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('group', { name: 'Theme' }).getByRole('button', { name }).click();
  await page.keyboard.press('Escape');
}

/** Opens the settings menu, expects `name` to be the marked theme, and closes the menu. */
async function expectChosen(page: Page, name: ThemeName): Promise<void> {
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(
    page.getByRole('group', { name: 'Theme' }).getByRole('button', { pressed: true }),
  ).toHaveAccessibleName(name);
  await page.keyboard.press('Escape');
}

async function darkAndLight(page: Page): Promise<{ dark: string; light: string }> {
  await page.emulateMedia({ colorScheme: 'light' });
  const light = await background(page);
  await page.emulateMedia({ colorScheme: 'dark' });
  const dark = await background(page);
  return { dark, light };
}

test('System follows the system theme by default', async ({ newTab }) => {
  const { dark, light } = await darkAndLight(newTab);
  expect(dark).not.toBe(light);
  await expectChosen(newTab, 'System');
});

test('Light overrides a dark system theme and survives a reload', async ({ newTab }) => {
  const { light } = await darkAndLight(newTab);
  await pickTheme(newTab, 'Light');
  expect(await background(newTab)).toBe(light);
  await expectChosen(newTab, 'Light');
  await newTab.reload();
  await waitReady(newTab);
  expect(await background(newTab)).toBe(light);
});

test('Dark overrides a light system theme, and System follows it again', async ({ newTab }) => {
  const { dark, light } = await darkAndLight(newTab);
  await newTab.emulateMedia({ colorScheme: 'light' });
  await pickTheme(newTab, 'Dark');
  expect(await background(newTab)).toBe(dark);
  await pickTheme(newTab, 'System');
  expect(await background(newTab)).toBe(light);
});

test('the menu marks the current choice and stays open while choosing', async ({ newTab }) => {
  await newTab.getByRole('button', { name: 'Settings' }).click();
  const theme = newTab.getByRole('group', { name: 'Theme' });
  await theme.getByRole('button', { name: 'Dark' }).click();
  await expect(theme).toBeVisible();
  await expect(theme.getByRole('button', { name: 'Dark' })).toHaveAttribute('aria-pressed', 'true');
  await expect(theme.getByRole('button', { name: 'Light' })).toHaveAttribute(
    'aria-pressed',
    'false',
  );
});

test('other open new tabs switch too', async ({ context, newTab }) => {
  const { light } = await darkAndLight(newTab);
  const other = await openNewTab(context);
  await other.emulateMedia({ colorScheme: 'dark' });
  await pickTheme(newTab, 'Light');
  await expect.poll(() => background(other)).toBe(light);
  await expectChosen(other, 'Light');
});

test('the chosen theme is applied before the app starts', async ({ newTab }) => {
  await pickTheme(newTab, 'Light');
  await newTab.addInitScript(() => {
    document.addEventListener('readystatechange', () => {
      if (document.readyState === 'interactive') {
        (globalThis as { earlyTheme?: string }).earlyTheme = document.documentElement.dataset.theme;
      }
    });
  });
  await newTab.reload();
  await waitReady(newTab);
  expect(await newTab.evaluate(() => (globalThis as { earlyTheme?: string }).earlyTheme)).toBe(
    'light',
  );
});

test('tiles change color together with the page when switching', async ({ newTab }) => {
  await seed(newTab, sample);
  const tileColor = () =>
    newTab
      .getByTestId('tile')
      .first()
      .locator('a')
      .first()
      .evaluate((el) => getComputedStyle(el).backgroundColor);
  await newTab.emulateMedia({ colorScheme: 'light' });
  const lightTile = await tileColor();
  await newTab.emulateMedia({ colorScheme: 'dark' });
  await pickTheme(newTab, 'Light');
  expect(await tileColor()).toBe(lightTile);
  await expect
    .poll(() =>
      newTab
        .getByTestId('tile')
        .first()
        .locator('a')
        .first()
        .evaluate((el) => getComputedStyle(el).transitionDuration),
    )
    .not.toBe('0s');
});
