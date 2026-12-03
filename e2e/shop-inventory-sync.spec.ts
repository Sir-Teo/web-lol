import { expect, test } from '@playwright/test';

test('open shop follows inventory changes and preserves usable keyboard focus', async ({
  page,
}) => {
  await page.goto('/?scene=fixture');
  await page.waitForFunction(() => (window as any).__GAME__?.ready);
  await page.locator('#loading').waitFor({ state: 'detached' });
  await page.evaluate(() => {
    const game = (window as any).__GAME__;
    game.setPaused(true);
    game.world.player.gold = 10000;
    game.world.buy('sword');
    game.world.buy('boots');
  });
  await page.keyboard.press('p');
  await page.getByRole('button', { name: 'Inventory', exact: true }).press('Enter');
  await page.locator('[data-sell="1"]').focus();
  await page.evaluate(() => {
    const game = (window as any).__GAME__;
    game.world.buy('cloth');
    game.repaint();
  });
  await expect(page.locator('[data-sell]')).toHaveCount(3);
  await expect(page.locator('[data-sell="1"]')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-sell]')).toHaveCount(3);
  const sell = page.locator('[data-confirm-sale]');
  await expect(sell).toHaveAccessibleName('Sell Boots for 210 gold');
  await sell.press('Enter');
  await expect(page.locator('[data-sell="2"]')).toBeFocused();
  await page.keyboard.press('Enter');
  await sell.press('Enter');
  await expect(page.locator('[data-sell="0"]')).toBeFocused();
  await page.keyboard.press('Enter');
  await sell.press('Enter');
  await expect(page.getByRole('button', { name: 'Inventory', exact: true })).toBeFocused();
  await expect(page.locator('[data-sell]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Close menu' }).press('Enter');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('a stale sale control cannot sell a different item moved into its slot', async ({ page }) => {
  await page.goto('/?scene=fixture');
  await page.waitForFunction(() => (window as any).__GAME__?.ready);
  await page.locator('#loading').waitFor({ state: 'detached' });
  await page.evaluate(() => {
    const game = (window as any).__GAME__;
    game.setPaused(true);
    game.world.player.gold = 10000;
    game.world.buy('sword');
    game.world.buy('boots');
  });
  await page.keyboard.press('p');
  await page.getByRole('button', { name: 'Inventory', exact: true }).click();
  await page.locator('[data-sell="0"]').click();
  await page.evaluate(() => {
    const world = (window as any).__GAME__.world;
    world.moveItem(0, 1);
    // Same task: exercise the interval before the next HUD animation frame.
    document.querySelector<HTMLButtonElement>('[data-confirm-sale]')!.click();
  });
  await expect(page.locator('.shop-message')).toHaveText(
    'Inventory changed. Select the item again.'
  );
  await expect(page.locator('[data-sell="0"]')).toHaveAccessibleName('Boots, slot 1');
  await expect(page.locator('[data-sell="1"]')).toHaveAccessibleName('Long Sword, slot 2');
  await expect(page.locator('[data-confirm-sale]')).toBeDisabled();
  await expect(page.locator('.shop-balance b')).toHaveText('◆ 9350');
});

test('HUD sales recheck the rendered slot and fountain range while paused', async ({ page }) => {
  await page.goto('/?scene=fixture');
  await page.waitForFunction(() => (window as any).__GAME__?.ready);
  await page.locator('#loading').waitFor({ state: 'detached' });
  await page.evaluate(() => {
    const game = (window as any).__GAME__;
    game.setPaused(true);
    game.world.player.gold = 10_000;
    game.world.buy('sword');
    game.world.buy('boots');
    game.world.hero.x += 1000;
  });
  await page.keyboard.press('p');
  const slot = page.locator('#inventory [data-inventory-slot="0"]');
  const message = page.locator('.shop-message');
  const gold = page.locator('.shop-balance b');
  await slot.click({ button: 'right' });
  await expect(message).toHaveText('Return to your fountain to sell items');
  await expect(gold).toHaveText('◆ 9350');

  await page.evaluate(() => {
    const { world } = (window as any).__GAME__;
    world.hero.x -= 1000;
    world.moveItem(0, 1);
    // The trade must use the item rendered at this slot, not the new item in the World.
    document.querySelector('#inventory [data-inventory-slot="0"]')!.dispatchEvent(
      new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2 })
    );
  });
  await expect(message).toHaveText('Inventory changed. Select the item again.');
  await expect(gold).toHaveText('◆ 9350');
  await expect(slot).toHaveAttribute('data-inventory-item', 'boots');
  await slot.click({ button: 'right' });
  await expect(message).toHaveText('Item sold');
  await expect(gold).toHaveText('◆ 9560');
  await expect(page.locator('#inventory [data-inventory-slot="1"]')).toHaveAttribute(
    'data-inventory-item',
    'sword'
  );
});
