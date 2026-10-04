import type { Locator, Page } from '@playwright/test';
import { expect, sample, seed, test } from './fixtures';

const names = [
  'Work',
  'News',
  'Developer tools',
  'Finance',
  'Travel plans',
  'Reading list',
  'Music',
  'Shopping',
  'Kids',
  'Recipes',
  'Photography',
  'Home and garden',
  'Learning',
  'Last group',
];
const manyGroups = {
  format: 'tabula',
  version: 1,
  groups: names.map((name, i) => ({ id: `g${i}`, name, tiles: [] })),
};

/** The many groups again, with enough tiles in the first one for the page to scroll. */
const tallPage = {
  ...manyGroups,
  groups: manyGroups.groups.map((group, i) =>
    i === 0
      ? {
          ...group,
          tiles: Array.from({ length: 12 }, (_, t) => ({
            id: `t${t}`,
            url: `https://site${t}.example.com`,
            title: `Site ${t}`,
          })),
        }
      : group,
  ),
};

const scroller = (page: Page) => page.getByTestId('group-scroller');
const tab = (page: Page, name: string) => page.getByRole('tab', { name, exact: true });
const fade = (bar: Locator, side: 'start' | 'end') =>
  bar.evaluate((el, s) => getComputedStyle(el).getPropertyValue(`--fade-${s}`).trim(), side);

async function centerY(locator: Locator): Promise<number> {
  const box = await locator.boundingBox();
  if (!box) throw new Error('expected a visible element');
  return box.y + box.height / 2;
}

/** Whether the element lies wholly inside the scroller's visible part. */
async function fullyShown(page: Page, locator: Locator): Promise<boolean> {
  const bar = await scroller(page).boundingBox();
  const box = await locator.boundingBox();
  if (!bar || !box) return false;
  return box.x >= bar.x - 0.5 && box.x + box.width <= bar.x + bar.width + 0.5;
}

test('groups, search and settings share one row; the theme lives in the settings menu', async ({
  newTab,
}) => {
  await seed(newTab, sample);
  const row = await centerY(newTab.getByRole('tablist', { name: 'Groups' }));
  expect(await centerY(newTab.getByRole('textbox', { name: 'Search tiles' }))).toBeCloseTo(row, 0);
  expect(await centerY(newTab.getByRole('button', { name: 'Settings' }))).toBeCloseTo(row, 0);
  await expect(newTab.getByRole('button', { name: /^Theme/ })).toHaveCount(0);
  await newTab.getByRole('button', { name: 'Settings' }).click();
  await expect(newTab.getByRole('group', { name: 'Theme' })).toBeVisible();
});

/** Room between the group bar's right edge and the search box's left edge. */
async function gapToSearch(page: Page): Promise<number> {
  const bar = await page.getByRole('tablist', { name: 'Groups' }).boundingBox();
  const search = await page.getByRole('search').boundingBox();
  if (!bar || !search) throw new Error('expected the group bar and the search box');
  return search.x - (bar.x + bar.width);
}

test('many groups stay on one line in a bar that reaches up to the search box', async ({
  newTab,
}) => {
  await newTab.setViewportSize({ width: 1280, height: 800 });
  await seed(newTab, manyGroups);
  const ys = await newTab
    .getByRole('tab')
    .evaluateAll((tabs) => tabs.map((t) => Math.round(t.getBoundingClientRect().y)));
  expect(new Set(ys).size).toBe(1);
  expect(await gapToSearch(newTab)).toBeCloseTo(32, 0);
  expect(await fullyShown(newTab, tab(newTab, 'Last group'))).toBe(false);
  await expect(newTab.getByRole('button', { name: 'Add group' })).toBeInViewport({ ratio: 1 });
});

test('a few groups keep a short bar and leave the space empty', async ({ newTab }) => {
  await newTab.setViewportSize({ width: 1280, height: 800 });
  await seed(newTab, sample);
  expect(await gapToSearch(newTab)).toBeGreaterThan(200);
});

test('the keyboard brings the selected group into view', async ({ newTab }) => {
  await seed(newTab, manyGroups);
  await tab(newTab, 'Work').click();
  await newTab.keyboard.press('End');
  await expect(tab(newTab, 'Last group')).toBeFocused();
  await expect.poll(() => fullyShown(newTab, tab(newTab, 'Last group'))).toBe(true);
  await newTab.keyboard.press('ArrowRight');
  await expect(tab(newTab, 'Work')).toBeFocused();
  await expect.poll(() => fullyShown(newTab, tab(newTab, 'Work'))).toBe(true);
});

test('clicking a half-hidden group scrolls it fully into view', async ({ newTab }) => {
  await seed(newTab, manyGroups);
  const visible = await newTab.getByRole('tab').evaluateAll(
    (tabs, barBox) => {
      const right = barBox.getBoundingClientRect().right;
      return tabs
        .find((t) => {
          const box = t.getBoundingClientRect();
          return box.left < right && box.right > right;
        })
        ?.textContent?.trim();
    },
    await scroller(newTab).elementHandle(),
  );
  if (!visible) throw new Error('expected a tab cut by the bar edge');
  await tab(newTab, visible).click({ position: { x: 4, y: 4 } });
  await expect.poll(() => fullyShown(newTab, tab(newTab, visible))).toBe(true);
});

test('the mouse wheel scrolls the group bar sideways, not the page', async ({ newTab }) => {
  await seed(newTab, manyGroups);
  await scroller(newTab).hover();
  await newTab.mouse.wheel(0, 300);
  await expect.poll(() => scroller(newTab).evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
  expect(await newTab.evaluate(() => window.scrollY)).toBe(0);
});

test('the wheel stops at either end of the group bar instead of scrolling the page', async ({
  newTab,
}) => {
  await seed(newTab, tallPage);
  const bar = scroller(newTab);
  await bar.evaluate((el) => {
    el.scrollLeft = el.scrollWidth;
  });
  await bar.hover();
  await newTab.mouse.wheel(0, 300);
  await newTab.waitForTimeout(300);
  expect(await newTab.evaluate(() => window.scrollY)).toBe(0);
  await bar.evaluate((el) => {
    el.scrollLeft = 0;
  });
  await newTab.evaluate(() => window.scrollTo(0, 20));
  await bar.hover();
  await newTab.mouse.wheel(0, -300);
  await newTab.waitForTimeout(300);
  expect(await newTab.evaluate(() => window.scrollY)).toBe(20);
});

test('over a bar whose groups all fit, the wheel scrolls the page', async ({ newTab }) => {
  await seed(newTab, { ...tallPage, groups: tallPage.groups.slice(0, 2) });
  await scroller(newTab).hover();
  await newTab.mouse.wheel(0, 300);
  await expect.poll(() => newTab.evaluate(() => window.scrollY)).toBeGreaterThan(0);
});

test('an edge fades only where groups are hidden', async ({ newTab }) => {
  await seed(newTab, manyGroups);
  const bar = scroller(newTab);
  await expect.poll(() => fade(bar, 'start')).toBe('0px');
  await expect.poll(() => fade(bar, 'end')).not.toBe('0px');
  await bar.evaluate((el) => {
    el.scrollLeft = el.scrollWidth;
  });
  await expect.poll(() => fade(bar, 'start')).not.toBe('0px');
  await expect.poll(() => fade(bar, 'end')).toBe('0px');
});

test('a few groups get no fade at all', async ({ newTab }) => {
  await seed(newTab, sample);
  const bar = scroller(newTab);
  expect(await fade(bar, 'start')).toBe('0px');
  expect(await fade(bar, 'end')).toBe('0px');
});
