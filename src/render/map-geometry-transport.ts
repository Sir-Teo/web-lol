import type { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

interface GeometryTransport {
  source: { uri: string; bytes: number; sha256: string };
  gzip: { uri: string; bytes: number; sha256: string };
}
const HEX_LUT: string[] = Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, '0'));

interface PrefetchedTransport {
  manifest: Promise<GeometryTransport>;
  decoded?: Promise<ArrayBuffer>;
}
const prefetchedTransports = new Map<string, PrefetchedTransport>();

async function loadAndVerifyGeometry(
  base: string,
  manifest: GeometryTransport
): Promise<ArrayBuffer> {
  const response = await fetch(base + manifest.gzip.uri);
  if (!response.ok) throw new Error('Compressed map geometry could not be loaded');
  let bytes = await response.arrayBuffer();
  // Static hosts may serve either the gzip wrapper or already decoded bytes.
  const magic = new Uint8Array(bytes, 0, Math.min(2, bytes.byteLength));
  if (magic[0] === 0x1f && magic[1] === 0x8b) {
    const stream = new ReadableStream<BufferSource>({
      start(controller) {
        controller.enqueue(bytes);
        controller.close();
      },
    }).pipeThrough(new DecompressionStream('gzip'));
    bytes = await new Response(stream).arrayBuffer();
  }
  if (bytes.byteLength !== manifest.source.bytes)
    throw new Error('Map geometry length mismatch');
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  let hash = '';
  for (let i = 0; i < digest.length; i++) hash += HEX_LUT[digest[i]];
  if (hash !== manifest.source.sha256) throw new Error('Map geometry hash mismatch');
  return bytes;
}

async function fetchManifest(base: string): Promise<GeometryTransport> {
  const response = await fetch(`${base}rift-geometry-gzip.json`);
  if (!response.ok) throw new Error('Map geometry transport manifest could not be loaded');
  const manifest = (await response.json()) as GeometryTransport;
  if (
    manifest.source.uri !== 'rift-geometry.bin' ||
    manifest.gzip.uri !== 'rift-geometry.bin.gz' ||
    !Number.isSafeInteger(manifest.source.bytes) ||
    manifest.source.bytes <= 0 ||
    !/^[0-9a-f]{64}$/.test(manifest.source.sha256)
  )
    throw new Error('Invalid map geometry transport manifest');
  return manifest;
}

/** Begin downloading and inflating compressed map geometry early during boot. */
export function prefetchMapGeometryTransport(base = 'assets/maps/'): void {
  if (prefetchedTransports.has(base)) return;
  const manifest = fetchManifest(base);
  const entry: PrefetchedTransport = { manifest };
  entry.decoded = manifest.then((m) => loadAndVerifyGeometry(base, m));
  entry.decoded.catch(() => {
    if (prefetchedTransports.get(base) === entry) prefetchedTransports.delete(base);
  });
  prefetchedTransports.set(base, entry);
}

export interface MapGeometryTransportHandle {
  readonly viewMeta: WeakMap<ArrayBuffer, { readonly byteOffset: number; readonly byteLength: number }>;
  readonly reloadGeometry: () => Promise<ArrayBuffer>;
  readonly release: () => void;
}

/** Keep the canonical glTF external buffer unchanged, substituting a byte-identical
 * compressed transport through GLTFLoader's buffer-view plugin interface.
 * Returns a handle to drop the retained decoded buffer once parsing finishes and
 * reload/rehydrate static buffers on WebGL context restore. */
export async function installMapGeometryTransport(
  loader: GLTFLoader,
  base: string
): Promise<MapGeometryTransportHandle> {
  const prefetched = prefetchedTransports.get(base);
  if (prefetched) prefetchedTransports.delete(base);
  const manifest = prefetched ? await prefetched.manifest : await fetchManifest(base);
  let decoded: Promise<ArrayBuffer> | undefined = prefetched?.decoded;
  const load = () => (decoded ??= loadAndVerifyGeometry(base, manifest));
  const viewMeta = new WeakMap<
    ArrayBuffer,
    { readonly byteOffset: number; readonly byteLength: number }
  >();
  // Start downloading and inflating immediately in parallel with rift.gltf download/parse.
  void load().catch(() => {});
  loader.register((parser) => ({
    name: 'LOCAL_lossless_map_geometry',
    loadBufferView(index) {
      const view = parser.json.bufferViews[index];
      const buffer = parser.json.buffers[view.buffer];
      if (buffer.uri !== manifest.source.uri) return null;
      if (buffer.byteLength !== manifest.source.bytes)
        throw new Error('glTF geometry length mismatch');
      const offset = view.byteOffset ?? 0,
        length = view.byteLength;
      if (
        !Number.isSafeInteger(offset) ||
        !Number.isSafeInteger(length) ||
        offset < 0 ||
        length < 0 ||
        offset + length > buffer.byteLength
      )
        throw new Error('Invalid map geometry buffer view');
      return load().then((bytes) => {
        const slice = bytes.slice(offset, offset + length);
        viewMeta.set(slice, { byteOffset: offset, byteLength: length });
        return slice;
      });
    },
  }));
  return {
    viewMeta,
    reloadGeometry: () => loadAndVerifyGeometry(base, manifest),
    release: () => {
      decoded = undefined;
    },
  };
}
