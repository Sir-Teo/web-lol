import { expect, test, type Page } from '@playwright/test';
import type { BufferGeometry, Group } from 'three';
import type { ReplayRecorder } from '../src/replay/match-replay';
import type { Vec2 } from '../src/simulation/math';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const ready = (page: Page) => page.locator('#loading').waitFor({ state: 'detached' });
const toggle = (page: Page) => button(page, 'Enable Line Missile display');

async function openControls(page: Page) {
  await page.locator('#pause-button').click();
  await button(page, 'Controls & accessibility').click();
}

async function resumeFromControls(page: Page) {
  await button(page, 'Back to pause menu').click();
  await button(page, 'Return to the Rift').click();
}

async function startLux(page: Page) {
  await page.goto('/');
  await ready(page);
  await page.locator('#pause-button').click();
  await button(page, 'New match').click();
  await page
    .getByRole('group', { name: 'Choose your champion' })
    .getByRole('button', {
      name: 'Lux',
      exact: true,
    })
    .click();
  await Promise.all([page.waitForEvent('load'), button(page, 'Start practice').click()]);
  await ready(page);
  await button(page, 'Return to the Rift').click();
}

type DrawObserver = Window & { indicatorLineStrips: Set<number> };

test('switching a missile to radius-only still lets a normal cast confirm on click', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const counts = new Set<number>();
    (window as DrawObserver).indicatorLineStrips = counts;
    const proto = WebGL2RenderingContext.prototype;
    const drawArrays = proto.drawArrays;
    proto.drawArrays = function (mode, first, count) {
      if (
        mode === this.LINE_STRIP &&
        this.canvas instanceof HTMLCanvasElement &&
        this.canvas.id === 'battlefield'
      )
        counts.add(count);
      drawArrays.call(this, mode, first, count);
    };
  });
  const counts = () => page.evaluate(() => [...(window as DrawObserver).indicatorLineStrips]);
  const clearCounts = () =>
    page.evaluate(() => (window as DrawObserver).indicatorLineStrips.clear());
  const aim = page.locator('#battlefield');
  const cooldown = page.locator('[data-ability="q"] .cooldown-text');

  await startLux(page);
  await button(page, 'Upgrade Light Binding').click();
  await page.mouse.move(840, 395);
  expect(await counts()).not.toContain(5);
  await page.keyboard.down('q');
  await expect(aim).toHaveClass(/aiming/);
  await expect.poll(counts).toContain(5);
  await page.keyboard.press('Escape');
  await page.keyboard.up('q');
  await expect(cooldown).toBeEmpty();

  await openControls(page);
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'true');
  await toggle(page).click();
  await page.locator('[data-setting-cast="normal"]').click();
  await resumeFromControls(page);
  await clearCounts();
  await page.mouse.move(840, 395);
  await page.keyboard.press('q');
  await expect(aim).toHaveClass(/aiming/);
  await expect.poll(counts).toContain(33);
  expect(await counts()).not.toContain(5);
  await expect(cooldown).toBeEmpty();
  await page.mouse.click(840, 395);
  await expect(aim).not.toHaveClass(/aiming/);
  await expect(cooldown).toHaveText(/^\d+$/);

  await page.reload();
  await ready(page);
  const resume = button(page, 'Return to the Rift');
  if (await resume.isVisible()) await resume.click();
  await openControls(page);
  await expect(toggle(page)).toHaveAttribute('aria-pressed', 'false');
  await toggle(page).click();
  await resumeFromControls(page);
  await clearCounts();
  await page.mouse.move(840, 395);
  await page.keyboard.press('q');
  await expect.poll(counts).toContain(5);
  await page.keyboard.press('Escape');
});

type AimFixture = Window & {
  __GAME__?: {
    view: {
      aim: Group;
      aimLine: { geometry: BufferGeometry };
      aimPoint: Vec2 | null;
      worldPoint(x: number, y: number): Vec2 | null;
    };
    recorder: Pick<ReplayRecorder, 'exportLog'>;
    world: { hero: Vec2 };
  };
};

test(
  'radius-only missile geometry stays centered while a ground spell still follows the cursor',
  { tag: '@dev-fixture' },
  async ({ page }) => {
    const guide = () =>
      page.evaluate(() => {
        const game = (window as AimFixture).__GAME__;
        if (!game) throw new Error('Expected development aim geometry');
        const { aim, aimLine, aimPoint } = game.view;
        const points = aimLine.geometry.getAttribute('position');
        const count = aim.visible ? aimLine.geometry.drawRange.count : 0;
        return {
          vertices: Array.from({ length: count }, (_, i) => [points.getX(i), points.getZ(i)]),
          center: { x: aim.position.x / 0.01, y: aim.position.z / 0.01 },
          caster: { x: game.world.hero.x, y: game.world.hero.y },
          aimPoint,
        };
      });

    await startLux(page);
    await button(page, 'Upgrade Light Binding').click();
    await page.locator('#practice-button').click();
    await button(page, 'Level up (+1)').click();
    await button(page, 'Return to the Rift').click();
    await button(page, 'Upgrade Lucent Singularity').click();
    await openControls(page);
    await toggle(page).click();
    await resumeFromControls(page);

    await page.mouse.move(840, 395);
    await page.keyboard.down('q');
    await expect.poll(async () => (await guide()).vertices.length).toBe(33);
    const circle = await guide();
    expect(circle.center.x).toBeCloseTo(circle.caster.x, 5);
    expect(circle.center.y).toBeCloseTo(circle.caster.y, 5);
    for (const [x, z] of circle.vertices) expect(Math.hypot(x, z)).toBeCloseTo(13, 5);
    expect(circle.vertices[0]).toEqual([13, 0]);
    expect(circle.vertices[16][0]).toBeCloseTo(-13);
    await page.mouse.move(550, 525);
    await expect.poll(async () => (await guide()).aimPoint).not.toEqual(circle.aimPoint);
    expect((await guide()).vertices).toEqual(circle.vertices);
    const pointer = await page.evaluate(() =>
      (window as AimFixture).__GAME__?.view.worldPoint(550, 525)
    );
    expect(pointer).not.toBeNull();
    await page.keyboard.up('q');
    const cast = await page.evaluate(async () => {
      const replay = await (window as AimFixture).__GAME__?.recorder.exportLog();
      return replay?.entries
        .map(({ action }) => (action.type === 'enqueue' ? action.command : null))
        .find((command) => command?.type === 'cast' && command.ability === 'q');
    });
    expect(cast).toMatchObject({ type: 'cast', ability: 'q', point: pointer });

    await page.keyboard.down('e');
    await expect.poll(async () => (await guide()).vertices.length).toBe(33);
    const groundCircle = (await guide()).vertices;
    await page.mouse.move(840, 395);
    await expect.poll(async () => (await guide()).vertices).not.toEqual(groundCircle);
    await page.keyboard.press('Escape');
    await page.keyboard.up('e');
  }
);
