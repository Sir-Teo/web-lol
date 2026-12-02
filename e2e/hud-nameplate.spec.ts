import { expect, test } from '@playwright/test';

test('champion name modes update existing bars and persist across reload', async ({ page }) => {
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const pause = () => page.locator('#pause-button').click();
  const controls = () => button('Controls & accessibility').click();
  const ready = () => page.locator('#loading').waitFor({ state: 'detached' });
  const mode = page.getByRole('combobox', { name: 'Show Names Above Health Bar' });
  const healthToggle = button('Show Health Bars');
  const blueBars = page.locator('.unit-bar.champion.blue');
  const names = blueBars.locator('.unit-name');
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('/');
  await ready();
  await pause();
  await button('New match').click();
  await Promise.all([page.waitForEvent('load'), button('Start 5v5 match').click()]);
  await ready();
  await controls();
  await expect(mode).toHaveValue('champion');
  await expect(names.filter({ hasText: /^Ashe$/ })).toBeVisible();
  const playerId = await blueBars
    .filter({ has: page.locator('.unit-name').filter({ hasText: /^Ashe$/ }) })
    .getAttribute('data-unit');
  if (!playerId) throw new Error('Expected the player champion bar to have an identity');
  const playerBar = page.locator(`.unit-bar[data-unit="${playerId}"]`);
  const playerName = playerBar.locator('.unit-name');
  const playerHealth = playerBar.locator('.unit-hp');

  await mode.selectOption({ label: 'Summoner Name' });
  await expect(playerName).toHaveText('You');
  await expect(names.filter({ hasText: /^Ally · Support$/ })).toBeVisible();
  await mode.selectOption({ label: 'None' });
  await expect(playerName).toBeHidden();
  await expect(playerHealth).toBeVisible();
  await healthToggle.click();
  await expect(playerHealth).toBeHidden();
  await healthToggle.click();
  await expect(playerHealth).toBeVisible();
  await expect(playerName).toBeHidden();

  await page.reload();
  await ready();
  await expect(button('Return to the Rift')).toBeVisible();
  await controls();
  await expect(mode).toHaveValue('none');
  await expect(playerName).toBeHidden();
  await expect(playerHealth).toBeVisible();
  await button('Reset defaults').click();
  await expect(playerName).toBeVisible();
  await expect(playerName).toHaveText('Ashe');
  expect(errors).toEqual([]);
});
