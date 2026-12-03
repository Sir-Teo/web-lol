import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { Color, type BufferGeometry, type Group, type Mesh } from 'three';

test('map shows recovery instructions instead of waiting indefinitely without WebGL 2', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 450 });
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = new Proxy(getContext, {
      apply: (original, canvas, args) =>
        args[0] === 'webgl2' ? null : Reflect.apply(original, canvas, args),
    });
  });
  await page.goto('/map.html');
  await expect(page.getByRole('status')).toContainText('Enable WebGL 2 and hardware acceleration');
  await expect(page.getByRole('status')).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('button', { name: 'Overview', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Navigation', exact: true })).toBeDisabled();
  await expect(page.getByRole('link', { name: 'Practice game' })).toBeInViewport({ ratio: 1 });
});

test('a settled map redraws after input without continuously submitting terrain', async ({
  page,
}) => {
  await page.goto('/map.html');
  await page.locator('#status').waitFor({ state: 'hidden' });
  const frames = () =>
    page.evaluate(() => {
      const { renderer } = (
        window as typeof window & {
          __MAP__: { renderer: { info: { render: { frame: number } } } };
        }
      ).__MAP__;
      return new Promise<{ start: number; end: number }>((resolve) => {
        requestAnimationFrame(() => {
          const start = renderer.info.render.frame;
          requestAnimationFrame(() => {
            requestAnimationFrame(() => resolve({ start, end: renderer.info.render.frame }));
          });
        });
      });
    });
  let settled = await frames();
  expect(settled.end).toBe(settled.start);
  for (const [name, selector] of [
    ['Navigation', '#grid'],
    ['Mid lane', '[data-view="mid"]'],
  ]) {
    const button = page.getByRole('button', { name, exact: true });
    await button.click();
    await expect(page.locator(selector)).toHaveAttribute('aria-pressed', 'true');
    const changed = await frames();
    expect(changed.end).toBeGreaterThan(settled.end);
    expect(changed.end).toBe(changed.start);
    settled = changed;
  }
});

test('full map loads original compressed mips, preserves alpha, and overlays navigation', async ({
  page,
}) => {
  const errors: string[] = [];
  const requests: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('request', (request) => requests.push(request.url()));
  await page.addInitScript(() => {
    const gl = WebGL2RenderingContext.prototype;
    for (const method of ['compressedTexImage2D', 'compressedTexSubImage2D'] as const) {
      gl[method] = new Proxy(gl[method], {
        apply(upload, context, args) {
          const result = Reflect.apply(upload, context, args);
          if (args[1] > 0) document.querySelector('canvas')?.setAttribute('data-dds-mips', 'true');
          return result;
        },
      });
    }
  });
  // Exercise both hosting conventions in one load: Vite sends Content-Encoding
  // for the other DDS files, while this route returns untouched gzip bytes.
  await page.route('**/grasstint_srx.dds.gz', async (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/octet-stream',
      body: await readFile('public/assets/maps/textures/grasstint_srx.dds.gz'),
    })
  );
  let releaseGeometry!: () => void;
  const geometryGate = new Promise<void>((resolve) => (releaseGeometry = resolve));
  await page.route('**/rift-geometry.bin.gz', async (route) => {
    await geometryGate;
    await route.fulfill({
      status: 200,
      contentType: 'application/octet-stream',
      body: await readFile('public/assets/maps/rift-geometry.bin.gz'),
    });
  });
  try {
    await page.goto('/map.html');
    await expect
      .poll(() =>
        ['json', 'bin'].every((extension) =>
          requests.some((url) => url.endsWith(`/rift-nav.${extension}`))
        )
      )
      .toBe(true);
  } finally {
    releaseGeometry();
  }
  await page.waitForFunction(() => (window as any).__MAP__?.ready);
  const state = await page.evaluate(() => {
    const map = (window as any).__MAP__;
    const textures = new Map();
    map.map.children[0].traverse((object: any) => {
      for (const material of object.material
        ? Array.isArray(object.material)
          ? object.material
          : [object.material]
        : []) {
        if (material.map) textures.set(material.map.uuid, material.map);
      }
    });
    return {
      encoding: map.map.children[0].userData.textureEncoding,
      count: textures.size,
      compressed: [...textures.values()].every((t) => t.isCompressedTexture),
      // Three's RGBA DXT1 constant; RGB DXT1 (33776) would lose cutout alpha.
      alpha: [...textures.values()].every((t) => t.format === 33777 || t.format === 33779),
    };
  });
  expect(state).toEqual({
    encoding: 'original-dxt',
    count: 137,
    compressed: true,
    alpha: true,
  });
  // CPU mip data is discarded after upload; check that WebGL received non-base levels.
  await expect(page.locator('canvas')).toHaveAttribute('data-dds-mips', 'true');
  expect(requests.filter((url) => url.endsWith('/rift-geometry.bin'))).toHaveLength(0);
  expect(requests.filter((url) => url.endsWith('/rift-geometry.bin.gz'))).toHaveLength(1);
  // The other 17 textures belong only to default-hidden terrain variants.
  expect(new Set(requests.filter((url) => url.endsWith('.dds.gz'))).size).toBe(121);
  expect(requests.filter((url) => url.endsWith('.webp'))).toHaveLength(0);
  await page.getByRole('button', { name: 'Navigation' }).click();
  await expect(page.getByRole('button', { name: 'Navigation' })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  const legend = page.getByRole('list', { name: 'Navigation legend' });
  const [metadataBytes, grid] = await Promise.all([
    readFile('public/assets/maps/rift-nav.json', 'utf8'),
    readFile('public/assets/maps/rift-nav.bin'),
  ]);
  const { minimum, cellSize, width, height, sections } = JSON.parse(metadataBytes);
  const swatches = await Promise.all(
    ['Blue-only passage', 'Red-only passage', 'No sight through gate'].map(async (label) => {
      const hex = await legend
        .getByText(label, { exact: true })
        .evaluate((item) => getComputedStyle(item).getPropertyValue('--nav-color'));
      return new Color(hex).toArray().map(Math.fround).join(',');
    })
  );
  const expected: [number, number[]][] = [];
  let unknownCell = -1;
  for (let i = 0; i < width * height; i++) {
    const flags = grid.readUInt16LE(sections.flags[0] + i * 2);
    if (flags === 128 && unknownCell === -1) unknownCell = i;
    const colors = [1024, 2048, 4096].flatMap((mask, color) => (flags & mask ? [color] : []));
    if (colors.length) expected.push([i, colors]);
  }
  const stateOfOverlay = await page.evaluate(
    ({ minimum, cellSize, width, swatches, unknownCell }) => {
      const { map } = (window as Window & { __MAP__: { map: Group } }).__MAP__;
      const overlay = map.children[1] as Mesh<BufferGeometry>;
      const positions = overlay.geometry.getAttribute('position');
      const colors = overlay.geometry.getAttribute('color');
      const gateCells = new Map<number, number[]>();
      let unknownDrawn = false;
      for (let i = 0; i < positions.count; i += 6) {
        const x = Math.floor((positions.getX(i) - minimum[0]) / cellSize + 1e-4);
        const z = Math.floor((positions.getZ(i) - minimum[2]) / cellSize + 1e-4);
        const cell = z * width + x;
        if (cell === unknownCell) unknownDrawn = true;
        const color = swatches.indexOf([colors.getX(i), colors.getY(i), colors.getZ(i)].join(','));
        if (color < 0) continue;
        const bands = gateCells.get(cell) ?? [];
        bands.push(color);
        gateCells.set(cell, bands);
      }
      return { visible: overlay.visible, unknownDrawn, gateCells: [...gateCells] };
    },
    { minimum, cellSize, width, swatches, unknownCell }
  );
  expect(new Set(swatches).size).toBe(3);
  expect(expected).toHaveLength(136);
  expect(stateOfOverlay).toEqual({ visible: true, unknownDrawn: false, gateCells: expected });
  await page.screenshot({ path: 'artifacts/browser-map-navigation.png' });
  await page.getByRole('button', { name: 'Navigation' }).click();
  await expect(legend).toBeHidden();
  await page.getByRole('button', { name: 'Mid lane' }).click();
  await page.screenshot({ path: 'artifacts/browser-map-mid.png' });
  expect(errors).toEqual([]);
});

test('map retains a full-resolution WebP path for GPUs without S3TC', async ({ page }) => {
  await page.route('**/rift-geometry.bin.gz', async (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/octet-stream',
      body: await readFile('public/assets/maps/rift-geometry.bin'),
    })
  );
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto('/map.html?textures=webp');
  await page.waitForFunction(() => (window as any).__MAP__?.ready);
  expect(
    await page.evaluate(() => (window as any).__MAP__.map.children[0].userData.textureEncoding)
  ).toBe('lossless-webp');
  await page.getByRole('button', { name: 'Mid lane' }).click();
  await page.screenshot({ path: 'artifacts/browser-map-webp.png' });
  expect(errors).toEqual([]);
});
