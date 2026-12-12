import { expect, test, type Page } from '@playwright/test';
import { ITEMS } from '../src/content/rules';
import { PLAYER_SETTINGS_STORAGE_KEY } from '../src/storage/player-settings';

async function showShop(page: Page) {
  await page.locator('#loading').waitFor({ state: 'detached' });
  await page.locator('#shop-button').click();
}

async function openShop(page: Page) {
  await page.goto('/');
  await showShop(page);
  return {
    shop: page.getByRole('dialog', { name: 'Item shop' }),
    search: page.getByRole('searchbox', { name: 'Search items' }),
    cards: page.locator('#shop-view-all [data-buy]:not([hidden])'),
    categories: page.getByRole('group', { name: 'Item categories' }),
    stats: page.getByRole('group', { name: 'Filter by item stats' }),
  };
}

test('keyboard shop tooltips keep their gap after the paused catalog reflows', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { shop, search } = await openShop(page);
  await page.evaluate(() => (window as any).__GAME__.setPaused(true));
  const card = shop.locator('[data-buy="triforce"]');
  const tip = page.getByRole('tooltip').filter({ hasText: 'Trinity Force' });
  const expectGap = async () => {
    await page.evaluate(
      () =>
        new Promise<void>((done) =>
          requestAnimationFrame(() => requestAnimationFrame(() => done()))
        )
    );
    await expect(tip).toBeInViewport({ ratio: 1 });
    const [box, anchor] = await Promise.all([tip.boundingBox(), card.boundingBox()]);
    if (!box || !anchor) throw new Error('Missing tooltip or catalog item');
    const gap = Math.max(anchor.y - box.y - box.height, box.y - anchor.y - anchor.height);
    expect(Math.abs(gap - 8)).toBeLessThan(0.5);
  };
  for (let i = 0; i < 3; i++) {
    await shop.getByRole('tab', { name: 'Recommended' }).click();
    await shop.getByRole('tab', { name: 'All Items' }).click();
    await search.fill('');
    await search.fill('trinity');
    await card.press('Enter');
    await page.mouse.move(0, 0);
    await expectGap();
  }
  for (const height of [840, 780, 900]) {
    await page.setViewportSize({ width: 1440, height });
    await expectGap();
  }
});

test('All Items uses one icon grid per tier, with reversible tier order and live quotes', async ({
  page,
}, info) => {
  const { shop, search, cards } = await openShop(page);
  const all = shop.getByRole('tab', { name: 'All Items' });
  const view = shop.getByRole('tabpanel', { name: 'All Items' });
  const names = view.locator('.shop-catalog-tier > h3');
  await expect(all).toHaveAttribute('aria-selected', 'true');
  await expect(names).toHaveText(['Starter', 'Basic', 'Epic', 'Legendary']);
  const allIds = ITEMS.map((item) => item.id).sort();
  const listingIds = () =>
    cards.evaluateAll((tiles) => tiles.map((tile) => tile.getAttribute('data-buy')).sort());
  expect(await listingIds()).toEqual(allIds);
  const starter = view.getByRole('region', { name: 'Starter', exact: true });
  const potion = starter.getByRole('button', { name: 'Health Potion', exact: true });
  const ward = starter.getByRole('button', { name: 'Control Ward', exact: true });
  const [potionBox, wardBox] = await Promise.all([potion.boundingBox(), ward.boundingBox()]);
  expect(potionBox!.y).toBe(wardBox!.y);
  expect(potionBox!.x + potionBox!.width).toBeLessThan(wardBox!.x);
  await expect(
    view.getByRole('region', { name: 'Basic' }).locator('[data-buy="sword"]')
  ).toBeVisible();
  await expect(
    view.getByRole('region', { name: 'Legendary' }).locator('[data-buy="infinity-edge"]')
  ).toBeVisible();
  await expect(
    view.getByRole('region', { name: 'Epic' }).getByRole('button').first()
  ).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: info.outputPath('all-items-tier-grid.png') });

  const order = shop.getByRole('button', { name: 'Swap item order' });
  await order.click();
  await expect(order).toHaveAttribute('aria-pressed', 'true');
  await expect(names).toHaveText(['Legendary', 'Epic', 'Basic', 'Starter']);
  expect(await listingIds()).toEqual(allIds);
  await search.fill('ruby');
  await expect(view.locator('.shop-catalog-tier:not([hidden]) > h3')).toHaveText(['Epic', 'Basic']);
  const belt = view
    .getByRole('region', { name: 'Epic' })
    .getByRole('button', { name: 'Giant’s Belt' });
  const tip = page.getByRole('tooltip').filter({ hasText: 'Giant’s Belt' });
  await belt.hover();
  await expect(tip).toContainText('◆ 900');
  await expect(tip).toContainText('Not enough gold');
  await expect(tip).toBeInViewport({ ratio: 1 });
  await view.locator('[data-buy="ruby"]').click({ button: 'right' });
  await search.hover();
  await belt.focus();
  await expect(tip).toContainText('◆ 500');
  await expect(tip).toContainText('+350 Health');
  await expect(belt).toHaveAccessibleDescription(/◆ 500/);
  await search.press('Escape');
  await expect(tip).toBeHidden();
});

test('the Recommended view persists, and Popular also includes recipe components', async ({
  page,
}) => {
  const { shop, cards, categories, search } = await openShop(page);
  const all = shop.getByRole('tab', { name: 'All Items' });
  const recommended = shop.getByRole('tab', { name: 'Recommended' });
  await categories.getByRole('button', { name: 'Popular' }).click();
  await expect(shop.locator('[data-buy="infinity-edge"]')).toBeVisible();
  await expect(shop.locator('[data-buy="agility"]')).toBeVisible();
  await all.focus();
  await all.press('ArrowLeft');
  await expect(recommended).toBeFocused();
  await expect(recommended).toHaveAttribute('aria-selected', 'true');
  await expect(shop.locator('[data-buy="agility"]')).toBeHidden();
  await expect(categories).toBeHidden();
  const view = shop.getByRole('tabpanel', { name: 'Recommended' });
  await expect(view.getByRole('region', { name: 'Suggested Items' })).toBeVisible();
  await search.fill('agility');
  await expect(view.getByRole('status')).toHaveText('No items match. Try another search.');
  await all.click();
  await expect(search).toHaveValue('agility');
  await expect(categories.getByRole('button', { name: 'Popular' })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  await expect(cards).toHaveCount(1);
  await recommended.click();
  await shop.getByRole('button', { name: 'Close menu' }).click();
  await showShop(page);
  await expect(recommended).toHaveAttribute('aria-selected', 'true');
  await expect(search).toHaveValue('');
  await page.reload();
  await showShop(page);
  await expect(recommended).toHaveAttribute('aria-selected', 'true');
  await expect(view).toBeVisible();
});

test('class views include recipe components and combine with search and stats', async ({
  page,
}, info) => {
  const { shop, cards, categories, search, stats } = await openShop(page);
  const tile = (id: string) => shop.locator(`[data-buy="${id}"]`);
  const classButton = (name: string) => categories.getByRole('button', { name, exact: true });
  const filters = categories.getByRole('button');
  await expect(filters).toHaveText([
    'All',
    'Popular',
    'Fighter',
    'Marksman',
    'Assassin',
    'Mage',
    'Tank',
    'Support',
    'Starter & Consumable',
    'Boots',
    'Attack',
    'Magic',
    'Defense',
    'Support gear',
  ]);
  const primaryRow = await filters.evaluateAll((buttons) =>
    buttons.slice(0, 8).map((button) => button.getBoundingClientRect().top)
  );
  expect(new Set(primaryRow).size).toBe(1);
  for (const [view, shown, excluded] of [
    ['Fighter', 'black-cleaver', 'infinity-edge'],
    ['Marksman', 'infinity-edge', 'youmuus'],
    ['Assassin', 'youmuus', 'ludens'],
    ['Mage', 'ludens', 'kraken'],
    ['Tank', 'force-of-nature', 'youmuus'],
    ['Support', 'locket', 'bloodthirster'],
  ]) {
    await classButton(view).click();
    await expect(classButton(view)).toHaveAttribute('aria-pressed', 'true');
    await expect(tile(shown)).toBeVisible();
    await expect(tile(excluded)).toBeHidden();
  }
  await classButton('Assassin').click();
  await expect(tile('dirk')).toBeVisible();
  await expect(tile('sword')).toBeVisible();
  await expect(tile('dirk')).toHaveCount(1);
  await classButton('Mage').click();
  await expect(tile('sapphire')).toBeVisible();
  await page.screenshot({ path: info.outputPath('mage-class-view.png') });

  await search.fill('cloth');
  await expect(tile('cloth')).toBeVisible();
  await shop.getByRole('button', { name: 'Stats', exact: true }).click();
  await stats.getByRole('button', { name: 'Ability power', exact: true }).click();
  await expect(cards).toHaveCount(0);
  await stats.getByRole('button', { name: 'Clear stats' }).click();
  await expect(cards).toHaveCount(2);
  await expect(tile('cloth')).toBeVisible();
  await expect(tile('vest')).toBeVisible();
  await shop.getByRole('tab', { name: 'Recommended' }).click();
  await expect(categories).toBeHidden();
  await shop.getByRole('tab', { name: 'All Items' }).click();
  await expect(classButton('Mage')).toHaveAttribute('aria-pressed', 'true');
  await expect(search).toHaveValue('cloth');
  await expect(tile('cloth')).toBeVisible();
  await expect(shop.locator('.shop-balance b')).toHaveText('◆ 500');
});

test('shop search supports keyboard navigation, names, effects and a recoverable empty state', async ({
  page,
}, info) => {
  const { shop, search, cards, categories } = await openShop(page);
  const all = categories.getByRole('button', { name: 'All', exact: true });
  const toggle = shop.getByRole('button', { name: 'Stats', exact: true });
  await search.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(search).toBeFocused();
  await search.pressSequentially("  Luden's COMP ");
  await expect(shop).toBeVisible();
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toHaveAttribute('data-buy', 'ludens');
  await page.keyboard.press('Tab');
  await expect(shop.getByRole('button', { name: 'Clear search' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(toggle).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(all).toBeFocused();

  await search.fill('wraith step');
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toHaveAttribute('data-buy', 'youmuus');
  await search.fill('mr');
  await expect(shop.locator('[data-buy="mantle"]')).toBeVisible();
  await expect(page.locator('[data-buy="sword"]')).toBeHidden();
  await page.screenshot({ path: info.outputPath('shop-search.png') });

  await search.fill('<not-an-item>');
  await expect(cards).toHaveCount(0);
  await expect(shop.getByRole('status').filter({ hasText: 'No items match' })).toBeVisible();
  await shop.getByRole('button', { name: 'Clear search' }).click();
  await expect(search).toBeFocused();
  await expect(search).toHaveValue('');
  await expect(cards.first()).toHaveAttribute('data-buy', 'health-potion');
  await expect(shop.getByText('No items match.', { exact: false })).toHaveCount(0);

  await search.fill('ruby');
  const beltPrice = shop.locator('[data-buy="belt"] b');
  await expect(beltPrice).toHaveText('◆ 900');
  await shop.locator('[data-buy="ruby"]').click({ button: 'right' });
  await expect(beltPrice).toHaveText('◆ 500');
  await expect(search).toHaveValue('ruby');
  await search.press('Escape');
  await expect(shop).toBeHidden();
});

test('stat filters intersect granted stats, category and text without buying anything', async ({
  page,
}, info) => {
  const { shop, search, cards, categories, stats } = await openShop(page);
  const toggle = shop.getByRole('button', { name: /^Stats\b/ });
  await toggle.click();
  const armor = stats.getByRole('button', { name: 'Armor', exact: true });
  const resist = stats.getByRole('button', { name: 'Magic resistance', exact: true });
  await armor.click();
  await expect(page.locator('[data-buy="cloth"]')).toBeVisible();
  await expect(page.locator('[data-buy="black-cleaver"]')).toBeHidden();
  await resist.click();
  await expect(armor).toHaveAttribute('aria-pressed', 'true');
  await expect(resist).toHaveAttribute('aria-pressed', 'true');
  await expect(toggle).toHaveText('Stats (2)');
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toHaveAttribute('data-buy', 'locket');
  await page.screenshot({ path: info.outputPath('shop-stat-filters.png') });
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(toggle).toHaveText('Stats (2)');
  await expect(cards).toHaveCount(1);
  await toggle.click();

  await categories.getByRole('button', { name: 'Boots', exact: true }).click();
  await expect(cards).toHaveCount(0);
  await armor.click();
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toHaveAttribute('data-buy', 'mercs');
  await search.fill('steel');
  await expect(cards).toHaveCount(0);
  await stats.getByRole('button', { name: 'Clear stats' }).click();
  await expect(toggle).toBeFocused();
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toHaveAttribute('data-buy', 'steelcaps');
  await expect(shop.locator('[data-sell]')).toHaveCount(0);
  await expect(shop.getByRole('button', { name: '↶ Undo' })).toBeDisabled();
});

test('compact catalog uses all space not occupied by the selection tray', async ({ page }, info) => {
  await page.setViewportSize({ width: 360, height: 350 });
  await page.addInitScript(
    (key) => localStorage.setItem(key, JSON.stringify({ shopScale: 125, textScale: 1.25 })),
    PLAYER_SETTINGS_STORAGE_KEY
  );
  const { shop } = await openShop(page);
  const catalog = shop.locator('#shop-view-all .shop-catalog');
  const footer = shop.locator('.shop-foot');
  const tray = shop.locator('.shop-details');
  const secondRowItem = shop.locator('[data-buy="gustwalker"]');
  const verticalGap = async (above: typeof catalog, below: typeof catalog) => {
    const [upper, lower] = await Promise.all([above.boundingBox(), below.boundingBox()]);
    return lower!.y - (upper!.y + upper!.height);
  };
  await expect(tray).toBeHidden();
  expect(await verticalGap(catalog, footer)).toBeLessThan(9);
  await expect(secondRowItem).toBeInViewport({ ratio: 0.95 });
  await page.screenshot({ path: info.outputPath('compact-catalog-full-height.png') });

  await secondRowItem.click();
  await expect(tray.getByRole('heading', { name: 'Gustwalker Hatchling' })).toBeVisible();
  await expect(shop.locator('.shop-wallet b')).toHaveText('◆ 500');
  expect(await verticalGap(catalog, tray)).toBeGreaterThanOrEqual(0);
  const gap = await verticalGap(tray, footer);
  expect(gap).toBeGreaterThanOrEqual(0);
  expect(gap).toBeLessThan(9);
  await expect(shop.locator('[data-purchase-recipe]')).toBeInViewport({ ratio: 1 });
  await expect(shop.getByRole('button', { name: 'Close menu' })).toBeInViewport({ ratio: 1 });
});

test('compact shop search and Undo fit at maximum shop and text scales', async ({ page }, info) => {
  await page.setViewportSize({ width: 360, height: 350 });
  await page.addInitScript(
    (key) => localStorage.setItem(key, JSON.stringify({ shopScale: 125, textScale: 1.25 })),
    PLAYER_SETTINGS_STORAGE_KEY
  );
  const { shop, search, cards, stats } = await openShop(page);
  const close = shop.getByRole('button', { name: 'Close menu' });
  const undo = shop.getByRole('button', { name: '↶ Undo' });
  const [titleBox, walletBox] = await Promise.all([
    shop.getByRole('heading', { name: 'Item shop' }).boundingBox(),
    shop.locator('.shop-wallet b').boundingBox(),
  ]);
  expect(titleBox!.x + titleBox!.width).toBeLessThan(walletBox!.x);
  await expect(search).toBeInViewport({ ratio: 1 });
  await expect(cards.first()).toBeInViewport({ ratio: 0.99 });
  const toggle = shop.getByRole('button', { name: /^Stats\b/ });
  await toggle.click();
  const movement = stats.getByRole('button', { name: 'Movement speed', exact: true });
  await movement.click();
  await expect(movement).toBeInViewport({ ratio: 0.99 });
  await expect(movement).toHaveAttribute('aria-pressed', 'true');
  await toggle.click();
  const category = shop.getByRole('combobox', { name: 'Item category' });
  await expect(category).toBeInViewport({ ratio: 1 });
  await category.selectOption('boots');
  await search.fill('boots');
  const boots = shop.locator('[data-buy="boots"]');
  await expect(boots).toBeInViewport({ ratio: 0.99 });
  await boots.click();
  await expect(boots).toHaveAttribute('aria-pressed', 'true');
  await expect(boots).toBeInViewport({ ratio: 0.99 });
  const tip = page.getByRole('tooltip').filter({ hasText: 'Boots' });
  await expect(tip).toBeInViewport({ ratio: 1 });
  await expect(tip).toHaveCSS('pointer-events', 'none');
  await expect(shop.locator('.shop-balance b')).toHaveText('◆ 500');
  const purchase = shop.locator('[data-purchase-recipe]');
  await purchase.click();
  await expect(tip).toBeHidden();
  await expect(shop.locator('.shop-balance b')).toHaveText('◆ 200');
  await expect(search).toHaveValue('boots');
  const reason = shop.locator('#shop-recipe-reason');
  await expect(reason).toBeVisible();
  const [reasonBox, inventoryBox] = await Promise.all([
    reason.boundingBox(),
    shop.getByRole('button', { name: 'Inventory', exact: true }).boundingBox(),
  ]);
  expect(reasonBox!.y + reasonBox!.height).toBeLessThan(inventoryBox!.y);
  await expect(undo).toBeInViewport({ ratio: 1 });
  await expect(close).toBeInViewport({ ratio: 1 });
  const undoBox = (await undo.boundingBox())!;
  const closeBox = (await close.boundingBox())!;
  expect(
    Math.max(undoBox.y - (closeBox.y + closeBox.height), closeBox.x - (undoBox.x + undoBox.width))
  ).toBeGreaterThan(1);
  await page.screenshot({ path: info.outputPath('compact-shop-search.png') });
  await undo.click();
  await expect(shop.locator('.shop-balance b')).toHaveText('◆ 500');
  await expect(search).toHaveValue('boots');
  await boots.dblclick();
  await expect(shop.locator('.shop-balance b')).toHaveText('◆ 200');
  await expect(search).toHaveValue('boots');
  await close.click();
  await page.locator('#shop-button').click();
  await expect(search).toHaveValue('');
  await expect(category).toHaveValue('all');
  await category.selectOption('marksman');
  await expect(category).toHaveValue('marksman');
  await expect(cards.first()).toBeInViewport({ ratio: 0.99 });
  await expect(shop.locator('[data-buy="infinity-edge"]')).toBeVisible();
  await expect(shop.locator('[data-buy="youmuus"]')).toBeHidden();
  await page.screenshot({ path: info.outputPath('compact-marksman-view.png') });
});
