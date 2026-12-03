import { expect, test, type Page } from '@playwright/test';
import { PLAYER_SETTINGS_STORAGE_KEY } from '../src/storage/player-settings';

async function loadGame(page: Page) {
  await page.goto('/');
  await page.locator('#loading').waitFor({ state: 'detached' });
}

async function openShop(page: Page) {
  await page.locator('#shop-button').click();
  const shop = page.getByRole('dialog', { name: 'Item shop' });
  return {
    shop,
    search: shop.getByRole('searchbox', { name: 'Search items' }),
    details: shop.locator('.shop-details'),
    balance: shop.locator('.shop-balance b'),
    card: (id: string) => shop.locator(`[data-buy="${id}"]`),
    back: shop.getByRole('button', { name: 'Back to items' }),
    purchase: shop.locator('[data-purchase-recipe]'),
  };
}

test('recipe navigation preserves the root while inspecting nested components and follows upgrades', async ({
  page,
}, info) => {
  await loadGame(page);
  const { shop, search, details, card, back, purchase, balance } = await openShop(page);
  await search.fill('trinity');
  await card('triforce').press('Enter');
  const root = details.getByRole('heading', { name: 'Trinity Force', level: 3 });
  const tree = details.getByRole('list', { name: 'Recipe', exact: true });
  await expect(root).toBeVisible();
  await expect(card('triforce')).toBeFocused();
  await expect(tree.getByRole('button', { name: 'Trinity Force', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  await expect(purchase).toBeEnabled();
  await expect(purchase).toHaveText('Purchase Components');
  await expect(purchase).toHaveAccessibleDescription('Trinity Force · ◆ 3333 remaining');
  await expect(balance).toHaveText('◆ 500');
  await page.screenshot({ path: info.outputPath('shop-recipe-tree.png') });

  const ruby = tree.getByRole('button', { name: 'Ruby Crystal', exact: true });
  await ruby.click();
  await expect(ruby).toHaveAttribute('aria-pressed', 'true');
  await expect(root).toBeVisible();
  await expect(details.getByText('+150 Health', { exact: true })).toBeVisible();
  await expect(purchase).toHaveText('Purchase Ruby Crystal · ◆ 400');
  await expect(purchase).toBeEnabled();
  await expect(balance).toHaveText('◆ 500');

  const buildsInto = details.getByRole('group', { name: 'Builds Into' });
  await buildsInto.getByRole('button', { name: /Inspect Giant.s Belt/ }).click();
  await expect(details.getByRole('heading', { name: /Giant.s Belt/, level: 3 })).toBeVisible();
  await expect(tree.getByRole('button', { name: 'Ruby Crystal', exact: true })).toHaveCount(1);
  await expect(balance).toHaveText('◆ 500');
  await page.keyboard.press('p');
  await expect(shop).toBeHidden();
  await page.keyboard.press('p');
  await expect(details.getByRole('heading', { name: /Giant.s Belt/, level: 3 })).toBeVisible();
  await back.click();
  await expect(details).toBeHidden();
  await expect(search).toHaveValue('');
});

test('each owned copy credits one component and recipe purchases share one Undo path', async ({
  page,
}) => {
  await loadGame(page);
  await page.locator('#practice-button').click();
  await page.getByRole('button', { name: 'Add 1,000 gold' }).click();
  await page.getByRole('button', { name: 'Close menu' }).click();
  const { shop, search, details, card, back, purchase, balance } = await openShop(page);
  await search.fill('serrated dirk');
  await card('dirk').click();
  const tree = details.getByRole('list', { name: 'Recipe', exact: true });
  const swords = tree.locator('[data-recipe-id="sword"]');
  const credits = swords.locator('.shop-recipe-credit:not([hidden])');
  const dirk = tree.getByRole('button', { name: 'Serrated Dirk', exact: true });
  await expect(swords).toHaveCount(2);
  await expect(credits).toHaveCount(0);
  await expect(purchase).toHaveText('Purchase Serrated Dirk · ◆ 1000');

  await swords.first().click({ button: 'right' });
  await expect(balance).toHaveText('◆ 1150');
  await expect(credits).toHaveCount(1);
  await expect(swords.first()).toHaveAccessibleName(
    'Long Sword, owned and counted toward Serrated Dirk'
  );
  await expect(swords.last()).toHaveAccessibleName('Long Sword');
  await dirk.click();
  await expect(purchase).toHaveText('Purchase Serrated Dirk · ◆ 650');
  await swords.last().dblclick();
  await expect(balance).toHaveText('◆ 800');
  await expect(credits).toHaveCount(2);
  await dirk.click();
  await expect(purchase).toHaveText('Purchase Serrated Dirk · ◆ 300');

  await purchase.click();
  await expect(balance).toHaveText('◆ 500');
  await expect(credits).toHaveCount(0);
  await shop.getByRole('button', { name: '↶ Undo' }).click();
  await expect(balance).toHaveText('◆ 800');
  await expect(credits).toHaveCount(2);
  await expect(purchase).toHaveText('Purchase Serrated Dirk · ◆ 300');
  await back.click();
  await expect(search).toHaveValue('serrated dirk');
  await expect(card('dirk')).toBeFocused();
  await shop.getByRole('button', { name: 'Inventory', exact: true }).press('Enter');
  await expect(shop.getByRole('button', { name: /^Long Sword, slot/ })).toHaveCount(2);
});

test('compact recipe navigation keeps its controls reachable at 125% shop scale', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 360, height: 350 });
  await page.addInitScript(
    (key) => localStorage.setItem(key, JSON.stringify({ shopScale: 125 })),
    PLAYER_SETTINGS_STORAGE_KEY
  );
  await loadGame(page);
  const { shop, search, details, card, back, purchase, balance } = await openShop(page);
  await search.fill('giant belt');
  const belt = card('belt');
  await expect(belt).toBeInViewport({ ratio: 0.99 });
  await belt.click();
  await expect(search).toBeVisible();
  const expand = shop.getByRole('button', { name: 'View recipe' });
  await expand.click();
  await expect(search).toBeHidden();
  await expect(back).toBeFocused();
  await expect(back).toBeInViewport({ ratio: 1 });
  await expect(purchase).toBeInViewport({ ratio: 1 });
  await expect(shop.getByRole('button', { name: 'Close menu' })).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Tab');
  await expect(
    details.getByRole('group', { name: 'Builds Into' }).getByRole('button').first()
  ).toBeFocused();

  const ruby = details.getByRole('button', { name: 'Ruby Crystal', exact: true });
  await ruby.click();
  await expect(purchase).toBeInViewport({ ratio: 1 });
  await expect(purchase).toHaveText('Purchase Ruby Crystal · ◆ 400');
  await page.screenshot({ path: info.outputPath('compact-shop-recipe.png') });
  await purchase.click();
  await expect(balance).toHaveText('◆ 100');
  await details.getByRole('button', { name: 'Giant’s Belt', exact: true }).click();
  await expect(purchase).toHaveText('Queue Giant’s Belt');
  await expect(purchase).toHaveAccessibleDescription('◆ 500 remaining');
  await expect(ruby).toHaveCount(0);
  await expect(
    details.getByRole('button', { name: 'Ruby Crystal, owned and counted toward Giant’s Belt' })
  ).toHaveCount(1);
  await details.getByRole('button', { name: 'Inspect Force of Nature', exact: true }).click();
  await expect(purchase).toHaveText('Queue Force of Nature');
  await expect(purchase).toHaveAccessibleDescription('◆ 2800 remaining');
  await expect(details.locator('.shop-recipe-credit:not([hidden])')).toHaveCount(0);
  await back.click();
  await expect(search).toHaveValue('giant belt');
  await expect(expand).toBeFocused();
});

for (const compact of [false, true]) {
  test(`Builds Into exposes extra upgrades without clipping or spending (${compact ? 'compact' : 'desktop'})`, async ({
    page,
  }, info) => {
    if (compact) {
      await page.setViewportSize({ width: 360, height: 350 });
      await page.addInitScript(
        (key) => localStorage.setItem(key, JSON.stringify({ shopScale: 125, textScale: 1.25 })),
        PLAYER_SETTINGS_STORAGE_KEY
      );
    }
    await loadGame(page);
    const { shop, search, details, card, back, purchase, balance } = await openShop(page);
    await search.fill('pickaxe');
    await card('pickaxe').press('Enter');
    if (compact) await shop.getByRole('button', { name: 'View recipe' }).click();

    const buildsInto = details.getByRole('group', { name: 'Builds Into', exact: true });
    const inline = buildsInto.getByRole('button', { name: /^Inspect/ });
    const more = buildsInto.getByRole('button', { name: 'Show 2 more upgrades' });
    const extra = buildsInto.getByRole('group', { name: 'Additional upgrades' });
    await expect(inline).toHaveCount(6);
    await expect(inline.first()).toHaveAccessibleName('Inspect Infinity Edge');
    await expect(more).toHaveText('+2');
    await expect(more).toHaveAttribute('aria-expanded', 'false');
    await expect(more).toBeInViewport({ ratio: 1 });
    await expect(extra).toBeHidden();
    const slots = await buildsInto.locator('.shop-recipe-upgrade-row > button').all();
    const bounds = await Promise.all(
      slots.map(async (slot) => {
        await expect(slot).toBeInViewport({ ratio: 1 });
        return (await slot.boundingBox())!;
      })
    );
    for (const box of bounds) {
      expect(Math.abs(box.y - bounds[0].y)).toBeLessThan(1);
      expect(Math.abs(box.width - box.height)).toBeLessThan(1);
      expect(box.width).toBeGreaterThanOrEqual(24);
    }

    await more.click();
    await expect(more).toHaveAttribute('aria-expanded', 'true');
    const choices = extra.getByRole('button');
    await expect(choices).toHaveCount(2);
    await expect(choices.last()).toBeInViewport({ ratio: 1 });
    await expect(purchase).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: info.outputPath('builds-into-overflow.png') });
    const ids = await buildsInto.locator('[data-recipe-upgrade]').evaluateAll((buttons) =>
      buttons.map((button) => button.getAttribute('data-recipe-upgrade')).sort()
    );
    expect(ids).toEqual([
      'black-cleaver',
      'bloodthirster',
      'bork',
      'infinity-edge',
      'kraken',
      'ldr',
      'steraks',
      'youmuus',
    ]);
    await page.keyboard.press('Tab');
    await expect(choices.first()).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(more).toBeFocused();
    await expect(extra).toBeHidden();
    await expect(shop).toBeVisible();

    await more.press('Enter');
    await choices.last().press('Tab');
    await expect(details.getByRole('button', { name: 'Pickaxe', exact: true })).toBeFocused();
    await expect(extra).toBeHidden();

    await more.press('Enter');
    await details.getByRole('heading', { name: 'Builds Into' }).click();
    await expect(extra).toBeHidden();
    await more.click();
    await extra.getByRole('button', { name: /Inspect Sterak.s Gage/ }).click();
    await expect(details.getByRole('heading', { name: /Sterak.s Gage/, level: 3 })).toBeVisible();
    await expect(back).toBeFocused();
    await expect(balance).toHaveText('◆ 500');

    await details.locator('[data-direct-component][data-recipe-id="ruby"]').click();
    await expect(inline).toHaveCount(6);
    await expect(more).toBeHidden();
    await expect(extra).toBeHidden();
  });
}
