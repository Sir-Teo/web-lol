import { expect, test } from '@playwright/test';
import { observeMinimapViewport } from './minimap-viewport';

test('smooth camera eases into panning without changing top speed or coasting', async ({
  page,
}, info) => {
  const sample = await observeMinimapViewport(page);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const setting = button('Enable smooth camera');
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
  const freezeClock = async () => {
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  };
  const centerPointer = () => page.mouse.move(840, 395);
  const position = async () => {
    const { corners, timeMs } = await sample();
    return { x: (corners[0].x + corners[1].x) / 2, timeMs };
  };
  const now = () => page.evaluate(() => performance.now());
  const panRate = (start: { x: number; timeMs: number }, end: typeof start) => {
    const elapsed = end.timeMs - start.timeMs;
    if (elapsed <= 0) throw new Error('Expected a new minimap footprint');
    return ((end.x - start.x) * 1000) / elapsed;
  };
  const nextDraw = async () => {
    const previous = await position();
    for (let frame = 0; frame < 8; frame++) {
      await page.clock.runFor(16);
      const current = await position();
      if (current.timeMs > previous.timeMs) return current;
    }
    throw new Error('Expected the minimap to redraw');
  };
  const measure = async (input: 'mouse' | 'keyboard') => {
    const minimap = await page.locator('#minimap').boundingBox();
    if (!minimap) throw new Error('Expected the minimap to be visible');
    await page.mouse.click(minimap.x + 95, minimap.y + 75);
    await centerPointer();
    await page.clock.runFor(160);
    const origin = (await position()).x;

    const start = () =>
      input === 'mouse' ? page.mouse.move(1437, 320) : page.keyboard.down('ArrowRight');
    const stop = () => (input === 'mouse' ? centerPointer() : page.keyboard.up('ArrowRight'));
    const started = await now();
    await start();
    await page.clock.runFor(144);
    const startup = panRate({ x: origin, timeMs: started }, await position());
    await page.clock.runFor(320);
    const beforeCruise = await position();
    await page.clock.runFor(144);
    const cruise = panRate(beforeCruise, await position());
    // Release just after a draw so even short coasting changes the next footprint.
    const atRelease = await nextDraw();
    await stop();
    await page.clock.runFor(144);
    expect((await position()).x).toBe(atRelease.x);

    const restarted = await now();
    await start();
    await page.clock.runFor(144);
    const restart = panRate({ x: atRelease.x, timeMs: restarted }, await position());
    await stop();
    return { origin, startup, cruise, restart };
  };

  await page.clock.install();
  await page.goto('/');
  await ready();
  await controls();
  await expect(setting).toHaveAttribute('aria-pressed', 'false');
  await closeControls();
  await freezeClock();
  const sharp = { keyboard: await measure('keyboard'), mouse: await measure('mouse') };
  await page.clock.resume();

  await controls();
  await setting.click();
  await expect(setting).toHaveAttribute('aria-pressed', 'true');
  await closeControls();
  await freezeClock();
  const smooth = { keyboard: await measure('keyboard'), mouse: await measure('mouse') };
  await page.clock.resume();
  await info.attach('camera pan rates in minimap pixels per second', {
    body: JSON.stringify({ sharp, smooth }),
    contentType: 'application/json',
  });
  for (const input of ['mouse', 'keyboard'] as const) {
    expect(smooth[input].origin).toBe(sharp[input].origin);
    expect(sharp[input].startup).toBeGreaterThan(15);
    expect(smooth[input].startup).toBeGreaterThan(1);
    expect(smooth[input].startup).toBeLessThan(sharp[input].startup * 0.65);
    expect(smooth[input].cruise).toBeGreaterThan(sharp[input].cruise * 0.9);
    expect(smooth[input].cruise).toBeLessThan(sharp[input].cruise * 1.1);
    expect(smooth[input].restart).toBeLessThan(sharp[input].restart * 0.65);
  }

  await page.reload();
  await ready();
  await controls();
  await expect(setting).toHaveAttribute('aria-pressed', 'true');
});
