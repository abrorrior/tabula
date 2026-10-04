import type { Page } from '@playwright/test';
import {
  docWith,
  dragWithMouse,
  expect,
  linkClicks,
  readStorage,
  sample,
  seed,
  setAppearance,
  test,
  watchLinkClicks,
  writeData,
} from './fixtures';

const MAIN = [
  'Internet Speed Test | Fast.com',
  'youtube.com',
  'Gmail',
  'GitHub',
  'Claude',
  'Your projects - Overleaf, Online LaTeX Editor',
] as const;
const MAIN_IDS = ['t-fast', 't-youtube', 't-gmail', 't-github', 't-claude', 't-overleaf'];

const tiles = (page: Page) => page.getByTestId('tile');
const titles = (page: Page) => page.getByTestId('tile-title');

async function savedMainIds(page: Page): Promise<string[]> {
  const data = (await readStorage(page, 'data')) as {
    groups: Array<{ tiles: Array<{ id: string }> }>;
  };
  return data.groups[0]?.tiles.map((tile) => tile.id) ?? [];
}

test('dragging a tile forwards reorders and the order is saved', async ({ newTab }) => {
  await seed(newTab, sample);
  await dragWithMouse(newTab, tiles(newTab).nth(0), tiles(newTab).nth(2));
  await expect(titles(newTab)).toHaveText([MAIN[1], MAIN[2], MAIN[0], MAIN[3], MAIN[4], MAIN[5]]);
  await expect
    .poll(() => savedMainIds(newTab))
    .toEqual(['t-youtube', 't-gmail', 't-fast', 't-github', 't-claude', 't-overleaf']);
  await newTab.reload();
  await expect(titles(newTab).first()).toHaveText(MAIN[1]);
});

test('dragging a tile backwards', async ({ newTab }) => {
  await seed(newTab, sample);
  await dragWithMouse(newTab, tiles(newTab).nth(3), tiles(newTab).nth(0));
  await expect(titles(newTab)).toHaveText([MAIN[3], MAIN[0], MAIN[1], MAIN[2], MAIN[4], MAIN[5]]);
});

test('the other tiles make room while dragging, before the drop', async ({ newTab }) => {
  await seed(newTab, sample);
  await dragWithMouse(newTab, tiles(newTab).nth(0), tiles(newTab).nth(2), { release: false });
  await expect(titles(newTab)).toHaveText([MAIN[1], MAIN[2], MAIN[0], MAIN[3], MAIN[4], MAIN[5]]);
  expect(await savedMainIds(newTab)).toEqual(MAIN_IDS);
  await newTab.mouse.up();
});

test('a short press still opens the link', async ({ newTab }) => {
  await seed(newTab, sample);
  await watchLinkClicks(newTab);
  const box = await tiles(newTab).nth(0).boundingBox();
  if (!box) throw new Error('no tile');
  await newTab.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await newTab.mouse.down();
  await newTab.mouse.move(box.x + box.width / 2 + 3, box.y + box.height / 2);
  await newTab.mouse.up();
  expect(await linkClicks(newTab)).toEqual(['http://fast.com']);
});

test('a drop does not open the link', async ({ newTab }) => {
  await seed(newTab, sample);
  await watchLinkClicks(newTab);
  await dragWithMouse(newTab, tiles(newTab).nth(0), tiles(newTab).nth(2));
  await expect(titles(newTab).nth(2)).toHaveText(MAIN[0]);
  expect(await linkClicks(newTab)).toEqual([]);
});

test('dropping the last tile on the add box keeps the order and saves nothing', async ({
  newTab,
}) => {
  await seed(newTab, sample);
  await dragWithMouse(
    newTab,
    tiles(newTab).nth(5),
    newTab.getByRole('button', { name: 'Add tile' }),
  );
  await expect(titles(newTab)).toHaveText(MAIN);
  expect(await savedMainIds(newTab)).toEqual(MAIN_IDS);
});

test('dropping a tile on the add box moves it to the end', async ({ newTab }) => {
  await seed(newTab, sample);
  await dragWithMouse(
    newTab,
    tiles(newTab).nth(0),
    newTab.getByRole('button', { name: 'Add tile' }),
  );
  await expect(titles(newTab)).toHaveText([MAIN[1], MAIN[2], MAIN[3], MAIN[4], MAIN[5], MAIN[0]]);
});

test('middle-click does not start a drag', async ({ newTab }) => {
  await seed(newTab, sample);
  const a = await tiles(newTab).nth(0).boundingBox();
  const b = await tiles(newTab).nth(2).boundingBox();
  if (!a || !b) throw new Error('no tile');
  await newTab.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await newTab.mouse.down({ button: 'middle' });
  await newTab.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 12 });
  expect(await newTab.evaluate(() => document.documentElement.hasAttribute('data-dragging'))).toBe(
    false,
  );
  await newTab.mouse.up({ button: 'middle' });
  await expect(titles(newTab)).toHaveText(MAIN);
});

const dragging = (page: Page) =>
  page.evaluate(() => document.documentElement.hasAttribute('data-dragging'));

test('Escape cancels a drag: order back, nothing saved, the release opens nothing', async ({
  newTab,
}) => {
  await seed(newTab, sample);
  await watchLinkClicks(newTab);
  await dragWithMouse(newTab, tiles(newTab).nth(0), tiles(newTab).nth(2), { release: false });
  await expect(titles(newTab).nth(2)).toHaveText(MAIN[0]);
  await newTab.keyboard.press('Escape');
  await expect(titles(newTab)).toHaveText(MAIN);
  expect(await dragging(newTab)).toBe(false);
  await newTab.mouse.up();
  expect(await linkClicks(newTab)).toEqual([]);
  expect(await savedMainIds(newTab)).toEqual(MAIN_IDS);
});

test('losing window focus cancels a drag', async ({ newTab }) => {
  await seed(newTab, sample);
  await dragWithMouse(newTab, tiles(newTab).nth(0), tiles(newTab).nth(2), { release: false });
  await newTab.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(titles(newTab)).toHaveText(MAIN);
  await newTab.mouse.up();
  expect(await savedMainIds(newTab)).toEqual(MAIN_IDS);
});

test('a change from elsewhere cancels the drag and that change is shown', async ({ newTab }) => {
  await seed(newTab, sample);
  const reversed = JSON.parse(JSON.stringify(sample)) as { groups: Array<{ tiles: unknown[] }> };
  reversed.groups[0]?.tiles.reverse();
  await dragWithMouse(newTab, tiles(newTab).nth(0), tiles(newTab).nth(2), { release: false });
  await writeData(newTab, reversed);
  await expect(titles(newTab)).toHaveText([...MAIN].reverse());
  await newTab.mouse.up();
  await expect(titles(newTab)).toHaveText([...MAIN].reverse());
  expect(await savedMainIds(newTab)).toEqual([...MAIN_IDS].reverse());
});

test('after a drop the next ordinary click opens its link', async ({ newTab }) => {
  await seed(newTab, sample);
  await watchLinkClicks(newTab);
  await dragWithMouse(newTab, tiles(newTab).nth(0), tiles(newTab).nth(2));
  await expect(titles(newTab).first()).toHaveText(MAIN[1]);
  await tiles(newTab).nth(0).click();
  expect(await linkClicks(newTab)).toEqual(['http://youtube.com']);
});

test('if saving the new order fails, the tiles return and a notice says so', async ({ newTab }) => {
  await seed(newTab, sample);
  await newTab.evaluate(() => {
    const local = (globalThis as unknown as { chrome: { storage: { local: object } } }).chrome
      .storage.local;
    Object.defineProperty(local, 'set', {
      value: () => Promise.reject(new Error('disk full')),
      configurable: true,
    });
  });
  await dragWithMouse(newTab, tiles(newTab).nth(0), tiles(newTab).nth(2));
  await expect(newTab.getByText('Could not save your changes.')).toBeVisible();
  await expect(titles(newTab)).toHaveText(MAIN);
});

test('dragging never starts the browser drag, also from a screenshot', async ({ newTab }) => {
  const pixel =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  await newTab.evaluate(async (image) => {
    await (
      globalThis as unknown as {
        chrome: { storage: { local: { set(v: object): Promise<void> } } };
      }
    ).chrome.storage.local.set({
      'shot:t-fast': { url: 'http://fast.com', capturedAt: 1, width: 800, image },
    });
  }, pixel);
  await seed(newTab, sample);
  await expect(newTab.getByTestId('tile-image').first()).toHaveAttribute('draggable', 'false');
  await newTab.evaluate(() => {
    const counter = globalThis as unknown as { dragStarts: number };
    counter.dragStarts = 0;
    document.addEventListener('dragstart', () => {
      counter.dragStarts += 1;
    });
  });
  await dragWithMouse(newTab, tiles(newTab).nth(0), tiles(newTab).nth(2));
  await expect(titles(newTab).nth(2)).toHaveText(MAIN[0]);
  expect(
    await newTab.evaluate(() => (globalThis as unknown as { dragStarts: number }).dragStarts),
  ).toBe(0);
});

async function nudgeTile(page: Page, index: number): Promise<void> {
  const box = await tiles(page).nth(index).boundingBox();
  if (!box) throw new Error('no tile');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 30, box.y + box.height / 2 + 20, { steps: 6 });
}

test('a drag dropped back on its own slot does not open the link', async ({ newTab }) => {
  await seed(newTab, sample);
  await watchLinkClicks(newTab);
  await nudgeTile(newTab, 0);
  expect(await dragging(newTab)).toBe(true);
  await newTab.mouse.up();
  await expect(titles(newTab)).toHaveText(MAIN);
  expect(await linkClicks(newTab)).toEqual([]);
  expect(await savedMainIds(newTab)).toEqual(MAIN_IDS);
});

test('a drag cancelled with Escape before it changed slots does not open the link', async ({
  newTab,
}) => {
  await seed(newTab, sample);
  await watchLinkClicks(newTab);
  await nudgeTile(newTab, 0);
  await newTab.keyboard.press('Escape');
  expect(await dragging(newTab)).toBe(false);
  await newTab.mouse.up();
  expect(await linkClicks(newTab)).toEqual([]);
});

const many = docWith(
  Array.from({ length: 24 }, (_, i) => ({
    id: `t${i + 1}`,
    url: `https://site-${i + 1}.test`,
    title: `Site ${i + 1}`,
  })),
);

test('dragging near the bottom edge scrolls the page and the drop lands further down', async ({
  newTab,
}) => {
  await newTab.setViewportSize({ width: 1280, height: 600 });
  await seed(newTab, many);
  const box = await tiles(newTab).nth(0).boundingBox();
  if (!box) throw new Error('no tile');
  await newTab.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await newTab.mouse.down();
  await newTab.mouse.move(box.x + box.width / 2, 590, { steps: 12 });
  await expect.poll(() => newTab.evaluate(() => window.scrollY)).toBeGreaterThan(400);
  await newTab.mouse.move(box.x + box.width / 2, 300, { steps: 6 });
  await newTab.mouse.up();
  await expect.poll(async () => (await savedMainIds(newTab)).indexOf('t1')).toBeGreaterThan(3);
});

test('a drag that starts on a scrolled page lands in the slot under the pointer', async ({
  newTab,
}) => {
  await newTab.setViewportSize({ width: 1280, height: 600 });
  await seed(newTab, many);
  await tiles(newTab).nth(10).scrollIntoViewIfNeeded();
  expect(await newTab.evaluate(() => window.scrollY)).toBeGreaterThan(0);
  await dragWithMouse(newTab, tiles(newTab).nth(9), tiles(newTab).nth(10));
  await expect
    .poll(async () => (await savedMainIds(newTab)).slice(8, 12))
    .toEqual(['t9', 't11', 't10', 't12']);
});

test('the held tile is lifted and settles back to normal size after the drop', async ({
  newTab,
}) => {
  await seed(newTab, sample);
  await dragWithMouse(newTab, tiles(newTab).nth(0), tiles(newTab).nth(2), { release: false });
  const held = newTab.locator('li.is-lifted');
  await expect(held).toHaveCSS('scale', '1.03');
  await newTab.mouse.up();
  await expect(newTab.locator('li.is-lifted')).toHaveCount(0);
  await expect(newTab.locator('li.live-tile').nth(2)).toHaveCSS('scale', 'none');
});

test('moving within one slot does not restart the other tiles gliding', async ({ newTab }) => {
  await seed(newTab, sample);
  await dragWithMouse(newTab, tiles(newTab).nth(0), tiles(newTab).nth(2), { release: false });
  await expect(titles(newTab).nth(2)).toHaveText(MAIN[0]);
  await newTab.evaluate(() => {
    const counter = globalThis as unknown as { animations: number };
    counter.animations = 0;
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (...args: Parameters<typeof animate>) {
      counter.animations += 1;
      return animate.apply(this, args);
    };
  });
  const box = await tiles(newTab).nth(2).boundingBox();
  if (!box) throw new Error('no tile');
  for (let step = 0; step < 10; step += 1) {
    await newTab.mouse.move(box.x + box.width / 2 + step * 2, box.y + box.height / 2);
  }
  expect(
    await newTab.evaluate(() => (globalThis as unknown as { animations: number }).animations),
  ).toBe(0);
  await newTab.mouse.up();
});

test('grabbing a tile saves a group name that is being typed', async ({ newTab }) => {
  await seed(newTab, sample);
  await newTab.getByRole('button', { name: 'Add group' }).click();
  await newTab.getByLabel('New group name').fill('Work');
  await dragWithMouse(newTab, tiles(newTab).nth(0), tiles(newTab).nth(2));
  await expect(newTab.getByRole('tab')).toHaveText(['Main', 'Yandex', 'Google', 'Social', 'Work']);
});

test('a click right after a drop is not swallowed once a new press starts', async ({ newTab }) => {
  await seed(newTab, sample);
  await watchLinkClicks(newTab);
  const result = await newTab.evaluate(() => {
    const items = [...document.querySelectorAll<HTMLElement>('ul[aria-label="Tiles"] > li')];
    const [first, , third, fourth] = items;
    if (!first || !third || !fourth) return 'missing tiles';
    const centre = (el: Element) => {
      const box = el.getBoundingClientRect();
      return { clientX: box.left + box.width / 2, clientY: box.top + box.height / 2 };
    };
    const base = { bubbles: true, button: 0, pointerType: 'mouse', isPrimary: true };
    first.dispatchEvent(new PointerEvent('pointerdown', { ...base, ...centre(first) }));
    window.dispatchEvent(new PointerEvent('pointermove', { ...base, ...centre(third) }));
    window.dispatchEvent(new PointerEvent('pointerup', { ...base, ...centre(third) }));
    // Chrome sends no click after this drop, so the next press and click are new ones.
    const link = fourth.querySelector('a');
    link?.dispatchEvent(new PointerEvent('pointerdown', { ...base, ...centre(fourth) }));
    link?.click();
    return 'done';
  });
  expect(result).toBe('done');
  expect(await linkClicks(newTab)).toEqual(['https://github.com']);
});

test('resizing the window cancels a drag', async ({ newTab }) => {
  await seed(newTab, sample);
  await dragWithMouse(newTab, tiles(newTab).nth(0), tiles(newTab).nth(2), { release: false });
  await expect(titles(newTab).nth(2)).toHaveText(MAIN[0]);
  await newTab.setViewportSize({ width: 900, height: 700 });
  await expect(titles(newTab)).toHaveText(MAIN);
  expect(await dragging(newTab)).toBe(false);
  await newTab.mouse.up();
  expect(await savedMainIds(newTab)).toEqual(MAIN_IDS);
});

test('while dragging the cursor is a grabbing hand and the held tile hides its buttons', async ({
  newTab,
}) => {
  await seed(newTab, sample);
  await dragWithMouse(newTab, tiles(newTab).nth(0), tiles(newTab).nth(2), { release: false });
  await expect(newTab.locator('li.is-lifted a')).toHaveCSS('cursor', 'grabbing');
  await expect(newTab.locator('li.is-lifted').getByRole('button').first()).toBeHidden();
  await newTab.mouse.up();
});

test('auto-scroll stops trying when the page cannot scroll further', async ({ newTab }) => {
  await seed(newTab, sample);
  await newTab.evaluate(() => {
    const counter = globalThis as unknown as { scrolls: number };
    counter.scrolls = 0;
    const scrollBy = window.scrollBy.bind(window);
    window.scrollBy = ((...args: Parameters<typeof window.scrollBy>) => {
      counter.scrolls += 1;
      scrollBy(...(args as [number, number]));
    }) as typeof window.scrollBy;
  });
  const box = await tiles(newTab).nth(0).boundingBox();
  if (!box) throw new Error('no tile');
  await newTab.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await newTab.mouse.down();
  await newTab.mouse.move(box.x + box.width / 2, 5, { steps: 8 });
  // Count only while held still at the edge: each move there may retry once.
  await newTab.evaluate(() => {
    (globalThis as unknown as { scrolls: number }).scrolls = 0;
  });
  await newTab.waitForTimeout(500);
  expect(
    await newTab.evaluate(() => (globalThis as unknown as { scrolls: number }).scrolls),
  ).toBeLessThanOrEqual(1);
  await newTab.mouse.up();
});

/** Animations running right now on the tiles that are not held (their glide to new slots). */
const neighbourAnimations = (page: Page) =>
  page.evaluate(
    () =>
      [
        ...document.querySelectorAll('li.live-tile:not(.is-lifted), .wall-item:not(.is-lifted)'),
      ].flatMap((el) => el.getAnimations()).length,
  );

for (const tileStyle of ['classic', 'panorama'] as const) {
  test(`the other tiles glide to their new slots (${tileStyle})`, async ({ newTab }) => {
    await seed(newTab, sample);
    await setAppearance(newTab, { tileStyle });
    await dragWithMouse(newTab, tiles(newTab).nth(0), tiles(newTab).nth(2), { release: false });
    expect(await neighbourAnimations(newTab)).toBeGreaterThan(0);
    await newTab.mouse.up();
  });

  test(`with reduced motion the other tiles jump instead of gliding (${tileStyle})`, async ({
    newTab,
  }) => {
    await newTab.emulateMedia({ reducedMotion: 'reduce' });
    await seed(newTab, sample);
    await setAppearance(newTab, { tileStyle });
    await dragWithMouse(newTab, tiles(newTab).nth(0), tiles(newTab).nth(2), { release: false });
    expect(await neighbourAnimations(newTab)).toBe(0);
    await newTab.mouse.up();
  });
}
