import { expect, test } from '@playwright/test';

test('shop sells a selected owned item and refreshes balance and inventory', async ({ page }, info) => {
  await page.goto('/?scene=fixture');
  await page.waitForFunction(() => (window as any).__GAME__?.ready);
  await page.locator('#loading').waitFor({ state: 'detached' });
  await page.keyboard.press('p');
  await page.locator('[data-buy="sword"]').click({ button: 'right' });
  await expect(page.locator('.shop-balance b')).toHaveText('◆ 150');
  await page.getByRole('button', { name: 'Inventory', exact: true }).click();
  const owned = page.getByRole('button', { name: 'Long Sword, slot 1', exact: true });
  await owned.click();
  await expect(owned).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.shop-balance b')).toHaveText('◆ 150');
  await page.screenshot({ path: info.outputPath('item-selling-shop.png') });
  await page
    .getByRole('button', { name: 'Sell Long Sword for 245 gold', exact: true })
    .click();
  await expect(page.locator('.shop-balance b')).toHaveText('◆ 395');
  await expect(page.locator('.shop-owned [data-sell]')).toHaveCount(0);
  await expect(page.locator('.shop-message')).toHaveText('Item sold');
  await expect(page.locator('#gold')).toHaveText('395');
});

test('selling the first item preserves the second HUD slot and refills the hole', async ({
  page,
}) => {
  await page.goto('/?scene=fixture');
  await page.waitForFunction(() => (window as any).__GAME__?.ready);
  await page.locator('#loading').waitFor({ state: 'detached' });
  await page.evaluate(() => {
    (window as any).__GAME__.world.player.gold = 2000;
  });
  await page.keyboard.press('p');
  await page.locator('[data-buy="sword"]').click({ button: 'right' });
  await page.locator('[data-buy="boots"]').click({ button: 'right' });
  await page.getByRole('button', { name: 'Inventory', exact: true }).click();
  await page.locator('[data-sell="0"]').click({ button: 'right' });
  await expect(page.locator('#inventory .item-slot').nth(0).locator('img')).toHaveCount(0);
  await expect(page.locator('#inventory .item-slot').nth(1).locator('img')).toHaveAttribute(
    'src',
    /1001\.png/
  );
  await expect(page.locator('[data-sell="1"]')).toHaveAccessibleName(
    'Boots, slot 2'
  );
  await page.locator('[data-buy="pickaxe"]').click({ button: 'right' });
  await expect(page.locator('#inventory .item-slot').nth(0).locator('img')).toHaveAttribute(
    'src',
    /1037\.png/
  );
  await expect(page.locator('#inventory .item-slot').nth(1).locator('img')).toHaveAttribute(
    'src',
    /1001\.png/
  );
});
