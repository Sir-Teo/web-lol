import { expect, test, type Page } from '@playwright/test';
import { PLAYER_SETTINGS_STORAGE_KEY } from '../src/storage/player-settings';

async function openShop(page: Page) {
  await page.goto('/');
  await page.locator('#loading').waitFor({ state: 'detached' });
  const hudShop = page.locator('#shop-button');
  await hudShop.click();
  const shop = page.getByRole('dialog', { name: 'Item shop' });
  return {
    hudShop,
    ring: hudShop.locator('.shop-queue-icon'),
    shop,
    balance: shop.locator('.shop-balance b'),
    action: shop.locator('[data-purchase-recipe]'),
    inspect: (id: string) => shop.locator(`[data-buy="${id}"]`),
    close: shop.getByRole('button', { name: 'Close menu' }),
    back: shop.getByRole('button', { name: 'Back to items' }),
  };
}

async function addGold(page: Page) {
  await page.locator('#practice-button').click();
  await page.getByRole('button', { name: 'Add 1,000 gold' }).click();
  await page.getByRole('button', { name: 'Close menu' }).click();
}

test('compact queue keeps a live HUD reminder and opens the queued recipe when affordable', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 360, height: 350 });
  await page.addInitScript(
    (key) =>
      localStorage.setItem(
        key,
        JSON.stringify({ shopScale: 125, enableItemComponentPurchasing: false })
      ),
    PLAYER_SETTINGS_STORAGE_KEY
  );
  const { shop, hudShop, ring, balance, action, inspect, close, back } = await openShop(page);
  const search = shop.getByRole('searchbox');
  await search.fill('serrated dirk');
  await inspect('dirk').click();
  const dirk = shop.locator('[data-recipe-id="dirk"]');
  await inspect('dirk').click({ button: 'right' });
  await expect(balance).toHaveText('◆ 500');
  await expect(action).toHaveText('Purchase Components');
  await expect(action).toBeInViewport({ ratio: 1 });
  await action.click();
  await expect(balance).toHaveText('◆ 150');
  await expect(action).toHaveText('Item Queued');
  await expect(action).toBeDisabled();
  await shop.getByRole('button', { name: 'View recipe' }).click();
  await expect(dirk).toBeVisible();
  await back.click();
  await close.click();
  await expect(hudShop).toHaveAccessibleName(
    'Open queued recipe: Serrated Dirk, 500 gold needed. 150 gold available'
  );
  await expect(ring).toHaveCSS('--queue-progress', '50%');
  await expect(ring).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: info.outputPath('compact-queue-progress.png') });

  await addGold(page);
  await expect(ring).toHaveClass(/ready/);
  await expect(ring).toHaveCSS('--queue-progress', '100%');
  await expect(hudShop).toHaveAccessibleName(
    'Open queued recipe: Serrated Dirk, enough gold. 1150 gold available'
  );
  await page.screenshot({ path: info.outputPath('compact-queue-ready.png') });
  await page.keyboard.press('p');
  await search.fill('long sword');
  await shop.locator('[data-buy="sword"]').click({ button: 'right' });
  await expect(balance).toHaveText('◆ 800');
  await close.click();
  await expect(hudShop).toHaveAccessibleName(
    'Open queued recipe: Serrated Dirk, enough gold. 800 gold available'
  );
  await hudShop.click();
  await expect(shop.getByRole('heading', { name: 'Serrated Dirk', level: 3 })).toBeVisible();
  await expect(action).toHaveText('Purchase Serrated Dirk · ◆ 300');
  await action.click();
  await expect(balance).toHaveText('◆ 500');
  await close.click();
  await expect(ring).toBeHidden();
  await expect(hudShop).toHaveAccessibleName('Open item shop, 500 gold');
});

test('component purchasing fills repeated branches once and leaves ordinary Undo available', async ({
  page,
}, info) => {
  const { shop, hudShop, balance, action, inspect, back, close, ring } = await openShop(page);
  await close.click();
  await addGold(page);
  await hudShop.click();
  const tome = shop.locator('[data-buy="tome"]');
  await tome.click({ button: 'right' });
  await expect(balance).toHaveText('◆ 1100');
  await tome.click({ button: 'right' });
  await expect(balance).toHaveText('◆ 700');
  await close.click();
  await hudShop.click();
  await shop.getByRole('searchbox').fill('serrated dirk');
  await inspect('dirk').click();
  await expect(action).toHaveText('Purchase Components');
  await page.screenshot({ path: info.outputPath('purchase-components.png') });
  await shop.locator('[data-recipe-id="dirk"]').dblclick();
  await expect(balance).toHaveText('◆ 0');
  const credits = shop.locator('.shop-recipe-credit:not([hidden])');
  await expect(credits).toHaveCount(2);
  await expect(action).toHaveAccessibleDescription('Serrated Dirk · ◆ 300 remaining');
  const undo = shop.getByRole('button', { name: '↶ Undo' });
  await undo.click();
  await expect(balance).toHaveText('◆ 350');
  await expect(credits).toHaveCount(1);
  await expect(action).toHaveText('Purchase Components');
  await back.click();
  await shop.getByRole('button', { name: 'Inventory', exact: true }).press('Enter');
  await expect(shop.getByRole('button', { name: /^Long Sword, slot/ })).toHaveCount(1);
  await close.click();
  await expect(ring).toHaveCSS('--queue-progress', '70%');
});

test('nested progress counts once, replacing the queue does not spend, and both clear gestures work', async ({
  page,
}) => {
  const { shop, hudShop, ring, balance, action, inspect, close } = await openShop(page);
  await inspect('triforce').click();
  await action.click();
  await expect(balance).toHaveText('◆ 100');
  await expect(action).toHaveText('Item Queued');
  await expect(shop.locator('.shop-recipe-credit:not([hidden])')).toHaveCount(0);
  await close.click();
  await expect(ring).toHaveCSS('--queue-progress', '15%');
  await hudShop.click();
  await shop.getByRole('button', { name: 'Back to items' }).click();
  await inspect('dirk').click();
  await expect(action).toHaveText('Replace Queued Item');
  await action.click();
  await expect(action).toHaveText('Item Queued');
  await expect(balance).toHaveText('◆ 100');
  await close.click();
  await expect(hudShop).toHaveAccessibleName(/Serrated Dirk, 900 gold needed/);
  await hudShop.press('Delete');
  await expect(ring).toBeHidden();

  await hudShop.click();
  await action.click();
  await close.click();
  await hudShop.click({ button: 'right' });
  await expect(ring).toBeHidden();
  await expect(hudShop).toHaveAccessibleName('Open item shop, 100 gold');
});

test('shop pings use the live quote without selecting, buying, or clearing the queue', async ({
  page,
}, info) => {
  const { shop, hudShop, balance, action, inspect, close, ring } = await openShop(page);
  const status = shop.locator('.shop-message');
  const hudPing = page.getByRole('status', { name: 'Shop ping' });
  const search = shop.getByRole('searchbox');
  await search.fill('serrated dirk');
  const dirk = inspect('dirk');
  await dirk.dblclick({ modifiers: ['Alt'] });
  await expect(status).toHaveText('Serrated Dirk — Need 500 more gold');
  await expect(action).toBeHidden();
  await expect(balance).toHaveText('◆ 500');
  await expect(ring).toBeHidden();

  await dirk.click();
  const sword = shop.getByRole('button', { name: 'Long Sword', exact: true }).first();
  await sword.click({ modifiers: ['Control'] });
  await expect(status).toHaveText('Long Sword — Can afford');
  await expect(action).toHaveText('Purchase Components');
  await expect(balance).toHaveText('◆ 500');
  await action.click();
  await expect(balance).toHaveText('◆ 150');
  await expect(action).toHaveText('Item Queued');
  await dirk.press('Alt+Enter');
  await expect(status).toHaveText('Serrated Dirk — Need 500 more gold');
  await expect(dirk).toBeFocused();
  await close.click();

  await hudShop.click({ modifiers: ['Alt'] });
  await expect(hudPing).toHaveText('Serrated Dirk — Need 500 more gold');
  await expect(shop).toBeHidden();
  await expect(ring).toHaveCSS('--queue-progress', '50%');
  await addGold(page);
  await hudShop.click({ modifiers: ['Control'] });
  await expect(hudPing).toHaveText('Serrated Dirk — Can afford');
  await expect(hudPing).toBeInViewport({ ratio: 1 });
  await expect(shop).toBeHidden();
  await expect(ring).toHaveClass(/ready/);
  await expect(hudShop).toHaveAccessibleName(/1150 gold available/);
  await page.screenshot({ path: info.outputPath('hud-queued-item-ping.png') });

  await hudShop.click({ button: 'right', modifiers: ['Control'] });
  await expect(ring).toHaveClass(/ready/);
  await hudShop.click({ button: 'right' });
  await expect(ring).toBeHidden();
  await hudShop.press('Alt+Enter');
  await expect(hudPing).toHaveText('1150 gold');
  await expect(shop).toBeHidden();
});

test('compact shop pings preserve access to the selected recipe and purchase controls', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 360, height: 350 });
  await page.addInitScript(
    (key) => localStorage.setItem(key, JSON.stringify({ shopScale: 125, textScale: 1.25 })),
    PLAYER_SETTINGS_STORAGE_KEY
  );
  const { shop, action, balance, inspect } = await openShop(page);
  const search = shop.getByRole('searchbox');
  await search.fill('infinity edge');
  await inspect('infinity-edge').click();
  await shop.getByRole('button', { name: 'View recipe' }).click();
  const root = shop.locator('[data-recipe-id="infinity-edge"]');
  await root.press('Control+Enter');
  const status = shop.locator('.shop-message');
  await expect(status).toHaveText('Infinity Edge — Need 3000 more gold');
  await expect(status).toBeInViewport({ ratio: 1 });
  await expect(action).toBeInViewport({ ratio: 1 });
  await expect(action).toHaveText(/^(Queue Infinity Edge|Purchase Components)$/);
  await expect(balance).toHaveText('◆ 500');
  await page.screenshot({ path: info.outputPath('compact-shop-item-ping.png') });
});
