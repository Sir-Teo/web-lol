import type * as THREE from 'three';
import type { Vec2 } from '../simulation/math';
import type { World } from '../simulation/world';
import type { UnitModel } from './models';
import { LuxSingularities } from './lux-singularities';
import { LuxAttackCrescents, loadLuxCrescentAssets } from './lux-attack-crescents';
import { LuxAttackTrails, loadLuxTrailTextures } from './lux-attack-trails';
import { LuxAttackHoops, loadLuxAttackTextures } from './lux-attack-hoops';
import { LuxIllumination, loadLuxIlluminationTextures } from './lux-illumination';
import {
  LuxIlluminationTriggers,
  loadLuxIlluminationTriggerTextures,
} from './lux-illumination-triggers';
import { LuxImpacts, loadLuxImpactTextures } from './lux-impacts';
import { LuxChargeRays, loadLuxChargeRayTextures } from './lux-charge-rays';
import { LuxGroundWarnings, loadLuxGroundWarningTextures } from './lux-ground-warnings';
import { LuxGroundCharge, loadLuxGroundChargeTextures } from './lux-ground-charge';
import { LuxScorches, loadLuxScorchTextures } from './lux-scorches';
import { LuxBokeh, loadLuxBokehTextures } from './lux-bokeh';
import { LuxRStreaks, loadLuxRStreakTextures } from './lux-r-streaks';
import { LuxBeams, loadLuxBeamTextures } from './lux-beams';
import { loadLuxESource } from './lux-e-source';

export function loadAllLuxVfxAssets(): Promise<unknown> {
  return Promise.all([
    loadLuxBeamTextures(),
    loadLuxRStreakTextures(),
    loadLuxBokehTextures(),
    loadLuxScorchTextures(),
    loadLuxGroundChargeTextures(),
    loadLuxGroundWarningTextures(),
    loadLuxChargeRayTextures(),
    loadLuxAttackTextures(),
    loadLuxImpactTextures(),
    loadLuxIlluminationTextures(),
    loadLuxIlluminationTriggerTextures(),
    loadLuxESource(),
    loadLuxTrailTextures(),
    loadLuxCrescentAssets(),
  ]);
}

export class LuxVfxBundle {
  readonly luxSingularities: LuxSingularities;
  readonly luxAttackCrescents: LuxAttackCrescents;
  readonly luxAttackTrails: LuxAttackTrails;
  readonly luxAttackHoops: LuxAttackHoops;
  readonly luxIllumination: LuxIllumination;
  readonly luxIlluminationTriggers: LuxIlluminationTriggers;
  readonly luxImpacts: LuxImpacts;
  readonly luxChargeRays: LuxChargeRays;
  readonly luxGroundWarnings: LuxGroundWarnings;
  readonly luxGroundCharge: LuxGroundCharge;
  readonly luxScorches: LuxScorches;
  readonly luxBokeh: LuxBokeh;
  readonly luxStreaks: LuxRStreaks;
  readonly luxBeams: LuxBeams;

  constructor(scene: THREE.Scene, ground: (p: Vec2) => number, camera: () => THREE.Camera) {
    this.luxSingularities = new LuxSingularities(scene, ground, camera);
    this.luxAttackCrescents = new LuxAttackCrescents(scene, ground);
    this.luxAttackTrails = new LuxAttackTrails(scene, ground);
    this.luxAttackHoops = new LuxAttackHoops(scene, ground);
    this.luxIllumination = new LuxIllumination(scene);
    this.luxIlluminationTriggers = new LuxIlluminationTriggers(scene, ground);
    this.luxImpacts = new LuxImpacts(scene, ground);
    this.luxChargeRays = new LuxChargeRays(scene, ground);
    this.luxGroundWarnings = new LuxGroundWarnings(scene);
    this.luxGroundCharge = new LuxGroundCharge(scene);
    this.luxScorches = new LuxScorches(scene);
    this.luxBokeh = new LuxBokeh(scene, ground);
    this.luxStreaks = new LuxRStreaks(scene, ground);
    this.luxBeams = new LuxBeams(scene, ground);
  }

  update(
    world: World,
    alpha: number,
    camera: THREE.Camera,
    models: ReadonlyMap<number, UnitModel>,
    terminalAge: number
  ): void {
    this.luxBeams.update(world, alpha, camera, terminalAge);
    this.luxStreaks.update(world, alpha, terminalAge);
    this.luxScorches.update(world, alpha, terminalAge);
    this.luxGroundCharge.update(world, alpha);
    this.luxGroundWarnings.update(world, alpha);
    this.luxBokeh.update(world, alpha, camera, terminalAge);
    this.luxChargeRays.update(world, alpha, camera);
    this.luxAttackHoops.update(world, alpha, camera, terminalAge);
    this.luxAttackTrails.update(world, alpha, terminalAge);
    this.luxAttackCrescents.update(world, alpha, terminalAge);
    this.luxImpacts.update(world, alpha, camera, terminalAge);
    this.luxIllumination.update(world, alpha, camera, models);
    this.luxIlluminationTriggers.update(world, alpha, camera, terminalAge);
    this.luxSingularities.update(world, alpha, terminalAge);
  }
}
