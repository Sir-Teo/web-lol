import * as THREE from 'three';
import type { MapTextureResidency } from './map-texture-residency';

/** A small border around the current view provides lead time during panning.
 * Visible draws still upload missing textures normally at original resolution. */
export class MapTexturePrefetch {
  private projection = new THREE.Matrix4();
  private clip = new THREE.Matrix4();
  private lastClip = new Float64Array(16);
  private hasLastClip = false;
  private frustum = new THREE.Frustum();
  private nearby = new Map<THREE.Texture, number>();
  private lastAllResident = false;
  private lastEvictions = -1;
  private lastResidentCount = -1;
  constructor(
    private root: THREE.Object3D,
    private residency: MapTextureResidency,
    private textures: ReadonlyMap<THREE.Object3D, ReadonlyMap<THREE.Texture, number>>,
    private prepare?: (texture: THREE.Texture) => boolean
  ) {}
  update(renderer: THREE.WebGLRenderer, camera: THREE.Camera) {
    this.projection.copy(camera.projectionMatrix);
    this.projection.elements[0] /= 1.15;
    this.projection.elements[5] /= 1.15;
    this.clip.multiplyMatrices(this.projection, camera.matrixWorldInverse);
    const ce = this.clip.elements;
    let sameClip = this.hasLastClip;
    if (sameClip) {
      for (let i = 0; i < 16; i++) {
        if (ce[i] !== this.lastClip[i]) {
          sameClip = false;
          break;
        }
      }
    }
    if (
      sameClip &&
      this.lastAllResident &&
      this.lastEvictions === this.residency.evictions &&
      this.lastResidentCount === this.residency.residentCount
    ) {
      return 0;
    }
    if (!sameClip) {
      for (let i = 0; i < 16; i++) this.lastClip[i] = ce[i];
      this.hasLastClip = true;
      this.frustum.setFromProjectionMatrix(this.clip, camera.coordinateSystem);
      this.nearby.clear();
      this.root.traverseVisible((object) => {
        const textures = this.textures.get(object);
        if (!textures || !object.layers.test(camera.layers)) return;
        if (object.frustumCulled && !this.frustum.intersectsObject(object)) return;
        for (const [texture, bytes] of textures) this.nearby.set(texture, bytes);
      });
    }
    const count = this.residency.prefetch(
      this.nearby,
      (texture) => renderer.initTexture(texture),
      undefined,
      undefined,
      undefined,
      this.prepare
    );
    let allResident = true;
    for (const texture of this.nearby.keys()) {
      if (!this.residency.isResident(texture)) {
        allResident = false;
        break;
      }
    }
    this.lastAllResident = allResident;
    this.lastEvictions = this.residency.evictions;
    this.lastResidentCount = this.residency.residentCount;
    return count;
  }
}
