import { expect, test, type Page } from '@playwright/test';
import { readFile, writeFile } from 'node:fs/promises';
import layout from '../public/assets/maps/rift-layout.json' with { type: 'json' };
import gromps from '../src/content/rift-gromp-camps.json' with { type: 'json' };
import scuttlers from '../src/content/scuttler.json' with { type: 'json' };
import type { Vec2 } from '../src/simulation/math';
import type { World } from '../src/simulation/world';

test.use({ deviceScaleFactor: 2 });

type CampTimerWindow = typeof window & { campTimers: ({ text: string } & Vec2)[] };
type GameWindow = typeof window & {
  __GAME__: {
    world: World;
    repaint: () => void;
    setPaused: (paused: boolean) => void;
    hud: { scoreboard: (show: boolean) => void };
  };
};

function minimapPoint({ x, y }: Vec2): Vec2 {
  return { x: x / (2 * layout.half) + 0.5, y: y / (2 * layout.half) + 0.5 };
}

async function observeCampTimers(page: Page) {
  await page.addInitScript(() => {
    const readout = window as CampTimerWindow;
    const { fillRect, fillText } = CanvasRenderingContext2D.prototype;
    CanvasRenderingContext2D.prototype.fillRect = function (x, y, width, height) {
      if (
        this.canvas.id === 'minimap' &&
        width === this.canvas.width &&
        height === this.canvas.height
      )
        readout.campTimers = [];
      fillRect.call(this, x, y, width, height);
    };
    CanvasRenderingContext2D.prototype.fillText = function (text, x, y, maxWidth) {
      if (this.canvas.id === 'minimap') {
        const point = this.getTransform().transformPoint({ x, y });
        readout.campTimers.push({
          text,
          x: point.x / this.canvas.width,
          y: point.y / this.canvas.height,
        });
      }
      if (maxWidth === undefined) fillText.call(this, text, x, y);
      else fillText.call(this, text, x, y, maxWidth);
    };
  });
  return (anchors?: Vec2[]) =>
    page.evaluate(
      (points) =>
        (window as CampTimerWindow).campTimers
          .filter(
            ({ x, y }) =>
              !points || points.some((p) => Math.abs(x - p.x) + Math.abs(y - p.y) < 1e-5)
          )
          .map(({ text }) => text),
      anchors?.map(minimapPoint)
    );
}

test('known camp timers switch between held scoreboard and persistent text mode', async ({
  page,
}) => {
  const timers = await observeCampTimers(page);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const canvas = page.locator('#battlefield');
  const visible = button('Show Neutral Camps');
  const advanced = button('Enable All Camp Timers');
  const controls = button('Controls & accessibility');
  const resume = button('Return to the Rift');
  const open = async () => {
    await page.locator('#pause-button').click();
    await controls.click();
  };
  const ready = () => page.locator('#loading').waitFor({ state: 'detached' });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('/');
  await ready();
  await expect.poll(timers).toEqual([]);
  await canvas.focus();
  await page.keyboard.down('Tab');
  await expect(page.locator('.scoreboard')).toBeVisible();
  await expect.poll(timers).toHaveLength(14);
  const river = scuttlers.camps.map((camp) => camp.point);
  expect(await timers(river)).toEqual(['2m+', '2m+']);
  await page.keyboard.up('Tab');
  await expect.poll(timers).toEqual([]);

  await open();
  await expect(visible).toHaveAttribute('aria-pressed', 'true');
  await expect(advanced).toHaveAttribute('aria-pressed', 'false');
  await advanced.click();
  await expect.poll(timers).toHaveLength(14);
  await visible.click();
  await expect.poll(timers).toEqual([]);
  await expect(advanced).toHaveAttribute('aria-pressed', 'true');

  await page.reload();
  await ready();
  await controls.click();
  await expect(visible).toHaveAttribute('aria-pressed', 'false');
  await expect(advanced).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(timers).toEqual([]);
  await visible.click();
  await expect.poll(timers).toHaveLength(14);
  await button('Reset defaults').click();
  await expect(advanced).toBeHidden();
  await expect.poll(timers).toEqual([]);
  await open();
  await expect(visible).toHaveAttribute('aria-pressed', 'true');
  await expect(advanced).toHaveAttribute('aria-pressed', 'false');
  await button('Back to pause menu').click();
  await resume.click();
  expect(errors).toEqual([]);
});

test('both epic pits show basic-mode timers, with one top-pit countdown at a time', async ({
  page,
}) => {
  const timers = await observeCampTimers(page);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const ready = () => page.locator('#loading').waitFor({ state: 'detached' });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('/');
  await ready();
  await expect.poll(timers).toEqual([]);
  await page.locator('#pause-button').click();
  await button('New match').click();
  await Promise.all([page.waitForEvent('load'), button('Start 5v5 match').click()]);
  await ready();
  await expect(button('Return to the Rift')).toBeVisible();
  await expect.poll(timers).toEqual(['2m+', '2m+']);
  const top = () =>
    page.evaluate(() =>
      (window as CampTimerWindow).campTimers.filter(({ y }) => y < 0.5).map(({ text }) => text)
    );
  expect(await top()).toEqual(['2m+']);
  await button('Return to the Rift').click();

  const canvas = page.locator('#battlefield');
  await canvas.focus();
  await page.keyboard.down('Tab');
  await expect(page.locator('.scoreboard')).toBeVisible();
  await expect.poll(timers).toHaveLength(16);
  await page.keyboard.up('Tab');
  await expect(page.locator('.scoreboard')).toBeHidden();
  await expect.poll(timers).toEqual(['2m+', '2m+']);
  await page.locator('#pause-button').click();
  await button('Controls & accessibility').click();
  await expect(button('Enable All Camp Timers')).toHaveAttribute('aria-pressed', 'false');
  await button('Show Neutral Camps').click();
  await expect.poll(timers).toEqual([]);
  await button('Show Neutral Camps').click();
  await expect.poll(timers).toEqual(['2m+', '2m+']);

  const clock = (seconds: number) =>
    page.evaluate(async (time) => {
      const { world, repaint } = (window as GameWindow).__GAME__;
      const { TICK_RATE } = await import('/src/content/rules.ts');
      world.tick = time * TICK_RATE;
      repaint();
    }, seconds);
  for (const [seconds, labels] of [
    [479, ['0:01']],
    [480, []],
    [884, []],
    [885, ['0:15']],
    [899, ['0:01']],
    [900, []],
    [1184, []],
    [1185, ['0:15']],
    [1200, []],
  ] as const) {
    await clock(seconds);
    await expect.poll(top).toEqual(labels);
  }
  expect(errors).toEqual([]);
});

test('only the single public river cue survives Scuttler emergence', async ({ page }, info) => {
  const timers = await observeCampTimers(page);
  await page.goto('/');
  await page.locator('#loading').waitFor({ state: 'detached' });
  const { tickRate, firstReady, lead } = await page.evaluate(async () => {
    const [{ TICK_RATE }, { SCUTTLER_POLICY }] = await Promise.all([
      import('/src/content/rules.ts'),
      import('/src/content/scuttler-policy.ts'),
    ]);
    return {
      tickRate: TICK_RATE,
      firstReady: SCUTTLER_POLICY.firstReadyTick,
      lead: SCUTTLER_POLICY.leadupTicks,
    };
  });
  const bases = scuttlers.camps.map((camp) => camp.point);
  const riverHourglasses = () =>
    page.locator('#minimap').evaluate((canvas: HTMLCanvasElement, anchors) => {
      const ctx = canvas.getContext('2d')!;
      return anchors.map(({ x, y }) => {
        const pixels = ctx.getImageData(
          Math.floor(x * canvas.width) - 3,
          Math.floor(y * canvas.height) - 4,
          7,
          9
        ).data;
        return (
          [0xa9b5b7, 0xf4dc88].find((color) => {
            for (let i = 0; i < pixels.length; i += 4)
              if (((pixels[i] << 16) | (pixels[i + 1] << 8) | pixels[i + 2]) === color) return true;
            return false;
          }) ?? null
        );
      });
    }, bases.map(minimapPoint));
  const moveClock = (tick: number) =>
    page.evaluate((tick) => {
      const { world, repaint } = (window as GameWindow).__GAME__;
      world.tick = tick;
      repaint();
    }, tick);
  await page.evaluate(() => (window as GameWindow).__GAME__.setPaused(true));
  await moveClock(firstReady - 30 * tickRate - 1);
  await expect.poll(riverHourglasses).toEqual([null, null]);
  await moveClock(firstReady - 30 * tickRate);
  await expect.poll(riverHourglasses).toEqual([0xa9b5b7, 0xa9b5b7]);
  await moveClock(firstReady - 10 * tickRate);
  await expect.poll(riverHourglasses).toEqual([0xf4dc88, 0xf4dc88]);
  const countdowns = () => timers(bases);
  await expect.poll(countdowns).toEqual([]);

  const { side, readyTick } = await page.evaluate(
    ({ firstReady, lead }) => {
      const { world: w, repaint, hud } = (window as GameWindow).__GAME__;
      for (const unit of w.units) unit.ai = false;
      w.tick = firstReady - lead - 1;
      w.step(lead + 1);
      const enemy = w.units.find((unit) => unit.kind === 'champion' && unit.team === 'red')!;
      const state = w.scuttlers!;
      for (const id of [state.unitIds.dragon!, state.unitIds.baron!])
        w.damage(enemy, w.unit(id)!, 99_999, 'true', 'ability');
      hud.scoreboard(true);
      repaint();
      return state.pending!;
    },
    { firstReady, lead }
  );
  const river = page.getByRole('region', { name: 'River objectives' });
  await expect(river).toHaveText('Scout the river for Scuttlers.');
  await moveClock(readyTick - 30 * tickRate - 1);
  await expect.poll(countdowns).toEqual([]);
  await moveClock(readyTick - 30 * tickRate);
  const name = side === 'baron' ? 'Top river' : 'Bottom river';
  await expect(river).toHaveText(`${name}: Scuttler in 0:30`);
  const anchor = scuttlers.camps.find((camp) => camp.id === `${side}-scuttler`)!;
  await expect.poll(countdowns).toEqual(['0:30']);
  expect(await timers([anchor.point])).toEqual(['0:30']);
  await page.locator('#minimap').screenshot({ path: info.outputPath('river-countdown.png') });
  const scoreboard = (show: boolean) =>
    page.evaluate((open) => {
      const { hud, repaint } = (window as GameWindow).__GAME__;
      hud.scoreboard(open);
      repaint();
    }, show);
  await scoreboard(false);
  await expect.poll(countdowns).toEqual([]);
  await expect
    .poll(riverHourglasses)
    .toEqual(scuttlers.camps.map((camp) => (camp.id === anchor.id ? 0xa9b5b7 : null)));
  await scoreboard(true);

  await page.evaluate(
    ({ readyTick, lead }) => {
      const { world, repaint } = (window as GameWindow).__GAME__;
      world.tick = readyTick - lead - 1;
      world.step(lead);
      repaint();
    },
    { readyTick, lead }
  );
  await expect(river).toHaveText(`${name}: Scuttler in 0:01`);
  await expect.poll(countdowns).toEqual(['0:01']);
  await page.evaluate(() => {
    const { world, repaint } = (window as GameWindow).__GAME__;
    world.step();
    repaint();
  });
  await expect.poll(countdowns).toEqual([]);
  await expect(river).toHaveText('Scout the river for Scuttlers.');
});

test('a witnessed clear shows the timer immediately and retains it on reload', async ({
  page,
}, info) => {
  const labels = await observeCampTimers(page);
  const gromp = gromps.camps.find((camp) => camp.id === 'order-gromp')!;
  const timers = () => labels([gromp.point]);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const ready = () => page.locator('#loading').waitFor({ state: 'detached' });
  const resume = button('Return to the Rift');
  const pause = () => page.locator('#pause-button').click();
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('/');
  await ready();
  const fixture = process.env.RIFT_CAMP_CLEAR_MATCH;
  const checkpoint = fixture
    ? await readFile(fixture, 'utf8')
    : await page.evaluate(async () => {
        const { world } = (window as GameWindow).__GAME__;
        const { equipSummoners } = await import('/src/simulation/smite.ts');
        const { TICK_RATE } = await import('/src/content/rules.ts');
        const PracticeWorld = world.constructor as typeof World;
        const match = new PracticeWorld(true, world.battlefield, 'ashe');
        equipSummoners(match.player, { d: 'flash', f: 'smite' });
        match.step(80 * TICK_RATE);
        const camp = match.jungleCamps.find((entry) => entry.id === 'order-gromp');
        const gromp = match.unit(camp?.unitIds[0] ?? 0);
        if (!gromp || !match.vulnerable(gromp)) throw new Error('Expected the Order Gromp');
        const pos = { x: gromp.x, y: gromp.y };
        Object.assign(match.hero, pos, { previous: { ...pos } });
        gromp.hp = 500;
        match.enqueue({
          type: 'cast',
          unit: match.hero.id,
          ability: 'f',
          point: pos,
          targetId: gromp.id,
        });
        const saved = match.snapshot();
        PracticeWorld.fromSnapshot(saved, world.battlefield);
        return saved;
      });
  if (!fixture) await writeFile(info.outputPath('witnessed-camp-before-smite.json'), checkpoint);

  await pause();
  await button('Controls & accessibility').click();
  await button('Enable All Camp Timers').click();
  await button('Back to pause menu').click();
  await button('Match files').click();
  await page.getByLabel('Match file', { exact: true }).setInputFiles({
    name: 'witnessed-camp-before-smite.json',
    mimeType: 'application/json',
    buffer: Buffer.from(checkpoint),
  });
  const load = button('Load this match');
  await expect(page.getByRole('dialog').getByRole('status')).toContainText('Match in progress');
  await Promise.all([page.waitForEvent('load', { timeout: 15_000 }), load.click()]);
  await ready();
  await expect(resume).toBeVisible();
  await expect.poll(timers).toEqual([]);
  await resume.click();
  await expect(page.locator('#cs')).toHaveText('4');
  await expect.poll(timers).toEqual(['2m+']);

  await pause();
  await button('Save match').click();
  await expect(page.locator('#toast')).toHaveText('Match saved on this browser.');
  await page.reload();
  await ready();
  await expect(resume).toBeVisible();
  await expect.poll(timers).toEqual(['2m+']);
  expect(errors).toEqual([]);
});
