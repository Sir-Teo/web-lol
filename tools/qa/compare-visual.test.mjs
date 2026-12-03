import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';

const cli = fileURLToPath(new URL('./compare-visual.mjs', import.meta.url));

function fixture(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'rift-visual-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const viewport = { width: 3, height: 2 };
  const setup = {
    viewport,
    deviceScale: 1,
    hudScale: 1,
    colorSpace: 'srgb',
    camera: 'Overview, no motion',
    graphics: 'Synthetic sRGB samples',
    state: 'No animation',
  };
  const clean = Buffer.from([32, 64, 96, 255, 40, 72, 0, 255, 80, 90, 100, 255]);
  const data = Buffer.concat([clean, clean]);
  const writePng = (name, pixels = data, dimensions = viewport, options) => {
    const bytes = PNG.sync.write({ ...dimensions, data: pixels }, options);
    writeFileSync(join(cwd, name), bytes);
    return createHash('sha256').update(bytes).digest('hex');
  };
  const packet = {
    format: 1,
    scenario: 'map-overview-fixture',
    route: '/map.html',
    reference: {
      source: 'synthetic',
      image: 'reference.png',
      sha256: writePng('reference.png', data, viewport, { colorType: 2 }),
      provenance: 'Generated reference fixture',
      setup: structuredClone(setup),
    },
    candidate: {
      source: 'synthetic',
      image: 'candidate.png',
      sha256: writePng('candidate.png'),
      provenance: 'Generated candidate fixture',
      setup: structuredClone(setup),
    },
    limits: { channelDeltaThreshold: 0, maxOutlierFraction: 0, basis: 'Exact synthetic samples' },
  };
  const run = (...args) => {
    writeFileSync(join(cwd, 'packet.json'), JSON.stringify(packet));
    const { error, status, stdout, stderr } = spawnSync(
      process.execPath,
      [cli, 'packet.json', ...args],
      {
        cwd,
        encoding: 'utf8',
      }
    );
    if (error) throw error;
    return { status, stderr, report: stdout ? JSON.parse(stdout) : undefined };
  };
  return { cwd, data, packet, run, writePng };
}

test('compares decoded RGB pixels rather than PNG file bytes, as local evidence only', (t) => {
  const { packet, run } = fixture(t);
  assert.notEqual(packet.reference.sha256, packet.candidate.sha256);
  const { status, stderr, report } = run();
  assert.equal(status, 0, stderr);
  assert.equal(report.evidence, 'local-only');
  assert.equal(report.route, '/map.html');
  assert.equal(report.pass, true);
  assert.equal(report.pixels.differentPixels, 0);
  assert.equal(report.pixels.outlierBounds, null);
});

test('reports channel deltas, outlier bounds, and a heatmap with inclusive limits', (t) => {
  const { cwd, data, packet, run, writePng } = fixture(t);
  data[1] += 4;
  data[8] += 8;
  data[18] += 12;
  packet.candidate.sha256 = writePng(packet.candidate.image);
  packet.limits.channelDeltaThreshold = 4;
  packet.limits.maxOutlierFraction = 1 / 3;
  const { status, stderr, report } = run('--diff', 'diff.png');
  assert.equal(status, 0, stderr);
  assert.deepEqual(report.pixels, {
    totalPixels: 6,
    differentPixels: 3,
    outlierPixels: 2,
    outlierFraction: 1 / 3,
    maxChannelDelta: 12,
    outlierBounds: { x: 1, y: 0, width: 2, height: 2 },
    pass: true,
  });
  const { data: heatmap } = PNG.sync.read(readFileSync(join(cwd, 'diff.png')));
  const black = [0, 0, 0, 255];
  const red = [255, 0, 0, 255];
  assert.deepEqual([...heatmap], [[255, 160, 0, 255], black, red, black, red, black].flat());

  packet.limits.maxOutlierFraction = 0.3;
  const overBudget = run('--diff', 'over-budget.png');
  assert.equal(overBudget.status, 1, overBudget.stderr);
  assert.equal(overBudget.report.pixels.pass, false);
  assert.equal(overBudget.report.pass, false);
  assert.deepEqual(readFileSync(join(cwd, 'over-budget.png')), readFileSync(join(cwd, 'diff.png')));
  const overwrite = run('--diff', packet.reference.image);
  assert.equal(overwrite.status, 2);
  assert.match(overwrite.stderr, /EEXIST/);
  assert.equal(run().status, 1);
});

test('uses signed screen offsets and a separate Euclidean landmark gate', (t) => {
  const { packet, run } = fixture(t);
  packet.route = '/';
  packet.landmarks = {
    maxErrorPx: 1,
    points: [{ id: 'corner', reference: [1.25, 0], candidate: [0.25, 1] }],
  };
  const { status, stderr, report } = run();
  assert.equal(status, 1, stderr);
  assert.equal(report.pixels.pass, true);
  assert.equal(report.landmarks.pass, false);
  assert.deepEqual(report.landmarks.points[0], {
    ...packet.landmarks.points[0],
    dx: -1,
    dy: 1,
    errorPx: Math.SQRT2,
  });
  packet.landmarks.maxErrorPx = Math.SQRT2;
  assert.equal(run().status, 0);

  packet.landmarks.points[0].candidate[0] = packet.candidate.setup.viewport.width;
  const offscreen = run();
  assert.equal(offscreen.status, 2);
  assert.match(offscreen.stderr, /outside the registered viewport/);
});

test('rejects unmatched registration, PNG dimensions, and image hashes', (t) => {
  const { data, packet, run, writePng } = fixture(t);
  packet.candidate.setup.camera = 'A different zoom';
  const setup = run();
  assert.equal(setup.status, 2);
  assert.match(setup.stderr, /setup mismatch: camera/);
  assert.equal(setup.report, undefined);
  packet.candidate.setup.camera = packet.reference.setup.camera;

  const swapped = writePng(packet.candidate.image, data.subarray(0, 16), { width: 2, height: 2 });
  const digest = run();
  assert.equal(digest.status, 2);
  assert.match(digest.stderr, /SHA-256 does not match/);
  packet.candidate.sha256 = swapped;
  const dimensions = run();
  assert.equal(dimensions.status, 2);
  assert.match(dimensions.stderr, /2x2; registered viewport is 3x2/);
});

test('rejects transparency rather than comparing hidden RGB samples', (t) => {
  const { data, packet, run, writePng } = fixture(t);
  data[7] = 128;
  packet.candidate.sha256 = writePng(packet.candidate.image);
  const { status, stderr, report } = run();
  assert.equal(status, 2);
  assert.match(stderr, /transparency at \(1, 0\)/);
  assert.equal(report, undefined);
});

test('requires a separate authorized target-build still for a native-reference report', (t) => {
  const { packet, run } = fixture(t);
  Object.assign(packet.reference, {
    source: 'native',
    authorized: false,
    patch: '26.17',
    clientBuild: '16.18.8175716',
    hotfixCutoff: '2026-09-09',
    provenance: 'Synthetic test of native packet validation, not native evidence',
  });
  const invalid = run();
  assert.equal(invalid.status, 2);
  assert.match(invalid.stderr, /reference\.authorized/);
  assert.match(invalid.stderr, /reference\.patch/);
  packet.reference.authorized = true;
  packet.reference.patch = '26.18';
  Object.assign(packet.candidate, { source: 'browser', build: 'fixture-build' });
  const map = run();
  assert.equal(map.status, 2);
  assert.match(map.stderr, /require a game route/);
  packet.route = '/';
  const missingLandmarks = run();
  assert.equal(missingLandmarks.status, 2);
  assert.match(missingLandmarks.stderr, /require .* landmarks/);

  packet.landmarks = {
    maxErrorPx: 0,
    points: [{ id: 'corner', reference: [1, 1], candidate: [1, 1] }],
  };
  const accepted = run();
  assert.equal(accepted.status, 0, accepted.stderr);
  assert.equal(accepted.report.evidence, 'native-reference');
  packet.reference.image = packet.candidate.image;
  packet.reference.sha256 = packet.candidate.sha256;
  const reused = run();
  assert.equal(reused.status, 2);
  assert.match(reused.stderr, /independent capture/);
});
