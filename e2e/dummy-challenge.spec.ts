import { expect, test } from '@playwright/test';
import type { World } from '../src/simulation/world';
import type { Hud } from '../src/ui/hud';

type Game = Window & { __GAME__: { world: World; hud: Hud } };

test('dummy challenge tracks live attacks, freezes in menus and supports a clean retry', async ({
  page,
}, info) => {
  test.setTimeout(180000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 800, height: 520 });
  await page.goto('/?scene=fixture');
  await page.locator('#loading').waitFor({ state: 'detached' });
  const tools = page.getByRole('button', { name: 'Practice tools' });
  const score = page.getByRole('region', { name: 'Dummy challenge' });
  await expect(score).toBeHidden();
  await tools.click();
  await page.screenshot({ path: info.outputPath('menu.png') });
  await page.getByRole('button', { name: 'Start dummy challenge' }).click();
  await expect(score).toContainText('Hit the dummy');
  await page.evaluate(() => {
    const w = (window as Game).__GAME__.world;
    const dummy = w.units.find((u) => u.kind === 'dummy')!;
    dummy.x = w.hero.x + 300;
    dummy.y = w.hero.y;
    w.enqueue({ type: 'order', unit: w.hero.id, order: { type: 'attack', target: dummy.id } });
  });
  await expect(score).toContainText('Dummy ·', { timeout: 30000 });
  await expect(score).toContainText('First attempt');
  await expect(score.getByRole('status')).toHaveText('');
  await page.screenshot({ path: info.outputPath('running.png') });
  await tools.click();
  const frozen = await score.textContent();
  await page.setViewportSize({ width: 360, height: 350 });
  await expect(score).toHaveText(frozen!);
  await page.getByRole('button', { name: 'Return to the Rift' }).click();
  await expect(score).toContainText('Challenge complete', { timeout: 90000 });
  await expect(score.getByRole('status')).toHaveText('First personal best');
  await expect(score).toContainText(/[1-9]\d* damage · \d+\.\d DPS\s+Best [1-9]/);
  await expect(score).toBeInViewport({ ratio: 1 });
  await page.mouse.move(0, 0);
  await page.screenshot({ path: info.outputPath('result.png') });
  await page.locator('[data-ability="e"]').first().hover();
  await expect(page.locator('#ability-tooltip')).toBeVisible();
  await tools.click();
  await page.getByRole('button', { name: 'Retry dummy challenge' }).click();
  await expect(score).toContainText('Best');
  await expect(score.getByRole('status')).toHaveText('');
  await tools.click();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(score).toBeHidden();
  expect(errors).toEqual([]);
});

test('completed challenges persist across reload and compare recent scores', async ({
  page,
}, info) => {
  test.setTimeout(180000);
  await page.setViewportSize({ width: 800, height: 520 });
  await page.goto('/?scene=fixture');
  await page.locator('#loading').waitFor({ state: 'detached' });
  const tools = page.locator('#practice-button');
  await tools.click();
  const summary = page.locator('.challenge-history summary');
  await expect(summary).toHaveCount(0);
  await page.evaluate(() => {
    const { hud } = (window as Game).__GAME__;
    for (const damage of [620, 550, 675, 470, 570]) {
      const dummy = { hp: 1500 };
      hud.dummyChallenge.arm(dummy);
      dummy.hp -= damage;
      hud.dummyChallenge.sample(1);
      hud.dummyChallenge.sample(601);
    }
  });
  await page.reload();
  await page.locator('#loading').waitFor({ state: 'detached' });
  const resume = page.getByRole('button', { name: 'Return to the Rift' });
  if (await resume.isVisible()) await resume.click();
  await tools.click();
  await expect(summary).toContainText('Best 675');
  await summary.click();
  const history = page.getByRole('list', { name: 'Recent dummy scores' });
  await expect(history.getByRole('listitem')).toHaveCount(5);
  await expect(history.getByRole('listitem').first()).toContainText('570 damage');
  await expect(history.getByRole('listitem').first()).toContainText('57.0 DPS');
  await expect(page.getByText('+100 damage vs. previous')).toBeVisible();
  await page.screenshot({ path: info.outputPath('history.png') });
  await page.setViewportSize({ width: 360, height: 350 });
  await history.getByRole('listitem').first().scrollIntoViewIfNeeded();
  await expect(history.getByRole('listitem').first()).toBeInViewport({ ratio: 1 });
  expect(await page.locator('.menu-scroll').evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(
    0
  );
  await page.screenshot({ path: info.outputPath('history-compact.png') });
  await page.getByRole('button', { name: 'Start dummy challenge' }).click();
  const score = page.getByRole('region', { name: 'Dummy challenge' });
  await page.evaluate(() => {
    const { hud, world } = (window as Game).__GAME__;
    hud.toggleModal('practice');
    const dummy = world.units.find((unit) => unit.kind === 'dummy')!;
    dummy.hp -= 570;
    hud.dummyChallenge.sample(world.tick);
    hud.update(60);
  });
  await expect(score).toContainText('105 to tie best');
  await page.evaluate(() => {
    const { hud, world } = (window as Game).__GAME__;
    hud.dummyChallenge.sample(world.tick + 600);
    hud.update(60);
  });
  await expect(score.getByRole('status')).toHaveText('105 below best');
  await expect(score).toContainText('Best 675');
});
