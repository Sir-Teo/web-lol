import { expect, test } from '@playwright/test';
import { observeMinimapViewport } from './minimap-viewport';

test('middle button scrolls or grabs the battlefield without issuing orders', async ({
  page,
}, info) => {
  const sample = await observeMinimapViewport(page);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const setting = button('Mouse button drag scroll');
  const resume = button('Return to the Rift');
  const lock = button('Toggle camera lock');
  const ready = async () => {
    await page.locator('#loading').waitFor({ state: 'detached' });
    if (await resume.isVisible()) await resume.click();
    await expect.poll(async () => (await sample()).corners.length).toBe(4);
  };
  const controls = async () => {
    await page.locator('#pause-button').click();
    await button('Controls & accessibility').click();
  };
  const position = async () => {
    const { frame, corners } = await sample();
    return { frame, x: (corners[0].x + corners[1].x) / 2 };
  };
  const afterFrames = async (count: number) => {
    const initial = await position();
    await expect
      .poll(async () => (await position()).frame)
      .toBeGreaterThanOrEqual(initial.frame + count);
    return (await position()).x;
  };
  const down = () => page.mouse.down({ button: 'middle' });
  const up = () => page.mouse.up({ button: 'middle' });
  const centerCamera = async () => {
    await page.locator('#minimap').click({ position: { x: 95, y: 75 } });
    await page.mouse.move(640, 350);
    return afterFrames(2);
  };

  await page.goto('/');
  await ready();
  const start = await centerCamera();
  await page.keyboard.press('b');
  const recall = page.locator('.recall-progress');
  await expect(recall).toBeVisible();
  await down();
  await page.mouse.move(648, 350);
  expect(await afterFrames(2)).toBe(start);
  await page.mouse.move(820, 350);
  await expect.poll(async () => (await position()).x - start).toBeGreaterThan(5);
  const firstScroll = (await position()).x;
  await expect.poll(async () => (await position()).x - firstScroll).toBeGreaterThan(3);
  // Release middle before right; this does not dispatch a pointerup yet.
  await page.mouse.down({ button: 'right' });
  await up();
  const scrolled = await afterFrames(2);
  expect(await afterFrames(3)).toBe(scrolled);
  await page.mouse.up({ button: 'right' });
  await expect(recall).toBeVisible();
  await page.mouse.click(820, 350, { button: 'right' });
  await expect(recall).toBeHidden();
  await page.keyboard.press('s');

  await controls();
  await expect(setting).toHaveAttribute('aria-pressed', 'false');
  await setting.click();
  await page.reload();
  await ready();
  await controls();
  await expect(setting).toHaveAttribute('aria-pressed', 'true');
  await button('Back to pause menu').click();
  await resume.click();

  const grabStart = await centerCamera();
  await down();
  await page.mouse.move(820, 350);
  await expect.poll(async () => grabStart - (await position()).x).toBeGreaterThan(5);
  const grabbed = await afterFrames(5);
  expect(await afterFrames(3)).toBeCloseTo(grabbed, 2);
  await page.mouse.move(640, 350);
  expect(await afterFrames(2)).toBeCloseTo(grabStart, 2);
  await page.mouse.move(820, 350);
  await up();
  expect(await afterFrames(2)).toBeCloseTo(grabbed, 2);

  await down();
  const minimap = await page.locator('#minimap').boundingBox();
  if (!minimap) throw new Error('Expected the minimap to be visible');
  await page.mouse.move(minimap.x + 30, minimap.y + 30);
  const overHud = await afterFrames(5);
  expect(overHud).toBeLessThan(grabbed - 8);
  await up();
  await page.mouse.move(640, 350);
  expect(await afterFrames(3)).toBeCloseTo(overHud, 2);

  await down();
  await page.keyboard.press('Escape');
  await resume.click();
  await page.mouse.move(820, 350);
  expect(await afterFrames(3)).toBeCloseTo(overHud, 2);
  await up();

  await lock.click();
  await expect(lock).toHaveAttribute('aria-pressed', 'true');
  const locked = await afterFrames(2);
  await page.mouse.move(640, 350);
  await down();
  await page.mouse.move(820, 350);
  expect(await afterFrames(3)).toBe(locked);
  await up();
  await expect(lock).toHaveAttribute('aria-pressed', 'true');

  const cancel = async (reason: 'pointercancel' | 'blur' | 'recenter') => {
    const origin = await centerCamera();
    if (reason === 'pointercancel') {
      await page.evaluate(() => {
        document
          .querySelector<HTMLCanvasElement>('#battlefield')!
          .addEventListener(
            'pointerdown',
            (event) =>
              window.dispatchEvent(
                new PointerEvent('pointercancel', { pointerId: event.pointerId })
              ),
            { once: true }
          );
      });
    }
    await down();
    if (reason === 'blur') {
      await page.evaluate(() => window.dispatchEvent(new Event('blur')));
      await resume.click();
    } else if (reason === 'recenter') {
      await page.keyboard.down('Space');
      expect(await afterFrames(2)).toBe(locked);
      await page.keyboard.up('Space');
    }
    await page.mouse.move(820, 350);
    expect(await afterFrames(3)).toBeCloseTo(reason === 'recenter' ? locked : origin, 2);
    await up();
  };
  await cancel('pointercancel');
  await cancel('blur');
  await cancel('recenter');
  await info.attach('middle mouse viewport positions', {
    body: JSON.stringify({ start, scrolled, grabStart, grabbed, overHud, locked }),
    contentType: 'application/json',
  });
});
