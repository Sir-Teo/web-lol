import { expect, test, type Page } from '@playwright/test';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const ready = (page: Page) => page.locator('#loading').waitFor({ state: 'detached' });
const highlighted = (page: Page) => page.locator('.spell-learn[data-recommended]');

async function openControls(page: Page) {
  await page.locator('#pause-button').click();
  await button(page, 'Controls & accessibility').click();
}

test.use({ reducedMotion: 'no-preference' });

test('spell recommendations guide but never restrict learning, persist, and respect reduced motion', async ({
  page,
}) => {
  await page.goto('/');
  await ready(page);
  const recommendation = highlighted(page);
  const option = button(page, 'Show Spell Recommendation');
  const volley = button(page, 'Upgrade Volley');
  const hawkshot = button(page, 'Upgrade Hawkshot');
  const resume = button(page, 'Return to the Rift');
  const pulse = () =>
    volley.evaluate((element) => getComputedStyle(element, '::after').animationName);
  const glow = () => volley.evaluate((element) => getComputedStyle(element, '::after').boxShadow);

  await expect(recommendation).toHaveAttribute('data-learn', 'w');
  await expect(volley).toHaveAccessibleDescription('Recommended upgrade');
  await expect.poll(pulse).not.toBe('none');
  await expect(hawkshot).toBeVisible();
  await expect(button(page, 'Upgrade Enchanted Crystal Arrow')).toBeHidden();

  await page.keyboard.press('Control+q');
  await expect(
    page.locator('.ability-slot:has([data-learn="q"]) .spell-ranks .learned')
  ).toHaveCount(1);
  await expect(recommendation).toHaveCount(0);

  await page.locator('#practice-button').click();
  await button(page, 'Level up (+1)').click();
  await resume.click();
  await expect(recommendation).toHaveAttribute('data-learn', 'w');
  await expect(button(page, "Upgrade Ranger's Focus")).toBeHidden();
  await expect(hawkshot).toBeVisible();

  await openControls(page);
  await expect(option).toHaveAttribute('aria-pressed', 'true');
  await option.click();
  await expect(recommendation).toHaveCount(0);
  await expect(volley).toBeVisible();
  await expect(hawkshot).toBeVisible();
  await button(page, 'Back to pause menu').click();
  await button(page, 'Save match').click();

  await page.reload();
  await ready(page);
  if (await resume.isVisible()) await resume.click();
  await openControls(page);
  await expect(option).toHaveAttribute('aria-pressed', 'false');
  await expect(recommendation).toHaveCount(0);
  await option.click();
  await expect(recommendation).toHaveAttribute('data-learn', 'w');

  const motion = page.locator('[data-action="toggle-reduced-motion"]');
  await motion.click();
  await expect(motion).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(pulse).toBe('none');
  await expect.poll(glow).not.toBe('none');
  await motion.click();
  await expect.poll(pulse).not.toBe('none');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(pulse).toBe('none');
  await expect.poll(glow).not.toBe('none');
  await expect(volley).toHaveAccessibleDescription('Recommended upgrade');
});

test('Ahri uses the frozen player recommendation rather than the bot opening', async ({ page }) => {
  await page.goto('/');
  await ready(page);
  await page.locator('#pause-button').click();
  await button(page, 'New match').click();
  await page
    .getByRole('group', { name: 'Choose your champion' })
    .getByRole('button', {
      name: 'Ahri',
      exact: true,
    })
    .click();
  await Promise.all([page.waitForEvent('load'), button(page, 'Start practice').click()]);
  await ready(page);
  await button(page, 'Return to the Rift').click();
  const foxFire = button(page, 'Upgrade Fox-Fire');
  await expect(highlighted(page)).toHaveAttribute('data-learn', 'w');
  await expect(foxFire).toHaveAccessibleDescription('Recommended upgrade');
  await expect(button(page, 'Upgrade Orb of Deception')).toBeVisible();
  await foxFire.click();
  await expect(
    page.locator('.ability-slot:has([data-learn="w"]) .spell-ranks .learned')
  ).toHaveCount(1);
  await expect(highlighted(page)).toHaveCount(0);
});
