import { expect, test } from '@playwright/test';

test('catalog gestures spend once and the left rail lets you inspect, sell, and undo', async ({
  page,
}, info) => {
  await page.goto('/');
  await page.locator('#loading').waitFor({ state: 'detached' });
  await page.locator('#shop-button').click();
  const shop = page.getByRole('dialog', { name: 'Item shop' });
  const catalog = shop.getByRole('region', { name: 'Item catalog' });
  const rail = shop.getByRole('complementary', { name: 'Quick access' });
  const items = rail.getByRole('region', { name: 'Owned items' });
  const gold = shop.locator('.shop-balance b');
  const potion = catalog.locator('[data-buy="health-potion"]');
  const boots = catalog.locator('[data-buy="boots"]');
  const search = catalog.getByRole('searchbox');
  await search.fill('potion');
  await potion.click();
  await expect(potion).toHaveAttribute('aria-pressed', 'true');
  await expect(gold).toHaveText('◆ 500');
  await potion.dblclick();
  await expect(gold).toHaveText('◆ 450');
  await potion.click({ button: 'right' });
  await expect(gold).toHaveText('◆ 400');
  await items.getByRole('button', { name: 'Inventory', exact: true }).click();
  await expect(items.getByRole('button', { name: 'Health Potion (2 stacked), slot 1' })).toBeVisible();
  await search.fill('boots');
  await boots.press('Enter');
  await expect(gold).toHaveText('◆ 400');
  await shop.getByRole('button', { name: 'Purchase Boots · ◆ 300' }).press('Enter');
  await expect(gold).toHaveText('◆ 100');

  await search.fill('potion 2');
  await expect(items.locator('[data-sell="1"]')).toHaveAttribute('aria-pressed', 'false');
  await shop.locator('[data-purchase-recipe]').focus();
  await page.keyboard.press('1');
  const stack = items.getByRole('button', { name: 'Health Potion (2 stacked), slot 1' });
  await expect(stack).toBeFocused();
  await expect(stack).toHaveAttribute('aria-pressed', 'true');
  await expect(shop.getByRole('heading', { name: 'Health Potion', level: 3 })).toBeVisible();
  const sell = items.getByRole('button', { name: /^Sell Health Potion for / });
  await expect(sell).toBeEnabled();
  const [railBox, catalogBox] = await Promise.all([rail.boundingBox(), catalog.boundingBox()]);
  expect(railBox!.x + railBox!.width).toBeLessThan(catalogBox!.x);
  await expect(rail.getByRole('button', { name: /Stealth Ward/ })).toBeInViewport();
  await search.fill('potion');
  await page.screenshot({ path: info.outputPath('desktop-shop-rail.png') });

  await sell.click();
  await expect(items.getByRole('button', { name: 'Health Potion, slot 1' })).toBeVisible();
  await expect(items.getByRole('button', { name: 'Boots, slot 2' })).toBeVisible();
  await shop.getByRole('button', { name: '↶ Undo' }).click();
  await expect(stack).toBeVisible();
  await expect(gold).toHaveText('◆ 100');
});
