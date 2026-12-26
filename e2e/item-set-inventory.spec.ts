import { expect, test } from '@playwright/test';
import { ITEM_SETS_STORAGE_KEY } from '../src/storage/item-sets';

test('draft an editable item set from owned items without buying them again', async ({
  page,
}, info) => {
  await page.goto('/');
  await page.locator('#loading').waitFor({ state: 'detached' });
  const manager = page.getByRole('dialog', { name: 'Item Sets', exact: true });
  const useInventory = manager.getByRole('button', { name: 'Use current inventory' });
  const openManager = async () => {
    await page.locator('#pause-button').press('Enter');
    await page.getByRole('button', { name: 'Item Sets', exact: true }).press('Enter');
    await expect(manager.getByRole('button', { name: 'Create item set' })).toBeVisible();
  };
  await openManager();
  await expect(useInventory).toBeHidden();
  await manager.getByRole('button', { name: 'Close menu' }).press('Enter');

  const openShop = page.locator('#shop-button');
  const shop = page.getByRole('dialog', { name: 'Item shop' });
  const gold = shop.locator('.shop-balance b');
  await openShop.press('Enter');
  for (const id of ['boots', 'health-potion', 'health-potion']) {
    await shop.locator(`[data-buy="${id}"]`).click({ button: 'right' });
  }
  await expect(gold).toHaveText('◆ 100');
  await shop.getByRole('button', { name: 'Close menu' }).press('Enter');

  await openManager();
  await useInventory.press('Enter');
  const block = manager.getByRole('group', { name: 'Block 1', exact: true });
  const potions = block.getByRole('spinbutton', { name: 'Health Potion quantity' });
  await expect(block.getByRole('textbox', { name: 'Block name' })).toHaveValue('Current inventory');
  await expect(block.getByRole('spinbutton', { name: 'Boots quantity' })).toHaveValue('1');
  await expect(potions).toHaveValue('2');
  await page.screenshot({ path: info.outputPath('item-set-inventory-draft.png') });
  await potions.fill('1');
  await manager.getByRole('button', { name: 'Cancel editing' }).press('Enter');
  await expect(useInventory).toBeFocused();
  expect(await page.evaluate((key) => localStorage.getItem(key), ITEM_SETS_STORAGE_KEY)).toBeNull();

  await useInventory.press('Enter');
  await expect(potions).toHaveValue('2');
  await manager.getByRole('textbox', { name: 'Set name' }).fill('Opening kit');
  await manager.getByRole('button', { name: 'Save item set' }).press('Enter');
  await expect(manager.getByRole('button', { name: 'Edit Opening kit' })).toBeVisible();
  await manager.getByRole('button', { name: 'Close menu' }).press('Enter');

  await openShop.press('Enter');
  await shop.getByRole('tab', { name: 'Item Sets' }).press('Enter');
  const view = shop.getByRole('tabpanel', { name: 'Item Sets' });
  await expect(view.getByRole('heading')).toHaveText(['Opening kit', 'Current inventory']);
  await expect(view.locator('.shop-set-progress')).toHaveText('3/3 owned');
  await expect(gold).toHaveText('◆ 100');
});
