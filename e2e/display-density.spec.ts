import { expect, test } from '@playwright/test';
import { writeFile } from 'node:fs/promises';
import { PLAYER_SETTINGS_STORAGE_KEY } from '../src/storage/player-settings';
import { observeMinimapViewport } from './minimap-viewport';

test.use({ deviceScaleFactor: 2 });
test('display-density changes resize the framebuffer without shifting input projection', async ({
  page,
}, info) => {
  await page.goto('/?scene=fixture');
  await page.waitForFunction(() => (window as any).__GAME__?.ready);
  await page.locator('#loading').waitFor({ state: 'detached' });
  const result = await page.evaluate(async () => {
    const g = (window as any).__GAME__,
      v = g.view;
    g.setPaused(true);
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
    const describe = () => {
      const point = v.screenPoint(g.world.hero, 0.65);
      return {
        ratio: v.renderer.getPixelRatio(),
        width: v.renderer.domElement.width,
        height: v.renderer.domElement.height,
        point,
        picked: v.pick(g.world, point.x, point.y)?.id,
        cssWidth: v.width,
        cssHeight: v.height,
      };
    };
    const before = describe();
    const density = Object.getOwnPropertyDescriptor(window, 'devicePixelRatio')!;
    Object.defineProperty(window, 'devicePixelRatio', { configurable: true, value: 1 });
    window.dispatchEvent(new Event('resize'));
    const lowerDensity = describe();
    Object.defineProperty(window, 'devicePixelRatio', density);
    window.dispatchEvent(new Event('resize'));
    return { before, lowerDensity, restored: describe(), heroId: g.world.hero.id };
  });
  expect(result.before.ratio).toBe(1.75);
  expect(result.lowerDensity.ratio).toBe(1);
  expect(result.lowerDensity.width).toBe(result.lowerDensity.cssWidth);
  expect(result.lowerDensity.height).toBe(result.lowerDensity.cssHeight);
  expect(result.restored.ratio).toBe(1.75);
  expect(result.restored.width).toBe(result.before.width);
  expect(result.restored.height).toBe(result.before.height);
  expect(result.lowerDensity.point).toEqual(result.before.point);
  expect(result.restored.point).toEqual(result.before.point);
  for (const state of [result.before, result.lowerDensity, result.restored])
    expect(state.picked).toBe(result.heroId);
  await writeFile(info.outputPath('display-density.json'), JSON.stringify(result, null, 2));
  await page.screenshot({ path: info.outputPath('display-density.png') });
});

test('the minimap repaints at device density without shifting its camera target', async ({
  page,
}, info) => {
  const sample = await observeMinimapViewport(page);
  await page.addInitScript(
    (key) => localStorage.setItem(key, JSON.stringify({ minimapScale: 125 })),
    PLAYER_SETTINGS_STORAGE_KEY
  );
  await page.goto('/');
  await page.locator('#loading').waitFor({ state: 'detached' });
  const minimap = page.locator('#minimap');
  const raster = () =>
    minimap.evaluate((canvas: HTMLCanvasElement) => {
      const { width: cssWidth, height: cssHeight } = canvas.getBoundingClientRect();
      const { width, height } = canvas;
      return { width, height, cssWidth, cssHeight };
    });
  const expectDevicePixels = async (density: number) => {
    await expect
      .poll(async () => {
        const { width, height, cssWidth, cssHeight } = await raster();
        return Math.max(
          Math.abs(width - cssWidth * density),
          Math.abs(height - cssHeight * density)
        );
      })
      .toBeLessThan(1);
    const alpha = await minimap.evaluate(
      (canvas: HTMLCanvasElement) =>
        canvas.getContext('2d')!.getImageData(canvas.width - 1, canvas.height - 1, 1, 1).data[3]
    );
    expect(alpha).toBeGreaterThan(0);
  };
  const setDensity = (density: number) =>
    page.evaluate((value) => {
      Object.defineProperty(window, 'devicePixelRatio', { configurable: true, value });
      window.dispatchEvent(new Event('resize'));
    }, density);
  const repaintAtDensity = async (density: number) => {
    const previous = (await sample()).frame;
    await setDensity(density);
    await expect.poll(async () => (await sample()).frame).toBeGreaterThan(previous);
  };
  const target = async () => {
    const bounds = await minimap.boundingBox();
    if (!bounds) throw new Error('Expected the minimap to have bounds');
    const before = (await sample()).corners;
    await page.mouse.click(bounds.x + bounds.width * 0.55, bounds.y + bounds.height * 0.44);
    await expect.poll(async () => (await sample()).corners).not.toEqual(before);
    return (await sample()).corners;
  };

  await expectDevicePixels(2);
  const retina = await raster();
  const camera = await target();
  const lock = page.getByRole('button', { name: 'Toggle camera lock' });
  await lock.click();
  await expect(lock).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => (await sample()).corners).not.toEqual(camera);

  await setDensity(1);
  await expectDevicePixels(1);
  const standard = await raster();
  expect(standard.cssWidth).toBe(retina.cssWidth);
  expect(standard.cssHeight).toBe(retina.cssHeight);
  const standardTarget = await target();
  expect(standardTarget).toHaveLength(4);
  for (const [i, corner] of standardTarget.entries())
    expect(Math.hypot(corner.x - camera[i].x, corner.y - camera[i].y)).toBeLessThan(1);

  await setDensity(2);
  await expectDevicePixels(2);
  expect(await raster()).toEqual(retina);
  await minimap.screenshot({ path: info.outputPath('retina-minimap-desktop.png') });
  await page.setViewportSize({ width: 360, height: 500 });
  await expectDevicePixels(2);
  const compact = await raster();
  expect(compact.width).toBeLessThan(retina.width);
  await writeFile(
    info.outputPath('minimap-density.json'),
    JSON.stringify({ retina, standard, compact }, null, 2)
  );
  await minimap.screenshot({ path: info.outputPath('retina-minimap.png') });

  await page.getByRole('button', { name: 'Pause game' }).click();
  await repaintAtDensity(1);
  await repaintAtDensity(2);
  const corner = () =>
    minimap.evaluate((canvas: HTMLCanvasElement) =>
      Array.from(canvas.getContext('2d')!.getImageData(0, 0, 1, 1).data)
    );
  const firstPaint = await corner();
  await repaintAtDensity(2);
  expect(await corner()).toEqual(firstPaint);
});
