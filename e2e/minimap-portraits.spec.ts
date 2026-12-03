import { expect, test } from '@playwright/test';
import type { World } from '../src/simulation/world';

test.use({ deviceScaleFactor: 2 });

type MapDraw =
  { kind: 'portrait'; name: string; x: number; y: number; width: number } | { kind: 'timer' };
type Fixture = typeof window & {
  minimapDraws: MapDraw[];
  __GAME__: {
    world: World;
    setPaused: (paused: boolean) => void;
    repaint: () => void;
    hud: { scoreboard: (show: boolean) => void };
  };
};

test('the minimap draws visible champion portraits below camp countdowns, without fog leaks', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const state = window as Fixture;
    state.minimapDraws = [];
    const ctx = CanvasRenderingContext2D.prototype;
    ctx.fillRect = new Proxy(ctx.fillRect, {
      apply(target, context: CanvasRenderingContext2D, args) {
        if (context.canvas.id === 'minimap' && args[2] === context.canvas.width)
          state.minimapDraws = [];
        return Reflect.apply(target, context, args);
      },
    });
    ctx.drawImage = new Proxy(ctx.drawImage, {
      apply(target, context: CanvasRenderingContext2D, args) {
        const [image, left, top, width, height] = args;
        if (context.canvas.id === 'minimap' && image instanceof HTMLImageElement) {
          state.minimapDraws.push({
            kind: 'portrait',
            name: new URL(image.src).pathname.split('/').pop()!,
            x: left + width / 2,
            y: top + height / 2,
            width,
          });
        }
        return Reflect.apply(target, context, args);
      },
    });
    ctx.fillText = new Proxy(ctx.fillText, {
      apply(target, context: CanvasRenderingContext2D, args) {
        if (context.canvas.id === 'minimap') state.minimapDraws.push({ kind: 'timer' });
        return Reflect.apply(target, context, args);
      },
    });
  });
  await page.goto('/');
  await page.locator('#loading').waitFor({ state: 'detached' });
  const { player, enemy } = await page.evaluate(() => {
    const { world, setPaused } = (window as Fixture).__GAME__;
    setPaused(true);
    const enemy = world.units.find((unit) => unit.kind === 'champion' && unit.team === 'red')!;
    if (world.visible(enemy)) throw new Error('Expected the enemy outside allied vision');
    const toCanvas = ({ x, y }: { x: number; y: number }) => ({
      x: (x / (2 * world.battlefield.half) + 0.5) * 256,
      y: (y / (2 * world.battlefield.half) + 0.5) * 256,
    });
    return {
      player: { name: `${world.hero.champion}.png`, ...toCanvas(world.hero) },
      enemy: { id: enemy.id, name: `${enemy.champion}.png`, ...toCanvas(enemy) },
    };
  });
  const draws = () => page.evaluate(() => (window as Fixture).minimapDraws);
  const names = async () =>
    (await draws()).flatMap((draw) => (draw.kind === 'portrait' ? [draw.name] : []));
  await expect.poll(names).toEqual([player.name]);

  await page.evaluate((id) => {
    const { world, repaint } = (window as Fixture).__GAME__;
    const { x, y } = world.unit(id)!;
    world.reveal = { point: { x, y }, endTick: world.tick + 120 };
    world.tick++;
    repaint();
  }, enemy.id);
  await expect.poll(names).toEqual([enemy.name, player.name]);

  await page.evaluate(() => {
    const { hud, repaint } = (window as Fixture).__GAME__;
    hud.scoreboard(true);
    repaint();
  });
  await expect(page.locator('.scoreboard')).toBeVisible();
  await expect.poll(async () => (await draws()).at(-1)?.kind).toBe('timer');
  const frame = await draws();
  const portraits = frame.filter((draw) => draw.kind === 'portrait');
  expect(frame.slice(0, 2)).toEqual(portraits);
  for (const [draw, expected] of [
    [portraits[0], enemy],
    [portraits[1], player],
  ] as const) {
    expect(draw.x).toBeCloseTo(expected.x);
    expect(draw.y).toBeCloseTo(expected.y);
    expect(draw.width).toBeGreaterThan(10);
  }
  expect(portraits[1].width).toBeGreaterThan(portraits[0].width);
  await page.evaluate(() => {
    const { world, hud, repaint } = (window as Fixture).__GAME__;
    hud.scoreboard(false);
    world.reveal = null;
    world.tick++;
    repaint();
  });
  await expect.poll(names).toEqual([player.name]);
});
