import { expect, test, type Page } from '@playwright/test';

type MinimapTimers = Window & { minimapTimers: { text: string; x: number; y: number }[] };

test('playtest Baron enters the pit, can be secured with F and restores its respawn', async ({
  page,
}) => {
  test.setTimeout(420_000);
  const requests: string[] = [];
  const errors: string[] = [];
  page.on('request', (request) => requests.push(new URL(request.url()).pathname));
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    const state = window as MinimapTimers;
    state.minimapTimers = [];
    const ctx = CanvasRenderingContext2D.prototype;
    ctx.fillRect = new Proxy(ctx.fillRect, {
      apply(target, context: CanvasRenderingContext2D, args) {
        if (context.canvas.id === 'minimap' && args[2] === context.canvas.width)
          state.minimapTimers = [];
        return Reflect.apply(target, context, args);
      },
    });
    ctx.fillText = new Proxy(ctx.fillText, {
      apply(target, context: CanvasRenderingContext2D, args) {
        const [text, x, y] = args;
        if (context.canvas.id === 'minimap') state.minimapTimers.push({ text, x, y });
        return Reflect.apply(target, context, args);
      },
    });
  });
  const ready = async (target: Page) => {
    await target.waitForFunction(() => (window as any).__GAME__?.ready, null, { timeout: 120_000 });
    await target.locator('#loading').waitFor({ state: 'detached' });
  };
  // The test reloads during asset warmup and skips the minutes that normally load camp rigs.
  const warmScheduledRigs = () =>
    page.evaluate(async () => {
      const { RIFT_CAMPS } = await import('/src/content/rift-camps.ts');
      const { loadReferenceModels } = await import('/src/render/models.ts');
      await loadReferenceModels(
        [
          'baron',
          'scuttler',
          'dragon-fire',
          'elder-dragon',
          'voidgrub',
          'riftherald',
          ...RIFT_CAMPS.flatMap((camp) => camp.members.map((member) => member.species)),
        ],
        false,
        false,
        false,
        false,
        false,
        [],
        true
      );
    });
  await page.goto('/?scene=roster-rift&objectives=baron');
  await ready(page);
  expect(requests.some((path) => path.endsWith('/sru-baron-base.glb'))).toBe(true);
  expect(requests.some((path) => path.includes('/assets/audio/baron-basic/'))).toBe(false);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const scoreboard = page.getByRole('region', { name: 'Baron Nashor' });
  await page.keyboard.down('Tab');
  await expect(scoreboard).toHaveText(/^Baron Nashor in (20:00|19:\d\d)$/);
  await page.keyboard.up('Tab');
  await button('Pause game').click();
  await button('New match').click();
  await page.getByRole('group', { name: 'F spell' }).getByRole('button', { name: 'Smite' }).click();
  await warmScheduledRigs();
  await Promise.all([page.waitForEvent('load'), button('Start 5v5 match').click()]);
  await ready(page);
  await button('Return to the Rift').click();

  const topPit = await page.evaluate(async () => {
    const { world, setPaused, repaint } = (window as any).__GAME__;
    const { RIFT_BARON } = await import('/src/content/baron.ts');
    const { EPIC_OBJECTIVE_TIMING } = await import('/src/content/epic-objectives.ts');
    setPaused(true);
    world.tick = EPIC_OBJECTIVE_TIMING.heraldDespawnTick;
    repaint();
    return {
      x: (RIFT_BARON.point.x / (world.battlefield.half * 2) + 0.5) * 256,
      y: (RIFT_BARON.point.y / (world.battlefield.half * 2) + 0.5) * 256,
    };
  });
  const baronLabels = () =>
    page.evaluate(
      (point) =>
        (window as MinimapTimers).minimapTimers
          .filter(({ x, y }) => Math.abs(x - point.x) < 0.01 && Math.abs(y - point.y) < 0.01)
          .map(({ text }) => text),
      topPit
    );
  await expect.poll(baronLabels).toEqual(['0:15']);
  await expect(scoreboard).toBeHidden();

  await warmScheduledRigs();
  const boss = await page.evaluate(async () => {
    const { world: w, repaint, hud } = (window as any).__GAME__;
    const { RIFT_BARON } = await import('/src/content/baron.ts');
    for (const unit of w.units) unit.ai = false;
    w.nextWaveTick = 1_000_000_000;
    w.tick = RIFT_BARON.firstReadyTick - 1;
    w.step();
    const baron = w.unit(w.riftBaron.unitId);
    hud.scoreboard(true);
    repaint();
    return {
      id: baron.id,
      visible: w.visible(baron),
      beforeScouting: hud.root.querySelector('[aria-label="Baron Nashor"]').textContent,
    };
  });
  expect(boss.visible).toBe(false);
  expect(boss.beforeScouting).toBe('Scout the top river pit for Baron Nashor.');
  await expect.poll(baronLabels).toEqual([]);

  const point = await page.evaluate((id) => {
    const { world: w, view, hud } = (window as any).__GAME__;
    const baron = w.unit(id);
    const approach = w.battlefield.reachable({ x: baron.x + 450, y: baron.y }, w.hero.radius);
    Object.assign(w.hero, approach, { previous: { ...approach } });
    w.damage(w.hero, baron, baron.maxHp - 100, 'true');
    view.recenter(w.hero);
    view.render(w, 1, view.previousElapsed);
    hud.scoreboard(true);
    return { ...view.screenPoint(baron, 0.65), rig: view.models.get(id).referenceAsset };
  }, boss.id);
  expect(point.rig).toBe('sru-baron-base');
  await expect(scoreboard).toHaveText('Baron Nashor in sight');
  await page.keyboard.press('Escape');
  await button('Return to the Rift').click();
  await page.mouse.move(point.x, point.y);
  await page.keyboard.press('f');
  await expect(page.locator('#toast')).toHaveText('Your team slew Baron Nashor. +150 gold');
  await expect(page.locator('#baron-buff')).toBeVisible();
  await expect.poll(baronLabels).toEqual(['2m+']);
  await expect(page.locator('#baron-buff')).toHaveAttribute('aria-label', /50% more damage/);
  await page.keyboard.down('Tab');
  await expect(scoreboard).toHaveText(/^Baron Nashor respawns in (6:00|5:\d\d)$/);
  await page.keyboard.up('Tab');
  await page.keyboard.press('Escape');
  await button('Save match').click();
  await expect(page.locator('#toast')).toHaveText('Match saved on this browser.', {
    timeout: 30_000,
  });
  const snapshot = (target: Page) =>
    target.evaluate(() => (window as any).__GAME__.world.snapshot());
  const saved = await snapshot(page);
  const url = page.url();
  const context = page.context();
  await page.close();
  const reopened = await context.newPage();
  reopened.on('pageerror', (error) => errors.push(error.message));
  await reopened.goto(url);
  await ready(reopened);
  expect(await snapshot(reopened)).toBe(saved);
  await expect(reopened.locator('#baron-buff')).toBeVisible();
  expect(errors).toEqual([]);
});
