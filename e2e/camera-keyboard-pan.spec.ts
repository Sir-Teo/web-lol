import { expect, test } from '@playwright/test';
import { observeMinimapViewport } from './minimap-viewport';

test('held camera keys scroll in four directions, stop on release and respect camera lock', async ({
  page,
}, info) => {
  const sample = await observeMinimapViewport(page);
  const resume = page.getByRole('button', { name: 'Return to the Rift', exact: true });
  const lock = page.getByRole('button', { name: 'Toggle camera lock', exact: true });
  const observations: { key: string; axis: 'x' | 'y'; displacement: number }[] = [];
  const coordinate = async (axis: 'x' | 'y') => {
    const { corners } = await sample();
    return corners.reduce((sum, point) => sum + point[axis], 0) / corners.length;
  };
  const afterFrames = async (count: number) => {
    const { frame } = await sample();
    await expect.poll(async () => (await sample()).frame).toBeGreaterThanOrEqual(frame + count);
    return (await sample()).corners;
  };
  const staysStill = async () => {
    const settled = await afterFrames(2);
    expect(await afterFrames(3)).toEqual(settled);
  };
  const pan = async (key: string, axis: 'x' | 'y', direction: number, shiftOnRelease = false) => {
    const start = await coordinate(axis);
    await page.keyboard.down(key);
    await expect.poll(async () => ((await coordinate(axis)) - start) * direction).toBeGreaterThan(3);
    observations.push({ key, axis, displacement: (await coordinate(axis)) - start });
    if (shiftOnRelease) await page.keyboard.down('Shift');
    await page.keyboard.up(key);
    await staysStill();
    if (shiftOnRelease) await page.keyboard.up('Shift');
  };

  const startInOpenView = async () => {
    await page.goto('/');
    await page.locator('#loading').waitFor({ state: 'detached' });
    if (await resume.isVisible()) await resume.click();
    await expect.poll(async () => (await sample()).corners.length).toBe(4);
    await page.locator('#minimap').click({ position: { x: 95, y: 75 } });
    await page.mouse.move(840, 395);
    await afterFrames(2);
  };
  await startInOpenView();
  await pan('ArrowRight', 'x', 1);
  await pan('ArrowLeft', 'x', -1);
  await pan('ArrowUp', 'y', -1);
  await pan('ArrowDown', 'y', 1);

  await lock.click();
  await expect(lock).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.down('ArrowRight');
  await staysStill();
  await page.keyboard.up('ArrowRight');
  await lock.click();
  await expect(lock).toHaveAttribute('aria-pressed', 'false');

  const start = await coordinate('x');
  await page.keyboard.down('ArrowRight');
  await expect.poll(() => coordinate('x')).toBeGreaterThan(start + 3);
  await page.keyboard.press('Escape');
  await resume.click();
  await staysStill();
  await page.keyboard.up('ArrowRight');

  await page.locator('#pause-button').click();
  await page.getByRole('button', { name: 'Controls & accessibility' }).click();
  const bind = page.getByRole('button', { name: 'Rebind Scroll camera right' });
  await expect(bind).toHaveText('RIGHT ARROW');
  await bind.click();
  await page.keyboard.press('9');
  await expect(bind).toHaveText('9');
  await startInOpenView();
  await page.keyboard.down('ArrowRight');
  await staysStill();
  await page.keyboard.up('ArrowRight');
  await pan('Digit9', 'x', 1, true);

  await info.attach('camera scroll displacements', {
    body: JSON.stringify(observations),
    contentType: 'application/json',
  });
});
