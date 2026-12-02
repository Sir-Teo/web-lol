import { expect, test } from '@playwright/test';
import { observeMinimapViewport } from './minimap-viewport';

test('mouse and keyboard camera speeds are independent and persist on reload', async ({
  page,
}, info) => {
  const sample = await observeMinimapViewport(page);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const mouse = page.getByRole('slider', { name: 'Camera move speed (Mouse)', exact: true });
  const keyboard = page.getByRole('slider', { name: 'Camera move speed (Keyboard)', exact: true });
  const resume = button('Return to the Rift');
  const ready = async () => {
    await page.locator('#loading').waitFor({ state: 'detached' });
    if (await resume.isVisible()) await resume.click();
    await expect.poll(async () => (await sample()).corners.length).toBe(4);
  };
  const controls = async () => {
    await page.locator('#pause-button').click();
    await button('Controls & accessibility').click();
  };
  const closeControls = async () => {
    await button('Back to pause menu').click();
    await resume.click();
  };
  const centerPointer = () => page.mouse.move(840, 395);
  const position = async () => {
    const { frame, corners } = await sample();
    return { frame, x: (corners[0].x + corners[1].x) / 2 };
  };
  const measure = async (input: 'mouse' | 'keyboard') => {
    // Measure both inputs from the same minimap location, away from camera bounds.
    await page.locator('#minimap').click({ position: { x: 95, y: 75 } });
    await centerPointer();
    const frame = (await position()).frame;
    await expect.poll(async () => (await position()).frame).toBeGreaterThan(frame + 1);
    if (input === 'mouse') {
      const edgeX = (await page.locator('#battlefield').boundingBox())!.width - 3;
      await page.mouse.move(edgeX, 320);
    } else await page.keyboard.down('ArrowRight');

    const start = await position();
    const started = Date.now();
    await expect.poll(async () => (await position()).frame - start.frame).toBeGreaterThanOrEqual(7);
    const end = await position();
    const seconds = (Date.now() - started) / 1000;
    if (input === 'mouse') await centerPointer();
    else await page.keyboard.up('ArrowRight');
    return (end.x - start.x) / seconds;
  };

  await page.goto('/');
  await ready();
  await controls();
  await expect(mouse).toHaveValue('50');
  await expect(keyboard).toHaveValue('50');
  await mouse.fill('0');
  await keyboard.fill('100');
  await expect(mouse).toHaveValue('0');
  await expect(keyboard).toHaveValue('100');
  await closeControls();
  const slowMouse = await measure('mouse');
  const fastKeyboard = await measure('keyboard');

  await controls();
  await mouse.fill('100');
  await keyboard.fill('0');
  await expect(mouse).toHaveValue('100');
  await expect(keyboard).toHaveValue('0');
  await closeControls();
  const fastMouse = await measure('mouse');
  const slowKeyboard = await measure('keyboard');
  await info.attach('camera pan rates in minimap pixels per second', {
    body: JSON.stringify({ slowMouse, fastMouse, slowKeyboard, fastKeyboard }),
    contentType: 'application/json',
  });
  expect(slowMouse).toBeGreaterThan(1);
  expect(slowKeyboard).toBeGreaterThan(1);
  expect(fastMouse).toBeGreaterThan(slowMouse * 3);
  expect(fastKeyboard).toBeGreaterThan(slowKeyboard * 3);

  await page.reload();
  await ready();
  await controls();
  await expect(mouse).toHaveValue('100');
  await expect(keyboard).toHaveValue('0');
  await button('Reset defaults').click();
  await controls();
  await expect(mouse).toHaveValue('50');
  await expect(keyboard).toHaveValue('50');
});
