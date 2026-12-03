import { expect, test } from '@playwright/test';
import { PLAYER_SETTINGS_STORAGE_KEY } from '../src/storage/player-settings';

test('desktop Quickbuy previews, pins, and purchases through the live shop quote', async ({
  page,
}, info) => {
  const open = async () => {
    await page.locator('#loading').waitFor({ state: 'detached' });
    await page.locator('#shop-button').click();
  };
  await page.goto('/');
  await open();
  const shop = page.getByRole('dialog', { name: 'Item shop' });
  const rail = shop.getByRole('complementary', { name: 'Quick access' });
  const boots = rail.getByRole('region', { name: 'Boots', exact: true });
  const consumables = rail.getByRole('region', { name: 'Consumables', exact: true });
  const inventory = rail.getByRole('region', { name: 'Owned items' });
  const inventoryToggle = inventory.getByRole('button', { name: 'Inventory', exact: true });
  const bootsToggle = boots.getByRole('button', { name: 'Boots', exact: true }).filter({
    hasNot: page.locator('img'),
  });
  const gold = shop.locator('.shop-balance b');
  const base = boots.locator('[data-quick-buy="boots"]');
  const greaves = boots.locator('[data-quick-buy="greaves"]');
  const ionian = boots.locator('[data-quick-buy="ionian-boots"]');
  const oracle = consumables.locator('[data-trinket="oracle"]');
  const potion = consumables.locator('[data-quick-buy="health-potion"]');
  const search = shop.getByRole('searchbox');
  const close = shop.getByRole('button', { name: 'Close menu' });

  await expect(boots.locator('[data-quick-buy]:visible')).toHaveCount(3);
  await expect(consumables.locator('.shop-quick-icon:visible')).toHaveCount(3);
  await expect(inventory.locator('.shop-owned')).toBeHidden();
  expect((await base.boundingBox())!.x).toBeGreaterThan((await greaves.boundingBox())!.x);
  const catalogBefore = await search.boundingBox();
  await bootsToggle.hover();
  await expect(bootsToggle).toHaveAttribute('aria-expanded', 'true');
  await expect(ionian).toBeInViewport({ ratio: 1 });
  expect(await search.boundingBox()).toEqual(catalogBefore);
  await ionian.focus();
  await search.hover();
  await expect(ionian).toBeFocused();
  await search.focus();
  await expect(ionian).toBeHidden();

  await potion.click();
  await expect(potion).toHaveAttribute('aria-pressed', 'true');
  await expect(shop.locator('[data-buy="health-potion"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(gold).toHaveText('◆ 500');
  await potion.dblclick();
  await expect(gold).toHaveText('◆ 450');
  await base.click({ button: 'right' });
  await expect(gold).toHaveText('◆ 150');
  await expect(greaves.locator('b')).toHaveText('◆ 800');
  await expect(greaves).toHaveAttribute('data-purchase-blocked', '');
  await inventoryToggle.press('Enter');
  await expect(inventory.getByRole('button', { name: 'Boots, slot 2' })).toBeVisible();
  await inventory.getByRole('button', { name: 'Pin Inventory' }).press('Space');
  await boots.getByRole('button', { name: 'Pin Boots' }).click();
  await consumables.getByRole('button', { name: 'Pin Consumables' }).press('Space');
  await search.hover();
  await expect(oracle).toBeVisible();
  await expect(ionian).toBeVisible();
  await expect(inventoryToggle).toHaveAttribute('aria-expanded', 'true');
  await page.screenshot({ path: info.outputPath('desktop-pinned-quickbuy.png') });

  await close.click();
  await open();
  await expect(ionian).toBeVisible();
  await page.reload();
  await open();
  await expect(ionian).toBeVisible();
  await expect(oracle).toBeVisible();
  await expect(inventoryToggle).toHaveAttribute('aria-expanded', 'true');
  await boots.getByRole('button', { name: 'Pin Boots' }).click();
  await search.hover();
  await expect(ionian).toBeHidden();
  await close.click();
  await open();
  await expect(ionian).toBeHidden();
  await expect(oracle).toBeVisible();
});

test('compact Quickbuy keeps both shelves, recipe navigation, and sales reachable at 125%', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 360, height: 350 });
  await page.addInitScript(
    (key) => localStorage.setItem(key, JSON.stringify({ shopScale: 125, textScale: 1.25 })),
    PLAYER_SETTINGS_STORAGE_KEY
  );
  await page.goto('/');
  await page.locator('#loading').waitFor({ state: 'detached' });
  await page.locator('#shop-button').click();
  const shop = page.getByRole('dialog', { name: 'Item shop' });
  const quickbuy = shop.getByRole('button', { name: 'Quickbuy', exact: true });
  const inventory = shop.getByRole('button', { name: 'Inventory', exact: true });
  const search = shop.getByRole('searchbox');
  const gold = shop.locator('.shop-balance b');
  const potion = shop.locator('[data-quick-buy="health-potion"]');
  const boots = shop.locator('[data-quick-buy="boots"]');
  const recipe = shop.getByRole('button', { name: 'View recipe' });
  await search.fill('long sword');
  await quickbuy.press('Enter');
  await expect(quickbuy).toHaveAttribute('aria-expanded', 'true');
  await expect(search).toBeHidden();
  await expect(shop.locator('[data-trinket="oracle"]')).toBeInViewport({ ratio: 1 });
  await expect(shop.locator('[data-quick-buy="ionian-boots"]')).toBeInViewport({ ratio: 1 });
  await boots.click();
  await expect(gold).toHaveText('◆ 500');
  await expect(recipe).toBeInViewport({ ratio: 1 });
  await recipe.click();
  await expect(quickbuy).toHaveAttribute('aria-expanded', 'false');
  await expect(boots).toBeHidden();
  const purchase = shop.getByRole('button', { name: 'Purchase Boots · ◆ 300' });
  await purchase.click();
  await expect(gold).toHaveText('◆ 200');
  await shop.getByRole('button', { name: 'Back to items' }).click();
  await expect(quickbuy).toHaveAttribute('aria-expanded', 'true');
  await expect(recipe).toBeFocused();
  await potion.dblclick();
  await expect(gold).toHaveText('◆ 150');
  await expect(potion).toBeInViewport({ ratio: 1 });
  await expect(quickbuy).toBeInViewport({ ratio: 1 });
  await expect(inventory).toBeInViewport({ ratio: 1 });
  const purchaseLabel = shop.locator('.shop-recipe-action-label');
  await expect(purchaseLabel).toHaveText('Purchase Health Potion');
  expect(
    await purchaseLabel.evaluate((label) => label.scrollWidth - label.clientWidth)
  ).toBeLessThanOrEqual(1);
  await page.screenshot({ path: info.outputPath('compact-quickbuy.png') });
  await inventory.click();
  await expect(potion).toBeHidden();
  const slot = shop.getByRole('button', { name: 'Health Potion, slot 2' });
  await slot.click({ button: 'right' });
  await expect(gold).toHaveText('◆ 170');
  await expect(slot).toHaveCount(0);
  await inventory.click();
  await expect(search).toHaveValue('long sword');
});
