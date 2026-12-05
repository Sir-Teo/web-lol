import type * as THREE from 'three';
import type { Vec2 } from '../simulation/math';
import type { World } from '../simulation/world';
import type { UnitModel } from './models';
import type { LuxVfxBundle } from './lux-vfx-bundle';

/** Keep Lux-only particle tables and renderers out of the initial entry chunk
 * until Lux is present in the match (or preloaded in development). */
export class LazyLuxVfx {
  onReady?: () => void;
  bundle?: LuxVfxBundle;
  private pending?: Promise<void>;
  private retryAfter = 0;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly ground: (p: Vec2) => number,
    private readonly camera: () => THREE.Camera
  ) {}

  get ready(): boolean {
    return this.bundle !== undefined;
  }

  load(): Promise<void> {
    return (this.pending ??= (async () => {
      const mod = await import('./lux-vfx-bundle');
      await mod.loadAllLuxVfxAssets();
      this.bundle ??= new mod.LuxVfxBundle(this.scene, this.ground, this.camera);
      this.onReady?.();
    })().catch((error) => {
      this.pending = undefined;
      throw error;
    }));
  }

  update(
    world: World,
    alpha: number,
    camera: THREE.Camera,
    models: ReadonlyMap<number, UnitModel>,
    terminalAge = 0
  ): void {
    if (this.bundle) {
      this.bundle.update(world, alpha, camera, models, terminalAge);
      return;
    }
    if (
      performance.now() >= this.retryAfter &&
      (world.luxBeams.length > 0 ||
        world.singularities.length > 0 ||
        world.luxAttackVisuals.length > 0 ||
        world.luxImpactVisuals.length > 0 ||
        world.luxIlluminationVisuals.length > 0 ||
        world.units.some((u) => u.champion === 'lux'))
    ) {
      this.retryAfter = Infinity;
      void this.load().catch(() => {
        this.retryAfter = performance.now() + 5000;
      });
    }
  }
}
