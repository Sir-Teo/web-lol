import { expect, test } from '@playwright/test';
import type { GameView } from '../src/render/view';
import { observeMinimapViewport } from './minimap-viewport';

type DebugWindow = Window & { __GAME__: { view: GameView; ready: boolean } };

test('camera lock modes change framing without changing the live lock', async ({ page }, info) => {
  const sample = await observeMinimapViewport(page);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const resume = button('Return to the Rift');
  const toggleLock = button('Toggle camera lock');
  const lockMode = page.getByRole('combobox', { name: 'Camera lock mode' });
  const heroBar = page.locator('.unit-bar.blue.champion').filter({ hasText: 'Ashe' });
  const openControls = async () => {
    await page.locator('#pause-button').click();
    await button('Controls & accessibility').click();
  };
  const closeControls = async () => {
    await button('Back to pause menu').click();
    await resume.click();
  };
  const ready = async () => {
    await page.locator('#loading').waitFor({ state: 'detached' });
    if (await resume.isVisible()) await resume.click();
    await expect(heroBar).toBeVisible();
    await expect.poll(async () => (await sample()).corners.length).toBe(4);
  };
  const projection = async () => {
    const bounds = await heroBar.boundingBox();
    if (!bounds) throw new Error('Expected the player health bar');
    return { x: bounds.x + bounds.width / 2, y: bounds.y };
  };
  const frame = async () => {
    const start = (await sample()).frame;
    await expect.poll(async () => (await sample()).frame).toBeGreaterThan(start + 1);
    return projection();
  };
  const hold = async (key: string, milliseconds: number) => {
    await page.keyboard.down(key);
    await page.clock.runFor(milliseconds);
    await page.keyboard.up(key);
    await page.clock.runFor(90);
    return projection();
  };

  await page.clock.install();
  await page.goto('/');
  await ready();
  await toggleLock.click();
  await expect(toggleLock).toHaveAttribute('aria-pressed', 'true');
  const fixed = await frame();
  await openControls();
  await expect(lockMode).toHaveValue('fixed');
  await lockMode.selectOption('per-side');
  await closeControls();
  const perSide = await frame();
  expect(perSide.x).toBeLessThan(fixed.x - 20);
  expect(perSide.y).toBeGreaterThan(fixed.y + 10);
  await expect(toggleLock).toHaveAttribute('aria-pressed', 'true');

  await openControls();
  await lockMode.selectOption('semi-locked');
  await closeControls();
  await expect(toggleLock).toHaveAttribute('aria-pressed', 'true');
  expect(await frame()).toEqual(fixed);
  await page.mouse.move(640, 350);
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  const panned = await hold('ArrowRight', 300);
  expect(panned.x).toBeLessThan(fixed.x - 30);
  const bounded = await hold('ArrowRight', 2600);
  const stillBounded = await hold('ArrowRight', 900);
  expect(bounded.x).toBeGreaterThan(1440 * 0.1);
  expect(bounded.x).toBeLessThan(panned.x - 100);
  expect(stillBounded.x).toBeCloseTo(bounded.x, 0);
  await page.keyboard.down('Space');
  await page.clock.runFor(150);
  expect((await projection()).x).toBeCloseTo(fixed.x, 0);
  await page.keyboard.up('Space');
  await page.clock.runFor(120);
  expect((await projection()).x).toBeCloseTo(bounded.x, 0);

  const beforeMove = (await sample()).corners[0].x;
  const minimap = await page.locator('#minimap').boundingBox();
  if (!minimap) throw new Error('Expected the minimap to be visible');
  await page.mouse.click(minimap.x + 65, minimap.y + 80, { button: 'right' });
  await page.clock.runFor(1300);
  const afterMove = (await sample()).corners[0].x;
  const following = await projection();
  expect(afterMove - beforeMove).toBeGreaterThan(3);
  expect(Math.abs(following.x - bounded.x)).toBeLessThan(30);
  await page.keyboard.press('s');
  await page.clock.runFor(120);

  await page.clock.resume();
  const width = async () => {
    const { corners } = await sample();
    return Math.hypot(corners[0].x - corners[1].x, corners[0].y - corners[1].y);
  };
  const beforeZoom = await width();
  await page.mouse.move(640, 350);
  await page.mouse.wheel(0, -600);
  await expect.poll(width).toBeLessThan(beforeZoom * 0.85);
  await page.setViewportSize({ width: 1024, height: 720 });
  const resized = await frame();
  expect(resized.x).toBeGreaterThan(1024 * 0.1);
  expect(resized.y).toBeGreaterThan(0);
  expect(resized.y).toBeLessThan(720);
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  await page.mouse.move(550, 350);
  await page.mouse.down({ button: 'middle' });
  await page.mouse.move(410, 350);
  await page.clock.runFor(280);
  await page.mouse.up({ button: 'middle' });
  await page.clock.runFor(120);
  expect((await projection()).x - resized.x).toBeGreaterThan(20);
  await expect(toggleLock).toHaveAttribute('aria-pressed', 'true');

  await page.clock.resume();
  await toggleLock.click();
  await expect(toggleLock).toHaveAttribute('aria-pressed', 'false');
  await toggleLock.click();
  expect((await frame()).x).toBeCloseTo(512, 0);
  await page.reload();
  await ready();
  await openControls();
  await expect(lockMode).toHaveValue('semi-locked');
  await expect(toggleLock).toHaveAttribute('aria-pressed', 'false');
  await info.attach('locked-camera player projections', {
    body: JSON.stringify({ fixed, perSide, panned, bounded, stillBounded, following, resized }),
    contentType: 'application/json',
  });
});

test(
  'per-side framing leads in the opposite direction for red side',
  {
    tag: '@dev-fixture',
  },
  async ({ page }) => {
    await page.goto('/');
    await page.waitForFunction(() => (window as DebugWindow).__GAME__?.ready);
    const { blue, red, fixed } = await page.evaluate(() => {
      const { view } = (window as DebugWindow).__GAME__;
      const point = { x: 0, y: 0, team: 'blue' as const };
      view.recenterLockedCamera(point);
      const fixed = view.screenPoint(point);
      view.setCameraLockMode('per-side', point);
      view.recenterLockedCamera(point);
      const blue = view.screenPoint(point);
      view.recenterLockedCamera({ ...point, team: 'red' });
      const red = view.screenPoint(point);
      return { blue, red, fixed };
    });
    expect(blue.x).toBeLessThan(fixed.x - 20);
    expect(blue.y).toBeGreaterThan(fixed.y + 10);
    expect(red.x).toBeGreaterThan(fixed.x + 20);
    expect(red.y).toBeLessThan(fixed.y - 10);
  }
);
