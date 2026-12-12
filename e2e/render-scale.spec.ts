import { expect, test, type Page } from '@playwright/test';
import { writeFile } from 'node:fs/promises';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const ready = (page: Page) =>
  page.locator('#loading').waitFor({ state: 'detached', timeout: 120000 });

test('3D resolution changes only the framebuffer and survives resize, reload and reset', async ({
  page,
}, info) => {
  test.setTimeout(180000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize({ width: 960, height: 600 });
  await page.goto('/?scene=fixture');
  await ready(page);
  await page.locator('#pause-button').click();
  await button(page, 'Controls & accessibility').click();
  const group = page.getByRole('group', { name: '3D resolution' });
  const describe = () =>
    page.evaluate(() => {
      const { world, view } = (window as any).__GAME__;
      const point = view.screenPoint(world.hero, 0.65);
      const canvas = view.renderer.domElement;
      const mini = document.querySelector<HTMLCanvasElement>('#minimap')!;
      return {
        buffer: [canvas.width, canvas.height],
        css: [canvas.clientWidth, canvas.clientHeight],
        mini: [mini.width, mini.height],
        point,
        target: view.pick(world, point.x, point.y)?.id,
        hero: world.hero.id,
        tick: world.tick,
      };
    });
  const before = await describe();
  expect(before.buffer).toEqual([960, 600]);
  expect(before.target).toBe(before.hero);
  await expect(group.getByRole('button', { name: '100%' })).toHaveAttribute('aria-pressed', 'true');
  for (const value of [85, 50, 70]) {
    const option = group.getByRole('button', { name: value + '%' });
    await option.click();
    await expect(option).toHaveAttribute('aria-pressed', 'true');
    await expect(group.getByRole('button', { pressed: true })).toHaveCount(1);
    expect(await describe()).toEqual({
      ...before,
      buffer: [(960 * value) / 100, (600 * value) / 100],
    });
  }
  await group.evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await page.screenshot({ path: info.outputPath('resolution.png') });
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect.poll(async () => (await describe()).buffer).toEqual([1008, 630]);
  await page.setViewportSize({ width: 800, height: 520 });
  await expect.poll(async () => (await describe()).buffer).toEqual([560, 364]);
  await page.reload();
  await ready(page);
  expect((await describe()).buffer).toEqual([560, 364]);
  if (!(await button(page, 'Controls & accessibility').isVisible()))
    await page.locator('#pause-button').click();
  await button(page, 'Controls & accessibility').click();
  await expect(group.getByRole('button', { name: '70%' })).toHaveAttribute('aria-pressed', 'true');
  await button(page, 'Reset defaults').click();
  await expect.poll(async () => (await describe()).buffer).toEqual([800, 520]);
  expect(errors).toEqual([]);
});

test('live 5v5 rendering keeps all ten champions and the same camera at lower resolution', async ({
  page,
}, info) => {
  test.setTimeout(300000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize({ width: 960, height: 540 });
  await page.goto('/');
  await ready(page);
  await page.locator('#pause-button').click();
  await button(page, 'New match').click();
  await Promise.all([page.waitForEvent('load'), button(page, 'Start 5v5 match').click()]);
  await ready(page);
  const resume = button(page, 'Return to the Rift');
  if (await resume.isVisible()) await resume.click();
  const report = await page.evaluate(async () => {
    const { view, world } = (window as any).__GAME__;
    const render = view.render;
    const times: number[] = [];
    view.render = function (...args: unknown[]) {
      times.push(performance.now());
      return render.apply(this, args);
    };
    const windows = [];
    const raf = () => new Promise((resolve) => requestAnimationFrame(resolve));
    try {
      // Pair the passes in reverse order too so the first preset does not always run cold.
      for (const scale of [100, 70, 70, 100]) {
        const point = view.screenPoint(world.hero, 0.65);
        view.setRenderScale(scale);
        const projected = view.screenPoint(world.hero, 0.65);
        if (projected.x !== point.x || projected.y !== point.y)
          throw new Error('Projection changed');
        times.length = 0;
        while (times.length < 6) await raf();
        const startTick = world.tick;
        times.length = 0;
        while (times.length < 21) await raf();
        const frameMs = times.slice(1).map((t, i) => t - times[i]);
        const canvas = view.renderer.domElement;
        windows.push({
          scale,
          buffer: [canvas.width, canvas.height],
          startTick,
          endTick: world.tick,
          champions: world.units.filter((u: any) => u.kind === 'champion').length,
          fps: (1000 * frameMs.length) / (times.at(-1)! - times[0]),
          frameMs,
        });
      }
    } finally {
      view.render = render;
      view.setRenderScale(100);
    }
    return windows;
  });
  await writeFile(info.outputPath('live-frames.json'), JSON.stringify(report, null, 2));
  for (const sample of report) {
    expect(sample.endTick).toBeGreaterThan(sample.startTick);
    expect(sample.champions).toBe(10);
    expect(sample.buffer).toEqual(sample.scale === 100 ? [960, 540] : [672, 378]);
  }
  expect(errors).toEqual([]);
});
