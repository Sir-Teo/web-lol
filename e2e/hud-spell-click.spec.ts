import { expect, test, type Page } from '@playwright/test';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

async function showSettings(page: Page) {
  await page.locator('#pause-button').click();
  await button(page, 'Controls & accessibility').click();
}

async function resume(page: Page) {
  await button(page, 'Back to pause menu').click();
  await button(page, 'Return to the Rift').click();
}

test('disabling HUD spell clicks blocks casts and manual targeting but preserves hotkeys and upgrades', async ({
  page,
}) => {
  const loadFixture = async () => {
    await page.goto('/?scene=fixture');
    await page.waitForFunction(() => (window as any).__GAME__?.ready);
    await page.locator('#loading').waitFor({ state: 'detached' });
    const resumeMatch = button(page, 'Return to the Rift');
    if (await resumeMatch.isVisible()) await resumeMatch.click();
    await page.evaluate(() => {
      const { world, hud } = (window as any).__GAME__;
      world.step = () => {};
      world.commands = [];
      world.gainExperience(660);
      world.player.inventory = ['control-ward', 'health-potion'];
      hud.update(60);
    });
  };
  await loadFixture();
  const option = button(page, 'Disable HUD spell click');
  await showSettings(page);
  await expect(option).toHaveAttribute('aria-pressed', 'false', { timeout: 5000 });
  await option.click();
  await loadFixture();
  await showSettings(page);
  await expect(option).toHaveAttribute('aria-pressed', 'true');
  await resume(page);

  const ability = (slot: string) => page.locator(`[data-ability="${slot}"]`);
  const frame = page.locator('#battlefield');
  const trinket = page.locator('#trinket');
  const ward = page.locator('[data-inventory-slot="0"]');
  const potion = page.locator('[data-inventory-slot="1"]');
  const commands = () => page.evaluate(() => (window as any).__GAME__.world.commands);
  await ability('f').hover();
  await expect(page.locator('#ability-tooltip')).toContainText('Press F to cast.');
  await ability('q').click();
  await ability('f').click();
  await potion.click();
  await trinket.click();
  await expect(frame).not.toHaveClass(/aiming/);
  await ward.click();
  await expect(frame).not.toHaveClass(/aiming/);
  expect(await commands()).toEqual([]);

  await button(page, 'Upgrade Volley').click();
  await page.keyboard.press('q');
  await page.keyboard.press('f');
  await page.keyboard.press('2');
  await page.mouse.move(840, 395);
  await page.keyboard.down('4');
  await expect(frame).toHaveClass(/aiming/);
  await page.keyboard.up('4');
  await page.keyboard.down('1');
  await expect(frame).toHaveClass(/aiming/);
  await page.keyboard.up('1');
  expect(await commands()).toMatchObject([
    { type: 'learn', ability: 'w' },
    { type: 'cast', ability: 'q' },
    { type: 'cast', ability: 'f' },
    { type: 'use-item', slot: 1 },
    { type: 'ward' },
    { type: 'use-item', slot: 0 },
  ]);

  await showSettings(page);
  await option.click();
  await resume(page);
  await potion.click();
  await trinket.click();
  await expect(frame).toHaveClass(/aiming/);
  await page.keyboard.press('Escape');
  await ward.click();
  await expect(frame).toHaveClass(/aiming/);
  expect((await commands()).at(-1)).toMatchObject({ type: 'use-item', slot: 1 });
});

test('disabled HUD Heal stays ready until the keyboard casts it in a live match', async ({
  page,
}) => {
  await page.goto('/');
  await page.locator('#loading').waitFor({ state: 'detached' });
  const heal = page.locator('[data-ability="f"]');
  await expect(heal).toHaveAttribute('aria-label', 'Heal');
  await showSettings(page);
  await button(page, 'Disable HUD spell click').click();
  await resume(page);
  await heal.click();
  const upgrade = button(page, 'Upgrade Volley');
  await upgrade.click();
  await expect(upgrade).toBeHidden();
  await expect(heal).not.toHaveClass(/cooling/);
  await page.keyboard.press('f');
  await expect(heal.locator('.cooldown-text')).toHaveText(/\d+/);
});
