import { expect, test } from '@playwright/test';
import type { World } from '../src/simulation/world';
import { PLAYER_SETTINGS_STORAGE_KEY } from '../src/storage/player-settings';

type FixtureWindow = Window & { __GAME__: { world: World; ready: boolean } };

test('open shop availability follows gold, components, capacity and fountain access', async ({
  page,
}, info) => {
  await page.goto('/?scene=fixture');
  await page.waitForFunction(() => (window as FixtureWindow).__GAME__?.ready);
  await page.locator('#loading').waitFor({ state: 'detached' });
  await page.keyboard.press('p');
  const belt = page.locator('[data-buy="belt"]');
  const ruby = page.locator('[data-buy="ruby"]');
  const hudShop = page.locator('#shop-button');
  await expect(hudShop).toHaveAttribute('data-shop-in-range', '');
  const inRangeBorder = await hudShop.evaluate((button) => getComputedStyle(button).borderTopColor);
  await expect(belt).toHaveAttribute('data-purchase-state', 'gold');
  await expect(belt).toBeEnabled();
  await expect(belt.locator('b')).toBeVisible();
  await expect(belt.locator('.shop-purchase-lock')).toBeHidden();
  await expect(belt).toHaveAttribute('data-purchase-reason', 'Not enough gold');
  await page.evaluate(() => {
    const w = (window as FixtureWindow).__GAME__.world;
    w.player.gold = 5000;
    for (const id of ['ruby', 'sword', 'sword', 'sword', 'sword', 'sword']) w.buy(id);
    w.player.gold = 500;
  });
  await expect(belt).toHaveAttribute('data-purchase-state', 'ready');
  await expect(belt.locator('b')).toHaveText('◆ 500');
  await expect(ruby).toHaveAttribute('data-purchase-state', 'locked');
  await expect(ruby.locator('b')).toBeHidden();
  await expect(ruby.locator('.shop-purchase-lock')).toBeVisible();
  await ruby.press('Enter');
  const tip = page.getByRole('tooltip').filter({ hasText: 'Ruby Crystal' });
  await expect(tip).toContainText('Inventory is full');
  await expect(tip).toContainText('Item unavailable');
  const action = page.locator('[data-purchase-recipe]');
  await expect(action).toHaveText('Item Unavailable');
  await expect(action).toBeDisabled();
  await page.screenshot({ path: info.outputPath('desktop-shop-availability.png') });
  await belt.click();
  await expect(action).toHaveText('Purchase Giant’s Belt · ◆ 500');
  await expect(action).toBeEnabled();
  await page.evaluate(() => {
    (window as FixtureWindow).__GAME__.world.hero.x += 1000;
  });
  await expect(hudShop).not.toHaveAttribute('data-shop-in-range', '');
  await expect(hudShop).not.toHaveCSS('border-top-color', inRangeBorder);
  await expect(belt).toHaveAttribute('data-purchase-state', 'range');
  await expect(belt.locator('b')).toBeVisible();
  await expect(belt).toHaveAttribute('data-purchase-reason', 'Return to your fountain to purchase items');
  await expect(action).toHaveText('Queue Giant’s Belt');
  await action.click();
  await expect(action).toHaveText('Item Queued');
  await expect(action).toBeDisabled();
  await expect(page.locator('.shop-balance b')).toHaveText('◆ 500');
  await page.evaluate(() => {
    (window as FixtureWindow).__GAME__.world.hero.x -= 1000;
  });
  await expect(hudShop).toHaveAttribute('data-shop-in-range', '');
  await expect(hudShop).toHaveCSS('border-top-color', inRangeBorder);
  await expect(belt).toHaveAttribute('data-purchase-state', 'ready');
  await expect(action).toHaveText('Purchase Giant’s Belt · ◆ 500');
  await expect(action).toBeEnabled();
  await expect(page.locator('.shop-balance b')).toHaveText('◆ 500');
});

test('compact shop distinguishes unaffordable, distant, and locked purchases', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 360, height: 350 });
  await page.addInitScript(
    (key) => localStorage.setItem(key, JSON.stringify({ shopScale: 125, textScale: 1.25 })),
    PLAYER_SETTINGS_STORAGE_KEY
  );
  await page.goto('/?scene=fixture');
  await page.waitForFunction(() => (window as FixtureWindow).__GAME__?.ready);
  await page.locator('#loading').waitFor({ state: 'detached' });
  await page.evaluate(() => {
    (window as FixtureWindow).__GAME__.world.player.gold = 10;
  });
  await page.locator('#shop-button').click();
  const shop = page.getByRole('dialog', { name: 'Item shop' });
  await shop.getByRole('button', { name: 'Quickbuy', exact: true }).click();
  const boots = shop.locator('[data-quick-buy="boots"]');
  const farsight = shop.locator('[data-trinket="farsight"]');
  await expect(farsight).toHaveAccessibleName('Farsight Alteration, Requires champion level 9');
  await expect(farsight.locator('.shop-purchase-lock')).toBeInViewport({ ratio: 1 });
  await boots.click();
  const action = shop.locator('[data-purchase-recipe]');
  const recipe = shop.getByRole('button', { name: 'View recipe' });
  await expect(action).toHaveText('Not Enough Gold');
  await expect(action).toBeDisabled();

  await page.evaluate(() => {
    (window as FixtureWindow).__GAME__.world.hero.x += 1000;
  });
  await expect(boots).toHaveAttribute('data-purchase-state', 'range');
  await expect(action).toHaveText('Not Enough Gold');
  await page.evaluate(() => {
    (window as FixtureWindow).__GAME__.world.player.gold = 500;
  });
  await expect(action).toHaveText('Too Far From Shop');
  await expect(action).toBeInViewport({ ratio: 1 });
  const label = action.locator('.shop-recipe-action-label');
  expect(await label.evaluate((node) => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
  const reason = shop.locator('#shop-recipe-reason');
  await expect(reason).toHaveText('Return to your fountain');
  expect(await reason.evaluate((node) => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
  await expect(recipe).toBeInViewport({ ratio: 1 });
  const [actionBox, recipeBox] = await Promise.all([action.boundingBox(), recipe.boundingBox()]);
  expect(actionBox!.x + actionBox!.width).toBeLessThanOrEqual(recipeBox!.x);
  await page.screenshot({ path: info.outputPath('compact-shop-out-of-range.png') });

  await page.evaluate(() => {
    (window as FixtureWindow).__GAME__.world.hero.x -= 1000;
  });
  await expect(action).toHaveText('Purchase Boots · ◆ 300');
  await action.click();
  await expect(shop.locator('.shop-message')).toHaveText('Item purchased');
  await expect(boots.locator('.shop-purchase-lock')).toBeInViewport({ ratio: 1 });
  await expect(action).toHaveText('Item Unavailable');
  await boots.click({ button: 'right' });
  await expect(shop.locator('.shop-message')).toHaveText('You already own boots');
  await expect(shop.locator('.shop-balance b')).toHaveText('◆ 200');
});
