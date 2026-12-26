import { expect, test, type Page } from '@playwright/test';
import { PLAYER_SETTINGS_STORAGE_KEY } from '../src/storage/player-settings';

const title = 'Starting <kit>';
const scopedSet = {
  title,
  associatedChampions: [22],
  associatedMaps: [11],
  blocks: [
    { type: 'First <back>', items: [{ id: '1028' }, { id: '999999' }, { id: '1011' }] },
    {
      type: 'After lane',
      items: [{ id: '1028' }, { id: '1011' }, { id: '2003', count: 2 }, { id: '1001' }],
    },
  ],
};
const legacySet = {
  title: 'First back boots',
  map: 'SR',
  mode: 'PRACTICETOOL',
  blocks: [{ type: 'Mobility', items: [{ id: '1001' }, { id: '1028' }] }],
};

async function openShop(page: Page) {
  await page.locator('#loading').waitFor({ state: 'detached' });
  await page.locator('#shop-button').click();
  return page.getByRole('dialog', { name: 'Item shop' });
}

async function openManager(page: Page) {
  await page.locator('#pause-button').click();
  await page.getByRole('button', { name: 'Item Sets', exact: true }).click();
  return page.getByRole('dialog', { name: 'Item Sets' });
}

async function importPasted(manager: Awaited<ReturnType<typeof openManager>>, set: object) {
  await manager.getByRole('textbox', { name: 'Or paste item set JSON' }).fill(JSON.stringify(set));
  await manager.getByRole('button', { name: 'Import pasted JSON' }).click();
}

test('imported sets follow match scope and share the live recipe, purchase, and Undo flow', async ({
  page,
}, info) => {
  // Two full game loads can exceed the default timeout on software-rendered WebGL.
  test.setTimeout(240000);
  await page.goto('/');
  const shop = await openShop(page);
  const sets = shop.getByRole('tab', { name: 'Item Sets' });
  const close = shop.getByRole('button', { name: 'Close menu' });
  await expect(sets).toHaveCount(0);
  await close.click();

  const manager = await openManager(page);
  const status = manager.getByRole('status');
  const file = manager.getByLabel('Item set file');
  await file.setInputFiles({
    name: 'invalid.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{'),
  });
  await expect(status).toHaveText('Item set must be valid JSON.');
  await file.setInputFiles({
    name: 'first-recall.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(scopedSet)),
  });
  await expect(status).toContainText('1 unavailable entry');
  await importPasted(manager, { ...scopedSet, title: 'Lux only', associatedChampions: [99] });
  await expect(status).toContainText('Not for this champion, map, or mode');
  await importPasted(manager, legacySet);
  await expect(status).toContainText('Available in this match');
  await importPasted(manager, legacySet);
  await expect(status).toHaveText('This item set is already saved.');
  await manager.getByRole('button', { name: 'Close menu' }).click();

  await openShop(page);
  const all = shop.getByRole('tab', { name: 'All Items' });
  const recommended = shop.getByRole('tab', { name: 'Recommended' });
  await all.focus();
  await all.press('ArrowRight');
  await expect(sets).toBeFocused();
  await sets.press('ArrowRight');
  await expect(recommended).toBeFocused();
  await recommended.press('End');
  await expect(sets).toBeFocused();
  const view = shop.getByRole('tabpanel', { name: 'Item Sets' });
  const picker = view.getByRole('combobox', { name: 'Choose item set' });
  await expect(picker.locator('option')).toHaveText([title, legacySet.title]);
  await expect(view.getByRole('heading')).toHaveText(['First <back>', 'After lane']);
  const first = view.getByRole('region', { name: 'First <back>' });
  const ruby = first.getByRole('button', { name: 'Ruby Crystal', exact: true });
  const belt = first.getByRole('button', { name: 'Giant’s Belt', exact: true });
  const otherBelt = view
    .getByRole('region', { name: 'After lane' })
    .getByRole('button', { name: 'Giant’s Belt', exact: true });
  const undo = shop.getByRole('button', { name: '↶ Undo' });
  const gold = shop.locator('.shop-wallet b');
  const boots = view.getByRole('button', { name: 'Boots', exact: true });
  await expect(
    first.getByRole('img', { name: 'Item 999999 is not available in this shop' })
  ).toBeVisible();
  await expect(view.getByRole('button', { name: 'Health Potion, 2 suggested' })).toContainText(
    '×2'
  );
  const totals = view.locator('.shop-set-progress');
  const next = first.getByRole('button', { name: /^Next · / });
  await expect(totals).toHaveText(['0/2 owned', '0/5 owned']);
  await expect(next).toHaveAccessibleName('Next · Ruby Crystal');
  await expect(next).toHaveAccessibleDescription(
    'Inspect next item in First <back> without buying'
  );
  await next.press('Enter');
  await expect(ruby).toHaveAttribute('aria-pressed', 'true');
  await expect(gold).toHaveText('◆ 500');
  await boots.click({ button: 'right' });
  await expect(gold).toHaveText('◆ 200');
  await expect(totals).toHaveText(['0/2 owned', '1/5 owned']);
  await expect(boots.locator('.shop-purchase-lock')).toBeVisible();
  await expect(boots.locator('b')).toBeHidden();
  await undo.click();
  await expect(totals).toHaveText(['0/2 owned', '0/5 owned']);
  await expect(boots.locator('b')).toBeVisible();
  await expect(boots.locator('.shop-purchase-lock')).toBeHidden();
  await belt.focus();
  const tooltip = page.getByRole('tooltip').filter({ hasText: 'Giant’s Belt' });
  await expect(tooltip).toContainText('◆ 900');
  await expect(tooltip).toContainText('Not enough gold');
  await ruby.click();
  await expect(gold).toHaveText('◆ 500');
  await expect(
    view.getByRole('button', { name: 'Ruby Crystal', exact: true }).nth(1)
  ).toHaveAttribute('aria-pressed', 'true');
  await ruby.click({ button: 'right' });
  await expect(gold).toHaveText('◆ 100');
  await expect(belt.locator('b')).toHaveText('◆ 500');
  await expect(otherBelt.locator('b')).toHaveText('◆ 500');
  await expect(totals).toHaveText(['1/2 owned', '1/5 owned']);
  await expect(next).toHaveText('Next · Giant’s Belt');
  await next.click();
  await expect(belt).toHaveAttribute('aria-pressed', 'true');
  await expect(gold).toHaveText('◆ 100');
  await page.screenshot({ path: info.outputPath('item-set-progress.png') });
  await ruby.click();
  await undo.click();
  await expect(gold).toHaveText('◆ 500');
  await expect(belt.locator('b')).toHaveText('◆ 900');
  await picker.focus();
  await page.screenshot({ path: info.outputPath('item-set-desktop.png') });

  await picker.selectOption({ label: legacySet.title });
  await expect(view.getByRole('heading')).toHaveText('Mobility');
  await expect(view.getByRole('button', { name: 'Ruby Crystal', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  await close.click();
  await openShop(page);
  await expect(picker.locator('option:checked')).toHaveText(legacySet.title);
  await page.reload();
  await page.locator('#loading').waitFor({ state: 'detached' });
  const resume = page.getByRole('button', { name: 'Return to the Rift', exact: true });
  if (await resume.isVisible()) await resume.click();
  await openShop(page);
  await expect(sets).toHaveAttribute('aria-selected', 'true');
  await expect(picker.locator('option:checked')).toHaveText(legacySet.title);
  await expect(picker.locator('option')).toHaveText([title, legacySet.title]);

  await close.click();
  await openManager(page);
  await manager.getByRole('button', { name: `Remove ${title}`, exact: true }).click();
  await manager.getByRole('button', { name: `Remove ${legacySet.title}`, exact: true }).click();
  await expect(manager.getByRole('button', { name: 'Remove Lux only' })).toBeFocused();
  await manager.getByRole('button', { name: 'Close menu' }).click();
  await openShop(page);
  await expect(sets).toHaveCount(0);
  await expect(all).toHaveAttribute('aria-selected', 'true');
});

test('three tabs, set picker and purchase fit at 360 × 350 with 125% shop and text scales', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 360, height: 350 });
  await page.addInitScript(
    (key) => localStorage.setItem(key, JSON.stringify({ shopScale: 125, textScale: 1.25 })),
    PLAYER_SETTINGS_STORAGE_KEY
  );
  await page.goto('/');
  await page.locator('#loading').waitFor({ state: 'detached' });
  const manager = await openManager(page);
  await importPasted(manager, scopedSet);
  await importPasted(manager, legacySet);
  await manager.getByRole('button', { name: 'Close menu' }).click();

  const shop = await openShop(page);
  const tablist = shop.getByRole('tablist');
  const reverse = shop.getByRole('button', { name: 'Swap item order' });
  const sets = shop.getByRole('tab', { name: 'Item Sets' });
  const tabs = await tablist.getByRole('tab').all();
  expect(tabs).toHaveLength(3);
  const firstTab = (await tabs[0].boundingBox())!;
  const reverseBox = (await reverse.boundingBox())!;
  for (const tab of tabs) {
    await expect(tab).toBeInViewport({ ratio: 0.99 });
    const box = (await tab.boundingBox())!;
    expect(box.y).toBe(firstTab.y);
    expect(box.x + box.width).toBeLessThan(reverseBox.x);
  }
  await sets.click();
  const view = shop.getByRole('tabpanel', { name: 'Item Sets' });
  const picker = view.getByRole('combobox', { name: 'Choose item set' });
  await picker.selectOption({ label: legacySet.title });
  const boots = view.getByRole('button', { name: 'Boots', exact: true });
  await expect(picker).toBeInViewport({ ratio: 0.99 });
  await expect(view.getByRole('button', { name: 'Next · Boots' })).toBeInViewport({ ratio: 0.99 });
  await expect(boots).toBeInViewport({ ratio: 0.99 });
  await boots.click();
  await expect(boots).toHaveAttribute('aria-pressed', 'true');
  await expect(boots).toBeInViewport({ ratio: 0.99 });
  await page.mouse.move(0, 0);
  await picker.focus();
  await page.screenshot({ path: info.outputPath('item-set-compact.png') });
  await boots.dblclick();
  await expect(shop.locator('.shop-wallet b')).toHaveText('◆ 200');
  await shop.getByRole('button', { name: '↶ Undo' }).click();
  await expect(shop.locator('.shop-wallet b')).toHaveText('◆ 500');
});
