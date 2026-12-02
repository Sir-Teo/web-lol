import { expect, test } from '@playwright/test';

test.use({ reducedMotion: 'no-preference' });

test('HUD animation toggle changes live mana transitions and respects reduced motion', async ({
  page,
}) => {
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const toggle = button('Enable HUD Animations');
  const resume = button('Return to the Rift');
  const back = button('Back to pause menu');
  const fills = page.locator('#health-fill, #mana-fill');
  const manaFill = page.locator('#mana-fill');
  const mana = page.getByRole('meter', { name: 'Mana', exact: true });
  const durations = () =>
    fills.evaluateAll((elements) =>
      elements.map((element) => {
        const duration = getComputedStyle(element).transitionDuration;
        return parseFloat(duration) * (duration.endsWith('ms') ? 1 : 1000);
      })
    );
  const ready = () => page.locator('#loading').waitFor({ state: 'detached' });
  const open = async () => {
    await page.locator('#pause-button').click();
    await button('Controls & accessibility').click();
  };
  const spendAndRefill = async (animates: boolean) => {
    const maxMana = await mana.getAttribute('aria-valuemax');
    if (!maxMana) throw new Error('Expected the mana meter maximum');
    await page.mouse.move(840, 395);
    await page.keyboard.press('w');
    await expect(mana).not.toHaveAttribute('aria-valuenow', maxMana);
    await page.locator('#practice-button').click();
    await expect.poll(() => manaFill.evaluate((element) => element.getAnimations().length)).toBe(0);
    await manaFill.evaluate((element: HTMLElement) => {
      delete element.dataset.refillAnimated;
      const observer = new MutationObserver(() => {
        if (element.style.width !== '100%') return;
        const animated = element
          .getAnimations()
          .some(
            (animation) =>
              'transitionProperty' in animation && animation.transitionProperty === 'width'
          );
        element.dataset.refillAnimated = String(animated);
        observer.disconnect();
      });
      observer.observe(element, { attributeFilter: ['style'] });
    });
    await button('Restore health & mana').click();
    await expect(mana).toHaveAttribute('aria-valuenow', maxMana);
    await expect(manaFill).toHaveAttribute('data-refill-animated', String(animates));
  };

  await page.goto('/');
  await ready();
  await button('Upgrade Volley').click();
  expect(await durations()).toEqual([80, 80]);
  await spendAndRefill(true);
  // Resetting cooldowns while paused does not finish Volley's pending windup.
  await button('Advance 30s').click();
  await button('Reset cooldowns').click();
  await resume.click();

  await open();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await toggle.click();
  expect(await durations()).toEqual([0, 0]);
  await back.click();
  await resume.click();
  await spendAndRefill(false);

  await page.reload();
  await ready();
  expect(await durations()).toEqual([0, 0]);
  if (await resume.isVisible()) await resume.click();
  await open();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await toggle.click();
  expect(await durations()).toEqual([80, 80]);

  const reduced = page.locator('[data-action="toggle-reduced-motion"]');
  await reduced.click();
  expect((await durations()).every((duration) => duration <= 0.01)).toBe(true);
  await reduced.click();
  expect(await durations()).toEqual([80, 80]);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await durations()).toEqual([0, 0]);
});
