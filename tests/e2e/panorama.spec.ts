import type { Page } from '@playwright/test';
import {
  docWith,
  dragWithMouse,
  expect,
  linkClicks,
  openNewTab,
  readStorage,
  sample,
  seed,
  setAppearance,
  shotColor,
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

const tileStyle = (page: Page) => page.evaluate(() => document.documentElement.dataset.tileStyle);

const background = (page: Page) =>
  page.evaluate(() => getComputedStyle(document.body).backgroundColor);

test.beforeEach(async ({ newTab }) => {
  await newTab.setViewportSize({ width: 1920, height: 1080 });
});

test('Tile style is the first Appearance choice, Classic by default, Panorama remembered', async ({
  newTab,
}) => {
  await seed(newTab, docWith(tiles(7)));
  await openAppearance(newTab);
  await expect(newTab.getByRole('radio', { name: 'Classic' })).toBeChecked();
  const style = await newTab.getByRole('group', { name: 'Tile style' }).boundingBox();
  const slider = await newTab.getByRole('slider', { name: 'Tiles per row' }).boundingBox();
  if (!style || !slider) throw new Error('expected the Tile style row and the slider');
  expect(style.y).toBeLessThan(slider.y);
  await choose(newTab, 'Tile style', 'Panorama');
  expect(await tileStyle(newTab)).toBe('panorama');
  expect(
    await newTab.evaluate(() => JSON.parse(localStorage.getItem('tabula-appearance') ?? '{}')),
  ).toEqual({ tileStyle: 'panorama', perRow: 3, titles: 'picture', width: 'wide', effect: 'off' });
  await newTab.reload();
  await waitReady(newTab);
  expect(await tileStyle(newTab)).toBe('panorama');
  await openAppearance(newTab);
  await expect(newTab.getByRole('radio', { name: 'Panorama' })).toBeChecked();
});

test('the stored tile style is on the page before the app starts', async ({ newTab }) => {
  await seed(newTab, docWith(tiles(3)));
  // Module scripts (the app) run after the document turns "interactive"; head scripts before.
  await newTab.addInitScript(() => {
    document.addEventListener('readystatechange', () => {
      if (document.readyState === 'interactive') {
        (globalThis as unknown as { bootStyle?: string }).bootStyle =
          document.documentElement.dataset.tileStyle;
      }
    });
  });
  await setAppearance(newTab, { tileStyle: 'panorama' });
  expect(
    await newTab.evaluate(() => (globalThis as unknown as { bootStyle?: string }).bootStyle),
  ).toBe('panorama');
});

test('another open New Tab switches style without a reload', async ({ context, newTab }) => {
  await seed(newTab, docWith(tiles(3)));
  const other = await openNewTab(context);
  await openAppearance(newTab);
  await choose(newTab, 'Tile style', 'Panorama');
  await expect.poll(() => tileStyle(other)).toBe('panorama');
});

test('Panorama turns the page into the room, in light and dark', async ({ newTab }) => {
  await seed(newTab, docWith(tiles(3)));
  const colours: Record<string, string> = {};
  for (const scheme of ['light', 'dark'] as const) {
    await newTab.emulateMedia({ colorScheme: scheme });
    await setAppearance(newTab, { tileStyle: 'classic' });
    colours[`classic-${scheme}`] = await background(newTab);
    await setAppearance(newTab, { tileStyle: 'panorama' });
    colours[`panorama-${scheme}`] = await background(newTab);
  }
  expect(colours['panorama-light']).not.toBe(colours['classic-light']);
  expect(colours['panorama-dark']).not.toBe(colours['classic-dark']);
  expect(colours['panorama-dark']).not.toBe(colours['panorama-light']);
});

const MAIN = [
  'Internet Speed Test | Fast.com',
  'youtube.com',
  'Gmail',
  'GitHub',
  'Claude',
  'Your projects - Overleaf, Online LaTeX Editor',
] as const;

const wall = (page: Page) => page.getByRole('list', { name: 'Tiles' });
const slot = (page: Page, index: number) => wall(page).locator(`li[data-slot="${index}"]`);
const tileAt = (page: Page, index: number) => slot(page, index).getByTestId('tile');
const opacity = (locator: ReturnType<Page['locator']>) =>
  locator.evaluate((e) => getComputedStyle(e).opacity);

/** Switches to Panorama (plus any other choices), reloads, and waits until the wall stands. */
async function usePanorama(page: Page, extra: object = {}): Promise<void> {
  await setAppearance(page, { tileStyle: 'panorama', ...extra });
  await expect(page.locator('.panorama-wall').first()).toHaveAttribute('data-ready', '');
}

/** Tile titles in the order the wall shows them (its DOM order may lag while tiles glide). */
async function wallTitles(page: Page, list = wall(page)): Promise<string[]> {
  return list.locator('li[data-tile-id]').evaluateAll((items) =>
    items
      .map((item) => ({
        slot: Number((item as HTMLElement).dataset.slot),
        title: item.querySelector('[data-testid="tile-title"]')?.textContent?.trim() ?? '',
      }))
      .sort((a, b) => a.slot - b.slot)
      .map((item) => item.title),
  );
}

/** Tiles in the first row: those whose centre is above the bottom of the highest tile (the
    wall's rows bow towards the eye, so they are not level). */
async function firstRowCount(page: Page): Promise<number> {
  const boxes = await page.getByTestId('tile').evaluateAll((elements) =>
    elements.map((e) => {
      const box = e.getBoundingClientRect();
      return { centre: box.top + box.height / 2, bottom: box.bottom };
    }),
  );
  const highest = boxes.reduce((a, b) => (b.centre < a.centre ? b : a));
  return boxes.filter((box) => box.centre < highest.bottom).length;
}

/** How far the middle tile of the row starting at `slot` sits above its left neighbour. */
async function bow(page: Page, slot: number): Promise<number> {
  return wall(page).evaluate((list, first) => {
    const centre = (index: number) => {
      const box = list
        .querySelector(`li[data-slot="${index}"] [data-testid="tile"]`)
        ?.getBoundingClientRect();
      if (!box) throw new Error(`no tile in slot ${index}`);
      return box.top + box.height / 2;
    };
    return centre(first) - centre(first + 1);
  }, slot);
}

test('Panorama stands the open group on the wall and a click opens the link', async ({
  newTab,
}) => {
  await seed(newTab, sample);
  await usePanorama(newTab);
  await expect(wall(newTab)).toHaveClass(/panorama-wall/);
  expect(await wallTitles(newTab)).toEqual([...MAIN]);
  await watchLinkClicks(newTab);
  await tileAt(newTab, 1).click();
  expect(await linkClicks(newTab)).toEqual(['http://youtube.com']);
});

for (const width of [1920, 800]) {
  test(`both styles show the same tiles per row at ${width} px`, async ({ newTab }) => {
    await newTab.setViewportSize({ width, height: 1000 });
    await seed(newTab, docWith(tiles(14)));
    for (const perRow of [3, 7]) {
      await setAppearance(newTab, { tileStyle: 'classic', perRow });
      const classic = await firstRowCount(newTab);
      await usePanorama(newTab, { perRow });
      expect(await firstRowCount(newTab)).toBe(classic);
    }
  });
}

test('the whole row stays inside the page area', async ({ newTab }) => {
  await seed(newTab, docWith(tiles(4)));
  await usePanorama(newTab, { perRow: 2, width: 'full' });
  const area = await wall(newTab).boundingBox();
  if (!area) throw new Error('no wall');
  const boxes = await wall(newTab)
    .locator('li[data-tile-id]')
    .evaluateAll((items) => items.map((item) => item.getBoundingClientRect().toJSON() as DOMRect));
  for (const box of boxes) {
    expect(box.left).toBeGreaterThanOrEqual(area.x - 1);
    expect(box.right).toBeLessThanOrEqual(area.x + area.width + 1);
  }
});

test('the wall is seen from one eye that follows the scrolling', async ({ newTab }) => {
  await newTab.setViewportSize({ width: 1280, height: 800 });
  await seed(newTab, docWith(tiles(18)));
  await usePanorama(newTab, { perRow: 3 });
  // Row 2 is below the eye: its middle tile is further away, so it is pulled up towards the eye.
  expect(await bow(newTab, 3)).toBeGreaterThan(8);
  // Scrolled below the eye, the same row is pulled down instead.
  const top = await slot(newTab, 3).evaluate((e) => e.getBoundingClientRect().bottom);
  await newTab.evaluate((y) => window.scrollBy(0, y), top);
  await expect.poll(() => bow(newTab, 3)).toBeLessThan(-8);
});

test('the wall stands without a ResizeObserver loop error', async ({ newTab }) => {
  await newTab.context().addInitScript(() => {
    const errors: string[] = [];
    (globalThis as unknown as { pageErrors: string[] }).pageErrors = errors;
    window.addEventListener('error', (event) => errors.push(event.message));
  });
  await seed(newTab, docWith(tiles(6)));
  await usePanorama(newTab, { perRow: 3 });
  await newTab.waitForTimeout(300);
  expect(
    await newTab.evaluate(() => (globalThis as unknown as { pageErrors: string[] }).pageErrors),
  ).toEqual([]);
});

test('rows make room for titles below the pictures', async ({ newTab }) => {
  await seed(newTab, docWith(tiles(4)));
  await usePanorama(newTab, { titles: 'below' });
  const title = await tileAt(newTab, 0).getByTestId('tile-title').boundingBox();
  const below = await tileAt(newTab, 3).boundingBox();
  if (!title || !below) throw new Error('expected two rows');
  expect(below.y).toBeGreaterThan(title.y + title.height);
});

test('no transitions run when the wall first stands', async ({ newTab }) => {
  await seed(newTab, docWith(tiles(6)));
  await usePanorama(newTab, { titles: 'below' });
  const running = await newTab.evaluate(
    () =>
      document
        .getAnimations()
        .filter(
          (animation) =>
            animation.effect instanceof KeyframeEffect &&
            animation.effect.target instanceof Element &&
            animation.effect.target.closest('.panorama-wall'),
        ).length,
  );
  expect(running).toBe(0);
});

/** Where a tile appears on screen, rounded to half a pixel. */
async function placeOf(locator: ReturnType<Page['locator']>): Promise<number[]> {
  const box = await locator.boundingBox();
  if (!box) throw new Error('not visible');
  return [box.x, box.y, box.width, box.height].map((value) => Math.round(value * 2) / 2);
}

test('hover lights a tile with a glow in its own colour and leaves it in place', async ({
  newTab,
}) => {
  await seed(newTab, sample);
  await usePanorama(newTab);
  const item = slot(newTab, 0);
  const before = await placeOf(tileAt(newTab, 0));
  await tileAt(newTab, 0).hover();
  await expect.poll(() => opacity(item.locator('.wall-glow'))).toBe('1');
  await newTab.waitForTimeout(650);
  expect(await placeOf(tileAt(newTab, 0))).toEqual(before);
  const hue = await item.evaluate((e) => (e as HTMLElement).style.getPropertyValue('--hue').trim());
  expect(await item.getByTestId('tile-placeholder').getAttribute('style')).toContain(` ${hue});`);
});

test('edit and retake buttons appear on hover and work on the wall', async ({ newTab, site }) => {
  await seed(newTab, docWith([{ id: 't1', url: site.url('/red'), title: 'Red' }]));
  await usePanorama(newTab);
  const retake = newTab.getByRole('button', { name: 'Retake screenshot of Red' });
  expect(await opacity(retake)).toBe('0');
  await tileAt(newTab, 0).hover();
  await expect.poll(() => opacity(retake)).toBe('1');
  await retake.click();
  await expect(newTab.getByText('Screenshot of Red updated.')).toBeVisible({ timeout: 30_000 });
  expect(await shotColor(newTab, 't1')).not.toBeNull();
  await tileAt(newTab, 0).hover();
  await newTab.getByRole('button', { name: 'Edit Red' }).click();
  await expect(newTab.getByRole('dialog', { name: 'Edit tile' })).toBeVisible();
});

/** Data-slot of every "+" box on the wall. */
const addSlots = (page: Page) =>
  wall(page)
    .locator('li.add-box')
    .evaluateAll((items) => items.map((e) => (e as HTMLElement).dataset.slot));

test('"+" boxes fill the rest of the last row, and an empty group shows the message', async ({
  newTab,
}) => {
  await seed(newTab, sample);
  await usePanorama(newTab);
  expect(await addSlots(newTab)).toEqual(['6', '7', '8']);
  await expect(wall(newTab).locator('li.add-box svg')).toHaveCount(3);
  const add = wall(newTab).getByRole('button', { name: 'Add tile' });
  await expect(add).toHaveCount(1);
  await expect(slot(newTab, 6).getByRole('button', { name: 'Add tile' })).toBeVisible();
  await seed(newTab, docWith(tiles(4)));
  expect(await addSlots(newTab)).toEqual(['4', '5']);
  await seed(newTab, {
    format: 'tabula',
    version: 1,
    groups: [{ id: 'g1', name: 'Empty', tiles: [] }],
  });
  await expect(wall(newTab)).toHaveAttribute('data-ready', '');
  expect(await addSlots(newTab)).toEqual(['0', '1', '2']);
  await expect(add).toBeVisible();
  await expect(
    newTab.getByText('This group is empty. Add your first tile with the + button.'),
  ).toBeVisible();
});

test('every "+" box adds a tile', async ({ newTab }) => {
  await seed(newTab, sample);
  await usePanorama(newTab);
  await slot(newTab, 8).click();
  await expect(newTab.getByRole('dialog', { name: 'Add tile' })).toBeVisible();
});

test('only the tiles are mirrored: no floor band under the wall', async ({ newTab }) => {
  await seed(newTab, docWith(tiles(4)));
  await usePanorama(newTab);
  const floor = await wall(newTab).evaluate((list) => getComputedStyle(list, '::before').content);
  expect(floor).toBe('none');
});

test('the last row is mirrored on the floor', async ({ newTab }) => {
  await seed(newTab, docWith(tiles(4)));
  await usePanorama(newTab);
  const reflection = (index: number) =>
    slot(newTab, index)
      .locator('.tile-picture')
      .evaluate((e) => getComputedStyle(e).getPropertyValue('-webkit-box-reflect'));
  expect(await reflection(0)).toBe('none');
  expect(await reflection(3)).not.toBe('none');
});

test('the add box alone in the last row is not covered by a reflection', async ({ newTab }) => {
  await seed(newTab, sample);
  await usePanorama(newTab);
  for (const index of [3, 4, 5]) {
    const reflection = await slot(newTab, index)
      .locator('.tile-picture')
      .evaluate((e) => getComputedStyle(e).getPropertyValue('-webkit-box-reflect'));
    expect(reflection).toBe('none');
  }
});

const MAIN_IDS = ['t-fast', 't-youtube', 't-gmail', 't-github', 't-claude', 't-overleaf'];

async function savedIds(page: Page): Promise<string[]> {
  const data = (await readStorage(page, 'data')) as {
    groups: Array<{ tiles: Array<{ id: string }> }>;
  };
  return data.groups[0]?.tiles.map((tile) => tile.id) ?? [];
}

const dragging = (page: Page) =>
  page.evaluate(() => document.documentElement.hasAttribute('data-dragging'));

test('dragging on the wall shows the new order first and saves it once on release', async ({
  newTab,
}) => {
  await seed(newTab, sample);
  await usePanorama(newTab);
  const moved = [MAIN[1], MAIN[2], MAIN[0], MAIN[3], MAIN[4], MAIN[5]];
  await dragWithMouse(newTab, tileAt(newTab, 0), tileAt(newTab, 2), { release: false });
  await expect.poll(() => wallTitles(newTab)).toEqual(moved);
  expect(await savedIds(newTab)).toEqual(MAIN_IDS);
  await newTab.mouse.up();
  await expect
    .poll(() => savedIds(newTab))
    .toEqual(['t-youtube', 't-gmail', 't-fast', 't-github', 't-claude', 't-overleaf']);
  await newTab.reload();
  await waitReady(newTab);
  await expect.poll(() => wallTitles(newTab)).toEqual(moved);
});

test('dragging backwards across rows on the wall', async ({ newTab }) => {
  await seed(newTab, sample);
  await usePanorama(newTab);
  await dragWithMouse(newTab, tileAt(newTab, 4), tileAt(newTab, 0));
  await expect
    .poll(() => wallTitles(newTab))
    .toEqual([MAIN[4], MAIN[0], MAIN[1], MAIN[2], MAIN[3], MAIN[5]]);
});

test('Escape on the wall puts the tiles back, saves nothing, and the release opens nothing', async ({
  newTab,
}) => {
  await seed(newTab, sample);
  await usePanorama(newTab);
  await watchLinkClicks(newTab);
  await dragWithMouse(newTab, tileAt(newTab, 0), tileAt(newTab, 2), { release: false });
  await expect.poll(async () => (await wallTitles(newTab))[2]).toBe(MAIN[0]);
  await newTab.keyboard.press('Escape');
  await expect.poll(() => wallTitles(newTab)).toEqual([...MAIN]);
  expect(await dragging(newTab)).toBe(false);
  await newTab.mouse.up();
  expect(await linkClicks(newTab)).toEqual([]);
  expect(await savedIds(newTab)).toEqual(MAIN_IDS);
});

test('a short press on the wall opens the link, a drop does not', async ({ newTab }) => {
  await seed(newTab, sample);
  await usePanorama(newTab);
  await watchLinkClicks(newTab);
  const box = await tileAt(newTab, 0).boundingBox();
  if (!box) throw new Error('no tile');
  await newTab.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await newTab.mouse.down();
  await newTab.mouse.move(box.x + box.width / 2 + 3, box.y + box.height / 2);
  await newTab.mouse.up();
  expect(await linkClicks(newTab)).toEqual(['http://fast.com']);
  await dragWithMouse(newTab, tileAt(newTab, 0), tileAt(newTab, 2));
  await expect.poll(() => savedIds(newTab)).not.toEqual(MAIN_IDS);
  expect(await linkClicks(newTab)).toEqual(['http://fast.com']);
});

test('middle-click on the wall does not start a drag', async ({ newTab }) => {
  await seed(newTab, sample);
  await usePanorama(newTab);
  const a = await tileAt(newTab, 0).boundingBox();
  const b = await tileAt(newTab, 2).boundingBox();
  if (!a || !b) throw new Error('no tile');
  await newTab.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await newTab.mouse.down({ button: 'middle' });
  await newTab.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 12 });
  expect(await dragging(newTab)).toBe(false);
  await newTab.mouse.up({ button: 'middle' });
  expect(await wallTitles(newTab)).toEqual([...MAIN]);
});

test('dropping on the add box moves a tile to the end of the wall', async ({ newTab }) => {
  await seed(newTab, sample);
  await usePanorama(newTab);
  await dragWithMouse(
    newTab,
    tileAt(newTab, 0),
    wall(newTab).getByRole('button', { name: 'Add tile' }),
  );
  await expect
    .poll(() => wallTitles(newTab))
    .toEqual([MAIN[1], MAIN[2], MAIN[3], MAIN[4], MAIN[5], MAIN[0]]);
});

test('dragging near the bottom edge of the wall scrolls the page', async ({ newTab }) => {
  await newTab.setViewportSize({ width: 1280, height: 600 });
  await seed(newTab, docWith(tiles(24)));
  await usePanorama(newTab);
  const box = await tileAt(newTab, 0).boundingBox();
  if (!box) throw new Error('no tile');
  await newTab.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await newTab.mouse.down();
  await newTab.mouse.move(box.x + box.width / 2, 590, { steps: 12 });
  await expect.poll(() => newTab.evaluate(() => window.scrollY)).toBeGreaterThan(400);
  await newTab.mouse.move(box.x + box.width / 2, 300, { steps: 6 });
  await newTab.mouse.up();
  await expect.poll(async () => (await savedIds(newTab)).indexOf('t0')).toBeGreaterThan(3);
});

test('the held tile comes off the wall, glows, hides its buttons, and leans into the move', async ({
  newTab,
}) => {
  await seed(newTab, sample);
  await usePanorama(newTab);
  await dragWithMouse(newTab, tileAt(newTab, 0), tileAt(newTab, 1), { release: false });
  const lifted = wall(newTab).locator('li.is-lifted');
  await expect(lifted).toHaveCount(1);
  await expect.poll(() => opacity(lifted.locator('.wall-glow'))).toBe('1');
  await expect(lifted.getByRole('button').first()).toBeHidden();
  const leaning = await newTab.evaluate(async () => {
    const item = document.querySelector<HTMLElement>('li.is-lifted');
    if (!item) return '';
    const box = item.getBoundingClientRect();
    let x = box.left + box.width / 2;
    const y = box.top + box.height / 2;
    for (let step = 0; step < 3; step += 1) {
      x += 30;
      window.dispatchEvent(
        new PointerEvent('pointermove', { clientX: x, clientY: y, pointerType: 'mouse' }),
      );
    }
    await new Promise(requestAnimationFrame);
    return item.style.transform;
  });
  expect(Number(/rotateY\((-?[\d.]+)deg\)/.exec(leaning)?.[1])).toBeGreaterThan(0);
  await expect
    .poll(() => lifted.evaluate((e) => (e as HTMLElement).style.transform))
    .toContain('rotateY(0deg)');
  await newTab.mouse.up();
  await expect(lifted).toHaveCount(0);
});

test('the held tile keeps the size it had on the wall', async ({ newTab }) => {
  await seed(newTab, sample);
  await usePanorama(newTab);
  const [, , width, height] = await placeOf(slot(newTab, 1));
  await dragWithMouse(newTab, tileAt(newTab, 1), tileAt(newTab, 0), { release: false });
  const lifted = wall(newTab).locator('li.is-lifted');
  await newTab.waitForTimeout(400);
  const [, , heldWidth, heldHeight] = await placeOf(lifted);
  await newTab.mouse.up();
  expect(Math.abs((heldWidth ?? 0) / (width ?? 1) - 1)).toBeLessThan(0.03);
  expect(Math.abs((heldHeight ?? 0) / (height ?? 1) - 1)).toBeLessThan(0.03);
});

test('after a drop, Tab follows the new order once the tiles settle', async ({ newTab }) => {
  await seed(newTab, sample);
  await usePanorama(newTab);
  const moved = [MAIN[1], MAIN[2], MAIN[0], MAIN[3], MAIN[4], MAIN[5]];
  await dragWithMouse(newTab, tileAt(newTab, 0), tileAt(newTab, 2));
  await expect.poll(() => wallTitles(newTab)).toEqual(moved);
  await expect(wall(newTab).getByTestId('tile-title')).toHaveText(moved);
});

test('picking up an outer tile keeps it under the pointer from the first frame', async ({
  newTab,
}) => {
  await seed(newTab, docWith(tiles(10)));
  await usePanorama(newTab, { perRow: 5 });
  const box = await tileAt(newTab, 0).boundingBox();
  if (!box) throw new Error('no tile');
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await newTab.mouse.move(x, y);
  await newTab.mouse.down();
  await newTab.mouse.move(x + 12, y, { steps: 3 });
  const centres = await newTab.evaluate(async () => {
    const samples: number[] = [];
    for (let frame = 0; frame < 8; frame += 1) {
      const item = document.querySelector('li.is-lifted');
      const rect = item?.getBoundingClientRect();
      samples.push(rect ? rect.left + rect.width / 2 : Number.NaN);
      await new Promise(requestAnimationFrame);
    }
    return samples;
  });
  await newTab.mouse.up();
  for (const centre of centres) expect(Math.abs(centre - (x + 12))).toBeLessThan(40);
});

test('the trash button deletes a tile from the wall', async ({ newTab }) => {
  await seed(newTab, sample);
  await usePanorama(newTab);
  await tileAt(newTab, 3).hover();
  await newTab.getByRole('button', { name: 'Delete GitHub' }).click();
  await expect.poll(() => wallTitles(newTab)).toEqual(MAIN.filter((title) => title !== 'GitHub'));
});

test('the held tile glides to a quick pointer move within 50 ms', async ({ newTab }) => {
  await seed(newTab, sample);
  await usePanorama(newTab);
  await dragWithMouse(newTab, tileAt(newTab, 0), tileAt(newTab, 1), { release: false });
  const result = await newTab.evaluate(async () => {
    const item = document.querySelector('li.is-lifted');
    if (!item) return { glide: Number.NaN, behind: Number.NaN };
    await Promise.all(item.getAnimations().map((animation) => animation.finished));
    const box = item.getBoundingClientRect();
    const target = box.left + box.width / 2 + 200;
    window.dispatchEvent(
      new PointerEvent('pointermove', {
        clientX: target,
        clientY: box.top + box.height / 2,
        pointerType: 'mouse',
      }),
    );
    await new Promise(requestAnimationFrame);
    const glides = item.getAnimations();
    const glide = Math.max(
      ...glides.map((animation) => Number(animation.effect?.getTiming().duration)),
    );
    await Promise.all(glides.map((animation) => animation.finished));
    const now = item.getBoundingClientRect();
    return { glide, behind: Math.abs(now.left + now.width / 2 - target) };
  });
  await newTab.mouse.up();
  expect(result.glide).toBeLessThanOrEqual(50);
  expect(result.behind).toBeLessThan(20);
});

test('switching groups shows the new group at once, as in Classic, and a click opens', async ({
  newTab,
}) => {
  await seed(newTab, sample);
  await usePanorama(newTab);
  await watchLinkClicks(newTab);
  const running = await newTab.evaluate(async () => {
    const tab = [...document.querySelectorAll<HTMLElement>('[role="tab"]')].find(
      (element) => element.textContent?.trim() === 'Yandex',
    );
    if (!tab) throw new Error('no tab');
    tab.click();
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
    return document
      .getAnimations()
      .filter(
        (animation) =>
          animation.effect instanceof KeyframeEffect &&
          animation.effect.target instanceof Element &&
          animation.effect.target.closest('.panorama-wall'),
      ).length;
  });
  expect(running).toBe(0);
  const titles = await wallTitles(newTab);
  expect(titles).toHaveLength(4);
  expect(titles[1]).toBe('Yandex Music');
  await tileAt(newTab, 1).click();
  expect(await linkClicks(newTab)).toEqual(['https://music.yandex.com/']);
});

test('a tile added on the wall appears in its slot', async ({ newTab }) => {
  await seed(newTab, sample);
  await usePanorama(newTab);
  await wall(newTab).getByRole('button', { name: 'Add tile' }).click();
  const dialog = newTab.getByRole('dialog', { name: 'Add tile' });
  await dialog.getByLabel('Web address').fill('wikipedia.org');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect.poll(async () => (await wallTitles(newTab))[6]).toBe('wikipedia.org');
});

test('search results stand on the wall with their group names, no add box, no dragging', async ({
  newTab,
}) => {
  await seed(newTab, sample);
  await usePanorama(newTab);
  await watchLinkClicks(newTab);
  const search = newTab.getByRole('textbox', { name: 'Search tiles' });
  const results = newTab.getByRole('list', { name: 'Search results' });
  await search.fill('go');
  await expect(results).toHaveClass(/panorama-wall/);
  await expect
    .poll(() => wallTitles(newTab, results))
    .toEqual([
      'Google Drive',
      'Google Docs',
      'Google Translate',
      expect.stringMatching(/^Yandex Maps/),
    ]);
  await expect(results.getByTestId('search-hit-group')).toHaveText([
    'Google',
    'Google',
    'Google',
    'Yandex',
  ]);
  await expect(newTab.getByRole('button', { name: 'Add tile' })).toHaveCount(0);
  const box = await results.locator('li[data-slot="0"]').boundingBox();
  if (!box) throw new Error('no result');
  await newTab.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await newTab.mouse.down();
  await newTab.mouse.move(box.x + box.width / 2 + 80, box.y + box.height / 2, { steps: 6 });
  expect(await dragging(newTab)).toBe(false);
  await newTab.mouse.up();
  await search.fill('goo');
  await expect
    .poll(() => wallTitles(newTab, results))
    .toEqual(['Google Drive', 'Google Docs', 'Google Translate']);
});

const PIXEL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

for (const scheme of ['light', 'dark'] as const) {
  test(`a 60-tile group with screenshots drags across rows (${scheme})`, async ({ newTab }) => {
    await newTab.emulateMedia({ colorScheme: scheme });
    await newTab.evaluate(async (image) => {
      const items: Record<string, unknown> = {};
      for (let i = 0; i < 60; i += 1) {
        items[`shot:t${i}`] = {
          url: `https://site${i}.example.com`,
          capturedAt: 1,
          width: 800,
          image,
        };
      }
      await (
        globalThis as unknown as {
          chrome: { storage: { local: { set(items: object): Promise<void> } } };
        }
      ).chrome.storage.local.set(items);
    }, PIXEL);
    await seed(newTab, docWith(tiles(60)));
    await usePanorama(newTab);
    await expect(wall(newTab).getByTestId('tile-image')).toHaveCount(60);
    await dragWithMouse(newTab, tileAt(newTab, 0), tileAt(newTab, 4));
    await expect.poll(async () => (await savedIds(newTab)).indexOf('t0')).toBe(4);
  });
}

test('a middle-click opens nothing here and leaves no tile lifted', async ({ newTab }) => {
  await seed(newTab, sample);
  await usePanorama(newTab);
  await watchLinkClicks(newTab);
  await tileAt(newTab, 1).click({ button: 'middle' });
  await newTab.mouse.move(1, 1);
  expect(await linkClicks(newTab)).toEqual([]);
  await newTab.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
  );
  const glow = slot(newTab, 1).locator('.wall-glow');
  await expect
    .poll(() =>
      glow.evaluate((e) =>
        e.getAnimations().length > 0 ? 'running' : getComputedStyle(e).opacity,
      ),
    )
    .toBe('0');
});

test('keyboard focus on a tile link lights it with the glow and leaves it in place', async ({
  newTab,
}) => {
  await seed(newTab, sample);
  await usePanorama(newTab);
  await newTab.getByRole('textbox', { name: 'Search tiles' }).click();
  let slotIndex = -1;
  for (let presses = 0; presses < 20 && slotIndex < 0; presses += 1) {
    await newTab.keyboard.press('Tab');
    slotIndex = await newTab.evaluate(() => {
      const item = document.activeElement?.closest('.wall-item');
      return item ? Number((item as HTMLElement).dataset.slot) : -1;
    });
  }
  expect(slotIndex).toBeGreaterThanOrEqual(0);
  await newTab.mouse.move(1, 1);
  await expect.poll(() => opacity(slot(newTab, slotIndex).locator('.wall-glow'))).toBe('1');
  const before = await placeOf(slot(newTab, slotIndex));
  await newTab.waitForTimeout(650);
  expect(await placeOf(slot(newTab, slotIndex))).toEqual(before);
});

test.describe('with scrollbars that take up width', () => {
  test.use({ scrollbars: true });

  test('resizing the window never starts a ResizeObserver loop', async ({ newTab }) => {
    await newTab.addInitScript(() => {
      const seen: string[] = [];
      (window as unknown as { seen: string[] }).seen = seen;
      window.addEventListener('error', (event) => seen.push(String(event.message)));
    });
    for (const count of [3, 6]) {
      await seed(newTab, docWith(tiles(count)));
      await usePanorama(newTab, { perRow: 3 });
      // Sweeps across the widths where the wall's height crosses the window's height.
      for (let width = 700; width <= 1900; width += 20) {
        await newTab.setViewportSize({ width, height: 900 });
        await newTab.waitForTimeout(40);
      }
      await newTab.waitForTimeout(300);
      expect(await newTab.evaluate(() => (window as unknown as { seen: string[] }).seen)).toEqual(
        [],
      );
    }
  });
});
