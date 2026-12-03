import { expect, test } from '@playwright/test';
import type { PerspectiveCamera } from 'three';
import type { World } from '../src/simulation/world';

type GameProbe = Window & {
  __GAME__: { world: World; setPaused: (paused: boolean) => void; repaint: () => void };
};
type InspectorProbe = Window & { __MAP__: { camera: PerspectiveCamera } };

test('minimap structure silhouettes read distinctly and honor remembered destruction', async ({
  browser,
  baseURL,
}, info) => {
  const page = await browser.newPage({
    baseURL,
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 2,
  });
  try {
    await page.goto('/');
    await page.locator('#loading').waitFor({ state: 'detached' });
    const setup = await page.evaluate(() => {
      const { world, setPaused, repaint } = (window as GameProbe).__GAME__;
      setPaused(true);
      const redStructure = (kind: 'turret' | 'inhibitor' | 'nexus') => {
        const unit = world.units.find(
          (unit) =>
            unit.team === 'red' &&
            unit.kind === kind &&
            (kind === 'nexus' ||
              (unit.structure?.lane === 'mid' &&
                (kind === 'inhibitor' || unit.structure.role === 'outer-turret')))
        );
        if (!unit) throw new Error(`Missing red ${kind} in Rift fixture`);
        return unit;
      };
      const turret = redStructure('turret');
      const inhibitor = redStructure('inhibitor');
      const nexus = redStructure('nexus');
      repaint();
      return { turret: turret.id, inhibitor: inhibitor.id, nexus: nexus.id };
    });
    const redInk = (samples: [id: number, x: number, y: number][]) =>
      page.evaluate((samples) => {
        const { world } = (window as GameProbe).__GAME__;
        const canvas = document.querySelector<HTMLCanvasElement>('#minimap')!;
        const context = canvas.getContext('2d')!;
        return samples.map(([id, dx, dy]) => {
          const unit = world.unit(id)!;
          const at = (point: number, offset: number) =>
            Math.floor((point / (2 * world.battlefield.half) + 0.5 + offset / 256) * canvas.width);
          const [red, green, blue] = context.getImageData(
            at(unit.x, dx),
            at(unit.y, dy),
            1,
            1
          ).data;
          return red === 238 && green === 123 && blue === 129;
        });
      }, samples);
    // Sample the turret's notch and shoulder, the inhibitor's tip and taper,
    // and the wider Nexus. The old radius-four dots cannot pass this pattern.
    await expect
      .poll(() =>
        redInk([
          [setup.turret, 0, -3],
          [setup.turret, 2.8, -3],
          [setup.inhibitor, 0, -3],
          [setup.inhibitor, 2.7, -3],
          [setup.nexus, 4.7, 0],
        ])
      )
      .toEqual([false, true, true, false, true]);
    await page
      .locator('#minimap')
      .screenshot({ path: info.outputPath('structure-silhouettes.png') });

    await page.evaluate((id) => {
      const { world, repaint } = (window as GameProbe).__GAME__;
      const unit = world.unit(id)!;
      if (!world.alive(unit) || world.visible(unit) || !unit.structureKnowledge)
        throw new Error('Expected a living inhibitor outside player vision');
      // The inhibitor has respawned, but the team still remembers it destroyed.
      unit.structureKnowledge.blue = world.tick;
      repaint();
    }, setup.inhibitor);
    await expect.poll(() => redInk([[setup.inhibitor, 0, 0]])).toEqual([false]);
    await page.evaluate((id) => {
      const { world, repaint } = (window as GameProbe).__GAME__;
      const { x, y } = world.unit(id)!;
      world.reveal = { point: { x, y }, endTick: world.tick + 120 };
      world.tick++;
      repaint();
    }, setup.inhibitor);
    await expect.poll(() => redInk([[setup.inhibitor, 0, 0]])).toEqual([true]);
  } finally {
    await page.close();
  }
});

test('the terrain camera supports scoped keyboard navigation and a compact Overview reset', async ({
  page,
}, info) => {
  await page.goto('/map.html');
  await page.locator('#status').waitFor({ state: 'hidden' });
  const nav = page.getByRole('navigation', { name: 'Map viewpoints' });
  const overview = nav.getByRole('button', { name: 'Overview', exact: true });
  const canvas = page.getByLabel('Rift terrain camera', { exact: true });
  const pose = () =>
    page.evaluate(() => {
      const { camera } = (window as InspectorProbe).__MAP__;
      return {
        position: camera.position.toArray(),
        rotation: camera.quaternion.toArray(),
        distance: camera.position.length(),
      };
    });

  await nav.locator('button, a').last().focus();
  const initial = await pose();
  await page.keyboard.press('ArrowRight');
  expect(await pose()).toEqual(initial);
  await page.keyboard.press('Tab');
  await expect(canvas).toBeFocused();
  await expect(canvas).toHaveAccessibleDescription(/arrows to pan.*Home for Overview/);
  await expect(canvas).toHaveCSS('outline-style', 'solid');

  await page.keyboard.press('ArrowRight');
  await expect(overview).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(async () => (await pose()).position[0]).toBeGreaterThan(initial.position[0]);
  await page.keyboard.press('Shift+ArrowLeft');
  await expect.poll(async () => (await pose()).rotation[1]).not.toBeCloseTo(initial.rotation[1], 3);
  await page.keyboard.press('Home');
  await expect(overview).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => (await pose()).distance).toBeCloseTo(initial.distance);
  await page.keyboard.press('=');
  await expect.poll(async () => (await pose()).distance).toBeLessThan(initial.distance - 10);
  const zoomed = await pose();
  await page.keyboard.press('-');
  await expect.poll(async () => (await pose()).distance).toBeGreaterThan(zoomed.distance + 10);

  await page.setViewportSize({ width: 360, height: 350 });
  await page.keyboard.press('Home');
  await expect(overview).toHaveAttribute('aria-pressed', 'true');
  await expect(canvas).toBeFocused();
  await expect(page.getByText('Keyboard: arrows to pan', { exact: false })).toBeInViewport({
    ratio: 1,
  });
  await page.screenshot({ path: info.outputPath('compact-keyboard-overview.png') });
});
