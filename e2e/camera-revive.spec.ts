import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import type { World } from '../src/simulation/world';
import { observeMinimapViewport } from './minimap-viewport';

test('reviving recenters a free camera only when enabled', async ({ page }, info) => {
  test.setTimeout(120000);
  const sample = await observeMinimapViewport(page);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const lock = page.locator('#camera-button');
  const death = page.locator('.death-overlay');
  const setting = button('Move camera on revive');
  const ready = () => page.locator('#loading').waitFor({ state: 'detached' });
  const pause = () => page.locator('#pause-button').click();
  const controls = () => button('Controls & accessibility').click();
  const back = () => button('Back to pause menu').click();
  const resume = () => button('Return to the Rift').click();
  const afterFrames = async () => {
    const { frame } = await sample();
    await expect.poll(async () => (await sample()).frame).toBeGreaterThanOrEqual(frame + 2);
    return (await sample()).corners;
  };

  await page.goto('/');
  await ready();
  const fixture = process.env.RIFT_CAMERA_REVIVE_MATCH;
  const snapshot = fixture
    ? await readFile(fixture)
    : Buffer.from(
        await page.evaluate(() => {
          const { world } = (window as Window & { __GAME__: { world: World } }).__GAME__;
          const PracticeWorld = world.constructor as typeof World;
          const match = new PracticeWorld(true, world.battlefield);
          match.step();
          const enemy = match.units.find((unit) => unit.kind === 'champion' && unit.team === 'red');
          if (!enemy) throw new Error('Expected a practice opponent');
          match.damage(enemy, match.hero, 1e6, 'true');
          return match.snapshot();
        })
      );
  const loadAndPanAway = async () => {
    await button('Match files').click();
    const chooserEvent = page.waitForEvent('filechooser');
    await button('Choose match file').click();
    const chooser = await chooserEvent;
    await chooser.setFiles({
      name: 'practice-dead.json',
      mimeType: 'application/json',
      buffer: snapshot,
    });
    await Promise.all([page.waitForEvent('load'), button('Load this match').click()]);
    await ready();
    await expect(death).toBeVisible();
    await expect(death).toContainText('Respawning in 10');
    await expect.poll(async () => (await sample()).corners.length).toBe(4);
    const fountain = (await sample()).corners;
    await resume();
    await page.locator('#minimap').click({ position: { x: 95, y: 75 } });
    await page.mouse.move(840, 395);
    const away = await afterFrames();
    await expect(death).toBeVisible();
    expect(Math.abs(away[0].x - fountain[0].x)).toBeGreaterThan(35);
    return { fountain, away };
  };
  const waitForRevive = async () => {
    await expect(death).toHaveJSProperty('hidden', true, { timeout: 30000 });
    await expect(lock).toHaveAttribute('aria-pressed', 'false');
    return afterFrames();
  };

  await pause();
  await controls();
  await expect(setting).toHaveAttribute('aria-pressed', 'false', { timeout: 5000 });
  await back();
  const { away } = await loadAndPanAway();
  const disabled = await waitForRevive();
  expect(disabled).toEqual(away);

  await pause();
  await controls();
  await setting.click();
  await back();
  const { fountain } = await loadAndPanAway();
  const enabled = await waitForRevive();
  expect(enabled).toEqual(fountain);
  await page.locator('#minimap').click({ position: { x: 95, y: 75 } });
  await page.mouse.move(840, 395);
  expect(await afterFrames()).not.toEqual(fountain);

  await pause();
  await loadAndPanAway();
  await page.locator('#practice-button').click();
  await button('Advance 30s').click();
  await expect(death).toHaveJSProperty('hidden', true);
  await resume();
  const advanced = await waitForRevive();
  expect(advanced).toEqual(fountain);
  await info.attach('revive camera footprints', {
    body: JSON.stringify({ away, disabled, fountain, enabled, advanced }),
    contentType: 'application/json',
  });
});
