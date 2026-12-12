import { stableOpaqueSort } from '../render/stable-opaque-order';
import type { JungleMapInspection } from './jungle-map-inspection';
import type { MapTexturePrefetch } from '../render/map-texture-prefetch';
import type { MapTextureResidency } from '../render/map-texture-residency';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { loadRift } from '../render/rift-assets';
import './map-inspector.css';

const navigationColors = {
  brush: { label: 'Brush', color: '#58e283' },
  wall: { label: 'Wall', color: '#f16c58' },
  transparentWall: { label: 'Wall (lets sight through)', color: '#53d9f5' },
  structure: { label: 'Structure footprint', color: '#ca9ef4' },
  blueGate: { label: 'Blue-only passage', color: '#79a7ff' },
  redGate: { label: 'Red-only passage', color: '#fb81bc' },
  neutralVision: { label: 'No sight through gate', color: '#ffd36e' },
} as const;
type NavigationCategory = keyof typeof navigationColors;

const host = document.querySelector<HTMLDivElement>('#map-root')!;
host.innerHTML = `<header><div><small>REFERENCE INSPECTION · 16.18</small><h1>Summoner’s Rift</h1></div>
<nav aria-label="Map viewpoints"><button data-view="overview">Overview</button><button data-view="blue">Blue base</button><button data-view="mid">Mid lane</button><button data-view="river">River</button><button data-view="red">Red base</button><button id="grid" aria-pressed="false" aria-controls="nav-legend" disabled>Navigation</button><a href="./">Practice game <svg aria-hidden="true" width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M1 9L9 1M2 1H9V8"/></svg></a></nav></header>
<div id="status" role="status">Loading the full-resolution map…</div>
<footer><ul id="nav-legend" class="navigation-key" aria-label="Navigation legend" hidden>${Object.values(
  navigationColors
)
  .map(({ label, color }) => `<li style="--nav-color:${color}">${label}</li>`)
  .join(
    ''
  )}</ul><div><span class="camera-mouse">Drag to orbit · Right-drag to pan · Wheel to zoom · Tab for keys</span><span class="camera-touch">Drag to orbit · Two fingers to pan and pinch to zoom</span><span id="camera-keys">Keyboard: arrows to pan · Shift + arrows to orbit · +/− to zoom · Home for Overview</span></div><span>Static terrain study · Buildings and effects pending</span></footer>`;
const status = host.querySelector<HTMLDivElement>('#status')!;
const header = host.querySelector('header')!;
const footer = host.querySelector('footer')!;
const navigationButton = host.querySelector<HTMLButtonElement>('#grid')!;
const navigationLegend = host.querySelector<HTMLUListElement>('#nav-legend')!;
const viewButtons = [...host.querySelectorAll<HTMLButtonElement>('[data-view]')];
for (const button of viewButtons) button.disabled = true;
let renderer: THREE.WebGLRenderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true });
} catch (error) {
  status.textContent =
    'Unable to open the map. Enable WebGL 2 and hardware acceleration, then reload.';
  throw error;
}
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
renderer.setOpaqueSort(stableOpaqueSort);
const canvas = renderer.domElement;
canvas.setAttribute('aria-label', 'Rift terrain camera');
canvas.setAttribute('aria-describedby', 'camera-keys');
header.after(canvas);
const scene = new THREE.Scene();
scene.background = new THREE.Color('#0a151c');
const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.1, 1200);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.48;
controls.minDistance = 10;
controls.maxDistance = 350;
const ambient = new THREE.AmbientLight(0xffffff, 2);
scene.add(ambient);
// Source coordinates remain untouched in the artifact. Reflect Z so Order's
// (low X, low Z) base appears southwest, with +Y still representing elevation.
const map = new THREE.Group();
map.scale.set(0.01, 0.01, -0.01);
map.position.set(-74.25, 0, 74.25);
scene.add(map);
const views: Record<string, [number, number, number]> = {
  overview: [7425, 7425, 210],
  blue: [2200, 2200, 44],
  mid: [7425, 7425, 44],
  river: [10000, 4600, 48],
  red: [12500, 12500, 44],
};
let activeView: string | null = null;
let overviewCorners: THREE.Vector3[] = [];
let drawPending = true;
const invalidate = () => {
  drawPending = true;
};

function selectView(name: string | null): void {
  activeView = name;
  for (const button of viewButtons)
    button.setAttribute('aria-pressed', String(button.dataset.view === name));
}

function updateProjection(): void {
  const width = innerWidth;
  const height = innerHeight;
  camera.aspect = width / height;
  const top = header.getBoundingClientRect().bottom;
  const bottom = footer.getBoundingClientRect().top;
  if (activeView !== null && activeView !== 'overview') {
    let left = 0;
    let upper = top;
    const panel = jungle?.panel.getBoundingClientRect();
    if (panel?.width && panel.height) {
      const rightEdge = panel.right + 12;
      const lowerTop = panel.bottom + 12;
      if ((width - rightEdge) * (bottom - top) >= width * (bottom - lowerTop)) left = rightEdge;
      else upper = lowerTop;
    }
    if (left < width && upper < bottom) {
      const labelClearance = activeView === 'jungle-anchor' ? Math.min(16, (bottom - upper) / 4) : 0;
      const centerY = (upper + bottom) / 2 + labelClearance;
      camera.setViewOffset(width, height, -left / 2, height / 2 - centerY, width, height);
    } else camera.clearViewOffset();
    return;
  }
  if (activeView !== 'overview' || !overviewCorners.length) {
    const view = camera.view;
    if (view?.enabled)
      camera.setViewOffset(
        width,
        height,
        (view.offsetX * width) / view.fullWidth,
        (view.offsetY * height) / view.fullHeight,
        width,
        height
      );
    else camera.updateProjectionMatrix();
    return;
  }
  camera.zoom = 1;
  camera.clearViewOffset();
  if (bottom <= top) return;

  camera.updateMatrixWorld();
  const projected = new THREE.Box2();
  for (const corner of overviewCorners) {
    const point = corner.clone().project(camera);
    projected.expandByPoint(new THREE.Vector2(point.x, point.y));
  }
  const size = projected.getSize(new THREE.Vector2());
  const center = projected.getCenter(new THREE.Vector2());
  const gutter = Math.min(12, width / 4, (bottom - top) / 4);
  camera.zoom = Math.min(
    1,
    (2 * (width - 2 * gutter)) / (width * size.x),
    (2 * (bottom - top - 2 * gutter)) / (height * size.y)
  );
  // Shift the projection into the unobstructed area without tilting the orbit.
  const centerY = 1 - (top + bottom) / height;
  camera.setViewOffset(
    width,
    height,
    (center.x * camera.zoom * width) / 2,
    ((centerY - center.y * camera.zoom) * height) / 2,
    width,
    height
  );
}

function aimCamera(target: THREE.Vector3, distance: number, name: string | null = null): void {
  // Consume the prior orbit's damping before applying a fixed viewpoint.
  controls.enableDamping = false;
  controls.update();
  controls.target.copy(target);
  camera.position.copy(target).add(new THREE.Vector3(0, distance * 0.8, distance * 0.6));
  controls.update();
  controls.enableDamping = true;
  camera.zoom = 1;
  camera.clearViewOffset();
  selectView(name);
  updateProjection();
  invalidate();
}

function viewpoint(name: string): void {
  const [x, z, distance] = views[name];
  const target = new THREE.Vector3((x - 7425) * 0.01, 0, (7425 - z) * 0.01);
  aimCamera(target, distance, name);
}
for (const button of viewButtons) {
  button.addEventListener('click', () => viewpoint(button.dataset.view!));
}
function leaveViewpoint(): void {
  if (activeView !== null) selectView(null);
}
controls.addEventListener('start', leaveViewpoint);
function reframePinnedView(): void {
  if (activeView === null) return;
  updateProjection();
  invalidate();
}
canvas.addEventListener('focus', reframePinnedView);
canvas.addEventListener('blur', reframePinnedView);
canvas.addEventListener('keydown', (event) => {
  if (!ready || event.altKey || event.ctrlKey || event.metaKey) return;
  const pan = 12;
  const turn = Math.PI / 24;
  switch (event.key) {
    case 'ArrowLeft':
    case 'ArrowRight': {
      const direction = event.key === 'ArrowLeft' ? 1 : -1;
      if (event.shiftKey) controls.rotateLeft(direction * turn);
      else controls.pan(direction * pan, 0);
      break;
    }
    case 'ArrowUp':
    case 'ArrowDown': {
      const direction = event.key === 'ArrowUp' ? 1 : -1;
      if (event.shiftKey) controls.rotateUp(direction * turn);
      else controls.pan(0, direction * pan);
      break;
    }
    case '+':
    case '=':
      controls.dollyIn(0.9);
      break;
    case '-':
      controls.dollyOut(0.9);
      break;
    case 'Home':
      event.preventDefault();
      viewpoint('overview');
      return;
    default:
      return;
  }
  event.preventDefault();
  leaveViewpoint();
});
viewpoint('overview');

interface NavigationMetadata {
  width: number;
  height: number;
  heightWidth: number;
  heightHeight: number;
  heightSpacing: [number, number];
  minimum: [number, number, number];
  maximum: [number, number, number];
  heightRange: [number, number];
  cellSize: number;
  sections: { flags: [number, number]; heights: [number, number] };
}

async function loadNavigationData() {
  const [metadataResponse, bytesResponse] = await Promise.all([
    fetch('assets/maps/rift-nav.json'),
    fetch('assets/maps/rift-nav.bin'),
  ]);
  if (!metadataResponse.ok || !bytesResponse.ok)
    throw new Error('Navigation assets could not be loaded');
  const [metadata, bytes] = await Promise.all([
    metadataResponse.json() as Promise<NavigationMetadata>,
    bytesResponse.arrayBuffer(),
  ]);
  return { metadata, data: new DataView(bytes) };
}

function navigationOverlay(metadata: NavigationMetadata, data: DataView): THREE.Mesh {
  const positions: number[] = [],
    colors: number[] = [];
  const swatches = new Map(
    Object.entries(navigationColors).map(([category, { color }]) => [
      category,
      new THREE.Color(color).toArray(),
    ])
  );
  function height(x: number, z: number): number {
    const gx = Math.max(
      0,
      Math.min(metadata.heightWidth - 1, (x - metadata.minimum[0]) / metadata.heightSpacing[0])
    );
    const gz = Math.max(
      0,
      Math.min(metadata.heightHeight - 1, (z - metadata.minimum[2]) / metadata.heightSpacing[1])
    );
    const ix = Math.floor(gx),
      iz = Math.floor(gz),
      tx = gx - ix,
      tz = gz - iz;
    const read = (dx: number, dz: number) =>
      data.getFloat32(
        metadata.sections.heights[0] +
          4 *
            (Math.min(iz + dz, metadata.heightHeight - 1) * metadata.heightWidth +
              Math.min(ix + dx, metadata.heightWidth - 1)),
        true
      );
    return THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(read(0, 0), read(1, 0), tx),
      THREE.MathUtils.lerp(read(0, 1), read(1, 1), tx),
      tz
    );
  }
  function addBand(
    x: number,
    z: number,
    left: number,
    right: number,
    category: NavigationCategory
  ) {
    const color = swatches.get(category)!;
    for (const [dx, dz] of [
      [left, 0],
      [right, 0],
      [left, 1],
      [left, 1],
      [right, 0],
      [right, 1],
    ]) {
      const px = metadata.minimum[0] + (x + dx) * metadata.cellSize;
      const pz = metadata.minimum[2] + (z + dz) * metadata.cellSize;
      positions.push(px, height(px, pz) + 12, pz);
      colors.push(...color);
    }
  }
  for (let z = 0; z < metadata.height; z++)
    for (let x = 0; x < metadata.width; x++) {
      const flags = data.getUint16(metadata.sections.flags[0] + 2 * (z * metadata.width + x), true);
      // Match the movement and sight bits in simulation/navgrid.ts. Bit 128 is unclassified.
      const categories: NavigationCategory[] = [];
      if (flags & 4) categories.push('structure');
      else if (flags & 2) categories.push(flags & 64 ? 'transparentWall' : 'wall');
      if (flags & 1) categories.push('brush');
      if (flags & 1024) categories.push('blueGate');
      if (flags & 2048) categories.push('redGate');
      if (flags & 4096) categories.push('neutralVision');
      // Combined cells retain both colors instead of hiding one of their restrictions.
      categories.forEach((category, i) =>
        addBand(x, z, i / categories.length, (i + 1) / categories.length, category)
      );
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.38,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
}

let ready = false;
let jungle: JungleMapInspection | undefined;
let textureResidency: MapTextureResidency | undefined;
let texturePrefetch: MapTexturePrefetch | undefined;
let prefetchPending = false;
controls.addEventListener('change', invalidate);
renderer.domElement.addEventListener('webglcontextrestored', invalidate);
async function load(): Promise<void> {
  const [terrain, { metadata, data }] = await Promise.all([
    loadRift(renderer, new URLSearchParams(location.search).get('textures') === 'webp'),
    loadNavigationData(),
  ]);
  map.add(terrain);
  textureResidency = terrain.userData.textureResidency;
  texturePrefetch = terrain.userData.texturePrefetch;
  const overlay = navigationOverlay(metadata, data);
  overviewCorners = [metadata.minimum[0], metadata.maximum[0]].flatMap((x) =>
    metadata.heightRange.flatMap((y) =>
      [metadata.minimum[2], metadata.maximum[2]].map((z) =>
        map.localToWorld(new THREE.Vector3(x, y, z))
      )
    )
  );
  updateProjection();
  overlay.visible = false;
  map.add(overlay);
  navigationButton.addEventListener('click', () => {
    overlay.visible = !overlay.visible;
    navigationButton.setAttribute('aria-pressed', String(overlay.visible));
    navigationLegend.hidden = !overlay.visible;
    reframePinnedView();
    invalidate();
  });
  await renderer.compileAsync(scene, camera);
  invalidate();
  ready = true;
  canvas.tabIndex = 0;
  for (const button of viewButtons) button.disabled = false;
  navigationButton.disabled = false;
  status.hidden = true;
  if (import.meta.env.DEV) {
    const button = document.querySelector<HTMLButtonElement>('#jungle-sources');
    if (button) button.disabled = false;
  }
}
void load().catch((error: unknown) => {
  status.textContent = 'Map loading failed. Reload to retry.';
  console.error(error);
});
renderer.setAnimationLoop(() => {
  controls.update();
  // Orbit damping can keep moving the camera after input ends, but a settled
  // view need not submit the same full-resolution terrain every frame.
  if (drawPending) {
    drawPending = false;
    textureResidency?.beginFrame();
    renderer.render(scene, camera);
    textureResidency?.endFrame();
    prefetchPending = true;
    jungle?.update();
  }
  if (prefetchPending) prefetchPending = (texturePrefetch?.update(renderer, camera) ?? 0) > 0;
});
addEventListener('resize', () => {
  updateProjection();
  renderer.setSize(innerWidth, innerHeight);
  invalidate();
});
if (import.meta.env.DEV) {
  Object.assign(window, {
    __MAP__: {
      get ready() {
        return ready;
      },
      renderer,
      scene,
      camera,
      map,
      viewpoint,
      get jungle() {
        return jungle;
      },
    },
  });
  const button = document.createElement('button');
  button.id = 'jungle-sources';
  button.textContent = 'Jungle sources';
  button.disabled = !ready;
  button.setAttribute('aria-pressed', 'false');
  document.querySelector('nav')!.append(button);
  let reloadRequired = false;
  button.addEventListener('click', async () => {
    if (reloadRequired) {
      location.reload();
      return;
    }
    button.disabled = true;
    try {
      if (!jungle) {
        const { JungleMapInspection } = await import('./jungle-map-inspection');
        jungle = new JungleMapInspection(
          host,
          scene,
          camera,
          (target, distance) => aimCamera(target, distance, 'jungle-anchor'),
          renderer.domElement
        );
        jungle.panel.addEventListener('change', () => {
          if (activeView !== null && activeView !== 'overview') updateProjection();
          invalidate();
        });
      }
      const visible = button.getAttribute('aria-pressed') !== 'true';
      jungle.setVisible(visible);
      if (activeView !== null && activeView !== 'overview') updateProjection();
      invalidate();
      button.setAttribute('aria-pressed', String(visible));
      if (ready) status.hidden = true;
    } catch (error) {
      status.hidden = false;
      status.textContent = 'Jungle inspection could not load. Reload this map to retry.';
      button.textContent = 'Reload map to retry';
      reloadRequired = true;
      console.error(error);
    } finally {
      button.disabled = false;
    }
  });
}
