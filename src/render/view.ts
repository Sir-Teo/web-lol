import { LazyPrimaryHits } from './lazy-masteryi-primary-hits';
import { LazyPrimaryTrails } from './lazy-masteryi-primary-trails';
import { LazyPassiveTrails } from './lazy-masteryi-passive-trails';
import { LazySwordGlows } from './lazy-masteryi-sword-glows';
import { LazyMeditateDamage } from './lazy-masteryi-w-damage';
import { LazyMeditateBuffs } from './lazy-masteryi-w-buffs';
import { LazyMeditateCasts } from './lazy-masteryi-w-casts';
import { unitVisible } from './unit-visibility';
import { isPlayerFeedback } from '../ui/player-feedback';
import { MASTER_YI } from '../content/masteryi-progression';
import { MASTER_YI_PASSIVE } from '../content/masteryi-passive';
import { AHRI_Q_POLICY } from '../content/ahri-q-policy';
import { AHRI_E_POLICY } from '../content/ahri-e-policy';
import { ahriAimGeometry } from './ahri-aim';
import { spiritRushDestination } from '../simulation/ahri-spirit-rush';
import { renderParticleColorPhase } from './particle-color-phase';
import { ParticleSurfaceBatcher } from './particle-surface-batch';
import { LEONA_SPELLS } from '../content/leona-spells';
import { leonaAimGeometry } from './leona-aim';
import { LazyLeonaSolarProjections } from './lazy-leona-solar-projections';
import { ParticleDecalReceivers, terrainDecalReceiver } from './particle-decal-receivers';
import { LazyLeonaSolarSkins } from './lazy-leona-solar-skins';
import { LazyLeonaSolarSurfaces } from './lazy-leona-solar-surfaces';
import { LazyLeonaDaybreak } from './lazy-leona-daybreak';
import { LazyLeonaEclipseSkins } from './lazy-leona-eclipse-skins';
import { LazyLeonaZenithSkins } from './lazy-leona-zenith-skins';
import { LazyLeonaZenithSurfaces } from './lazy-leona-zenith-surfaces';
import { LazyLeonaZenithTrails } from './lazy-leona-zenith-trails';
import { LazyLeonaEclipseSurfaces } from './lazy-leona-eclipse-surfaces';
import { LazySunlight } from './lazy-sunlight';
import { LazyGarenPerseverance } from './lazy-garen-perseverance';
import { ParticleDistortionPass } from './particle-distortion-pass';
import { WARD_SOURCE } from '../content/warding-totem';
import { RiverShrines } from './river-shrines';
import { OwnedCompanions } from './owned-companions';
import { OracleLens } from './oracle-lens';
import { wardDisabled } from '../simulation/oracle-lens';
import { OriginalVisuals, originalAimOutline } from './original-visuals';
import { isOriginalChampion, ORIGINAL_LINEUP } from '../content/original-lineup';
import { originalCastGeometry } from '../simulation/original-champions';
import { Milestone6Visuals } from './milestone6-visuals';
import { CONTROL_WARD_POLICY, FARSIGHT_POLICY } from '../content/faelights';
import { DARIUS_KIT, EZREAL_KIT, MORGANA_KIT, VI_KIT } from '../content/milestone6-champions';
import { hasBlackShield } from '../simulation/milestone6-champions';
import { LazyLuxVfx } from './lazy-lux-vfx';
import { LazyGarenDecisiveStrike } from './lazy-garen-decisive-strike';
import type { MapTexturePrefetch } from './map-texture-prefetch';
import type { MapTextureResidency } from './map-texture-residency';
import { groundDisplayListSort, setGroundRenderStage } from './ground-display-list';
import { structureModelMatrix } from './structure-transform';
import { structurePose } from './structure-pose';
import { structureAnimationProfile } from '../content/structure-animation';
import { advanceAnimationTimeline, animationLayers } from '../simulation/animation-timeline';
import { applyMobileAnimation } from './mobile-animation';
import { RigPoseCulling } from './rig-pose-culling';
import { mobilePose } from './mobile-pose';
import { LazyGarenBasicAttacks } from './lazy-garen-basic-attacks';
import { LazyHighlanderKills } from './lazy-masteryi-r-kills';
import { LazyHighlanderCasts } from './lazy-masteryi-r-casts';
import { LazyAlphaEnds } from './lazy-masteryi-q-ends';
import { LazyAlphaCasts } from './lazy-masteryi-q-casts';
import { LazyAhriQCasts } from './lazy-ahri-q-casts';
import { LazyAhriQProjectiles } from './lazy-ahri-q-projectiles';
import { LazyAhriWParticles } from './lazy-ahri-w-effects';
import { LazyAhriEParticles } from './lazy-ahri-e-effects';
import { LazyAhriRParticles } from './lazy-ahri-r-effects';
import { LazyAlphaContacts } from './lazy-masteryi-q-contacts';
import { LUX_BINDING } from '../content/lux-binding';
import { LUX_W } from '../content/lux-w';
import { LUX_R } from '../content/lux-r';
import { LUX_E_SOURCE } from '../content/lux-e';
import { LUX_E_POLICY } from '../content/lux-e-policy';
import * as THREE from 'three';
import { TICK_RATE } from '../content/rules';
import { LUX } from '../content/lux-progression';
import { GAREN } from '../content/garen-progression';
import { AHRI } from '../content/ahri-progression';
import { GAREN_R } from '../content/garen-r';
import { SUMMONER_SMITE } from '../content/summoner-smite';
import { isSummonerSlot } from '../content/summoners';
import { LazyGarenJustice } from './lazy-garen-justice';
import { LazyGarenCourage } from './lazy-garen-courage';
import { LazyGrompDeath } from './lazy-gromp-death';
import { LazyGrompAttack } from './lazy-gromp-attack';
import { LazyBaronHits } from './lazy-baron-hits';
import { LazyBaronFlights } from './lazy-baron-flights';
import { GarenSpin } from './garen-spin';
import { ASHE_SELECTION } from '../content/ashe-selection';
import { intersectsSelectionCylinder } from './selection-cylinder';
import type {
  CameraLockMode,
  ColorVisionMode,
  NameplateMode,
  RenderScale,
} from '../storage/player-settings';
import { ROLE_LABELS } from '../content/bot-roles';
import { championProfile } from '../content/champion-profiles';

const ACCESSIBILITY_VIEW_PALETTES: Record<
  ColorVisionMode,
  {
    selection: number;
    hover: number;
    range: number;
    aimLine: number;
    wardSight: number;
    moveMarker: number;
  }
> = {
  default: {
    selection: 0x80e1da,
    hover: 0xf0d68b,
    range: 0x89dcd8,
    aimLine: 0x93dfdf,
    wardSight: 0xdcc775,
    moveMarker: 0x7cf9b4,
  },
  deuteranopia: {
    selection: 0x56b4e9,
    hover: 0xf0e442,
    range: 0x56b4e9,
    aimLine: 0x88ccff,
    wardSight: 0xe69f00,
    moveMarker: 0xf0e442,
  },
  protanopia: {
    selection: 0x56b4e9,
    hover: 0xf0e442,
    range: 0x56b4e9,
    aimLine: 0x88ccff,
    wardSight: 0xe69f00,
    moveMarker: 0xf0e442,
  },
  tritanopia: {
    selection: 0x33ddff,
    hover: 0xff77aa,
    range: 0x33ddff,
    aimLine: 0x66eeff,
    wardSight: 0xff99cc,
    moveMarker: 0xff77aa,
  },
  'high-contrast': {
    selection: 0x00ffff,
    hover: 0xffff00,
    range: 0xffffff,
    aimLine: 0x00ffff,
    wardSight: 0xffff00,
    moveMarker: 0xffff00,
  },
};
import { flurryFlight } from './flurry-flight';
import { PRACTICE_FIXTURE } from '../content/practice-fixture';
import type { Battlefield } from '../simulation/battlefield';
import {
  loadRift,
  loadRiftMinimap,
  type StaticGeometryBacking,
} from './rift-assets';
import { clamp, direction, lerp, type Vec2 } from '../simulation/math';
import { isStructureKind, type ChampionIdentity, type Team, type Unit } from '../simulation/types';
import type { World } from '../simulation/world';
import { FogSampler } from './fog-sampler';
import { animateHawkshot, createHawkshot, disposeHawkshot } from './hawkshot';
import {
  createAsheAttackArrow,
  animateAsheAttackArrow,
  disposeAsheAttackArrow,
} from './ashe-attack-arrow';
import { HawkshotWind } from './hawkshot-wind';
import { HawkshotDust } from './hawkshot-dust';
import { HawkshotSmoke } from './hawkshot-smoke';
import { HawkshotArrivals } from './hawkshot-arrival';
import { HawkshotArrivalGlows } from './hawkshot-arrival-glows';
import { HawkshotDarkness } from './hawkshot-darkness';
import { HawkshotRadial } from './hawkshot-radial';
import { HawkshotSparkle } from './hawkshot-sparkle';
import { HawkshotSnow } from './hawkshot-snow';
import { HawkshotLingerAurora } from './hawkshot-linger-aurora';
import { HawkshotEchoes } from './hawkshot-echo';
import { buildTerrain, SCALE } from './terrain';
import {
  disposeModel,
  ensureModelLoaded,
  expectedModelAsset,
  hasReferenceModel,
  makeModel,
  type UnitModel,
} from './models';
import { unitBarHeight } from './unit-bar-height';

const PER_SIDE_CAMERA_LEAD = 470;
const SEMI_LOCKED_MARGIN = 0.15;
// OrderShopHitboxCenter and ChaosShopHitboxCenter in the pinned 16.18 Base_SRX source.
const SHOPKEEPER_CENTERS = {
  blue: [104.16827392578125, 162.00137329101562, 1188.4964599609375],
  red: [13613.5302734375, 155.9956512451172, 14729.36328125],
} as const;
const SHOPKEEPER_MARKER_LIFT = 220;
const SHOPKEEPER_HIT_RADIUS = 22;

// Use the modeled guide lengths, not tooltip values or generic preview lengths.
const FINITE_LINE_MISSILE_RANGES: Partial<
  Record<ChampionIdentity, Partial<Record<'q' | 'w' | 'e' | 'r', number>>>
> = {
  ahri: { q: AHRI_Q_POLICY.outwardDistance, e: AHRI_E_POLICY.range },
  leona: { e: LEONA_SPELLS.e.missile.castRange },
  lux: { q: LUX_BINDING.range, w: LUX_W.range, r: LUX_R.range },
  ezreal: { q: EZREAL_KIT.q.range, w: EZREAL_KIT.w.range },
  morgana: { q: MORGANA_KIT.q.range },
};

function lineMissileRadius(champion: ChampionIdentity | undefined, slot: string) {
  if (!champion || (slot !== 'q' && slot !== 'w' && slot !== 'e' && slot !== 'r')) return;
  if (isOriginalChampion(champion)) {
    const spell = ORIGINAL_LINEUP[champion].spells[slot];
    return spell.shape === 'line' ? spell.range : undefined;
  }
  return FINITE_LINE_MISSILE_RANGES[champion]?.[slot];
}

export class GameView {
  /** Assets completed after the last frame; the application schedules painting. */
  onAssetsReady?: () => void;
  /** Refresh active pointer targets after the camera and actor poses are current. */
  onBeforeAim?: () => void;
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  readonly particleDistortion = new ParticleDistortionPass();
  readonly particleEarlyDistortion = new ParticleDistortionPass();
  readonly luxVfx = new LazyLuxVfx(
    this.scene,
    (p) => this.ground(p),
    () => this.camera
  );
  get luxSingularities() {
    return this.luxVfx.bundle?.luxSingularities;
  }
  get luxAttackCrescents() {
    return this.luxVfx.bundle?.luxAttackCrescents;
  }
  get luxAttackTrails() {
    return this.luxVfx.bundle?.luxAttackTrails;
  }
  get luxAttackHoops() {
    return this.luxVfx.bundle?.luxAttackHoops;
  }
  get luxIllumination() {
    return this.luxVfx.bundle?.luxIllumination;
  }
  get luxIlluminationTriggers() {
    return this.luxVfx.bundle?.luxIlluminationTriggers;
  }
  get luxImpacts() {
    return this.luxVfx.bundle?.luxImpacts;
  }
  get luxChargeRays() {
    return this.luxVfx.bundle?.luxChargeRays;
  }
  get luxGroundWarnings() {
    return this.luxVfx.bundle?.luxGroundWarnings;
  }
  get luxGroundCharge() {
    return this.luxVfx.bundle?.luxGroundCharge;
  }
  get luxScorches() {
    return this.luxVfx.bundle?.luxScorches;
  }
  get luxBokeh() {
    return this.luxVfx.bundle?.luxBokeh;
  }
  get luxStreaks() {
    return this.luxVfx.bundle?.luxStreaks;
  }
  get luxBeams() {
    return this.luxVfx.bundle?.luxBeams;
  }
  wind = new HawkshotWind(this.scene, (p) => this.ground(p));
  garenJustice = new LazyGarenJustice(this.scene, (p) => this.ground(p));
  garenDecisiveStrike = new LazyGarenDecisiveStrike(
    this.scene,
    (p) => this.ground(p),
    (id) => this.overheadLabelBounds(id)
  );
  leonaDaybreak = new LazyLeonaDaybreak(this.scene, (p) => this.ground(p));
  leonaEclipseSkins = new LazyLeonaEclipseSkins(this.scene, (p) => this.ground(p));
  leonaZenithTrails = new LazyLeonaZenithTrails(this.scene, (p) => this.ground(p));
  leonaZenithSkins = new LazyLeonaZenithSkins(this.scene, (p) => this.ground(p));
  private decalReceivers = new ParticleDecalReceivers(
    [],
    (mesh, material) => terrainDecalReceiver(mesh, material, this.battlefield.id),
    8
  );
  leonaSolarProjections = new LazyLeonaSolarProjections(
    this.scene,
    (p) => this.ground(p),
    this.decalReceivers
  );
  leonaSolarSkins = new LazyLeonaSolarSkins(this.scene, (p) => this.ground(p));
  leonaSolarSurfaces = new LazyLeonaSolarSurfaces(
    this.scene,
    this.particleDistortion.scene,
    (p) => this.ground(p),
    this.particleEarlyDistortion.scene
  );
  leonaZenithSurfaces = new LazyLeonaZenithSurfaces(
    this.scene,
    this.particleDistortion.scene,
    (p) => this.ground(p)
  );
  leonaEclipseSurfaces = new LazyLeonaEclipseSurfaces(
    this.scene,
    this.particleDistortion.scene,
    (p) => this.ground(p)
  );
  sunlight = new LazySunlight(this.scene, (p) => this.ground(p));
  garenPerseverance = new LazyGarenPerseverance(this.scene, (p) => this.ground(p));
  garenBasicAttacks = new LazyGarenBasicAttacks(this.scene, (p) => this.ground(p));
  primaryTrails = new LazyPrimaryTrails(this.scene, (p) => this.ground(p));
  passiveTrails = new LazyPassiveTrails(this.scene, (p) => this.ground(p));
  swordGlows = new LazySwordGlows(this.scene, (p) => this.ground(p));
  primaryHits = new LazyPrimaryHits(this.scene, (p) => this.ground(p));
  meditateDamage = new LazyMeditateDamage(this.scene, (p) => this.ground(p));
  highlanderKills = new LazyHighlanderKills(this.scene, (p) => this.ground(p));
  highlanderCasts = new LazyHighlanderCasts(this.scene, this.particleEarlyDistortion.scene, (p) =>
    this.ground(p)
  );
  meditateBuffs = new LazyMeditateBuffs(this.scene, (p) => this.ground(p));
  meditateCasts = new LazyMeditateCasts(this.scene, (p) => this.ground(p));
  alphaEnds = new LazyAlphaEnds(this.scene, this.particleEarlyDistortion.scene, (p) =>
    this.ground(p)
  );
  ahriQProjectiles = new LazyAhriQProjectiles(this.scene, this.particleEarlyDistortion.scene, (p) =>
    this.ground(p)
  );
  ahriWParticles = new LazyAhriWParticles(this.scene, this.particleEarlyDistortion.scene, (p) =>
    this.ground(p)
  );
  ahriEParticles = new LazyAhriEParticles(this.scene, this.particleEarlyDistortion.scene, (p) =>
    this.ground(p)
  );
  ahriRParticles = new LazyAhriRParticles(this.scene, this.particleEarlyDistortion.scene, (p) =>
    this.ground(p)
  );
  ahriQCasts = new LazyAhriQCasts(this.scene, (p) => this.ground(p));
  alphaCasts = new LazyAlphaCasts(this.scene, (p) => this.ground(p));
  alphaContacts = new LazyAlphaContacts(this.scene, (p) => this.ground(p));
  garenCourage = new LazyGarenCourage(this.scene, (p) => this.ground(p));
  grompDeath = new LazyGrompDeath(this.scene);
  riverShrines = new RiverShrines(this.scene);
  ownedCompanions = new OwnedCompanions(this.scene);
  oracleLens = new OracleLens(this.scene);
  milestone6Visuals = new Milestone6Visuals(this.scene);
  private originalVisuals = new OriginalVisuals(this.scene);
  baronFlights = new LazyBaronFlights(this.scene, (p) => this.ground(p));
  baronHits = new LazyBaronHits(this.scene, (p) => this.ground(p));
  grompAttack = new LazyGrompAttack(this.scene, (p) => this.ground(p));
  garenSpin = new GarenSpin(this.scene, (p) => this.ground(p));
  dust = new HawkshotDust(this.scene, (p) => this.ground(p));
  smoke = new HawkshotSmoke(this.scene, (p) => this.ground(p));
  arrivals = new HawkshotArrivals(this.scene, (p) => this.ground(p));
  arrivalGlows = new HawkshotArrivalGlows(this.scene, (p) => this.ground(p));
  darkness = new HawkshotDarkness(this.scene, (p) => this.ground(p));
  radial = new HawkshotRadial(this.scene, (p) => this.ground(p));
  sparkle = new HawkshotSparkle(this.scene, (p) => this.ground(p));
  snow = [0, 1].map((layer) => new HawkshotSnow(layer, this.scene, (p) => this.ground(p)));
  lingerAurora = new HawkshotLingerAurora(this.scene, (p) => this.ground(p));
  echoes = new HawkshotEchoes(this.scene, (p) => this.ground(p));
  camera = new THREE.PerspectiveCamera(40, 1, 0.1, 180);
  center: Vec2 = { x: -500, y: 375 };
  locked = false;
  private cameraLockMode: CameraLockMode = 'fixed';
  private semiLockedAnchor: Vec2 = { x: 0, y: 0 };
  private semiLockedOffset: Vec2 = { x: 0, y: 0 };
  /** Temporary friendly camera focus from held input; never saved into the match. */
  cameraFocusId: number | null = null;
  zoom = 1;
  width = 1;
  height = 1;
  selected: number | null = null;
  hovered: number | null = null;
  reducedMotion = false;
  rangeVisible = false;
  showAttackRange = true;
  lineMissileDisplay = true;
  showHealthBars = true;
  nameplateMode: NameplateMode = 'champion';
  showLossOfControlUi = true;
  models = new Map<number, UnitModel>();
  readonly particleBatcher = new ParticleSurfaceBatcher(this.scene);
  private readonly rigPoseCulling = new RigPoseCulling();
  private readonly sun: THREE.DirectionalLight;
  healthBars = new Map<number, HTMLDivElement>();
  private barParts = new WeakMap<
    HTMLDivElement,
    {
      name: HTMLElement;
      health: HTMLElement;
      shield: HTMLElement;
      mana: HTMLElement;
      status: HTMLElement;
      smallMonster: boolean;
      x?: number;
      y?: number;
      hp?: number;
      capacity?: number;
      shieldAmount?: number;
      manaAmount?: number;
      maxMana?: number;
      protectedUnit?: boolean;
      showName?: boolean;
      statusText?: string;
    }
  >();
  mapTexture: THREE.CanvasTexture;
  private ray = new THREE.Raycaster();
  private rayNdc = new THREE.Vector2();
  private plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private cameraDragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private projector = new THREE.Vector3();
  private readonly barScreen = { x: 0, y: 0, visible: false };
  private readonly poseScratch: import('./mobile-pose').MobilePose = {
    kind: 'idle',
    clip: 'idle1',
    time: 0,
    rate: 1,
    loop: true,
    unclampedTime: 0,
    cut: false,
    settled: false,
  };
  private readonly endpointScratch: import('./mobile-pose').MobilePose = {
    kind: 'idle',
    clip: 'idle1',
    time: 0,
    rate: 1,
    loop: true,
    unclampedTime: 0,
    cut: false,
    settled: false,
  };
  private projectileModels = new Map<number, THREE.Group>();
  private foxFireModels = new Map<string, THREE.Group>();
  private spiritBoltModels = new Map<string, THREE.Group>();
  private essenceModels = new Map<number, THREE.Group>();
  private selection: THREE.Mesh;
  private hover: THREE.Mesh;
  private range: THREE.LineLoop;
  private rangeGeometryAt?: { x: number; y: number; radius: number };
  private aim: THREE.Group;
  private aimLine: THREE.Line;
  private wardSightLine: THREE.Line;
  private solarCenterLine: THREE.Line;
  private aimPoint: Vec2 | null = null;
  private aimMode: string | null = null;
  private moveMarker: THREE.Group;
  private lastMoveEvent = -1;
  private markerTick = -1000;
  readonly fogCanvas: HTMLCanvasElement;
  private readonly fogCanvasCtx: CanvasRenderingContext2D;
  private fogMask = document.createElement('canvas');
  private readonly fogMaskCtx: CanvasRenderingContext2D;
  private fogPixels = new ImageData(128, 128);
  private fogPixelsU32: Uint32Array | null = null;
  private fogTexture: THREE.CanvasTexture;
  private lastFogTick = -100;
  private fogSampler?: FogSampler;
  private readonly presentIds = new Set<number>();
  private readonly activeNumberIds = new Set<number>();
  private readonly activeStringIds = new Set<string>();
  private readonly groundFn = (p: Vec2) => this.ground(p);
  private readonly barPoint: Vec2 = { x: 0, y: 0 };
  private softDepthActiveMask = 0;
  private bars: HTMLDivElement;
  private readonly shopkeeperMarker?: HTMLDivElement;
  /** Last presentation timestamp, available to development pose inspectors. */
  previousElapsed = 0;
  private terminalWorld?: World;
  private terminalAnimationStart = 0;

  constructor(
    host: HTMLElement,
    readonly battlefield: Battlefield = PRACTICE_FIXTURE,
    private renderScale: RenderScale = 100
  ) {
    const renderReady = () => this.onAssetsReady?.();
    for (const effect of [
      this.garenBasicAttacks,
      this.garenCourage,
      this.garenDecisiveStrike,
      this.garenJustice,
      this.garenPerseverance,
      this.grompAttack,
      this.baronHits,
      this.baronFlights,
      this.grompDeath,
      this.leonaDaybreak,
      this.leonaEclipseSkins,
      this.leonaEclipseSurfaces,
      this.leonaSolarProjections,
      this.leonaSolarSkins,
      this.leonaSolarSurfaces,
      this.leonaZenithSkins,
      this.leonaZenithSurfaces,
      this.leonaZenithTrails,
      this.passiveTrails,
      this.primaryHits,
      this.primaryTrails,
      this.alphaCasts,
      this.ahriQCasts,
      this.ahriQProjectiles,
      this.ahriWParticles,
      this.ahriEParticles,
      this.ahriRParticles,
      this.alphaContacts,
      this.alphaEnds,
      this.highlanderCasts,
      this.highlanderKills,
      this.swordGlows,
      this.meditateBuffs,
      this.meditateCasts,
      this.meditateDamage,
      this.sunlight,
      this.luxVfx,
    ])
      effect.onReady = renderReady;
    // In Three r186, renderer.alpha controls the clear value while its default
    // context always has alpha. Subtractive particles can then expose the page
    // matte. Keep their RGBA blend intact and make the canvas itself opaque.
    const canvas = document.createElement('canvas'),
      context = canvas.getContext('webgl2', {
        alpha: false,
        antialias: true,
        powerPreference: 'high-performance',
      });
    if (!context) throw new Error('WebGL 2 is unavailable.');
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      context,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    // Skip synchronous shader/program info-log readbacks in production builds so
    // WebGL shader compilation and compileAsync() do not stall startup.
    if (!import.meta.env.DEV) this.renderer.debug.checkShaderErrors = false;
    this.renderer.setOpaqueSort(groundDisplayListSort);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    const initialShadows = battlefield.id !== 'rift';
    this.renderer.shadowMap.enabled = initialShadows;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.domElement.id = 'battlefield';
    this.renderer.domElement.setAttribute(
      'aria-label',
      '3D battlefield. Right-click to move or attack.'
    );
    this.renderer.domElement.tabIndex = 0;
    host.prepend(this.renderer.domElement);
    this.bars = document.createElement('div');
    this.bars.className = 'world-labels';
    host.append(this.bars);
    if (battlefield.id === 'rift') {
      const marker = document.createElement('div');
      marker.className = 'shopkeeper-marker';
      marker.hidden = true;
      marker.setAttribute('aria-hidden', 'true');
      marker.innerHTML =
        '<span class="shopkeeper-coin">◆</span><span class="shopkeeper-caption">Item shop</span>';
      this.bars.append(marker);
      this.shopkeeperMarker = marker;
    }
    this.scene.background = new THREE.Color(0x173531);
    if (battlefield.id === 'practice-fixture') this.scene.fog = new THREE.Fog(0x19352e, 65, 110);
    else this.camera.far = 600;
    this.scene.add(new THREE.HemisphereLight(0xc5e0e0, 0x374c31, 2.1));
    const sun = new THREE.DirectionalLight(0xffecd0, 2.4);
    this.sun = sun;
    sun.position.set(-20, 40, 18);
    sun.castShadow = initialShadows;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = sun.shadow.camera.bottom = -45;
    sun.shadow.camera.right = sun.shadow.camera.top = 45;
    sun.shadow.camera.near = 0.5;
    sun.shadow.camera.far = 100;
    sun.shadow.bias = -0.001;
    sun.shadow.normalBias = 0.04;
    this.scene.add(sun);
    const fixtureTerrain = new THREE.Group();
    setGroundRenderStage(fixtureTerrain, 'terrain');
    this.scene.add(fixtureTerrain);
    this.mapTexture =
      battlefield.id === 'practice-fixture'
        ? buildTerrain(fixtureTerrain).mapTexture
        : new THREE.CanvasTexture(document.createElement('canvas'));
    this.decalReceivers.invalidate([fixtureTerrain]);
    if (battlefield.id === 'rift') this.center = { ...battlefield.spawns.blue };
    const ring = (color: number, radius: number) => {
      const mesh = new THREE.Mesh(
        new THREE.RingGeometry(radius - 0.035, radius, 64),
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.9,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = 0.09;
      this.scene.add(mesh);
      return mesh;
    };
    this.selection = ring(0x80e1da, 0.62);
    this.hover = ring(0xf0d68b, 0.64);
    const points = Array.from(
      { length: 96 },
      (_, i) =>
        new THREE.Vector3(Math.cos((i / 96) * Math.PI * 2), 0, Math.sin((i / 96) * Math.PI * 2))
    );
    this.range = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(points),
      new THREE.LineBasicMaterial({ color: 0x89dcd8, transparent: true, opacity: 0.55 })
    );
    this.range.position.y = 0.095;
    this.scene.add(this.range);
    this.aim = new THREE.Group();
    this.scene.add(this.aim);
    const aimGeometry = new THREE.BufferGeometry();
    aimGeometry.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array(35 * 3), 3).setUsage(THREE.DynamicDrawUsage)
    );
    this.aimLine = new THREE.Line(
      aimGeometry,
      new THREE.LineBasicMaterial({ color: 0x93dfdf, transparent: true, opacity: 0.7 })
    );
    this.aimLine.frustumCulled = false;
    this.aim.add(this.aimLine);
    const wardSightGeometry = new THREE.BufferGeometry();
    wardSightGeometry.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array(33 * 3), 3).setUsage(THREE.DynamicDrawUsage)
    );
    this.wardSightLine = new THREE.Line(
      wardSightGeometry,
      new THREE.LineBasicMaterial({ color: 0xdcc775, transparent: true, opacity: 0.65 })
    );
    this.wardSightLine.frustumCulled = false;
    this.aim.add(this.wardSightLine);
    this.solarCenterLine = new THREE.Line(
      wardSightGeometry.clone(),
      new THREE.LineBasicMaterial({ color: 0xdcc775, transparent: true, opacity: 0.8 })
    );
    this.solarCenterLine.name = 'leona-solar-center-guide';
    this.solarCenterLine.frustumCulled = false;
    this.aim.add(this.solarCenterLine);
    this.moveMarker = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(Math.cos(a - 0.2) * 0.2, 0.11, Math.sin(a - 0.2) * 0.2),
          new THREE.Vector3(Math.cos(a) * 0.38, 0.11, Math.sin(a) * 0.38),
          new THREE.Vector3(Math.cos(a + 0.2) * 0.2, 0.11, Math.sin(a + 0.2) * 0.2),
        ]),
        new THREE.LineBasicMaterial({ color: 0x7cf9b4 })
      );
      this.moveMarker.add(line);
    }
    this.scene.add(this.moveMarker);
    const fountain = ring(0x68cbe0, 2.2);
    fountain.position.set(
      battlefield.spawns.blue.x * SCALE,
      this.ground(battlefield.spawns.blue) + 0.08,
      battlefield.spawns.blue.y * SCALE
    );
    fountain.visible = battlefield.id === 'practice-fixture';
    this.fogCanvas = document.createElement('canvas');
    this.fogCanvas.width = this.fogCanvas.height = 256;
    if (battlefield.id === 'rift') this.fogPixels = new ImageData(256, 256);
    this.fogPixelsU32 =
      new Uint8Array(new Uint32Array([0x01020304]).buffer)[0] === 4
        ? new Uint32Array(this.fogPixels.data.buffer)
        : null;
    const fogData = this.fogPixels.data;
    for (let i = 0; i < fogData.length; i += 4) {
      fogData[i] = 5;
      fogData[i + 1] = 17;
      fogData[i + 2] = 18;
    }
    this.fogMask.width = this.fogMask.height = this.fogPixels.width;
    this.fogMaskCtx = this.fogMask.getContext('2d')!;
    this.fogCanvasCtx = this.fogCanvas.getContext('2d')!;
    this.fogTexture = new THREE.CanvasTexture(this.fogCanvas);
    const fog = new THREE.Mesh(
      new THREE.PlaneGeometry(this.battlefield.half * SCALE * 2, this.battlefield.half * SCALE * 2),
      new THREE.MeshBasicMaterial({ map: this.fogTexture, transparent: true, depthWrite: false })
    );
    fog.rotation.x = -Math.PI / 2;
    fog.position.y = 0.065;
    fog.renderOrder = 2;
    if (battlefield.id === 'practice-fixture') this.scene.add(fog);
    this.resize();
  }
  ground(point: Vec2): number {
    return this.battlefield.heightAt(point) * SCALE;
  }
  private mapTextureResidency?: MapTextureResidency;
  private mapTexturePrefetch?: MapTexturePrefetch;
  private mapTextureBackingReset?: () => void;
  private mapPrepareVisibleTextures?: (camera: THREE.Camera) => Promise<void>;
  private mapGeometryBacking?: StaticGeometryBacking;
  async loadEnvironment(): Promise<void> {
    if (this.battlefield.id !== 'rift') return;
    const [terrain, image] = await Promise.all([
      loadRift(this.renderer, false, {
        cpuTextureCacheBytes: 4 * 1024 * 1024,
        dropStaticCpuGeometry: true,
        keepCpuPositionAndIndex: (mesh) => {
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          return mats.some((m) => terrainDecalReceiver(mesh, m, 'rift'));
        },
      }),
      loadRiftMinimap(),
    ]);
    const root = new THREE.Group();
    root.scale.set(SCALE, SCALE, -SCALE);
    root.position.set(-74.25, 0, 74.25);
    root.add(terrain);
    this.mapTextureResidency = terrain.userData.textureResidency;
    this.mapTexturePrefetch = terrain.userData.texturePrefetch;
    this.mapTextureBackingReset = terrain.userData.resetTextureBacking;
    this.mapPrepareVisibleTextures = terrain.userData.prepareVisibleTextures;
    this.mapGeometryBacking = terrain.userData.staticGeometryBacking;
    this.scene.add(root);
    // Terrain has no animated transforms. Bake its final world placement once;
    // fog uniforms and materials remain live, as do all separate unit models.
    root.name = 'rift-terrain';
    setGroundRenderStage(root, 'terrain');
    root.updateWorldMatrix(true, true);
    root.traverse((object) => {
      object.matrixAutoUpdate = false;
      object.matrixWorldAutoUpdate = false;
    });
    this.decalReceivers.invalidate([root]);
    const canvas = this.mapTexture.image;
    canvas.width = image.width;
    canvas.height = image.height;
    canvas.getContext('2d')!.drawImage(image, 0, 0);
    this.mapTexture.needsUpdate = true;
    this.applyRiftFog(terrain);
    await this.prepareVisibleTextures();
  }
  async prepareVisibleTextures(): Promise<void> {
    await this.mapPrepareVisibleTextures?.(this.camera);
  }
  flushStaticGeometryToGpu(): void {
    this.mapGeometryBacking?.flushToGpu(this.renderer);
  }
  async restoreContextResources(): Promise<void> {
    await this.mapGeometryBacking?.restoreIfNeeded(this.renderer);
  }
  private applyRiftFog(root: THREE.Object3D): void {
    root.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      for (const material of (Array.isArray(object.material)
        ? object.material
        : [object.material]) as THREE.Material[]) {
        if (material.userData.riftFog) continue;
        material.userData.riftFog = true;
        const previous = material.onBeforeCompile.bind(material),
          key = material.customProgramCacheKey.bind(material);
        material.onBeforeCompile = (shader, renderer) => {
          previous(shader, renderer);
          shader.uniforms.riftFog = { value: this.fogTexture };
          shader.vertexShader = 'varying vec2 vRiftFogUV;\n' + shader.vertexShader;
          shader.vertexShader = shader.vertexShader.replace(
            '#include <project_vertex>',
            'vec3 fogWorld=(modelMatrix*vec4(transformed,1.0)).xyz;\nvRiftFogUV=vec2(fogWorld.x/148.5+0.5,0.5-fogWorld.z/148.5);\n#include <project_vertex>'
          );
          shader.fragmentShader =
            'uniform sampler2D riftFog;\nvarying vec2 vRiftFogUV;\n' + shader.fragmentShader;
          shader.fragmentShader = shader.fragmentShader.replace(
            '#include <opaque_fragment>',
            '#include <opaque_fragment>\nfloat obscured=clamp(texture2D(riftFog,vRiftFogUV).a/0.73,0.0,1.0);\ngl_FragColor.rgb*=mix(1.0,0.2,obscured);'
          );
        };
        material.customProgramCacheKey = () => key() + '-rift-fog-v2';
        material.needsUpdate = true;
      }
    });
  }
  private battlefieldPixelRatio(): number {
    const density = Math.min(window.devicePixelRatio, 1.75);
    if (this.renderScale === 100) return density;
    // Three floors buffer dimensions. Keep exact percentage multiples from losing
    // one pixel to binary rounding (1440 * 0.7 is 1007.9999999999999).
    const ratio = (density * this.renderScale) / 100;
    return ratio + ratio * Number.EPSILON;
  }

  get currentRenderScale(): RenderScale {
    return this.renderScale;
  }

  setRenderScale(scale: RenderScale): void {
    if (scale === this.renderScale) return;
    this.renderScale = scale;
    // Three resizes the drawing buffer without touching CSS pixels, camera or picking.
    this.renderer.setPixelRatio(this.battlefieldPixelRatio());
  }

  resize(): void {
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    const pixelRatio = this.battlefieldPixelRatio();
    if (this.renderer.getPixelRatio() !== pixelRatio) this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(this.width, this.height);
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
    if (this.locked && this.cameraLockMode === 'semi-locked' && this.cameraFocusId === null)
      this.frameSemiLockedCamera(this.semiLockedAnchor, this.semiLockedOffset);
    else this.positionCamera();
  }
  private positionCamera(): void {
    const padding = this.battlefield.id === 'rift' ? 100 : 500;
    this.center.x = clamp(
      this.center.x,
      -this.battlefield.half + padding,
      this.battlefield.half - padding
    );
    this.center.y = clamp(
      this.center.y,
      -this.battlefield.half + padding,
      this.battlefield.half - padding
    );
    const x = this.center.x * SCALE,
      z = this.center.y * SCALE;
    const elevation = this.ground(this.center);
    this.camera.position.set(x, elevation + 34 * this.zoom, z + 27 * this.zoom);
    this.camera.lookAt(x, elevation, z);
    this.camera.updateMatrixWorld();
  }
  worldPoint(x: number, y: number): Vec2 | null {
    this.rayNdc.set((x / this.width) * 2 - 1, 1 - (y / this.height) * 2);
    this.ray.setFromCamera(this.rayNdc, this.camera);
    if (this.battlefield.id === 'practice-fixture') {
      const hit = this.ray.ray.intersectPlane(this.plane, this.projector);
      return hit ? { x: hit.x / SCALE, y: hit.z / SCALE } : null;
    }
    const ray = this.ray.ray;
    if (ray.direction.y >= -0.0001) return null;
    const [minimum, maximum] = this.battlefield.heightRange;
    const near = Math.max(0, ((maximum + 1) * SCALE - ray.origin.y) / ray.direction.y);
    const far = ((minimum - 1) * SCALE - ray.origin.y) / ray.direction.y;
    const difference = (t: number) => {
      ray.at(t, this.projector);
      return (
        this.projector.y - this.ground({ x: this.projector.x / SCALE, y: this.projector.z / SCALE })
      );
    };
    let lo = near;
    for (let step = 1; step <= 32; step++) {
      let hi = near + ((far - near) * step) / 32;
      if (difference(hi) <= 0) {
        for (let i = 0; i < 18; i++) {
          const mid = (lo + hi) / 2;
          if (difference(mid) > 0) lo = mid;
          else hi = mid;
        }
        ray.at((lo + hi) / 2, this.projector);
        return { x: this.projector.x / SCALE, y: this.projector.z / SCALE };
      }
      lo = hi;
    }
    return null;
  }
  private screenPointInto(
    point: Vec2 & { structureTransform?: readonly number[] },
    elevation: number,
    out: { x: number; y: number; visible: boolean }
  ): void {
    this.projector
      .set(
        point.x * SCALE,
        (point.structureTransform ? point.structureTransform[13] * SCALE : this.ground(point)) +
          elevation,
        point.y * SCALE
      )
      .project(this.camera);
    out.x = (this.projector.x + 1) * 0.5 * this.width;
    out.y = (1 - this.projector.y) * 0.5 * this.height;
    out.visible = this.projector.z > -1 && this.projector.z < 1;
  }
  screenPoint(
    point: Vec2 & { structureTransform?: readonly number[] },
    elevation = 0
  ): { x: number; y: number; visible: boolean } {
    const out = { x: 0, y: 0, visible: false };
    this.screenPointInto(point, elevation, out);
    return out;
  }
  private projectPosition(x: number, y: number, z: number) {
    this.projector.set(x, y, z).project(this.camera);
    return {
      x: (this.projector.x + 1) * 0.5 * this.width,
      y: (1 - this.projector.y) * 0.5 * this.height,
      visible: this.projector.z > -1 && this.projector.z < 1,
    };
  }
  updateShopkeeper(team: Team | null, pointer: Vec2 | null): boolean {
    const marker = this.shopkeeperMarker;
    if (!marker) return false;
    let hovered = false;
    let visible = false;
    if (team) {
      const [x, height, z] = SHOPKEEPER_CENTERS[team];
      const half = this.battlefield.half;
      const point = this.projectPosition(
        (x - half) * SCALE,
        (height + SHOPKEEPER_MARKER_LIFT) * SCALE,
        (half - z) * SCALE
      );
      const sx = Math.round(point.x);
      const sy = Math.round(point.y);
      const radius = SHOPKEEPER_HIT_RADIUS;
      visible =
        point.visible &&
        sx >= radius &&
        sx <= this.width - radius &&
        sy >= radius &&
        sy <= this.height - radius;
      if (visible) {
        const transform = `translate(${sx}px, ${sy}px)`;
        if (marker.style.transform !== transform) marker.style.transform = transform;
        hovered = pointer !== null && Math.hypot(sx - pointer.x, sy - pointer.y) <= radius;
        if (hovered) {
          const captionX = `${clamp(sx, 48, this.width - 48) - sx}px`;
          if (marker.style.getPropertyValue('--shopkeeper-caption-x') !== captionX)
            marker.style.setProperty('--shopkeeper-caption-x', captionX);
          marker.toggleAttribute('data-caption-below', sy < 46);
        }
      }
    }
    if (marker.hidden === visible) marker.hidden = !visible;
    marker.toggleAttribute('data-hovered', hovered);
    return hovered;
  }
  pick(world: World, x: number, y: number, championsOnly = false): Unit | undefined {
    this.ray.setFromCamera(
      new THREE.Vector2((x / this.width) * 2 - 1, 1 - (y / this.height) * 2),
      this.camera
    );
    let target: Unit | undefined,
      best = Infinity;
    for (const u of world.units) {
      if (championsOnly && u.kind !== 'champion') continue;
      if (!world.alive(u) || !unitVisible(world, u)) continue;
      const champion = u.kind === 'champion';
      const selection =
        u.champion === 'masteryi'
          ? { radius: MASTER_YI.selectionRadius, height: MASTER_YI.selectionHeight }
          : u.champion === 'ahri'
            ? { radius: AHRI.selectionRadius, height: AHRI.selectionHeight }
            : u.champion === 'garen'
              ? { radius: GAREN.selectionRadius, height: GAREN.selectionHeight }
              : u.champion === 'lux'
                ? { radius: LUX.selectionRadius, height: LUX.selectionHeight }
                : ASHE_SELECTION;
      const base = champion
        ? (this.models.get(u.id)?.root.position ?? {
            x: u.x * SCALE,
            y: this.ground(u),
            z: u.y * SCALE,
          })
        : null;
      let p: { x: number; y: number };
      if (base) {
        this.projector
          .set(base.x, base.y + (selection.height * SCALE) / 2, base.z)
          .project(this.camera);
        p = {
          x: (this.projector.x + 1) * 0.5 * this.width,
          y: (1 - this.projector.y) * 0.5 * this.height,
        };
      } else p = this.screenPoint(u, isStructureKind(u.kind) ? 1.8 : 0.65);
      const d = Math.hypot(p.x - x, p.y - y);
      const inside = base
        ? intersectsSelectionCylinder(
            this.ray.ray,
            base,
            selection.radius * SCALE,
            selection.height * SCALE
          )
        : d < (isStructureKind(u.kind) ? 35 : 19);
      if (inside && d < best) {
        best = d;
        target = u;
      }
    }
    return target;
  }
  setAccessibility(colorVision: ColorVisionMode, reducedMotion: boolean): void {
    this.reducedMotion = reducedMotion;
    const palette = ACCESSIBILITY_VIEW_PALETTES[colorVision] ?? ACCESSIBILITY_VIEW_PALETTES.default;
    (this.selection.material as THREE.MeshBasicMaterial).color.setHex(palette.selection);
    (this.hover.material as THREE.MeshBasicMaterial).color.setHex(palette.hover);
    (this.range.material as THREE.LineBasicMaterial).color.setHex(palette.range);
    (this.aimLine.material as THREE.LineBasicMaterial).color.setHex(palette.aimLine);
    (this.wardSightLine.material as THREE.LineBasicMaterial).color.setHex(palette.wardSight);
    (this.solarCenterLine.material as THREE.LineBasicMaterial).color.setHex(palette.wardSight);
    for (const child of this.moveMarker.children) {
      if (child instanceof THREE.Line) {
        (child.material as THREE.LineBasicMaterial).color.setHex(palette.moveMarker);
      }
    }
  }
  setAim(mode: string | null, point: Vec2 | null): void {
    this.aimMode = mode;
    this.aimPoint = point;
  }
  recenter(hero: Unit): void {
    this.center = { x: hero.x, y: hero.y };
    this.positionCamera();
  }
  setCameraLockMode(mode: CameraLockMode, hero: Vec2 & { team: Team }): void {
    if (mode === this.cameraLockMode) return;
    this.cameraLockMode = mode;
    if (this.locked) this.recenterLockedCamera(hero);
  }
  recenterLockedCamera(hero: Vec2 & { team: Team }): void {
    this.semiLockedOffset = { x: 0, y: 0 };
    this.frameLockedCamera(hero, hero.team);
  }
  get canPanCamera(): boolean {
    return !this.locked || this.cameraLockMode === 'semi-locked';
  }
  private frameLockedCamera(anchor: Vec2, team: Team): void {
    if (this.cameraLockMode === 'semi-locked') {
      this.frameSemiLockedCamera(anchor, this.semiLockedOffset);
      return;
    }
    this.center = { x: anchor.x, y: anchor.y };
    if (this.cameraLockMode === 'per-side' && this.battlefield.id === 'rift') {
      const { blue, red } = this.battlefield.spawns;
      const towardEnemy = team === 'blue' ? direction(blue, red) : direction(red, blue);
      const distance = PER_SIDE_CAMERA_LEAD * this.zoom;
      this.center.x += towardEnemy.x * distance;
      this.center.y += towardEnemy.y * distance;
    }
    this.positionCamera();
  }
  private frameSemiLockedCamera(anchor: Vec2, offset: Vec2, previous: Vec2 = { x: 0, y: 0 }): void {
    this.semiLockedAnchor = anchor;
    const place = (candidate: Vec2) => {
      this.center = { x: anchor.x + candidate.x, y: anchor.y + candidate.y };
      this.positionCamera();
    };
    const withinFrame = () => {
      const { x, y, visible } = this.screenPoint(anchor);
      const edgeX = this.width * SEMI_LOCKED_MARGIN;
      const edgeY = this.height * SEMI_LOCKED_MARGIN;
      return (
        visible && x >= edgeX && x <= this.width - edgeX && y >= edgeY && y <= this.height - edgeY
      );
    };
    place(offset);
    if ((offset.x || offset.y) && !withinFrame()) {
      place(previous);
      if (!withinFrame()) previous = { x: 0, y: 0 };
      let accepted = previous;
      let lo = 0;
      let hi = 1;
      // Check the real projection rather than assuming a flat or square viewport.
      for (let i = 0; i < 8; i++) {
        const t = (lo + hi) / 2;
        const candidate = { x: lerp(previous.x, offset.x, t), y: lerp(previous.y, offset.y, t) };
        place(candidate);
        if (withinFrame()) {
          accepted = candidate;
          lo = t;
        } else hi = t;
      }
      offset = accepted;
      place(offset);
    }
    this.semiLockedOffset = offset;
  }
  private translateCamera(dx: number, dy: number): void {
    if (!this.locked) {
      this.center.x += dx;
      this.center.y += dy;
    } else if (this.cameraLockMode === 'semi-locked') {
      const anchor = this.semiLockedAnchor;
      const previous = this.semiLockedOffset;
      this.frameSemiLockedCamera(
        anchor,
        { x: previous.x + dx, y: previous.y + dy },
        previous
      );
      this.semiLockedOffset = { x: this.center.x - anchor.x, y: this.center.y - anchor.y };
    }
  }
  /** Apply pending pan/zoom before reading a held pointer command. */
  refreshCamera(): void {
    this.positionCamera();
  }
  pan(dx: number, dy: number, dt: number, speedScale = 1): void {
    const distance = dt * 1500 * this.zoom * speedScale;
    this.translateCamera(dx * distance, dy * distance);
  }
  dragCamera(from: Vec2, to: Vec2): void {
    if (!this.canPanCamera || (from.x === to.x && from.y === to.y)) return;
    this.positionCamera();
    // Project on the camera's level; terrain changes under the cursor should not change drag gain.
    this.cameraDragPlane.constant = -this.ground(this.center);
    const project = ({ x, y }: Vec2) => {
      this.ray.setFromCamera(
        new THREE.Vector2((x / this.width) * 2 - 1, 1 - (y / this.height) * 2),
        this.camera
      );
      const hit = this.ray.ray.intersectPlane(this.cameraDragPlane, this.projector);
      return hit && { x: hit.x / SCALE, y: hit.z / SCALE };
    };
    const before = project(from);
    const after = project(to);
    if (!before || !after) return;
    this.translateCamera(before.x - after.x, before.y - after.y);
    this.positionCamera();
  }
  render(world: World, alpha: number, elapsed: number, skipPrefetch = false): void {
    world.withVisionSnapshot(() => this.renderFrame(world, alpha, elapsed, skipPrefetch));
  }
  private renderFrame(world: World, alpha: number, elapsed: number, skipPrefetch = false): void {
    // No new simulation interval follows victory. A cycling accumulator alpha
    // would repeatedly rewind the last movement/pose beneath terminal playback.
    if (world.winner) alpha = 1;
    if (!world.winner) this.terminalWorld = undefined;
    else if (this.terminalWorld !== world) {
      this.terminalWorld = world;
      this.terminalAnimationStart = elapsed;
    }
    const terminalAge = world.winner ? Math.max(0, elapsed - this.terminalAnimationStart) : 0;
    this.previousElapsed = elapsed;
    const held = this.cameraFocusId === null ? null : world.unit(this.cameraFocusId);
    const focus =
      held?.kind === 'champion' && held.team === world.hero.team
        ? held
        : this.locked
          ? world.hero
          : null;
    if (focus) {
      const anchor = {
        x: lerp(focus.previous.x, focus.x, alpha),
        y: lerp(focus.previous.y, focus.y, alpha),
      };
      if (focus === held) {
        this.center = anchor;
        this.positionCamera();
      } else this.frameLockedCamera(anchor, world.hero.team);
    } else this.positionCamera();
    // On Summoner's Rift, terrain uses unlit MeshBasicMaterial and units have
    // receiveShadow = false; only target dummies receive directional shadows.
    // Skip the 2048x2048 shadow map pass and shadow-frustum rig updates when no
    // receiver exists in the scene.
    let hasShadowReceiver = this.battlefield.id !== 'rift';
    if (!hasShadowReceiver) {
      for (let i = 0; i < world.units.length; i++) {
        if (world.units[i].kind === 'dummy') {
          hasShadowReceiver = true;
          break;
        }
      }
    }
    this.renderer.shadowMap.enabled = hasShadowReceiver;
    this.sun.castShadow = hasShadowReceiver;
    this.rigPoseCulling.beginFrame(
      this.camera,
      hasShadowReceiver && this.sun.visible ? this.sun : undefined
    );
    const present = this.presentIds;
    present.clear();
    for (const u of world.units) {
      present.add(u.id);
      const expectedAsset = expectedModelAsset(u);
      let model = this.models.get(u.id);
      if (model && model.referenceAsset !== expectedAsset) {
        this.scene.remove(model.root);
        disposeModel(model);
        this.models.delete(u.id);
        this.healthBars.get(u.id)?.remove();
        this.healthBars.delete(u.id);
        model = undefined;
      }
      if (!model) {
        if (expectedAsset && !hasReferenceModel(expectedAsset)) {
          void ensureModelLoaded(expectedAsset).then(
            () => this.onAssetsReady?.(),
            () => {}
          );
          continue;
        }
        model = makeModel(u);
        if (u.structureTransform) {
          // Geometry already has centimeters baked in; preserve source rotation
          // and scale while converting the authored translation and Z direction.
          model.root.matrix.copy(structureModelMatrix(u.structureTransform));
          model.root.matrix.decompose(model.root.position, model.root.quaternion, model.root.scale);
          model.root.matrixAutoUpdate = false;
        }
        if (isStructureKind(u.kind) && this.battlefield.id === 'rift')
          this.applyRiftFog(model.root);
        this.models.set(u.id, model);
      }
      const deathDuration = model.actions?.death?.getClip().duration ?? 0.65;
      const deathAge =
        u.deadAt === null ? 0 : Math.max(0, (world.tick - u.deadAt + alpha - 1) / 60) + terminalAge;
      const knownDestroyed = world.knownStructureDestroyed(u);
      const visible = unitVisible(world, u);
      model.root.visible =
        knownDestroyed !== null ||
        (visible &&
          (isStructureKind(u.kind) || u.deadAt === null || deathAge < deathDuration + 0.2));
      if (!model.root.visible) {
        // Three propagates matrices through invisible children too. Retain the
        // rig in the model cache, outside the scene traversal until it is seen.
        if (model.root.parent === this.scene) this.scene.remove(model.root);
        let bar = this.healthBars.get(u.id);
        if (!bar && this.showHealthBars) bar = this.ensureBar(u);
        if (bar && !bar.hidden) bar.hidden = true;
        // The saved timeline supplies absolute pose/blend clocks on reveal.
        // Hidden actors cannot cast shadows or supply visible buff attachments.
        continue;
      }
      if (model.root.parent !== this.scene) this.scene.add(model.root);
      const x = lerp(u.previous.x, u.x, alpha),
        y = lerp(u.previous.y, u.y, alpha);
      this.barPoint.x = x;
      this.barPoint.y = y;
      if (!u.structureTransform) {
        model.root.position.set(x * SCALE, this.ground(this.barPoint), y * SCALE);
        model.root.rotation.y = u.kind === 'dummy' ? 0.3 : isStructureKind(u.kind) ? 0 : u.facing;
        model.root.rotation.z =
          u.deadAt === null || model.mixer
            ? 0
            : -Math.min((world.tick - u.deadAt) / 20, Math.PI / 2);
        if (isStructureKind(u.kind)) model.root.scale.z = -1;
      }
      const skipPose =
        (isStructureKind(u.kind) ||
          u.kind === 'melee' ||
          u.kind === 'caster' ||
          u.kind === 'siege' ||
          u.kind === 'super' ||
          u.kind === 'ward' ||
          (u.kind === 'monster' && u.monster.species !== 'baron')) &&
        !u.sunlight &&
        u.illumination.length === 0 &&
        this.rigPoseCulling.canSkip(model.root);
      this.rigPoseCulling.setSleeping(model.root, skipPose);
      if (isStructureKind(u.kind) && model.mixer && model.actions) {
        const destroyed = knownDestroyed ?? u.deadAt !== null;
        const deathTick = world.knownStructureDeathTick(u);
        const pose = structurePose(
          { destroyed, deathTick, idleStartTick: world.knownStructureIdleStartTick(u)! },
          structureAnimationProfile(u),
          world.tick,
          alpha,
          terminalAge
        );
        model.destructionTick = destroyed ? deathTick! : undefined;
        const changed = model.destroyed !== destroyed;
        if (changed) {
          for (const part of model.submeshes ?? [])
            part.visible = destroyed
              ? part.userData.destroyedVisible
              : !part.userData.initiallyHidden;
          model.destroyed = destroyed;
        }
        const action = model.actions[pose.clip];
        if (changed || model.actionName !== pose.clip) {
          model.mixer.stopAllAction();
          action.reset().play();
          model.actionName = pose.clip;
        }
        action.setLoop(pose.loop ? THREE.LoopRepeat : THREE.LoopOnce, pose.loop ? Infinity : 1);
        action.clampWhenFinished = !pose.loop;
        action.setEffectiveWeight(1);
        action.time = pose.time;
        action.paused = true;
        if (!skipPose) model.mixer.update(0);
      }
      if (u.kind === 'ward' && model.mixer && model.actions) {
        const age = Math.max(0, (world.tick + alpha - 1 - (u.deadAt ?? u.ward!.createdTick)) / 60);
        const role =
          u.deadAt !== null
            ? 'death'
            : age < WARD_SOURCE.clips.spawn.durationSeconds
              ? 'spawn'
              : 'idle';
        const selected = WARD_SOURCE.clips[role];
        const action = model.actions[selected.clip];
        if (model.actionName !== selected.clip) {
          model.mixer.stopAllAction();
          action.reset().play();
          model.actionName = selected.clip;
        }
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
        action.time = Math.min(selected.durationSeconds, age);
        action.paused = true;
        if (!skipPose) model.mixer.update(0);
      }
      if (
        !isStructureKind(u.kind) &&
        u.kind !== 'ward' &&
        model.mixer &&
        model.actions &&
        model.clipDurations
      ) {
        const champState = u.kind === 'champion' ? world.championStateOf(u) : undefined;
        const pose = mobilePose(
          u,
          champState,
          world.tick,
          alpha,
          model.clipDurations,
          terminalAge,
          undefined,
          this.poseScratch
        );
        for (const mesh of model.spawnSubmeshes ?? []) mesh.visible = pose.kind === 'spawn';
        if (!skipPose) {
          const endpoint =
            alpha === 1 && terminalAge === 0
              ? pose
              : mobilePose(
                  u,
                  champState,
                  world.tick,
                  1,
                  model.clipDurations,
                  0,
                  undefined,
                  this.endpointScratch
                );
          const timeline = advanceAnimationTimeline(
            u.animationTimeline,
            endpoint,
            world.tick,
            model.clipDurations
          );
          const at = world.tick - 1 + alpha + (pose.kind === 'death' ? terminalAge * 60 : 0);
          const layers = animationLayers(timeline, at, model.clipDurations);
          applyMobileAnimation(model.mixer, model.actions, pose, layers);
        }
        model.actionName = pose.clip;
        if (pose.kind === 'attack')
          model.animationAttackTick =
            u.champion === 'masteryi' && pose.clip === MASTER_YI_PASSIVE.defaultPoseClip
              ? champState?.doubleStrike?.strike?.startTick
              : u.attackCycle?.startTick;
      }

      this.barPoint.x = x;
      this.barPoint.y = y;
      this.updateBar(u, world, this.barPoint, visible, model);
    }
    for (const [id, model] of this.models)
      if (!present.has(id)) {
        this.scene.remove(model.root);
        disposeModel(model);
        this.models.delete(id);
        this.healthBars.get(id)?.remove();
        this.healthBars.delete(id);
      }
    if (!(skipPrefetch && world.matchMode === 'lanes' && world.tick === 0)) {
      this.syncProjectiles(world, alpha);
      this.syncFoxFires(world, alpha);
      this.syncSpiritBolts(world, alpha);
      this.syncEssences(world, alpha);
      this.luxVfx.update(world, alpha, this.camera, this.models, terminalAge);
      this.leonaDaybreak.update(world, alpha, this.camera, terminalAge);
      this.leonaEclipseSkins.update(world, alpha, terminalAge);
      this.leonaZenithSkins.update(world, alpha, terminalAge);
      this.leonaSolarSkins.update(world, alpha, terminalAge);
      this.leonaSolarProjections.update(world, alpha, terminalAge);
      this.leonaZenithTrails.update(world, alpha, terminalAge);
      this.leonaZenithSurfaces.update(world, alpha, this.camera, terminalAge);
      this.leonaSolarSurfaces.update(world, alpha, this.camera, terminalAge);
      this.leonaEclipseSurfaces.update(world, alpha, this.camera, terminalAge);
      this.sunlight.update(world, alpha, this.camera, this.models, terminalAge);
      this.wind.update(world);
      this.garenSpin.update(world, alpha, terminalAge);
      this.garenJustice.update(world, alpha, this.camera, this.models, terminalAge);
      this.garenPerseverance.update(world, alpha, terminalAge);
      this.garenCourage.update(world, alpha, this.camera, this.models, terminalAge);
    }
    this.riverShrines.update(world, this.groundFn);
    this.ownedCompanions.update(world, alpha, this.groundFn);
    if (!(skipPrefetch && world.matchMode === 'lanes' && world.tick === 0)) {
      this.oracleLens.update(world, alpha, this.groundFn, this.camera, terminalAge);
    }
    this.milestone6Visuals.update(world, alpha, this.groundFn);
    this.originalVisuals.update(world, alpha, this.groundFn);
    if (!(skipPrefetch && world.matchMode === 'lanes' && world.tick === 0)) {
      this.grompDeath.update(world, alpha, this.camera, this.models, terminalAge);
      this.grompAttack.update(world, alpha, this.camera, terminalAge);
      this.baronHits.update(world, alpha, this.camera, terminalAge);
      this.baronFlights.update(world, alpha, this.camera, terminalAge);
      this.garenDecisiveStrike.update(world, alpha, this.camera, this.models, terminalAge);
      this.garenBasicAttacks.update(world, alpha, this.camera, terminalAge);
      this.primaryTrails.update(world, alpha, this.camera, this.models, terminalAge);
      this.passiveTrails.update(world, alpha, this.camera, this.models, terminalAge);
      this.swordGlows.update(world, alpha, this.camera, this.models, terminalAge);
      this.primaryHits.update(world, alpha, this.camera, terminalAge);
      this.meditateDamage.update(world, alpha, this.camera, terminalAge);
      this.highlanderKills.update(world, alpha, this.camera, terminalAge);
      this.highlanderCasts.update(world, alpha, this.camera, terminalAge);
      this.alphaEnds.update(world, alpha, this.camera, terminalAge);
      this.alphaCasts.update(world, alpha, this.camera, terminalAge);
      this.ahriQCasts.update(world, alpha, this.camera, terminalAge);
      this.ahriQProjectiles.update(world, alpha, this.camera, terminalAge);
      this.ahriWParticles.update(world, alpha, this.camera, terminalAge);
      this.ahriEParticles.update(world, alpha, this.camera, terminalAge);
      this.ahriRParticles.update(world, alpha, this.camera, terminalAge);
      this.alphaContacts.update(world, alpha, this.camera, terminalAge);
      this.meditateCasts.update(world, alpha, this.camera, terminalAge);
      this.meditateBuffs.update(world, alpha, this.camera, terminalAge);
      this.dust.update(world, this.camera);
      this.smoke.update(world, this.camera);
      this.echoes.update(world);
      this.arrivals.update(world);
      this.arrivalGlows.update(world, this.camera);
      this.darkness.update(world, this.camera);
      this.radial.update(world, this.camera);
      this.sparkle.update(world, this.camera);
      this.snow.forEach((layer) => layer.update(world, this.camera));
      this.lingerAurora.update(world);
    }
    const selected = world.unit(this.selected ?? world.player.id);
    this.selection.visible = !!selected && world.alive(selected) && unitVisible(world, selected);
    if (selected) {
      this.selection.position.x = selected.x * SCALE;
      this.selection.position.z = selected.y * SCALE;
      this.selection.position.y = this.ground(selected) + 0.09;
      this.selection.scale.setScalar(isStructureKind(selected.kind) ? selected.radius / 47.5 : 1);
    }
    const hovered = this.hovered === null ? undefined : world.unit(this.hovered);
    this.hover.visible = !!hovered && world.alive(hovered) && unitVisible(world, hovered);
    if (hovered) {
      this.hover.position.x = hovered.x * SCALE;
      this.hover.position.z = hovered.y * SCALE;
      this.hover.position.y = this.ground(hovered) + 0.1;
    }
    this.range.visible = this.showAttackRange && this.rangeVisible && world.alive(world.hero);
    this.range.position.set(world.hero.x * SCALE, 0, world.hero.y * SCALE);
    if (this.range.visible) {
      const radius = world.attackRange(world.hero);
      // The terrain is immutable; only movement and effective range can change the vertices.
      if (
        !this.rangeGeometryAt ||
        this.rangeGeometryAt.x !== world.hero.x ||
        this.rangeGeometryAt.y !== world.hero.y ||
        this.rangeGeometryAt.radius !== radius
      ) {
        const positions = this.range.geometry.attributes.position;
        for (let i = 0; i < positions.count; i++) {
          const angle = (i / positions.count) * Math.PI * 2;
          const x = Math.cos(angle) * radius,
            y = Math.sin(angle) * radius;
          positions.setXYZ(
            i,
            x * SCALE,
            this.ground({ x: world.hero.x + x, y: world.hero.y + y }) + 0.09,
            y * SCALE
          );
        }
        positions.needsUpdate = true;
        this.range.geometry.computeBoundingSphere();
        this.rangeGeometryAt = { x: world.hero.x, y: world.hero.y, radius };
      }
    }
    if (world.tick < this.markerTick) {
      this.markerTick = -1000;
      this.lastMoveEvent = -1;
    }
    if (world.tick < this.lastFogTick) this.lastFogTick = -100;
    let move;
    for (let i = world.events.length - 1; i >= 0; i--)
      if (
        world.events[i].type === 'move' &&
        world.eventVisible(world.events[i]) &&
        isPlayerFeedback(world.events[i], world.player.id)
      ) {
        move = world.events[i];
        break;
      }
    if (move && move.id !== this.lastMoveEvent) {
      this.lastMoveEvent = move.id;
      this.markerTick = move.tick;
      this.moveMarker.position.set(move.x * SCALE, this.ground(move), move.y * SCALE);
    }
    this.moveMarker.visible = world.tick - this.markerTick < 30;
    this.moveMarker.scale.setScalar(
      this.reducedMotion ? 1.0 : 0.7 + ((world.tick - this.markerTick) / 30) * 0.6
    );
    this.onBeforeAim?.();
    this.updateAim(world);
    if (world.tick - this.lastFogTick >= 8) {
      this.updateFog(world);
      this.lastFogTick = world.tick;
    }
    // Cull off-screen particle surfaces first so sword instancing and scene-depth
    // passes skip off-screen spells, and share at most one full-scene depth capture per frame.
    this.particleBatcher.cullOffscreen(this.camera);
    try {
      this.swordGlows.prepareVisible(this.camera);
      this.mapTextureResidency?.beginFrame();
      this.smoke.prepareDepth(this.renderer, this.camera);
      this.prepareSoftParticleDepth();
      this.particleBatcher.prepareBatches(this.particleEarlyDistortion.hasDraws(this.camera));
      renderParticleColorPhase(
        this.renderer,
        this.scene,
        this.camera,
        this.particleEarlyDistortion
      );
      this.particleDistortion.render(this.renderer, this.camera);
    } finally {
      this.particleBatcher.restore();
    }
    this.mapTextureResidency?.endFrame();
    if (!skipPrefetch) this.mapTexturePrefetch?.update(this.renderer, this.camera);
  }
  private prepareSoftParticleDepth(): void {
    type SoftMesh = THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
    type SoftMap = ReadonlyMap<string, SoftMesh> | undefined;
    const m0 = this.leonaEclipseSurfaces.models;
    const m1 = this.leonaZenithSurfaces.models;
    const m2 = this.leonaSolarSurfaces.models;
    const m3a = this.ahriQProjectiles.surfaces?.models;
    const m3b = this.ahriQProjectiles.models;
    const m4a = this.ahriWParticles.surfaces?.models;
    const m4b = this.ahriWParticles.models;
    const m5a = this.ahriEParticles.surfaces?.models;
    const m5b = this.ahriEParticles.models;
    const m6a = this.ahriRParticles.surfaces?.models;
    const m6b = this.ahriRParticles.models;
    const m6c = this.ahriRParticles.buffSurfaces?.models;
    const m6d = this.ahriRParticles.buffModels;

    const anyPresent =
      (m0?.size ?? 0) |
      (m1?.size ?? 0) |
      (m2?.size ?? 0) |
      (m3a?.size ?? 0) |
      (m3b?.size ?? 0) |
      (m4a?.size ?? 0) |
      (m4b?.size ?? 0) |
      (m5a?.size ?? 0) |
      (m5b?.size ?? 0) |
      (m6a?.size ?? 0) |
      (m6b?.size ?? 0) |
      (m6c?.size ?? 0) |
      (m6d?.size ?? 0);
    if (!anyPresent && this.softDepthActiveMask === 0) return;

    let sharedDepth: THREE.Texture | null = null;
    let sharedWidth = 1;
    let sharedHeight = 1;
    const nearInv = 1 / this.camera.near;
    const farSpan = 1 / this.camera.far - nearInv;
    let nextActiveMask = 0;

    const process = (
      bit: number,
      run: () => void,
      a: SoftMap,
      b?: SoftMap,
      c?: SoftMap,
      d?: SoftMap
    ) => {
      let hasSoft = false;
      let needsCapture = false;
      let firstSoft: SoftMesh | undefined;
      const scan = (map: SoftMap) => {
        if (!map?.size) return;
        for (const m of map.values()) {
          const sd = m.material.uniforms.softDepth;
          if (!sd) continue;
          if (!firstSoft) firstSoft = m;
          hasSoft = true;
          if (
            !needsCapture &&
            (!sd.value ||
              (m.visible && (!m.frustumCulled || this.particleBatcher.intersectsMesh(m))))
          ) {
            needsCapture = true;
          }
        }
      };
      scan(a);
      if (b) scan(b);
      if (c) scan(c);
      if (d) scan(d);

      if (!hasSoft) {
        if (this.softDepthActiveMask & bit) run();
        return;
      }
      nextActiveMask |= bit;
      if (!needsCapture) return;
      if (!sharedDepth) {
        run();
        const sample = firstSoft!.material.uniforms;
        sharedDepth = sample.softDepth.value as THREE.Texture | null;
        sharedWidth = sample.softSize.value.x;
        sharedHeight = sample.softSize.value.y;
      } else {
        const apply = (map: SoftMap) => {
          if (!map?.size) return;
          for (const m of map.values()) {
            const u = m.material.uniforms;
            if (!u.softDepth) continue;
            u.softDepth.value = sharedDepth;
            u.softSize.value.set(sharedWidth, sharedHeight);
            u.depthConversion.value.set(nearInv, farSpan);
          }
        };
        apply(a);
        if (b) apply(b);
        if (c) apply(c);
        if (d) apply(d);
      }
    };

    if (m0?.size || this.softDepthActiveMask & 1)
      process(1, () => this.leonaEclipseSurfaces.prepareDepth(this.renderer, this.camera), m0);
    if (m1?.size || this.softDepthActiveMask & 2)
      process(2, () => this.leonaZenithSurfaces.prepareDepth(this.renderer, this.camera), m1);
    if (m2?.size || this.softDepthActiveMask & 4)
      process(4, () => this.leonaSolarSurfaces.prepareDepth(this.renderer, this.camera), m2);
    if (m3a?.size || m3b?.size || this.softDepthActiveMask & 8)
      process(8, () => this.ahriQProjectiles.prepareDepth(this.renderer, this.camera), m3a, m3b);
    if (m4a?.size || m4b?.size || this.softDepthActiveMask & 16)
      process(16, () => this.ahriWParticles.prepareDepth(this.renderer, this.camera), m4a, m4b);
    if (m5a?.size || m5b?.size || this.softDepthActiveMask & 32)
      process(32, () => this.ahriEParticles.prepareDepth(this.renderer, this.camera), m5a, m5b);
    if (m6a?.size || m6b?.size || m6c?.size || m6d?.size || this.softDepthActiveMask & 64)
      process(
        64,
        () => this.ahriRParticles.prepareDepth(this.renderer, this.camera),
        m6a,
        m6b,
        m6c,
        m6d
      );
    this.softDepthActiveMask = nextActiveMask;
  }
  private overheadLabelBounds(id: number) {
    const bar = this.healthBars.get(id);
    if (!bar || bar.hidden) return undefined;
    const label = bar.getBoundingClientRect();
    if (label.width <= 0 || label.height <= 0) return undefined;
    return { label, viewport: this.renderer.domElement.getBoundingClientRect() };
  }
  private championNameplate(u: Unit, world: World): string | null {
    if (this.nameplateMode === 'none') return null;
    if (this.nameplateMode === 'champion')
      return u.champion ? championProfile(u.champion).name : u.name;
    if (u.id === world.player.id) return 'You';
    const role = world.championState(u.id)?.role;
    return role ? `${u.team === world.hero.team ? 'Ally' : 'Opponent'} · ${ROLE_LABELS[role]}` : u.name;
  }
  private ensureBar(u: Unit): HTMLDivElement {
    const existing = this.healthBars.get(u.id);
    if (existing) return existing;
    const bar = document.createElement('div');
    bar.className = `unit-bar ${u.team} ${u.kind}${u.kind === 'monster' && (u.monster.species === 'wolf-mini' || u.monster.species === 'raptor-mini' || u.monster.species === 'krug-mini') ? ' small-monster' : ''}`;
    bar.dataset.unit = String(u.id);
    bar.innerHTML =
      '<div class="unit-name"></div><div class="unit-hp"><i></i><span class="unit-shield"></span></div><div class="unit-mana"><i></i></div><div class="unit-status"></div>';
    const name = bar.querySelector<HTMLElement>('.unit-name')!;
    name.textContent = u.name;
    this.bars.append(bar);
    this.healthBars.set(u.id, bar);
    this.barParts.set(bar, {
      name,
      health: bar.querySelector<HTMLElement>('.unit-hp i')!,
      shield: bar.querySelector<HTMLElement>('.unit-shield')!,
      mana: bar.querySelector<HTMLElement>('.unit-mana i')!,
      status: bar.querySelector<HTMLElement>('.unit-status')!,
      smallMonster: bar.classList.contains('small-monster'),
    });
    return bar;
  }
  private updateBar(
    u: Unit,
    world: World,
    p: Vec2,
    visible: boolean,
    model?: UnitModel
  ): void {
    let bar = this.healthBars.get(u.id);
    if (!this.showHealthBars) {
      if (bar && !bar.hidden) bar.hidden = true;
      return;
    }
    if (!bar) bar = this.ensureBar(u);
    const screen = this.barScreen;
    this.screenPointInto(
      u.structureTransform ? u : p,
      unitBarHeight(u, model ?? this.models.get(u.id)),
      screen
    );
    const hidden = !world.alive(u) || !visible || !screen.visible;
    if (bar.hidden !== hidden) bar.hidden = hidden;
    if (bar.hidden) return;
    const parts = this.barParts.get(bar)!;
    if (u.kind === 'champion') {
      const name = this.championNameplate(u, world);
      if (parts.name.hidden !== (name === null)) parts.name.hidden = name === null;
      if (name !== null && parts.name.textContent !== name) parts.name.textContent = name;
    }
    if (parts.smallMonster) {
      const showName = this.hovered === u.id || this.selected === u.id;
      if (parts.showName !== showName) {
        bar.classList.toggle('show-name', showName);
        parts.showName = showName;
      }
    }
    const shield = world.shieldAmount(u);
    const capacity = Math.max(u.maxHp, u.hp + shield);
    const capacityChanged = parts.capacity !== capacity;
    if (u.kind === 'champion' && capacityChanged) {
      // Health-based divisions; their pixel styling remains pending reference calibration.
      bar.style.setProperty('--health-hundred', `${10000 / Math.max(1, capacity)}%`);
      bar.style.setProperty('--health-thousand', `${100000 / Math.max(1, capacity)}%`);
      bar.dataset.maxHealth = String(capacity);
    }
    if (parts.x !== screen.x || parts.y !== screen.y) {
      bar.style.transform = `translate(${screen.x}px,${screen.y}px) translate(-50%,-100%)`;
      parts.x = screen.x;
      parts.y = screen.y;
    }
    if (parts.hp !== u.hp || capacityChanged) {
      const width = `${(u.hp / capacity) * 100}%`;
      parts.health.style.width = width;
      parts.shield.style.left = width;
      parts.hp = u.hp;
    }
    if (parts.shieldAmount !== shield || capacityChanged)
      parts.shield.style.width = `${(shield / capacity) * 100}%`;
    if (parts.shieldAmount !== shield) {
      const shieldHidden = shield === 0;
      if (parts.shield.hidden !== shieldHidden) parts.shield.hidden = shieldHidden;
      const shieldTitle = `${Math.ceil(shield)} shield`;
      if (parts.shield.title !== shieldTitle) parts.shield.title = shieldTitle;
      parts.shieldAmount = shield;
    }
    parts.capacity = capacity;
    if (parts.manaAmount !== u.mana || parts.maxMana !== u.maxMana) {
      parts.mana.style.width = `${(u.mana / (u.maxMana || 1)) * 100}%`;
      parts.manaAmount = u.mana;
      parts.maxMana = u.maxMana;
    }
    const protectedUnit = !world.vulnerable(u);
    if (parts.protectedUnit !== protectedUnit) {
      bar.classList.toggle('invulnerable', protectedUnit);
      parts.protectedUnit = protectedUnit;
    }
    const essenceStacks =
      u.champion === 'ahri' && u.team === world.hero.team
        ? (world.ahriCounters.find((c) => c.sourceId === u.id)?.stacks ?? 0)
        : 0;
    const showControl = u.kind !== 'champion' || this.showLossOfControlUi;
    const inStasis =
      showControl &&
      u.kind === 'champion' &&
      (world.championState(u.id)?.itemState?.stasisUntilTick ?? 0) > world.tick;
    const blackShielded = hasBlackShield(u, world.tick);
    const bleedStacks = u.hemorrhage && u.hemorrhage.endTick > world.tick ? u.hemorrhage.stacks : 0;
    const status =
      u.kind === 'ward' && wardDisabled(world, u)
        ? 'DISABLED'
        : inStasis
          ? 'STASIS'
          : protectedUnit && (this.hovered === u.id || this.selected === u.id)
            ? 'PROTECTED'
            : showControl && u.stunUntil > world.tick
              ? 'STUNNED'
              : showControl && u.charm && u.charm.endTick > world.tick
                ? 'CHARMED'
                : showControl && u.rootUntil > world.tick
                  ? 'ROOTED'
                  : showControl && u.silenceUntil > world.tick
                    ? 'SILENCED'
                    : blackShielded
                      ? 'BLACK SHIELD'
                      : showControl && world.slowFactor(u) < 1
                        ? u.cinderBurn
                          ? 'BURNING · SLOWED'
                          : 'SLOWED'
                        : u.cinderBurn
                          ? 'BURNING'
                          : bleedStacks > 0
                            ? `HEMORRHAGE ${bleedStacks}/5`
                            : u.illumination.some((mark) => mark.endTick > world.tick)
                              ? 'ILLUMINATED'
                              : essenceStacks
                                ? `ESSENCE ${essenceStacks}/9`
                                : '';
    if (parts.statusText !== status) {
      parts.status.textContent = status;
      parts.statusText = status;
    }
  }
  private syncFoxFires(world: World, alpha: number): void {
    if (
      (this.ahriWParticles.ready || world.ahriFoxFires.length === 0) &&
      this.foxFireModels.size === 0
    )
      return;
    const active = this.activeStringIds;
    active.clear();
    for (const cast of this.ahriWParticles.ready ? [] : world.ahriFoxFires)
      for (const fire of cast.fires) {
        if (fire.phase === 'spent') continue;
        const key = `${cast.id}:${fire.index}`;
        active.add(key);
        let model = this.foxFireModels.get(key);
        if (!model) {
          model = new THREE.Group();
          model.add(
            new THREE.Mesh(
              new THREE.SphereGeometry(0.09, 8, 6),
              new THREE.MeshBasicMaterial({ color: 0xdf9bff })
            )
          );
          this.scene.add(model);
          this.foxFireModels.set(key, model);
        }
        model.name = `Ahri W development ${fire.phase}`;
        this.barPoint.x = fire.previous.x + (fire.position.x - fire.previous.x) * alpha;
        this.barPoint.y = fire.previous.y + (fire.position.y - fire.previous.y) * alpha;
        model.position.set(
          this.barPoint.x * SCALE,
          this.ground(this.barPoint) + 0.9,
          this.barPoint.y * SCALE
        );
        model.visible =
          cast.team === world.hero.team || world.pointVisible(this.barPoint, world.hero.team);
      }
    for (const [key, model] of this.foxFireModels)
      if (!active.has(key)) {
        this.scene.remove(model);
        model.traverse((object) => {
          if (object instanceof THREE.Mesh) {
            object.geometry.dispose();
            (object.material as THREE.Material).dispose();
          }
        });
        this.foxFireModels.delete(key);
      }
  }
  private syncEssences(world: World, alpha: number): void {
    if (world.ahriEssences.length === 0 && this.essenceModels.size === 0) return;
    const active = this.activeNumberIds;
    active.clear();
    for (const fire of world.ahriEssences) {
      if (fire.stopTick !== null) continue;
      const key = fire.id;
      active.add(key);
      let model = this.essenceModels.get(key);
      if (!model) {
        model = new THREE.Group();
        model.add(
          new THREE.Mesh(
            new THREE.SphereGeometry(0.12, 10, 8),
            new THREE.MeshBasicMaterial({ color: fire.kind === 'champion' ? 0x8dffc2 : 0x6ce9c9 })
          )
        );
        this.scene.add(model);
        this.essenceModels.set(key, model);
      }
      model.name = `Ahri ${fire.kind} development Essence`;
      this.barPoint.x = fire.previous.x + (fire.position.x - fire.previous.x) * alpha;
      this.barPoint.y = fire.previous.y + (fire.position.y - fire.previous.y) * alpha;
      model.position.set(
        this.barPoint.x * SCALE,
        this.ground(this.barPoint) + 0.9,
        this.barPoint.y * SCALE
      );
      model.visible =
        fire.team === world.hero.team || world.pointVisible(this.barPoint, world.hero.team);
    }
    for (const [key, model] of this.essenceModels)
      if (!active.has(key)) {
        this.scene.remove(model);
        model.traverse((object) => {
          if (object instanceof THREE.Mesh) {
            object.geometry.dispose();
            (object.material as THREE.Material).dispose();
          }
        });
        this.essenceModels.delete(key);
      }
  }
  private syncSpiritBolts(world: World, alpha: number): void {
    if (
      (this.ahriRParticles.ready || world.ahriRushes.length === 0) &&
      this.spiritBoltModels.size === 0
    )
      return;
    const active = this.activeStringIds;
    active.clear();
    for (const cast of world.ahriRushes)
      for (const burst of cast.bursts)
        for (const fire of burst.bolts) {
          if (fire.stopTick !== null || this.ahriRParticles.ready) continue;
          const key = `${cast.id}:${burst.index}:${fire.index}`;
          active.add(key);
          let model = this.spiritBoltModels.get(key);
          if (!model) {
            model = new THREE.Group();
            model.add(
              new THREE.Mesh(
                new THREE.SphereGeometry(0.11, 10, 8),
                new THREE.MeshBasicMaterial({ color: 0x70dfff })
              )
            );
            this.scene.add(model);
            this.spiritBoltModels.set(key, model);
          }
          model.name = 'Ahri R development essence bolt';
          this.barPoint.x = fire.previous.x + (fire.position.x - fire.previous.x) * alpha;
          this.barPoint.y = fire.previous.y + (fire.position.y - fire.previous.y) * alpha;
          model.position.set(
            this.barPoint.x * SCALE,
            this.ground(this.barPoint) + 0.9,
            this.barPoint.y * SCALE
          );
          model.visible =
            cast.team === world.hero.team || world.pointVisible(this.barPoint, world.hero.team);
        }
    for (const [key, model] of this.spiritBoltModels)
      if (!active.has(key)) {
        this.scene.remove(model);
        model.traverse((object) => {
          if (object instanceof THREE.Mesh) {
            object.geometry.dispose();
            (object.material as THREE.Material).dispose();
          }
        });
        this.spiritBoltModels.delete(key);
      }
  }
  private syncProjectiles(world: World, alpha: number): void {
    if (
      world.projectiles.length === 0 &&
      (this.ahriQProjectiles.ready || world.ahriOrbs.length === 0) &&
      this.projectileModels.size === 0
    )
      return;
    const active = this.activeNumberIds;
    active.clear();
    for (const p of world.projectiles) {
      // The rig increment does not borrow a generic arrow for Leona's unimported E effect.
      if (p.type === 'zenith') continue;
      if (p.type === 'charm' && this.ahriEParticles.ready) continue;
      if (p.type === 'attack' && world.unit(p.source)?.champion === 'lux') continue;
      if (p.type === 'attack' && world.grompAttackVisuals.some((v) => v.id === p.id)) continue;
      if (
        p.type === 'attack' &&
        this.baronFlights.loaded &&
        world.baronAttackVisuals.some((v) => v.id === p.id)
      )
        continue;
      active.add(p.id);
      let model = this.projectileModels.get(p.id);
      if (!model) {
        if (p.type === 'charm') {
          model = new THREE.Group();
          model.name = 'Ahri provisional Charm';
          model.add(
            new THREE.Mesh(
              new THREE.SphereGeometry(0.14, 12, 8),
              new THREE.MeshBasicMaterial({ color: 0xff78c7 })
            )
          );
        } else if (p.type === 'hawkshot') model = createHawkshot();
        else if (p.type === 'attack' && world.unit(p.source)?.champion === 'ashe')
          model = createAsheAttackArrow(p.empowered ?? false);
        else if (p.type === 'attack' && world.unit(p.source)?.champion === 'ahri') {
          // Explicit development marker until Ahri's source attack effect is imported.
          model = new THREE.Group();
          model.name = 'Ahri provisional basic attack';
          model.add(
            new THREE.Mesh(
              new THREE.SphereGeometry(0.085, 8, 6),
              new THREE.MeshBasicMaterial({ color: 0x8edaff })
            )
          );
        } else if (p.type === 'attack' && world.unit(p.source)?.monster?.species === 'baron') {
          // Private encounter loading fallback until the source missile renderer is ready.
          model = new THREE.Group();
          model.name = 'Baron provisional attack marker';
          model.add(
            new THREE.Mesh(
              new THREE.SphereGeometry(0.12, 10, 8),
              new THREE.MeshBasicMaterial({ color: 0xd7c0ff })
            )
          );
        } else {
          model = new THREE.Group();
          const color = p.type === 'prismatic' ? 0xffedb3 : p.team === 'blue' ? 0x9aefff : 0xff818d;
          const material = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95 });
          const tip = new THREE.Mesh(
            new THREE.ConeGeometry(
              p.type === 'ultimate' ? 0.3 : 0.07,
              p.type === 'ultimate' ? 1.25 : 0.32,
              4
            ),
            material
          );
          tip.rotation.x = Math.PI / 2;
          model.add(tip);
          const trail = new THREE.Mesh(
            new THREE.CylinderGeometry(
              0.02,
              p.type === 'ultimate' ? 0.12 : 0.035,
              p.type === 'ultimate' ? 2.5 : 0.85,
              4
            ),
            material
          );
          trail.rotation.x = Math.PI / 2;
          trail.position.z = -0.55;
          model.add(trail);
        }
        this.scene.add(model);
        this.projectileModels.set(p.id, model);
      }
      model.visible = world.projectileVisible(p);
      if (p.type === 'attack')
        animateAsheAttackArrow(
          model,
          Math.max(0, (world.tick - 1 + alpha - (p.launchTick ?? world.tick)) / TICK_RATE)
        );
      if (p.type === 'hawkshot') animateHawkshot(model, world.time - p.launchTick! / 60);
      const flight = flurryFlight(p, p.target === null ? undefined : world.unit(p.target), alpha);
      model.position.set(
        flight.x * SCALE,
        this.ground(flight) + (p.type === 'hawkshot' ? 1.8 : p.type === 'ultimate' ? 1.2 : 0.9),
        flight.y * SCALE
      );
      model.rotation.y = flight.facing;
    }
    for (const orb of world.ahriOrbs) {
      if (this.ahriQProjectiles.ready) continue;
      active.add(orb.id);
      let model = this.projectileModels.get(orb.id);
      if (!model) {
        model = new THREE.Group();
        model.name = 'Ahri Q development orb';
        model.add(
          new THREE.Mesh(
            new THREE.SphereGeometry(0.16, 12, 8),
            new THREE.MeshBasicMaterial({ color: 0x8edaff })
          )
        );
        this.scene.add(model);
        this.projectileModels.set(orb.id, model);
      }
      const point = {
        x: orb.previous.x + (orb.position.x - orb.previous.x) * alpha,
        y: orb.previous.y + (orb.position.y - orb.previous.y) * alpha,
      };
      model.position.set(point.x * SCALE, this.ground(point) + 0.9, point.y * SCALE);
      model.visible = orb.team === world.hero.team || world.pointVisible(point, world.hero.team);
    }
    for (const [id, model] of this.projectileModels)
      if (!active.has(id)) {
        this.scene.remove(model);
        if (disposeAsheAttackArrow(model) || disposeHawkshot(model)) {
          this.projectileModels.delete(id);
          continue;
        }
        model.traverse((o) => {
          if (o instanceof THREE.Mesh) {
            o.geometry.dispose();
            (o.material as THREE.Material).dispose();
          }
        });
        this.projectileModels.delete(id);
      }
  }
  private updateAim(world: World): void {
    this.aim.visible = !!this.aimMode && !!this.aimPoint;
    if (!this.aimMode || !this.aimPoint) return;
    const wardLike =
      this.aimMode === 'ward' || this.aimMode === 'farsight' || this.aimMode === 'control-ward';
    this.wardSightLine.visible = wardLike;
    const hero = world.hero,
      dir = Math.atan2(this.aimPoint.y - hero.y, this.aimPoint.x - hero.x);
    this.solarCenterLine.visible = hero.champion === 'leona' && this.aimMode === 'r';
    const positions = this.aimLine.geometry.attributes.position as THREE.BufferAttribute;
    positions.setXYZ(0, 0, 0.1, 0);
    if (wardLike) {
      const preview = world.battlefield.reachable(
        this.aimPoint,
        WARD_SOURCE.pathfindingRadius,
        world.hero.team
      );
      const sightRadius =
        this.aimMode === 'farsight'
          ? FARSIGHT_POLICY.sightRadius
          : this.aimMode === 'control-ward'
            ? CONTROL_WARD_POLICY.sightRadius
            : WARD_SOURCE.sightRadius;
      const sightPositions = this.wardSightLine.geometry.attributes
        .position as THREE.BufferAttribute;
      for (let i = 0; i <= 32; i++) {
        const angle = (i * Math.PI * 2) / 32;
        const x = preview.x + Math.cos(angle) * sightRadius;
        const y = preview.y + Math.sin(angle) * sightRadius;
        sightPositions.setXYZ(
          i,
          (x - hero.x) * SCALE,
          this.ground({ x, y }) + 0.11,
          (y - hero.y) * SCALE
        );
      }
      sightPositions.needsUpdate = true;
    }
    const smite = isSummonerSlot(this.aimMode) && world.summonerSpell(this.aimMode) === 'smite';
    const yiQ = hero.champion === 'masteryi' && this.aimMode === 'q';
    const dariusR = hero.champion === 'darius' && this.aimMode === 'r';
    const viR = hero.champion === 'vi' && this.aimMode === 'r';
    const morganaE = hero.champion === 'morgana' && this.aimMode === 'e';
    const ezrealE = hero.champion === 'ezreal' && this.aimMode === 'e';
    const missileRadius = this.lineMissileDisplay
      ? undefined
      : lineMissileRadius(hero.champion, this.aimMode);
    if (
      wardLike ||
      smite ||
      yiQ ||
      dariusR ||
      viR ||
      morganaE ||
      ezrealE ||
      missileRadius !== undefined ||
      (hero.champion === 'garen' && this.aimMode === 'r')
    ) {
      const radius =
        this.aimMode === 'farsight'
          ? FARSIGHT_POLICY.range
          : this.aimMode === 'control-ward'
            ? CONTROL_WARD_POLICY.range
            : this.aimMode === 'ward'
              ? WARD_SOURCE.range
              : smite
                ? SUMMONER_SMITE.range + hero.radius
                : yiQ
                  ? world.abilitySpec('q').range
                  : dariusR
                    ? DARIUS_KIT.r.range
                    : viR
                      ? VI_KIT.r.range
                      : morganaE
                        ? MORGANA_KIT.e.range
                        : ezrealE
                          ? EZREAL_KIT.e.blinkRange
                          : (missileRadius ?? GAREN_R.castRange);
      for (let i = 0; i <= 32; i++) {
        const angle = (i / 32) * Math.PI * 2;
        positions.setXYZ(
          i,
          Math.cos(angle) * radius * SCALE,
          0.1,
          Math.sin(angle) * radius * SCALE
        );
      }
      this.aimLine.geometry.setDrawRange(0, 33);
    } else if (
      isOriginalChampion(hero.champion) &&
      (this.aimMode === 'q' || this.aimMode === 'w' || this.aimMode === 'e' || this.aimMode === 'r')
    ) {
      const spell = ORIGINAL_LINEUP[hero.champion].spells[this.aimMode];
      const point = originalCastGeometry(spell, hero, this.aimPoint);
      const { outline, inner } = originalAimOutline(spell, hero, point);
      for (const [i, p] of outline.entries())
        positions.setXYZ(i, (p.x - hero.x) * SCALE, this.ground(p) + 0.12, (p.y - hero.y) * SCALE);
      this.aimLine.geometry.setDrawRange(0, outline.length);
      this.solarCenterLine.visible = inner.length > 0;
      const center = this.solarCenterLine.geometry.getAttribute('position');
      for (const [i, p] of inner.entries())
        center.setXYZ(i, (p.x - hero.x) * SCALE, this.ground(p) + 0.12, (p.y - hero.y) * SCALE);
      this.solarCenterLine.geometry.setDrawRange(0, inner.length);
      center.needsUpdate = true;
    } else if (hero.champion === 'morgana' && this.aimMode === 'w') {
      const length = Math.min(
        MORGANA_KIT.w.range,
        Math.hypot(this.aimPoint.x - hero.x, this.aimPoint.y - hero.y)
      );
      for (let i = 0; i <= 32; i++) {
        const angle = (i / 32) * Math.PI * 2;
        positions.setXYZ(
          i,
          (Math.cos(dir) * length + Math.cos(angle) * MORGANA_KIT.w.radius) * SCALE,
          0.1,
          (Math.sin(dir) * length + Math.sin(angle) * MORGANA_KIT.w.radius) * SCALE
        );
      }
      this.aimLine.geometry.setDrawRange(0, 33);
    } else if (
      hero.champion === 'ahri' &&
      (this.aimMode === 'q' || this.aimMode === 'e' || this.aimMode === 'r')
    ) {
      const shape = ahriAimGeometry(
        this.aimMode,
        hero,
        this.aimPoint,
        this.aimMode === 'r' ? spiritRushDestination(world, hero, this.aimPoint) : null,
        hero.radius
      );
      for (const [i, p] of shape.entries())
        positions.setXYZ(i, (p.x - hero.x) * SCALE, 0.1, (p.y - hero.y) * SCALE);
      this.aimLine.geometry.setDrawRange(0, shape.length);
    } else if (hero.champion === 'leona' && (this.aimMode === 'e' || this.aimMode === 'r')) {
      const shape = leonaAimGeometry(this.aimMode, hero, this.aimPoint);
      for (const [i, p] of shape.outline.entries())
        positions.setXYZ(i, (p.x - hero.x) * SCALE, 0.1, (p.y - hero.y) * SCALE);
      this.aimLine.geometry.setDrawRange(0, shape.outline.length);
      if (shape.center.length) {
        const inner = this.solarCenterLine.geometry.attributes.position as THREE.BufferAttribute;
        for (const [i, p] of shape.center.entries())
          inner.setXYZ(i, (p.x - hero.x) * SCALE, this.ground(p) + 0.11, (p.y - hero.y) * SCALE);
        this.solarCenterLine.geometry.setDrawRange(0, shape.center.length);
        inner.needsUpdate = true;
      }
    } else if (hero.champion === 'lux' && ['q', 'w', 'e', 'r'].includes(this.aimMode)) {
      if (this.aimMode === 'e') {
        const length = Math.min(
          LUX_E_SOURCE.castRange,
          Math.hypot(this.aimPoint.x - hero.x, this.aimPoint.y - hero.y)
        );
        for (let i = 0; i <= 32; i++) {
          const angle = (i / 32) * Math.PI * 2;
          positions.setXYZ(
            i,
            (Math.cos(dir) * length + Math.cos(angle) * LUX_E_POLICY.radius) * SCALE,
            0.1,
            (Math.sin(dir) * length + Math.sin(angle) * LUX_E_POLICY.radius) * SCALE
          );
        }
        this.aimLine.geometry.setDrawRange(0, 33);
      } else {
        const spell = this.aimMode === 'q' ? LUX_BINDING : this.aimMode === 'w' ? LUX_W : LUX_R;
        const width = 'radius' in spell ? spell.radius : spell.halfWidth;
        for (const [index, [along, across]] of [
          [0, -width],
          [spell.range, -width],
          [spell.range, width],
          [0, width],
          [0, -width],
        ].entries()) {
          positions.setXYZ(
            index,
            (Math.cos(dir) * along - Math.sin(dir) * across) * SCALE,
            0.1,
            (Math.sin(dir) * along + Math.cos(dir) * across) * SCALE
          );
        }
        this.aimLine.geometry.setDrawRange(0, 5);
      }
    } else if (this.aimMode === 'w') {
      for (let i = 0; i <= 32; i++) {
        const a = dir - 0.4 + (i / 32) * 0.8;
        positions.setXYZ(i + 1, Math.cos(a) * 12, 0.1, Math.sin(a) * 12);
      }
      positions.setXYZ(34, 0, 0.1, 0);
      this.aimLine.geometry.setDrawRange(0, 35);
    } else {
      const length = this.aimMode === 'd' ? 4 : this.aimMode === 'r' ? 24 : 12;
      positions.setXYZ(1, Math.cos(dir) * length, 0.1, Math.sin(dir) * length);
      this.aimLine.geometry.setDrawRange(0, 2);
    }
    for (let i = 0; i < this.aimLine.geometry.drawRange.count; i++) {
      positions.setY(
        i,
        this.ground({
          x: hero.x + positions.getX(i) / SCALE,
          y: hero.y + positions.getZ(i) / SCALE,
        }) + 0.1
      );
    }
    positions.needsUpdate = true;
    this.aim.position.set(hero.x * SCALE, 0, hero.y * SCALE);
  }
  private updateFog(world: World): void {
    // Presentation samples the authoritative query; it never supplies gameplay visibility.
    const pixels = this.fogPixels.data,
      size = this.fogPixels.width;
    this.fogSampler ??= new FogSampler(size, this.battlefield.half * 2);
    const mask = this.fogSampler.sample(
      world.visionSources(),
      this.battlefield.lineOfSight,
      this.battlefield.visibilityRevision
    );
    if (!this.fogSampler.changed) return;
    const u32 = this.fogPixelsU32;
    if (u32) {
      for (let i = 0; i < mask.length; i++) u32[i] = mask[i] ? 0x00121105 : 0xba121105;
    } else {
      for (let i = 0; i < mask.length; i++) pixels[(i << 2) + 3] = mask[i] ? 0 : 186;
    }
    this.fogMaskCtx.putImageData(this.fogPixels, 0, 0);
    const context = this.fogCanvasCtx;
    context.clearRect(0, 0, 256, 256);
    context.filter = 'blur(1px)';
    context.drawImage(this.fogMask, 0, 0, 256, 256);
    context.filter = 'none';
    this.fogTexture.needsUpdate = true;
  }

  /** Dispose all context-owned render targets and clear stale soft-depth bindings on WebGL loss. */
  disposeContextResources(): void {
    this.mapGeometryBacking?.markContextLost();
    this.mapTextureBackingReset?.();
    this.mapTextureResidency?.contextRestored();
    this.softDepthActiveMask = 0;
    this.fogTexture.needsUpdate = true;
    this.smoke.depth.dispose();
    this.leonaEclipseSurfaces.disposeDepth();
    this.leonaZenithSurfaces.disposeDepth();
    this.leonaSolarSurfaces.disposeDepth();
    this.ahriQProjectiles.surfaces?.depth.dispose();
    this.ahriWParticles.surfaces?.depth.dispose();
    this.ahriEParticles.surfaces?.depth.dispose();
    this.ahriRParticles.surfaces?.depth.dispose();
    this.ahriRParticles.buffSurfaces?.depth.dispose();
    this.particleDistortion.dispose();
    this.particleEarlyDistortion.dispose();
    const softMaps: ReadonlyArray<
      ReadonlyMap<string, THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>> | undefined
    > = [
      this.leonaEclipseSurfaces.models,
      this.leonaZenithSurfaces.models,
      this.leonaSolarSurfaces.models,
      this.ahriQProjectiles.surfaces?.models,
      this.ahriQProjectiles.models,
      this.ahriWParticles.surfaces?.models,
      this.ahriWParticles.models,
      this.ahriEParticles.surfaces?.models,
      this.ahriEParticles.models,
      this.ahriRParticles.surfaces?.models,
      this.ahriRParticles.models,
      this.ahriRParticles.buffSurfaces?.models,
      this.ahriRParticles.buffModels,
    ];
    for (const map of softMaps) {
      if (!map) continue;
      for (const mesh of map.values()) {
        if (mesh.material.uniforms.softDepth) mesh.material.uniforms.softDepth.value = null;
      }
    }
  }

  /** Release per-world dynamic models and labels while keeping environment and reference rigs ready. */
  resetWorldState(): void {
    this.particleBatcher.dispose();
    for (const [, model] of this.models) {
      this.scene.remove(model.root);
      disposeModel(model);
    }
    this.models.clear();
    for (const bar of this.healthBars.values()) bar.remove();
    this.healthBars.clear();
    for (const [, model] of this.projectileModels) {
      this.scene.remove(model);
      if (!disposeAsheAttackArrow(model) && !disposeHawkshot(model)) {
        model.traverse((object) => {
          if (object instanceof THREE.Mesh) {
            object.geometry.dispose();
            (object.material as THREE.Material).dispose();
          }
        });
      }
    }
    this.projectileModels.clear();
    for (const groupMap of [this.foxFireModels, this.spiritBoltModels, this.essenceModels]) {
      for (const model of groupMap.values()) {
        this.scene.remove(model);
        model.traverse((object) => {
          if (object instanceof THREE.Mesh) {
            object.geometry.dispose();
            (object.material as THREE.Material).dispose();
          }
        });
      }
      groupMap.clear();
    }
    this.lastMoveEvent = -1;
    this.markerTick = -1000;
    this.lastFogTick = -100;
    this.terminalWorld = undefined;
    this.rangeGeometryAt = undefined;
    this.selected = null;
    this.hovered = null;
  }

  /** Full teardown for sequential-session verification without GPU or DOM leaks. */
  dispose(): void {
    this.renderer.setAnimationLoop(null);
    this.resetWorldState();
    this.disposeContextResources();
    this.particleBatcher.dispose();
    this.leonaEclipseSurfaces.dispose();
    this.leonaZenithSkins.dispose();
    this.leonaZenithSurfaces.dispose();
    this.leonaZenithTrails.dispose();
    this.leonaSolarProjections.dispose();
    this.leonaSolarSkins.dispose();
    this.leonaSolarSurfaces.dispose();
    this.ahriQCasts.dispose();
    this.ahriQProjectiles.dispose();
    this.ahriWParticles.dispose();
    this.ahriEParticles.dispose();
    this.ahriRParticles.dispose();
    this.baronFlights.dispose();
    this.baronHits.dispose();
    this.milestone6Visuals.dispose();
    this.originalVisuals.dispose();
    this.mapTexture.dispose();
    this.fogTexture.dispose();
    const seenTextures = new Set<THREE.Texture>();
    this.scene.traverse((object) => {
      if (object instanceof THREE.Mesh || object instanceof THREE.Line) {
        object.geometry.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of materials) {
          const basic = material as THREE.MeshBasicMaterial;
          if (basic.map && !seenTextures.has(basic.map)) {
            seenTextures.add(basic.map);
            basic.map.dispose();
          }
          material.dispose();
        }
      }
    });
    this.scene.clear();
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.bars.remove();
  }
}
