/** Persistent browser-only player controls, keybindings, and accessibility preferences.
 * Never enters match snapshots, replay streams, or the simulation ruleset fingerprint. */

import { PLAYABLE_CHAMPIONS } from '../content/champion-profiles';
import type { Ability, ChampionIdentity } from '../simulation/types';

export type CastMode = 'quick-indicator' | 'quick' | 'normal';
export type AttackMoveMode = 'click' | 'quick';
export type TargetChampionsOnlyMode = 'hold' | 'toggle';
export type ColorVisionMode =
  'default' | 'deuteranopia' | 'protanopia' | 'tritanopia' | 'high-contrast';

export const RENDER_SCALES = [50, 70, 85, 100] as const;
export const RENDER_MODES = ['auto', ...RENDER_SCALES] as const;
export type RenderScale = (typeof RENDER_SCALES)[number];

export const HUD_SCALE_OPTIONS = [0.75, 0.85, 1, 1.15, 1.25] as const;
export const HUD_SCALES = HUD_SCALE_OPTIONS;
export type HudScale = (typeof HUD_SCALE_OPTIONS)[number];

export const TEXT_SCALE_OPTIONS = [0.9, 1, 1.1, 1.25] as const;
export const TEXT_SCALES = TEXT_SCALE_OPTIONS;
export type TextScale = (typeof TEXT_SCALE_OPTIONS)[number];

export const INTERFACE_SCALE_PERCENT = { min: 75, max: 125, step: 5 } as const;
export type ShopQuickbuyPanel = 'consumables' | 'boots' | 'inventory';
export type ShopCatalogTab = 'recommended' | 'all' | 'sets';

export const CAST_MODES: readonly CastMode[] = ['quick-indicator', 'quick', 'normal'];
export const ABILITY_COOLDOWN_DISPLAYS = ['none', 'seconds', 'minutes-seconds', 'minutes'] as const;
export type AbilityCooldownDisplay = (typeof ABILITY_COOLDOWN_DISPLAYS)[number];
export const ABILITY_COOLDOWN_DISPLAY_LABELS: Record<AbilityCooldownDisplay, string> = {
  none: 'None',
  seconds: 'Seconds',
  'minutes-seconds': 'Minutes + Seconds',
  minutes: 'Minutes',
};
export const NAMEPLATE_MODES = ['none', 'summoner', 'champion'] as const;
export type NameplateMode = (typeof NAMEPLATE_MODES)[number];
export const NAMEPLATE_MODE_LABELS: Record<NameplateMode, string> = {
  none: 'None',
  summoner: 'Summoner Name',
  champion: 'Champion Name',
};
export const DEFAULT_CAMERA_MODES = ['free', 'locked'] as const;
type DefaultCameraMode = (typeof DEFAULT_CAMERA_MODES)[number];
export const CAMERA_LOCK_MODES = ['per-side', 'fixed', 'semi-locked'] as const;
export type CameraLockMode = (typeof CAMERA_LOCK_MODES)[number];
export const CAMERA_LOCK_MODE_LABELS: Record<CameraLockMode, string> = {
  'per-side': 'Per-Side Offset',
  fixed: 'Fixed Offset',
  'semi-locked': 'Semi-Locked',
};
export const SPELL_CAST_SLOTS: readonly Ability[] = ['q', 'w', 'e', 'r', 'd', 'f'];
export const ITEM_HOTKEY_SLOTS = ['item0', 'item1', 'item2', 'item3', 'item4', 'item5'] as const;
export const CAMERA_PAN_ACTIONS = ['cameraUp', 'cameraLeft', 'cameraDown', 'cameraRight'] as const;
export type CameraPanAction = (typeof CAMERA_PAN_ACTIONS)[number];
export const ITEM_CAST_SLOTS = [...ITEM_HOTKEY_SLOTS, 'item6'] as const;
export const BONUS_ITEM_KEY = '8';
export const DEDICATED_POINT_CAST_SLOTS = ['trinket', ...ITEM_HOTKEY_SLOTS] as const;
export const DEDICATED_CAST_SLOTS = [...SPELL_CAST_SLOTS, ...DEDICATED_POINT_CAST_SLOTS] as const;
export const POINT_CAST_SLOTS = [...DEDICATED_POINT_CAST_SLOTS, 'item6'] as const;
export type PointCastSlot = (typeof POINT_CAST_SLOTS)[number];
type CastSlot = (typeof DEDICATED_CAST_SLOTS)[number];
export const ATTACK_MOVE_MODES: readonly AttackMoveMode[] = ['click', 'quick'];
export const TARGET_CHAMPIONS_ONLY_MODES: readonly TargetChampionsOnlyMode[] = ['hold', 'toggle'];
export const COLOR_VISION_MODES: readonly ColorVisionMode[] = [
  'default',
  'deuteranopia',
  'protanopia',
  'tritanopia',
  'high-contrast',
];
export const COLOR_VISION_LABELS: Readonly<Record<ColorVisionMode, string>> = {
  default: 'Default',
  deuteranopia: 'Deuteranopia',
  protanopia: 'Protanopia',
  tritanopia: 'Tritanopia',
  'high-contrast': 'High contrast',
};

export type RebindableAction =
  | 'q'
  | 'w'
  | 'e'
  | 'r'
  | 'd'
  | 'f'
  | 'trinket'
  | (typeof ITEM_HOTKEY_SLOTS)[number]
  | 'attackMove'
  | 'stop'
  | 'recall'
  | 'shop'
  | 'cameraLock'
  | 'recenter'
  | CameraPanAction
  | 'targetChampionsOnly'
  | 'help';

export type Keybindings = Record<RebindableAction, string>;
type SlotCastModes = Partial<Record<Ability | PointCastSlot, CastMode>>;

export interface CastKey<Slot extends CastSlot = CastSlot> {
  slot: Slot;
  mode: CastMode;
  key: string;
}

export interface ChampionControlOverrides {
  keybindings: Partial<Keybindings>;
  castMode?: CastMode;
  castModeOverrides: SlotCastModes;
  castHeldOnNextInput?: boolean;
}

export interface PlayerSettings {
  castMode: CastMode;
  castModeOverrides: SlotCastModes;
  dedicatedCastKeys: CastKey[];
  castHeldOnNextInput: boolean;
  championControls: Partial<Record<ChampionIdentity, ChampionControlOverrides>>;
  attackMoveMode: AttackMoveMode;
  attackMoveOnCursor: boolean;
  allowMinimapMovement: boolean;
  showAttackRange: boolean;
  showMinimapOnLeft: boolean;
  showNeutralCamps: boolean;
  enableAllCampTimers: boolean;
  showTeamFramesOnLeft: boolean;
  mirrorScoreboardLayout: boolean;
  defaultCameraMode: DefaultCameraMode;
  cameraLockMode: CameraLockMode;
  mouseCameraSpeed: number;
  keyboardCameraSpeed: number;
  smoothCamera: boolean;
  mouseButtonDragScroll: boolean;
  moveCameraOnRevive: boolean;
  zoomCameraOnWheel: boolean;
  disableHudSpellClick: boolean;
  enableItemComponentPurchasing: boolean;
  showSpellCosts: boolean;
  lineMissileDisplay: boolean;
  showSpellRecommendation: boolean;
  abilityCooldownDisplay: AbilityCooldownDisplay;
  showHealthBars: boolean;
  nameplateMode: NameplateMode;
  showLossOfControlUi: boolean;
  hudAnimations: boolean;
  screenFlashOnDamage: boolean;
  screenFlashOnLossOfControl: boolean;
  showFpsDisplay: boolean;
  showTargetFrameOnAttack: boolean;
  targetChampionsOnlyMode: TargetChampionsOnlyMode;
  selfCastModifier: boolean;
  keybindings: Keybindings;
  renderScale: RenderScale | 'auto';
  hudScale: HudScale;
  minimapScale: number;
  shopScale: number;
  shopQuickbuyPins: Record<ShopQuickbuyPanel, boolean>;
  shopCatalogTab: ShopCatalogTab;
  textScale: TextScale;
  colorVision: ColorVisionMode;
  reducedMotion: boolean;
}

export function spellCastMode(settings: PlayerSettings, ability: Ability): CastMode {
  return settings.castModeOverrides[ability] ?? settings.castMode;
}

export function pointCastMode(settings: PlayerSettings, slot: PointCastSlot): CastMode {
  return settings.castModeOverrides[slot] ?? 'quick-indicator';
}

export const REBINDABLE_ACTIONS: readonly RebindableAction[] = [
  'q',
  'w',
  'e',
  'r',
  'd',
  'f',
  'trinket',
  ...ITEM_HOTKEY_SLOTS,
  'attackMove',
  'stop',
  'recall',
  'shop',
  'cameraLock',
  'recenter',
  ...CAMERA_PAN_ACTIONS,
  'targetChampionsOnly',
  'help',
];

export const DEFAULT_KEYBINDINGS: Readonly<Keybindings> = {
  q: 'q',
  w: 'w',
  e: 'e',
  r: 'r',
  d: 'd',
  f: 'f',
  trinket: '4',
  item0: '1',
  item1: '2',
  item2: '3',
  item3: '5',
  item4: '6',
  item5: '7',
  attackMove: 'a',
  stop: 's',
  recall: 'b',
  shop: 'p',
  cameraLock: 'y',
  recenter: ' ',
  cameraUp: 'arrowup',
  cameraLeft: 'arrowleft',
  cameraDown: 'arrowdown',
  cameraRight: 'arrowright',
  targetChampionsOnly: '`',
  help: 'h',
};

export const REBINDABLE_ACTION_LABELS: Readonly<Record<RebindableAction, string>> = {
  q: 'Ability Q',
  w: 'Ability W',
  e: 'Ability E',
  r: 'Ultimate R',
  d: 'Summoner D',
  f: 'Summoner F',
  trinket: 'Trinket ward',
  item0: 'Item slot 1',
  item1: 'Item slot 2',
  item2: 'Item slot 3',
  item3: 'Item slot 4',
  item4: 'Item slot 5',
  item5: 'Item slot 6',
  attackMove: 'Attack-move',
  stop: 'Stop / Hold',
  recall: 'Recall',
  shop: 'Item shop',
  cameraLock: 'Toggle camera lock',
  recenter: 'Center camera',
  cameraUp: 'Scroll camera up',
  cameraLeft: 'Scroll camera left',
  cameraDown: 'Scroll camera down',
  cameraRight: 'Scroll camera right',
  targetChampionsOnly: 'Target champions only',
  help: 'Controls help',
};

export const PLAYER_SETTINGS_STORAGE_KEY = 'rift.player-settings.v1';

const RESERVED_KEYS = new Set([
  'escape',
  'tab',
  'f1',
  'f2',
  'f3',
  'f4',
  'f5',
  'control',
  'shift',
  'alt',
  'meta',
  'enter',
  'backspace',
  'capslock',
]);
const ARROW_KEYS = new Set(CAMERA_PAN_ACTIONS.map((action) => DEFAULT_KEYBINDINGS[action]));

export function prefersReducedMotionSystem(): boolean {
  try {
    return (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  } catch {
    return false;
  }
}

export function defaultPlayerSettings(
  reducedMotion = prefersReducedMotionSystem()
): PlayerSettings {
  return {
    castMode: 'quick-indicator',
    castModeOverrides: {},
    dedicatedCastKeys: [],
    castHeldOnNextInput: false,
    championControls: {},
    attackMoveMode: 'click',
    attackMoveOnCursor: false,
    allowMinimapMovement: true,
    showAttackRange: true,
    showMinimapOnLeft: false,
    showNeutralCamps: true,
    enableAllCampTimers: false,
    showTeamFramesOnLeft: false,
    mirrorScoreboardLayout: false,
    defaultCameraMode: 'free',
    cameraLockMode: 'fixed',
    mouseCameraSpeed: 50,
    keyboardCameraSpeed: 50,
    smoothCamera: false,
    mouseButtonDragScroll: false,
    moveCameraOnRevive: false,
    zoomCameraOnWheel: true,
    disableHudSpellClick: false,
    enableItemComponentPurchasing: true,
    showSpellCosts: true,
    lineMissileDisplay: true,
    showSpellRecommendation: true,
    abilityCooldownDisplay: 'seconds',
    showHealthBars: true,
    nameplateMode: 'champion',
    showLossOfControlUi: true,
    hudAnimations: true,
    screenFlashOnDamage: true,
    screenFlashOnLossOfControl: true,
    showFpsDisplay: true,
    showTargetFrameOnAttack: false,
    targetChampionsOnlyMode: 'hold',
    selfCastModifier: true,
    keybindings: { ...DEFAULT_KEYBINDINGS },
    renderScale: 100,
    hudScale: 1,
    minimapScale: 100,
    shopScale: 100,
    shopQuickbuyPins: { consumables: false, boots: false, inventory: false },
    shopCatalogTab: 'all',
    textScale: 1,
    colorVision: 'default',
    reducedMotion,
  };
}

/** Normalize a keyboard event key into a canonical stored binding token, or null if reserved/invalid. */
export function normalizeBindKey(rawKey: string, code?: string): string | null {
  if (code === 'Backquote') return '`';
  if (code === 'Space') return ' ';
  if (!rawKey || rawKey === 'Unidentified' || rawKey === 'Dead') return null;
  const lower = rawKey === ' ' ? ' ' : rawKey.toLowerCase();
  if (RESERVED_KEYS.has(lower)) return null;
  if (lower === ' ' || ARROW_KEYS.has(lower)) return lower;
  if (lower.length === 1 && /^[a-z0-9`\-=[\]\\;',./]$/.test(lower)) return lower;
  return null;
}

export function formatKeyLabel(key: string): string {
  if (key === ' ') return 'SPACE';
  if (key === '`') return '`';
  if (ARROW_KEYS.has(key)) return `${key.slice(5).toUpperCase()} ARROW`;
  return key.toUpperCase();
}

export function isRebindableAction(value: string): value is RebindableAction {
  return Object.hasOwn(DEFAULT_KEYBINDINGS, value);
}

/** Rebind an action to `key`, swapping with any other action that previously owned `key`. */
export function rebindAction(
  bindings: Readonly<Keybindings>,
  action: RebindableAction,
  rawKey: string,
  code?: string
): { keybindings: Keybindings; swappedWith: RebindableAction | null } | null {
  const normalized = normalizeBindKey(rawKey, code);
  if (!normalized) return null;
  const next: Keybindings = { ...bindings };
  const previous = next[action];
  let swappedWith: RebindableAction | null = null;
  for (const other of Object.keys(next) as RebindableAction[]) {
    if (other !== action && next[other] === normalized) {
      next[other] = previous;
      swappedWith = other;
      break;
    }
  }
  next[action] = normalized;
  return { keybindings: next, swappedWith };
}

export function settingsForChampion(
  settings: PlayerSettings,
  champion: ChampionIdentity = 'ashe'
): PlayerSettings {
  const profile = settings.championControls[champion];
  if (!profile) return settings;
  let keybindings = settings.keybindings;
  // Apply explicit keys before dispatch so a later global rebind cannot shadow a profile key.
  for (const action of REBINDABLE_ACTIONS) {
    const key = profile.keybindings[action];
    if (key !== undefined && key !== keybindings[action]) {
      const rebound = rebindAction(keybindings, action, key);
      if (rebound) keybindings = rebound.keybindings;
    }
  }
  return {
    ...settings,
    keybindings,
    castMode: profile.castMode ?? settings.castMode,
    castModeOverrides: { ...settings.castModeOverrides, ...profile.castModeOverrides },
    castHeldOnNextInput: profile.castHeldOnNextInput ?? settings.castHeldOnNextInput,
  };
}

/** Match a keyboard event against the configured keybinding for an action. */
export function matchesActionKey(
  bindings: Readonly<Keybindings>,
  action: RebindableAction,
  key: string,
  code?: string
): boolean {
  return matchesBindingKey(bindings[action], key, code);
}

export function matchesBindingKey(bound: string, key: string, code?: string): boolean {
  if (bound === '`') return key === '`' || key === '~' || code === 'Backquote';
  if (bound === ' ') return key === ' ' || code === 'Space';
  return key.toLowerCase() === bound;
}

export function primaryBindingOwnsKey(
  key: string,
  { keybindings, championControls }: Pick<PlayerSettings, 'keybindings' | 'championControls'>
): boolean {
  return (
    key === BONUS_ITEM_KEY ||
    Object.values(keybindings).includes(key) ||
    Object.values(championControls).some((profile) =>
      Object.values(profile.keybindings).includes(key)
    )
  );
}

function sanitizeBindingOverrides(raw: unknown): Partial<Keybindings> {
  const result: Partial<Keybindings> = {};
  if (!raw || typeof raw !== 'object') return result;
  const obj = raw as Record<string, unknown>;
  const used = new Set<string>();
  for (const action of REBINDABLE_ACTIONS) {
    const candidate = typeof obj[action] === 'string' ? normalizeBindKey(obj[action]) : null;
    if (candidate && !used.has(candidate)) {
      result[action] = candidate;
      used.add(candidate);
    }
  }
  return result;
}

function sanitizeKeybindings(raw: unknown): Keybindings {
  const overrides = sanitizeBindingOverrides(raw);
  const result = { ...DEFAULT_KEYBINDINGS, ...overrides };
  const used = new Set(Object.values(overrides));
  // Fill any missing/colliding slots with defaults or free keys so every action remains bound uniquely.
  const fallbackPool = [
    ...Object.values(DEFAULT_KEYBINDINGS),
    'z',
    'x',
    'c',
    'v',
    'g',
    't',
    'n',
    'm',
    '8',
    '9',
    '0',
  ];
  for (const action of REBINDABLE_ACTIONS) {
    if (overrides[action]) continue;
    const def = DEFAULT_KEYBINDINGS[action];
    if (!used.has(def)) {
      result[action] = def;
      used.add(def);
    } else {
      const free = fallbackPool.find((k) => !used.has(k)) ?? def;
      result[action] = free;
      used.add(free);
    }
  }
  return result;
}

function sanitizeCastModeOverrides(raw: unknown): SlotCastModes {
  const overrides: SlotCastModes = {};
  if (!raw || typeof raw !== 'object') return overrides;
  const slots = raw as Record<string, unknown>;
  for (const slot of [...SPELL_CAST_SLOTS, ...POINT_CAST_SLOTS]) {
    const mode = CAST_MODES.find((candidate) => slots[slot] === candidate);
    if (mode) overrides[slot] = mode;
  }
  return overrides;
}

function sanitizeChampionControls(raw: unknown): PlayerSettings['championControls'] {
  const result: PlayerSettings['championControls'] = {};
  if (!raw || typeof raw !== 'object') return result;
  const profiles = raw as Record<string, unknown>;
  for (const champion of PLAYABLE_CHAMPIONS) {
    const rawProfile = profiles[champion];
    if (!rawProfile || typeof rawProfile !== 'object') continue;
    const profile = rawProfile as Record<string, unknown>;
    const keybindings = sanitizeBindingOverrides(profile.keybindings);
    const castModeOverrides = sanitizeCastModeOverrides(profile.castModeOverrides);
    const castMode = CAST_MODES.find((mode) => mode === profile.castMode);
    const handoff = profile.castHeldOnNextInput;
    if (
      castMode ||
      typeof handoff === 'boolean' ||
      Object.keys(keybindings).length ||
      Object.keys(castModeOverrides).length
    ) {
      result[champion] = {
        keybindings,
        castModeOverrides,
        ...(castMode && { castMode }),
        ...(typeof handoff === 'boolean' && { castHeldOnNextInput: handoff }),
      };
    }
  }
  return result;
}

function sanitizeDedicatedCastKeys(
  raw: unknown,
  primary: Pick<PlayerSettings, 'keybindings' | 'championControls'>,
  legacy: boolean
): CastKey[] {
  const keys: CastKey[] = [];
  if (!Array.isArray(raw)) return keys;
  const slots = legacy ? SPELL_CAST_SLOTS : DEDICATED_CAST_SLOTS;
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const binding = entry as Record<string, unknown>;
    const rawSlot = legacy ? binding.ability : binding.slot;
    const slot = slots.find((candidate) => candidate === rawSlot);
    const mode = CAST_MODES.find((candidate) => candidate === binding.mode);
    const key = typeof binding.key === 'string' ? normalizeBindKey(binding.key) : null;
    if (
      slot &&
      mode &&
      key &&
      !primaryBindingOwnsKey(key, primary) &&
      !keys.some((old) => old.key === key || (old.slot === slot && old.mode === mode))
    )
      keys.push({ slot, mode, key });
  }
  return keys;
}

function sanitizeCameraSpeed(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(0, Math.min(100, Math.round(value)))
    : fallback;
}

function sanitizeInterfaceScale(value: unknown, fallback: number): number {
  const { min, max, step } = INTERFACE_SCALE_PERCENT;
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(min, Math.min(max, Math.round(value / step) * step))
    : fallback;
}

export function sanitizePlayerSettings(
  raw: unknown,
  fallbackReducedMotion = prefersReducedMotionSystem()
): PlayerSettings {
  const defaults = defaultPlayerSettings(fallbackReducedMotion);
  if (!raw || typeof raw !== 'object') return defaults;
  const obj = raw as Record<string, unknown>;
  const primary = {
    keybindings: sanitizeKeybindings(obj.keybindings),
    championControls: sanitizeChampionControls(obj.championControls),
  };
  const legacyCastKeys = obj.dedicatedCastKeys === undefined;
  const hudScale = HUD_SCALE_OPTIONS.find((scale) => scale === obj.hudScale) ?? defaults.hudScale;
  const rawPins = obj.shopQuickbuyPins;
  const pins =
    rawPins && typeof rawPins === 'object'
      ? (rawPins as Partial<Record<ShopQuickbuyPanel, unknown>>)
      : {};
  return {
    ...primary,
    castMode: CAST_MODES.find((mode) => mode === obj.castMode) ?? defaults.castMode,
    castModeOverrides: sanitizeCastModeOverrides(obj.castModeOverrides),
    dedicatedCastKeys: sanitizeDedicatedCastKeys(
      legacyCastKeys ? obj.spellCastKeys : obj.dedicatedCastKeys,
      primary,
      legacyCastKeys
    ),
    castHeldOnNextInput: obj.castHeldOnNextInput === true,
    attackMoveMode: ATTACK_MOVE_MODES.includes(obj.attackMoveMode as AttackMoveMode)
      ? (obj.attackMoveMode as AttackMoveMode)
      : defaults.attackMoveMode,
    attackMoveOnCursor: obj.attackMoveOnCursor === true,
    allowMinimapMovement:
      typeof obj.allowMinimapMovement === 'boolean'
        ? obj.allowMinimapMovement
        : defaults.allowMinimapMovement,
    showMinimapOnLeft: obj.showMinimapOnLeft === true,
    showNeutralCamps:
      typeof obj.showNeutralCamps === 'boolean' ? obj.showNeutralCamps : defaults.showNeutralCamps,
    enableAllCampTimers: obj.enableAllCampTimers === true,
    showTeamFramesOnLeft: obj.showTeamFramesOnLeft === true,
    mirrorScoreboardLayout: obj.mirrorScoreboardLayout === true,
    showAttackRange:
      typeof obj.showAttackRange === 'boolean' ? obj.showAttackRange : defaults.showAttackRange,
    defaultCameraMode:
      DEFAULT_CAMERA_MODES.find((mode) => mode === obj.defaultCameraMode) ??
      defaults.defaultCameraMode,
    cameraLockMode:
      CAMERA_LOCK_MODES.find((mode) => mode === obj.cameraLockMode) ?? defaults.cameraLockMode,
    mouseCameraSpeed: sanitizeCameraSpeed(obj.mouseCameraSpeed, defaults.mouseCameraSpeed),
    keyboardCameraSpeed: sanitizeCameraSpeed(obj.keyboardCameraSpeed, defaults.keyboardCameraSpeed),
    smoothCamera: obj.smoothCamera === true,
    mouseButtonDragScroll: obj.mouseButtonDragScroll === true,
    moveCameraOnRevive:
      typeof obj.moveCameraOnRevive === 'boolean'
        ? obj.moveCameraOnRevive
        : defaults.moveCameraOnRevive,
    zoomCameraOnWheel:
      typeof obj.zoomCameraOnWheel === 'boolean' ? obj.zoomCameraOnWheel : defaults.zoomCameraOnWheel,
    disableHudSpellClick: obj.disableHudSpellClick === true,
    enableItemComponentPurchasing: obj.enableItemComponentPurchasing !== false,
    showSpellCosts: typeof obj.showSpellCosts === 'boolean' ? obj.showSpellCosts : defaults.showSpellCosts,
    lineMissileDisplay:
      typeof obj.lineMissileDisplay === 'boolean'
        ? obj.lineMissileDisplay
        : defaults.lineMissileDisplay,
    showSpellRecommendation:
      typeof obj.showSpellRecommendation === 'boolean'
        ? obj.showSpellRecommendation
        : defaults.showSpellRecommendation,
    abilityCooldownDisplay:
      ABILITY_COOLDOWN_DISPLAYS.find((mode) => mode === obj.abilityCooldownDisplay) ??
      defaults.abilityCooldownDisplay,
    showHealthBars:
      typeof obj.showHealthBars === 'boolean' ? obj.showHealthBars : defaults.showHealthBars,
    nameplateMode:
      NAMEPLATE_MODES.find((mode) => mode === obj.nameplateMode) ?? defaults.nameplateMode,
    showLossOfControlUi:
      typeof obj.showLossOfControlUi === 'boolean'
        ? obj.showLossOfControlUi
        : defaults.showLossOfControlUi,
    hudAnimations:
      typeof obj.hudAnimations === 'boolean' ? obj.hudAnimations : defaults.hudAnimations,
    screenFlashOnDamage:
      typeof obj.screenFlashOnDamage === 'boolean'
        ? obj.screenFlashOnDamage
        : defaults.screenFlashOnDamage,
    screenFlashOnLossOfControl:
      typeof obj.screenFlashOnLossOfControl === 'boolean'
        ? obj.screenFlashOnLossOfControl
        : defaults.screenFlashOnLossOfControl,
    showFpsDisplay:
      typeof obj.showFpsDisplay === 'boolean' ? obj.showFpsDisplay : defaults.showFpsDisplay,
    showTargetFrameOnAttack: obj.showTargetFrameOnAttack === true,
    targetChampionsOnlyMode: TARGET_CHAMPIONS_ONLY_MODES.includes(
      obj.targetChampionsOnlyMode as TargetChampionsOnlyMode
    )
      ? (obj.targetChampionsOnlyMode as TargetChampionsOnlyMode)
      : defaults.targetChampionsOnlyMode,
    selfCastModifier:
      typeof obj.selfCastModifier === 'boolean' ? obj.selfCastModifier : defaults.selfCastModifier,
    renderScale: RENDER_MODES.find((scale) => scale === obj.renderScale) ?? defaults.renderScale,
    hudScale,
    minimapScale:
      obj.minimapScale === undefined
        ? Math.round(hudScale * 100)
        : sanitizeInterfaceScale(obj.minimapScale, defaults.minimapScale),
    shopScale: sanitizeInterfaceScale(obj.shopScale, defaults.shopScale),
    shopQuickbuyPins: {
      consumables: pins.consumables === true,
      boots: pins.boots === true,
      inventory: pins.inventory === true,
    },
    shopCatalogTab:
      obj.shopCatalogTab === 'recommended' || obj.shopCatalogTab === 'sets'
        ? obj.shopCatalogTab
        : defaults.shopCatalogTab,
    textScale: TEXT_SCALE_OPTIONS.includes(obj.textScale as TextScale)
      ? (obj.textScale as TextScale)
      : defaults.textScale,
    colorVision: COLOR_VISION_MODES.includes(obj.colorVision as ColorVisionMode)
      ? (obj.colorVision as ColorVisionMode)
      : defaults.colorVision,
    reducedMotion:
      typeof obj.reducedMotion === 'boolean' ? obj.reducedMotion : defaults.reducedMotion,
  };
}

export function loadPlayerSettings(
  storage?: Pick<Storage, 'getItem'> | null,
  fallbackReducedMotion = prefersReducedMotionSystem()
): PlayerSettings {
  const target = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
  if (!target) return defaultPlayerSettings(fallbackReducedMotion);
  try {
    const raw = target.getItem(PLAYER_SETTINGS_STORAGE_KEY);
    if (!raw) return defaultPlayerSettings(fallbackReducedMotion);
    return sanitizePlayerSettings(JSON.parse(raw), fallbackReducedMotion);
  } catch {
    return defaultPlayerSettings(fallbackReducedMotion);
  }
}

export function savePlayerSettings(
  settings: PlayerSettings,
  storage?: Pick<Storage, 'setItem'> | null
): PlayerSettings {
  const sanitized = sanitizePlayerSettings(settings, settings.reducedMotion);
  const target = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
  if (target) {
    try {
      target.setItem(PLAYER_SETTINGS_STORAGE_KEY, JSON.stringify(sanitized));
    } catch {
      // Persistence is optional in restricted browser contexts.
    }
  }
  return sanitized;
}

export function resetPlayerSettings(
  storage?: Pick<Storage, 'removeItem' | 'setItem'> | null
): PlayerSettings {
  const target = storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
  if (target && 'removeItem' in target) {
    try {
      target.removeItem(PLAYER_SETTINGS_STORAGE_KEY);
    } catch {
      // Persistence is optional in restricted browser contexts.
    }
  }
  return defaultPlayerSettings();
}
