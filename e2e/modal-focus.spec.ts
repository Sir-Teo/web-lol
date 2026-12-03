import { test, expect } from '@playwright/test';
import { writeFileSync } from 'node:fs';
for (const kind of ['offline', 'graphics'] as const)
  test(`${kind} dialog traverses from its initial container focus in both directions`, async ({
    page,
  }, info) => {
    test.setTimeout(120000);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto('/?scene=fixture');
    await page.waitForFunction(() => (window as any).__GAME__?.ready);
    await page.locator('#loading').waitFor({ state: 'detached' });
    await page.evaluate((kind) => {
      const g = (window as any).__GAME__;
      // Inspect actual modal focus after a complete first scene. Graphics state
      // is a HUD fixture here; this is not a WebGL context recovery test.
      g.world.step = () => {};
      g.world.commands = [];
      g.view.render(g.world, 1, g.view.previousElapsed);
      g.view.renderer.setAnimationLoop(null);
      if (kind === 'graphics') g.hud.setGraphicsState('lost');
      else g.hud.toggleModal('offline');
    }, kind);
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeFocused();
    const available = dialog.locator('button:not([disabled]):not([hidden])');
    const count = await available.count();
    expect(count).toBeGreaterThan(1);
    await page.keyboard.press('Shift+Tab');
    await expect(available.last()).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(available.first()).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(available.last()).toBeFocused();
    await dialog.focus();
    await page.keyboard.press('Tab');
    await expect(available.first()).toBeFocused();
    for (let i = 1; i < count; i++) {
      await page.keyboard.press('Tab');
      await expect(available.nth(i)).toBeFocused();
    }
    await page.keyboard.press('Tab');
    await expect(available.first()).toBeFocused();
    const commands = await page.evaluate(() => (window as any).__GAME__.world.commands);
    expect(commands).toEqual([]);
    expect(errors).toEqual([]);
    writeFileSync(
      info.outputPath('modal-focus.json'),
      JSON.stringify({ kind, count, commands, errors }, null, 2) + '\n'
    );
  });

test('settings tab order includes disclosures and sliders without entering closed groups', async ({
  page,
}) => {
  await page.goto('/?scene=fixture');
  await page.locator('#loading').waitFor({ state: 'detached' });
  await page.getByRole('button', { name: 'Pause game' }).click();
  await page.getByRole('button', { name: 'Controls & accessibility', exact: true }).click();

  const summary = page.getByText('Dedicated spell cast keys', { exact: true });
  const firstBinding = page.getByRole('button', { name: 'Bind Ability Q for Quick + indicator' });
  const firstItemMode = page.getByRole('combobox', { name: 'Trinket ward', exact: true });
  await firstItemMode.focus();
  await page.keyboard.press('Shift+Tab');
  await expect(summary).toBeFocused();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await expect(firstBinding).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(summary).toBeFocused();
  await page.keyboard.press('Space');
  await page.keyboard.press('Tab');
  await expect(firstItemMode).toBeFocused();

  const mouse = page.getByRole('slider', { name: 'Camera move speed (Mouse)' });
  const keyboard = page.getByRole('slider', { name: 'Camera move speed (Keyboard)' });
  await page.getByRole('combobox', { name: 'Camera lock mode' }).focus();
  await page.keyboard.press('Tab');
  await expect(mouse).toBeFocused();
  await page.keyboard.press('End');
  await expect(mouse).toHaveAttribute('aria-valuetext', '100%');
  await page.keyboard.press('Tab');
  await expect(keyboard).toBeFocused();
});
