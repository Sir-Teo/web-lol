import { expect, test } from '@playwright/test';
import { writeFile } from 'node:fs/promises';
import type { BufferAttribute, LineLoop } from 'three';
import type { World } from '../src/simulation/world';

for (const scene of ['fixture', 'rift']) {
  test(`attack range caches terrain geometry in ${scene}`, async ({ page }, info) => {
    await page.goto(scene === 'fixture' ? '/?scene=fixture' : '/');
    await page.waitForFunction(() => (window as any).__GAME__?.ready);
    await page.locator('#loading').waitFor({ state: 'detached' });
    await page.evaluate(async () => {
      (window as any).__GAME__.setPaused(true);
      await new Promise(requestAnimationFrame);
      await new Promise(requestAnimationFrame);
    });
    const result = await page.evaluate((scene) => {
      const { world: w, view: v } = (window as any).__GAME__;
      v.rangeVisible = true;
      const render = () => v.render(w, 1, v.previousElapsed);
      render();
      const positions = v.range.geometry.attributes.position;
      const first = positions.version;
      const original = Array.from(positions.array);
      for (let i = 0; i < (scene === 'fixture' ? 120 : 8); i++) render();
      const stationary = positions.version - first;
      const frame = () => {
        render();
        const gl = v.renderer.getContext();
        const pixels = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
        gl.readPixels(
          0,
          0,
          gl.drawingBufferWidth,
          gl.drawingBufferHeight,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          pixels
        );
        return pixels;
      };
      const cachedFrame = frame();
      v.rangeGeometryAt = undefined;
      const rebuiltFrame = frame();
      const nonempty = cachedFrame.some((value, index) => index % 4 !== 3 && value > 0);
      const identical = cachedFrame.every((value, index) => value === rebuiltFrame[index]);
      let version = positions.version;
      w.hero.x += 100;
      render();
      const moved = positions.version - version;
      version = positions.version;
      w.hero.range += 75;
      render();
      const resized = positions.version - version;
      const changed = original.some((value, index) => value !== positions.array[index]);
      version = positions.version;
      v.rangeVisible = false;
      w.hero.x += 50;
      render();
      const hidden = positions.version - version;
      v.rangeVisible = true;
      render();
      const revealed = positions.version - version;
      return { stationary, identical, nonempty, moved, resized, changed, hidden, revealed };
    }, scene);
    expect(result).toEqual({
      stationary: 0,
      identical: true,
      nonempty: true,
      moved: 1,
      resized: 1,
      changed: true,
      hidden: 0,
      revealed: 1,
    });
    await writeFile(info.outputPath('range-geometry.json'), JSON.stringify(result, null, 2));
    await page.screenshot({ path: info.outputPath('attack-range.png') });
  });
}

test('attack ring cache tracks Leona Q without movement or a base range change', async ({ page }) => {
  await page.goto('/?scene=fixture&champion=leona');
  await page.waitForFunction(() => (window as any).__GAME__?.ready);
  await page.locator('#loading').waitFor({ state: 'detached' });
  const result = await page.evaluate(() => {
    const game = (
      window as Window & {
        __GAME__?: {
          setPaused(value: boolean): void;
          world: World;
          view: { rangeVisible: boolean; range: LineLoop; render: (w: World, a: number, t: number) => void };
        };
      }
    ).__GAME__;
    if (!game) throw new Error('Expected development range geometry');
    game.setPaused(true);
    const { world, view } = game;
    world.learnSpell('q');
    view.rangeVisible = true;
    const coords = view.range.geometry.getAttribute('position') as BufferAttribute;
    const measure = () => {
      view.render(world, 1, 0);
      return {
        position: { x: world.hero.x, y: world.hero.y },
        version: coords.version,
        radii: Array.from({ length: coords.count }, (_, i) =>
          Math.hypot(coords.getX(i), coords.getZ(i))
        ),
      };
    };
    const initial = measure();
    world.enqueue({ type: 'cast', unit: world.hero.id, ability: 'q', point: world.hero });
    world.step();
    const state = world.player.leonaQ;
    if (!state) throw new Error('Leona Q did not empower the next attack');
    const empowered = measure();
    const cached = measure();
    world.tick = state.endTick;
    const expired = measure();
    return { initial, empowered, cached, expired };
  });
  const { initial, empowered, cached, expired } = result;
  expect(empowered.position).toEqual(initial.position);
  expect(expired.position).toEqual(initial.position);
  expect(empowered.version).toBe(initial.version + 1);
  expect(cached).toEqual(empowered);
  expect(expired.version).toBe(empowered.version + 1);
  for (const [phase, radius] of [[initial, 1.25], [empowered, 1.75], [expired, 1.25]] as const) {
    expect(phase.radii).toHaveLength(96);
    for (const sample of phase.radii) expect(sample).toBeCloseTo(radius, 5);
  }
});
