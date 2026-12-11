import type { Page } from '@playwright/test';
import { docWith, expect, openGroupMenu, readStorage, seed, test } from './fixtures';

const twoTiles = docWith([
  { id: 't1', url: 'https://a.example', title: 'Alpha' },
  { id: 't2', url: 'https://b.example', title: 'Beta' },
]);

async function archiveFromTile(page: Page, title: string): Promise<void> {
  await page.getByRole('link', { name: title }).hover();
  await page.getByRole('button', { name: `Archive ${title}` }).click();
}

async function openArchive(page: Page, count: number): Promise<void> {
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: `Archive (${count})` }).click();
}

test('archives a tile and restores it to the end of its group', async ({ newTab }) => {
  await seed(newTab, twoTiles);
  await archiveFromTile(newTab, 'Alpha');
  await expect(newTab.getByTestId('tile-title')).toHaveText(['Beta']);
  await expect(newTab.getByText('Archived "Alpha"')).toBeVisible();

  await openArchive(newTab, 1);
  const archive = newTab.getByRole('region', { name: 'Archive' });
  await expect(archive.getByRole('listitem')).toHaveCount(1);
  await expect(archive).toContainText('from Main');
  await archive.getByRole('button', { name: 'Restore Alpha' }).click();
  await expect(archive).toContainText('Nothing archived');

  await archive.getByRole('button', { name: 'Back to tiles' }).click();
  await expect(newTab.getByTestId('tile-title')).toHaveText(['Beta', 'Alpha']);
});

test('Undo brings an archived tile back to its place', async ({ newTab }) => {
  await seed(newTab, twoTiles);
  await archiveFromTile(newTab, 'Alpha');
  await newTab.getByRole('button', { name: 'Undo' }).click();
  await expect(newTab.getByTestId('tile-title')).toHaveText(['Alpha', 'Beta']);
});

test('Delete forever removes an archived tile, with Undo', async ({ newTab }) => {
  await seed(newTab, twoTiles);
  await archiveFromTile(newTab, 'Alpha');
  await openArchive(newTab, 1);
  const archive = newTab.getByRole('region', { name: 'Archive' });
  await archive.getByRole('button', { name: 'Delete Alpha forever' }).click();
  await expect(archive).toContainText('Nothing archived');
  await newTab.getByRole('button', { name: 'Undo' }).click();
  await expect(archive.getByRole('button', { name: 'Restore Alpha' })).toBeVisible();
});

test('asks for a group when the tile came from one that is gone', async ({ newTab }) => {
  await seed(newTab, {
    format: 'tabula',
    version: 2,
    groups: [{ id: 'g1', name: 'Main', tiles: [] }],
    archive: {
      groups: [],
      tiles: [
        {
          id: 't9',
          url: 'https://work.example',
          title: 'Work',
          groupId: 'gone',
          groupName: 'Old work',
          archivedAt: Date.UTC(2026, 11, 1),
        },
      ],
    },
  });
  await openArchive(newTab, 1);
  const archive = newTab.getByRole('region', { name: 'Archive' });
  await expect(archive).toContainText('from Old work');
  await archive.getByLabel('Restore Work to').selectOption('Main');
  await archive.getByRole('button', { name: 'Back to tiles' }).click();
  await expect(newTab.getByTestId('tile-title')).toHaveText(['Work']);
  const data = (await readStorage(newTab, 'data')) as { archive: { tiles: unknown[] } };
  expect(data.archive.tiles).toEqual([]);
});

test('choosing a group closes the archive', async ({ newTab }) => {
  await seed(newTab, twoTiles);
  await openArchive(newTab, 0);
  await expect(newTab.getByRole('region', { name: 'Archive' })).toBeVisible();
  await newTab.getByRole('tab', { name: 'Main' }).click();
  await expect(newTab.getByRole('region', { name: 'Archive' })).toBeHidden();
  await expect(newTab.getByTestId('tile-title')).toHaveText(['Alpha', 'Beta']);
});

const twoGroups = {
  format: 'tabula',
  version: 2,
  groups: [
    { id: 'g1', name: 'Main', tiles: [{ id: 't1', url: 'https://a.example', title: 'Alpha' }] },
    { id: 'g2', name: 'Thesis', tiles: [{ id: 't2', url: 'https://b.example', title: 'Beta' }] },
  ],
  archive: { groups: [], tiles: [] },
};

test('archives a group and restores it to the end of the bar', async ({ newTab }) => {
  await seed(newTab, twoGroups);
  await openGroupMenu(newTab, 'Thesis');
  await newTab.getByRole('button', { name: 'Archive', exact: true }).click();
  await expect(newTab.getByRole('tab')).toHaveText(['Main']);
  await expect(newTab.getByText('Archived group "Thesis" and 1 tile')).toBeVisible();

  await openArchive(newTab, 1);
  const archive = newTab.getByRole('region', { name: 'Archive' });
  await expect(archive).toContainText('Beta');
  await archive.getByRole('button', { name: 'Restore group Thesis' }).click();
  await expect(newTab.getByRole('tab')).toHaveText(['Main', 'Thesis']);
  await expect(archive).toContainText('Nothing archived');
});

test('Delete forever removes an archived group, with Undo', async ({ newTab }) => {
  await seed(newTab, twoGroups);
  await openGroupMenu(newTab, 'Thesis');
  await newTab.getByRole('button', { name: 'Archive', exact: true }).click();
  await openArchive(newTab, 1);
  const archive = newTab.getByRole('region', { name: 'Archive' });
  await archive.getByRole('button', { name: 'Delete group Thesis forever' }).click();
  await expect(archive).toContainText('Nothing archived');
  await newTab.getByRole('button', { name: 'Undo' }).click();
  await expect(archive.getByRole('button', { name: 'Restore group Thesis' })).toBeVisible();
});

test('the last group cannot be archived', async ({ newTab }) => {
  await seed(newTab, twoTiles);
  await openGroupMenu(newTab, 'Main');
  await expect(newTab.getByRole('button', { name: 'Archive', exact: true })).toBeDisabled();
});

test('Undo brings an archived group back to its place and opens it', async ({ newTab }) => {
  await seed(newTab, twoGroups);
  await newTab.getByRole('tab', { name: 'Thesis' }).click();
  await openGroupMenu(newTab, 'Thesis');
  await newTab.getByRole('button', { name: 'Archive', exact: true }).click();
  await expect(newTab.getByRole('tab', { selected: true })).toHaveText('Main');
  await newTab.getByRole('button', { name: 'Undo' }).click();
  await expect(newTab.getByRole('tab')).toHaveText(['Main', 'Thesis']);
  await expect(newTab.getByRole('tab', { selected: true })).toHaveText('Thesis');
});

test('search lists archived tiles in their own section', async ({ newTab }) => {
  await seed(newTab, twoTiles);
  await archiveFromTile(newTab, 'Alpha');
  await newTab.getByLabel('Search tiles').fill('alpha');
  const inArchive = newTab.getByRole('region', { name: 'In archive' });
  await expect(inArchive.getByRole('link', { name: /Alpha/ })).toHaveAttribute(
    'href',
    'https://a.example',
  );
  await expect(inArchive).toContainText('from Main');
  await expect(newTab.getByText('No tiles match')).toBeHidden();
});
