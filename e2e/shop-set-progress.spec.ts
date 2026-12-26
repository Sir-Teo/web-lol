import { expect, test, type Page } from '@playwright/test';
import { ITEM_SETS_STORAGE_KEY } from '../src/storage/item-sets';

async function openSet(page: Page, url: string) {
  const set = {
    title: 'First shop',
    blocks: [
      { type: 'Start', items: [{ id: '1001', count: 2 }, { id: '999999' }, { id: '2003' }] },
      { type: 'Supplies', items: [{ id: '2003' }, { id: '2003', count: 2 }] },
    ],
  };
  await page.addInitScript(({ key, set }) => localStorage.setItem(key, JSON.stringify([set])), {
    key: ITEM_SETS_STORAGE_KEY,
    set,
  });
  await page.goto(url);
  await page.locator('#loading').waitFor({ state: 'detached' });
  await page.locator('#shop-button').click();
  const shop = page.getByRole('dialog', { name: 'Item shop' });
  await shop.getByRole('tab', { name: 'Item Sets' }).click();
  return shop;
}

test('Next skips a newly locked item and inspects without buying', async ({ page }) => {
  const shop = await openSet(page, '/?scene=fixture');
  const start = shop.getByRole('region', { name: 'Start', exact: true });
  const next = start.locator('.shop-set-next');
  const purchase = shop.locator('[data-purchase-recipe]');

  await expect(next).toHaveText('Next · Boots');
  await start.locator('[data-set-buy="boots"]').click({ button: 'right' });
  await expect(next).toHaveText('Next · Health Potion');
  await next.click();
  await expect(purchase).toContainText('Purchase Health Potion');
  await expect(start.locator('.shop-set-progress')).toContainText('1/3 owned');
  await purchase.click();
  await expect(start.locator('.shop-set-progress')).toContainText('2/3 owned');
  await expect(next).toBeHidden();
});

test('repeated entries share one potion stack in order through sale and Undo', async ({ page }) => {
  // Only public matches record shop Undo history.
  const shop = await openSet(page, '/');
  const supplies = shop.getByRole('region', { name: 'Supplies' });
  const counts = supplies.locator('.shop-set-count');
  const progress = supplies.locator('.shop-set-progress');
  const next = supplies.locator('.shop-set-next');
  const potion = supplies.locator('[data-set-buy="health-potion"]').last();
  await expect(counts).toHaveText(['', '×2']);
  await potion.click({ button: 'right' });
  await expect(counts).toHaveText(['✓', '×2']);
  await potion.click({ button: 'right' });
  await expect(counts).toHaveText(['✓', '1/2']);
  await potion.click({ button: 'right' });
  await expect(counts).toHaveText(['✓', '✓2']);
  await expect(progress).toContainText('3/3 owned');
  await expect(next).toBeHidden();

  await page.locator('#inventory [data-inventory-slot="0"]').click({ button: 'right' });
  await expect(progress).toContainText('2/3 owned');
  await expect(counts).toHaveText(['✓', '1/2']);
  await expect(next).toBeVisible();
  await expect(next).toHaveText('Next · Health Potion');
  await shop.getByRole('button', { name: '↶ Undo' }).click();
  await expect(progress).toContainText('3/3 owned');
  await expect(counts).toHaveText(['✓', '✓2']);
  await expect(next).toBeHidden();
});
