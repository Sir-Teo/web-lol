import { expect, test, type Page } from '@playwright/test';

type RangeObserver = Window & { attackRangeDraws: number };

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const ringSetting = (page: Page) => button(page, 'Show Attack Range');
const stats = (page: Page) => page.getByLabel('Advanced player stats', { exact: true });

async function observeRing(page: Page) {
  await page.addInitScript(() => {
    const observer = window as RangeObserver;
    observer.attackRangeDraws = 0;
    const proto = WebGL2RenderingContext.prototype;
    const drawArrays = proto.drawArrays;
    proto.drawArrays = function (mode, first, count) {
      if (mode === this.LINE_LOOP && count === 96 && this.canvas.id === 'battlefield')
        observer.attackRangeDraws++;
      drawArrays.call(this, mode, first, count);
    };
  });
}

async function drawsRing(page: Page) {
  return page.evaluate(async () => {
    const observer = window as RangeObserver;
    await new Promise(requestAnimationFrame);
    const start = observer.attackRangeDraws;
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
    return observer.attackRangeDraws > start;
  });
}

async function resume(page: Page) {
  const resumeButton = button(page, 'Return to the Rift');
  if (await resumeButton.isVisible()) await resumeButton.click();
}

async function ready(page: Page) {
  await page.locator('#loading').waitFor({ state: 'detached' });
  await resume(page);
}

async function openControls(page: Page) {
  await page.locator('#pause-button').click();
  await button(page, 'Controls & accessibility').click();
}

async function leaveControls(page: Page) {
  await button(page, 'Back to pause menu').click();
  await resume(page);
}

async function holdStats(page: Page) {
  await page.keyboard.down('Control');
  await page.keyboard.down('c');
}

test('attack-move, Shift, and advanced stats preview the range independently', async ({ page }) => {
  await observeRing(page);
  await page.goto('/');
  await ready(page);
  const canvas = page.locator('#battlefield');
  const showsRing = () => drawsRing(page);

  await expect.poll(showsRing).toBe(false);
  await page.keyboard.press('a');
  await expect(canvas).toHaveClass(/aiming/);
  await expect.poll(showsRing).toBe(true);
  await page.keyboard.down('Shift');
  await page.keyboard.press('Escape');
  await expect(canvas).not.toHaveClass(/aiming/);
  await expect.poll(showsRing).toBe(true);
  await page.keyboard.up('Shift');
  await expect.poll(showsRing).toBe(false);

  await page.keyboard.press('a');
  await holdStats(page);
  await expect(stats(page)).toBeVisible();
  await expect(page.locator('#player-attack-range')).toHaveText('600');
  const qUpgrade = page.locator('[data-learn="q"]');
  await expect(qUpgrade).toBeVisible();
  await page.keyboard.press('q');
  await expect(qUpgrade).toBeHidden();
  await expect(page.locator('.ability-slot:has([data-learn="q"]) .spell-ranks .learned')).toBeVisible();
  await expect(canvas).not.toHaveClass(/aiming/);
  await expect(stats(page)).toBeVisible();
  await expect.poll(showsRing).toBe(true);
  await page.keyboard.up('Control');
  await expect(stats(page)).toBeHidden();
  await expect.poll(showsRing).toBe(false);
  await page.keyboard.up('c');

  await holdStats(page);
  await expect(stats(page)).toBeVisible();
  await page.keyboard.up('c');
  await expect(stats(page)).toBeHidden();
  await expect.poll(showsRing).toBe(false);
  await page.keyboard.down('c');
  await expect(stats(page)).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(stats(page)).toBeHidden();
  await expect.poll(showsRing).toBe(false);
  await page.keyboard.up('c');
  await page.keyboard.up('Control');
  await resume(page);

  await holdStats(page);
  await expect(stats(page)).toBeVisible();
  await page.locator('#pause-button').evaluate((el: HTMLButtonElement) => el.click());
  await expect(stats(page)).toBeHidden();
  await page.keyboard.up('c');
  await page.keyboard.up('Control');
  await resume(page);
  await expect(stats(page)).toBeHidden();
  await expect.poll(showsRing).toBe(false);
});

test('Leona’s empowered reach updates the live advanced-stat readout', async ({ page }) => {
  await page.goto('/');
  await ready(page);
  await page.locator('#pause-button').click();
  await button(page, 'New match').click();
  await page
    .getByRole('group', { name: 'Choose your champion' })
    .getByRole('button', { name: 'Leona', exact: true })
    .click();
  await Promise.all([page.waitForEvent('load'), button(page, 'Start practice').click()]);
  await ready(page);
  await button(page, 'Upgrade Shield of Daybreak').click();
  const value = page.locator('#player-attack-range');
  await holdStats(page);
  await expect(value).toHaveText('125');
  await page.keyboard.up('c');
  await page.keyboard.up('Control');
  await page.keyboard.press('q');
  await holdStats(page);
  await expect(value).toHaveText('175');
  await expect(value).toHaveText('125', { timeout: 12000 });
  await page.keyboard.up('c');
  await page.keyboard.up('Control');
});

test('disabling attack range preserves orders and compact advanced stats across reload', async ({
  page,
}, info) => {
  await observeRing(page);
  await page.setViewportSize({ width: 680, height: 640 });
  await page.goto('/');
  await ready(page);
  await openControls(page);
  await expect(ringSetting(page)).toHaveAttribute('aria-pressed', 'true');
  await ringSetting(page).click();
  await button(page, 'Show Minimap on left').click();
  await leaveControls(page);

  const canvas = page.locator('#battlefield');
  const recall = page.locator('.recall-progress');
  await page.keyboard.press('b');
  await expect(recall).toBeVisible();
  await page.keyboard.press('a');
  await expect(canvas).toHaveClass(/aiming/);
  expect(await drawsRing(page)).toBe(false);
  await expect(recall).toBeVisible();
  await page.mouse.click(408, 295);
  await expect(canvas).not.toHaveClass(/aiming/);
  await expect(recall).toBeHidden();
  await page.keyboard.press('b');
  await expect(recall).toBeVisible();
  await page.keyboard.down('Shift');
  expect(await drawsRing(page)).toBe(false);
  await page.mouse.click(408, 295, { button: 'right' });
  await expect(recall).toBeHidden();
  await page.keyboard.up('Shift');

  await holdStats(page);
  await expect(page.locator('#player-attack-range')).toHaveText('600');
  expect(await drawsRing(page)).toBe(false);
  const bounds = await stats(page).boundingBox();
  const hud = await page.locator('.champion-hud').boundingBox();
  const minimap = await page.locator('.minimap-shell').boundingBox();
  const tools = await page.locator('.practice-corner').boundingBox();
  if (!bounds || !hud || !minimap || !tools) throw new Error('Expected visible HUD bounds');
  expect(bounds.x).toBeGreaterThanOrEqual(0);
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(680);
  expect(bounds.y).toBeGreaterThanOrEqual(0);
  expect(bounds.y + bounds.height).toBeLessThan(hud.y);
  for (const other of [minimap, tools]) {
    const overlap =
      bounds.x < other.x + other.width &&
      other.x < bounds.x + bounds.width &&
      bounds.y < other.y + other.height &&
      other.y < bounds.y + bounds.height;
    expect(overlap).toBe(false);
  }
  await page.screenshot({ path: info.outputPath('compact-advanced-stats.png') });
  await page.keyboard.up('c');
  await page.keyboard.up('Control');

  await page.reload();
  await ready(page);
  await openControls(page);
  await expect(ringSetting(page)).toHaveAttribute('aria-pressed', 'false');
  await button(page, 'Reset defaults').click();
  await expect(ringSetting(page)).toBeHidden();
  await openControls(page);
  await expect(ringSetting(page)).toHaveAttribute('aria-pressed', 'true');
  await leaveControls(page);
  await holdStats(page);
  await expect.poll(() => drawsRing(page)).toBe(true);
  await page.keyboard.up('c');
  await page.keyboard.up('Control');
});
