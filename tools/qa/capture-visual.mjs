import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium, expect } from '@playwright/test';
import { createServer } from 'vite';
import { z } from 'zod';
import { compareVisual } from './compare-visual.mjs';

const profiles = {
  desktop: {
    viewport: { width: 1440, height: 900 },
    settings: { hudScale: 1, textScale: 1, shopScale: 100 },
  },
  compact: {
    viewport: { width: 360, height: 350 },
    settings: { hudScale: 1.25, textScale: 1.25, shopScale: 125 },
  },
};
const pausePages = [
  ['match-chooser', 'New match', 'Choose your match'],
  ['match-files', 'Match files', 'Match files'],
  ['replay-files', 'Replay', 'Match replay'],
  ['item-sets', 'Item Sets', 'Item Sets'],
  ['settings', 'Controls & accessibility', 'Controls & accessibility'],
  ['sound', 'Sound & mix', 'Sound & mix'],
  ['offline-files', 'Offline files', 'Offline files'],
  ['reference', 'Reference & patch 26.18', 'Reference & Patch 26.18'],
  ['help', 'Controls & keybindings', 'Master the Rift'],
];
const mapViews = [
  ['overview', 'Overview'],
  ['blue-base', 'Blue base'],
  ['mid-lane', 'Mid lane'],
  ['river', 'River'],
  ['red-base', 'Red base'],
];
const writeJson = (path, value) =>
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`, { flag: 'wx' });
const button = (page, name) => page.getByRole('button', { name, exact: true });

async function graphicsFingerprint(page, browserVersion) {
  const { dpr, renderer, platform } = await page.evaluate(() => {
    const canvas = document.querySelector('canvas');
    const gl = canvas?.getContext('webgl2');
    if (!gl) throw new Error('Expected the active WebGL 2 canvas');
    const debug = gl.getExtension('WEBGL_debug_renderer_info');
    return {
      dpr: devicePixelRatio,
      renderer: gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER),
      platform: navigator.platform,
    };
  });
  assert.equal(dpr, 1, 'Expected one image pixel per CSS pixel');
  return `Headless Chrome ${browserVersion}; ${platform}; ${renderer}; Vite development`;
}

async function captureFrame(page) {
  // Wait for a paint after the last input, then wait for the fonts and on-screen icons it uses.
  await page.evaluate(async () => {
    const nextFrame = () => new Promise(requestAnimationFrame);
    await nextFrame();
    await nextFrame();
    await document.fonts.ready;
    const visible = [...document.images].filter((image) => {
      const { left, right, top, bottom, width, height } = image.getBoundingClientRect();
      return (
        width > 0 && height > 0 && left < innerWidth && right > 0 && top < innerHeight && bottom > 0
      );
    });
    await Promise.all(visible.map((image) => image.decode()));
    await nextFrame();
  });
  return page.screenshot({ caret: 'hide', scale: 'device' });
}

async function captureGame(page, base, capture, browserVersion, settingsKey, settings) {
  await page.addInitScript(
    ({ key, preferences }) => {
      localStorage.setItem(key, JSON.stringify(preferences));
      // The dev hook is published before the first live frame. Freeze at a known tick
      // without changing the shipped simulation, camera, or DOM.
      Object.defineProperty(window, '__GAME__', {
        configurable: true,
        set(game) {
          game.setPaused(true);
          Object.defineProperty(window, '__GAME__', { value: game, configurable: true });
        },
      });
    },
    { key: settingsKey, preferences: { ...settings, showFpsDisplay: false } }
  );
  await page.goto(base);
  await page.locator('#loading').waitFor({ state: 'detached' });
  const graphics = await graphicsFingerprint(page, browserVersion);
  const camera = 'Free camera at the practice spawn; default zoom';
  const shot = async (id, description, expectedTick = 0) => {
    await page.mouse.move(0, 0);
    const tick = await page.evaluate(() => window.__GAME__.world.tick);
    assert.equal(tick, expectedTick, `Unexpected simulation advance in ${id}`);
    await capture(page, '/', `game-${id}`, {
      graphics,
      camera,
      state: `Blue Ashe, Rift Practice; ${description}; tick ${tick}; text scale ${settings.textScale}; shop scale ${settings.shopScale}%; FPS display off`,
    });
  };
  const dialog = page.getByRole('dialog');
  const close = () =>
    button(page, 'Close menu').evaluate((control) => {
      control.click();
      window.__GAME__.setPaused(true);
    });
  const openPause = () => button(page, 'Pause game').click();
  const waitForTitle = (name) =>
    dialog.getByRole('heading', { name, exact: true, level: 2 }).waitFor();

  await page.getByRole('region', { name: 'Champion controls' }).waitFor();
  await page.evaluate(async () => {
    await document.fonts.ready;
    window.__GAME__.repaint();
  });
  await shot('hud', 'initial HUD');
  await button(page, 'Heal').focus();
  await expect(page.locator('#ability-tooltip strong')).toHaveText('Heal');
  await shot('ability-tooltip', 'Heal tooltip opened by keyboard focus');
  await page.evaluate(() => {
    document.querySelector('#battlefield').focus();
    window.__GAME__.hud.scoreboard(true);
  });
  await page.getByRole('region', { name: 'Blue team' }).waitFor();
  await shot('scoreboard', 'scoreboard open on the frozen practice game');
  await page.evaluate(() => window.__GAME__.hud.scoreboard(false));

  await openPause();
  await waitForTitle('Game paused');
  await shot('pause', 'pause menu');
  for (const [id, label, title] of pausePages) {
    await button(page, label).click();
    await waitForTitle(title);
    await shot(id, title);
    if (id === 'item-sets') {
      await button(page, 'Create item set').click();
      await dialog.getByRole('textbox', { name: 'Set name' }).waitFor();
      await shot('item-set-editor', 'new item set editor');
      await button(page, 'Cancel editing').click();
    }
    if (id === 'reference') {
      await button(page, 'unimplemented').click();
      await dialog.getByText('No entries in this category.').waitFor();
      await shot('reference-empty', 'filtered ledger with no entries');
    }
    if (id === 'help') await close();
    else await button(page, 'Back to pause menu').click();
  }

  await page.locator('#practice-button').click();
  await waitForTitle('Practice tools');
  await shot('practice-tools', 'practice tools');
  await close();
  await page.locator('#shop-button').click();
  await waitForTitle('Item shop');
  await dialog.getByRole('tab', { name: 'All Items', selected: true }).waitFor();
  await shot('shop-catalog', 'All Items shop catalog');
  await dialog.getByRole('tab', { name: 'Recommended' }).click();
  await dialog.getByRole('tabpanel', { name: 'Recommended' }).waitFor();
  await shot('shop-recommended', 'recommended shop items');
  await dialog.getByRole('tab', { name: 'All Items' }).click();
  await dialog.getByRole('searchbox', { name: 'Search items' }).fill('trinity');
  await dialog.locator('[data-buy="triforce"]').press('Enter');
  const viewRecipe = button(page, 'View recipe');
  if (await viewRecipe.isVisible()) await viewRecipe.click();
  await dialog.getByRole('list', { name: 'Recipe', exact: true }).waitFor();
  await shot('shop-recipe', 'Trinity Force recipe opened from search');
  await close();

  await page.evaluate(async () => {
    const game = window.__GAME__;
    game.setPaused(true);
    game.recorder.step(120);
    await game.startReplay(await game.recorder.exportLog());
    game.replay.seek(60);
    game.setPaused(true);
  });
  await button(page, 'Play replay').waitFor();
  await shot('replay-transport', 'paused replay sought to one second in a two-second clip', 60);
  await button(page, 'Exit replay').click();

  await page.evaluate(() => window.__GAME__.hud.setGraphicsState('lost'));
  await waitForTitle('Restoring the battlefield');
  await shot(
    'graphics-recovery',
    'graphics-loss dialog fixture; context is not actually lost',
    120
  );
  await page.evaluate(() => {
    const { world, hud, view } = window.__GAME__;
    world.winner = 'blue';
    hud.setGraphicsState(null);
    // The result normally advances presentation time even while simulation is paused.
    // Use its first frame, before the live loop can advance the terminal effects.
    view.renderer.setAnimationLoop(null);
    view.render(world, 1, view.previousElapsed);
    hud.update(null);
  });
  await waitForTitle('Victory');
  await shot('result', 'blue victory result fixture', 120);
}

async function captureMap(page, base, capture, browserVersion) {
  await page.goto(new URL('/map.html', base).href);
  await page.locator('#status').waitFor({ state: 'hidden' });
  const graphics = await graphicsFingerprint(page, browserVersion);
  const shot = async (id, camera, state) => {
    await page.mouse.move(0, 0);
    await capture(page, '/map.html', `map-${id}`, { graphics, camera, state });
  };
  for (const [id, name] of mapViews) {
    const view = button(page, name);
    await view.click();
    await expect(view).toHaveAttribute('aria-pressed', 'true');
    await shot(id, `${name} preset`, 'Navigation overlay off; source panel closed');
  }
  await button(page, 'Overview').click();
  await button(page, 'Navigation').click();
  await page.getByRole('list', { name: 'Navigation legend' }).waitFor();
  await shot('navigation', 'Overview preset', 'Navigation overlay and legend shown');
  await button(page, 'Jungle sources').click();
  const source = page.getByRole('region', { name: 'Jungle source inspection' });
  await source.getByLabel('Selected anchor').selectOption({ label: 'Dragon Crab' });
  await source.getByRole('button', { name: 'Show selected anchor' }).click();
  await expect(page.locator('.jungle-source-label')).toHaveText('Dragon Crab');
  await shot('jungle-sources', 'Focused Dragon Crab', 'Source panel and navigation overlay shown');
}

async function collect(out, build, selectedProfiles, { chrome, swiftshader }) {
  const server = await createServer({
    server: { host: '127.0.0.1', port: 0, hmr: false },
    logLevel: 'error',
  });
  const captures = [];
  let browser;
  try {
    const { PLAYER_SETTINGS_STORAGE_KEY } = await server.ssrLoadModule(
      '/src/storage/player-settings.ts'
    );
    await server.listen();
    const base = server.resolvedUrls.local[0];
    browser = await chromium.launch({
      ...(chrome ? { executablePath: resolve(chrome) } : { channel: 'chrome' }),
      // Allow software WebGL without changing Chrome's compositor backend.
      args: swiftshader ? ['--enable-unsafe-swiftshader'] : [],
    });
    const version = browser.version();
    for (const profile of selectedProfiles) {
      const { viewport, settings } = profiles[profile];
      const save = async (page, route, id, setup) => {
        const scenario = `${profile}-${id}`;
        const image = `${scenario}.png`;
        const png = await captureFrame(page);
        writeFileSync(join(out, image), png, { flag: 'wx' });
        captures.push({
          scenario,
          route,
          capture: {
            source: 'browser',
            build,
            image,
            sha256: createHash('sha256').update(png).digest('hex'),
            provenance: 'Local Vite development capture; not native evidence',
            setup: {
              viewport,
              deviceScale: 1,
              hudScale: route === '/' ? settings.hudScale : 1,
              colorSpace: 'srgb',
              ...setup,
            },
          },
        });
      };
      for (const run of [captureGame, captureMap]) {
        const page = await browser.newPage({
          viewport,
          deviceScaleFactor: 1,
          locale: 'en-US',
          colorScheme: 'dark',
          reducedMotion: 'reduce',
        });
        const errors = [];
        page.on('pageerror', (error) => errors.push(error.message));
        page.setDefaultTimeout(swiftshader ? 120000 : 30000);
        try {
          await run(page, base, save, version, PLAYER_SETTINGS_STORAGE_KEY, settings);
          assert.deepEqual(errors, [], `${profile} ${run.name} raised runtime errors`);
        } finally {
          await page.close();
        }
      }
    }
  } finally {
    try {
      await browser?.close();
    } finally {
      await server.close();
    }
  }
  return captures;
}

const baselineSchema = z.strictObject({
  format: z.literal(1),
  captures: z
    .array(
      z.strictObject({
        scenario: z.string().min(1),
        route: z.enum(['/', '/map.html']),
        capture: z.looseObject({ source: z.literal('browser'), image: z.string().min(1) }),
      })
    )
    .min(1),
});

function compareMatrix(out, baselineDir, previous, captures, selectedProfiles) {
  const baseline = new Map(previous.map((entry) => [entry.scenario, entry]));
  assert.equal(baseline.size, previous.length, 'Duplicate baseline scenarios');
  const results = [];
  for (const { scenario, route, capture } of captures) {
    const reference = baseline.get(scenario);
    baseline.delete(scenario);
    try {
      assert.ok(reference, 'Baseline is missing this scenario');
      assert.equal(reference.route, route, 'Baseline route differs');
      const path = join(out, `${scenario}.packet.json`);
      writeJson(path, {
        format: 1,
        scenario,
        route,
        reference: {
          ...reference.capture,
          image: relative(out, resolve(baselineDir, reference.capture.image)),
        },
        candidate: capture,
        limits: {
          channelDeltaThreshold: 0,
          maxOutlierFraction: 0,
          basis: 'Exact same-environment browser regression comparison',
        },
      });
      const report = compareVisual(path, join(out, `${scenario}.heatmap.png`), {
        diffOnFailure: true,
      });
      results.push({ scenario, ...report.pixels });
    } catch (error) {
      console.error(`${scenario}: ${error.message}`);
      results.push({ scenario, error: error.message, pass: false });
    }
  }
  for (const scenario of baseline.keys()) {
    if (selectedProfiles.some((profile) => scenario.startsWith(`${profile}-`))) {
      const error = 'Candidate is missing this baseline scenario';
      console.error(`${scenario}: ${error}`);
      results.push({ scenario, error, pass: false });
    }
  }
  const pass = results.every((result) => result.pass);
  writeJson(join(out, 'comparison.json'), { format: 1, evidence: 'local-only', pass, results });
  return results;
}

const usage =
  'Usage: node tools/qa/capture-visual.mjs --out <new-directory> --build <local-build-id> [--profile desktop|compact] [--against <baseline-directory>] [--chrome <path>] [--swiftshader]';
try {
  const { values } = parseArgs({
    options: {
      out: { type: 'string' },
      build: { type: 'string' },
      profile: { type: 'string' },
      against: { type: 'string' },
      chrome: { type: 'string' },
      swiftshader: { type: 'boolean' },
      help: { type: 'boolean' },
    },
  });
  if (values.help) {
    console.log(usage);
  } else {
    assert.ok(values.out?.trim() && values.build?.trim(), usage);
    const selectedProfiles =
      values.profile === undefined ? Object.keys(profiles) : [values.profile];
    assert.ok(
      selectedProfiles.every((profile) => Object.hasOwn(profiles, profile)),
      usage
    );
    const out = resolve(values.out);
    const baselineDir = values.against === undefined ? null : resolve(values.against);
    const baseline = baselineDir
      ? baselineSchema.parse(JSON.parse(readFileSync(join(baselineDir, 'manifest.json'), 'utf8')))
      : null;
    mkdirSync(dirname(out), { recursive: true });
    mkdirSync(out);
    const captures = await collect(out, values.build.trim(), selectedProfiles, values);
    writeJson(join(out, 'manifest.json'), { format: 1, captures });
    if (baseline) {
      const results = compareMatrix(
        out,
        baselineDir,
        baseline.captures,
        captures,
        selectedProfiles
      );
      const failures = results.filter((result) => !result.pass);
      console.log(
        `${results.length - failures.length}/${results.length} local stills matched`,
        out
      );
      process.exitCode = failures.some((result) => result.error) ? 2 : failures.length ? 1 : 0;
    } else {
      console.log(`Captured ${captures.length} local stills`, out);
    }
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 2;
}
