import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { parseItemSet } from '../src/storage/item-sets';
import { PLAYER_SETTINGS_STORAGE_KEY } from '../src/storage/player-settings';

async function openManager(page: Page) {
  await page.locator('#pause-button').click();
  await page.getByRole('button', { name: 'Item Sets', exact: true }).click();
  return page.getByRole('dialog', { name: 'Item Sets', exact: true });
}

test('create, edit, export, and shop from a scoped item set', async ({ page }, info) => {
  await page.goto('/');
  await page.locator('#loading').waitFor({ state: 'detached' });
  const manager = await openManager(page);
  await page.screenshot({ path: info.outputPath('item-set-manager.png') });
  await manager.getByRole('button', { name: 'Create item set' }).click();
  const name = manager.getByRole('textbox', { name: 'Set name' });
  const save = manager.getByRole('button', { name: 'Save item set' });
  const palette = manager.getByRole('region', { name: 'Items to add' });
  const search = palette.getByRole('searchbox');
  await expect(name).toBeFocused();
  await name.fill('Ashe <practice>');
  await save.click();
  await expect(manager.getByRole('status')).toContainText('no items supported');
  await manager.getByText('Champion and map scope', { exact: true }).click();
  await manager.getByRole('checkbox', { name: 'Ashe', exact: true }).check();
  await manager.getByRole('combobox', { name: 'Map', exact: true }).selectOption('11');
  await manager.getByText('Champion and map scope', { exact: true }).click();

  const opening = manager.getByRole('group', { name: 'Block 1', exact: true });
  await opening.getByRole('textbox', { name: 'Block name' }).fill('Opening');
  await search.fill('health potion');
  const potion = palette.getByRole('button', { name: 'Health Potion', exact: true });
  await potion.dragTo(opening.getByText('Drop items here', { exact: true }));
  await expect(opening.getByRole('spinbutton', { name: 'Health Potion quantity' })).toHaveValue(
    '1'
  );
  await opening.getByRole('spinbutton', { name: 'Health Potion quantity' }).fill('2');
  await manager.getByRole('button', { name: 'Add block', exact: true }).click();
  const second = manager.getByRole('group', { name: 'Block 2', exact: true });
  await second.getByRole('textbox', { name: 'Block name' }).fill('First back');
  await search.fill('movement speed');
  await palette.getByRole('button', { name: 'Boots', exact: true }).click();
  await palette.getByRole('button', { name: 'Add item', exact: true }).click();
  await expect(second.getByRole('spinbutton', { name: 'Boots quantity' })).toHaveValue('1');
  await search.fill('ruby crystal');
  const ruby = palette.getByRole('button', { name: 'Ruby Crystal', exact: true });
  await ruby.dragTo(manager.getByRole('button', { name: 'Add block', exact: true }));
  const third = manager.getByRole('group', { name: 'Block 3', exact: true });
  await expect(third.getByRole('spinbutton', { name: 'Ruby Crystal quantity' })).toHaveValue('1');
  await third.getByRole('button', { name: 'Remove block' }).click();
  await ruby.click();
  await palette.getByRole('button', { name: 'Add item', exact: true }).click();
  await second.getByRole('button', { name: 'Move Ruby Crystal earlier' }).click();
  await expect(second.getByRole('spinbutton').first()).toHaveAccessibleName(
    'Ruby Crystal quantity'
  );
  await second.getByRole('button', { name: 'Move block up' }).click();
  await expect(opening.getByRole('textbox', { name: 'Block name' })).toHaveValue('First back');
  await search.clear();
  await page.screenshot({ path: info.outputPath('item-set-editor-desktop.png') });
  await save.click();
  await expect(manager.getByRole('status')).toContainText('Saved');

  await manager.getByRole('button', { name: 'Edit Ashe <practice>', exact: true }).click();
  await name.fill('Unsaved');
  await manager.getByRole('button', { name: 'Cancel editing' }).click();
  await expect(manager.getByText('Ashe <practice>', { exact: true })).toBeVisible();
  await manager.getByRole('button', { name: 'Edit Ashe <practice>', exact: true }).click();
  await name.fill('Ashe practice');
  await save.click();
  await expect(manager.getByText('Ashe <practice>', { exact: true })).toHaveCount(0);
  const downloadPromise = page.waitForEvent('download');
  await manager.getByRole('button', { name: 'Download Ashe practice', exact: true }).click();
  const download = await downloadPromise;
  const path = await download.path();
  const json = await readFile(path!, 'utf8');
  expect(JSON.parse(json)).not.toHaveProperty('authored');
  const exported = parseItemSet(json);
  expect(exported.associatedChampions).toEqual([22]);
  expect(exported.associatedMaps).toEqual([11]);
  expect(exported.blocks).toEqual([
    {
      type: 'First back',
      items: [
        { id: '1028', count: 1 },
        { id: '1001', count: 1 },
      ],
    },
    { type: 'Opening', items: [{ id: '2003', count: 2 }] },
  ]);
  await manager.getByRole('button', { name: 'Close menu' }).click();
  await page.reload();
  await page.locator('#loading').waitFor({ state: 'detached' });
  const resume = page.getByRole('button', { name: 'Return to the Rift', exact: true });
  if (await resume.isVisible()) await resume.click();
  await page.locator('#shop-button').click();
  const shop = page.getByRole('dialog', { name: 'Item shop' });
  await shop.getByRole('tab', { name: 'Item Sets' }).click();
  const view = shop.getByRole('tabpanel', { name: 'Item Sets' });
  await expect(view.getByRole('heading')).toHaveText(['Ashe practice', 'First back', 'Opening']);
  await expect(view.getByRole('button', { name: 'Health Potion, 2 suggested' })).toBeVisible();
  await view.getByRole('button', { name: 'Boots', exact: true }).click({ button: 'right' });
  await expect(shop.locator('.shop-wallet b')).toHaveText('◆ 200');
});

test('editor build paths preserve repeated components and add only the inspected entry', async ({
  page,
}, info) => {
  await page.goto('/');
  await page.locator('#loading').waitFor({ state: 'detached' });
  const manager = await openManager(page);
  await manager.getByRole('button', { name: 'Create item set' }).click();
  await manager.getByRole('textbox', { name: 'Set name' }).fill('First recall components');
  const palette = manager.getByRole('region', { name: 'Items to add' });
  const search = palette.getByRole('searchbox');
  await search.fill('serrated dirk');
  const dirk = palette
    .locator('.set-editor-catalog')
    .getByRole('button', { name: 'Serrated Dirk', exact: true });
  await dirk.press('Enter');
  const details = palette.getByRole('region', { name: 'Build path', exact: true });
  const tree = details.getByRole('list', { name: 'Recipe', exact: true });
  const root = tree.getByRole('button', { name: 'Serrated Dirk', exact: true });
  const swords = tree.getByRole('button', { name: 'Long Sword', exact: true });
  await expect(root).toHaveAttribute('aria-pressed', 'true');
  await expect(swords).toHaveCount(2);
  await swords.last().press('Enter');
  await expect(swords.first()).toHaveAttribute('aria-pressed', 'false');
  await expect(swords.last()).toHaveAttribute('aria-pressed', 'true');
  await expect(dirk).toHaveAttribute('aria-pressed', 'true');
  await expect(details.getByRole('heading', { name: 'Serrated Dirk' })).toBeVisible();
  await expect(palette.getByText('Long Sword · 350 gold', { exact: true })).toBeVisible();
  await expect(manager.getByRole('spinbutton')).toHaveCount(0);
  await palette.getByRole('button', { name: 'Add item', exact: true }).click();
  await expect(manager.getByRole('spinbutton', { name: 'Long Sword quantity' })).toHaveValue('1');
  await expect(search).toHaveValue('serrated dirk');
  await search.clear();
  await expect(swords.last()).toHaveAttribute('aria-pressed', 'true');
  await page.screenshot({ path: info.outputPath('editor-build-path-desktop.png') });

  await search.fill('long sword');
  await expect(details).toBeHidden();
  await expect(palette.getByRole('button', { name: 'Add item', exact: true })).toBeDisabled();
  await expect(manager.getByRole('spinbutton')).toHaveCount(1);
  await manager.getByRole('button', { name: 'Close menu' }).click();
  await expect(page.locator('#shop-button')).toHaveAccessibleName('Open item shop, 500 gold');
});

test('compact build paths show nested components and return focus to the catalog', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 360, height: 350 });
  await page.addInitScript(
    (key) => localStorage.setItem(key, JSON.stringify({ textScale: 1.25 })),
    PLAYER_SETTINGS_STORAGE_KEY
  );
  await page.goto('/');
  await page.locator('#loading').waitFor({ state: 'detached' });
  const manager = await openManager(page);
  await manager.getByRole('button', { name: 'Create item set' }).press('Enter');
  const palette = manager.getByRole('region', { name: 'Items to add' });
  const search = palette.getByRole('searchbox');
  await search.fill('trinity force');
  await palette.getByRole('button', { name: 'Trinity Force', exact: true }).press('Enter');
  const view = palette.getByRole('button', { name: 'View build path' });
  const path = palette.getByRole('region', { name: 'Build path', exact: true });
  await expect(path).toBeHidden();
  await view.press('Enter');
  const back = path.getByRole('button', { name: 'Back to catalog' });
  const root = path.getByRole('button', { name: 'Trinity Force', exact: true });
  const ruby = path.getByRole('button', { name: 'Ruby Crystal', exact: true });
  await expect(back).toBeFocused();
  await expect(back).toBeInViewport({ ratio: 0.99 });
  await expect(search).toBeHidden();
  await back.press('Tab');
  await expect(root).toBeFocused();
  const add = palette.getByRole('button', { name: 'Add item', exact: true });
  const target = palette.getByRole('combobox', { name: 'Add to block' });
  await expect(add).toBeInViewport({ ratio: 0.99 });
  await expect(target).toBeInViewport({ ratio: 0.99 });
  await expect(ruby).toHaveAttribute('data-recipe-path', '0.1.0');
  await ruby.press('Enter');
  await expect(ruby).toHaveAttribute('aria-pressed', 'true');
  const box = (await ruby.boundingBox())!;
  expect(box.width).toBeCloseTo(box.height);
  await expect(ruby).toBeInViewport({ ratio: 0.99 });
  await expect(add).toBeInViewport({ ratio: 0.99 });
  await add.press('Enter');
  const status = manager.getByRole('status');
  await expect(status).toHaveText('Added Ruby Crystal to Starting Items.');
  await expect(status).toBeInViewport({ ratio: 0.99 });
  await expect(add).toBeInViewport({ ratio: 0.99 });
  await expect(target).toBeInViewport({ ratio: 0.99 });
  await expect(ruby).toBeInViewport({ ratio: 0.99 });
  await expect(palette.getByText('Ruby Crystal · 400 gold', { exact: true })).toBeInViewport({
    ratio: 0.99,
  });
  await expect(palette.getByText('+150 Health', { exact: true })).toBeInViewport({ ratio: 0.99 });
  await page.screenshot({ path: info.outputPath('editor-build-path-compact.png') });
  await ruby.press('Escape');
  await expect(path).toBeHidden();
  await expect(view).toBeFocused();
  await expect(search).toHaveValue('trinity force');
  await expect(manager.getByRole('spinbutton', { name: 'Ruby Crystal quantity' })).toHaveValue('1');
});

test('editor filters combine with search and clear independently from sort and the draft', async ({
  page,
}, info) => {
  await page.goto('/');
  await page.locator('#loading').waitFor({ state: 'detached' });
  const manager = await openManager(page);
  await manager.getByRole('button', { name: 'Create item set' }).click();
  const palette = manager.getByRole('region', { name: 'Items to add' });
  const filters = palette.getByRole('region', { name: 'Item filters' });
  const search = palette.getByRole('searchbox');
  const sort = palette.getByRole('combobox', { name: 'Sort items' });
  const clear = filters.getByRole('button', { name: 'Clear filters' });
  const sword = palette.getByRole('button', { name: 'Long Sword', exact: true });
  const boots = palette.getByRole('button', { name: 'Boots', exact: true });
  const shield = palette.getByRole('button', { name: 'Doran’s Shield', exact: true });
  const bork = palette.getByRole('button', { name: 'Blade of the Ruined King', exact: true });
  await expect(filters.getByRole('group')).toHaveCount(6);
  await expect(clear).toBeDisabled();
  await expect(clear).toBeInViewport({ ratio: 0.99 });
  const rail = (await filters.boundingBox())!;
  const grid = (await palette.locator('.set-editor-catalog').boundingBox())!;
  expect(rail.x + rail.width).toBeLessThan(grid.x);
  expect(Math.abs(rail.y - grid.y)).toBeLessThanOrEqual(1);
  await sword.click();
  await palette.getByRole('button', { name: 'Add item', exact: true }).click();
  await filters.getByRole('checkbox', { name: 'Attack damage', exact: true }).check();
  await expect(sword).toBeVisible();
  await expect(boots).toBeHidden();
  await expect(shield).toBeHidden();
  await filters.getByRole('checkbox', { name: 'On-hit', exact: true }).check();
  await expect(bork).toBeVisible();
  await expect(sword).toBeHidden();
  await expect(palette.getByRole('button', { name: 'Add item', exact: true })).toBeDisabled();
  await sort.selectOption('name');
  await search.fill('long sword');
  await expect(palette.getByText('No items match this search or filters.')).toBeVisible();
  await clear.click();
  await expect(search).toHaveValue('long sword');
  await expect(sort).toHaveValue('name');
  await expect(sword).toBeVisible();
  await expect(boots).toBeHidden();
  await expect(manager.getByRole('spinbutton', { name: 'Long Sword quantity' })).toHaveValue('1');
  await search.clear();
  await filters.getByRole('checkbox', { name: 'Vision', exact: true }).check();
  const ward = palette.getByRole('button', { name: 'Control Ward', exact: true });
  await expect(ward).toBeVisible();
  await expect(palette.getByRole('button', { name: 'Health Potion', exact: true })).toBeHidden();
  await filters.getByRole('checkbox', { name: 'Vision', exact: true }).uncheck();
  await filters.getByRole('checkbox', { name: 'Armor', exact: true }).check();
  await expect(palette.getByRole('button', { name: 'Cloth Armor', exact: true })).toBeVisible();
  await expect(sword).toBeHidden();
  await page.screenshot({ path: info.outputPath('editor-filter-rail.png') });
  await manager.getByRole('button', { name: 'Cancel editing' }).click();
  await manager.getByRole('button', { name: 'Create item set' }).click();
  await expect(clear).toBeDisabled();
  await expect(sword).toBeVisible();
});

test('compact item set editing works with the keyboard without horizontal scrolling', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 360, height: 350 });
  await page.addInitScript(
    (key) => localStorage.setItem(key, JSON.stringify({ textScale: 1.25 })),
    PLAYER_SETTINGS_STORAGE_KEY
  );
  await page.goto('/');
  await page.locator('#loading').waitFor({ state: 'detached' });
  const manager = await openManager(page);
  await manager.getByRole('button', { name: 'Create item set' }).press('Enter');
  const name = manager.getByRole('textbox', { name: 'Set name' });
  const search = manager.getByRole('searchbox');
  const save = manager.getByRole('button', { name: 'Save item set' });
  const filtersButton = manager.getByRole('button', { name: 'Filters', exact: true });
  const filters = manager.getByRole('region', { name: 'Item filters' });
  await expect(name).toBeFocused();
  const tiles = manager.locator('.set-editor-catalog .set-editor-tile');
  await expect(tiles.first()).toBeInViewport({ ratio: 1 });
  await expect(tiles.nth(11)).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: info.outputPath('editor-catalog-compact.png') });
  await name.fill('Compact build');
  await name.press('Tab');
  await expect(save).toBeFocused();
  await expect(save).toBeInViewport({ ratio: 0.99 });
  await expect(search).toBeInViewport({ ratio: 0.99 });
  expect((await name.boundingBox())!.width).toBeGreaterThan(140);
  await search.fill('long sword');
  await expect(filters).toBeHidden();
  await filtersButton.press('Enter');
  const attack = filters.getByRole('checkbox', { name: 'Attack damage', exact: true });
  await attack.press('Space');
  await expect(attack).toBeChecked();
  const activeFilters = manager.getByRole('button', { name: 'Filters (1)', exact: true });
  await expect(activeFilters).toHaveAttribute('aria-expanded', 'true');
  await page.screenshot({ path: info.outputPath('editor-filters-compact.png') });
  await activeFilters.press('Enter');
  await expect(filters).toBeHidden();
  await expect(activeFilters).toHaveAttribute('aria-expanded', 'false');
  await expect(search).toHaveValue('long sword');
  await activeFilters.press('Tab');
  const sword = manager.getByRole('button', { name: 'Long Sword', exact: true });
  await expect(sword).toBeFocused();
  await expect(sword).toBeInViewport({ ratio: 0.99 });
  await sword.press('Enter');
  await manager.getByRole('button', { name: 'Add item', exact: true }).press('Enter');
  await expect(manager.getByRole('spinbutton', { name: 'Long Sword quantity' })).toHaveValue('1');
  const overflow = await manager
    .locator('.item-set-editor')
    .evaluate((panel) => panel.scrollWidth - panel.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  await name.focus();
  await expect(sword).toBeInViewport({ ratio: 0.99 });
  await page.screenshot({ path: info.outputPath('item-set-editor-compact.png') });
  await save.press('Enter');
  await expect(manager.getByRole('status')).toContainText('Saved');
});
