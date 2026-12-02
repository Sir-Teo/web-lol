import { expect, test, type Page } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import type { World } from '../src/simulation/world';

type CampTimerWindow = Window & { campTimers: string[] };

async function observeCampTimers(page: Page) {
  await page.addInitScript(() => {
    const readout = window as CampTimerWindow;
    const { fillRect, fillText } = CanvasRenderingContext2D.prototype;
    CanvasRenderingContext2D.prototype.fillRect = function (x, y, width, height) {
      if (
        this.canvas.id === 'minimap' &&
        width === this.canvas.width &&
        height === this.canvas.height
      )
        readout.campTimers = [];
      fillRect.call(this, x, y, width, height);
    };
    CanvasRenderingContext2D.prototype.fillText = function (text, x, y, maxWidth) {
      if (this.canvas.id === 'minimap') readout.campTimers.push(text);
      if (maxWidth === undefined) fillText.call(this, text, x, y);
      else fillText.call(this, text, x, y, maxWidth);
    };
  });
  return () => page.evaluate(() => (window as CampTimerWindow).campTimers);
}

test('known camp timers switch between held scoreboard and persistent text mode', async ({
  page,
}) => {
  const timers = await observeCampTimers(page);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const canvas = page.locator('#battlefield');
  const visible = button('Show Neutral Camps');
  const advanced = button('Enable All Camp Timers');
  const controls = button('Controls & accessibility');
  const resume = button('Return to the Rift');
  const open = async () => {
    await page.locator('#pause-button').click();
    await controls.click();
  };
  const ready = () => page.locator('#loading').waitFor({ state: 'detached' });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('/');
  await ready();
  await expect.poll(timers).toEqual([]);
  await canvas.focus();
  await page.keyboard.down('Tab');
  await expect(page.locator('.scoreboard')).toBeVisible();
  await expect.poll(timers).toHaveLength(12);
  expect((await timers()).every((text) => /^\d:\d\d$/.test(text))).toBe(true);
  await page.keyboard.up('Tab');
  await expect.poll(timers).toEqual([]);

  await open();
  await expect(visible).toHaveAttribute('aria-pressed', 'true');
  await expect(advanced).toHaveAttribute('aria-pressed', 'false');
  await advanced.click();
  await expect.poll(timers).toHaveLength(12);
  await visible.click();
  await expect.poll(timers).toEqual([]);
  await expect(advanced).toHaveAttribute('aria-pressed', 'true');

  await page.reload();
  await ready();
  await controls.click();
  await expect(visible).toHaveAttribute('aria-pressed', 'false');
  await expect(advanced).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(timers).toEqual([]);
  await visible.click();
  await expect.poll(timers).toHaveLength(12);
  await button('Reset defaults').click();
  await expect(advanced).toBeHidden();
  await expect.poll(timers).toEqual([]);
  await open();
  await expect(visible).toHaveAttribute('aria-pressed', 'true');
  await expect(advanced).toHaveAttribute('aria-pressed', 'false');
  await button('Back to pause menu').click();
  await resume.click();
  expect(errors).toEqual([]);
});

test('the Dragon pit countdown is visible on the minimap without Tab', async ({ page }) => {
  const timers = await observeCampTimers(page);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const ready = () => page.locator('#loading').waitFor({ state: 'detached' });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('/');
  await ready();
  await expect.poll(timers).toEqual([]);
  await page.locator('#pause-button').click();
  await button('New match').click();
  await Promise.all([page.waitForEvent('load'), button('Start 5v5 match').click()]);
  await ready();
  await expect(button('Return to the Rift')).toBeVisible();
  await expect.poll(timers).toEqual(['2m+']);
  await button('Return to the Rift').click();

  const canvas = page.locator('#battlefield');
  await canvas.focus();
  await page.keyboard.down('Tab');
  await expect(page.locator('.scoreboard')).toBeVisible();
  await expect.poll(timers).toHaveLength(13);
  await page.keyboard.up('Tab');
  await expect(page.locator('.scoreboard')).toBeHidden();
  await expect.poll(timers).toEqual(['2m+']);
  await page.locator('#pause-button').click();
  await button('Controls & accessibility').click();
  await expect(button('Enable All Camp Timers')).toHaveAttribute('aria-pressed', 'false');
  await button('Show Neutral Camps').click();
  await expect.poll(timers).toEqual([]);
  await button('Show Neutral Camps').click();
  await expect.poll(timers).toEqual(['2m+']);
  expect(errors).toEqual([]);
});

test('a witnessed clear shows the timer immediately and retains it on reload', async ({
  page,
}, info) => {
  const timers = await observeCampTimers(page);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const ready = () => page.locator('#loading').waitFor({ state: 'detached' });
  const resume = button('Return to the Rift');
  const pause = () => page.locator('#pause-button').click();
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('/');
  await ready();
  const fixture = process.env.RIFT_CAMP_CLEAR_MATCH;
  const checkpoint = fixture
    ? await readFile(fixture, 'utf8')
    : await page.evaluate(async () => {
        const { world } = (window as Window & { __GAME__: { world: World } }).__GAME__;
        const { equipSummoners } = await import('/src/simulation/smite.ts');
        const { TICK_RATE } = await import('/src/content/rules.ts');
        const PracticeWorld = world.constructor as typeof World;
        const match = new PracticeWorld(true, world.battlefield, 'ashe');
        equipSummoners(match.player, { d: 'flash', f: 'smite' });
        match.step(80 * TICK_RATE);
        const camp = match.jungleCamps.find((entry) => entry.id === 'order-gromp');
        const gromp = match.unit(camp?.unitIds[0] ?? 0);
        if (!gromp || !match.vulnerable(gromp)) throw new Error('Expected the Order Gromp');
        const pos = { x: gromp.x, y: gromp.y };
        Object.assign(match.hero, pos, { previous: { ...pos } });
        gromp.hp = 500;
        match.enqueue({
          type: 'cast',
          unit: match.hero.id,
          ability: 'f',
          point: pos,
          targetId: gromp.id,
        });
        const saved = match.snapshot();
        PracticeWorld.fromSnapshot(saved, world.battlefield);
        return saved;
      });
  if (!fixture) await writeFile(info.outputPath('witnessed-camp-before-smite.json'), checkpoint);

  await pause();
  await button('Controls & accessibility').click();
  await button('Enable All Camp Timers').click();
  await button('Back to pause menu').click();
  await button('Match files').click();
  await page.getByLabel('Match file', { exact: true }).setInputFiles({
    name: 'witnessed-camp-before-smite.json',
    mimeType: 'application/json',
    buffer: Buffer.from(checkpoint),
  });
  const load = button('Load this match');
  await expect(page.getByRole('dialog').getByRole('status')).toContainText('Match in progress');
  await Promise.all([page.waitForEvent('load', { timeout: 15_000 }), load.click()]);
  await ready();
  await expect(resume).toBeVisible();
  await expect.poll(timers).toEqual([]);
  await resume.click();
  await expect(page.locator('#cs')).toHaveText('4');
  await expect.poll(timers).toEqual(['2m+']);

  await pause();
  await button('Save match').click();
  await expect(page.locator('#toast')).toHaveText('Match saved on this browser.');
  await page.reload();
  await ready();
  await expect(resume).toBeVisible();
  await expect.poll(timers).toEqual(['2m+']);
  expect(errors).toEqual([]);
});
