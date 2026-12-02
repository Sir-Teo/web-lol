import { expect, test } from '@playwright/test';
import type { World } from '../src/simulation/world';
import type { Hud } from '../src/ui/hud';

test.use({ reducedMotion: 'no-preference' });

test('live damage flash follows its preference without changing incoming damage', async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const option = button('Screen flash on damage');
  const layer = page.locator('.screen-flash');
  const health = page.getByRole('meter', { name: 'Health', exact: true });
  const ready = () => page.locator('#loading').waitFor({ state: 'detached' });
  const pause = () => page.locator('#pause-button').click();
  const resume = () => button('Return to the Rift').click();
  const back = () => button('Back to pause menu').click();
  const controls = () => button('Controls & accessibility').click();
  const practice = () => page.locator('#practice-button').click();
  const data: { mode: string; before: number; after: number; peakOpacity: number }[] = [];

  await page.goto('/');
  await ready();
  await expect(layer).toHaveAttribute('aria-hidden', 'true');
  await expect(layer).toHaveCSS('pointer-events', 'none');
  await expect(layer).toHaveCSS('opacity', '0');
  expect(await layer.boundingBox()).toEqual({ x: 0, y: 0, ...page.viewportSize() });
  await layer.evaluate((element: HTMLElement) => {
    element.dataset.peakOpacity = '0';
    const sample = () => {
      if (!element.isConnected) return;
      element.dataset.peakOpacity = String(
        Math.max(Number(element.dataset.peakOpacity), Number(getComputedStyle(element).opacity))
      );
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });
  const currentHealth = async () => Number(await health.getAttribute('aria-valuenow'));
  const peakOpacity = async () => Number(await layer.getAttribute('data-peak-opacity'));
  const sustainHit = async (mode: string, enabled: boolean) => {
    const before = await currentHealth();
    await layer.evaluate((element: HTMLElement) => {
      element.dataset.peakOpacity = '0';
    });
    await resume();
    await expect.poll(currentHealth, { timeout: 25_000 }).toBeLessThan(before - 12);
    if (enabled) await expect.poll(peakOpacity).toBeGreaterThan(0.1);
    const after = await currentHealth();
    await layer.evaluate(
      () =>
        new Promise<void>((done) => {
          requestAnimationFrame(() => requestAnimationFrame(() => done()));
        })
    );
    const peak = await peakOpacity();
    if (!enabled) expect(peak).toBe(0);
    data.push({ mode, before, after, peakOpacity: peak });
  };

  await pause();
  await controls();
  await expect(option).toHaveAttribute('aria-pressed', 'true');
  await button('Enable HUD Animations').click();
  await back();
  await resume();
  await practice();
  await button('Max level (18)').click();
  await resume();

  // Follow the authored mid lane into range of the red outer turret.
  const minimap = page.locator('#minimap');
  const bounds = await minimap.boundingBox();
  if (!bounds) throw new Error('Expected the Rift minimap to be visible');
  await minimap.click({
    button: 'right',
    position: { x: bounds.width * 0.58, y: bounds.height * 0.418 },
  });
  await practice();
  await button('Advance 30s').click();
  expect(await peakOpacity()).toBe(0);
  await sustainHit('enabled with HUD animations off', true);

  await pause();
  await expect(layer).toHaveCSS('opacity', '0');
  await controls();
  await option.focus();
  await page.keyboard.press('Space');
  await expect(option).toHaveAttribute('aria-pressed', 'false');
  await back();
  await sustainHit('disabled', false);

  await practice();
  await button('Restore health & mana').click();
  await resume();
  await pause();
  await controls();
  await option.click();
  const reduced = page.locator('[data-action="toggle-reduced-motion"]');
  await reduced.click();
  await back();
  await sustainHit('in-app reduced motion', false);

  await pause();
  await controls();
  await reduced.click();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await back();
  await sustainHit('browser reduced motion', false);

  await pause();
  await controls();
  await option.click();
  await page.reload();
  await ready();
  await controls();
  await expect(option).toHaveAttribute('aria-pressed', 'false');
  await button('Reset defaults').click();
  await pause();
  await controls();
  await expect(option).toHaveAttribute('aria-pressed', 'true');
  expect(errors).toEqual([]);
  await info.attach('damage-flash samples', {
    body: JSON.stringify(data),
    contentType: 'application/json',
  });
});

test('fixture damage flash ignores other recipients and does not replay or stack hits', async ({
  page,
}) => {
  await page.goto('/?scene=fixture');
  await page.locator('#loading').waitFor({ state: 'detached' });
  const result = await page.evaluate(() => {
    const { world, hud, setPaused } = (
      window as Window & {
        __GAME__: { world: World; hud: Hud; setPaused: (paused: boolean) => void };
      }
    ).__GAME__;
    setPaused(true);
    hud.paused = false;
    const overlay = document.querySelector<HTMLElement>('.screen-flash')!;
    const enemy = world.units.find((unit) => unit.kind === 'champion' && unit.team === 'red');
    if (!enemy) throw new Error('Expected an enemy champion in the fixture');
    const hitPlayer = () => world.damage(enemy, world.hero, 10, 'true');
    const paint = () => {
      hud.update(null);
      return overlay.getAnimations();
    };
    world.damage(world.hero, enemy, 10, 'true');
    world.emit('damage', world.hero, { unit: world.hero.id, value: 0 });
    const unrelated = paint().length;
    hitPlayer();
    const [first] = paint();
    hitPlayer();
    const repeated = paint();
    hud.paused = true;
    hitPlayer();
    const paused = paint().length;
    hud.paused = false;
    const afterPause = paint().length;
    const cancelled = first?.playState === 'idle';
    hitPlayer();
    const fresh = paint().length;
    hud.setWorld(world, true);
    hitPlayer();
    const replay = paint().length;
    hud.setWorld(world);
    const afterReplay = paint().length;
    return {
      unrelated,
      coalesced: repeated.length === 1 && repeated[0] === first,
      cancelled,
      paused,
      afterPause,
      fresh,
      replay,
      afterReplay,
    };
  });
  expect(result).toEqual({
    unrelated: 0,
    coalesced: true,
    cancelled: true,
    paused: 0,
    afterPause: 0,
    fresh: 1,
    replay: 0,
    afterReplay: 0,
  });
});
