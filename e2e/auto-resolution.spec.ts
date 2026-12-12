import { writeFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { PLAYER_SETTINGS_STORAGE_KEY } from '../src/storage/player-settings';

test('Auto follows frame samples, keeps the HUD sharp and yields to a saved manual setting', async ({
  page,
}, info) => {
  test.setTimeout(180000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 960, height: 600 });
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const ready = () => page.locator('#loading').waitFor({ state: 'detached' });
  const settings = button('Controls & accessibility');
  const resume = button('Return to the Rift');
  const group = page.getByRole('group', { name: '3D resolution' });
  const auto = group.getByRole('button', { name: 'Auto', exact: true });
  const preference = () =>
    page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key)!).renderScale,
      PLAYER_SETTINGS_STORAGE_KEY
    );
  const size = () =>
    page.evaluate(() => {
      const g = (window as any).__GAME__;
      const canvas = g.view.renderer.domElement;
      const mini = document.querySelector<HTMLCanvasElement>('#minimap')!;
      return {
        scale: g.view.currentRenderScale,
        buffer: [canvas.width, canvas.height],
        css: [canvas.clientWidth, canvas.clientHeight],
        mini: [mini.width, mini.height],
      };
    });
  await page.goto('/?scene=fixture');
  await ready();
  await page.locator('#pause-button').click();
  await settings.click();
  const start = await size();
  expect(start.scale).toBe(100);
  await auto.click();
  await expect(auto).toHaveAttribute('aria-pressed', 'true');
  expect(await preference()).toBe('auto');
  await group.evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await page.screenshot({ path: info.outputPath('auto.png'), animations: 'disabled' });
  await page.reload();
  await ready();
  if (!(await settings.isVisible())) await page.locator('#pause-button').click();
  await settings.click();
  await expect(auto).toHaveAttribute('aria-pressed', 'true');
  await page.evaluate(async () => {
    // Inject complete samples at the FPS meter boundary so this runs on fast and slow GPUs.
    const { FrameRate } = await import('/src/render/frame-rate.ts');
    const run = window as any;
    run.samples = [15, 15, 15, 15, 15, 15];
    FrameRate.prototype.record = function () {
      if (!run.samples.length) return null;
      return (this.value = run.samples.shift());
    };
  });
  const leave = async () => {
    await button('Back to pause menu').click();
    await resume.click();
  };
  await leave();
  await expect.poll(async () => (await size()).scale, { timeout: 15000 }).toBe(70);
  await expect(page.locator('#fps')).toContainText('Auto 70%');
  expect(await size()).toEqual({ ...start, scale: 70, buffer: [672, 420] });
  expect(await preference()).toBe('auto');
  await page.evaluate(() => {
    (window as any).samples = Array(10).fill(60);
  });
  await expect.poll(async () => (await size()).scale, { timeout: 15000 }).toBe(85);
  await page.locator('#pause-button').click();
  await settings.click();
  await group.getByRole('button', { name: '50%' }).click();
  await expect(auto).toHaveAttribute('aria-pressed', 'false');
  expect(await preference()).toBe(50);
  await page.evaluate(() => {
    (window as any).samples = Array(12).fill(60);
  });
  await leave();
  await page.waitForFunction(() => !(window as any).samples.length);
  expect(await size()).toEqual({ ...start, scale: 50, buffer: [480, 300] });
  await expect(page.locator('#fps')).toHaveText('60 FPS');
  expect(errors).toEqual([]);
});

test('live 5v5 Auto respects measured frame rate, pause and fixed camera projection', async ({
  page,
}, info) => {
  test.setTimeout(240000);
  await page.setViewportSize({ width: 960, height: 540 });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript((key) => {
    if (!localStorage.getItem(key))
      localStorage.setItem(key, JSON.stringify({ renderScale: 'auto' }));
  }, PLAYER_SETTINGS_STORAGE_KEY);
  const ready = () => page.locator('#loading').waitFor({ state: 'detached', timeout: 120000 });
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await page.goto('/');
  await ready();
  await page.locator('#pause-button').click();
  await button('New match').click();
  await Promise.all([page.waitForEvent('load'), button('Start 5v5 match').click()]);
  await ready();
  const resume = button('Return to the Rift');
  await expect(resume).toBeVisible();
  await page.evaluate(async () => {
    const { FrameRate } = await import('/src/render/frame-rate.ts');
    const g = (window as any).__GAME__;
    const { view, world } = g;
    const original = FrameRate.prototype.record;
    const change = view.setRenderScale.bind(view);
    g.observations = [];
    g.transitions = [];
    FrameRate.prototype.record = function (now: number) {
      const fps = original.call(this, now);
      if (fps !== null)
        g.observations.push({ fps, scale: view.currentRenderScale, tick: world.tick });
      return fps;
    };
    view.setRenderScale = (next: number) => {
      const before = view.screenPoint(world.hero, 0.65);
      const prior = view.currentRenderScale;
      change(next);
      const after = view.screenPoint(world.hero, 0.65);
      g.transitions.push({
        prior,
        next,
        samples: g.observations.length,
        stable: before.x === after.x && before.y === after.y,
      });
    };
  });
  await resume.click();
  await page.waitForFunction(() => (window as any).__GAME__.observations.length >= 12, null, {
    timeout: 60000,
  });
  await page.screenshot({ path: info.outputPath('live-auto.png') });
  await page.locator('#pause-button').click();
  const getReport = () =>
    page.evaluate(() => {
      const g = (window as any).__GAME__;
      return {
        observations: g.observations,
        transitions: g.transitions,
        scale: g.view.currentRenderScale,
        champions: g.world.units.filter((unit: any) => unit.kind === 'champion').length,
        tick: g.world.tick,
      };
    });
  const report = await getReport();
  await writeFile(info.outputPath('live-auto.json'), JSON.stringify(report, null, 2));
  expect(report.champions).toBe(10);
  expect(report.observations[0].scale).toBe(100);
  const levels = [50, 70, 85, 100];
  for (const change of report.transitions) {
    expect(change.stable).toBe(true);
    expect(Math.abs(levels.indexOf(change.prior) - levels.indexOf(change.next))).toBe(1);
    const down = change.next < change.prior;
    const required = down ? 3 : 10;
    const samples = report.observations.slice(change.samples - required, change.samples);
    expect(samples).toHaveLength(required);
    for (const sample of samples) {
      if (down) expect(sample.fps).toBeLessThan(28);
      else expect(sample.fps).toBeGreaterThanOrEqual(52);
    }
  }
  if (report.observations.slice(0, 3).every((sample: any) => sample.fps < 28))
    expect(report.transitions[0]).toMatchObject({ prior: 100, next: 85, samples: 3 });
  await button('Controls & accessibility').click();
  await page.getByRole('group', { name: '3D resolution' }).scrollIntoViewIfNeeded();
  expect(await getReport()).toEqual(report);
  expect(errors).toEqual([]);
});
