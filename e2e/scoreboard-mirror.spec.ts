import { expect, test, type Locator, type Page } from '@playwright/test';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

function rowLayout(row: Locator) {
  return row.evaluate((el) => {
    const position = (selector: string) => el.querySelector(selector)!.getBoundingClientRect().x;
    return {
      columns: [
        '.scoreboard-portrait',
        '.scoreboard-summoners',
        'strong',
        '.scoreboard-kda',
        '.scoreboard-cs',
      ].map(position),
      items: [...el.querySelectorAll('.scoreboard-item')].map(
        (item) => item.getBoundingClientRect().x
      ),
      level: position('.scoreboard-level'),
      kda: el.querySelector('.scoreboard-kda')!.textContent,
    };
  });
}

test('scoreboard mirrors the left-side layout without changing data or inspection', async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const ready = () => page.locator('#loading').waitFor({ state: 'detached' });
  const resume = () => button(page, 'Return to the Rift').click();
  const openControls = async () => {
    await page.locator('#pause-button').click();
    await button(page, 'Controls & accessibility').click();
  };
  const leaveControls = async () => {
    await button(page, 'Back to pause menu').click();
    await resume();
  };
  const option = button(page, 'Mirror Scoreboard Layout');
  const board = page.locator('.scoreboard');
  const blue = board.locator('[data-team="blue"] .scoreboard-row').filter({
    has: page.locator('small').filter({ hasText: /^You\b/ }),
  });
  const red = board.locator('[data-team="red"] .scoreboard-row').first();
  const rosterKeys = () =>
    board
      .locator('.scoreboard-row')
      .evaluateAll((rows) => rows.map((row) => row.getAttribute('data-champion')));
  const showBoard = async () => {
    await page.locator('#battlefield').focus();
    await page.keyboard.down('Tab');
    await expect(board).toBeVisible();
  };
  const hideBoard = async () => {
    await page.keyboard.up('Tab');
    await expect(board).toBeHidden();
  };

  await page.goto('/');
  await ready();
  await page.locator('#pause-button').click();
  await button(page, 'New match').click();
  await Promise.all([page.waitForEvent('load'), button(page, 'Start 5v5 match').click()]);
  await ready();
  await resume();
  await page.locator('#shop-button').click();
  await page.locator('[data-buy="boots"]').click({ button: 'right' });
  await page.keyboard.press('Escape');

  await showBoard();
  await expect(board.locator('.scoreboard-row')).toHaveCount(10);
  const boots = blue.locator('[data-scoreboard-item="boots"]');
  await expect(boots).toBeVisible();
  const roster = await rosterKeys();
  const before = await rowLayout(blue);
  const redBefore = await rowLayout(red);
  const increasing = (array: number[]) => array.every((x, i) => i === 0 || x > array[i - 1]);
  expect(increasing(before.columns)).toBe(true);
  expect(increasing(before.items)).toBe(true);
  expect(increasing(redBefore.columns)).toBe(true);
  expect(before.level).toBeGreaterThan(before.columns[0]);
  await hideBoard();

  await openControls();
  await expect(option).toHaveAttribute('aria-pressed', 'false');
  await option.press('Space');
  await leaveControls();
  await showBoard();
  const mirrored = await rowLayout(blue);
  const redAfter = await rowLayout(red);
  expect(increasing([...mirrored.columns].reverse())).toBe(true);
  expect(increasing([...mirrored.items].reverse())).toBe(true);
  expect(mirrored.level).toBeLessThan(mirrored.columns[0]);
  expect(mirrored.kda).toBe(before.kda);
  expect(redAfter.columns).toEqual(redBefore.columns);
  expect(redAfter.items).toEqual(redBefore.items);
  expect(redAfter.columns[0] - mirrored.columns[0]).toBeLessThan(
    redBefore.columns[0] - before.columns[0]
  );
  expect(await rosterKeys()).toEqual(roster);
  const tooltip = page.locator('#scoreboard-item-tooltip');
  await boots.hover();
  await expect(tooltip).toBeVisible();
  await expect(tooltip.locator('strong')).toHaveText('Boots');
  await boots.focus();
  await page.mouse.move(24, 420);
  await expect(boots).toBeFocused();
  await expect(tooltip.locator('strong')).toHaveText('Boots');
  await page.screenshot({ path: info.outputPath('mirrored-scoreboard.png') });
  await hideBoard();
  await expect(tooltip).toBeHidden();

  await page.reload();
  await ready();
  await resume();
  await page.setViewportSize({ width: 660, height: 720 });
  await showBoard();
  const teams = board.locator('.scoreboard-team');
  await expect
    .poll(() =>
      teams.evaluateAll(
        ([left, right]) => right.getBoundingClientRect().top - left.getBoundingClientRect().top
      )
    )
    .toBeGreaterThan(0);
  const blueColumns = () => rowLayout(blue).then(({ columns }) => columns);
  const redColumns = () => rowLayout(red).then(({ columns }) => columns);
  await expect(async () => {
    const columns = await blueColumns();
    expect(columns).toEqual([...columns].sort((a, b) => b - a));
    expect(new Set(columns).size).toBe(columns.length);
  }).toPass({ timeout: 5000 });
  const columns = await redColumns();
  expect(columns).toEqual([...columns].sort((a, b) => a - b));
  expect(new Set(columns).size).toBe(columns.length);
  await hideBoard();
  await openControls();
  await expect(option).toHaveAttribute('aria-pressed', 'true');
  await button(page, 'Reset defaults').click();
  await showBoard();
  expect(increasing((await rowLayout(blue)).columns)).toBe(true);
  await hideBoard();
  expect(errors).toEqual([]);
});
