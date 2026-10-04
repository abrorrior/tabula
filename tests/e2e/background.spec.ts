import type { Page } from '@playwright/test';
import {
  docWith,
  dragWithMouse,
  expect,
  linkClicks,
  openNewTab,
  readStorage,
  seed,
  setAppearance,
  test,
  waitReady,
  watchLinkClicks,
} from './fixtures';

const tiles = (count: number) =>
  Array.from({ length: count }, (_, i) => ({
    id: `t${i}`,
    url: `https://site${i}.example.com`,
    title: `Site ${i}`,
  }));

async function openAppearance(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Appearance' }).click();
  await expect(page.getByRole('heading', { name: 'Appearance' })).toBeVisible();
}

async function choose(page: Page, group: string, choice: string): Promise<void> {
  await page.getByRole('group', { name: group }).getByText(choice, { exact: true }).click();
}

const canvas = (page: Page) => page.getByTestId('background-effect');

const stored = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('tabula-appearance') ?? '{}'));

async function savedIds(page: Page): Promise<string[]> {
  const data = (await readStorage(page, 'data')) as {
    groups: Array<{ tiles: Array<{ id: string }> }>;
  };
  return data.groups[0]?.tiles.map((tile) => tile.id) ?? [];
}

test.beforeEach(async ({ newTab }) => {
  await newTab.setViewportSize({ width: 1920, height: 1080 });
});

test('Background effect sits under Tile style, Off by default, and the choice is remembered', async ({
  newTab,
}) => {
  await seed(newTab, docWith(tiles(3)));
  await expect(canvas(newTab)).toHaveCount(0);
  await openAppearance(newTab);
  const effects = newTab.getByRole('group', { name: 'Background effect' });
  await expect(effects.getByRole('radio')).toHaveCount(6);
  await expect(newTab.getByRole('radio', { name: 'Off' })).toBeChecked();
  const style = await newTab.getByRole('group', { name: 'Tile style' }).boundingBox();
  const row = await effects.boundingBox();
  const slider = await newTab.getByRole('slider', { name: 'Tiles per row' }).boundingBox();
  if (!style || !row || !slider) throw new Error('expected the three rows');
  expect(style.y).toBeLessThan(row.y);
  expect(row.y).toBeLessThan(slider.y);
  await choose(newTab, 'Background effect', 'Spotlight');
  await expect(canvas(newTab)).toHaveCount(1);
  expect((await stored(newTab)).effect).toBe('spotlight');
  await newTab.reload();
  await waitReady(newTab);
  await expect(canvas(newTab)).toHaveCount(1);
  await openAppearance(newTab);
  await expect(newTab.getByRole('radio', { name: 'Spotlight' })).toBeChecked();
});

test('Horizon is Panorama only: dimmed in Classic, kept, and back with Panorama', async ({
  newTab,
}) => {
  await seed(newTab, docWith(tiles(3)));
  await openAppearance(newTab);
  await expect(newTab.getByRole('radio', { name: 'Horizon' })).toBeDisabled();
  await expect(newTab.getByText('Horizon is Panorama only.')).toBeVisible();
  await choose(newTab, 'Tile style', 'Panorama');
  await expect(newTab.getByRole('radio', { name: 'Horizon' })).toBeEnabled();
  await expect(newTab.getByText('Horizon is Panorama only.')).toHaveCount(0);
  await choose(newTab, 'Background effect', 'Horizon');
  await expect(canvas(newTab)).toHaveCount(1);
  await choose(newTab, 'Tile style', 'Classic');
  await expect(canvas(newTab)).toHaveCount(0);
  await expect(newTab.getByRole('radio', { name: 'Horizon' })).toBeChecked();
  await expect(newTab.getByRole('radio', { name: 'Horizon' })).toBeDisabled();
  expect(await newTab.evaluate(() => document.documentElement.dataset.effect)).toBe('off');
  expect((await stored(newTab)).effect).toBe('horizon');
  await choose(newTab, 'Tile style', 'Panorama');
  await expect(canvas(newTab)).toHaveCount(1);
  expect(await newTab.evaluate(() => document.documentElement.dataset.effect)).toBe('horizon');
});

test('another open New Tab follows the effect without a reload', async ({ context, newTab }) => {
  await seed(newTab, docWith(tiles(3)));
  const other = await openNewTab(context);
  await openAppearance(newTab);
  await choose(newTab, 'Background effect', 'Trail');
  await expect(canvas(other)).toHaveCount(1);
  await choose(newTab, 'Background effect', 'Off');
  await expect(canvas(other)).toHaveCount(0);
});

test('the canvas lies behind the page, draws while the pointer moves and rests after', async ({
  newTab,
}) => {
  await seed(newTab, docWith(tiles(3)));
  await setAppearance(newTab, { effect: 'spotlight' });
  await expect(canvas(newTab)).toHaveAttribute('aria-hidden', 'true');
  expect(
    await canvas(newTab).evaluate((element) => {
      const style = getComputedStyle(element);
      return [style.position, style.pointerEvents, Number(style.zIndex) < 0];
    }),
  ).toEqual(['fixed', 'none', true]);
  await expect(canvas(newTab)).not.toHaveAttribute('data-active', { timeout: 5000 });
  await newTab.mouse.move(300, 300);
  await newTab.mouse.move(900, 600, { steps: 10 });
  await expect(canvas(newTab)).toHaveAttribute('data-active', '');
  await expect(canvas(newTab)).not.toHaveAttribute('data-active', { timeout: 5000 });
});

test('the canvas covers the window, sharp, and refits after a resize', async ({ newTab }) => {
  await seed(newTab, docWith(tiles(3)));
  await setAppearance(newTab, { effect: 'magnet' });
  const size = () =>
    canvas(newTab).evaluate((element: HTMLCanvasElement) => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      return {
        fitsWindow:
          element.clientWidth >= document.documentElement.clientWidth &&
          element.clientWidth <= window.innerWidth &&
          element.clientHeight >= document.documentElement.clientHeight &&
          element.clientHeight <= window.innerHeight,
        sharp:
          element.width === Math.round(element.clientWidth * ratio) &&
          element.height === Math.round(element.clientHeight * ratio),
        width: element.clientWidth,
      };
    });
  await expect.poll(size).toMatchObject({ fitsWindow: true, sharp: true });
  await newTab.setViewportSize({ width: 1280, height: 800 });
  await expect.poll(size).toMatchObject({ fitsWindow: true, sharp: true });
  expect((await size()).width).toBeLessThanOrEqual(1280);
});

test('a theme switch makes a new canvas in the new colours', async ({ newTab }) => {
  await newTab.emulateMedia({ colorScheme: 'light' });
  await seed(newTab, docWith(tiles(3)));
  await setAppearance(newTab, { effect: 'trail' });
  const before = await canvas(newTab).elementHandle();
  if (!before) throw new Error('expected a canvas');
  await newTab.emulateMedia({ colorScheme: 'dark' });
  await expect.poll(() => before.evaluate((element) => element.isConnected)).toBe(false);
  await expect(canvas(newTab)).toHaveCount(1);
});

for (const tileStyle of ['classic', 'panorama'] as const) {
  test(`with an effect on, a click opens a tile and dragging reorders (${tileStyle})`, async ({
    newTab,
  }) => {
    await seed(newTab, docWith(tiles(6)));
    await setAppearance(newTab, { tileStyle, effect: 'magnet' });
    await watchLinkClicks(newTab);
    await newTab.getByTestId('tile').nth(1).getByRole('link').click();
    expect(await linkClicks(newTab)).toEqual(['https://site1.example.com']);
    await dragWithMouse(
      newTab,
      newTab.getByTestId('tile').nth(0),
      newTab.getByTestId('tile').nth(2),
    );
    await expect.poll(() => savedIds(newTab)).toEqual(['t1', 't2', 't0', 't3', 't4', 't5']);
  });
}

test('the star field is called Stars and stored as stars', async ({ newTab }) => {
  await seed(newTab, docWith(tiles(3)));
  await openAppearance(newTab);
  await choose(newTab, 'Background effect', 'Stars');
  await expect(canvas(newTab)).toHaveCount(1);
  expect((await stored(newTab)).effect).toBe('stars');
});

test('Stars keep drifting with the pointer while a tile is dragged', async ({ newTab }) => {
  await seed(newTab, docWith(tiles(6)));
  await setAppearance(newTab, { effect: 'stars' });
  await dragWithMouse(
    newTab,
    newTab.getByTestId('tile').nth(0),
    newTab.getByTestId('tile').nth(2),
    {
      release: false,
    },
  );
  await newTab.waitForTimeout(600);
  await newTab.mouse.move(1850, 900, { steps: 10 });
  await expect(canvas(newTab)).toHaveAttribute('data-active');
  await newTab.mouse.up();
});

test('Stars in Panorama move only the background; the wall stays straight', async ({ newTab }) => {
  await seed(newTab, docWith(tiles(6)));
  await setAppearance(newTab, { tileStyle: 'panorama', effect: 'stars' });
  await newTab.mouse.move(960, 540);
  await newTab.mouse.move(1850, 540, { steps: 10 });
  await expect(canvas(newTab)).toHaveAttribute('data-active');
  await newTab.waitForTimeout(500);
  expect(
    await newTab
      .getByRole('list', { name: 'Tiles' })
      .evaluate((element) => getComputedStyle(element).transform),
  ).toBe('none');
});

for (const tileStyle of ['classic', 'panorama'] as const) {
  test(`the header controls and "+" boxes are frosted over the effect (${tileStyle})`, async ({
    newTab,
  }) => {
    await seed(newTab, docWith(tiles(2)));
    await setAppearance(newTab, { tileStyle, effect: 'stars' });
    const frosted = [
      newTab.getByRole('textbox', { name: 'Search tiles' }),
      newTab.getByRole('tablist', { name: 'Groups' }),
      newTab.getByRole('button', { name: 'Settings' }),
      newTab.getByRole('button', { name: 'Add tile' }),
    ];
    for (const control of frosted) {
      expect(await control.evaluate((element) => getComputedStyle(element).backdropFilter)).toMatch(
        /blur/,
      );
    }
  });
}

test('the search icon stays visible on the frosted search box', async ({ newTab }) => {
  await seed(newTab, docWith(tiles(2)));
  await setAppearance(newTab, { effect: 'stars' });
  const icon = newTab
    .getByRole('textbox', { name: 'Search tiles' })
    .locator('xpath=preceding-sibling::*[local-name()="svg"]');
  // Hit-testing follows painting order: let the icon take the pointer and ask what is on top.
  const onTop = await icon.evaluate((element) => {
    (element as SVGElement).style.pointerEvents = 'auto';
    const box = element.getBoundingClientRect();
    const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
    return hit !== null && element.contains(hit);
  });
  expect(onTop).toBe(true);
});
