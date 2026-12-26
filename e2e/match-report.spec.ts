import { readFile } from 'node:fs/promises';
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

test('5v5 history survives reload, filters by champion and opens archived builds', async ({
  page,
}, info) => {
  test.setTimeout(240000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  const ready = async () => {
    await page.waitForFunction(() => (window as any).__GAME__?.ready, null, { timeout: 180000 });
    await page.locator('#loading').waitFor({ state: 'detached' });
    if (!(await page.getByRole('dialog').isVisible())) await page.keyboard.press('Escape');
  };
  await ready();
  const history = page.getByRole('button', { name: 'Match history' });
  await history.click();
  await expect(page.getByText('Finish a 5v5 match', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Back to pause menu' }).click();
  await page.evaluate(async () => {
    const { hud, world } = (window as any).__GAME__;
    const { createLaneMatch } = await import('/src/simulation/lane-match.ts');
    const { TICK_RATE } = await import('/src/content/rules.ts');
    for (const champion of ['vess', 'brannic', 'oona']) {
      const w = createLaneMatch(world.battlefield, champion);
      const victory = champion === 'vess';
      w.botDifficulty = victory ? 'standard' : 'intro';
      w.tick = TICK_RATE * ((victory ? 28 : 31) * 60 + 10);
      for (const [i, unit] of w.units.filter((u: any) => u.kind === 'champion').entries()) {
        Object.assign(w.championState(unit.id), {
          level: 13 + (i % 4),
          kills: 2 + (i % 5),
          deaths: 6 - (i % 5),
          assists: 5 + i,
          cs: 100 + i * 8,
        });
      }
      Object.assign(w.player, {
        kills: victory ? 10 : 2,
        deaths: victory ? 3 : 6,
        assists: victory ? 6 : 12,
        cs: victory ? 184 : 42,
        inventory: ['boots', 'blade'],
      });
      w.winner = victory ? 'blue' : 'red';
      hud.setWorld(w, champion === 'brannic');
      if (champion === 'brannic') hud.toggleModal('pause');
      hud.update(60);
    }
  });
  await expect(page.getByRole('heading', { name: 'Defeat' })).toBeVisible();
  await history.click();
  const dialog = page.getByRole('dialog', { name: 'Match history' });
  const rows = dialog.locator('summary');
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText('Oona Vale');
  await expect(dialog.getByRole('status')).toContainText('50% win rate');
  await page.screenshot({ path: info.outputPath('history.png') });
  const form = dialog.locator('.trend-form button');
  await expect(form).toHaveText(['W', 'L']);
  await form.first().press('Enter');
  await expect(rows.last()).toBeFocused();
  await expect(dialog.locator('.report-player')).toContainText('Vess');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Play again' })).toBeFocused();
  await page.reload();
  await ready();
  await history.click();
  await expect(rows).toHaveCount(2);
  const filter = dialog.getByRole('combobox', { name: 'Filter by champion' });
  const difficulty = dialog.getByRole('combobox', { name: 'Filter by bot difficulty' });
  const download = dialog.getByRole('button', { name: 'Download CSV' });
  const reset = dialog.getByRole('button', { name: 'Reset filters' });
  await expect(reset).toBeDisabled();
  await difficulty.selectOption('intro');
  await expect(rows).toHaveCount(1);
  await expect(form).toHaveText(['L']);
  await expect(dialog.getByRole('status')).toContainText('0% win rate');
  await filter.selectOption('vess');
  await expect(rows).toHaveCount(0);
  await expect(form).toHaveCount(0);
  await expect(download).toBeDisabled();
  await expect(dialog.getByRole('status')).toHaveText('No matches for these filters.');
  await reset.click();
  await expect(filter).toBeFocused();
  await expect(rows).toHaveCount(2);
  await filter.selectOption('vess');
  await expect(form).toHaveText(['W']);
  const pending = page.waitForEvent('download');
  await download.click();
  const file = await pending;
  expect(file.suggestedFilename()).toBe('web-lol-match-history.csv');
  const csv = (await readFile(await file.path(), 'utf8')).trim().split(/\r?\n/);
  expect(csv).toHaveLength(2);
  expect(csv[1]).toContain('Victory,Standard,Vess,Bottom,28:10');
  expect(csv[1]).toContain('Boots');
  await expect(rows).toHaveCount(1);
  await expect(dialog.getByRole('status')).toContainText('100% win rate');
  await rows.first().press('Enter');
  await expect(dialog.locator('tbody tr')).toHaveCount(10);
  await expect(dialog.locator('.report-player')).toContainText('10 / 3 / 6');
  await page.screenshot({ path: info.outputPath('history-expanded.png') });
  await page.setViewportSize({ width: 360, height: 520 });
  const scroll = dialog.locator('.menu-scroll');
  expect(await scroll.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
  await dialog.getByRole('button', { name: 'Final builds' }).click();
  await expect(
    dialog.locator('.report-player').getByRole('img', { name: 'Boots', exact: true })
  ).toBeVisible();
  expect(await scroll.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
  await page.screenshot({ path: info.outputPath('history-compact.png') });
  await page.setViewportSize({ width: 320, height: 450 });
  await page.evaluate(() => document.documentElement.style.setProperty('--text-scale', '1.25'));
  await dialog.getByRole('button', { name: 'Final builds' }).click();
  expect(await scroll.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
  await dialog.getByRole('button', { name: 'Back to pause menu' }).click();
  await expect(page.getByRole('dialog', { name: 'Game paused' })).toBeVisible();
  await page.evaluate(async () => {
    const { MatchHistory, HISTORY_LIMIT } = await import('/src/storage/match-history.ts');
    const history = new MatchHistory();
    const entries = history.recent();
    for (let i = 0; i < HISTORY_LIMIT - 2; i++) {
      history.record({ ...entries[i % 2].result, randomState: i });
    }
  });
  await history.click();
  await expect(form).toHaveCount(20);
  expect(await scroll.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
  await page.screenshot({ path: info.outputPath('history-full-compact.png') });
  await form.first().click();
  await expect(rows.last()).toBeFocused();
  await expect(rows.last()).toBeInViewport({ ratio: 1 });
  await expect(dialog.locator('.report-teams caption').first()).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: info.outputPath('history-jump.png') });
  expect(errors).toEqual([]);
});
