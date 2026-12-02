import { expect, test, type Locator, type Page } from '@playwright/test';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const cooldownMode = (page: Page) =>
  page.getByRole('combobox', { name: 'Ability Cooldown Display', exact: true });
const ready = (page: Page) => page.locator('#loading').waitFor({ state: 'detached' });
const sweepElapsed = (ability: Locator) =>
  ability
    .locator('.cooldown-shade')
    .evaluate((element) =>
      parseFloat(getComputedStyle(element).getPropertyValue('--cooldown-elapsed'))
    );

async function startPractice(page: Page, champion: 'Ashe' | 'Lux') {
  await page.goto('/');
  await ready(page);
  await page.locator('#pause-button').click();
  await button(page, 'New match').click();
  await page
    .getByRole('group', { name: 'Choose your champion' })
    .getByRole('button', { name: champion })
    .click();
  await Promise.all([page.waitForEvent('load'), button(page, 'Start practice').click()]);
  await ready(page);
  await button(page, 'Return to the Rift').click();
}

async function openSettings(page: Page) {
  await page.locator('#pause-button').click();
  await button(page, 'Controls & accessibility').click();
}

async function resumeFromSettings(page: Page) {
  await button(page, 'Back to pause menu').click();
  await button(page, 'Return to the Rift').click();
}

test('cooldown formats and the radial sweep follow an actual spell timer', async ({ page }) => {
  await startPractice(page, 'Ashe');
  const heal = page.locator('[data-ability="f"]');
  const label = heal.locator('.cooldown-text');
  const shade = heal.locator('.cooldown-shade');
  const elapsed = () => sweepElapsed(heal);
  const gradient = () => shade.evaluate((element) => getComputedStyle(element).backgroundImage);

  await page.keyboard.press('f');
  await expect(label).toHaveText(/^(23[8-9]|240)$/);
  await openSettings(page);
  const mode = cooldownMode(page);
  await expect(mode).toHaveValue('seconds');
  const remaining = Number(await label.textContent());
  expect(remaining).toBeGreaterThan(230);
  expect(remaining).toBeLessThanOrEqual(240);
  await mode.selectOption({ label: 'Minutes + Seconds' });
  await expect(label).toHaveText(
    `${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, '0')}`
  );
  await mode.selectOption({ label: 'Minutes' });
  await expect(label).toHaveText('4m');
  await mode.selectOption({ label: 'None' });
  await expect(label).toBeEmpty();
  await expect(heal).toHaveClass(/cooling/);
  const initialGradient = await gradient();
  expect(initialGradient).toContain('conic-gradient');
  const before = await elapsed();
  expect(before).toBeGreaterThanOrEqual(0);
  expect(before).toBeLessThan(4);
  await resumeFromSettings(page);

  await page.locator('#practice-button').click();
  await button(page, 'Advance 30s').click();
  await expect.poll(elapsed).toBeGreaterThan(before + 12);
  expect(await elapsed()).toBeLessThan(before + 14);
  expect(await gradient()).not.toBe(initialGradient);
  await expect(label).toBeEmpty();
  await button(page, 'Reset cooldowns').click();
  await expect(heal).not.toHaveClass(/cooling/);
  await expect.poll(gradient).toBe('none');

  await page.reload();
  await ready(page);
  const resume = button(page, 'Return to the Rift');
  if (await resume.isVisible()) await resume.click();
  await openSettings(page);
  await expect(mode).toHaveValue('none');
});

test('radial-only mode does not hide a ready recast or show a learned spell as cooling', async ({
  page,
}) => {
  await startPractice(page, 'Lux');
  await button(page, 'Upgrade Lucent Singularity').click();
  await openSettings(page);
  await cooldownMode(page).selectOption({ label: 'None' });
  await resumeFromSettings(page);

  const spell = page.locator('[data-ability="e"]');
  await expect(spell).not.toHaveClass(/cooling/);
  await page.mouse.move(840, 395);
  await page.keyboard.press('e');
  await expect(spell).toHaveAttribute('aria-label', 'Detonate Lucent Singularity');
  await expect(spell.locator('.cooldown-text')).toHaveText('RECAST');
  await expect(spell).not.toHaveClass(/cooling/);
  await spell.click();
  await expect(spell).toHaveAttribute('aria-label', 'Lucent Singularity');
  await expect(spell).toHaveClass(/cooling/);
  await expect(spell.locator('.cooldown-text')).toBeEmpty();
});

test('the sweep follows Hawkshot recharge only when no cast is available', async ({ page }) => {
  await startPractice(page, 'Ashe');
  await button(page, 'Upgrade Hawkshot').click();
  await openSettings(page);
  await cooldownMode(page).selectOption({ label: 'Minutes' });
  await resumeFromSettings(page);
  const hawkshot = page.locator('[data-ability="e"]');
  const charges = hawkshot.locator('.ability-charges');
  const cast = async () => {
    await page.mouse.move(840, 395);
    await page.keyboard.press('e');
  };

  await cast();
  await expect(charges).toHaveText('1');
  await expect(hawkshot.locator('.cooldown-text')).toHaveText('1m');
  await page.locator('#practice-button').click();
  await button(page, 'Advance 30s').click();
  await expect(hawkshot).not.toHaveClass(/cooling/);
  await expect(charges).toHaveText('1');
  await button(page, 'Return to the Rift').click();

  await cast();
  await expect(charges).toHaveText('0');
  await expect(hawkshot).toHaveClass(/cooling/);
  expect(await sweepElapsed(hawkshot)).toBeGreaterThan(32);
  expect(await sweepElapsed(hawkshot)).toBeLessThan(37);
});
