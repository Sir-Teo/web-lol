import { MASTER_YI_COMBAT_POLICY } from '../content/masteryi-combat-policy';
import {
  MASTER_YI_CRITICAL_ATTACK_CLIP,
  MASTER_YI_ORDINARY_ATTACKS,
} from '../content/masteryi-attack-selection';
import { MASTER_YI_PASSIVE } from '../content/masteryi-passive';
import { MASTER_YI_W } from '../content/masteryi-w';
import { LEONA_REQUIRED_CLIPS } from '../content/leona-presentation';
import { AHRI_COMBAT_POLICY } from '../content/ahri-combat-policy';
import { AHRI_E_POLICY } from '../content/ahri-e-policy';
import { STRUCTURE_ANIMATION_PROFILES } from '../content/structure-animation';
import { WARD_SOURCE } from '../content/warding-totem';
import { TargetPoseSampler } from './target-pose-sampler';
import { MONSTERS, type MonsterSpecies } from '../content/monsters';
import type { ImpactRig } from '../content/impact-target';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { isStructureKind, type Unit } from '../simulation/types';
import { configureAnimationCulling, prepareAnimationBounds } from './animation-bounds';
import { removeConstantBoneTracks } from './constant-bone-tracks';
import { monsterClipAliases } from './monster-clip-aliases';
import {
  isOriginalChampion,
  ORIGINAL_CLIPS,
  type OriginalChampion,
} from '../content/original-lineup';

export interface UnitModel {
  root: THREE.Group;
  submeshes?: THREE.Object3D[];
  spawnSubmeshes?: THREE.Object3D[];
  destroyedClip?: string;
  animateDestruction?: boolean;
  deadIdleClip?: string;
  destroyed?: boolean;
  destructionTick?: number;
  mixer?: THREE.AnimationMixer;
  actions?: Record<string, THREE.AnimationAction>;
  clipDurations?: Readonly<Record<string, number>>;
  actionName?: string;
  animationAttackTick?: number;
  barHeight?: number;
  referenceAsset?: string;
}
interface ReferenceModel {
  scene: THREE.Group;
  clips: THREE.AnimationClip[];
  clipsByName: Map<string, THREE.AnimationClip>;
  clipDurations: Readonly<Record<string, number>>;
  barHeights: Map<string, number>;
}

/** Collapse keyframe tracks whose samples are bit-identical across an entire clip
 * down to a single keyframe. Preserves clip.duration and evaluates identically in
 * Three.js AnimationMixer (Linear and Discrete interpolants clamp to index 0). */
function collapseConstantClipTracks(clips: readonly THREE.AnimationClip[]): void {
  for (let ci = 0; ci < clips.length; ci++) {
    const tracks = clips[ci].tracks;
    for (let ti = 0; ti < tracks.length; ti++) {
      const track = tracks[ti];
      if (track.getInterpolation() === THREE.InterpolateSmooth) continue;
      const n = track.times.length;
      if (n <= 1) continue;
      const stride = track.getValueSize();
      const values = track.values;
      if (values.length !== n * stride) continue;
      let constant = true;
      for (let i = stride; i < values.length; i += stride) {
        for (let j = 0; j < stride; j++) {
          if (values[i + j] !== values[j]) {
            constant = false;
            break;
          }
        }
        if (!constant) break;
      }
      if (!constant) continue;
      track.times = new Float32Array([track.times[0]]);
      track.values = values.slice(0, stride);
    }
  }
}

/** Repack surviving geometry and animation TypedArrays out of the raw GLB BIN
 * ArrayBuffer so embedded PNG/WebP image bytes and stripped constant tracks are
 * eligible for immediate GC, and deduplicate byte-identical animation slices
 * (shared timestamps and constant track values) without altering any values. */
function compactModelBuffers(scene: THREE.Object3D, clips: readonly THREE.AnimationClip[]): void {
  type TypedArr = ArrayBufferView & {
    readonly constructor: new (buffer: ArrayBuffer, byteOffset: number, length: number) => ArrayBufferView;
    readonly length: number;
  };
  interface SliceEntry {
    src: Uint8Array;
    offset: number;
    views?: Map<unknown, ArrayBufferView>;
  }
  interface SliceRef {
    entry: SliceEntry;
    ctor: TypedArr['constructor'];
    len: number;
    apply: (view: ArrayBufferView) => void;
  }
  const seenSlice = new Map<string, SliceEntry>();
  const seenContent = new Map<number, SliceEntry[]>();
  const entries: SliceEntry[] = [];
  const refs: SliceRef[] = [];
  const buffers = new WeakMap<ArrayBufferLike, number>();
  let nextBufId = 1;
  let totalBytes = 0;

  const contentHash = (bytes: Uint8Array): number => {
    let h = 2166136261 ^ bytes.byteLength;
    const len = bytes.byteLength;
    for (let i = 0; i < len; i++) {
      h ^= bytes[i];
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  };

  const bytesEqual = (a: Uint8Array, b: Uint8Array): boolean => {
    if (a.byteLength !== b.byteLength) return false;
    for (let i = 0; i < a.byteLength; i++) if (a[i] !== b[i]) return false;
    return true;
  };

  const register = (
    view: TypedArr,
    apply: (view: ArrayBufferView) => void,
    dedupContent = false
  ) => {
    const ab = view.buffer;
    let bid = buffers.get(ab);
    if (!bid) {
      bid = nextBufId++;
      buffers.set(ab, bid);
    }
    const key = `${bid}:${view.byteOffset}:${view.byteLength}`;
    let entry = seenSlice.get(key);
    if (!entry) {
      const src = new Uint8Array(ab, view.byteOffset, view.byteLength);
      if (dedupContent) {
        const hash = contentHash(src);
        let bucket = seenContent.get(hash);
        if (bucket) {
          for (let i = 0; i < bucket.length; i++) {
            if (bytesEqual(bucket[i].src, src)) {
              entry = bucket[i];
              break;
            }
          }
        }
        if (!entry) {
          totalBytes = (totalBytes + 7) & ~7;
          entry = { src, offset: totalBytes };
          totalBytes += view.byteLength;
          entries.push(entry);
          if (bucket) bucket.push(entry);
          else seenContent.set(hash, [entry]);
        }
      } else {
        totalBytes = (totalBytes + 7) & ~7;
        entry = { src, offset: totalBytes };
        totalBytes += view.byteLength;
        entries.push(entry);
      }
      seenSlice.set(key, entry);
    }
    refs.push({ entry, ctor: view.constructor, len: view.length, apply });
  };

  const visitedGeo = new Set<THREE.BufferGeometry>();
  const visitedInterleaved = new Set<THREE.InterleavedBuffer>();
  scene.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const geo = object.geometry;
    if (!(geo instanceof THREE.BufferGeometry) || visitedGeo.has(geo)) return;
    visitedGeo.add(geo);
    const index = geo.getIndex();
    if (index && index.array.buffer.byteLength > index.array.byteLength) {
      register(index.array as unknown as TypedArr, (view) => {
        index.array = view as THREE.TypedArray;
      });
    }
    for (const attr of Object.values(geo.attributes)) {
      if ((attr as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute) {
        const ib = (attr as THREE.InterleavedBufferAttribute).data;
        if (!visitedInterleaved.has(ib) && ib.array.buffer.byteLength > ib.array.byteLength) {
          visitedInterleaved.add(ib);
          register(ib.array as unknown as TypedArr, (view) => {
            ib.array = view as THREE.TypedArray;
          });
        }
      } else if (attr instanceof THREE.BufferAttribute) {
        if (attr.array.buffer.byteLength > attr.array.byteLength) {
          register(attr.array as unknown as TypedArr, (view) => {
            attr.array = view as THREE.TypedArray;
          });
        }
      }
    }
  });

  for (let ci = 0; ci < clips.length; ci++) {
    const tracks = clips[ci].tracks;
    for (let ti = 0; ti < tracks.length; ti++) {
      const track = tracks[ti];
      if (track.times.byteLength > 0) {
        register(
          track.times as unknown as TypedArr,
          (view) => {
            track.times = view as Float32Array;
          },
          true
        );
      }
      if (track.values.byteLength > 0) {
        register(
          track.values as unknown as TypedArr,
          (view) => {
            track.values = view as Float32Array;
          },
          true
        );
      }
    }
  }

  if (totalBytes === 0) return;
  const packed = new ArrayBuffer(totalBytes);
  const dst = new Uint8Array(packed);
  for (let i = 0; i < entries.length; i++) dst.set(entries[i].src, entries[i].offset);
  for (let i = 0; i < refs.length; i++) {
    const ref = refs[i];
    const entry = ref.entry;
    let views = entry.views;
    if (!views) entry.views = views = new Map();
    let typed = views.get(ref.ctor);
    if (!typed) {
      typed = new ref.ctor(packed, entry.offset, ref.len);
      views.set(ref.ctor, typed);
    }
    ref.apply(typed);
  }
}

function playableClipSet(
  name: string,
  monster: (typeof MONSTERS)[MonsterSpecies] | undefined
): ReadonlySet<string> | null {
  if (monster) return new Set(Object.keys(monster.clips));
  if (isOriginalChampion(name.replace(/-base$/, ''))) return new Set(Object.keys(ORIGINAL_CLIPS));
  if (name === 'sightward-base' || name === 'farsightward-base' || name === 'controlward-base')
    return new Set(Object.values(WARD_SOURCE.clips).map((c) => c.clip));
  if (Object.hasOwn(STRUCTURE_ANIMATION_PROFILES, name))
    return new Set(
      Object.keys(
        STRUCTURE_ANIMATION_PROFILES[name as keyof typeof STRUCTURE_ANIMATION_PROFILES].durations
      )
    );
  if (name === 'ashe-base')
    return new Set([
      'idle1',
      'run',
      'attack1',
      'attack2',
      'crit',
      'death',
      'idle5',
      'idle2',
      'spell1',
      'spell2',
      'spell3',
      'spell4',
    ]);
  if (name === 'lux-base')
    return new Set([
      'idle1',
      'run',
      'attack1',
      'attack2',
      'crit',
      'death',
      'spell1',
      'spell2',
      'spell3',
      'spell4',
      'idle3',
      'entry_b4dcde19',
    ]);
  if (name === 'masteryi-base')
    return new Set<string>([
      MASTER_YI_COMBAT_POLICY.idleClip,
      MASTER_YI_COMBAT_POLICY.runClip,
      MASTER_YI_COMBAT_POLICY.attackClip,
      MASTER_YI_COMBAT_POLICY.criticalClip,
      MASTER_YI_COMBAT_POLICY.recallClip,
      MASTER_YI_COMBAT_POLICY.recallLoopClip,
      MASTER_YI_ORDINARY_ATTACKS.attack1.clip,
      MASTER_YI_ORDINARY_ATTACKS.attack2.clip,
      MASTER_YI_CRITICAL_ATTACK_CLIP,
      MASTER_YI_PASSIVE.defaultPoseClip,
      MASTER_YI_W.preparedEntryClip,
      MASTER_YI_W.preparedLoopClip,
      'death',
      'spell1',
      'spell3',
      'spell4',
    ]);
  if (name === 'ahri-base')
    return new Set([
      AHRI_COMBAT_POLICY.idleClip,
      AHRI_COMBAT_POLICY.runClip,
      AHRI_COMBAT_POLICY.attackClip,
      'attack2',
      AHRI_COMBAT_POLICY.criticalClip,
      AHRI_COMBAT_POLICY.recallClip,
      'death',
      'spell1',
      'spell2',
      AHRI_E_POLICY.bodyClip,
      'spell4',
    ]);
  if (name === 'leona-base') return new Set(LEONA_REQUIRED_CLIPS);
  if (name === 'garen-base')
    return new Set([
      'idle1_base',
      'run_base',
      'attack1',
      'attack2',
      'crit',
      'spell1',
      'spell2',
      'spell3_0',
      'spell4_base',
      'death',
      'recall',
      'recall_base',
    ]);
  if (
    name === 'darius-base' ||
    name === 'vi-base' ||
    name === 'ezreal-base' ||
    name === 'morgana-base'
  )
    return new Set([
      'idle1',
      'run',
      'attack1',
      'crit',
      'death',
      'spell1',
      'spell2',
      'spell3',
      'spell4',
      'channel',
    ]);
  return null;
}

function createLazyActions(
  mixer: THREE.AnimationMixer,
  clipsByName: ReadonlyMap<string, THREE.AnimationClip>
): Record<string, THREE.AnimationAction> {
  const cache: Record<string, THREE.AnimationAction> = Object.create(null);
  const getOrCreate = (name: string): THREE.AnimationAction | undefined => {
    const existing = cache[name];
    if (existing !== undefined) return existing;
    const clip = clipsByName.get(name);
    if (!clip) return undefined;
    const action = mixer.clipAction(clip);
    cache[name] = action;
    return action;
  };
  return new Proxy(cache, {
    get(_target, prop) {
      if (typeof prop === 'string') return getOrCreate(prop);
      return Reflect.get(cache, prop);
    },
    has(_target, prop) {
      return typeof prop === 'string' && clipsByName.has(prop);
    },
    ownKeys() {
      return Array.from(clipsByName.keys());
    },
    getOwnPropertyDescriptor(_target, prop) {
      if (typeof prop === 'string' && clipsByName.has(prop)) {
        return {
          enumerable: true,
          configurable: true,
          writable: true,
          value: getOrCreate(prop),
        };
      }
      return undefined;
    },
  });
}
const references = new Map<string, ReferenceModel>();
const referenceNames = [
  'ashe-base',
  'sightward-base',
  'blue-melee',
  'red-melee',
  'blue-caster',
  'red-caster',
  'blue-siege',
  'red-siege',
  'blue-super',
  'red-super',
  'blue-turret',
  'red-turret',
  'blue-nexus',
  'red-nexus',
  'blue-inhibitor',
  'red-inhibitor',
];
const pendingLoads = new Map<string, Promise<void>>();
const prefetchedBytes = new Map<string, Promise<ArrayBuffer>>();
const sharedLoader = new GLTFLoader();

/** Start downloading model bytes without stalling the main thread on GLTF parsing yet. */
export function prefetchReferenceModelBytes(names: readonly string[]): Promise<void> {
  const jobs: Promise<unknown>[] = [];
  for (let i = 0; i < names.length; i++) {
    const name = names[i];
    if (references.has(name) || pendingLoads.has(name) || prefetchedBytes.has(name)) continue;
    const job = fetch(`assets/models/${name}.glb`).then((res) => {
      if (!res.ok) throw new Error(`Failed to fetch model: ${name}`);
      return res.arrayBuffer();
    });
    prefetchedBytes.set(name, job);
    // Avoid unhandled rejection if caller ignores or aborts before parsing.
    jobs.push(
      job.catch(() => {
        if (prefetchedBytes.get(name) === job) prefetchedBytes.delete(name);
      })
    );
  }
  return jobs.length ? Promise.all(jobs).then(() => {}) : Promise.resolve();
}

export function prefetchCoreReferenceModels(): void {
  void prefetchReferenceModelBytes(referenceNames);
}

async function loadSingleReferenceModel(loader: GLTFLoader, name: string): Promise<void> {
  if (references.has(name)) return;
  const inFlight = pendingLoads.get(name);
  if (inFlight) return inFlight;
  const task = (async () => {
    const prefetched = prefetchedBytes.get(name);
    let gltf;
    if (prefetched) {
      prefetchedBytes.delete(name);
      const buffer = await prefetched;
      gltf = await loader.parseAsync(buffer, 'assets/models/');
    } else {
      gltf = await loader.loadAsync(`assets/models/${name}.glb`);
    }
    const monster = Object.values(MONSTERS).find((p) => p.rig === name);
    if (monster) gltf.animations = monsterClipAliases(gltf.animations, monster.clips, name);
    if (monster || name === 'ahri-base') {
      gltf.scene.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          if (materials.some((material) => material.userData.defaultHidden)) object.visible = false;
        }
      });
    }
    for (const required of isOriginalChampion(name.replace(/-base$/, ''))
      ? Object.keys(ORIGINAL_CLIPS)
      : name === 'sightward-base' || name === 'farsightward-base' || name === 'controlward-base'
        ? Object.values(WARD_SOURCE.clips).map((c) => c.clip)
        : /-(turret|nexus|inhibitor)$/.test(name)
          ? ['idle1']
          : name === 'ashe-base'
            ? [
                'idle1',
                'run',
                'attack1',
                'crit',
                'death',
                'idle5',
                'idle2',
                'spell1',
                'spell2',
                'spell3',
                'spell4',
              ]
            : name === 'lux-base'
              ? [
                  'idle1',
                  'run',
                  'attack1',
                  'crit',
                  'attack2',
                  'death',
                  'spell1',
                  'spell2',
                  'spell3',
                  'spell4',
                  'idle3',
                  'entry_b4dcde19',
                ]
              : name === 'masteryi-base'
                ? [
                    ...Object.values(MASTER_YI_COMBAT_POLICY).filter(
                      (value) => typeof value === 'string'
                    ),
                    'death',
                  ]
                : name === 'ahri-base'
                  ? [
                      AHRI_COMBAT_POLICY.idleClip,
                      AHRI_COMBAT_POLICY.runClip,
                      AHRI_COMBAT_POLICY.attackClip,
                      AHRI_COMBAT_POLICY.criticalClip,
                      AHRI_COMBAT_POLICY.recallClip,
                      'death',
                    ]
                  : name === 'leona-base'
                    ? LEONA_REQUIRED_CLIPS
                    : name === 'garen-base'
                      ? [
                          'idle1_base',
                          'run_base',
                          'attack1',
                          'attack2',
                          'crit',
                          'spell1',
                          'spell4_base',
                          'spell3_0',
                          'death',
                          'recall',
                        ]
                      : name === 'darius-base' ||
                          name === 'vi-base' ||
                          name === 'ezreal-base' ||
                          name === 'morgana-base'
                        ? [
                            'idle1',
                            'run',
                            'attack1',
                            'crit',
                            'death',
                            'spell1',
                            'spell2',
                            'spell3',
                            'spell4',
                            'channel',
                          ]
                        : name === 'sru-crab-base'
                          ? ['idle1', 'run', 'spawn', 'hide', 'flee', 'stun']
                          : ['idle1', 'run', 'attack1', 'death'])
      if (!gltf.animations.some((clip) => clip.name === required))
        throw new Error(`${name} lacks required ${required} animation`);
    const clipDurations: Record<string, number> = Object.create(null);
    for (let i = 0; i < gltf.animations.length; i++)
      clipDurations[gltf.animations[i].name] = gltf.animations[i].duration;
    const allowed = playableClipSet(name, monster);
    const activeClips = allowed
      ? gltf.animations.filter((clip) => allowed.has(clip.name))
      : gltf.animations;
    prepareAnimationBounds(
      gltf.scene,
      activeClips,
      name !== 'leona-base' && !/-(turret|nexus|inhibitor)$/.test(name)
    );
    const clips = removeConstantBoneTracks(gltf.scene, activeClips);
    collapseConstantClipTracks(clips);
    compactModelBuffers(gltf.scene, clips);
    (gltf.parser as unknown as { cache?: { removeAll(): void } }).cache?.removeAll();
    gltf.parser.associations.clear();
    const clipsByName = new Map<string, THREE.AnimationClip>();
    for (let i = 0; i < clips.length; i++) clipsByName.set(clips[i].name, clips[i]);
    references.set(name, {
      scene: gltf.scene,
      clips,
      clipsByName,
      clipDurations,
      barHeights: new Map(),
    });
  })();
  pendingLoads.set(name, task);
  try {
    await task;
  } finally {
    pendingLoads.delete(name);
  }
}

export function hasReferenceModel(name: string): boolean {
  return references.has(name);
}

export async function ensureModelLoaded(name: string): Promise<void> {
  if (references.has(name)) return;
  await loadSingleReferenceModel(sharedLoader, name);
}

export async function loadReferenceModels(
  includeMonsters: boolean | readonly MonsterSpecies[] = false,
  includeLeona = false,
  includeAhri = false,
  includeMasterYi = false,
  includeGaren = true,
  includeLux = true,
  extraChampions: readonly ('darius' | 'vi' | 'ezreal' | 'morgana' | OriginalChampion)[] = [],
  includeVisionVariants = false
): Promise<void> {
  const species =
    includeMonsters === true
      ? ['gromp' as const]
      : includeMonsters === false
        ? []
        : includeMonsters;
  const monsterNames = [...new Set(species.map((s) => MONSTERS[s].rig))];
  const names = [
    ...new Set([
      ...referenceNames,
      ...(includeLux ? ['lux-base'] : []),
      ...(includeGaren ? ['garen-base'] : []),
      ...monsterNames,
      ...(includeLeona ? ['leona-base'] : []),
      ...(includeAhri ? ['ahri-base'] : []),
      ...(includeMasterYi ? ['masteryi-base'] : []),
      ...extraChampions.map((c) => `${c}-base`),
      ...(includeVisionVariants ? ['farsightward-base', 'controlward-base'] : []),
    ]),
  ];
  await Promise.all(names.map((name) => loadSingleReferenceModel(sharedLoader, name)));
}
/** Sampler owns a private skeleton; loaded geometry, materials and clips stay shared. */
export function createTargetPoseSampler(
  rig: ImpactRig | 'sightward-base' | 'sru-baron-base'
): TargetPoseSampler {
  const reference = references.get(rig);
  if (!reference) throw new Error(`Model not loaded: ${rig}`);
  return new TargetPoseSampler(reference.scene, reference.clips);
}
const materials = new Map<number, THREE.MeshStandardMaterial>();
function mat(color: number, metalness = 0): THREE.MeshStandardMaterial {
  const key = color + metalness;
  if (!materials.has(key))
    materials.set(
      key,
      new THREE.MeshStandardMaterial({ color, roughness: metalness ? 0.48 : 0.85, metalness })
    );
  return materials.get(key)!;
}
function part(
  parent: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  color: number,
  x: number,
  y: number,
  z: number,
  metalness = 0
): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, mat(color, metalness));
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
export function expectedModelAsset(u: Unit): string | undefined {
  if (u.kind === 'dummy') return undefined;
  if (u.kind === 'ward') {
    return u.ward?.variant === 'farsight' && references.has('farsightward-base')
      ? 'farsightward-base'
      : u.ward?.variant === 'control' && references.has('controlward-base')
        ? 'controlward-base'
        : WARD_SOURCE.rig;
  }
  if (u.kind === 'monster') return MONSTERS[u.monster.species].rig;
  if (u.summonedObjective === 'rift-herald' && references.has(MONSTERS.riftherald.rig)) {
    return MONSTERS.riftherald.rig;
  }
  if (u.summonedObjective === 'voidmite' && references.has(MONSTERS.voidgrub.rig)) {
    return MONSTERS.voidgrub.rig;
  }
  return u.kind === 'champion' ? `${u.champion}-base` : `${u.team}-${u.kind}`;
}
export function makeModel(u: Unit): UnitModel {
  if (
    u.kind === 'champion' ||
    u.kind === 'melee' ||
    u.kind === 'caster' ||
    u.kind === 'siege' ||
    u.kind === 'super' ||
    isStructureKind(u.kind) ||
    u.kind === 'monster' ||
    u.kind === 'ward'
  ) {
    const key = expectedModelAsset(u)!;
    const reference = references.get(key);
    if (!reference) throw new Error(`Model not loaded: ${key}`);
    const root = new THREE.Group(),
      model = clone(reference.scene);
    if (u.summonedObjective === 'voidmite' && key === MONSTERS.voidgrub.rig) {
      model.scale.multiplyScalar(0.55);
    }
    root.add(model);
    configureAnimationCulling(model);
    const submeshes: THREE.Object3D[] = [];
    const spawnSubmeshes: THREE.Object3D[] = [];
    let sharedSkeleton: THREE.Skeleton | undefined;
    model.traverse((object) => {
      if (object.userData.submesh) {
        submeshes.push(object);
        object.visible = !object.userData.initiallyHidden;
      }
      if (object instanceof THREE.SkinnedMesh && isStructureKind(u.kind)) {
        if (!sharedSkeleton) sharedSkeleton = object.skeleton;
        else if (object.skeleton.bones.every((bone, i) => bone === sharedSkeleton!.bones[i]))
          object.skeleton = sharedSkeleton;
      }
      if (object instanceof THREE.Mesh) {
        if (u.kind === 'monster') {
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          if (
            materials.some(
              (material) =>
                material.userData.sourceSubmesh === MONSTERS[u.monster.species].spawnSubmesh
            )
          )
            spawnSubmeshes.push(object);
        }
        object.castShadow = true;
        object.frustumCulled = object.userData.animationBounds === true;
      }
    });
    const mixer = new THREE.AnimationMixer(model);
    const actions = createLazyActions(mixer, reference.clipsByName);
    const idleClip =
      u.kind === 'ward'
        ? WARD_SOURCE.clips.idle.clip
        : u.champion === 'masteryi'
          ? MASTER_YI_COMBAT_POLICY.idleClip
          : u.champion === 'ahri'
            ? AHRI_COMBAT_POLICY.idleClip
            : u.champion === 'garen'
              ? 'idle1_base'
              : 'idle1';
    actions[idleClip].play();
    mixer.update(0);
    model.updateMatrixWorld(true);
    model.traverse((object) => {
      if (object instanceof THREE.SkinnedMesh) object.skeleton.update();
    });
    let barHeight: number;
    if (u.kind === 'ward') {
      barHeight = WARD_SOURCE.healthBarHeight * 0.01;
    } else if (u.structure) {
      barHeight = u.structure.healthBarHeight * 0.01;
    } else if (u.kind === 'champion') {
      barHeight = 2.3;
    } else {
      const poseKey =
        u.summonedObjective === 'voidmite' && key === MONSTERS.voidgrub.rig
          ? `${idleClip}:0.55`
          : idleClip;
      let cachedHeight = reference.barHeights.get(poseKey);
      if (cachedHeight === undefined) {
        const bounds = new THREE.Box3();
        model.traverseVisible((object) => {
          if (object instanceof THREE.Mesh) bounds.expandByObject(object);
        });
        cachedHeight = bounds.max.y + 0.18;
        reference.barHeights.set(poseKey, cachedHeight);
      }
      barHeight = cachedHeight;
    }
    return {
      root,
      submeshes: isStructureKind(u.kind) ? submeshes : undefined,
      spawnSubmeshes: u.kind === 'monster' ? spawnSubmeshes : undefined,
      destroyedClip: model.userData.destroyedClip,
      animateDestruction: model.userData.animateDestruction,
      deadIdleClip: model.userData.deadIdleClip,
      mixer,
      actions,
      clipDurations: reference.clipDurations,
      actionName: idleClip,
      barHeight,
      referenceAsset: key,
    };
  }
  return targetDummy();
}

/** Release per-unit GPU state while preserving the shared reference asset. */
export function disposeModel(model: UnitModel): void {
  model.mixer?.stopAllAction();
  if (model.mixer) model.mixer.uncacheRoot(model.mixer.getRoot());
  const skeletons = new Set<THREE.Skeleton>();
  model.root.traverse((object) => {
    if (object instanceof THREE.SkinnedMesh) skeletons.add(object.skeleton);
    if (object instanceof THREE.Mesh && !model.referenceAsset) object.geometry.dispose();
  });
  for (const skeleton of skeletons) skeleton.dispose();
}

function targetDummy(): UnitModel {
  const root = new THREE.Group();
  part(root, new THREE.CylinderGeometry(0.08, 0.12, 1.4, 6), 0x6d4d32, 0, 0.7, 0);
  part(root, new THREE.CylinderGeometry(0.55, 0.55, 0.1, 24), 0x8b643c, 0, 1.15, 0).rotation.x =
    Math.PI / 2;
  for (const [radius, color] of [
    [0.43, 0xb9a67b],
    [0.31, 0x7c3c35],
    [0.18, 0xd0b76c],
  ] as const) {
    const circle = part(root, new THREE.CircleGeometry(radius, 24), color, 0, 1.15, 0.06);
    (circle.material as THREE.Material).side = THREE.DoubleSide;
  }
  return { root };
}
