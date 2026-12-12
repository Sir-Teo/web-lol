import { expect, test, type Locator, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import type { Group, PerspectiveCamera } from 'three';
import { PLAYER_SETTINGS_STORAGE_KEY } from '../src/storage/player-settings';
import type { Hud } from '../src/ui/hud';
import type { World } from '../src/simulation/world';

type GameFixture = Window & { __GAME__: { hud: Hud; world: World } };

async function box(locator: Locator) {
  const bounds = await locator.boundingBox();
  if (!bounds) throw new Error('Expected visible bounds for ' + locator);
  return bounds;
}

async function ready(page: Page) {
  await page.locator('#loading').waitFor({ state: 'detached' });
}

async function noHorizontalScroll(locator: Locator) {
  expect(await locator.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0);
}

test('the compact match header and scoreboard keep long scores and names legible', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 320, height: 450 });
  await page.addInitScript(
    (key) =>
      localStorage.setItem(key, JSON.stringify({ textScale: 1.25, mirrorScoreboardLayout: true })),
    PLAYER_SETTINGS_STORAGE_KEY
  );
  await page.goto('/?scene=fixture');
  await ready(page);
  await page.evaluate(() => {
    const { world, hud } = (window as GameFixture).__GAME__;
    world.hero.name = 'Oona Vale';
    Object.assign(world.player, { kills: 12, deaths: 15, assists: 23, cs: 324 });
    hud.update(60);
  });

  const pause = page.getByRole('button', { name: 'Pause game' });
  const header = await box(page.locator('.match-top'));
  expect(header.x).toBeGreaterThanOrEqual(0);
  expect(header.x + header.width).toBeLessThanOrEqual(320);
  await expect(page.locator('.personal-score')).toHaveText('12 / 15 / 23');
  await expect(pause).toBeInViewport({ ratio: 1 });
  await pause.click();
  await expect(page.getByRole('dialog', { name: 'Game paused' })).toBeVisible();
  await page.getByRole('button', { name: 'Return to the Rift' }).click();

  await page.locator('#battlefield').focus();
  await page.keyboard.down('Tab');
  const playerRow = page
    .getByRole('region', { name: 'Blue team' })
    .locator('.scoreboard-row')
    .first();
  const name = playerRow.locator('strong');
  await expect(name).toContainText('Oona Vale');
  await noHorizontalScroll(name);
  await noHorizontalScroll(playerRow);
  await expect(playerRow.locator('.scoreboard-kda')).toHaveText('12 / 15 / 23');
  await expect(playerRow.locator('.scoreboard-cs')).toHaveText('324 CS');
  await page.screenshot({ path: info.outputPath('scoreboard-320px.png') });
  await page.keyboard.up('Tab');
});

test('enlarged champion controls, mirrored minimap, and replay transport stay separated', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.text().includes('ResizeObserver loop')) errors.push(message.text());
  });
  await page.addInitScript(
    ({ key, preferences }) => localStorage.setItem(key, JSON.stringify(preferences)),
    {
      key: PLAYER_SETTINGS_STORAGE_KEY,
      preferences: { hudScale: 1.25, textScale: 1.25, showFpsDisplay: true },
    }
  );
  await page.goto('/?scene=fixture');
  await ready(page);
  const champion = page.getByRole('region', { name: 'Champion controls' });
  const minimap = page.locator('.minimap-shell');
  const pause = page.getByRole('button', { name: 'Pause game' });
  const controls = page.getByRole('button', { name: 'Controls & accessibility', exact: true });

  for (const side of ['right', 'left']) {
    if (side === 'left') {
      await pause.click();
      await controls.click();
      await page.getByRole('button', { name: 'Show Minimap on left' }).click();
      await page.getByRole('button', { name: 'Back to pause menu' }).click();
      await page.getByRole('button', { name: 'Return to the Rift' }).click();
    }
    for (const width of [1440, 1024, 640, 360]) {
      await page.setViewportSize({ width, height: 600 });
      await expect
        .poll(async () => {
          const [hud, map] = await Promise.all([box(champion), box(minimap)]);
          const horizontalGap =
            side === 'right' ? map.x - hud.x - hud.width : hud.x - map.x - map.width;
          const verticalGap = hud.y - map.y - map.height;
          return (
            hud.x >= 0 && hud.x + hud.width <= width && Math.max(horizontalGap, verticalGap) >= 6
          );
        })
        .toBe(true);
      await expect(page.getByRole('button', { name: 'Toggle camera lock' })).toBeInViewport();
    }
  }

  await pause.click();
  await page.getByRole('button', { name: 'Replay', exact: true }).click();
  await page.getByRole('button', { name: 'Watch current replay' }).click();
  const replay = page.getByRole('region', { name: 'Match replay controls' });
  await expect(replay).toBeVisible();
  const pauseReplay = replay.getByRole('button', { name: 'Pause replay' });
  if (await pauseReplay.isVisible()) await pauseReplay.click();
  await expect(replay.getByRole('button', { name: 'Play replay' })).toBeVisible();
  for (const width of [360, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 600 });
    await expect
      .poll(
        () =>
          replay.evaluate((transport, expectedWidth) => {
            const bar = transport.getBoundingClientRect();
            const score = document.querySelector('.match-corner')!.getBoundingClientRect();
            return (
              innerWidth === expectedWidth &&
              bar.left >= 0 &&
              bar.right <= expectedWidth &&
              (bar.right <= score.left || bar.top >= score.bottom)
            );
          }, width),
        { message: `Replay transport clears the match header at ${width}px` }
      )
      .toBe(true);
  }
  await page.getByRole('button', { name: 'Exit replay' }).click();
  await expect(replay).toBeHidden();
  expect(errors).toEqual([]);
});

test('player-facing dialog pages fit a compact viewport without hiding their actions', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 500 });
  await page.goto('/');
  await ready(page);
  const dialog = page.getByRole('dialog');
  const close = page.getByRole('button', { name: 'Close menu' });
  const visibleBounds = async (dismissible = true) => {
    await expect(dialog).toBeInViewport({ ratio: 1 });
    if (dismissible) await expect(close).toBeInViewport({ ratio: 1 });
    await noHorizontalScroll(dialog);
  };
  const back = page.getByRole('button', { name: 'Back to pause menu' });
  const button = (name: string) => page.getByRole('button', { name, exact: true });

  await page.locator('#battlefield').focus();
  await page.keyboard.down('Tab');
  const scoreboard = page.locator('.scoreboard');
  await expect(scoreboard).toBeInViewport({ ratio: 1 });
  await noHorizontalScroll(scoreboard);
  await page.keyboard.up('Tab');

  await button('Pause game').click();
  await visibleBounds();
  await button('Controls & accessibility').click();
  const settingsTitle = dialog.getByRole('heading', { level: 2 });
  const fontSize = () =>
    settingsTitle.evaluate((el) => Number.parseFloat(getComputedStyle(el).fontSize));
  const defaultSize = await fontSize();
  await page
    .getByRole('group', { name: 'Text scale' })
    .getByRole('button', { name: '125%' })
    .click();
  expect(await fontSize()).toBeGreaterThan(defaultSize);
  await visibleBounds();
  await expect(back).toBeInViewport({ ratio: 1 });
  await back.click();

  for (const [label, landing] of [
    ['New match', 'Choose your match'],
    ['Match files', 'Match files'],
    ['Replay', 'Match replay'],
    ['Item Sets', 'Item Sets'],
    ['Sound & mix', 'Sound & mix'],
    ['Offline files', 'Offline files'],
    ['Reference & patch 26.18', 'Reference & Patch 26.18'],
    ['Controls & keybindings', 'Master the Rift'],
  ]) {
    await button(label).click();
    await expect(dialog.getByRole('heading', { name: landing, exact: true })).toBeInViewport({
      ratio: 1,
    });
    await visibleBounds();
    if (label === 'Reference & patch 26.18') {
      await expect(
        dialog
          .getByRole('group', { name: 'Reference ledger summary' })
          .locator('.audit-pill')
          .first()
      ).toBeInViewport({ ratio: 1 });
      const entry = page.locator('#audit-list .audit-entry').last();
      await entry.scrollIntoViewIfNeeded();
      await expect(entry).toBeInViewport({ ratio: 0.99 });
      await page.setViewportSize({ width: 360, height: 350 });
      await button('unimplemented').click();
      await expect(dialog.getByText('No entries in this category.')).toBeInViewport({ ratio: 1 });
      await page.setViewportSize({ width: 360, height: 500 });
      await expect(back).toBeInViewport({ ratio: 1 });
      await expect(close).toBeInViewport({ ratio: 1 });
    }
    if (await back.count()) {
      await back.scrollIntoViewIfNeeded();
      await expect(close).toBeInViewport({ ratio: 1 });
      await back.click();
    } else {
      await close.click();
      await button('Pause game').click();
    }
  }
  await close.click();

  await page.setViewportSize({ width: 360, height: 350 });
  await page.locator('#practice-button').click();
  await visibleBounds();
  const practiceTitle = dialog.getByRole('heading', { name: 'Practice tools' });
  await expect(practiceTitle).toBeInViewport({ ratio: 1 });
  await expect(dialog.locator('.practice-grid button').first()).toBeInViewport({ ratio: 1 });
  const resume = button('Return to the Rift');
  await resume.scrollIntoViewIfNeeded();
  await expect(resume).toBeInViewport({ ratio: 1 });
  await expect(practiceTitle).toBeInViewport({ ratio: 1 });
  expect((await box(dialog.locator('.menu-scroll'))).y).toBeGreaterThanOrEqual(
    (await box(close)).y + (await box(close)).height
  );
  await page.setViewportSize({ width: 360, height: 500 });
  await close.click();
  await page.locator('#shop-button').click();
  await visibleBounds();
  const catalog = page.locator('.shop-catalog');
  await expect(catalog.locator('[data-buy]').first()).toBeInViewport({ ratio: 0.99 });
  await catalog.locator('[data-buy="boots"]').dblclick();
  const showInventory = dialog.getByRole('button', { name: 'Inventory', exact: true });
  if (await showInventory.isVisible()) await showInventory.click();
  const owned = page.locator('.shop-owned [data-sell="0"]');
  await owned.scrollIntoViewIfNeeded();
  await expect(owned).toBeInViewport({ ratio: 0.99 });
  const trinket = page.locator('[data-trinket="oracle"]');
  await dialog.getByRole('button', { name: 'Quickbuy', exact: true }).click();
  await trinket.scrollIntoViewIfNeeded();
  await expect(trinket).toBeInViewport({ ratio: 1 });
  await noHorizontalScroll(trinket);
  await expect(close).toBeInViewport({ ratio: 1 });
  await close.click();

  await page.evaluate(() => (window as GameFixture).__GAME__.hud.setGraphicsState('lost'));
  await expect(dialog.getByRole('heading', { name: 'Restoring the battlefield' })).toBeVisible();
  await visibleBounds(false);
  await page.evaluate(() => {
    const { world, hud } = (window as GameFixture).__GAME__;
    hud.setGraphicsState(null);
    world.winner = 'blue';
    hud.toggleModal('result');
  });
  await expect(dialog.getByRole('heading', { name: 'Victory' })).toBeVisible();
  await visibleBounds(false);
});

test('the match chooser keeps both modes and the save warning visible while editing the loadout', async ({
  page,
}, info) => {
  await page.addInitScript(
    (key) => localStorage.setItem(key, JSON.stringify({ textScale: 1.25 })),
    PLAYER_SETTINGS_STORAGE_KEY
  );
  await page.goto('/');
  await ready(page);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('Pause game').click();
  await button('New match').click();
  const dialog = page.getByRole('dialog', { name: 'Choose your match' });
  const roster = dialog.getByRole('group', { name: 'Choose your champion' });
  const loadout = dialog.getByRole('group', { name: 'Choose summoner spells' });
  const start = button('Start 5v5 match');
  const practice = button('Start practice');
  const back = button('Back to pause menu');
  const warning = dialog.getByText('Starting replaces your current match and browser save.');

  expect((await box(loadout)).x).toBeGreaterThan((await box(roster)).x + (await box(roster)).width);
  await expect(button('Smite').first()).toBeInViewport({ ratio: 1 });
  await expect(start).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: info.outputPath('match-chooser-desktop.png') });

  for (const [width, height] of [
    [360, 500],
    [640, 350],
    [360, 350],
  ]) {
    await page.setViewportSize({ width, height });
    await page.waitForFunction(([w, h]) => innerWidth === w && innerHeight === h, [width, height]);
    for (const control of [start, practice, back, warning, button('Close menu')]) {
      await expect(control).toBeInViewport({ ratio: 1 });
    }
    await noHorizontalScroll(dialog.locator('.match-setup-scroll'));
    const pinned = await box(start);
    await button('Master Yi').click();
    await expect(start).toHaveAccessibleDescription(
      /Master Yi in jungle.*replaces your current match/
    );
    await button('Smite').first().click();
    await expect(button('Smite').first()).toHaveAttribute('aria-pressed', 'true');
    expect(await box(start)).toEqual(pinned);
    expect(await dialog.evaluate((node) => node.scrollTop)).toBe(0);
    await dialog.locator('.match-setup-scroll').evaluate((node) => (node.scrollTop = 0));
    if (width === 360 && height === 350) {
      for (let i = 0; i < 4; i++) {
        await expect(roster.getByRole('button').nth(i)).toBeInViewport({ ratio: 1 });
      }
      await page.screenshot({ path: info.outputPath('match-chooser-compact.png') });
    }
  }
});

test('reference entries are keyboard-scrollable and show an explicit empty filter', async ({
  page,
}) => {
  await page.goto('/?scene=fixture');
  await ready(page);
  await page.getByRole('button', { name: 'Pause game' }).click();
  await page.getByRole('button', { name: 'Reference & patch 26.18', exact: true }).click();
  const entries = page.getByRole('region', { name: 'Reference entries' });
  const emptyFilter = page.getByRole('button', { name: 'unimplemented', exact: true });
  await emptyFilter.focus();
  await page.keyboard.press('Tab');
  await expect(entries).toBeFocused();
  await page.keyboard.press('PageDown');
  await expect.poll(() => entries.evaluate((node) => node.scrollTop)).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'approximation', exact: true }).click();
  await expect.poll(() => entries.evaluate((node) => node.scrollTop)).toBe(0);
  await emptyFilter.click();
  await expect(entries.getByText('No entries in this category.')).toBeInViewport({ ratio: 1 });
  await page.getByRole('button', { name: 'All entries', exact: true }).click();
  await expect(entries.getByText('No entries in this category.')).toBeHidden();
  await expect(entries.locator('.audit-entry').first()).toBeInViewport({ ratio: 1 });
});

test('map inspection keeps the focused source anchor outside the overlaid controls', async ({
  page,
}, info) => {
  await page.goto('/map.html');
  await page.getByRole('button', { name: 'Jungle sources' }).click();
  const source = page.getByRole('region', { name: 'Jungle source inspection' });
  const nav = page.getByRole('navigation', { name: 'Map viewpoints' });
  const footer = page.locator('footer');
  await source.getByLabel('Selected anchor').selectOption({ label: 'Dragon Crab' });
  await source.getByRole('button', { name: 'Show selected anchor' }).click();
  const navigation = nav.getByRole('button', { name: 'Navigation' });
  await navigation.click();
  const label = page.locator('.jungle-source-label');
  const anchorIsClear = () =>
    label.evaluate((node) => {
      const label = node.getBoundingClientRect();
      const panel = document.querySelector('.jungle-source-panel')!.getBoundingClientRect();
      const header = document.querySelector('header')!.getBoundingClientRect();
      const footer = document.querySelector('footer')!.getBoundingClientRect();
      const x = label.left + label.width / 2;
      const y = label.bottom + 14;
      return (
        label.top >= header.bottom &&
        y < footer.top &&
        (label.left >= panel.right || label.top >= panel.bottom) &&
        document.elementFromPoint(x, y)?.tagName === 'CANVAS'
      );
    });
  for (const [width, height] of [
    [1440, 900],
    [820, 600],
    [360, 500],
    [360, 350],
    [640, 350],
  ]) {
    await page.setViewportSize({ width, height });
    await expect
      .poll(async () => {
        const [panel, toolbar, bottom] = await Promise.all([box(source), box(nav), box(footer)]);
        return panel.y >= toolbar.y + toolbar.height && panel.y + panel.height <= bottom.y;
      })
      .toBe(true);
    await expect(nav.getByRole('link', { name: 'Practice game' })).toBeInViewport({ ratio: 1 });
    await noHorizontalScroll(source);
    await expect(label).toHaveText('Dragon Crab');
    await expect(label).toBeInViewport({ ratio: 1 });
    await expect.poll(anchorIsClear, { message: `${width}x${height} anchor clearance` }).toBe(true);
    if (width === 360 && height === 500) {
      await expect(source.getByLabel('Selected anchor')).toBeInViewport({ ratio: 1 });
      await expect(source.getByRole('button', { name: 'Show selected anchor' })).toBeInViewport({
        ratio: 1,
      });
      await page.screenshot({ path: info.outputPath('focused-river-anchor.png') });
    }
  }
  await navigation.click();
  await expect.poll(anchorIsClear).toBe(true);
});

test('HUD descriptions respect text scale and stay clear of their controls', async ({ page }) => {
  await page.goto('/?scene=fixture');
  await ready(page);
  const ability = page.getByRole('button', { name: 'Heal', exact: true });
  const stat = page.getByLabel('Attack damage', { exact: true });
  const abilityTip = page.locator('#ability-tooltip');
  const statTip = page.locator('#attack-stat-tooltip');
  const itemTip = page.locator('#scoreboard-item-tooltip');
  const size = (tip: Locator) =>
    tip.locator('p').evaluate((p) => Number.parseFloat(getComputedStyle(p).fontSize));
  const clippedHeight = (tip: Locator) =>
    tip.evaluate((element) => element.scrollHeight - element.clientHeight);

  await ability.focus();
  const defaultSize = await size(abilityTip);
  await page.setViewportSize({ width: 360, height: 300 });
  await page.getByRole('button', { name: 'Pause game' }).click();
  await page.getByRole('button', { name: 'Controls & accessibility', exact: true }).click();
  await page
    .getByRole('group', { name: 'Text scale' })
    .getByRole('button', { name: '125%' })
    .click();
  await page.getByRole('button', { name: 'Back to pause menu' }).click();
  await page.getByRole('button', { name: 'Return to the Rift' }).click();
  await page.mouse.move(2, 60);

  for (const [owner, tip, title] of [
    [ability, abilityTip, 'Heal'],
    [stat, statTip, 'Attack damage'],
  ] as const) {
    await owner.focus();
    await expect(owner).toBeFocused();
    await expect(tip.locator('strong')).toHaveText(title);
    await expect(tip).toBeInViewport({ ratio: 0.99 });
    expect.soft(await size(tip)).toBeCloseTo(defaultSize * 1.25);
    expect.soft(await clippedHeight(tip)).toBe(0);
    await expect
      .poll(async () => {
        const [popup, anchor] = await Promise.all([box(tip), box(owner)]);
        return anchor.y - popup.y - popup.height;
      })
      .toBeGreaterThanOrEqual(9);
  }
  await page.locator('#battlefield').focus();
  await page.evaluate(() => {
    const { world, hud } = (window as GameFixture).__GAME__;
    world.player.inventory = ['chapter'];
    for (const x of [-700, -800, -900]) {
      world.spawn('champion', 'blue', { x, y: 120 }, 'lux').ai = false;
    }
    hud.scoreboard(true);
  });
  const item = page.locator('[data-scoreboard-item="chapter"]').first();
  await item.evaluate((element) => {
    const scoreboard = element.closest('.scoreboard')!;
    scoreboard.scrollTop +=
      element.getBoundingClientRect().top - scoreboard.getBoundingClientRect().top - 8;
  });
  await item.focus();
  await expect(itemTip).toBeInViewport({ ratio: 0.99 });
  expect.soft(await size(itemTip)).toBeCloseTo(defaultSize * 1.25);
  expect.soft(await clippedHeight(itemTip)).toBe(0);
  const [popup, anchor] = await Promise.all([box(itemTip), box(item)]);
  expect(popup.y - anchor.y - anchor.height).toBeGreaterThanOrEqual(9);
  await expect(itemTip.locator('p')).toContainText('300 Mana');
});

test('map overview fits the playable bounds between the toolbar and footer', async ({ page }) => {
  await page.goto('/map.html');
  await page.locator('#status').waitFor({ state: 'hidden' });
  const overview = page.getByRole('button', { name: 'Overview', exact: true });
  const navBounds: { minimum: number[]; maximum: number[]; heightRange: number[] } = JSON.parse(
    await readFile('public/assets/maps/rift-nav.json', 'utf8')
  );
  const projection = () =>
    page.evaluate(({ minimum, maximum, heightRange }) => {
      const { camera, map } = (
        window as Window & {
          __MAP__: { camera: PerspectiveCamera; map: Group };
        }
      ).__MAP__;
      const header = document.querySelector('header')!.getBoundingClientRect();
      const footer = document.querySelector('footer')!.getBoundingClientRect();
      const margins = [minimum[0], maximum[0]].flatMap((x) =>
        heightRange.flatMap((y) =>
          [minimum[2], maximum[2]].map((z) => {
            const point = map.localToWorld(map.position.clone().set(x, y, z)).project(camera);
            const px = ((point.x + 1) * innerWidth) / 2;
            const py = ((1 - point.y) * innerHeight) / 2;
            return Math.min(px, innerWidth - px, py - header.bottom, footer.top - py);
          })
        )
      );
      return { gutter: Math.min(...margins), distance: camera.position.length() };
    }, navBounds);

  const navigation = page.getByRole('button', { name: 'Navigation', exact: true });
  const legend = page.getByRole('list', { name: 'Navigation legend' });
  await navigation.click();
  for (const [width, height] of [
    [1440, 900],
    [360, 500],
    [640, 350],
    [1920, 800],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(legend).toBeInViewport({ ratio: 1 });
    await noHorizontalScroll(legend);
    await expect
      .poll(async () => (await projection()).gutter, {
        message: `${width}x${height} terrain gutter`,
      })
      .toBeGreaterThanOrEqual(11.9);
  }
  await navigation.click();
  await expect(legend).toBeHidden();
  await page.getByRole('button', { name: 'Blue base' }).click();
  await expect(overview).toHaveAttribute('aria-pressed', 'false');
  await overview.click();
  const before = await projection();
  expect(before.gutter).toBeGreaterThanOrEqual(11.9);
  await page.mouse.move(950, 350);
  await page.mouse.wheel(0, -180);
  await expect(overview).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(async () => (await projection()).distance).toBeLessThan(before.distance);
  const zoomed = await projection();
  await page.setViewportSize({ width: 820, height: 600 });
  expect((await projection()).distance).toBeCloseTo(zoomed.distance);
  await overview.click();
  await expect.poll(async () => (await projection()).gutter).toBeGreaterThanOrEqual(11.9);

  const presetCenter = (x: number, z: number) =>
    page.evaluate(
      ({ x, z }) => {
        const { camera, map } = (
          window as Window & { __MAP__: { camera: PerspectiveCamera; map: Group } }
        ).__MAP__;
        const point = map.localToWorld(map.position.clone().set(x, 0, z)).project(camera);
        const toolbar = document.querySelector('header')!.getBoundingClientRect();
        const footer = document.querySelector('footer')!.getBoundingClientRect();
        return ((1 - point.y) * innerHeight - toolbar.bottom - footer.top) / 2;
      },
      { x, z }
    );
  for (const viewport of [
    { width: 360, height: 350 },
    { width: 640, height: 350 },
  ]) {
    await page.setViewportSize(viewport);
    for (const [name, x, z] of [
      ['Blue base', 2200, 2200],
      ['Mid lane', 7425, 7425],
      ['River', 10000, 4600],
      ['Red base', 12500, 12500],
    ] as const) {
      await page.getByRole('button', { name, exact: true }).click();
      await expect.poll(() => presetCenter(x, z)).toBeCloseTo(0, 1);
    }
    await navigation.click();
    await expect.poll(() => presetCenter(12500, 12500)).toBeCloseTo(0, 1);
    const toolbar = await box(page.locator('header'));
    const legend = await box(page.getByRole('list', { name: 'Navigation legend' }));
    expect(legend.y - toolbar.y - toolbar.height).toBeGreaterThanOrEqual(100);
    await navigation.click();
  }
});
