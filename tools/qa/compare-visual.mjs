import { createHash } from 'node:crypto';
import { readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual, parseArgs } from 'node:util';
import { PNG } from 'pngjs';
import { z } from 'zod';

const recorded = z
  .string()
  .trim()
  .min(1)
  .refine((value) => !/^(unknown|pending|n\/a)$/i.test(value), 'Must be recorded');
const viewportSchema = z
  .strictObject({ width: z.int().positive(), height: z.int().positive() })
  .refine(({ width, height }) => width * height <= 32 * 1024 ** 2, 'Too many decoded pixels');
const setupSchema = z.strictObject({
  viewport: viewportSchema,
  deviceScale: z.number().positive(),
  hudScale: z.number().positive(),
  colorSpace: z.literal('srgb'),
  camera: recorded,
  graphics: recorded,
  state: recorded,
});
const captureSchema = z.strictObject({
  image: recorded,
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  provenance: recorded,
  setup: setupSchema,
});
const synthetic = captureSchema.extend({ source: z.literal('synthetic') });
const browser = captureSchema.extend({ source: z.literal('browser'), build: recorded });
const native = captureSchema.extend({
  source: z.literal('native'),
  authorized: z.literal(true),
  patch: z.literal('26.18'),
  clientBuild: z.literal('16.18.8175716'),
  hotfixCutoff: z.literal('2026-09-09'),
});
const point = z.tuple([z.number().nonnegative(), z.number().nonnegative()]);
const packetSchema = z.strictObject({
  format: z.literal(1),
  scenario: recorded,
  route: z.enum(['/', '/map.html']),
  reference: z.discriminatedUnion('source', [synthetic, browser, native]),
  candidate: z.discriminatedUnion('source', [synthetic, browser]),
  limits: z.strictObject({
    channelDeltaThreshold: z.int().min(0).max(255),
    maxOutlierFraction: z.number().min(0).max(1),
    basis: recorded,
  }),
  landmarks: z
    .strictObject({
      maxErrorPx: z.number().nonnegative(),
      points: z.array(z.strictObject({ id: recorded, reference: point, candidate: point })).min(1),
    })
    .optional(),
});
const pngSignature = Buffer.from('89504e470d0a1a0a', 'hex');

function readCapture(path, capture, { width, height }, label) {
  const bytes = readFileSync(path);
  if (createHash('sha256').update(bytes).digest('hex') !== capture.sha256) {
    throw new Error(`${label} PNG SHA-256 does not match the packet`);
  }
  // Check dimensions before the decoder allocates from the IHDR.
  if (
    bytes.length < 33 ||
    !bytes.subarray(0, 8).equals(pngSignature) ||
    bytes.readUInt32BE(8) !== 13 ||
    bytes.toString('ascii', 12, 16) !== 'IHDR'
  ) {
    throw new Error(`${label} is missing a valid PNG header`);
  }
  const actualWidth = bytes.readUInt32BE(16);
  const actualHeight = bytes.readUInt32BE(20);
  if (actualWidth !== width || actualHeight !== height) {
    throw new Error(
      `${label} PNG is ${actualWidth}x${actualHeight}; registered viewport is ${width}x${height}`
    );
  }
  if (bytes[24] !== 8 || ![2, 6].includes(bytes[25]) || bytes[28] !== 0) {
    throw new Error(`${label} must be a non-interlaced 8-bit RGB or RGBA PNG`);
  }
  try {
    return PNG.sync.read(bytes).data;
  } catch (error) {
    throw new Error(`${label} PNG could not be decoded: ${error.message}`, { cause: error });
  }
}

function measureLandmarks(landmarks, { width, height }) {
  const ids = new Set();
  const points = landmarks.points.map(({ id, reference, candidate }) => {
    if (ids.has(id)) throw new Error(`Duplicate landmark: ${id}`);
    ids.add(id);
    if ([reference, candidate].some(([x, y]) => x >= width || y >= height)) {
      throw new Error(`Landmark ${id} is outside the registered viewport`);
    }
    const dx = candidate[0] - reference[0];
    const dy = candidate[1] - reference[1];
    return { id, reference, candidate, dx, dy, errorPx: Math.hypot(dx, dy) };
  });
  const maxObservedErrorPx = points.reduce((max, point) => Math.max(max, point.errorPx), 0);
  return {
    points,
    maxObservedErrorPx,
    maxErrorPx: landmarks.maxErrorPx,
    pass: maxObservedErrorPx <= landmarks.maxErrorPx,
  };
}

function measurePixels(reference, candidate, { width, height }, limits, heatmap) {
  let differentPixels = 0;
  let outlierPixels = 0;
  let maxChannelDelta = 0;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0, i = 0; y < height; y++) {
    for (let x = 0; x < width; x++, i += 4) {
      if (reference[i + 3] !== 255 || candidate[i + 3] !== 255) {
        throw new Error(`Both captures must be opaque; found transparency at (${x}, ${y})`);
      }
      const delta = Math.max(
        Math.abs(candidate[i] - reference[i]),
        Math.abs(candidate[i + 1] - reference[i + 1]),
        Math.abs(candidate[i + 2] - reference[i + 2])
      );
      if (delta > 0) differentPixels++;
      maxChannelDelta = Math.max(maxChannelDelta, delta);
      const outlier = delta > limits.channelDeltaThreshold;
      if (outlier) {
        outlierPixels++;
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
      }
      if (heatmap) {
        heatmap.data[i] = delta > 0 ? 255 : 0;
        heatmap.data[i + 1] = delta > 0 && !outlier ? 160 : 0;
        heatmap.data[i + 2] = 0;
        heatmap.data[i + 3] = 255;
      }
    }
  }
  const totalPixels = width * height;
  const outlierFraction = outlierPixels / totalPixels;
  return {
    totalPixels,
    differentPixels,
    outlierPixels,
    outlierFraction,
    maxChannelDelta,
    outlierBounds: outlierPixels
      ? { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 }
      : null,
    pass: outlierFraction <= limits.maxOutlierFraction,
  };
}

export function compareVisual(packetPath, diffPath, { diffOnFailure = false } = {}) {
  const parsed = packetSchema.safeParse(JSON.parse(readFileSync(packetPath, 'utf8')));
  if (!parsed.success) {
    const issues = parsed.error.issues.map(({ path, message }) => `${path.join('.')}: ${message}`);
    throw new Error(`Invalid comparison packet:\n${issues.join('\n')}`);
  }
  const { scenario, route, reference, candidate, limits } = parsed.data;
  const nativeReference = reference.source === 'native';
  if (
    nativeReference &&
    (route !== '/' || candidate.source !== 'browser' || !parsed.data.landmarks)
  ) {
    throw new Error('Native comparisons require a game route, a browser candidate, and landmarks');
  }
  for (const key of Object.keys(setupSchema.shape)) {
    if (!isDeepStrictEqual(reference.setup[key], candidate.setup[key])) {
      throw new Error(`Capture setup mismatch: ${key}`);
    }
  }

  const { viewport } = reference.setup;
  const landmarks = parsed.data.landmarks && measureLandmarks(parsed.data.landmarks, viewport);
  const referencePath = realpathSync(resolve(dirname(packetPath), reference.image));
  const candidatePath = realpathSync(resolve(dirname(packetPath), candidate.image));
  if (nativeReference && referencePath === candidatePath) {
    throw new Error('The native reference must be an independent capture, not the candidate file');
  }

  const referencePixels = readCapture(referencePath, reference, viewport, 'Reference');
  const candidatePixels = readCapture(candidatePath, candidate, viewport, 'Candidate');
  const heatmap = diffPath === undefined ? null : new PNG(viewport);
  const pixels = measurePixels(referencePixels, candidatePixels, viewport, limits, heatmap);
  const pass = pixels.pass && (landmarks?.pass ?? true);
  if (heatmap && (!diffOnFailure || !pass))
    writeFileSync(diffPath, PNG.sync.write(heatmap), { flag: 'wx' });
  return {
    format: 1,
    scenario,
    route,
    evidence: nativeReference ? 'native-reference' : 'local-only',
    reference,
    candidate,
    limits,
    pixels,
    landmarks,
    pass,
  };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const usage = 'Usage: node tools/qa/compare-visual.mjs <packet.json> [--diff <new-heatmap.png>]';
  try {
    const { positionals, values } = parseArgs({
      allowPositionals: true,
      options: { diff: { type: 'string' }, help: { type: 'boolean' } },
    });
    if (values.help) {
      console.log(usage);
    } else {
      if (positionals.length !== 1) throw new Error(usage);
      const report = compareVisual(resolve(positionals[0]), values.diff);
      console.log(JSON.stringify(report, null, 2));
      process.exitCode = report.pass ? 0 : 1;
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
