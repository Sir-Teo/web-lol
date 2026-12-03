import { expect, test, type Locator } from '@playwright/test';
import { PLAYER_SETTINGS_STORAGE_KEY } from '../src/storage/player-settings';

const receivesPointer = (locator: Locator) =>
  locator.evaluate((element) => {
    const box = element.getBoundingClientRect();
    return element.contains(
      document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)
    );
  });

test('desktop HUD slots select and sell without passing input to the rest of the HUD', async ({
  page,
}, info) => {
  await page.goto('/');
  await page.locator('#loading').waitFor({ state: 'detached' });
  await page.locator('#shop-button').click();
  const shop = page.getByRole('dialog', { name: 'Item shop' });
  const gold = shop.locator('.shop-balance b');
  await shop.locator('[data-buy="sword"]').click({ button: 'right' });
  await shop.locator('[data-buy="health-potion"]').click({ button: 'right' });
  await expect(gold).toHaveText('◆ 100');

  const sword = page.locator('#inventory [data-inventory-slot="0"]');
  const potion = page.locator('#inventory [data-inventory-slot="1"]');
  await expect(potion).toHaveAttribute('draggable', 'false');
  await expect(potion).toHaveAttribute('title', /Right-click to sell for 20 gold/);
  expect(await receivesPointer(potion)).toBe(true);
  expect(await receivesPointer(page.locator('#trinket'))).toBe(false);
  expect(await receivesPointer(page.locator('[data-ability="w"]'))).toBe(false);
  expect(await receivesPointer(page.locator('#minimap'))).toBe(false);
  expect(await receivesPointer(page.locator('#battlefield'))).toBe(false);

  await potion.click();
  const owned = shop.getByRole('button', { name: 'Health Potion, slot 2' });
  await expect(owned).toBeFocused();
  await expect(owned).toHaveAttribute('aria-pressed', 'true');
  await expect(potion).toHaveAttribute('data-shop-selected', '');
  await expect(shop.getByRole('heading', { name: 'Health Potion' }).first()).toBeVisible();
  await expect(gold).toHaveText('◆ 100');
  await page.screenshot({ path: info.outputPath('desktop-hud-inventory-inspection.png') });

  const trinket = (await page.locator('#trinket').boundingBox())!;
  await page.mouse.click(trinket.x + trinket.width / 2, trinket.y + trinket.height / 2);
  await expect(owned).toBeFocused();
  await sword.click({ button: 'right' });
  await expect(shop.locator('.shop-message')).toHaveText('Item sold');
  await expect(gold).toHaveText('◆ 345');
  await expect(page.locator('#gold')).toHaveText('345');
  await expect(sword.locator('img')).toHaveCount(0);
  await expect(potion).toHaveAttribute('data-inventory-item', 'health-potion');
  await expect(owned).toBeFocused();
  await shop.getByRole('button', { name: /Undo/ }).click();
  await expect(sword).toHaveAttribute('data-inventory-item', 'sword');
  await expect(gold).toHaveText('◆ 100');

  await shop.getByRole('button', { name: 'Close menu' }).click();
  await expect(sword).toHaveAttribute('draggable', 'true');
  await expect(sword).toHaveAttribute('title', 'Long Sword · Drag to move');
  await expect(potion).not.toHaveAttribute('data-shop-selected', '');
  expect(await receivesPointer(page.locator('#trinket'))).toBe(true);
});

test('the shop clears a scaled HUD above the desktop breakpoint and keeps compact selling reachable', async ({
  page,
}) => {
  await page.setViewportSize({ width: 960, height: 640 });
  await page.addInitScript(
    (key) =>
      localStorage.setItem(key, JSON.stringify({
        hudScale: 1.25,
        minimapScale: 125,
        shopScale: 125,
        textScale: 1.25,
        showMinimapOnLeft: true,
      })),
    PLAYER_SETTINGS_STORAGE_KEY
  );
  await page.goto('/');
  await page.locator('#loading').waitFor({ state: 'detached' });
  await page.locator('#shop-button').click();
  const shop = page.getByRole('dialog', { name: 'Item shop' });
  const hud = page.locator('.champion-hud');
  await shop.locator('[data-buy="sword"]').click({ button: 'right' });
  const slot = page.locator('#inventory [data-inventory-item="sword"]');
  await expect(slot).toBeInViewport({ ratio: 1 });
  const [dialogBox, hudBox] = await Promise.all([shop.boundingBox(), hud.boundingBox()]);
  expect(hudBox!.y - (dialogBox!.y + dialogBox!.height)).toBeGreaterThanOrEqual(10);
  expect(await receivesPointer(slot)).toBe(true);

  await page.setViewportSize({ width: 360, height: 350 });
  await shop.getByRole('button', { name: 'Inventory', exact: true }).click();
  expect(await receivesPointer(slot)).toBe(false);
  const owned = shop.getByRole('button', { name: 'Long Sword, slot 1' });
  await expect(owned).toBeInViewport({ ratio: 1 });
  await owned.press('Enter');
  await shop.getByRole('button', { name: 'Sell Long Sword for 245 gold' }).press('Enter');
  await expect(shop.locator('.shop-message')).toHaveText('Item sold');
  await expect(shop.locator('.shop-balance b')).toHaveText('◆ 395');
});
