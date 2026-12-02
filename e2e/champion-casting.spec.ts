import { expect, test, type Page } from '@playwright/test';

async function waitForGame(page: Page) {
  await page.waitForFunction(() => (window as any).__GAME__?.ready);
  await page.locator('#loading').waitFor({ state: 'detached' });
}

async function openControls(page: Page) {
  const controls = page.getByRole('button', { name: 'Controls & accessibility', exact: true });
  if (!(await controls.isVisible())) await page.locator('#pause-button').click();
  await controls.click();
}

test('per-slot cast modes persist and dispatch on press, release, or click', async ({ page }) => {
  test.setTimeout(30000);
  await page.goto('/?scene=fixture');
  await waitForGame(page);
  await openControls(page);

  const w = page.getByRole('combobox', { name: 'Ability W', exact: true });
  const e = page.getByRole('combobox', { name: 'Ability E', exact: true });
  const r = page.getByRole('combobox', { name: 'Ultimate R', exact: true });
  const d = page.getByRole('combobox', { name: 'Summoner D', exact: true });
  const f = page.getByRole('combobox', { name: 'Summoner F', exact: true });
  await expect(w).toHaveValue('', { timeout: 5000 });
  await w.focus();
  await page.keyboard.press('Tab');
  await expect(e).toBeFocused();
  await w.selectOption('quick');
  await e.selectOption('normal');
  await f.selectOption('normal');
  await page.getByRole('button', { name: 'Rebind Ability W' }).click();
  await page.keyboard.press('z');
  await page.evaluate(() => {
    const key = 'rift.player-settings.v1';
    const settings = JSON.parse(localStorage.getItem(key)!);
    settings.castModeOverrides.r = 'invalid';
    settings.castModeOverrides.d = 'normal';
    localStorage.setItem(key, JSON.stringify(settings));
  });

  await page.reload();
  await waitForGame(page);
  await openControls(page);
  await expect(w).toHaveValue('quick');
  await expect(e).toHaveValue('normal');
  await expect(r).toHaveValue('');
  await expect(f).toHaveValue('normal');
  await e.focus();
  await page.keyboard.press('Escape');
  await expect(e).toBeHidden();

  await page.evaluate(() => {
    // Keep commands at the input boundary so cooldowns and ranks cannot hide a gesture error.
    const world = (window as any).__GAME__.world;
    world.step = () => {};
    world.gainExperience(1e6);
    world.learnSpell('w');
    world.commands = [];
  });
  await page.locator('[data-ability="w"]').hover();
  await expect(page.locator('#ability-tooltip')).toContainText('Aim, then press Z to cast.');
  const abilities = () =>
    page.evaluate(() =>
      (window as any).__GAME__.world.commands.map(
        ({ type, ability }: { type: string; ability?: string }) => [type, ability]
      )
    );
  const canvas = page.locator('#battlefield');
  const start = { x: 760, y: 360 };
  const end = { x: 860, y: 400 };
  await page.mouse.move(start.x, start.y);
  await page.keyboard.down('z');
  expect(await abilities()).toEqual([['cast', 'w']]);
  await expect(canvas).not.toHaveClass(/aiming/);
  await page.keyboard.up('z');

  await page.keyboard.press('e');
  await expect(canvas).toHaveClass(/aiming/);
  expect(await abilities()).toEqual([['cast', 'w']]);
  await page.mouse.click(start.x, start.y);
  expect(await abilities()).toEqual([
    ['cast', 'w'],
    ['cast', 'e'],
  ]);

  await page.keyboard.down('r');
  await expect(canvas).toHaveClass(/aiming/);
  expect(await abilities()).toEqual([
    ['cast', 'w'],
    ['cast', 'e'],
  ]);
  await page.mouse.move(end.x, end.y);
  await page.keyboard.up('r');
  const releasedAtCursor = await page.evaluate(({ x, y }) => {
    const { world, view } = (window as any).__GAME__;
    return { point: world.commands.at(-1)?.point, expected: view.worldPoint(x, y) };
  }, end);
  expect(releasedAtCursor.point).toEqual(releasedAtCursor.expected);

  await page.keyboard.down('f');
  expect(await abilities()).toEqual([
    ['cast', 'w'],
    ['cast', 'e'],
    ['cast', 'r'],
    ['cast', 'f'],
  ]);
  await expect(canvas).not.toHaveClass(/aiming/);
  await page.keyboard.up('f');

  await page.mouse.move(start.x, start.y);
  await page.keyboard.down('d');
  const flash = await page.evaluate(({ x, y }) => {
    const { world, view } = (window as any).__GAME__;
    return { command: world.commands.at(-1), expected: view.worldPoint(x, y) };
  }, start);
  expect(flash.command).toMatchObject({ type: 'cast', ability: 'd', point: flash.expected });
  await expect(canvas).not.toHaveClass(/aiming/);
  await page.mouse.move(end.x, end.y);
  await page.keyboard.up('d');
  expect((await abilities()).filter(([, ability]) => ability === 'd')).toHaveLength(1);

  await openControls(page);
  await expect(d).toHaveValue('quick');
  await expect(d).toBeDisabled();
  await w.selectOption('');
  await expect(e).toHaveValue('normal');
  await page.getByRole('button', { name: 'Reset defaults' }).click();
  await expect(page.getByRole('status')).toContainText(
    'Controls and accessibility reset to defaults.'
  );
  await openControls(page);
  await expect(e).toHaveValue('');
  await expect(f).toHaveValue('');
});

test('a next cast key commits the held indicator at the current pointer exactly once', async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem('rift.player-settings.v1', JSON.stringify({ castHeldOnNextInput: true }));
  });
  await page.goto('/?scene=fixture');
  await waitForGame(page);
  const resume = page.getByRole('button', { name: 'Return to the Rift', exact: true });
  if (await resume.isVisible()) await resume.click();
  await page.evaluate(() => {
    const world = (window as any).__GAME__.world;
    world.step = () => {};
    world.commands = [];
    world.player.inventory[0] = 'control-ward';
  });
  const commands = () => page.evaluate(() => (window as any).__GAME__.world.commands);
  await page.mouse.move(760, 360);
  await page.keyboard.down('w');
  expect(await commands()).toEqual([]);
  await page.keyboard.press('2'); // An empty item position isn't a cast.
  expect(await commands()).toEqual([]);

  await page.mouse.move(860, 400);
  const point = await page.evaluate(() => (window as any).__GAME__.view.worldPoint(860, 400));
  await page.keyboard.down('e');
  expect(await commands()).toMatchObject([{ type: 'cast', ability: 'w', point }]);
  await page.keyboard.up('w');
  expect(await commands()).toHaveLength(1);
  await page.keyboard.down('1');
  expect(await commands()).toMatchObject([
    { type: 'cast', ability: 'w' },
    { type: 'cast', ability: 'e', point },
  ]);
  await page.keyboard.down('f');
  expect(await commands()).toMatchObject([
    { type: 'cast', ability: 'w' },
    { type: 'cast', ability: 'e' },
    { type: 'use-item', slot: 0, point },
    { type: 'cast', ability: 'f' },
  ]);
  await page.keyboard.up('e');
  await page.keyboard.up('1');
  await page.keyboard.up('f');
  expect(await commands()).toHaveLength(4);

  await page.evaluate(() => ((window as any).__GAME__.world.commands = []));
  await page.keyboard.down('w');
  await page.keyboard.down('4');
  await page.keyboard.down('d');
  expect(await commands()).toMatchObject([
    { type: 'cast', ability: 'w', point },
    { type: 'ward', point },
    { type: 'cast', ability: 'd', point },
  ]);
  await page.keyboard.up('w');
  await page.keyboard.up('4');
  await page.keyboard.up('d');
  expect(await commands()).toHaveLength(3);

  await page.evaluate(() => ((window as any).__GAME__.world.commands = []));
  await page.locator('#trinket').click();
  await page.mouse.move(860, 400);
  await page.keyboard.press('f');
  expect(await commands()).toMatchObject([{ type: 'cast', ability: 'f' }]);
});

test('cast-on-next-key is opt-in and does not commit normal casts', async ({ page }) => {
  await page.goto('/?scene=fixture');
  await waitForGame(page);
  await openControls(page);
  const toggle = page.getByRole('button', {
    name: 'Cast held spell on next cast key',
    exact: true,
  });
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await toggle.click();
  await page.getByRole('combobox', { name: 'Ability W', exact: true }).selectOption('normal');
  await page.reload();
  await waitForGame(page);
  await openControls(page);
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Back to pause menu' }).click();
  await page.getByRole('button', { name: 'Return to the Rift', exact: true }).click();
  await page.evaluate(() => {
    const world = (window as any).__GAME__.world;
    world.step = () => {};
    world.commands = [];
  });
  await page.mouse.move(760, 360);
  await page.keyboard.press('w');
  await page.keyboard.press('f');
  const spells = () =>
    page.evaluate(() =>
      (window as any).__GAME__.world.commands.map(({ ability }: { ability: string }) => ability)
    );
  expect(await spells()).toEqual(['f']);
  await page.mouse.click(760, 360);
  expect(await spells()).toEqual(['f', 'w']);
  await openControls(page);
  await page.getByRole('button', { name: 'Reset defaults' }).click();
  await openControls(page);
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
});

test('a second cast key starts Volley cooldown before W is released', async ({ page }) => {
  await page.goto('/');
  await page.locator('#loading').waitFor({ state: 'detached' });
  await openControls(page);
  await page.getByRole('button', { name: 'Cast held spell on next cast key' }).click();
  await page.getByRole('button', { name: 'Back to pause menu' }).click();
  await page.getByRole('button', { name: 'Return to the Rift', exact: true }).click();
  const learn = page.locator('[data-learn="w"]');
  await learn.click();
  await expect(learn).toBeHidden();

  const canvas = page.locator('#battlefield');
  const cooldown = page.locator('[data-ability="w"] .cooldown-text');
  await page.mouse.move(900, 395);
  await page.keyboard.down('w');
  await expect(canvas).toHaveClass(/aiming/);
  await expect(cooldown).toBeEmpty();
  await page.keyboard.press('f');
  await expect(cooldown).toHaveText(/^[1-9]\d*$/);
  await expect(canvas).not.toHaveClass(/aiming/);
  await page.keyboard.up('w');
});

test('targeted item and trinket keys use independent cast modes', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'rift.player-settings.v1',
      JSON.stringify({
        castMode: 'normal',
        castHeldOnNextInput: true,
        castModeOverrides: { item0: 'quick', item1: 'normal', item3: 'normal', trinket: 'normal' },
      })
    );
  });
  await page.goto('/?scene=fixture');
  await waitForGame(page);
  const resume = page.getByRole('button', { name: 'Return to the Rift', exact: true });
  if (await resume.isVisible()) await resume.click();
  await page.evaluate(() => {
    const world = (window as any).__GAME__.world;
    world.step = () => {};
    world.player.inventory = ['control-ward', 'control-ward', 'control-ward', 'health-potion'];
    world.commands = [];
  });
  const commands = () => page.evaluate(() => (window as any).__GAME__.world.commands);
  const canvas = page.locator('#battlefield');
  const start = { x: 760, y: 360 };
  const end = { x: 860, y: 400 };
  const [startPoint, endPoint] = await page.evaluate(
    (points) => points.map(({ x, y }) => (window as any).__GAME__.view.worldPoint(x, y)),
    [start, end]
  );
  await page.mouse.move(start.x, start.y);
  await page.keyboard.down('1');
  expect(await commands()).toMatchObject([{ type: 'use-item', slot: 0, point: startPoint }]);
  await expect(canvas).not.toHaveClass(/aiming/);
  await page.keyboard.up('1');

  await page.keyboard.press('2');
  await expect(canvas).toHaveClass(/aiming/);
  expect(await commands()).toHaveLength(1);
  await page.mouse.click(end.x, end.y);
  expect(await commands()).toMatchObject([
    { type: 'use-item', slot: 0, point: startPoint },
    { type: 'use-item', slot: 1, point: endPoint },
  ]);
  await page.keyboard.press('4');
  await expect(canvas).toHaveClass(/aiming/);
  expect(await commands()).toHaveLength(2);
  await page.keyboard.down('1');
  expect((await commands()).slice(2)).toMatchObject([
    { type: 'use-item', slot: 0, point: endPoint },
  ]);
  await page.keyboard.up('1');
  await page.keyboard.press('4');
  await page.keyboard.press('Escape');
  await expect(canvas).not.toHaveClass(/aiming/);
  await page.keyboard.press('4');
  await page.mouse.click(end.x, end.y);
  expect((await commands()).at(-1)).toMatchObject({ type: 'ward', point: endPoint });

  await page.mouse.move(start.x, start.y);
  await page.keyboard.down('3');
  expect(await commands()).toHaveLength(4);
  await page.mouse.move(end.x, end.y);
  await page.keyboard.up('3');
  expect((await commands()).at(-1)).toMatchObject({
    type: 'use-item',
    slot: 2,
    point: endPoint,
  });
  await page.keyboard.down('5');
  expect((await commands()).at(-1)).toMatchObject({ type: 'use-item', slot: 3 });
  await expect(canvas).not.toHaveClass(/aiming/);
  await page.keyboard.up('5');
  expect(await commands()).toHaveLength(6);
});

test('point cast overrides survive rebind and reload; HUD clicks still aim', async ({ page }) => {
  await page.goto('/?scene=fixture');
  await waitForGame(page);
  await openControls(page);
  await page.getByRole('combobox', { name: 'Item slot 1', exact: true }).selectOption('quick');
  await page.getByRole('combobox', { name: 'Trinket ward', exact: true }).selectOption('quick');
  await page.getByRole('button', { name: 'Rebind Item slot 1', exact: true }).click();
  await page.keyboard.press('z');
  await page.reload();
  await waitForGame(page);
  await openControls(page);
  await expect(page.getByRole('combobox', { name: 'Item slot 1', exact: true })).toHaveValue(
    'quick'
  );
  await expect(page.getByRole('combobox', { name: 'Trinket ward', exact: true })).toHaveValue(
    'quick'
  );
  await page.getByRole('button', { name: 'Back to pause menu' }).click();
  await page.getByRole('button', { name: 'Return to the Rift', exact: true }).click();
  await page.evaluate(() => {
    const world = (window as any).__GAME__.world;
    world.step = () => {};
    world.player.inventory[0] = 'control-ward';
    world.commands = [];
  });
  const commands = () => page.evaluate(() => (window as any).__GAME__.world.commands);
  await expect(page.locator('[data-inventory-slot="0"]')).toHaveAttribute(
    'title',
    /point at .*then press Z/i
  );
  await page.mouse.move(860, 400);
  await page.keyboard.down('z');
  expect((await commands()).at(-1)).toMatchObject({ type: 'use-item', slot: 0 });
  await page.keyboard.up('z');
  await page.keyboard.down('4');
  expect((await commands()).at(-1)).toMatchObject({ type: 'ward' });
  await expect(page.locator('#battlefield')).not.toHaveClass(/aiming/);
  await page.keyboard.up('4');
  await page.locator('#trinket').click();
  await expect(page.locator('#battlefield')).toHaveClass(/aiming/);
  expect(await commands()).toHaveLength(2);
  await page.mouse.click(860, 400);
  expect((await commands()).at(-1)).toMatchObject({ type: 'ward' });
  expect(await commands()).toHaveLength(3);
  await openControls(page);
  await page.getByRole('button', { name: 'Reset defaults' }).click();
  await openControls(page);
  await expect(page.getByRole('combobox', { name: 'Item slot 1', exact: true })).toHaveValue('');
  await expect(page.getByRole('combobox', { name: 'Trinket ward', exact: true })).toHaveValue('');
});

test('normal Farsight confirms on the minimap without panning; Oracle stays instant', async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'rift.player-settings.v1',
      JSON.stringify({ castModeOverrides: { trinket: 'normal' } })
    );
  });
  await page.goto('/?scene=fixture');
  await waitForGame(page);
  const resume = page.getByRole('button', { name: 'Return to the Rift', exact: true });
  if (await resume.isVisible()) await resume.click();
  await page.evaluate(() => {
    const world = (window as any).__GAME__.world;
    world.step = () => {};
    world.player.trinket.kind = 'farsight';
    world.commands = [];
  });
  const minimap = await page.locator('#minimap').boundingBox();
  expect(minimap).not.toBeNull();
  const screen = {
    x: Math.round(minimap!.x + minimap!.width / 3),
    y: Math.round(minimap!.y + minimap!.height / 3),
  };
  const expected = await page.evaluate(({ x, y }) => {
    const { hud, view } = (window as any).__GAME__;
    return { point: hud.minimapPoint(x, y), locked: view.locked };
  }, screen);
  const result = () =>
    page.evaluate(() => {
      const { world, view } = (window as any).__GAME__;
      return { commands: world.commands, locked: view.locked };
    });
  await page.mouse.move(screen.x, screen.y);
  await page.keyboard.press('4');
  expect((await result()).commands).toEqual([]);
  await page.mouse.click(screen.x, screen.y);
  expect(await result()).toMatchObject({
    locked: expected.locked,
    commands: [{ type: 'farsight', point: expected.point }],
  });
  await page.evaluate(() => {
    (window as any).__GAME__.world.player.trinket.kind = 'oracle';
  });
  await page.keyboard.down('4');
  expect((await result()).commands.at(-1)).toMatchObject({ type: 'oracle' });
  await expect(page.locator('#battlefield')).not.toHaveClass(/aiming/);
  await page.keyboard.up('4');
  expect((await result()).commands).toHaveLength(2);
});

test('normal trinket cast keeps its last charge until a battlefield click', async ({ page }) => {
  await page.goto('/');
  await page.locator('#loading').waitFor({ state: 'detached' });
  await openControls(page);
  await page.getByRole('combobox', { name: 'Trinket ward', exact: true }).selectOption('normal');
  await page.getByRole('button', { name: 'Back to pause menu' }).click();
  await page.getByRole('button', { name: 'Return to the Rift', exact: true }).click();
  const charges = page.locator('#trinket .trinket-charges');
  await expect(charges).toHaveText('1');
  await page.mouse.move(900, 395);
  await page.keyboard.press('4');
  await expect(page.locator('#battlefield')).toHaveClass(/aiming/);
  await expect(charges).toHaveText('1');
  await page.mouse.click(900, 395);
  await expect(charges).toHaveText('0');
  await expect(page.locator('#battlefield')).not.toHaveClass(/aiming/);
});

test('dedicated item and trinket keys preserve primary bindings and release ownership', async ({
  page,
}) => {
  await page.goto('/?scene=fixture');
  await waitForGame(page);
  const btn = (name: string) => page.getByRole('button', { name, exact: true });
  const controls = async () => {
    await openControls(page);
    await page.getByText('Dedicated item and trinket cast keys', { exact: true }).click({ timeout: 5000 });
  };
  await controls();
  const bindings = [
    ['Bind Item slot 1 for Quick + indicator', 'x'],
    ['Bind Item slot 1 for Normal cast', 'z'],
    ['Bind Item slot 2 for Quick cast', 'c'],
    ['Bind Trinket ward for Quick + indicator', 'v'],
  ] as const;
  for (const [label, key] of bindings) {
    await btn(label).click();
    await page.keyboard.press(key);
  }
  await btn('Cast held spell on next cast key').click();
  await page.reload();
  await waitForGame(page);
  await controls();
  for (const [label, key] of bindings) await expect(btn(label)).toHaveText(key.toUpperCase());
  await expect(btn('Rebind Item slot 1')).toHaveText('1');
  await expect(btn('Rebind Trinket ward')).toHaveText('4');
  await btn('Back to pause menu').click();
  await btn('Return to the Rift').click();
  await page.evaluate(() => {
    const world = (window as any).__GAME__.world;
    world.step = () => {};
    world.player.inventory = ['control-ward', 'control-ward'];
    world.commands = [];
  });
  const commands = () => page.evaluate(() => (window as any).__GAME__.world.commands);
  const canvas = page.locator('#battlefield');
  const start = { x: 760, y: 360 };
  const end = { x: 860, y: 400 };
  const endPoint = await page.evaluate(
    ({ x, y }) => (window as any).__GAME__.view.worldPoint(x, y),
    end
  );
  await page.mouse.move(start.x, start.y);
  await page.keyboard.down('1');
  await page.keyboard.down('x');
  await page.keyboard.up('1');
  expect(await commands()).toEqual([]);
  await page.mouse.move(end.x, end.y);
  await page.keyboard.up('x');
  expect(await commands()).toMatchObject([{ type: 'use-item', slot: 0, point: endPoint }]);

  await page.keyboard.press('z');
  await expect(canvas).toHaveClass(/aiming/);
  expect(await commands()).toHaveLength(1);
  await page.mouse.click(end.x, end.y);
  expect((await commands()).at(-1)).toMatchObject({ type: 'use-item', slot: 0, point: endPoint });
  await page.keyboard.down('4');
  await page.keyboard.down('v');
  await page.keyboard.up('4');
  expect(await commands()).toHaveLength(2);
  await page.keyboard.down('c');
  expect((await commands()).slice(2)).toMatchObject([
    { type: 'ward', point: endPoint },
    { type: 'use-item', slot: 1, point: endPoint },
  ]);
  await page.keyboard.up('c');
  await page.keyboard.up('v');
  expect(await commands()).toHaveLength(4);
  await page.evaluate(() => {
    (window as any).__GAME__.world.player.trinket.kind = 'oracle';
  });
  await page.keyboard.down('v');
  expect((await commands()).at(-1)).toMatchObject({ type: 'oracle' });
  await expect(canvas).not.toHaveClass(/aiming/);
  await page.keyboard.up('v');
  expect(await commands()).toHaveLength(5);
});

test('a dedicated trinket key waits for a click without changing primary release casting', async ({
  page,
}) => {
  await page.goto('/');
  await page.locator('#loading').waitFor({ state: 'detached' });
  await openControls(page);
  await page.getByText('Dedicated item and trinket cast keys', { exact: true }).click();
  const btn = (name: string) => page.getByRole('button', { name, exact: true });
  await btn('Bind Trinket ward for Normal cast').click();
  await page.keyboard.press('z');
  await btn('Back to pause menu').click();
  await btn('Return to the Rift').click();
  const charges = page.locator('#trinket .trinket-charges');
  const canvas = page.locator('#battlefield');
  await expect(charges).toHaveText('1');
  await page.mouse.move(900, 395);
  await page.keyboard.press('z');
  await expect(canvas).toHaveClass(/aiming/);
  await expect(charges).toHaveText('1');
  await page.keyboard.press('Escape');
  await page.keyboard.down('4');
  await expect(canvas).toHaveClass(/aiming/);
  await expect(charges).toHaveText('1');
  await page.keyboard.up('4');
  await expect(charges).toHaveText('0');
});

test('champion controls apply only to that champion across new matches and reloads', async ({
  page,
}) => {
  await page.goto('/');
  await waitForGame(page);
  const btn = (name: string) => page.getByRole('button', { name, exact: true });
  const scope = page.getByRole('combobox', { name: 'Control settings scope' });
  const w = page.getByRole('combobox', { name: 'Ability W', exact: true });
  const wKey = page.locator('[data-ability="w"] kbd');
  await openControls(page);
  await scope.selectOption('champion', { timeout: 5000 });
  await w.selectOption('quick');
  await btn('Rebind Ability W').click();
  await page.keyboard.press('z');
  await expect(wKey).toHaveText('Z');
  const handoff = btn('Cast held spell on next cast key');
  await handoff.click();
  await expect(handoff).toHaveAttribute('aria-pressed', 'true');
  await scope.selectOption('global');
  await expect(w).toHaveValue('');
  await expect(btn('Rebind Ability W')).toHaveText('W');
  await expect(handoff).toHaveAttribute('aria-pressed', 'false');
  await btn('Back to pause menu').click();

  const verifyPress = async (quick: boolean) => {
    await btn('Return to the Rift').click();
    await page.evaluate(() => {
      const { world } = (window as any).__GAME__;
      world.step = () => {};
      world.commands = [];
    });
    const queued = () => page.evaluate(() => (window as any).__GAME__.world.commands);
    await page.mouse.move(900, 395);
    const inactiveKey = quick ? 'w' : 'z';
    const activeKey = quick ? 'z' : 'w';
    await page.keyboard.press(inactiveKey);
    expect(await queued()).toEqual([]);
    await page.keyboard.down(activeKey);
    expect(await queued()).toHaveLength(quick ? 1 : 0);
    await page.keyboard.up(activeKey);
    expect(await queued()).toMatchObject([{ type: 'cast', ability: 'w' }]);
  };
  const switchTo = async (name: string) => {
    await btn('New match').click();
    await btn(name).click();
    await Promise.all([page.waitForEvent('load'), btn('Start 5v5 match').click()]);
    await waitForGame(page);
    await expect(page.locator('.champion-title strong')).toHaveText(name.toUpperCase());
  };
  await switchTo('Lux');
  await expect(wKey).toHaveText('W');
  await verifyPress(false);
  await page.locator('#pause-button').click();
  await switchTo('Ashe');
  await expect(wKey).toHaveText('Z');
  await verifyPress(true);
  await openControls(page);
  await scope.selectOption('champion');
  await expect(w).toHaveValue('quick');
  await expect(handoff).toHaveAttribute('aria-pressed', 'true');
  await btn('Reset Ashe controls').click();
  await expect(w).toHaveValue('');
  await expect(handoff).toHaveAttribute('aria-pressed', 'false');
  await expect(wKey).toHaveText('W');
});

test('a champion-specific binding casts Volley before key release in a live match', async ({
  page,
}) => {
  await page.goto('/');
  await page.locator('#loading').waitFor({ state: 'detached' });
  await openControls(page);
  await page.getByRole('combobox', { name: 'Control settings scope' }).selectOption('champion');
  await page.getByRole('combobox', { name: 'Ability W', exact: true }).selectOption('quick');
  await page.getByRole('button', { name: 'Rebind Ability W', exact: true }).click();
  await page.keyboard.press('z');
  await page.getByRole('button', { name: 'Back to pause menu', exact: true }).click();
  await page.getByRole('button', { name: 'Return to the Rift', exact: true }).click();
  const volley = page.locator('[data-ability="w"]');
  await expect(volley.locator('kbd')).toHaveText('Z');
  await page.getByRole('button', { name: 'Upgrade Volley', exact: true }).click();
  await page.mouse.move(900, 395);
  await page.keyboard.press('w');
  await expect(volley.locator('.cooldown-text')).toHaveText('');
  await page.keyboard.down('z');
  await expect(volley.locator('.cooldown-text')).toHaveText(/\d/);
  await page.keyboard.up('z');
});

test('dedicated spell keys coexist and only the initiating indicator key releases the cast', async ({
  page,
}) => {
  await page.goto('/?scene=fixture');
  await waitForGame(page);
  const btn = (name: string) => page.getByRole('button', { name, exact: true });
  const keys = async () => {
    await openControls(page);
    await page.getByText('Dedicated spell cast keys', { exact: true }).click({ timeout: 5000 });
  };
  await keys();
  const normal = btn('Bind Ability W for Normal cast');
  const quick = btn('Bind Ability W for Quick cast');
  const indicator = btn('Bind Ability W for Quick + indicator');
  const flash = btn('Bind Summoner D for Normal cast');
  await normal.click();
  await page.keyboard.press('z');
  await quick.click();
  await page.keyboard.press('w');
  await expect(page.getByRole('status').filter({ hasText: /W is already bound/ })).toBeVisible();
  await page.keyboard.press('c');
  await indicator.click();
  await page.keyboard.press('x');
  await flash.click();
  await page.keyboard.press('v');
  await btn('Rebind Ability W').click();
  await page.keyboard.press('c');
  await expect(page.getByRole('status').filter({ hasText: /C is already bound/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.reload();
  await waitForGame(page);
  await keys();
  await expect(normal).toHaveText('Z');
  await expect(quick).toHaveText('C');
  await expect(indicator).toHaveText('X');
  await expect(btn('Rebind Ability W')).toHaveText('W');
  await btn('Back to pause menu').click();
  await btn('Return to the Rift').click();
  await page.evaluate(() => {
    const world = (window as any).__GAME__.world;
    world.step = () => {};
    world.commands = [];
  });
  const casts = () => page.evaluate(() => (window as any).__GAME__.world.commands);
  const canvas = page.locator('#battlefield');
  const start = { x: 760, y: 360 };
  const end = { x: 860, y: 400 };
  const [startPoint, endPoint] = await page.evaluate(
    (points) => points.map(({ x, y }) => (window as any).__GAME__.view.worldPoint(x, y)),
    [start, end]
  );
  await page.mouse.move(start.x, start.y);
  await page.keyboard.press('z');
  await expect(canvas).toHaveClass(/aiming/);
  expect(await casts()).toEqual([]);
  await page.mouse.click(end.x, end.y);
  expect(await casts()).toMatchObject([{ type: 'cast', ability: 'w', point: endPoint }]);
  await page.mouse.move(start.x, start.y);
  await page.keyboard.down('c');
  expect((await casts()).at(-1)).toMatchObject({ type: 'cast', ability: 'w', point: startPoint });
  await page.keyboard.up('c');
  await page.keyboard.down('w');
  await page.keyboard.down('x');
  await page.keyboard.up('w');
  expect(await casts()).toHaveLength(2);
  await expect(canvas).toHaveClass(/aiming/);
  await page.mouse.move(end.x, end.y);
  await page.keyboard.up('x');
  expect(await casts()).toHaveLength(3);
  expect((await casts()).at(-1)).toMatchObject({ type: 'cast', ability: 'w', point: endPoint });

  await page.keyboard.press('Shift+c');
  await page.keyboard.press('Alt+c');
  await page.keyboard.down('x');
  await page.keyboard.press('Escape');
  await page.keyboard.up('x');
  expect(await casts()).toHaveLength(3);
  await page.keyboard.down('w');
  expect(await casts()).toHaveLength(3);
  await page.keyboard.up('w');
  expect(await casts()).toHaveLength(4);
  await page.keyboard.down('v');
  expect((await casts()).at(-1)).toMatchObject({ type: 'cast', ability: 'd', point: endPoint });
  await expect(canvas).not.toHaveClass(/aiming/);
  await page.keyboard.up('v');
  expect(await casts()).toHaveLength(5);

  await keys();
  await indicator.click();
  await page.keyboard.press('Backspace');
  await expect(indicator).toHaveText('Unbound');
  await btn('Back to pause menu').click();
  await keys();
  await expect(indicator).toHaveText('Unbound');
  await expect(normal).toHaveText('Z');
});

test('a dedicated quick key puts Volley on cooldown before release in a live match', async ({
  page,
}) => {
  await page.goto('/');
  await page.locator('#loading').waitFor({ state: 'detached' });
  await openControls(page);
  await page.getByText('Dedicated spell cast keys', { exact: true }).click();
  const btn = (name: string) => page.getByRole('button', { name, exact: true });
  await btn('Bind Ability W for Quick cast').click();
  await page.keyboard.press('c');
  await btn('Bind Ability W for Normal cast').click();
  await page.keyboard.press('z');
  await btn('Back to pause menu').click();
  await btn('Return to the Rift').click();
  const volley = page.locator('[data-ability="w"]');
  await expect(volley.locator('kbd')).toHaveText('W');
  await btn('Upgrade Volley').click();
  await page.mouse.move(900, 395);
  await page.keyboard.press('z');
  await expect(page.locator('#battlefield')).toHaveClass(/aiming/);
  await expect(volley.locator('.cooldown-text')).toHaveText('');
  await page.keyboard.press('Escape');
  await page.keyboard.down('c');
  await expect(volley.locator('.cooldown-text')).toHaveText(/\d/);
  await page.keyboard.up('c');
});

test('a keyboard Flash turns the champion toward the landing before key release', async ({
  page,
}) => {
  await page.goto('/?scene=fixture');
  await waitForGame(page);
  const resume = page.getByRole('button', { name: 'Return to the Rift', exact: true });
  if (await resume.isVisible()) await resume.click();
  const start = await page.evaluate(() => {
    const { world, view } = (window as any).__GAME__;
    Object.assign(world.hero, { x: 0, y: 0, previous: { x: 0, y: 0 }, facing: 0 });
    view.recenter(world.hero);
    return view.screenPoint({ x: 200, y: 0 });
  });
  await page.mouse.move(start.x, start.y);
  await page.keyboard.down('d');
  await expect
    .poll(() => page.evaluate(() => (window as any).__GAME__.world.player.cooldowns.d))
    .toBeGreaterThan(0);
  const landed = await page.evaluate(() => {
    const { world } = (window as any).__GAME__;
    return { x: world.hero.x, y: world.hero.y, facing: world.hero.facing };
  });
  expect(landed.x).toBeCloseTo(200, -1);
  expect(landed.y).toBeCloseTo(0, -1);
  expect(landed.facing).toBeCloseTo(Math.PI / 2, 1);
  await page.keyboard.up('d');
});

test('enemy cast and recall render their own source animations without changing human pose', async ({
  page,
}) => {
  await page.goto('/?scene=fixture');
  await page.waitForFunction(() => (window as any).__GAME__?.ready);
  await page.locator('#loading').waitFor({ state: 'detached' });
  const result = await page.evaluate(async () => {
    const { World } = await import('/src/simulation/world.ts');
    const g = (window as any).__GAME__,
      v = g.view;
    g.setPaused(true);
    let w = new World(false, g.world.battlefield);
    w.nextWaveTick = 1e9;
    const bot = w.spawn('champion', 'red', { x: w.hero.x + 250, y: w.hero.y });
    bot.ai = false;
    const render = () => v.render(w, 1, v.previousElapsed + 0.1);
    const clips = () => [v.models.get(w.hero.id).actionName, v.models.get(bot.id).actionName];
    w.enqueue({ type: 'cast', unit: bot.id, ability: 'w', point: w.hero });
    w.step(8);
    render();
    const casting = clips();
    const saved = w.snapshot();
    w = World.fromSnapshot(saved, w.battlefield);
    render();
    const restored = clips();
    const unchanged = saved === w.snapshot();
    w.step(20);
    const damage = w.hero.hp < w.hero.maxHp;
    w.enqueue({ type: 'recall', unit: bot.id });
    w.step(31);
    render();
    const recalling = clips();
    const recallTime = v.models.get(bot.id).actions.idle5.time;
    w.damage(w.hero, w.unit(bot.id)!, 1, 'true');
    render();
    return { casting, restored, unchanged, damage, recalling, recallTime, cancelled: clips() };
  });
  expect(result.casting).toEqual(['idle1', 'spell2']);
  expect(result.restored).toEqual(result.casting);
  expect(result.unchanged).toBe(true);
  expect(result.damage).toBe(true);
  expect(result.recalling).toEqual(['idle1', 'idle5']);
  expect(result.recallTime).toBeCloseTo(0.5);
  expect(result.cancelled).toEqual(['idle1', 'idle1']);
});
