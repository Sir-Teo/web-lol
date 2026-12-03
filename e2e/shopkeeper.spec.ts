import { expect, test, type Locator } from '@playwright/test';
import type { GameView } from '../src/render/view';
import type { World } from '../src/simulation/world';
import { PLAYER_SETTINGS_STORAGE_KEY } from '../src/storage/player-settings';

type GameWindow = Window & { __GAME__: { ready: boolean; view: GameView; world: World } };

async function centerOf(marker: Locator) {
  await expect(marker).toBeInViewport({ ratio: 1 });
  const { x, y, width, height } = (await marker.boundingBox())!;
  return { x: x + width / 2, y: y + height / 2 };
}

test('allied shopkeeper highlights on hover and opens the focused shop', async ({
  page,
}, info) => {
  await page.goto('/');
  await page.locator('#loading').waitFor({ state: 'detached' });
  const battlefield = page.locator('#battlefield');
  const coin = page.locator('.shopkeeper-coin');
  const label = page.locator('.shopkeeper-caption');
  const shop = page.getByRole('dialog', { name: 'Item shop' });

  await expect(label).toBeHidden();
  const { x, y } = await centerOf(coin);
  await page.mouse.move(x, y);
  await expect(battlefield).toHaveCSS('cursor', 'pointer');
  await expect(label).toHaveText('Item shop');
  await expect(label).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: info.outputPath('allied-shopkeeper-hover.png') });

  await page.mouse.move(x + 36, y);
  await expect(label).toBeHidden();
  await page.mouse.click(x + 36, y);
  await expect(shop).toBeHidden();

  await page.mouse.click(x, y);
  await expect(shop).toBeFocused();
  await expect(coin).toBeHidden();
  await expect(shop.locator('[data-buy="sword"]')).toHaveAttribute('data-purchase-state', 'ready');
  await shop.getByRole('button', { name: 'Close menu' }).click();
  await expect(coin).toBeVisible();
  await page.keyboard.press('p');
  await expect(shop).toBeFocused();
});

test('shopkeeper follows the camera and local team without granting trade access or intercepting attack-move', async ({
  page,
}) => {
  await page.goto('/');
  await page.waitForFunction(() => (window as GameWindow).__GAME__?.ready);
  const coin = page.locator('.shopkeeper-coin');
  const shop = page.getByRole('dialog', { name: 'Item shop' });
  const battlefield = page.locator('#battlefield');
  const blue = await centerOf(coin);
  await page.mouse.move(blue.x, blue.y);
  await expect(battlefield).toHaveCSS('cursor', 'pointer');

  const red = await page.evaluate(() => {
    const { world, view } = (window as GameWindow).__GAME__;
    const spawn = world.battlefield.spawns.red;
    view.locked = false;
    view.recenter({ ...world.hero, ...spawn });
    // Independent projection of the red-side source locator and local marker height.
    const point = { x: 13613.5302734375 - 7425, y: 7425 - 14729.36328125 };
    return view.screenPoint(point, 3.759956512451172 - view.ground(point));
  });
  await expect(coin).toBeHidden();
  await expect(battlefield).not.toHaveCSS('cursor', 'pointer');
  await page.mouse.click(red.x, red.y);
  await expect(shop).toBeHidden();

  await page.evaluate(() => {
    const { world } = (window as GameWindow).__GAME__;
    // Use the same camera pose with a red player still outside their fountain radius.
    world.hero.team = 'red';
  });
  await expect(battlefield).toHaveCSS('cursor', 'pointer');
  const allied = await centerOf(coin);
  expect(Math.hypot(allied.x - red.x, allied.y - red.y)).toBeLessThan(1);
  const heroPosition = () => page.evaluate(() => {
    const { hero } = (window as GameWindow).__GAME__.world;
    return { x: hero.x, y: hero.y, order: hero.order.type };
  });
  const initial = await heroPosition();
  await expect(page.locator('#shop-button')).not.toHaveAttribute('data-shop-in-range', '');
  await page.mouse.click(allied.x, allied.y);
  await expect(shop).toBeFocused();
  await expect(shop.locator('[data-buy="sword"]')).toHaveAttribute('data-purchase-state', 'range');
  await shop.locator('[data-buy="sword"]').click({ button: 'right' });
  await expect(shop.locator('.shop-balance b')).toHaveText('◆ 500');
  expect(await heroPosition()).toEqual(initial);
  await shop.getByRole('button', { name: 'Close menu' }).click();
  await expect(coin).toBeVisible();

  await page.mouse.move(allied.x, allied.y);
  await page.keyboard.press('a');
  await expect(battlefield).toHaveCSS('cursor', 'crosshair');
  await page.mouse.click(allied.x, allied.y);
  await expect(shop).toBeHidden();
  await expect(battlefield).toHaveCSS('cursor', 'pointer');
  await page.mouse.click(allied.x, allied.y, { button: 'right' });
  await expect(shop).toBeHidden();
});

test.describe('compact touch shopkeeper', () => {
  test.use({ viewport: { width: 360, height: 350 }, deviceScaleFactor: 2, hasTouch: true });

  test('opens the compact shop at 125% scaling with a tap', async ({ page }, info) => {
    await page.addInitScript(
      (key) => localStorage.setItem(key, JSON.stringify({
        hudScale: 1.25, minimapScale: 125, shopScale: 125, textScale: 1.25, showMinimapOnLeft: true,
      })),
      PLAYER_SETTINGS_STORAGE_KEY
    );
    await page.goto('/');
    await page.locator('#loading').waitFor({ state: 'detached' });
    const { x, y } = await centerOf(page.locator('.shopkeeper-coin'));
    await page.touchscreen.tap(x, y);
    const shop = page.getByRole('dialog', { name: 'Item shop' });
    await expect(shop).toBeFocused();
    await expect(shop.getByRole('button', { name: 'Close menu' })).toBeInViewport({ ratio: 1 });
    await expect(shop.getByRole('button', { name: 'Inventory', exact: true })).toBeInViewport({
      ratio: 1,
    });
    await page.screenshot({ path: info.outputPath('compact-shopkeeper-open.png') });
  });
});
