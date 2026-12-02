import { expect, test, type Locator, type Page } from '@playwright/test';
import { observeMinimapViewport } from './minimap-viewport';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

async function bounds(locator: Locator) {
  const rect = await locator.boundingBox();
  if (!rect) throw new Error(`Expected a visible rectangle for ${locator}`);
  return rect;
}

test('team frames stack at the left edge without changing the minimap or camera controls', async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const viewport = await observeMinimapViewport(page);
  const frames = page.getByRole('group', { name: 'Teammate cameras', exact: true });
  const allies = frames.locator('.ally-portrait:visible');
  const map = page.locator('.minimap-shell');
  const option = button(page, 'Show Team Frames on Left');
  const minimap = button(page, 'Show Minimap on left');
  const lock = button(page, 'Toggle camera lock');
  const resume = () => button(page, 'Return to the Rift').click();
  const ready = () => page.locator('#loading').waitFor({ state: 'detached' });
  const openControls = async () => {
    await page.locator('#pause-button').click();
    await button(page, 'Controls & accessibility').click();
  };
  const leaveControls = async () => {
    await button(page, 'Back to pause menu').click();
    await resume();
  };
  const allyIds = () => allies.evaluateAll((elements) => elements.map((el) => el.getAttribute('data-unit-id')));

  await page.goto('/');
  await ready();
  await expect(frames).toBeHidden();
  await page.locator('#pause-button').click();
  await button(page, 'New match').click();
  await Promise.all([page.waitForEvent('load'), button(page, 'Start 5v5 match').click()]);
  await ready();
  await resume();
  await expect(allies).toHaveCount(4);
  const ids = await allyIds();
  expect(new Set(ids).size).toBe(4);
  expect(ids).not.toContain(null);
  const rightMap = await bounds(map);
  const aboveMap = await bounds(frames);
  expect(aboveMap.x).toBeCloseTo(rightMap.x);
  expect(aboveMap.y + aboveMap.height).toBeLessThan(rightMap.y);
  for (const ally of await allies.all()) expect((await bounds(ally)).y).toBeCloseTo(aboveMap.y);

  await openControls();
  await expect(option).toHaveAttribute('aria-pressed', 'false');
  await option.press('Space');
  await expect(option).toHaveAttribute('aria-pressed', 'true');
  await leaveControls();
  expect(await bounds(map)).toEqual(rightMap);
  expect(await allyIds()).toEqual(ids);
  const leftFrames = await bounds(frames);
  expect(leftFrames.x).toBeLessThan(16);
  let previousBottom = 0;
  for (const ally of await allies.all()) {
    const rect = await bounds(ally);
    expect(rect.x).toBeCloseTo(leftFrames.x);
    expect(rect.y).toBeGreaterThan(previousBottom);
    previousBottom = rect.y + rect.height;
    await expect(ally).toHaveAccessibleName(/View .+ health.+ F[2-5]/);
  }

  if ((await lock.getAttribute('aria-pressed')) === 'false') await lock.click();
  await expect(lock).toHaveAttribute('aria-pressed', 'true');
  const center = (await viewport()).corners;
  expect(center).toHaveLength(4);
  await allies.first().click();
  await expect(lock).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(async () => (await viewport()).corners).not.toEqual(center);
  await page.mouse.move(720, 340);
  await page.keyboard.down('F3');
  await expect(frames.locator('[data-ally-camera="f3"]')).toHaveClass(/focused/);
  await page.keyboard.up('F3');
  await expect(frames.locator('[data-ally-camera="f3"]')).not.toHaveClass(/focused/);

  await openControls();
  await expect(minimap).toHaveAttribute('aria-pressed', 'false');
  await minimap.click();
  await page.locator('[data-setting-hud-scale="1.25"]').click();
  await leaveControls();
  await page.setViewportSize({ width: 680, height: 480 });
  const stacked = await bounds(frames);
  const leftMap = await bounds(map);
  expect(leftMap.x).toBeCloseTo(0);
  expect(stacked.x).toBeLessThan(16);
  expect(stacked.y + stacked.height).toBeLessThan(leftMap.y);
  expect(stacked.y).toBeGreaterThan(0);
  await page.screenshot({ path: info.outputPath('compact-left-team-frames.png') });

  await page.reload();
  await ready();
  await resume();
  await expect(allies).toHaveCount(4);
  expect(await allyIds()).toEqual(ids);
  await openControls();
  await expect(option).toHaveAttribute('aria-pressed', 'true');
  await expect(minimap).toHaveAttribute('aria-pressed', 'true');
  await option.click();
  await leaveControls();
  const reattached = await bounds(frames);
  await expect(map.locator('.ally-portraits')).toBeVisible();
  expect(Math.abs(reattached.x - (await bounds(map)).x)).toBeLessThanOrEqual(1);
  for (const ally of await allies.all()) expect((await bounds(ally)).y).toBeCloseTo(reattached.y);
  await openControls();
  await button(page, 'Reset defaults').click();
  await openControls();
  await expect(option).toHaveAttribute('aria-pressed', 'false');
  await expect(minimap).toHaveAttribute('aria-pressed', 'false');
  expect(errors).toEqual([]);
});
