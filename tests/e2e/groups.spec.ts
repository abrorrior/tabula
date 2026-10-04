import { expect, openGroupMenu, readStorage, sample, seed, test } from './fixtures';

test('adds a group and switches to it', async ({ newTab }) => {
  await seed(newTab, sample);
  await newTab.getByRole('button', { name: 'Add group' }).click();
  await newTab.getByLabel('New group name').fill('Reading');
  await newTab.getByLabel('New group name').press('Enter');
  await expect(newTab.getByRole('tab')).toHaveText([
    'Main',
    'Yandex',
    'Google',
    'Social',
    'Reading',
  ]);
  await expect(newTab.getByRole('tab', { name: 'Reading' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(newTab.getByTestId('tile')).toHaveCount(0);
});

test('renames a group by double-click', async ({ newTab }) => {
  await seed(newTab, sample);
  await newTab.getByRole('tab', { name: 'Social' }).dblclick();
  await newTab.getByLabel('Group name', { exact: true }).fill('Friends');
  await newTab.getByLabel('Group name', { exact: true }).press('Enter');
  await expect(newTab.getByRole('tab')).toHaveText(['Main', 'Yandex', 'Google', 'Friends']);
});

test('Escape cancels a rename and an empty name is not accepted', async ({ newTab }) => {
  await seed(newTab, sample);
  await newTab.getByRole('tab', { name: 'Main' }).dblclick();
  const input = newTab.getByLabel('Group name', { exact: true });
  await input.fill('   ');
  await input.press('Enter');
  await expect(input).toBeVisible();
  await input.press('Escape');
  await expect(newTab.getByRole('tab')).toHaveText(['Main', 'Yandex', 'Google', 'Social']);
});

test('the rename field takes the place of the tab without moving the bar', async ({ newTab }) => {
  await seed(newTab, sample);
  const main = await newTab.getByRole('tab', { name: 'Main' }).boundingBox();
  const yandexBefore = await newTab.getByRole('tab', { name: 'Yandex' }).boundingBox();
  await newTab.getByRole('tab', { name: 'Main' }).dblclick();
  const field = await newTab.getByLabel('Group name', { exact: true }).boundingBox();
  const yandexAfter = await newTab.getByRole('tab', { name: 'Yandex' }).boundingBox();
  expect(field?.y).toBe(main?.y);
  expect(field?.height).toBe(main?.height);
  expect(field?.width).toBeLessThan(2 * (main?.width ?? 0));
  expect(yandexAfter?.y).toBe(yandexBefore?.y);
});

test('the new group field sits in the tab row', async ({ newTab }) => {
  await seed(newTab, sample);
  const social = await newTab.getByRole('tab', { name: 'Social' }).boundingBox();
  await newTab.getByRole('button', { name: 'Add group' }).click();
  const field = await newTab.getByLabel('New group name').boundingBox();
  expect(field?.y).toBe(social?.y);
  expect(field?.height).toBe(social?.height);
});

test('selecting a tab does not move the other tabs', async ({ newTab }) => {
  await seed(newTab, sample);
  const positions = () =>
    newTab.getByRole('tab').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().x));
  const before = await positions();
  await newTab.getByRole('tab', { name: 'Google' }).click();
  await expect(newTab.getByRole('tab', { name: 'Google' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  expect(await positions()).toEqual(before);
});

test('double-clicking near the right edge of a tab renames it', async ({ newTab }) => {
  await seed(newTab, sample);
  const box = await newTab.getByRole('tab', { name: 'Google' }).boundingBox();
  await newTab.mouse.move((box?.x ?? 0) + (box?.width ?? 0) - 6, (box?.y ?? 0) + 10);
  await newTab.mouse.down();
  await newTab.mouse.up();
  await newTab.waitForTimeout(150);
  await newTab.mouse.down({ clickCount: 2 });
  await newTab.mouse.up({ clickCount: 2 });
  await expect(newTab.getByLabel('Group name', { exact: true })).toHaveValue('Google');
});

test('clicking another tab while renaming saves and selects it', async ({ newTab }) => {
  await seed(newTab, sample);
  await newTab.getByRole('tab', { name: 'Main' }).dblclick();
  await newTab.getByLabel('Group name', { exact: true }).fill('Home');
  await newTab.getByRole('tab', { name: 'Yandex' }).click({ position: { x: 6, y: 10 } });
  await expect(newTab.getByRole('tab')).toHaveText(['Home', 'Yandex', 'Google', 'Social']);
  await expect(newTab.getByRole('tab', { name: 'Yandex' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
});

test('leaving the page mid-typing keeps the name field open', async ({ newTab }) => {
  await seed(newTab, sample);
  await newTab.getByRole('button', { name: 'Add group' }).click();
  const input = newTab.getByLabel('New group name');
  await input.fill('Wo');
  await input.evaluate((el) => {
    document.hasFocus = () => false;
    el.blur();
  });
  await expect(input).toHaveValue('Wo');
  await expect(newTab.getByRole('tab')).toHaveText(['Main', 'Yandex', 'Google', 'Social']);
});

test('renames from the group menu', async ({ newTab }) => {
  await seed(newTab, sample);
  await openGroupMenu(newTab);
  await newTab.getByRole('button', { name: 'Rename' }).click();
  await newTab.getByLabel('Group name', { exact: true }).fill('Home');
  await newTab.getByLabel('Group name', { exact: true }).press('Enter');
  await expect(newTab.getByRole('tab').first()).toHaveText('Home');
});

test('deletes a group with its tiles and undo restores it in place', async ({ newTab }) => {
  await seed(newTab, sample);
  await newTab.getByRole('tab', { name: 'Yandex' }).click();
  await openGroupMenu(newTab);
  await newTab.getByRole('button', { name: 'Delete', exact: true }).click();
  const dialog = newTab.getByRole('dialog');
  await expect(dialog).toContainText('Delete "Yandex" and its 4 tiles?');
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(newTab.getByRole('tab')).toHaveText(['Main', 'Google', 'Social']);
  await expect(newTab.getByRole('tab', { name: 'Google' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(newTab.getByRole('status')).toContainText('Deleted group "Yandex" and 4 tiles');
  await newTab.getByRole('button', { name: 'Undo' }).click();
  await expect(newTab.getByRole('tab')).toHaveText(['Main', 'Yandex', 'Google', 'Social']);
  await expect(newTab.getByRole('tab', { name: 'Yandex' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(newTab.getByTestId('tile')).toHaveCount(4);
  expect(await readStorage(newTab, 'data')).toMatchObject({
    groups: [{}, { name: 'Yandex' }, {}, {}],
  });
});

test('Cancel, Escape or an accidental Enter keeps a group with tiles', async ({ newTab }) => {
  await seed(newTab, sample);
  await newTab.getByRole('tab', { name: 'Yandex' }).click();
  const dialog = newTab.getByRole('dialog');
  for (const dismiss of ['Cancel', 'Escape', 'Enter']) {
    await openGroupMenu(newTab);
    await newTab.getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(dialog).toBeVisible();
    if (dismiss === 'Cancel') await dialog.getByRole('button', { name: 'Cancel' }).click();
    else await newTab.keyboard.press(dismiss);
    await expect(dialog).toBeHidden();
  }
  await expect(newTab.getByRole('tab')).toHaveText(['Main', 'Yandex', 'Google', 'Social']);
  await expect(newTab.getByTestId('tile')).toHaveCount(4);
});

test('an empty group is deleted without asking', async ({ newTab }) => {
  await seed(newTab, sample);
  await newTab.getByRole('button', { name: 'Add group' }).click();
  await newTab.getByLabel('New group name').fill('Reading');
  await newTab.getByLabel('New group name').press('Enter');
  await openGroupMenu(newTab);
  await newTab.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(newTab.getByRole('dialog')).toHaveCount(0);
  await expect(newTab.getByRole('tab')).toHaveText(['Main', 'Yandex', 'Google', 'Social']);
  await expect(newTab.getByRole('status')).toHaveText(/Deleted group "Reading"(?! and)/);
});

test('the last group cannot be deleted', async ({ newTab }) => {
  await openGroupMenu(newTab);
  await expect(newTab.getByRole('button', { name: 'Delete', exact: true })).toBeDisabled();
});

test('groups have no options button; the menu opens by right-click', async ({ newTab }) => {
  await seed(newTab, sample);
  await expect(newTab.getByRole('button', { name: 'Group options' })).toHaveCount(0);
  await openGroupMenu(newTab);
  await expect(newTab.getByRole('button', { name: 'Rename' })).toBeVisible();
  await newTab.keyboard.press('Escape');
  await expect(newTab.getByRole('button', { name: 'Rename' })).toBeHidden();
});

test('right-click renames that group without switching to it', async ({ newTab }) => {
  await seed(newTab, sample);
  await openGroupMenu(newTab, 'Google');
  await expect(newTab.getByRole('tab', { name: 'Main' })).toHaveAttribute('aria-selected', 'true');
  await newTab.getByRole('button', { name: 'Rename' }).click();
  await newTab.getByLabel('Group name', { exact: true }).fill('Search');
  await newTab.getByLabel('Group name', { exact: true }).press('Enter');
  await expect(newTab.getByRole('tab')).toHaveText(['Main', 'Yandex', 'Search', 'Social']);
  await expect(newTab.getByRole('tab', { name: 'Main' })).toHaveAttribute('aria-selected', 'true');
});

test('right-click deletes a group that is not selected', async ({ newTab }) => {
  await seed(newTab, sample);
  await openGroupMenu(newTab, 'Yandex');
  await newTab.getByRole('button', { name: 'Delete', exact: true }).click();
  const dialog = newTab.getByRole('dialog');
  await expect(dialog).toContainText('Delete "Yandex" and its 4 tiles?');
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(newTab.getByRole('tab')).toHaveText(['Main', 'Google', 'Social']);
  await expect(newTab.getByRole('tab', { name: 'Main' })).toHaveAttribute('aria-selected', 'true');
});

test('the group menu opens where the pointer is', async ({ newTab }) => {
  await seed(newTab, sample);
  const tab = await newTab.getByRole('tab', { name: 'Google' }).boundingBox();
  if (!tab) throw new Error('no tab');
  const x = tab.x + tab.width / 2;
  const y = tab.y + tab.height / 2;
  await newTab.mouse.click(x, y, { button: 'right' });
  const menu = await newTab.locator('#group-menu').boundingBox();
  expect(Math.abs((menu?.x ?? 0) - x)).toBeLessThan(2);
  expect(Math.abs((menu?.y ?? 0) - y)).toBeLessThan(6);
});

test('Shift+F10 and the menu key open the menu under the focused group', async ({ newTab }) => {
  await seed(newTab, sample);
  for (const key of ['Shift+F10', 'ContextMenu']) {
    await newTab.getByRole('tab', { name: 'Main' }).click();
    await newTab.keyboard.press('ArrowRight');
    await newTab.keyboard.press(key);
    await expect(newTab.getByRole('button', { name: 'Rename' })).toBeFocused();
    const tab = await newTab.getByRole('tab', { name: 'Yandex' }).boundingBox();
    const menu = await newTab.locator('#group-menu').boundingBox();
    expect(menu?.y ?? 0).toBeGreaterThanOrEqual((tab?.y ?? 0) + (tab?.height ?? 0));
    expect(Math.abs((menu?.x ?? 0) - (tab?.x ?? 0))).toBeLessThan(2);
    await newTab.keyboard.press('Escape');
    await expect(newTab.locator('#group-menu')).toBeHidden();
  }
});
