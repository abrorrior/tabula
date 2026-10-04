import { docWith, expect, seed, test } from './fixtures';

const tiles = ['a', 'b', 'c', 'd'].map((name, i) => ({
  id: `t${i}`,
  url: `https://${name}.example.com`,
  title: `Site ${name}`,
}));

test('a 1920 px wide window shows three large tiles per row', async ({ newTab }) => {
  await newTab.setViewportSize({ width: 1920, height: 1080 });
  await seed(newTab, docWith(tiles));
  const boxes = await newTab
    .getByTestId('tile')
    .evaluateAll((elements) => elements.map((e) => e.getBoundingClientRect().toJSON()));
  const [first, second, third, fourth] = boxes as DOMRect[];
  if (!first || !second || !third || !fourth) throw new Error('expected four tiles');
  expect(second.y).toBe(first.y);
  expect(third.y).toBe(first.y);
  expect(fourth.y).toBeGreaterThan(first.y);
  expect(first.width).toBeGreaterThan(450);
});

test('the title sits on the picture, not under it', async ({ newTab }) => {
  await seed(newTab, docWith(tiles.slice(0, 1)));
  const picture = await newTab.getByTestId('tile-placeholder').boundingBox();
  const title = await newTab.getByTestId('tile-title').boundingBox();
  if (!picture || !title) throw new Error('expected a picture and a title');
  expect(title.y).toBeGreaterThanOrEqual(picture.y);
  expect(title.y + title.height).toBeLessThanOrEqual(picture.y + picture.height);
});
