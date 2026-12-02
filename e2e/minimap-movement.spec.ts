import { expect, test, type Page } from '@playwright/test';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

async function loadFixture(page: Page) {
  await page.goto('/?scene=fixture');
  await page.waitForFunction(() => (window as any).__GAME__?.ready);
  await page.locator('#loading').waitFor({ state: 'detached' });
  return page.evaluate(() => {
    const { world, view, hud, setPaused } = (window as any).__GAME__;
    hud.closeModal();
    setPaused(false);
    world.step = () => {};
    world.commands = [];
    view.locked = true;
    return world.battlefield.half;
  });
}

async function openSettings(page: Page) {
  await page.locator('#pause-button').click();
  await button(page, 'Controls & accessibility').click();
}

async function resume(page: Page) {
  await button(page, 'Back to pause menu').click();
  await button(page, 'Return to the Rift').click();
}

test('disabling minimap movement preserves camera navigation and minimap spell targeting', async ({
  page,
}) => {
  const option = button(page, 'Allow minimap movement');
  await loadFixture(page);
  await openSettings(page);
  await expect(option).toHaveAttribute('aria-pressed', 'true', { timeout: 5000 });
  await option.click();
  await button(page, 'Quick attack-move').click();
  const half = await loadFixture(page);
  await openSettings(page);
  await expect(option).toHaveAttribute('aria-pressed', 'false');
  await resume(page);

  const map = page.locator('#minimap');
  await expect(map).toHaveAttribute(
    'aria-label',
    'Minimap. Left-click or drag to move the camera.'
  );
  const bounds = await map.boundingBox();
  if (!bounds) throw new Error('Expected the minimap to have a visible rectangle');
  const at = (u: number, v: number) => ({
    x: Math.round(bounds.x + bounds.width * u),
    y: Math.round(bounds.y + bounds.height * v),
  });
  const project = ({ x, y }: { x: number; y: number }) => ({
    x: ((x - bounds.x) / bounds.width - 0.5) * half * 2,
    y: ((y - bounds.y) / bounds.height - 0.5) * half * 2,
  });
  const target = at(0.73, 0.3);
  const point = project(target);
  const commands = () => page.evaluate(() => (window as any).__GAME__.world.commands);
  const center = () => page.evaluate(() => (window as any).__GAME__.view.center);
  const initialCamera = await center();
  const rightClickMap = () => page.mouse.click(target.x, target.y, { button: 'right' });
  await rightClickMap();
  await page.keyboard.down('Shift');
  await rightClickMap();
  await page.keyboard.up('Shift');
  await page.keyboard.press('a');
  expect(await commands()).toEqual([]);
  expect(await center()).toEqual(initialCamera);

  await page.keyboard.down('e');
  await rightClickMap();
  await expect(page.locator('#battlefield')).toHaveClass(/aiming/);
  await page.keyboard.up('e');
  expect(await commands()).toMatchObject([{ type: 'cast', ability: 'e', point }]);
  expect(await center()).toEqual(initialCamera);
  await page.mouse.down();
  await expect.poll(center).toEqual(point);
  const end = at(0.62, 0.4);
  await page.mouse.move(end.x, end.y);
  await expect.poll(center).toEqual(project(end));
  await page.mouse.up();
  expect(await commands()).toHaveLength(1);
  await page.mouse.click(840, 395, { button: 'right' });
  expect((await commands()).at(-1)).toMatchObject({ type: 'order', order: { type: 'move' } });

  await openSettings(page);
  await option.click();
  await resume(page);
  await expect(map).toHaveAttribute('aria-label', /right-click to move your champion/);
  await page.keyboard.down('e');
  await rightClickMap();
  await page.keyboard.up('e');
  await page.keyboard.press('a');
  expect((await commands()).slice(2)).toMatchObject([
    { type: 'order', order: { type: 'move', point } },
    { type: 'order', order: { type: 'attackMove', point } },
  ]);
});

test('a disabled minimap move cannot interrupt a live recall channel', async ({ page }) => {
  await page.goto('/');
  await page.locator('#loading').waitFor({ state: 'detached' });
  const recall = page.locator('.recall-progress');
  const map = page.locator('#minimap');
  const rightClick = () => map.click({ button: 'right', position: { x: 95, y: 75 } });
  await page.keyboard.press('b');
  await expect(recall).toBeVisible();
  await rightClick();
  await expect(recall).toBeHidden();
  await page.keyboard.press('s');

  await openSettings(page);
  await button(page, 'Allow minimap movement').click();
  await resume(page);
  await page.keyboard.press('b');
  await expect(recall).toBeVisible();
  const progress = recall.locator('i');
  const before = await progress.getAttribute('style');
  await rightClick();
  await expect.poll(() => progress.getAttribute('style')).not.toBe(before);
  await expect(recall).toBeVisible();
  await page.mouse.click(840, 395, { button: 'right' });
  await expect(recall).toBeHidden();
});
