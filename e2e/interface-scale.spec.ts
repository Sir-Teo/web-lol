import { expect, test, type Locator, type Page } from '@playwright/test';
import { PLAYER_SETTINGS_STORAGE_KEY } from '../src/storage/player-settings';
import { observeMinimapViewport } from './minimap-viewport';

async function box(locator: Locator) {
  const bounds = await locator.boundingBox();
  if (!bounds) throw new Error(`Expected visible bounds for ${locator}`);
  return bounds;
}

function controls(page: Page) {
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const settings = button('Controls & accessibility');
  const resume = button('Return to the Rift');
  const ready = () => page.locator('#loading').waitFor({ state: 'detached' });
  return {
    button,
    ready,
    open: async () => {
      await button('Pause game').click();
      await settings.click();
    },
    leave: async () => {
      await button('Back to pause menu').click();
      await resume.click();
    },
    reload: async () => {
      await page.reload();
      await ready();
      if (await resume.isVisible()) await resume.click();
    },
  };
}

test('the minimap scales independently without moving its click or drag target', async ({
  page,
}, info) => {
  const { button, open, leave, ready, reload } = controls(page);
  const sample = await observeMinimapViewport(page);
  const minimap = page.locator('#minimap');
  const shell = page.locator('.minimap-shell');
  const champion = page.getByRole('region', { name: 'Champion controls' });
  const slider = page.getByRole('slider', { name: 'Minimap Scale' });
  await page.addInitScript((key) => {
    if (localStorage.getItem(key) === null)
      localStorage.setItem(key, JSON.stringify({ hudScale: 0.85 }));
  }, PLAYER_SETTINGS_STORAGE_KEY);
  await page.goto('/');
  await ready();
  const before = await box(shell);
  const hudBefore = await box(champion);

  const point = async () => {
    const bounds = await box(minimap);
    return { x: bounds.x + bounds.width * 0.54, y: bounds.y + bounds.height * 0.48 };
  };
  const moveCamera = async () => {
    const previous = await sample();
    const { x, y } = await point();
    await page.mouse.click(x, y);
    await expect.poll(async () => (await sample()).corners).not.toEqual(previous.corners);
    return (await sample()).corners;
  };
  const target = await moveCamera();
  await open();
  await expect(slider).toHaveValue('85');
  await page
    .getByRole('group', { name: 'HUD scale', exact: true })
    .getByRole('button', {
      name: '125%',
    })
    .click();
  const hudEnlarged = await box(champion);
  expect(hudEnlarged.width).toBeGreaterThan(hudBefore.width);
  expect((await box(shell)).width).toBeCloseTo(before.width);
  await slider.press('End');
  await expect(slider).toHaveAttribute('aria-valuetext', '125%');
  await button('Show Minimap on left').click();
  await leave();
  expect((await box(shell)).width / before.width).toBeCloseTo(125 / 85, 2);
  expect((await box(champion)).width).toBeCloseTo(hudEnlarged.width);
  expect((await box(shell)).x).toBeCloseTo(0);
  await button('Toggle camera lock').click();
  await expect(button('Toggle camera lock')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => (await sample()).corners).not.toEqual(target);
  const scaled = await box(minimap);
  const { x, y } = await point();
  await page.mouse.move(scaled.x + scaled.width * 0.35, y);
  await page.mouse.down();
  await page.mouse.move(x, y);
  await page.mouse.up();
  await expect
    .poll(async () => {
      const { corners } = await sample();
      if (corners.length !== 4) return Infinity;
      return Math.max(
        ...corners.map((corner, i) => Math.hypot(corner.x - target[i].x, corner.y - target[i].y))
      );
    })
    .toBeLessThan(1);

  for (const viewport of [
    { width: 680, height: 380 },
    { width: 360, height: 300 },
  ]) {
    await page.setViewportSize(viewport);
    await expect(shell).toBeInViewport({ ratio: 1 });
    await expect(champion).toBeInViewport({ ratio: 1 });
    await expect
      .poll(async () => {
        const [hud, map] = await Promise.all([box(champion), box(shell)]);
        return Math.max(hud.x - map.x - map.width, hud.y - map.y - map.height);
      })
      .toBeGreaterThanOrEqual(6);
  }
  await page.screenshot({ path: info.outputPath('scaled-minimap.png') });
  await reload();
  await open();
  await expect(slider).toHaveValue('125');
  await button('Reset defaults').click();
  await open();
  await expect(slider).toHaveValue('100');
});

test('the shop scales without clipping its actions or changing the minimap', async ({
  page,
}, info) => {
  const { button, open, leave, ready, reload } = controls(page);
  const shop = page.getByRole('dialog');
  const close = button('Close menu');
  const slider = page.getByRole('slider', { name: 'Shop Scale' });
  const catalog = shop.locator('.shop-catalog');
  const minimap = page.locator('.minimap-shell');
  const openShop = () => page.locator('#shop-button').click();
  await page.goto('/');
  await ready();
  const mapBefore = await box(minimap);
  await openShop();
  const shopBefore = await box(shop);
  await close.click();
  await open();
  await expect(slider).toHaveValue('100');
  await slider.press('End');
  await expect(slider).toHaveAttribute('aria-valuetext', '125%');
  await leave();
  await openShop();
  expect((await box(shop)).width / shopBefore.width).toBeCloseTo(1.25, 2);
  expect(await box(minimap)).toEqual(mapBefore);

  await page.setViewportSize({ width: 360, height: 350 });
  await expect(shop).toBeInViewport({ ratio: 1 });
  await expect(close).toBeInViewport({ ratio: 1 });
  expect(await shop.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await expect(catalog.locator('[data-buy]').first()).toBeInViewport({ ratio: 0.99 });
  await page.screenshot({ path: info.outputPath('scaled-shop-catalog.png') });
  const bounds = await box(catalog);
  await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
  await page.mouse.wheel(0, 60);
  await expect.poll(() => catalog.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  await shop.getByRole('combobox', { name: 'Item category' }).selectOption('boots');
  await expect.poll(() => catalog.evaluate((el) => el.scrollTop)).toBe(0);
  await expect(catalog.locator('[data-buy="boots"]')).toBeInViewport({ ratio: 0.99 });
  await catalog.locator('[data-buy="boots"]').dblclick();
  await button('Inventory').click();
  const owned = page.locator('.shop-owned [data-sell="0"]');
  await owned.scrollIntoViewIfNeeded();
  await expect(owned).toBeInViewport({ ratio: 0.98 });
  await expect(close).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: info.outputPath('scaled-shop.png') });
  await button('↶ Undo').click();
  await expect(owned).toHaveCount(0);
  await close.click();
  await reload();
  await open();
  await expect(slider).toHaveValue('125');
});

test('scaled team frames stay clear of the minimap, champion HUD, score, and quest', async ({
  page,
}, info) => {
  const { button, open, leave, ready } = controls(page);
  const frames = page.getByRole('group', { name: 'Teammate cameras' });
  const minimap = page.locator('.minimap-shell');
  const champion = page.getByRole('region', { name: 'Champion controls' });
  const score = page.locator('.match-corner');
  const quest = page.locator('#role-quest-status');
  const separate = (a: Awaited<ReturnType<typeof box>>, b: Awaited<ReturnType<typeof box>>) =>
    a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y;
  const separated = async () => {
    const [frameRect, mapRect, questRect, ...otherRects] = await Promise.all(
      [frames, minimap, quest, champion, score].map(box)
    );
    return (
      [mapRect, questRect, ...otherRects].every((rect) => separate(frameRect, rect)) &&
      separate(mapRect, questRect)
    );
  };
  await page.addInitScript((key) => {
    localStorage.setItem(key, JSON.stringify({ hudScale: 1.25, minimapScale: 125 }));
  }, PLAYER_SETTINGS_STORAGE_KEY);
  await page.goto('/');
  await ready();
  await button('Pause game').click();
  await button('New match').click();
  await Promise.all([page.waitForEvent('load'), button('Start 5v5 match').click()]);
  await ready();
  await button('Return to the Rift').click();

  await page.setViewportSize({ width: 360, height: 300 });
  await expect(frames.getByRole('button')).toHaveCount(4);
  await expect(frames).toBeInViewport({ ratio: 1 });
  await expect.poll(separated, { message: 'docked right frames' }).toBe(true);

  await open();
  await button('Show Minimap on left').click();
  await leave();
  await expect(frames).toBeInViewport({ ratio: 1 });
  await expect.poll(separated, { message: 'docked left frames' }).toBe(true);

  await open();
  await button('Show Team Frames on Left').click();
  await leave();
  for (const height of [500, 300]) {
    await page.setViewportSize({ width: 360, height });
    await expect(frames).toBeInViewport({ ratio: 1 });
    await expect.poll(separated, { message: `left frames at 360×${height}` }).toBe(true);
  }
  await page.screenshot({ path: info.outputPath('scaled-team-frames.png') });
});
