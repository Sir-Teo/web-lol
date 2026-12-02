import { expect, test } from '@playwright/test';

test('default camera mode applies on match load without replacing the live lock', async ({
  page,
}) => {
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const lock = page.locator('#camera-button');
  const mode = page.getByRole('combobox', { name: 'Default camera mode' });
  const ready = async () => {
    await page.locator('#loading').waitFor({ state: 'detached' });
    await expect(lock).toBeVisible();
  };
  const openPause = () => page.locator('#pause-button').click();
  const openControls = async () => {
    await openPause();
    await button('Controls & accessibility').click();
  };
  const back = () => button('Back to pause menu').click();
  const resume = () => button('Return to the Rift').click();

  await page.goto('/');
  await ready();
  await expect(lock).toHaveAttribute('aria-pressed', 'false');
  await openControls();
  await expect(mode).toHaveValue('free', { timeout: 5000 });
  await mode.selectOption('locked');
  await back();
  await resume();
  await expect(lock).toHaveAttribute('aria-pressed', 'false');

  await openPause();
  await button('New match').click();
  await Promise.all([page.waitForEvent('load'), button('Start practice').click()]);
  await ready();
  await expect(lock).toHaveAttribute('aria-pressed', 'true');
  await resume();
  await page.keyboard.press('y');
  await expect(lock).toHaveAttribute('aria-pressed', 'false');

  await page.reload();
  await ready();
  await expect(lock).toHaveAttribute('aria-pressed', 'true');
  await resume();
  await openControls();
  await expect(mode).toHaveValue('locked');
  await mode.selectOption('free');
  await back();
  await resume();
  await expect(lock).toHaveAttribute('aria-pressed', 'true');

  await page.reload();
  await ready();
  await expect(lock).toHaveAttribute('aria-pressed', 'false');
});
