import { expect, test, type Locator } from '@playwright/test';
import { observeMinimapViewport } from './minimap-viewport';

async function bounds(locator: Locator) {
  const rect = await locator.boundingBox();
  if (!rect) throw new Error(`Expected a visible rectangle for ${locator}`);
  return rect;
}

test('moving the minimap left preserves its controls and persists across reload', async ({
  page,
}) => {
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const option = button('Show Minimap on left');
  const camera = button('Toggle camera lock');
  const resume = button('Return to the Rift');
  const map = page.locator('#minimap');
  const shell = page.locator('.minimap-shell');
  const championHud = page.locator('.champion-hud');
  const practice = page.locator('.practice-corner');
  const recall = page.locator('.recall-progress');
  const sample = await observeMinimapViewport(page);
  const corners = async () => (await sample()).corners;
  const mapPoint = { x: 90, y: 80 };
  const ready = () => page.locator('#loading').waitFor({ state: 'detached' });
  const open = async () => {
    await page.locator('#pause-button').click();
    await button('Controls & accessibility').click();
  };
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await ready();
  const right = await bounds(shell);
  expect(right.x + right.width).toBeCloseTo(1440);
  await expect.poll(async () => (await corners()).length).toBe(4);
  const initialCorners = await corners();
  await map.click({ position: mapPoint });
  await expect.poll(corners).not.toEqual(initialCorners);
  const rightMapFootprint = await corners();

  await open();
  await expect(option).toHaveAttribute('aria-pressed', 'false');
  await option.click();
  const left = await bounds(shell);
  expect(left.x).toBeCloseTo(0);
  expect(left.y).toBeCloseTo(right.y);
  expect(left.width).toBeCloseTo(right.width);
  expect((await bounds(practice)).x).toBeGreaterThan(left.x + left.width);
  await button('Back to pause menu').click();
  await resume.click();

  if ((await camera.getAttribute('aria-pressed')) === 'false') await camera.click();
  await expect(camera).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(corners).not.toEqual(rightMapFootprint);
  await map.click({ position: mapPoint });
  await expect(camera).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(corners).toEqual(rightMapFootprint);
  await page.keyboard.press('b');
  await expect(recall).toBeVisible();
  await map.click({ button: 'right', position: mapPoint });
  await expect(recall).toBeHidden();

  await page.reload();
  await ready();
  expect((await bounds(shell)).x).toBeCloseTo(0);
  if (await resume.isVisible()) await resume.click();
  for (const width of [800, 640]) {
    await page.setViewportSize({ width, height: 720 });
    const mapRect = await bounds(shell);
    const hudRect = await bounds(championHud);
    expect(mapRect.x).toBeCloseTo(0);
    expect(hudRect.x).toBeGreaterThanOrEqual(mapRect.x + mapRect.width);
    expect(hudRect.x + hudRect.width).toBeLessThanOrEqual(width);
  }

  await open();
  await expect(option).toHaveAttribute('aria-pressed', 'true');
  await button('Reset defaults').click();
  await expect(option).toBeHidden();
  const restored = await bounds(shell);
  expect(restored.x + restored.width).toBeCloseTo(640);
  await open();
  await expect(option).toHaveAttribute('aria-pressed', 'false');
});
