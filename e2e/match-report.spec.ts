import { expect, test } from '@playwright/test';

test('completed 5v5 results show both rosters, final builds and a compact report', async ({
  page,
}, info) => {
  test.setTimeout(240000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await page.waitForFunction(() => (window as any).__GAME__?.ready, null, { timeout: 180000 });
  await page.locator('#loading').waitFor({ state: 'detached' });
  const panel = page.getByRole('region', { name: 'Match report' });
  await expect(panel).toHaveCount(0);
  await page.evaluate(async () => {
    const game = (window as any).__GAME__;
    game.setPaused(true);
    const { createLaneMatch } = await import('/src/simulation/lane-match.ts');
    const { TICK_RATE } = await import('/src/content/rules.ts');
    const w = createLaneMatch(game.world.battlefield, 'vess');
    w.tick = TICK_RATE * (24 * 60 + 10);
    const units = w.units.filter((u: any) => u.kind === 'champion');
    for (const [index, unit] of units.entries()) {
      Object.assign(w.championState(unit.id), {
        kills: index + 1,
        deaths: 10 - index,
        assists: index % 4,
        level: 11 + (index % 5),
        cs: 110 + index * 7,
        inventory: ['boots', 'blade', 'sword', 'agility'].slice(0, 2 + (index % 3)),
      });
    }
    w.player.inventory = ['boots', 'blade', 'sword', 'agility', 'sword', 'sword', 'blade'];
    w.winner = 'red';
    game.hud.setWorld(w);
    game.hud.update(60);
  });
  await expect(page.getByRole('heading', { name: 'Defeat' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Play again' })).toBeFocused();
  await expect(page.getByRole('button', { name: 'Watch replay' })).toBeVisible();
  await expect(panel).toContainText('24:10');
  await expect(panel.getByRole('table')).toHaveCount(2);
  await expect(panel.locator('tbody tr')).toHaveCount(10);
  const player = panel.locator('.report-player');
  await expect(player).toContainText('Vess');
  await expect(player).toContainText('You · Bottom');
  const builds = panel.getByRole('button', { name: 'Final builds' });
  await page.screenshot({ path: info.outputPath('report.png') });
  await builds.click();
  await expect(builds).toHaveAttribute('aria-pressed', 'true');
  await expect(player.getByRole('img')).toHaveCount(7);
  await expect(player.getByRole('img', { name: 'Boots', exact: true })).toBeVisible();
  await page.screenshot({ path: info.outputPath('builds.png') });
  await page.setViewportSize({ width: 360, height: 520 });
  const scroll = page.locator('.result .menu-scroll');
  for (const mode of ['builds', 'stats']) {
    expect(await scroll.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
    if (mode === 'builds') await builds.press('Enter');
  }
  await expect(builds).toHaveAttribute('aria-pressed', 'false');
  await expect(player.getByRole('img')).toHaveCount(0);
  await page.screenshot({ path: info.outputPath('report-compact.png') });
  const last = panel.locator('tbody tr').last();
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport({ ratio: 1 });
  expect(errors).toEqual([]);
});
