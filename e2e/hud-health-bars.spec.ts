import { expect, test, type Page } from '@playwright/test';
import type { GameView } from '../src/render/view';
import type { World } from '../src/simulation/world';

function controlsFor(page: Page) {
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const open = async () => {
    await page.locator('#pause-button').click();
    await button('Controls & accessibility').click();
  };
  return {
    button,
    open,
    ready: () => page.locator('#loading').waitFor({ state: 'detached' }),
    resume: button('Return to the Rift'),
    back: button('Back to pause menu'),
    toggle: button('Show Health Bars'),
  };
}

test('hiding overhead health bars preserves targeting and restores current values', async ({
  page,
}) => {
  const { button, open, ready, resume, back, toggle } = controlsFor(page);
  const visibleBars = page.locator('.world-labels .unit-bar:visible');
  const dummy = page.locator('.unit-bar.red.dummy');
  const canvas = page.locator('#battlefield');
  const targetHealth = page.locator('#target-hp');
  const targetHp = async () => parseInt((await targetHealth.textContent()) ?? '', 10);

  await page.goto('/');
  await ready();
  await button('Toggle camera lock').click();
  await expect(page.locator('.unit-bar.blue.champion')).toBeVisible();
  await expect(dummy).toBeVisible();
  const bar = await dummy.boundingBox();
  if (!bar) throw new Error('Expected the practice dummy overhead bar');
  const x = Math.round(bar.x + bar.width / 2);
  const candidateYs = [18, 30, 8, 42].map((below) => Math.round(bar.y + bar.height + below));
  let targetY: number | undefined;
  for (const y of candidateYs) {
    await page.mouse.move(x, y);
    if (await canvas.evaluate((element) => element.classList.contains('enemy-hover'))) {
      targetY = y;
      break;
    }
  }
  if (targetY === undefined) throw new Error('Expected the practice dummy below its overhead bar');

  await open();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await toggle.click();
  await expect(visibleBars).toHaveCount(0);
  await back.click();
  await resume.click();
  await expect(page.locator('#health-text')).toBeVisible();
  await page.mouse.click(x, targetY);
  await expect(page.locator('#target-panel')).toBeVisible();
  await expect(page.locator('#target-name')).toHaveText('Target dummy');
  const before = await targetHp();
  expect(before).toBeGreaterThan(0);
  await page.mouse.click(x, targetY, { button: 'right' });
  await expect.poll(targetHp).toBeLessThan(before);
  await page.keyboard.press('s');
  await expect(visibleBars).toHaveCount(0);

  await open();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await toggle.click();
  await expect(dummy).toBeVisible();
  await expect
    .poll(() =>
      dummy
        .locator('.unit-hp > i')
        .evaluate((element: HTMLElement) => parseFloat(element.style.width))
    )
    .toBeLessThan(100);

  await toggle.click();
  await expect(visibleBars).toHaveCount(0);
  await page.reload();
  await ready();
  await expect(visibleBars).toHaveCount(0);
  if (await resume.isVisible()) await resume.click();
  await open();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
});

type VisionFixture = Window & {
  __GAME__?: { world: World; view: GameView; repaint: () => void };
};

test(
  're-enabling bars does not reveal stale enemy health through fog',
  { tag: '@dev-fixture' },
  async ({ page }) => {
    const { open, ready, toggle } = controlsFor(page);
    await page.goto('/');
    await ready();
    await open();
    const setReveal = (show: boolean) =>
      page.evaluate((show) => {
        const game = (window as VisionFixture).__GAME__;
        if (!game) throw new Error('Expected the development vision fixture');
        const { world, view, repaint } = game;
        const nexus = world.units.find((unit) => unit.kind === 'nexus' && unit.team === 'red');
        if (!nexus) throw new Error('Expected the red nexus');
        const point = { x: nexus.x, y: nexus.y };
        view.locked = false;
        view.center = point;
        world.reveal = show ? { point, endTick: world.tick + 600 } : null;
        repaint();
        return nexus.id;
      }, show);
    const id = await setReveal(true);
    const bar = page.locator(`.unit-bar[data-unit="${id}"]`);
    await expect(bar).toBeVisible();
    await toggle.click();
    await expect(bar).toBeHidden();
    await setReveal(false);
    await toggle.click();
    await page.evaluate(
      () =>
        new Promise<void>((resolve) => {
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
        })
    );
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await expect(bar).toBeHidden();
    await setReveal(true);
    await expect(bar).toBeVisible();
  }
);
