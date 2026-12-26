import { expect, test } from '@playwright/test';

test('5v5 results keep the finished match until a new setup successfully starts', async ({
  page,
}, info) => {
  test.setTimeout(240000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const ready = async () => {
    await page.waitForFunction(() => (window as any).__GAME__?.ready, null, { timeout: 180000 });
    await page.locator('#loading').waitFor({ state: 'detached' });
  };
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const setup = page.getByRole('dialog', { name: 'Choose your match' });
  const result = page.getByRole('dialog', { name: 'Victory' });
  await page.goto('/');
  await ready();
  await page.evaluate(async () => {
    const game = (window as any).__GAME__;
    game.setPaused(true);
    const { createLaneMatch } = await import('/src/simulation/lane-match.ts');
    const world = createLaneMatch(game.world.battlefield, 'vess');
    world.winner = 'blue';
    game.hud.setWorld(world);
    game.hud.update(60);
  });
  await expect(button('Play again')).toBeFocused();
  await button('New match').press('Enter');
  await expect(button('Vess')).toHaveAttribute('aria-pressed', 'true');
  await button('Brannic').click();
  await page.evaluate(() => (window as any).__GAME__.hud.update(60));
  await expect(button('Brannic')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(result).toBeVisible();
  await expect(result.locator('.report-player')).toContainText('Vess');
  await button('New match').click();
  await expect(button('Vess')).toHaveAttribute('aria-pressed', 'true');
  await button('Close menu').click();
  await expect(button('Play again')).toBeFocused();
  await page.setViewportSize({ width: 360, height: 520 });
  await page.screenshot({ path: info.outputPath('result-actions.png') });
  await button('New match').click();
  await expect(button('Back to match result')).toBeInViewport({ ratio: 1 });
  await button('Back to match result').click();
  await expect(result).toBeVisible();

  // Reject only the next start so the final retry uses the real storage and reload path.
  await page.evaluate(() => {
    const { actions } = (window as any).__GAME__.hud;
    const start = actions.startMatch;
    actions.startMatch = () =>
      new Promise<void>((_, reject) => {
        actions.startMatch = start;
        (window as any).__FAIL_START__ = () => reject(new Error('Match write rejected'));
      });
  });
  await button('New match').click();
  await button('Start 5v5 match').click();
  await page.keyboard.press('Escape');
  await expect(setup).toBeFocused();
  await expect(setup.getByRole('status')).toHaveText('Starting match…');
  await expect(setup.locator('button:enabled')).toHaveCount(0);
  await page.evaluate(() => (window as any).__FAIL_START__());
  await expect(result.getByRole('alert')).toHaveText('Match write rejected');

  await button('New match').click();
  await expect(setup.getByRole('alert')).toHaveCount(0);
  await button('Brannic').click();
  await Promise.all([page.waitForEvent('load'), button('Start practice').click()]);
  await ready();
  expect(
    await page.evaluate(() => {
      const { world } = (window as any).__GAME__;
      return { mode: world.matchMode, champion: world.hero.champion, winner: world.winner };
    })
  ).toEqual({ mode: 'practice', champion: 'brannic', winner: null });
  await button('Match history').click();
  await expect(page.locator('.history-list summary')).toHaveCount(1);
  await expect(page.locator('.history-list summary')).toContainText('Vess');
  expect(errors).toEqual([]);
});
