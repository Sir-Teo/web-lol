import { expect, test } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import type { World } from '../src/simulation/world';
import type { Hud } from '../src/ui/hud';

test.use({ reducedMotion: 'no-preference' });

test('live control flash distinguishes a new binding from a restored root', async ({
  page,
}, info) => {
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const option = button('Screen flash on loss of control');
  const ready = () => page.locator('#loading').waitFor({ state: 'detached' });
  const pause = () => page.locator('#pause-button').click();
  const resume = button('Return to the Rift');
  const controls = () => button('Controls & accessibility').click();
  const back = () => button('Back to pause menu').click();
  const layer = page.locator('.screen-flash');
  const rooted = page.locator('.unit-bar.champion.blue .unit-status').filter({
    hasText: /^ROOTED$/,
  });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('/');
  await ready();
  const fixture = process.env.RIFT_CONTROL_FLASH_MATCH;
  const checkpoints: { incoming: string; rooted: string } = fixture
    ? JSON.parse(await readFile(fixture, 'utf8'))
    : await page.evaluate(() => {
        const { world } = (window as Window & { __GAME__: { world: World } }).__GAME__;
        const PracticeWorld = world.constructor as typeof World;
        const match = new PracticeWorld(true, world.battlefield, 'ashe');
        const mid = world.battlefield.lanes.find((lane) => lane.name === 'mid');
        if (!mid) throw new Error('Expected the public Rift mid lane');
        const hero = match.hero;
        const target = world.battlefield.reachable(mid.points[6], hero.radius, 'blue');
        const source = world.battlefield.reachable(mid.points[7], hero.radius, 'red');
        Object.assign(hero, target, { previous: { ...target } });
        const lux = match.spawn('champion', 'red', source, 'lux');
        if (!match.releaseLightBinding(lux, hero, 90))
          throw new Error('Expected Lux to launch an incoming binding');
        const incoming = match.snapshot();
        for (let tick = 0; tick < 90 && hero.rootUntil <= match.tick; tick++) match.step();
        if (hero.rootUntil <= match.tick)
          throw new Error('Expected the binding to root the player');
        return { incoming, rooted: match.snapshot() };
      });
  if (!fixture)
    await writeFile(info.outputPath('practice-control-flash.json'), JSON.stringify(checkpoints));

  const load = async (checkpoint: string) => {
    await pause();
    await button('Match files').click();
    await page.getByLabel('Match file', { exact: true }).setInputFiles({
      name: 'practice-control-flash.json',
      mimeType: 'application/json',
      buffer: Buffer.from(checkpoint),
    });
    await Promise.all([page.waitForEvent('load'), button('Load this match').click()]);
    await ready();
    await expect(resume).toBeVisible();
    await layer.evaluate((element: HTMLElement) => {
      const sample = () => {
        if (!element.isConnected || element.dataset.flashSample) return;
        if (Number(getComputedStyle(element).opacity) > 0.1) {
          element.dataset.flashSample = element.dataset.kind;
          const swatch = document.createElement('span');
          swatch.style.color = 'var(--flash-color)';
          element.append(swatch);
          element.dataset.flashColor = getComputedStyle(swatch).color;
          swatch.remove();
        } else requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    });
  };

  await load(checkpoints.rooted);
  await expect(rooted).toBeVisible();
  await resume.click();
  await expect(rooted).toBeHidden({ timeout: 12_000 });
  await expect(layer).not.toHaveAttribute('data-flash-sample');

  await load(checkpoints.incoming);
  await controls();
  await expect(option).toHaveAttribute('aria-pressed', 'true');
  await button('Show Loss of Control UI').click();
  await back();
  await resume.click();
  await expect(layer).toHaveAttribute('data-flash-sample', 'loss-of-control');
  await expect(layer).toHaveAttribute('data-flash-color', 'rgba(246, 249, 255, 0.4)');
  await expect(rooted).toBeHidden();

  await load(checkpoints.incoming);
  await controls();
  await option.focus();
  await page.keyboard.press('Space');
  await expect(option).toHaveAttribute('aria-pressed', 'false');
  await expect(button('Screen flash on damage')).toHaveAttribute('aria-pressed', 'true');
  await button('Show Loss of Control UI').click();
  await back();
  await resume.click();
  await expect(rooted).toBeVisible();
  await expect(layer).toHaveAttribute('data-flash-sample', 'damage');

  await pause();
  await page.reload();
  await ready();
  await controls();
  await expect(option).toHaveAttribute('aria-pressed', 'false');
  expect(errors).toEqual([]);
});

test('fixture control flash does not repeat during continuous immobilization', async ({ page }) => {
  await page.goto('/?scene=fixture');
  await page.locator('#loading').waitFor({ state: 'detached' });
  const result = await page.evaluate(() => {
    const { world, hud, setPaused } = (
      window as Window & {
        __GAME__: { world: World; hud: Hud; setPaused: (paused: boolean) => void };
      }
    ).__GAME__;
    setPaused(true);
    hud.paused = false;
    const hero = world.hero;
    const enemy = world.units.find((unit) => unit.kind === 'champion' && unit.team === 'red');
    if (!enemy) throw new Error('Expected the fixture sparring champion');
    const overlay = document.querySelector<HTMLElement>('.screen-flash')!;
    const paint = () => {
      hud.update(null);
      return overlay.getAnimations();
    };

    world.applyRoot(enemy, 20);
    world.applySilence(hero, 30);
    const otherCrowdControl = paint().length;
    world.applyRoot(hero, 20);
    const [first] = paint();
    const firstKind = first ? overlay.dataset.kind : undefined;
    first?.cancel();
    world.applyStun(hero, 30);
    const overlapping = paint().length;
    world.step(31);
    const cleared = paint().length;
    world.applyStun(hero, 30);
    const secondKind = paint().length ? overlay.dataset.kind : undefined;
    return { otherCrowdControl, firstKind, overlapping, cleared, secondKind };
  });
  expect(result).toEqual({
    otherCrowdControl: 0,
    firstKind: 'loss-of-control',
    overlapping: 0,
    cleared: 0,
    secondKind: 'loss-of-control',
  });
});
