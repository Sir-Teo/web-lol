import { expect, test } from '@playwright/test';
import { observeMinimapViewport } from './minimap-viewport';

type Point = { x: number; y: number };

function footprint(corners: Point[]) {
  return Math.hypot(corners[0].x - corners[1].x, corners[0].y - corners[1].y);
}

test('wheel zoom can be disabled without changing the existing view or minimap panning', async ({
  page,
}, info) => {
  const sample = await observeMinimapViewport(page);
  const btn = (name: string) => page.getByRole('button', { name, exact: true });
  const resume = btn('Return to the Rift');
  const setting = btn('Zoom camera on mouse wheel');
  const openSettings = async () => {
    await page.locator('#pause-button').click();
    await btn('Controls & accessibility').click();
  };
  const closeSettings = async () => {
    await btn('Back to pause menu').click();
    await resume.click();
  };
  const observations: { deltaY: number; corners: Point[] }[] = [];
  const load = async () => {
    await page.goto('/');
    await page.locator('#loading').waitFor({ state: 'detached' });
    if (await resume.isVisible()) await resume.click();
    await expect.poll(async () => (await sample()).corners.length).toBe(4);
  };
  const wheel = async (deltaY: number) => {
    await page.mouse.move(840, 395);
    const count = (await sample()).wheels.length;
    await page.mouse.wheel(0, deltaY);
    await expect
      .poll(async () => {
        const { frame, wheels } = await sample();
        return frame - (wheels[count]?.frame ?? frame);
      })
      .toBeGreaterThanOrEqual(2);
    const draw = await sample();
    expect(draw.wheels[count]).toMatchObject({ deltaY, prevented: true });
    observations.push({ deltaY, corners: draw.corners });
    return draw.corners;
  };

  await load();
  const starting = footprint((await sample()).corners);
  const zoomedOut = await wheel(600);
  expect(footprint(zoomedOut)).toBeGreaterThan(starting * 1.15);
  await openSettings();
  await expect(setting).toHaveAttribute('aria-pressed', 'true', { timeout: 5000 });
  await setting.click();
  await closeSettings();
  expect(await wheel(-600)).toEqual(zoomedOut);
  expect(await wheel(600)).toEqual(zoomedOut);

  await load();
  await openSettings();
  await expect(setting).toHaveAttribute('aria-pressed', 'false');
  await closeSettings();
  const before = (await sample()).corners;
  expect(await wheel(600)).toEqual(before);
  await page.locator('#minimap').click({ position: { x: 95, y: 75 } });
  await expect.poll(async () => (await sample()).corners).not.toEqual(before);
  const panned = (await sample()).corners;
  expect(await wheel(-600)).toEqual(panned);

  await openSettings();
  await setting.click();
  await closeSettings();
  expect(footprint(await wheel(-600))).toBeLessThan(footprint(panned) * 0.85);
  await info.attach('wheel zoom footprint', {
    body: JSON.stringify({ starting, zoomedOut, before, panned, observations }),
    contentType: 'application/json',
  });
});
