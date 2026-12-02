import { expect, test } from '@playwright/test';

test('only explicit target orders open the target frame when enabled', async ({ page }) => {
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const ready = () => page.locator('#loading').waitFor({ state: 'detached' });
  const pause = () => page.locator('#pause-button').click();
  const resume = button('Return to the Rift');
  const toggle = button('Show Target Frame on attack');
  const frame = page.locator('#target-panel');
  const name = page.locator('#target-name');
  const dummy = page.locator('.unit-bar.red.dummy');
  const battlefield = page.locator('#battlefield');
  const controls = async () => {
    await pause();
    await button('Controls & accessibility').click();
  };
  const closeControls = async () => {
    await button('Back to pause menu').click();
    await resume.click();
  };
  const hitDummy = async () => {
    await expect(dummy).toBeVisible();
    const bar = await dummy.boundingBox();
    if (!bar) throw new Error('Expected the practice dummy overhead bar');
    const x = Math.round(bar.x + bar.width / 2);
    for (const below of [18, 30, 8, 42]) {
      const y = Math.round(bar.y + bar.height + below);
      await page.mouse.move(x, y);
      if (await battlefield.evaluate((element) => element.classList.contains('enemy-hover')))
        return { x, y };
    }
    throw new Error('Expected a hittable practice dummy below its overhead bar');
  };
  const targetClick = async (mouseButton: 'left' | 'right') => {
    const { x, y } = await hitDummy();
    await page.mouse.click(x, y, { button: mouseButton });
  };
  const ground = { x: 1040, y: 465 };
  const expectDummyFrame = async () => {
    await expect(frame).toBeVisible();
    await expect(name).toHaveText('Target dummy');
  };
  const clearSelection = async () => {
    await page.mouse.click(ground.x, ground.y);
    await expect(frame).toBeHidden();
  };

  await page.goto('/');
  await ready();
  await pause();
  await button('New match').click();
  await Promise.all([page.waitForEvent('load'), button('Start practice').click()]);
  await ready();
  await resume.click();
  await button('Toggle camera lock').click();
  await targetClick('right');
  await expect
    .poll(() =>
      dummy
        .locator('.unit-hp > i')
        .evaluate((element: HTMLElement) => parseFloat(element.style.width))
    )
    .toBeLessThan(100);
  await page.keyboard.press('s');
  await expect(frame).toBeHidden();
  await targetClick('left');
  await expectDummyFrame();
  await clearSelection();

  await controls();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await toggle.click();
  await closeControls();
  await targetClick('right');
  await expectDummyFrame();
  await page.mouse.click(ground.x, ground.y, { button: 'right' });
  await page.keyboard.press('s');
  await expectDummyFrame();
  await clearSelection();

  await hitDummy();
  await page.keyboard.press('a');
  await expect(battlefield).toHaveClass(/aiming/);
  await expect(frame).toBeHidden();
  await targetClick('left');
  await expect(battlefield).not.toHaveClass(/aiming/);
  await expectDummyFrame();
  await page.keyboard.press('s');
  await clearSelection();

  await page.mouse.move(ground.x, ground.y);
  await expect(battlefield).not.toHaveClass(/enemy-hover/);
  await page.mouse.down({ button: 'right' });
  try {
    await expect(frame).toBeHidden();
    await hitDummy();
    await expectDummyFrame();
  } finally {
    await page.mouse.up({ button: 'right' });
  }
  await page.keyboard.press('s');

  await page.reload();
  await ready();
  await resume.click();
  await controls();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  const instant = page.locator('[data-setting-attack-move="quick"]');
  await instant.click();
  await closeControls();
  await button('Toggle camera lock').click();
  await expect(frame).toBeHidden();
  await hitDummy();
  await page.keyboard.press('a');
  await expectDummyFrame();
  await page.keyboard.press('s');
  await clearSelection();

  await controls();
  await toggle.click();
  await closeControls();
  await targetClick('right');
  await expect(frame).toBeHidden();
});
