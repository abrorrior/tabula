import type { Page } from '@playwright/test';
import {
  dragWithMouse,
  expect,
  openGroupMenu,
  readStorage,
  sample,
  seed,
  test,
  waitReady,
} from './fixtures';

const ORDER = ['Main', 'Yandex', 'Google', 'Social'];
const manyGroups = {
  format: 'tabula',
  version: 1,
  groups: Array.from({ length: 14 }, (_, i) => ({
    id: `g${i}`,
    name: i === 0 ? 'Work' : `Group number ${i}`,
    tiles: [],
  })),
};

const tab = (page: Page, name: string) => page.getByRole('tab', { name, exact: true });
const tabs = (page: Page) => page.getByRole('tab');
const bar = (page: Page) => page.getByTestId('group-scroller');

async function savedNames(page: Page): Promise<string[]> {
  const data = (await readStorage(page, 'data')) as { groups: Array<{ name: string }> };
  return data.groups.map((group) => group.name);
}

async function centre(page: Page, name: string): Promise<{ x: number; y: number }> {
  const box = await tab(page, name).boundingBox();
  if (!box) throw new Error(`tab ${name} is not visible`);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

test('dragging a tab forwards reorders, and the order survives a reload', async ({ newTab }) => {
  await seed(newTab, sample);
  await dragWithMouse(newTab, tab(newTab, 'Main'), tab(newTab, 'Google'));
  await expect(tabs(newTab)).toHaveText(['Yandex', 'Google', 'Main', 'Social']);
  await expect.poll(() => savedNames(newTab)).toEqual(['Yandex', 'Google', 'Main', 'Social']);
  await newTab.reload();
  await waitReady(newTab);
  await expect(tabs(newTab)).toHaveText(['Yandex', 'Google', 'Main', 'Social']);
});

test('dragging a tab backwards reorders', async ({ newTab }) => {
  await seed(newTab, sample);
  await dragWithMouse(newTab, tab(newTab, 'Social'), tab(newTab, 'Main'));
  await expect(tabs(newTab)).toHaveText(['Social', 'Main', 'Yandex', 'Google']);
  await expect.poll(() => savedNames(newTab)).toEqual(['Social', 'Main', 'Yandex', 'Google']);
});

test('mid-drag the tab is lifted and the others already show the new order', async ({ newTab }) => {
  await seed(newTab, sample);
  await dragWithMouse(newTab, tab(newTab, 'Social'), tab(newTab, 'Yandex'), { release: false });
  await expect(tabs(newTab)).toHaveText(['Main', 'Social', 'Yandex', 'Google']);
  await expect(newTab.locator('.live-tab.is-lifted')).toHaveText('Social');
  expect(await savedNames(newTab)).toEqual(ORDER);
  await newTab.mouse.up();
  await expect(newTab.locator('.live-tab.is-lifted')).toHaveCount(0);
  await expect.poll(() => savedNames(newTab)).toEqual(['Main', 'Social', 'Yandex', 'Google']);
});

test('Escape mid-drag puts the tabs back, saves nothing and keeps the search', async ({
  newTab,
}) => {
  await seed(newTab, sample);
  await newTab.getByRole('textbox', { name: 'Search tiles' }).fill('git');
  await dragWithMouse(newTab, tab(newTab, 'Main'), tab(newTab, 'Social'), { release: false });
  await newTab.keyboard.press('Escape');
  await expect(tabs(newTab)).toHaveText(ORDER);
  await newTab.mouse.up();
  await expect(newTab.getByRole('textbox', { name: 'Search tiles' })).toHaveValue('git');
  expect(await savedNames(newTab)).toEqual(ORDER);
});

test('a short press still selects, double-click renames and right-click opens the menu', async ({
  newTab,
}) => {
  await seed(newTab, sample);
  const google = await centre(newTab, 'Google');
  await newTab.mouse.move(google.x, google.y);
  await newTab.mouse.down();
  await newTab.mouse.move(google.x + 4, google.y);
  await newTab.mouse.up();
  await expect(tab(newTab, 'Google')).toHaveAttribute('aria-selected', 'true');
  await expect(tab(newTab, 'Google')).toBeFocused();
  await newTab.keyboard.press('ArrowRight');
  await expect(tab(newTab, 'Social')).toHaveAttribute('aria-selected', 'true');
  await tab(newTab, 'Main').dblclick();
  await expect(newTab.getByLabel('Group name', { exact: true })).toBeVisible();
  await newTab.keyboard.press('Escape');
  await openGroupMenu(newTab, 'Yandex');
  await expect(newTab.getByRole('button', { name: 'Rename' })).toBeVisible();
});

test('a mouse press focuses the tab without the keyboard focus ring', async ({ newTab }) => {
  await seed(newTab, sample);
  await tab(newTab, 'Google').click();
  await expect(tab(newTab, 'Google')).toBeFocused();
  expect(await tab(newTab, 'Google').evaluate((el) => el.matches(':focus-visible'))).toBe(false);
  await dragWithMouse(newTab, tab(newTab, 'Social'), tab(newTab, 'Yandex'), { release: false });
  expect(await tab(newTab, 'Social').evaluate((el) => el.matches(':focus-visible'))).toBe(false);
  await newTab.mouse.up();
});

test('a drag that starts as the second press of a double-click does not open rename', async ({
  newTab,
}) => {
  await seed(newTab, sample);
  const social = await centre(newTab, 'Social');
  await tab(newTab, 'Social').click();
  await newTab.mouse.down({ clickCount: 2 });
  // A short drag that stays in the tab's own slot, so the release lands on the same button.
  await newTab.mouse.move(social.x + 15, social.y, { steps: 5 });
  await newTab.mouse.up({ clickCount: 2 });
  await expect(tabs(newTab)).toHaveText(ORDER);
  await expect(newTab.getByLabel('Group name', { exact: true })).toHaveCount(0);
});

test('pressing another tab while renaming saves the name and selects that tab', async ({
  newTab,
}) => {
  await seed(newTab, sample);
  await tab(newTab, 'Main').dblclick();
  await newTab.getByLabel('Group name', { exact: true }).fill('Home');
  await tab(newTab, 'Yandex').click();
  await expect(tabs(newTab)).toHaveText(['Home', 'Yandex', 'Google', 'Social']);
  await expect(tab(newTab, 'Yandex')).toHaveAttribute('aria-selected', 'true');
});

test('a drop does not switch the shown group, and the next click does', async ({ newTab }) => {
  await seed(newTab, sample);
  await dragWithMouse(newTab, tab(newTab, 'Google'), tab(newTab, 'Main'));
  await expect(tabs(newTab)).toHaveText(['Google', 'Main', 'Yandex', 'Social']);
  await expect(tab(newTab, 'Main')).toHaveAttribute('aria-selected', 'true');
  await tab(newTab, 'Google').click();
  await expect(tab(newTab, 'Google')).toHaveAttribute('aria-selected', 'true');
});

test('dragging away from the bar keeps the tab in its row and drops at the preview slot', async ({
  newTab,
}) => {
  await seed(newTab, sample);
  const main = await centre(newTab, 'Main');
  const google = await centre(newTab, 'Google');
  await newTab.mouse.move(main.x, main.y);
  await newTab.mouse.down();
  await newTab.mouse.move(google.x, main.y + 200, { steps: 12 });
  const held = await centre(newTab, 'Main');
  expect(Math.abs(held.y - main.y)).toBeLessThan(2);
  await newTab.mouse.up();
  await expect(tabs(newTab)).toHaveText(['Yandex', 'Google', 'Main', 'Social']);
});

test('holding a tab near the end of a long bar scrolls it and drops past hidden groups', async ({
  newTab,
}) => {
  await newTab.setViewportSize({ width: 1280, height: 800 });
  await seed(newTab, manyGroups);
  const edges = await bar(newTab).boundingBox();
  if (!edges) throw new Error('no group bar');
  const work = await centre(newTab, 'Work');
  await newTab.mouse.move(work.x, work.y);
  await newTab.mouse.down();
  await newTab.mouse.move(edges.x + edges.width - 10, work.y, { steps: 12 });
  await expect
    .poll(() => bar(newTab).evaluate((el) => el.scrollLeft >= el.scrollWidth - el.clientWidth - 1))
    .toBe(true);
  await newTab.mouse.up();
  await expect.poll(async () => (await savedNames(newTab)).at(-1)).toBe('Work');
});

test('scrolling the bar with the wheel mid-drag moves the preview with it', async ({ newTab }) => {
  await newTab.setViewportSize({ width: 1280, height: 800 });
  await seed(newTab, manyGroups);
  const work = await centre(newTab, 'Work');
  await newTab.mouse.move(work.x, work.y);
  await newTab.mouse.down();
  await newTab.mouse.move(work.x + 20, work.y, { steps: 4 });
  await newTab.mouse.wheel(0, 2000);
  await expect.poll(() => bar(newTab).evaluate((el) => el.scrollLeft)).toBeGreaterThan(500);
  await newTab.mouse.move(work.x + 21, work.y);
  await newTab.mouse.up();
  await expect.poll(async () => (await savedNames(newTab)).indexOf('Work')).toBeGreaterThan(3);
});

/** Animations running on the group tabs right now (the neighbours' glide). */
const tabAnimations = (page: Page) =>
  page.evaluate(
    () => [...document.querySelectorAll('.live-tab')].flatMap((el) => el.getAnimations()).length,
  );

test('moving a group makes the other tabs glide', async ({ newTab }) => {
  await seed(newTab, sample);
  await tab(newTab, 'Main').click();
  await newTab.keyboard.press('Control+Shift+ArrowRight');
  await expect(tabs(newTab)).toHaveText(['Yandex', 'Main', 'Google', 'Social']);
  expect(await tabAnimations(newTab)).toBeGreaterThan(0);
});

test('with reduced motion the tabs jump to their places instead of gliding', async ({ newTab }) => {
  await newTab.emulateMedia({ reducedMotion: 'reduce' });
  await seed(newTab, sample);
  await tab(newTab, 'Main').click();
  await newTab.keyboard.press('Control+Shift+ArrowRight');
  await expect(tabs(newTab)).toHaveText(['Yandex', 'Main', 'Google', 'Social']);
  expect(await tabAnimations(newTab)).toBe(0);
});
