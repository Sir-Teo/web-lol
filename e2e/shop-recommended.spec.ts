import { expect, test, type Page } from '@playwright/test';
import { PLAYER_SETTINGS_STORAGE_KEY } from '../src/storage/player-settings';

async function openShop(page: Page) {
  await page.locator('#shop-button').click();
  const shop = page.getByRole('dialog', { name: 'Item shop' });
  const recommended = shop.getByRole('tab', { name: 'Recommended' });
  if ((await recommended.getAttribute('aria-selected')) !== 'true') await recommended.click();
  const view = shop.getByRole('tabpanel', { name: 'Recommended' });
  return {
    shop,
    view,
    recommended,
    suggestions: view.getByRole('region', { name: 'Suggested Items' }),
    search: shop.getByRole('searchbox', { name: 'Search items' }),
    wallet: shop.locator('.shop-wallet b'),
  };
}

test('recommended cards promote owned-component builds and share normal shop actions', async ({
  page,
}, info) => {
  await page.goto('/');
  await page.locator('#loading').waitFor({ state: 'detached' });
  const { shop, view, recommended, suggestions, search, wallet } = await openShop(page);
  const blade = suggestions.getByRole('button', { name: 'Doran’s Blade' });
  const roleItems = view.getByRole('region', { name: 'Role Items' });
  const undo = shop.getByRole('button', { name: '↶ Undo' });
  const close = shop.getByRole('button', { name: 'Close menu' });
  await expect(suggestions.getByRole('button')).toHaveCount(3);
  await expect(roleItems.getByRole('button', { name: 'Infinity Edge' })).toBeVisible();
  await expect(blade).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: info.outputPath('recommended-starters.png') });

  await blade.focus();
  await expect(page.getByRole('tooltip').filter({ hasText: 'Doran’s Blade' })).toContainText('◆ 450');
  await blade.press('Alt+Enter');
  await expect(shop.locator('.shop-message')).toContainText('Can afford');
  await expect(wallet).toHaveText('◆ 500');
  await expect(blade).toHaveAttribute('aria-pressed', 'false');
  await blade.click();
  await expect(blade).toHaveAttribute('aria-pressed', 'true');
  await expect(shop.getByRole('heading', { name: 'Doran’s Blade', level: 3 })).toBeVisible();
  await blade.click({ button: 'right' });
  await expect(wallet).toHaveText('◆ 50');
  await expect(blade).toBeHidden();
  await expect(suggestions.getByRole('button')).toHaveCount(3);
  const upgrade = suggestions.getByRole('button', { name: 'Blade of the Ruined King' });
  await expect(upgrade).toHaveCount(0);
  await expect(shop.locator('.shop-message')).toHaveText('Item purchased');
  await undo.click();
  await expect(wallet).toHaveText('◆ 500');
  await expect(blade).toBeVisible();

  await close.click();
  await page.locator('#practice-button').click();
  await page.getByRole('button', { name: 'Add 1,000 gold' }).click();
  await page.getByRole('button', { name: 'Close menu' }).click();
  await page.locator('#shop-button').click();
  await expect(recommended).toHaveAttribute('aria-selected', 'true');
  await shop.getByRole('tab', { name: 'All Items' }).click();
  await search.fill('pickaxe');
  await shop.locator('[data-buy="pickaxe"]').click({ button: 'right' });
  await expect(wallet).toHaveText('◆ 625');
  await recommended.click();
  await expect(search).toHaveValue('pickaxe');
  await shop.getByRole('button', { name: 'Clear search' }).click();
  await expect(upgrade).toBeVisible();
  await expect(upgrade).toContainText('Uses owned components');
  await expect(upgrade).toContainText('◆ 2325');
  await upgrade.click();
  await expect(shop.getByRole('heading', { name: 'Blade of the Ruined King', level: 3 })).toBeVisible();
  await expect(upgrade).toHaveAttribute('aria-pressed', 'true');
  await upgrade.hover();
  const tip = page.getByRole('tooltip').filter({ hasText: 'Blade of the Ruined King' });
  await expect(tip).toBeVisible();
  const [suggestion, availability] = await Promise.all([
    tip.getByText('Uses owned components', { exact: true }).boundingBox(),
    tip.getByText('Not enough gold', { exact: true }).boundingBox(),
  ]);
  expect(suggestion!.y + suggestion!.height).toBeLessThan(availability!.y);
  await search.hover();
  await search.focus();
  await expect(tip).toBeHidden();
  await page.screenshot({ path: info.outputPath('recommended-component-build.png') });
  await undo.click();
  await expect(blade).toBeVisible();
});

test('three recommendations remain reachable at 360 × 350 with 125% shop and text scales', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 360, height: 350 });
  await page.addInitScript(
    (key) => localStorage.setItem(key, JSON.stringify({ shopScale: 125, textScale: 1.25 })),
    PLAYER_SETTINGS_STORAGE_KEY
  );
  await page.goto('/');
  await page.locator('#loading').waitFor({ state: 'detached' });
  const { shop, suggestions, search, wallet } = await openShop(page);
  const buttons = suggestions.getByRole('button');
  const footer = shop.locator('.shop-foot');
  await expect(buttons).toHaveCount(3);
  await expect(search).toBeInViewport({ ratio: 1 });
  for (const card of await buttons.all()) {
    await expect(card).toBeInViewport({ ratio: 0.99 });
    const artwork = (await card.locator('img').boundingBox())!;
    expect(Math.abs(artwork.width - artwork.height)).toBeLessThan(0.5);
  }
  const [first, third, bottom] = await Promise.all([
    buttons.first().boundingBox(),
    buttons.last().boundingBox(),
    footer.boundingBox(),
  ]);
  expect(first!.y).toBe(third!.y);
  expect(first!.x + first!.width).toBeLessThan(third!.x);
  expect(third!.y + third!.height).toBeLessThan(bottom!.y);
  await page.screenshot({ path: info.outputPath('compact-recommended.png') });
  await buttons.first().focus();
  await expect(page.getByRole('tooltip').filter({ hasText: 'Doran’s Blade' })).toContainText(
    'Opening purchase'
  );
  await buttons.last().click();
  await expect(shop.getByRole('heading', { name: 'Boots', level: 3 })).toBeVisible();
  await expect(shop.locator('[data-purchase-recipe]')).toBeInViewport({ ratio: 1 });
  await expect(wallet).toHaveText('◆ 500');
});

test('Smite suggests the eligible companions before lane gear, including after Undo', async ({
  page,
}) => {
  await page.goto('/');
  await page.locator('#loading').waitFor({ state: 'detached' });
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'New match', exact: true }).click();
  await page.getByRole('button', { name: 'Lux', exact: true }).click();
  await page.getByRole('group', { name: 'F spell' }).getByRole('button', { name: 'Smite' }).click();
  await Promise.all([
    page.waitForEvent('load'),
    page.getByRole('button', { name: 'Start practice', exact: true }).click(),
  ]);
  await page.locator('#loading').waitFor({ state: 'detached' });
  await page.getByRole('button', { name: 'Return to the Rift', exact: true }).click();
  const { shop, suggestions, wallet } = await openShop(page);
  const pet = suggestions.getByRole('button', { name: 'Gustwalker Hatchling' });
  await expect(suggestions.getByRole('button')).toHaveCount(3);
  await expect(suggestions.getByRole('button', { name: 'Doran’s Ring' })).toHaveCount(0);
  await expect(pet).toHaveAttribute('data-purchase-state', 'ready');
  await pet.click({ button: 'right' });
  await expect(wallet).toHaveText('◆ 50');
  await expect(pet).toBeHidden();
  await expect(suggestions.getByRole('button', { name: 'Luden’s Companion' })).toBeVisible();
  await shop.getByRole('button', { name: '↶ Undo' }).click();
  await expect(pet).toBeVisible();
  await expect(wallet).toHaveText('◆ 500');
});
