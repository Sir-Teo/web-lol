import initialVisibility from '../content/rift-initial-visibility.json';
import { setStableMaterialOrder, setStableObjectOrder } from './stable-opaque-order';
import { MapTexturePrefetch } from './map-texture-prefetch';
import { MapTextureResidency } from './map-texture-residency';
import {
  installMapGeometryTransport,
  prefetchMapGeometryTransport,
} from './map-geometry-transport';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DDSLoader } from 'three/addons/loaders/DDSLoader.js';
import { gunzipSync } from 'three/addons/libs/fflate.module.js';

interface DxtRecord {
  uri: string;
  width: number;
  height: number;
  mipLevels: number;
  format?: 'DXT1' | 'DXT5';
  gpuBytes: number;
}

export interface LoadRiftOptions {
  /** Max bytes of compressed `.dds.gz` bytes retained synchronously in V8 heap.
   * Defaults to `Infinity` for deterministic synchronous tools/inspectors; gameplay
   * sets a bounded LRU cache backed by off-heap Blobs to stay well under the JS heap budget. */
  cpuTextureCacheBytes?: number;
  /** Release static mesh CPU TypedArrays after WebGL VBO upload and rehydrate
   * losslessly from verified `rift-geometry.bin.gz` on WebGL context restore. */
  dropStaticCpuGeometry?: boolean;
  /** Optional predicate identifying meshes whose CPU `position` and `index`
   * buffers must stay resident (e.g. ground decal receivers). */
  keepCpuPositionAndIndex?: (mesh: THREE.Mesh) => boolean;
}

type TypedArrayCtor = new (
  buffer: ArrayBuffer,
  byteOffset: number,
  length: number
) => THREE.TypedArray;

interface ReleasedAttrEntry {
  readonly target: THREE.BufferAttribute | THREE.InterleavedBuffer;
  readonly ctor: TypedArrayCtor;
  readonly byteOffset: number;
  readonly length: number;
  released: boolean;
}

const EMPTY_TYPED_ARRAYS = new Map<TypedArrayCtor, THREE.TypedArray>();

function emptyTypedArrayFor(ctor: TypedArrayCtor): THREE.TypedArray {
  let empty = EMPTY_TYPED_ARRAYS.get(ctor);
  if (!empty) {
    empty = new ctor(new ArrayBuffer(0), 0, 0);
    EMPTY_TYPED_ARRAYS.set(ctor, empty);
  }
  return empty;
}

/** Releases static Rift VBO/IBO CPU TypedArrays immediately after GPU upload
 * while preserving lossless, hash-verified rehydration on WebGL context restore. */
export class StaticGeometryBacking {
  private entries: ReleasedAttrEntry[] = [];
  private attachedTargets = new Set<THREE.BufferAttribute | THREE.InterleavedBuffer>();
  private geometryEntries = new Map<THREE.BufferGeometry, ReleasedAttrEntry[]>();
  private needsRestore = false;
  private restoring: Promise<void> | null = null;

  constructor(private readonly reloadGeometry: () => Promise<ArrayBuffer>) {}

  attach(
    geometry: THREE.BufferGeometry,
    keepPosIdx: boolean,
    viewMeta: WeakMap<ArrayBuffer, { readonly byteOffset: number; readonly byteLength: number }>
  ): void {
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();

    const keptInterleaved = new Set<THREE.InterleavedBuffer>();
    if (keepPosIdx) {
      const posAttr = geometry.getAttribute('position');
      if (posAttr && (posAttr as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute) {
        keptInterleaved.add((posAttr as THREE.InterleavedBufferAttribute).data);
      }
    }

    const geoList = this.geometryEntries.get(geometry) ?? [];
    const registerTarget = (target: THREE.BufferAttribute | THREE.InterleavedBuffer) => {
      if (this.attachedTargets.has(target)) return;
      const arr = target.array;
      const meta = viewMeta.get(arr.buffer as ArrayBuffer);
      if (!meta || arr.byteLength === 0) return;
      this.attachedTargets.add(target);
      const entry: ReleasedAttrEntry = {
        target,
        ctor: arr.constructor as TypedArrayCtor,
        byteOffset: meta.byteOffset + arr.byteOffset,
        length: arr.length,
        released: false,
      };
      this.entries.push(entry);
      geoList.push(entry);
      target.onUpload(() => {
        if (!entry.released) {
          entry.released = true;
          entry.target.array = emptyTypedArrayFor(entry.ctor);
        }
      });
    };

    if (!keepPosIdx) {
      const index = geometry.getIndex();
      if (index) registerTarget(index);
    }
    for (const [name, attr] of Object.entries(geometry.attributes)) {
      if (keepPosIdx && name === 'position') continue;
      if ((attr as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute) {
        const ib = (attr as THREE.InterleavedBufferAttribute).data;
        if (!keptInterleaved.has(ib)) registerTarget(ib);
      } else if (attr instanceof THREE.BufferAttribute) {
        registerTarget(attr);
      }
    }
    if (geoList.length > 0 && !this.geometryEntries.has(geometry)) {
      this.geometryEntries.set(geometry, geoList);
    }
  }

  /** Upload any still-CPU-resident static Rift geometries into WebGL via a
   * clipped 1x1 off-screen draw so off-screen/hidden meshes drop CPU RAM too. */
  flushToGpu(renderer: THREE.WebGLRenderer): void {
    if (renderer.getContext().isContextLost()) return;
    const pendingGeos: THREE.BufferGeometry[] = [];
    for (const [geo, list] of this.geometryEntries) {
      for (let i = 0; i < list.length; i++) {
        if (!list[i].released) {
          pendingGeos.push(geo);
          break;
        }
      }
    }
    if (pendingGeos.length === 0) return;

    const dummyScene = new THREE.Scene();
    const dummyCam = new THREE.PerspectiveCamera();
    const dummyMat = new THREE.RawShaderMaterial({
      uniforms: { uZero: { value: 0 } },
      vertexShader: [
        'precision mediump float;',
        'attribute vec3 position;',
        'attribute vec2 uv;',
        'attribute vec4 color;',
        'uniform float uZero;',
        'void main() {',
        '  float keep = (position.x + uv.x + color.r) * uZero;',
        '  gl_Position = vec4(2.0 + keep, 2.0, 2.0, 1.0);',
        '}',
      ].join('\n'),
      fragmentShader: [
        'precision mediump float;',
        'void main() {',
        '  gl_FragColor = vec4(0.0);',
        '}',
      ].join('\n'),
      colorWrite: false,
      depthWrite: false,
      depthTest: false,
    });
    for (let i = 0; i < pendingGeos.length; i++) {
      const mesh = new THREE.Mesh(pendingGeos[i], dummyMat);
      mesh.frustumCulled = false;
      dummyScene.add(mesh);
    }
    const rt = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false, stencilBuffer: false });
    const prevTarget = renderer.getRenderTarget();
    const prevAutoClear = renderer.autoClear;
    try {
      renderer.setRenderTarget(rt);
      renderer.autoClear = false;
      renderer.render(dummyScene, dummyCam);
    } finally {
      renderer.setRenderTarget(prevTarget);
      renderer.autoClear = prevAutoClear;
      rt.dispose();
      dummyMat.dispose();
    }
  }

  markContextLost(): void {
    if (this.entries.length > 0) this.needsRestore = true;
  }

  async restoreIfNeeded(renderer: THREE.WebGLRenderer): Promise<void> {
    if (!this.needsRestore || this.entries.length === 0) return;
    if (this.restoring) return this.restoring;
    this.restoring = (async () => {
      const bytes = await this.reloadGeometry();
      if (renderer.getContext().isContextLost()) return;
      for (let i = 0; i < this.entries.length; i++) {
        const entry = this.entries[i];
        entry.target.array = new entry.ctor(bytes, entry.byteOffset, entry.length);
        entry.released = false;
      }
      this.needsRestore = false;
      this.flushToGpu(renderer);
    })().finally(() => {
      this.restoring = null;
    });
    return this.restoring;
  }
}

interface DxtBackingEntry {
  readonly name: string;
  readonly record: DxtRecord;
  readonly uri: string;
  blob: Blob | null;
  syncBytes: Uint8Array | null;
  loading: Promise<void> | null;
  placeholder: boolean;
  needsUpload: boolean;
}

const DDS_LOADER = new DDSLoader();
const DUMMY_DXT1_MIP: THREE.CompressedTextureMipmap = {
  data: new Uint8Array(8),
  width: 4,
  height: 4,
};
const DUMMY_DXT5_MIP: THREE.CompressedTextureMipmap = {
  data: new Uint8Array(16),
  width: 4,
  height: 4,
};

function dxtFormat(format: DxtRecord['format']): THREE.CompressedPixelFormat {
  return format === 'DXT5' ? THREE.RGBA_S3TC_DXT5_Format : THREE.RGBA_S3TC_DXT1_Format;
}

function isGzipBytes(bytes: Uint8Array): boolean {
  return bytes.byteLength >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
}

function isDdsBytes(bytes: Uint8Array): boolean {
  return (
    bytes.byteLength >= 4 &&
    bytes[0] === 0x44 &&
    bytes[1] === 0x44 &&
    bytes[2] === 0x53 &&
    bytes[3] === 0x20
  );
}

function parseInflatedDds(
  inflated: Uint8Array,
  name: string,
  record: DxtRecord
): { mipmaps: THREE.CompressedTextureMipmap[]; format: THREE.CompressedPixelFormat } {
  if (inflated.byteLength < 128 || !isDdsBytes(inflated))
    throw new Error(`Invalid DDS header: ${name}`);
  const buffer =
    inflated.byteOffset === 0 && inflated.byteLength === inflated.buffer.byteLength
      ? (inflated.buffer as ArrayBuffer)
      : (inflated.buffer.slice(
          inflated.byteOffset,
          inflated.byteOffset + inflated.byteLength
        ) as ArrayBuffer);
  const parsed = DDS_LOADER.parse(buffer, true);
  if (
    parsed.width !== record.width ||
    parsed.height !== record.height ||
    parsed.mipmaps.length !== record.mipLevels
  )
    throw new Error(`Invalid map texture: ${name}`);
  if (
    parsed.format !== THREE.RGB_S3TC_DXT1_Format &&
    parsed.format !== THREE.RGBA_S3TC_DXT5_Format
  )
    throw new Error(`Unsupported map texture format: ${name}`);
  // TEX BC1 includes one-bit alpha. DDSLoader labels DXT1 as RGB, which
  // would turn transparent leaves into opaque black quads on the GPU.
  const format =
    parsed.format === THREE.RGB_S3TC_DXT1_Format
      ? THREE.RGBA_S3TC_DXT1_Format
      : THREE.RGBA_S3TC_DXT5_Format;
  return { mipmaps: parsed.mipmaps, format };
}

function parseDdsBuffer(
  raw: Uint8Array,
  name: string,
  record: DxtRecord
): { mipmaps: THREE.CompressedTextureMipmap[]; format: THREE.CompressedPixelFormat } {
  const inflated = isGzipBytes(raw) ? gunzipSync(raw) : raw;
  return parseInflatedDds(inflated, name, record);
}

async function inflateGzipAsync(raw: Uint8Array): Promise<Uint8Array> {
  if (!isGzipBytes(raw)) return raw;
  if (typeof DecompressionStream !== 'function') return gunzipSync(raw);
  const stream = new ReadableStream<BufferSource>({
    start(controller) {
      controller.enqueue(raw as unknown as BufferSource);
      controller.close();
    },
  }).pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Keeps uncompressed BC1/BC3 mipmaps out of V8 heap after GPU upload while preserving
 * bit-exact synchronous re-upload on residency eviction and WebGL context recovery. */
class DxtTextureBacking {
  private entries = new Map<THREE.CompressedTexture, DxtBackingEntry>();
  private syncCache = new Map<THREE.CompressedTexture, Uint8Array>();
  private syncBytes = 0;

  constructor(private readonly maxSyncBytes: number) {}

  register(
    texture: THREE.CompressedTexture,
    name: string,
    record: DxtRecord,
    uri: string,
    blob: Blob | null,
    syncBytes: Uint8Array | null
  ): void {
    const entry: DxtBackingEntry = {
      name,
      record,
      uri,
      blob,
      syncBytes: null,
      loading: null,
      placeholder: false,
      needsUpload: true,
    };
    this.entries.set(texture, entry);
    if (syncBytes) this.storeSync(texture, entry, syncBytes);
    // Drop uncompressed BC blocks immediately after WebGL uploads them.
    texture.onUpdate = () => {
      if (texture.mipmaps.length === 0) return;
      texture.mipmaps = [];
      if (!entry.placeholder) entry.needsUpload = false;
    };
  }

  private touchSync(texture: THREE.CompressedTexture, bytes: Uint8Array): void {
    this.syncCache.delete(texture);
    this.syncCache.set(texture, bytes);
  }

  private storeSync(
    texture: THREE.CompressedTexture,
    entry: DxtBackingEntry,
    bytes: Uint8Array
  ): void {
    const prev = this.syncCache.get(texture);
    if (prev) {
      this.syncBytes -= prev.byteLength;
      this.syncCache.delete(texture);
    }
    entry.syncBytes = bytes;
    this.syncCache.set(texture, bytes);
    this.syncBytes += bytes.byteLength;
    if (!Number.isFinite(this.maxSyncBytes)) return;
    for (const [oldTexture, oldBytes] of this.syncCache) {
      if (this.syncBytes <= this.maxSyncBytes || oldTexture === texture) break;
      const oldEntry = this.entries.get(oldTexture);
      if (oldEntry) {
        oldEntry.blob ??= new Blob([oldBytes as Uint8Array<ArrayBuffer>]);
        oldEntry.syncBytes = null;
      }
      this.syncCache.delete(oldTexture);
      this.syncBytes -= oldBytes.byteLength;
    }
  }

  private hydrateAsync(texture: THREE.CompressedTexture, entry: DxtBackingEntry): Promise<void> {
    if (texture.mipmaps.length > 0 && !entry.placeholder) return Promise.resolve();
    if (entry.loading) return entry.loading;
    entry.needsUpload = true;
    entry.loading = (async () => {
      let bytes = entry.syncBytes;
      if (!bytes) {
        if (entry.blob) {
          bytes = new Uint8Array(await entry.blob.arrayBuffer());
        } else {
          const response = await fetch(entry.uri);
          if (!response.ok) throw new Error(`Failed map texture: ${entry.name}`);
          bytes = new Uint8Array(await response.arrayBuffer());
          if (!isGzipBytes(bytes) && !isDdsBytes(bytes))
            throw new Error(`Invalid DDS header: ${entry.name}`);
        }
        this.storeSync(texture, entry, bytes);
      } else {
        this.touchSync(texture, bytes);
      }
      const inflated = await inflateGzipAsync(bytes);
      // Skip overwriting if a visible draw already uploaded synchronously while inflating.
      if (!entry.needsUpload && !entry.placeholder) return;
      const parsed = parseInflatedDds(inflated, entry.name, entry.record);
      if (entry.placeholder) {
        // Release temporary 4x4 immutable texStorage2D before re-uploading full mipmaps.
        texture.dispose();
        entry.placeholder = false;
      }
      texture.format = parsed.format;
      texture.mipmaps = parsed.mipmaps;
      texture.needsUpdate = true;
    })().finally(() => {
      entry.loading = null;
    });
    return entry.loading;
  }

  /** Synchronously prepares mipmaps when already inflated or cached;
   * otherwise kicks off off-thread gzip inflation / Blob hydration so prefetch skips the
   * frame or draw binds a 4x4 placeholder without main-thread gunzip stalls. */
  ensureForUpload(
    texture: THREE.Texture,
    residency: MapTextureResidency,
    allowPlaceholder: boolean
  ): boolean {
    const entry = this.entries.get(texture as THREE.CompressedTexture);
    if (!entry) return true;
    const compressed = texture as THREE.CompressedTexture;
    if (residency.isResident(compressed) && !entry.placeholder) {
      if (entry.syncBytes) this.touchSync(compressed, entry.syncBytes);
      return true;
    }
    if (compressed.mipmaps.length > 0 && !entry.placeholder) {
      if (entry.syncBytes) this.touchSync(compressed, entry.syncBytes);
      return true;
    }
    if (entry.syncBytes) {
      this.touchSync(compressed, entry.syncBytes);
      if (entry.placeholder) {
        compressed.dispose();
        entry.placeholder = false;
      }
      const parsed = parseDdsBuffer(entry.syncBytes, entry.name, entry.record);
      compressed.format = parsed.format;
      compressed.mipmaps = parsed.mipmaps;
      compressed.needsUpdate = true;
      return true;
    }
    void this.hydrateAsync(compressed, entry);
    if (allowPlaceholder) {
      if (!entry.placeholder || compressed.mipmaps.length === 0) {
        compressed.mipmaps = [
          entry.record.format === 'DXT5' ? DUMMY_DXT5_MIP : DUMMY_DXT1_MIP,
        ];
        entry.placeholder = true;
        compressed.needsUpdate = true;
      }
    }
    return false;
  }

  contextRestored(): void {
    for (const [texture, entry] of this.entries) {
      entry.placeholder = false;
      entry.needsUpload = true;
      if (texture.mipmaps.length > 0) texture.needsUpdate = true;
    }
  }

  async warmTextures(textures: Iterable<THREE.Texture>): Promise<void> {
    const tasks: Promise<void>[] = [];
    for (const texture of textures) {
      const compressed = texture as THREE.CompressedTexture;
      const entry = this.entries.get(compressed);
      if (entry && (compressed.mipmaps.length === 0 || entry.placeholder))
        tasks.push(this.hydrateAsync(compressed, entry));
    }
    if (tasks.length) await Promise.all(tasks);
  }
}

function textureBytes(texture: THREE.Texture, gpuBytesByTexture: ReadonlyMap<THREE.Texture, number>): number {
  const known = gpuBytesByTexture.get(texture);
  if (known !== undefined) return known;
  const image = texture.image as { width: number; height: number };
  let width = image.width,
    height = image.height,
    bytes = 0;
  do {
    bytes += width * height * 4;
    if (!texture.generateMipmaps || (width === 1 && height === 1)) break;
    width = Math.max(1, Math.floor(width / 2));
    height = Math.max(1, Math.floor(height / 2));
  } while (true);
  return bytes;
}

function attachMeshTextureHooks(
  object: THREE.Mesh,
  residency: MapTextureResidency,
  backing: DxtTextureBacking | null,
  grassTint: THREE.Texture,
  grassTintBytes: number,
  gpuBytesByTexture: ReadonlyMap<THREE.Texture, number>,
  maxAnisotropy: number
): void {
  const materials = Array.isArray(object.material) ? object.material : [object.material];
  const matMeta = new Map<
    THREE.Material,
    { map: THREE.Texture | null; mapBytes: number; needsGrassTint: boolean }
  >();
  for (let i = 0; i < materials.length; i++) {
    const material = materials[i];
    const basic = material as THREE.MeshBasicMaterial;
    const map = basic.map ?? null;
    if (map) map.anisotropy = maxAnisotropy;
    const needsGrassTint = material.name.endsWith('/VertexDeform_inst');
    matMeta.set(material, {
      map,
      mapBytes: map ? textureBytes(map, gpuBytesByTexture) : 0,
      needsGrassTint,
    });
    if (needsGrassTint) {
      // Static tint approximation from the source grass-color map. Motion,
      // see-through behavior and the precise source UV fit remain separate work.
      basic.onBeforeCompile = (shader) => {
        shader.uniforms.riftGrassTint = { value: grassTint };
        shader.vertexShader = `varying vec2 vRiftGrassUV;\n${shader.vertexShader}`.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvec3 riftWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvRiftGrassUV = vec2(riftWorld.x + 74.25, riftWorld.z + 74.25) / 148.5;'
        );
        shader.fragmentShader =
          `uniform sampler2D riftGrassTint;\nvarying vec2 vRiftGrassUV;\n${shader.fragmentShader}`.replace(
            '#include <map_fragment>',
            '#include <map_fragment>\ndiffuseColor.rgb *= texture2D(riftGrassTint, vRiftGrassUV).rgb;'
          );
      };
      basic.customProgramCacheKey = () => 'rift-grass-tint-v1';
    }
  }
  const previousRender = object.onBeforeRender;
  const hasPrevious = previousRender !== THREE.Object3D.prototype.onBeforeRender;
  const singleMat = materials.length === 1 ? materials[0] : null;
  const singleMeta = singleMat ? matMeta.get(singleMat)! : null;
  object.onBeforeRender = function (renderer, scene, camera, geometry, material, group) {
    if (hasPrevious) previousRender.call(this, renderer, scene, camera, geometry, material, group);
    const meta = material === singleMat ? singleMeta : matMeta.get(material);
    if (meta) {
      if (meta.map) {
        const ready = !backing || backing.ensureForUpload(meta.map, residency, true);
        if (ready) residency.touch(meta.map, meta.mapBytes);
      }
      if (meta.needsGrassTint) {
        const ready = !backing || backing.ensureForUpload(grassTint, residency, true);
        if (ready) residency.touch(grassTint, grassTintBytes);
      }
    } else {
      const basic = material as THREE.MeshBasicMaterial;
      if (basic.map) {
        const ready = !backing || backing.ensureForUpload(basic.map, residency, true);
        if (ready) residency.touch(basic.map, textureBytes(basic.map, gpuBytesByTexture));
      }
      if (material.name.endsWith('/VertexDeform_inst')) {
        const ready = !backing || backing.ensureForUpload(grassTint, residency, true);
        if (ready) residency.touch(grassTint, grassTintBytes);
      }
    }
  };
}

function attachContextRestored(
  canvas: HTMLCanvasElement,
  residency: MapTextureResidency,
  backing: DxtTextureBacking | null
): void {
  canvas.addEventListener(
    'webglcontextrestored',
    () => {
      backing?.contextRestored();
      residency.contextRestored();
    },
    { capture: true }
  );
}

function createResetTextureBacking(backing: DxtTextureBacking): () => void {
  return () => backing.contextRestored();
}

function createPrepareVisibleTextures(
  scene: THREE.Object3D,
  meshTextures: ReadonlyMap<THREE.Object3D, ReadonlyMap<THREE.Texture, number>>,
  grassTint: THREE.Texture,
  backing: DxtTextureBacking
): (camera: THREE.Camera) => Promise<void> {
  return async (camera: THREE.Camera) => {
    camera.updateMatrixWorld();
    const frustum = new THREE.Frustum().setFromProjectionMatrix(
      new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
      camera.coordinateSystem
    );
    const visible = new Set<THREE.Texture>([grassTint]);
    scene.traverseVisible((object) => {
      const textures = meshTextures.get(object);
      if (!textures || !object.layers.test(camera.layers)) return;
      if (object.frustumCulled && !frustum.intersectsObject(object)) return;
      for (const texture of textures.keys()) visible.add(texture);
    });
    await backing.warmTextures(visible);
  };
}

function createPrefetchPrepare(
  backing: DxtTextureBacking,
  residency: MapTextureResidency
): (texture: THREE.Texture) => boolean {
  return (texture) => backing.ensureForUpload(texture, residency, false);
}

function collectVisibleImageNames(
  json: {
    nodes?: Array<{ name?: string; mesh?: number }>;
    meshes?: Array<{ primitives?: Array<{ material?: number }> }>;
    materials?: Array<{
      pbrMetallicRoughness?: { baseColorTexture?: { index: number } };
    }>;
    textures?: Array<{
      source?: number;
      extensions?: { EXT_texture_webp?: { source?: number } };
    }>;
    images?: Array<{ name?: string }>;
  },
  hiddenNodes: ReadonlySet<string>
): Set<string> {
  const visible = new Set<string>(['grasstint_srx']);
  for (const node of json.nodes ?? []) {
    if (node.name && hiddenNodes.has(node.name)) continue;
    if (node.mesh === undefined) continue;
    const mesh = json.meshes?.[node.mesh];
    for (const primitive of mesh?.primitives ?? []) {
      if (primitive.material === undefined) continue;
      const texIndex = json.materials?.[primitive.material]?.pbrMetallicRoughness?.baseColorTexture?.index;
      if (texIndex === undefined) continue;
      const tex = json.textures?.[texIndex];
      const sourceIndex = tex?.extensions?.EXT_texture_webp?.source ?? tex?.source;
      const imageName = sourceIndex === undefined ? undefined : json.images?.[sourceIndex]?.name;
      if (imageName) visible.add(imageName);
    }
  }
  return visible;
}

let prefetchedRiftDxt: Promise<Record<string, DxtRecord>> | null = null;
let prefetchedRiftGltf: Promise<ArrayBuffer> | null = null;
let prefetchedMinimap: Promise<HTMLImageElement> | null = null;

function fetchMinimapImage(base: string): Promise<HTMLImageElement> {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Minimap image could not be loaded'));
    image.src = `${base}rift-minimap.webp`;
  });
}

/** Load the Rift minimap image, reusing any in-flight boot prefetch. */
export function loadRiftMinimap(base = 'assets/maps/'): Promise<HTMLImageElement> {
  const pending = prefetchedMinimap;
  prefetchedMinimap = null;
  return pending ?? fetchMinimapImage(base);
}

/** Start fetching Rift map manifests, minimap, and compressed geometry early during boot. */
export function prefetchRiftEnvironment(base = 'assets/maps/'): void {
  prefetchMapGeometryTransport(base);
  if (!prefetchedRiftDxt) {
    prefetchedRiftDxt = fetch(`${base}rift-dxt.json`).then((r) => {
      if (!r.ok) throw new Error('Map texture manifest could not be loaded');
      return r.json() as Promise<Record<string, DxtRecord>>;
    });
    prefetchedRiftDxt.catch(() => {
      prefetchedRiftDxt = null;
    });
  }
  if (!prefetchedRiftGltf) {
    prefetchedRiftGltf = fetch(`${base}rift.gltf`).then((r) => {
      if (!r.ok) throw new Error('Map glTF could not be loaded');
      return r.arrayBuffer();
    });
    prefetchedRiftGltf.catch(() => {
      prefetchedRiftGltf = null;
    });
  }
  if (!prefetchedMinimap && typeof Image === 'function') {
    prefetchedMinimap = fetchMinimapImage(base);
    prefetchedMinimap.catch(() => {
      prefetchedMinimap = null;
    });
  }
}

/** Original BC blocks on compatible GPUs; verified full-resolution WebP otherwise. */
export async function loadRift(
  renderer: THREE.WebGLRenderer,
  forceWebP = false,
  options: LoadRiftOptions = {}
): Promise<THREE.Group> {
  const base = 'assets/maps/';
  const loader = new GLTFLoader();
  const dxtPending = prefetchedRiftDxt;
  prefetchedRiftDxt = null;
  const gltfPending = prefetchedRiftGltf;
  prefetchedRiftGltf = null;
  const [records, geometryTransport] = await Promise.all([
    dxtPending ??
      fetch(`${base}rift-dxt.json`).then((response) => {
        if (!response.ok) throw new Error('Map texture manifest could not be loaded');
        return response.json() as Promise<Record<string, DxtRecord>>;
      }),
    installMapGeometryTransport(loader, base),
  ]).catch((error) => {
    throw error;
  });
  const native =
    !forceWebP &&
    renderer.extensions.has('WEBGL_compressed_texture_s3tc') &&
    renderer.extensions.has('WEBGL_compressed_texture_s3tc_srgb');
  const maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const cpuTextureCacheBytes = options.cpuTextureCacheBytes ?? Infinity;
  const eagerAllVisible = !Number.isFinite(cpuTextureCacheBytes);
  const backing = native ? new DxtTextureBacking(cpuTextureCacheBytes) : null;
  const hiddenNodeSet = new Set(initialVisibility.hiddenNodes);
  const cache = new Map<string, Promise<THREE.CompressedTexture>>();
  const gpuBytesByTexture = new Map<THREE.Texture, number>();

  async function compressed(
    name: string,
    eagerLoad: boolean
  ): Promise<THREE.CompressedTexture> {
    let pending = cache.get(name);
    if (!pending) {
      pending = (async () => {
        const record = records[name];
        if (!record) throw new Error(`Missing map texture: ${name}`);
        const uri = base + record.uri;
        let blob: Blob | null = null;
        let syncBytes: Uint8Array | null = null;
        if (eagerLoad) {
          const response = await fetch(uri);
          if (!response.ok) throw new Error(`Failed map texture: ${name}`);
          if (Number.isFinite(cpuTextureCacheBytes)) {
            blob = await response.blob();
            const head = new Uint8Array(await blob.slice(0, 4).arrayBuffer());
            if (!isGzipBytes(head) && !isDdsBytes(head))
              throw new Error(`Invalid DDS header: ${name}`);
          } else {
            const raw = new Uint8Array(await response.arrayBuffer());
            if (!isGzipBytes(raw) && !isDdsBytes(raw))
              throw new Error(`Invalid DDS header: ${name}`);
            syncBytes = raw;
          }
        }
        const texture = new THREE.CompressedTexture(
          [],
          record.width,
          record.height,
          dxtFormat(record.format)
        );
        texture.name = name;
        texture.flipY = false;
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.magFilter = THREE.LinearFilter;
        texture.minFilter = THREE.LinearMipmapLinearFilter;
        texture.generateMipmaps = false;
        texture.anisotropy = maxAnisotropy;
        texture.needsUpdate = true;
        backing!.register(texture, name, record, uri, blob, syncBytes);
        gpuBytesByTexture.set(texture, record.gpuBytes);
        return texture;
      })();
      cache.set(name, pending);
    }
    return pending;
  }

  let visibleImages: Set<string> | null = null;
  if (native)
    loader.register((parser) => ({
      // Replace the built-in WebP extension handler only for this source map.
      name: 'EXT_texture_webp',
      loadTexture: async (index: number) => {
        if (eagerAllVisible) visibleImages ??= collectVisibleImageNames(parser.json, hiddenNodeSet);
        const textureDef = parser.json.textures[index];
        const sourceIndex = textureDef.extensions?.EXT_texture_webp?.source ?? textureDef.source;
        const imageName = parser.json.images[sourceIndex].name;
        const texture = await compressed(
          imageName,
          eagerAllVisible && visibleImages!.has(imageName)
        );
        const sampler = parser.json.samplers?.[textureDef.sampler];
        // All authored samplers in this frozen artifact use linear filtering.
        const wrap = (value: number | undefined) =>
          value === 33071
            ? THREE.ClampToEdgeWrapping
            : value === 33648
              ? THREE.MirroredRepeatWrapping
              : THREE.RepeatWrapping;
        texture.wrapS = wrap(sampler?.wrapS);
        texture.wrapT = wrap(sampler?.wrapT);
        parser.associations.set(texture, { textures: index });
        return texture;
      },
    }));

  let gltf;
  try {
    if (gltfPending) {
      const gltfBuffer = await gltfPending;
      gltf = await loader.parseAsync(gltfBuffer, base);
    } else {
      gltf = await loader.loadAsync(`${base}rift.gltf`);
    }
  } finally {
    geometryTransport.release();
  }

  const grassTint = native
    ? await compressed('grasstint_srx', eagerAllVisible)
    : await new THREE.TextureLoader().loadAsync(`${base}textures/grasstint_srx.webp`);
  grassTint.flipY = false;
  grassTint.colorSpace = THREE.SRGBColorSpace;
  grassTint.wrapS = grassTint.wrapT = THREE.ClampToEdgeWrapping;
  const grassTintBytes = textureBytes(grassTint, gpuBytesByTexture);
  const residency = new MapTextureResidency();
  attachContextRestored(renderer.domElement, residency, backing);
  const scene = gltf.scene;
  scene.userData.textureResidency = residency;
  const staticGeometryBacking = options.dropStaticCpuGeometry
    ? new StaticGeometryBacking(geometryTransport.reloadGeometry)
    : null;
  const meshTextures = new Map<THREE.Object3D, Map<THREE.Texture, number>>();
  const pendingHidden = new Set(initialVisibility.hiddenNodes);
  let sourceObjectIndex = 0;
  scene.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    setStableObjectOrder(object, sourceObjectIndex++);
    const sourceNode = gltf.parser.associations.get(object)?.nodes;
    const sourceName =
      sourceNode === undefined ? undefined : gltf.parser.json.nodes[sourceNode].name;
    if (sourceName && pendingHidden.delete(sourceName)) object.visible = false;
    const textures = new Map<THREE.Texture, number>();
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      const sourceMaterial = gltf.parser.associations.get(material)?.materials;
      if (sourceMaterial === undefined) throw new Error('Map material lacks a source index');
      setStableMaterialOrder(material, sourceMaterial);
      const basic = material as THREE.MeshBasicMaterial;
      if (basic.map) textures.set(basic.map, textureBytes(basic.map, gpuBytesByTexture));
      if (material.name.endsWith('/VertexDeform_inst')) textures.set(grassTint, grassTintBytes);
    }
    meshTextures.set(object, textures);
    attachMeshTextureHooks(
      object,
      residency,
      backing,
      grassTint,
      grassTintBytes,
      gpuBytesByTexture,
      maxAnisotropy
    );
    if (staticGeometryBacking && object.geometry instanceof THREE.BufferGeometry) {
      const keepPosIdx = options.keepCpuPositionAndIndex?.(object) ?? false;
      staticGeometryBacking.attach(object.geometry, keepPosIdx, geometryTransport.viewMeta);
    }
  });
  (gltf.parser as unknown as { cache?: { removeAll(): void } }).cache?.removeAll();
  gltf.parser.associations.clear();
  if (pendingHidden.size)
    throw new Error(`Missing default-hidden map nodes: ${[...pendingHidden]}`);
  scene.userData.texturePrefetch = new MapTexturePrefetch(
    scene,
    residency,
    meshTextures,
    backing ? createPrefetchPrepare(backing, residency) : undefined
  );
  if (backing) {
    scene.userData.resetTextureBacking = createResetTextureBacking(backing);
    scene.userData.prepareVisibleTextures = createPrepareVisibleTextures(
      scene,
      meshTextures,
      grassTint,
      backing
    );
  }
  if (staticGeometryBacking) {
    scene.userData.staticGeometryBacking = staticGeometryBacking;
  }
  scene.userData.textureEncoding = native ? 'original-dxt' : 'lossless-webp';
  scene.userData.textureGpuBytes = native
    ? Object.values(records).reduce((sum, item) => sum + item.gpuBytes, 0)
    : null;
  return scene;
}
