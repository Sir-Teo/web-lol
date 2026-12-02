import { expect, test } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import type { World } from '../src/simulation/world';

test('hiding champion control labels leaves other bar information visible', async ({
  page,
}, info) => {
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const option = button('Show Loss of Control UI');
  const resume = button('Return to the Rift');
  const pause = () => page.locator('#pause-button').click();
  const ready = () => page.locator('#loading').waitFor({ state: 'detached' });
  const controls = () => button('Controls & accessibility').click();

  await page.goto('/');
  await ready();
  const fixture = process.env.RIFT_LOSS_OF_CONTROL_MATCH;
  const checkpoint = fixture
    ? await readFile(fixture, 'utf8')
    : await page.evaluate(() => {
        const game = (window as Window & { __GAME__?: { world: World } }).__GAME__;
        if (!game) throw new Error('Expected the development fixture or a saved checkpoint');
        const PracticeWorld = game.world.constructor as typeof World;
        const match = new PracticeWorld(true, game.world.battlefield, 'lux');
        const dummy = match.units.find((unit) => unit.kind === 'dummy');
        if (!dummy) throw new Error('Expected the public practice dummy');
        const hero = match.hero;
        const target = match.spawn(
          'champion',
          'red',
          { x: (hero.x + dummy.x) / 2, y: (hero.y + dummy.y) / 2 },
          'ashe'
        );
        target.ai = false;
        if (!match.releaseLightBinding(hero, dummy, 80))
          throw new Error('Expected Lux to fire Light Binding');
        for (let tick = 0; tick < 90 && dummy.rootUntil <= match.tick; tick++) match.step();
        if (target.rootUntil <= match.tick || dummy.rootUntil <= match.tick)
          throw new Error('Expected Light Binding to root the champion and dummy');
        return match.snapshot();
      });
  if (!fixture) await writeFile(info.outputPath('practice-rooted.json'), checkpoint);

  await pause();
  await button('Match files').click();
  await page.getByLabel('Match file', { exact: true }).setInputFiles({
    name: 'practice-rooted.json',
    mimeType: 'application/json',
    buffer: Buffer.from(checkpoint),
  });
  await Promise.all([page.waitForEvent('load'), button('Load this match').click()]);
  await ready();
  await expect(resume).toBeVisible();
  const championBar = page.locator('.unit-bar.champion.red:visible');
  const championStatus = championBar.locator('.unit-status');
  const dummyStatus = page.locator('.unit-bar.dummy.red:visible .unit-status');
  await expect(championStatus).toHaveText('ROOTED');
  await expect(dummyStatus).toHaveText('ROOTED');

  await controls();
  await expect(option).toHaveAttribute('aria-pressed', 'true');
  await page
    .getByRole('combobox', { name: 'Show Names Above Health Bar' })
    .selectOption({ label: 'None' });
  await expect(championBar.locator('.unit-name')).toBeHidden();
  await expect(page.locator('.unit-bar.dummy.red:visible .unit-name')).toHaveText('Target dummy');
  await expect(championStatus).toHaveText('ROOTED');
  await option.click();
  await expect(championStatus).toHaveText('ILLUMINATED');
  await expect(championBar.locator('.unit-hp')).toBeVisible();
  await expect(dummyStatus).toHaveText('ROOTED');
  await option.click();
  await expect(championStatus).toHaveText('ROOTED');

  await option.click();
  await page.reload();
  await ready();
  await expect(resume).toBeVisible();
  await expect(championStatus).toHaveText('ILLUMINATED');
  await controls();
  await expect(option).toHaveAttribute('aria-pressed', 'false');
});
