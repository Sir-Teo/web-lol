import { expect, test, type Page } from '@playwright/test';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

async function showSettings(page: Page) {
  await page.locator('#pause-button').click();
  await button(page, 'Controls & accessibility').click();
}

test('hiding spell costs leaves tooltips, cooldowns and spell casts intact across reload', async ({
  page,
}) => {
  await page.goto('/');
  await page.locator('#loading').waitFor({ state: 'detached' });
  const resume = button(page, 'Return to the Rift');
  const back = button(page, 'Back to pause menu');
  const toggle = button(page, 'Show spell costs');
  const volley = page.locator('[data-ability="w"]');
  const cost = volley.locator('.ability-cost');
  const tip = page.locator('#ability-tooltip');
  await button(page, 'Upgrade Volley').click();
  await expect(cost).toBeVisible();
  await expect(cost).toHaveText('75');
  await showSettings(page);
  await expect(toggle).toHaveAttribute('aria-pressed', 'true', { timeout: 5000 });
  await toggle.click();
  await back.click();
  await resume.click();
  await expect(cost).toBeHidden();
  await volley.hover();
  await expect(tip).toContainText('75 MANA');

  await page.reload();
  await page.locator('#loading').waitFor({ state: 'detached' });
  if (await resume.isVisible()) await resume.click();
  const upgrade = button(page, 'Upgrade Volley');
  if (await upgrade.isVisible()) await upgrade.click();
  await expect(cost).toBeHidden();
  await showSettings(page);
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await back.click();
  await resume.click();
  await page.mouse.move(840, 395);
  await page.keyboard.press('w');
  await expect(volley.locator('.cooldown-text')).toHaveText(/\d+/);
  await expect(cost).toBeHidden();

  await showSettings(page);
  await toggle.click();
  await back.click();
  await resume.click();
  await expect(cost).toBeVisible();
  await expect(cost).toHaveText('75');
});
