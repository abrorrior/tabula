import { expect, openNewTab, readStorage, sample, seed, test } from './fixtures';

test('adds a tile to the end of the current group', async ({ newTab }) => {
  await seed(newTab, sample);
  await newTab.getByRole('button', { name: 'Add tile' }).click();
  const dialog = newTab.getByRole('dialog', { name: 'Add tile' });
  await dialog.getByLabel('Web address').fill('wikipedia.org');
  await dialog.getByLabel('Title (optional)').fill('Wikipedia');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog).toBeHidden();
  await expect(newTab.getByTestId('tile-title').last()).toHaveText('Wikipedia');
  await expect(newTab.getByRole('link', { name: 'Wikipedia' })).toHaveAttribute(
    'href',
    'https://wikipedia.org',
  );
});

test('Enter saves the form; the title may be empty', async ({ newTab }) => {
  await newTab.getByRole('button', { name: 'Add tile' }).click();
  await newTab.getByLabel('Web address').fill('github.com');
  await newTab.getByLabel('Web address').press('Enter');
  await expect(newTab.getByTestId('tile-title')).toHaveText(['github.com']);
});

test('Escape closes the form without saving', async ({ newTab }) => {
  await newTab.getByRole('button', { name: 'Add tile' }).click();
  await newTab.getByLabel('Web address').fill('github.com');
  await newTab.keyboard.press('Escape');
  await expect(newTab.getByRole('dialog')).toBeHidden();
  await expect(newTab.getByTestId('tile')).toHaveCount(0);
});

test('an invalid address shows an error and adds nothing', async ({ newTab }) => {
  await newTab.getByRole('button', { name: 'Add tile' }).click();
  await newTab.getByLabel('Web address').fill('javascript:alert(1)');
  await newTab.getByRole('button', { name: 'Save' }).click();
  await expect(newTab.getByRole('alert')).toHaveText('Enter a web address, like github.com');
  await expect(newTab.getByRole('dialog')).toBeVisible();
  await expect(newTab.getByTestId('tile')).toHaveCount(0);
});

test('edits a tile title and address', async ({ newTab }) => {
  await seed(newTab, sample);
  await newTab.getByRole('button', { name: 'Edit GitHub' }).click();
  const dialog = newTab.getByRole('dialog', { name: 'Edit tile' });
  await expect(dialog.getByLabel('Web address')).toHaveValue('https://github.com');
  await dialog.getByLabel('Title (optional)').fill('My GitHub');
  await dialog.getByLabel('Web address').fill('github.com/anthropics');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(newTab.getByRole('link', { name: 'My GitHub' })).toHaveAttribute(
    'href',
    'https://github.com/anthropics',
  );
  await expect(newTab.getByTestId('tile-title').nth(3)).toHaveText('My GitHub');
});

test('saving a title-only edit keeps the stored address byte-identical', async ({ newTab }) => {
  await seed(newTab, sample);
  await newTab.getByRole('button', { name: 'Edit GitHub' }).click();
  const dialog = newTab.getByRole('dialog', { name: 'Edit tile' });
  await dialog.getByLabel('Title (optional)').fill('My GitHub');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(newTab.getByTestId('tile-title').nth(3)).toHaveText('My GitHub');
  expect(await readStorage(newTab, 'data')).toMatchObject({
    groups: [
      { tiles: [{}, {}, {}, { title: 'My GitHub', url: 'https://github.com' }, {}, {}] },
      {},
      {},
      {},
    ],
  });
});

test('moves a tile to the end of another group', async ({ newTab }) => {
  await seed(newTab, sample);
  await newTab.getByRole('button', { name: 'Edit GitHub' }).click();
  await newTab.getByLabel('Group', { exact: true }).selectOption({ label: 'Social' });
  await newTab.getByRole('button', { name: 'Save' }).click();
  await expect(newTab.getByRole('link', { name: 'GitHub' })).toHaveCount(0);
  await newTab.getByRole('tab', { name: 'Social' }).click();
  await expect(newTab.getByTestId('tile-title')).toHaveText([
    'LinkedIn',
    'Reddit',
    'Medium',
    'GitHub',
  ]);
});

test('deletes a tile and undo puts it back in place', async ({ newTab }) => {
  await seed(newTab, sample);
  await newTab.getByRole('button', { name: 'Edit Gmail' }).click();
  await newTab.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(newTab.getByRole('link', { name: 'Gmail' })).toHaveCount(0);
  await expect(newTab.getByRole('status')).toContainText('Deleted "Gmail"');
  await newTab.getByRole('button', { name: 'Undo' }).click();
  await expect(newTab.getByTestId('tile-title').nth(2)).toHaveText('Gmail');
  await expect(newTab.getByRole('status')).toHaveCount(0);
});

test('changes appear in other open new tabs', async ({ context, newTab }) => {
  const other = await openNewTab(context);
  await newTab.getByRole('button', { name: 'Add tile' }).click();
  await newTab.getByLabel('Web address').fill('github.com');
  await newTab.getByRole('button', { name: 'Save' }).click();
  await expect(other.getByTestId('tile-title')).toHaveText(['github.com']);
  expect(await readStorage(other, 'data')).toMatchObject({
    groups: [{ tiles: [{ url: 'https://github.com' }] }],
  });
});

test('saving a tile deleted in another tab says so and does not bring it back', async ({
  context,
  newTab,
}) => {
  await seed(newTab, sample);
  const other = await openNewTab(context);
  await newTab.getByRole('button', { name: 'Edit GitHub' }).click();
  await other.getByRole('button', { name: 'Edit GitHub' }).click();
  await other.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(newTab.getByRole('link', { name: 'GitHub' })).toHaveCount(0);
  await newTab
    .getByRole('dialog', { name: 'Edit tile' })
    .getByRole('button', { name: 'Save' })
    .click();
  await expect(newTab.getByRole('status')).toContainText('That item no longer exists.');
  await expect(newTab.getByRole('link', { name: 'GitHub' })).toHaveCount(0);
  expect(JSON.stringify(await readStorage(newTab, 'data'))).not.toContain('t-github');
});

test('the trash button deletes a tile in one click, and Undo brings it back', async ({
  newTab,
}) => {
  await seed(newTab, sample);
  await newTab.getByTestId('tile').nth(3).hover();
  await newTab.getByRole('button', { name: 'Delete GitHub' }).click();
  await expect(newTab.getByRole('link', { name: 'GitHub' })).toHaveCount(0);
  await expect(newTab.getByRole('dialog')).toHaveCount(0);
  await newTab.getByRole('button', { name: 'Undo' }).click();
  await expect(newTab.getByTestId('tile-title').nth(3)).toHaveText('GitHub');
});

test('a tile shows Delete, Retake and Edit from left to right; Delete turns red on hover', async ({
  newTab,
}) => {
  await seed(newTab, sample);
  const tile = newTab.getByTestId('tile').nth(3);
  await tile.hover();
  const xs = [];
  for (const name of ['Delete GitHub', 'Retake screenshot of GitHub', 'Edit GitHub']) {
    const box = await tile.getByRole('button', { name }).boundingBox();
    if (!box) throw new Error(`no ${name}`);
    xs.push(box.x);
  }
  expect(xs[0]).toBeLessThan(xs[1] ?? 0);
  expect(xs[1]).toBeLessThan(xs[2] ?? 0);
  const trash = tile.getByRole('button', { name: 'Delete GitHub' });
  await trash.hover();
  const danger = await newTab.evaluate(() => {
    const probe = document.createElement('span');
    probe.className = 'text-danger';
    document.body.append(probe);
    const colour = getComputedStyle(probe).color;
    probe.remove();
    return colour;
  });
  await expect(trash).toHaveCSS('color', danger);
});

test('deleting with the keyboard moves focus to the next tile, or to "+" after the last', async ({
  newTab,
}) => {
  await seed(newTab, sample);
  await newTab.getByRole('link', { name: 'GitHub' }).focus();
  await newTab.keyboard.press('Tab');
  await expect(newTab.getByRole('button', { name: 'Delete GitHub' })).toBeFocused();
  await newTab.keyboard.press('Enter');
  await expect(newTab.getByRole('link', { name: 'GitHub' })).toHaveCount(0);
  await expect(newTab.getByRole('link', { name: 'Claude' })).toBeFocused();
  const last = newTab.getByTestId('tile').last();
  await last.getByRole('link').focus();
  await newTab.keyboard.press('Tab');
  await newTab.keyboard.press('Enter');
  await expect(newTab.getByRole('button', { name: 'Add tile' })).toBeFocused();
});

test('Delete in the form hands focus to the next tile, or to "+" after the last', async ({
  newTab,
}) => {
  await seed(newTab, sample);
  const dialog = newTab.getByRole('dialog', { name: 'Edit tile' });
  await newTab.getByRole('button', { name: 'Edit GitHub' }).focus();
  await newTab.keyboard.press('Enter');
  await dialog.getByRole('button', { name: 'Delete', exact: true }).focus();
  await newTab.keyboard.press('Enter');
  await expect(newTab.getByRole('link', { name: 'GitHub' })).toHaveCount(0);
  await expect(newTab.getByRole('link', { name: 'Claude' })).toBeFocused();
  await newTab
    .getByTestId('tile')
    .last()
    .getByRole('button', { name: /^Edit / })
    .focus();
  await newTab.keyboard.press('Enter');
  await dialog.getByRole('button', { name: 'Delete', exact: true }).focus();
  await newTab.keyboard.press('Enter');
  await expect(newTab.getByRole('button', { name: 'Add tile' })).toBeFocused();
});

test('Save in the form puts focus back on the tile, or on "+" after adding', async ({ newTab }) => {
  await seed(newTab, sample);
  await newTab.getByRole('button', { name: 'Edit GitHub' }).focus();
  await newTab.keyboard.press('Enter');
  await newTab.getByLabel('Title (optional)').fill('My GitHub');
  await newTab.keyboard.press('Enter');
  await expect(newTab.getByRole('button', { name: 'Edit My GitHub' })).toBeFocused();
  await newTab.getByRole('button', { name: 'Add tile' }).focus();
  await newTab.keyboard.press('Enter');
  await newTab.getByLabel('Web address').fill('wikipedia.org');
  await newTab.keyboard.press('Enter');
  await expect(newTab.getByTestId('tile-title').last()).toHaveText('wikipedia.org');
  await expect(newTab.getByRole('button', { name: 'Add tile' })).toBeFocused();
});

test('Save that moves a tile to another group hands focus to the next tile', async ({ newTab }) => {
  await seed(newTab, sample);
  await newTab.getByRole('button', { name: 'Edit GitHub' }).focus();
  await newTab.keyboard.press('Enter');
  await newTab.getByLabel('Group', { exact: true }).selectOption({ label: 'Social' });
  await newTab.getByRole('button', { name: 'Save' }).focus();
  await newTab.keyboard.press('Enter');
  await expect(newTab.getByRole('link', { name: 'GitHub' })).toHaveCount(0);
  await expect(newTab.getByRole('link', { name: 'Claude' })).toBeFocused();
});
