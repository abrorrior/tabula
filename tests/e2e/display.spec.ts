import { expect, readStorage, sample, seed, test } from './fixtures';

test('first run shows one empty group named Main', async ({ newTab }) => {
  await expect(newTab.getByRole('tab')).toHaveText(['Main']);
  await expect(newTab.getByTestId('tile')).toHaveCount(0);
  await expect(newTab.getByText('This group is empty.')).toBeVisible();
});

test('shows groups in order and the first group tiles', async ({ newTab }) => {
  await seed(newTab, sample);
  await expect(newTab.getByRole('tab')).toHaveText(['Main', 'Yandex', 'Google', 'Social']);
  await expect(newTab.getByRole('tab', { name: 'Main' })).toHaveAttribute('aria-selected', 'true');
  await expect(newTab.getByTestId('tile-title')).toHaveText([
    'Internet Speed Test | Fast.com',
    'youtube.com',
    'Gmail',
    'GitHub',
    'Claude',
    'Your projects - Overleaf, Online LaTeX Editor',
  ]);
  await expect(newTab.getByTestId('tile-placeholder').nth(1)).toHaveText(
    /^\s*Y\s*youtube\.com\s*$/,
  );
});

test('tiles are plain links to the site', async ({ newTab }) => {
  await seed(newTab, sample);
  await expect(newTab.getByRole('link', { name: 'GitHub' })).toHaveAttribute(
    'href',
    'https://github.com',
  );
});

test('the selected group is remembered after reload', async ({ newTab }) => {
  await seed(newTab, sample);
  await newTab.getByRole('tab', { name: 'Yandex' }).click();
  await expect(newTab.getByTestId('tile')).toHaveCount(4);
  await expect.poll(() => readStorage(newTab, 'ui')).toEqual({ lastGroupId: 'g-yandex' });
  await newTab.reload();
  await expect(newTab.getByRole('tab', { name: 'Yandex' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
});

test('long and Cyrillic titles do not change tile size', async ({ newTab }) => {
  await seed(newTab, sample);
  await newTab.getByRole('tab', { name: 'Yandex' }).click();
  const boxes = await newTab
    .getByTestId('tile')
    .evaluateAll((els) =>
      els
        .map((el) => el.getBoundingClientRect())
        .map((r) => `${Math.round(r.width)}x${Math.round(r.height)}`),
    );
  expect(boxes).toHaveLength(4);
  expect(new Set(boxes).size).toBe(1);
});
