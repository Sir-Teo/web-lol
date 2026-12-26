import {
  isAhriSpell,
  ahriDescription,
  ahriPreviewResources,
  ahriPassiveDescription,
} from './ahri-spells';
import { activeSpiritRush } from '../simulation/ahri-spirit-rush';
import { isPlayerFeedback } from './player-feedback';
import { matchReport, mountMatchReport } from './match-report';
import { HISTORY_LIMIT, MatchHistory } from '../storage/match-history';
import { mountMatchHistory } from './match-history';
import { ScoreboardRows } from './scoreboard-rows';
import { cameraKeyTarget, teammateCameraTargets } from '../input/camera-targets';
import { AHRI_R } from '../content/ahri-r';
import { mountShopCatalog, shopCatalogMarkup } from './shop-catalog';
import { mountShopPing, SHOP_PING_KEYS } from './shop-ping';
import {
  queuedItemProgress,
  recipeAction,
  shopItemPingMessage,
  shopItemQuote,
  shopItems,
} from './shop-queue';
import {
  mountShopQuickbuy,
  shopInventoryControl,
  shopPurchaseControls,
  shopPurchaseItemId,
  shopQuickbuyNavigation,
  shopQuickbuyRail,
  updateShopTilePrice,
} from './shop-quickbuy';
import {
  mountShopRecipe,
  shopRecipePanel,
  type ShopRecipeSelection,
} from './shop-recipe';
import { itemSetApplies, loadItemSets, type ItemSet } from '../storage/item-sets';
import { readItemSetSelection, writeItemSetSelection } from '../storage/item-set-preference';
import { ROLE_LABELS } from '../content/bot-roles';
import { WARD_SOURCE } from '../content/warding-totem';
import { TRINKETS, ORACLE_SOURCE, type TrinketKind } from '../content/trinkets';
import { trinketSwapError } from '../simulation/trinkets';
import { shrinePoint } from '../simulation/scuttler';
import { RIVER_SIDES, SCUTTLER_POLICY } from '../content/scuttler-policy';
import { RIFT_BARON } from '../content/baron';
import {
  BOT_DIFFICULTIES,
  DEFAULT_BOT_DIFFICULTY,
  isBotDifficulty,
  type BotDifficulty,
} from '../content/bot-difficulty';
import { PLAYER_CHAMPION_ROLES } from '../content/champion-roles';
import { PLAYABLE_CHAMPIONS, championProfile, isMeleeChampion } from '../content/champion-profiles';
import { isMilestone6Champion } from '../simulation/milestone6-champions';
import { isOriginalChampion, ORIGINAL_LINEUP } from '../content/original-lineup';
import {
  ROLE_QUESTS,
  isRoleQuestComplete,
  maxChampionLevelForQuest,
  maxInventorySlotsForQuest,
  maxStealthWardsForQuest,
} from '../content/role-quests';
import {
  DEFENSE_SHARD_IDS,
  FLEX_SHARD_IDS,
  KEYSTONES,
  KEYSTONE_IDS,
  OFFENSE_SHARD_IDS,
  SECONDARY_RUNES,
  SECONDARY_RUNE_IDS,
  STAT_SHARD_LABELS,
  type DefenseShardId,
  type FlexShardId,
  type KeystoneId,
  type OffenseShardId,
  type RuneLoadout,
  type SecondaryRuneId,
} from '../content/runes';
import { defaultRuneLoadoutForRole } from '../simulation/runes';
import { getExpandedItem, itemLethality, itemLifesteal, itemMagicPen } from '../simulation/item-effects';
import { FARSIGHT_POLICY, FAELIGHT_NODES } from '../content/faelights';
import {
  DRAGON_ELEMENT_NAMES,
  DRAGON_SOUL_NAMES,
  DRAGON_PIT_POINT,
  EPIC_OBJECTIVE_TIMING,
} from '../content/epic-objectives';
import {
  hasHeraldEmpoweredRecall,
  isElementalRiftTransformed,
} from '../simulation/epic-objectives';
type ReferenceCoverageModule = typeof import('../content/reference-coverage');
type ItemSetManagerModule = typeof import('./item-set-manager');
type OfflinePackModule = typeof import('./offline-pack');

let cachedReferenceCoverage: ReferenceCoverageModule | null = null;
let loadingReferenceCoverage: Promise<ReferenceCoverageModule> | null = null;
let cachedItemSetManager: ItemSetManagerModule | null = null;
let loadingItemSetManager: Promise<ItemSetManagerModule> | null = null;
let cachedOfflinePack: OfflinePackModule | null = null;
let loadingOfflinePack: Promise<OfflinePackModule> | null = null;

function loadReferenceCoverageModule(): Promise<ReferenceCoverageModule> {
  if (cachedReferenceCoverage) return Promise.resolve(cachedReferenceCoverage);
  return (loadingReferenceCoverage ??= import('../content/reference-coverage').then((mod) => {
    cachedReferenceCoverage = mod;
    return mod;
  }));
}

function loadItemSetManagerModule(): Promise<ItemSetManagerModule> {
  if (cachedItemSetManager) return Promise.resolve(cachedItemSetManager);
  return (loadingItemSetManager ??= import('./item-set-manager').then((mod) => {
    cachedItemSetManager = mod;
    return mod;
  }));
}

function loadOfflinePackModule(): Promise<OfflinePackModule> {
  if (cachedOfflinePack) return Promise.resolve(cachedOfflinePack);
  return (loadingOfflinePack ??= import('./offline-pack').then((mod) => {
    cachedOfflinePack = mod;
    return mod;
  }));
}

function preloadPauseModalModules(): void {
  void loadReferenceCoverageModule();
  void loadItemSetManagerModule();
  void loadOfflinePackModule();
}

function buildReferenceAuditInnerMarkup(mod: ReferenceCoverageModule): string {
  const summary = mod.summarizeReferenceCoverage();
  return `<div class="audit-summary" role="group" aria-label="Reference ledger summary">
        <span class="audit-pill"><b>${summary.byCategory.champion}</b> champions (${summary.byCategory.ability} abilities)</span>
        <span class="audit-pill"><b>${summary.byStatus['verified-behavior']}</b> verified behavior</span>
        <span class="audit-pill"><b>${summary.byStatus['verified-data']}</b> verified data</span>
        <span class="audit-pill"><b>${summary.byStatus.approximation}</b> approximations</span>
        <span class="audit-pill"><b>${summary.byReferenceEvidence['pinned-wad-and-ddragon']}</b> WAD+DDragon pinned</span>
        <span class="audit-pill"><b>${summary.byPresentationEvidence['pinned-wad-model-and-audio']}</b> pinned presentation</span>
        <span class="audit-pill"><b>${summary.byStatus.unimplemented}</b> deferred</span>
      </div>
      <div class="shop-categories" role="group" aria-label="Filter reference ledger">
        ${(['all', 'verified-behavior', 'verified-data', 'approximation', 'unimplemented'] as const).map((f) => `<button type="button" class="menu-button shop-category-btn" data-audit-filter="${f}" aria-pressed="${f === 'all'}">${f === 'all' ? 'All entries' : f}</button>`).join('')}
      </div>
      <div class="audit-scroll" id="audit-list" role="region" aria-label="Reference entries" tabindex="0">
        ${mod.REFERENCE_COVERAGE_LEDGER.map((entry) => `<div class="audit-entry" data-audit-kind="${entry.status}" data-impl-evidence="${entry.implementationEvidence}" data-ref-evidence="${entry.referenceEvidence}" data-pres-evidence="${entry.presentationEvidence}"><div><span class="audit-badge">${entry.status}</span><strong>${entry.name}</strong></div><small>${entry.category} · Impl: ${entry.implementationEvidence} · Ref: ${entry.referenceEvidence} · Pres: ${entry.presentationEvidence} · Source: ${entry.sourceReference}${entry.playerDeviationNote ? ` · Deviation: ${entry.playerDeviationNote}` : ''}</small></div>`).join('')}
        <p class="practice-note audit-empty" hidden>No entries in this category.</p>
      </div>`;
}

function bindReferenceAuditFilters(backdrop: HTMLElement): void {
  const entries = backdrop.querySelector<HTMLElement>('#audit-list');
  if (!entries) return;
  const empty = entries.querySelector<HTMLElement>('.audit-empty')!;
  const rows = entries.querySelectorAll<HTMLElement>('[data-audit-kind]');
  backdrop.querySelectorAll<HTMLButtonElement>('[data-audit-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const filter = btn.dataset.auditFilter!;
      backdrop
        .querySelectorAll<HTMLButtonElement>('[data-audit-filter]')
        .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.auditFilter === filter)));
      let hasMatches = false;
      rows.forEach((row) => {
        row.hidden = filter !== 'all' && row.dataset.auditKind !== filter;
        hasMatches ||= !row.hidden;
      });
      empty.hidden = hasMatches;
      entries.scrollTop = 0;
      // Compact layouts scroll the summary and entries together.
      (hasMatches ? entries.querySelector('.audit-entry:not([hidden])') : empty)?.scrollIntoView({
        block: 'nearest',
      });
    });
  });
}

import { MASTER_YI } from '../content/masteryi-progression';
import {
  isMasterYiSpell,
  masterYiPreviewResources,
  masterYiDescription,
  masterYiPassiveDescription,
} from './masteryi-spells';
import { GAREN } from '../content/garen-progression';
import { GAREN_W } from '../content/garen-w';
import { garenEStrikes } from '../simulation/garen-e';
import {
  GAREN_SPELLS,
  isGarenSpell,
  garenDescription,
  garenPreviewResources,
} from './garen-spells';
import { AttackStatTooltip } from './attack-stat-tooltip';
import { positionTooltip } from './position-tooltip';
import { LUX_SPELLS, isLuxSpell, luxDescription, luxPreviewResources } from './lux-spells';
import {
  LEONA_HUD_SPELLS,
  isLeonaSpell,
  leonaDescription,
  leonaPreviewResources,
} from './leona-spells';
import {
  effectiveSpellCastMode,
  fixedSpellCastMode,
  instantSpell,
  targetedSpell,
  targetInstruction,
  garenRecastLockTicks,
} from '../input/spell-controls';
import {
  applyImmediatePracticeTool,
  isImmediatePracticeAction,
  type PracticeToolAction,
} from '../practice/practice-tools';
import {
  REPLAY_SPEEDS,
  type MatchReplayLog,
  type PreparedReplayImport,
  type ReplaySpeed,
} from '../replay/match-replay';
import { DEFAULT_SOUND_MIX, type SoundMixPreferences } from '../storage/sound-preference';
import type { PreparedMatchImport } from '../storage/match-files';
import { ScoreboardItemTooltip } from './scoreboard-item-tooltip';
import {
  baronCountdownTick,
  dragonCountdownTick,
  drawMinimapCampCountdowns,
  drawMinimapCampMarkers,
  drawMinimapObjectiveCountdown,
  scuttlerCountdowns,
  topPitCountdown,
  minimapCampMarkers,
} from './minimap-camp-timers';
import { drawMinimapStructures, isMinimapStructure, type StructureMarker } from './minimap-structures';
import { ChallengeRecord } from '../storage/challenge-record';
import { CHALLENGE_SECONDS, DummyChallenge } from '../practice/dummy-challenge';
import { ABILITIES, TICK_RATE, crystalArrowDescription } from '../content/rules';
import { ASHE_E } from '../content/ashe-e';
import { ASHE_Q } from '../content/ashe-q';
import { GAREN_E_RECAST_TICKS } from '../simulation/garen-e';
import {
  redBuffActive,
  redBuffHealingPerSecond,
  cinderSlow,
  cinderDamagePerTick,
  RED_BUFF_DURATION_TICKS,
} from '../simulation/red-buff';
import {
  blueBuffHaste,
  blueBuffManaPerSecond,
  BLUE_BUFF_DURATION_TICKS,
} from '../simulation/blue-buff';
import {
  asheFocusValues,
  asheSpellResources,
  asheVolleyValues,
  asheHawkshotValues,
} from '../simulation/ashe-spell-values';
import { SUMMONER_HEAL } from '../content/summoner-heal';
import { SUMMONER_SMITE } from '../content/summoner-smite';
import {
  COMPANION_SOURCE,
  companionSmiteDamage,
  companionStage,
  mosstomperShield,
} from '../content/companion-policy';
import { companionMovementBonus } from '../simulation/companion-passives';
import { ownedCompanion } from '../simulation/owned-companions';
import { companionItemKind } from '../content/companion-items-policy';
import {
  SUMMONERS,
  isSummonerSlot,
  type SummonerLoadout,
  type SummonerSlot,
  type SummonerSpell,
} from '../content/summoners';
import { experienceToNextLevel, growthAtLevel, statPrecision } from '../simulation/progression';
import type { Ability, ChampionIdentity, Unit } from '../simulation/types';
import type { World } from '../simulation/world';
import type { GameView } from '../render/view';
import { recommendedSpellUpgrade } from './spell-recommendation';
import {
  ABILITY_COOLDOWN_DISPLAYS,
  ABILITY_COOLDOWN_DISPLAY_LABELS,
  NAMEPLATE_MODES,
  NAMEPLATE_MODE_LABELS,
  BONUS_ITEM_KEY,
  CAMERA_LOCK_MODES,
  CAMERA_LOCK_MODE_LABELS,
  CAMERA_PAN_ACTIONS,
  CAST_MODES,
  COLOR_VISION_LABELS,
  COLOR_VISION_MODES,
  DEFAULT_CAMERA_MODES,
  DEDICATED_CAST_SLOTS,
  DEDICATED_POINT_CAST_SLOTS,
  HUD_SCALES,
  RENDER_MODES,
  INTERFACE_SCALE_PERCENT,
  ITEM_CAST_SLOTS,
  ITEM_HOTKEY_SLOTS,
  POINT_CAST_SLOTS,
  REBINDABLE_ACTION_LABELS,
  REBINDABLE_ACTIONS,
  SPELL_CAST_SLOTS,
  TEXT_SCALES,
  defaultPlayerSettings,
  formatKeyLabel as formatKeybinding,
  normalizeBindKey as normalizeBindingKey,
  pointCastMode,
  primaryBindingOwnsKey,
  rebindAction,
  settingsForChampion,
  type AbilityCooldownDisplay,
  type AttackMoveMode,
  type CastKey,
  type CastMode,
  type ChampionControlOverrides,
  type ColorVisionMode,
  type HudScale,
  type PlayerSettings,
  type RebindableAction,
  type TargetChampionsOnlyMode,
  type TextScale,
} from '../storage/player-settings';

const CAMERA_SPEED_CONTROLS = [
  ['mouseCameraSpeed', 'Camera move speed (Mouse)'],
  ['keyboardCameraSpeed', 'Camera move speed (Keyboard)'],
] as const;

const INTERFACE_SCALE_CONTROLS = [
  ['minimapScale', 'Minimap Scale'],
  ['shopScale', 'Shop Scale'],
] as const;

const MINIMAP_LOGICAL_SIZE = 256;

type PercentageSetting = (typeof CAMERA_SPEED_CONTROLS | typeof INTERFACE_SCALE_CONTROLS)[number][0];

function percentageControl(
  label: string,
  key: PercentageSetting,
  value: number,
  { min, max, step }: { min: number; max: number; step: number }
): string {
  return `<label class="keybind-row percentage-row"><span>${label}</span><input type="range" min="${min}" max="${max}" step="${step}" value="${value}" aria-valuetext="${value}%" data-percentage-setting="${key}"><span aria-hidden="true">${value}%</span></label>`;
}

function abilityCooldownText(cd: number, mode: AbilityCooldownDisplay): string {
  if (cd <= 0 || mode === 'none') return '';
  if (mode === 'minutes') return `${Math.ceil(cd / 60)}m`;
  const seconds = Math.ceil(cd);
  if (mode === 'minutes-seconds')
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  return String(seconds);
}

function pointCastInstruction(key: string, mode: CastMode, location: string): string {
  if (mode === 'quick') return `Point at ${location}, then press ${key}.`;
  if (mode === 'normal') return `Press ${key}, then click ${location}.`;
  return `Hold ${key}, point at ${location}, then release.`;
}

const MINIMAP_PALETTES: Record<
  ColorVisionMode,
  { player: string; blue: string; red: string; neutral: string; dragon: string; baron: string; shrineAlly: string; shrineEnemy: string }
> = {
  default: {
    player: '#f4dc88',
    blue: '#60d1e5',
    red: '#ee7b81',
    neutral: '#dfba6a',
    dragon: '#ff9d3b',
    baron: '#c37aff',
    shrineAlly: '#6ed6d4',
    shrineEnemy: '#e89575',
  },
  deuteranopia: {
    player: '#ffe640',
    blue: '#56b4e9',
    red: '#e67e22',
    neutral: '#d9d9d9',
    dragon: '#f0e442',
    baron: '#cc79a7',
    shrineAlly: '#56b4e9',
    shrineEnemy: '#e67e22',
  },
  protanopia: {
    player: '#ffe640',
    blue: '#56b4e9',
    red: '#e69f00',
    neutral: '#d9d9d9',
    dragon: '#f0e442',
    baron: '#cc79a7',
    shrineAlly: '#56b4e9',
    shrineEnemy: '#e69f00',
  },
  tritanopia: {
    player: '#ffffff',
    blue: '#00bcd4',
    red: '#ff5277',
    neutral: '#e2c5a6',
    dragon: '#ff7b54',
    baron: '#b388ff',
    shrineAlly: '#00bcd4',
    shrineEnemy: '#ff5277',
  },
  'high-contrast': {
    player: '#ffff00',
    blue: '#00ffff',
    red: '#ff4d94',
    neutral: '#ffffff',
    dragon: '#ffaa00',
    baron: '#e080ff',
    shrineAlly: '#00ffff',
    shrineEnemy: '#ff4d94',
  },
};

export interface ReplayHudState {
  active: boolean;
  playing: boolean;
  speed: ReplaySpeed;
  startTick: number;
  currentTick: number;
  endTick: number;
  verifiedCheckpoints: number;
  totalCheckpoints: number;
  error: string | null;
}

export type ReplayControlCommand =
  | { type: 'toggle-play' }
  | { type: 'seek-delta'; deltaTicks: number }
  | { type: 'restart' }
  | { type: 'speed'; speed: ReplaySpeed }
  | { type: 'exit' };

export interface HudActions {
  swapTrinket: (kind: TrinketKind) => Promise<string | null>;
  buyItem: (itemId: string) => Promise<string | null>;
  practiceTool?: (action: PracticeToolAction) => string;
  pause: (value: boolean) => void;
  reset: () => void;
  startMatch: (
    mode: 'practice' | 'lanes',
    champion: ChampionIdentity,
    summoners: SummonerLoadout,
    botDifficulty?: BotDifficulty,
    runes?: RuneLoadout
  ) => Promise<void>;
  save: () => Promise<void>;
  exportMatch: () => void;
  prepareImport: (file: File) => Promise<PreparedMatchImport>;
  prepareRecovery: () => Promise<PreparedMatchImport | null>;
  sound: (enabled: boolean) => void;
  soundMix?: () => SoundMixPreferences;
  updateSoundMix?: (partial: Partial<SoundMixPreferences>) => SoundMixPreferences;
  playerSettings?: () => PlayerSettings;
  updatePlayerSettings?: (next: PlayerSettings) => PlayerSettings;
  resetPlayerSettings?: () => PlayerSettings;
  exportReplay?: () => Promise<void>;
  watchCurrentReplay?: () => Promise<void>;
  prepareReplay?: (file: File) => Promise<PreparedReplayImport>;
  watchPreparedReplay?: (log: MatchReplayLog) => Promise<void>;
  replayControl?: (command: ReplayControlCommand) => void;
}
export class Hud {
  readonly dummyChallenge: DummyChallenge;
  root: HTMLDivElement;
  /** A HUD instant spell can replace an active targeting gesture. */
  onInstantCast?: () => void;
  onMinimapCast?: (point: { x: number; y: number }) => boolean;
  modal: string | null = null;
  private readonly matchHistory = new MatchHistory();
  private isPaused = false;
  get paused(): boolean {
    return this.isPaused;
  }
  set paused(value: boolean) {
    this.isPaused = value;
    if (value) this.clearScreenFlash();
  }
  replaying = false;
  capturingKeybind = false;
  graphicsState: 'lost' | 'restoring' | 'failed' | null = null;
  sound = true;
  private readonly abort = new AbortController();
  private renderedHeroKey = '';
  private offlineCleanup: (() => void) | null = null;
  private keybindCleanup: (() => void) | null = null;
  private editChampionControls = false;
  private replacingMatch = false;
  private importError = '';
  private mini: HTMLCanvasElement;
  private miniCtx: CanvasRenderingContext2D;
  private minimapDisplayWidth = MINIMAP_LOGICAL_SIZE;
  private readonly minimapChampions: Unit[] = [];
  private readonly minimapStructures: StructureMarker[] = [];
  private readonly elementCache = new Map<string, HTMLElement | null>();
  private readonly widthCache = new Map<string, string>();
  private cachedAbilityButtons: {
    button: HTMLButtonElement;
    ability: Ability;
    cooldown: Element;
    cost: Element;
    img: Element | null;
    charges: Element | null;
    recharge: HTMLElement | null;
    rechargeBar: HTMLElement | null;
    lastElapsed: string;
    lastCost: string;
    lastAria: string;
    lastCharges: string;
    lastRechargeTransform: string;
  }[] | null = null;
  private cachedLearnButtons: {
    button: HTMLButtonElement;
    ability: 'q' | 'w' | 'e' | 'r';
    pips: Element[];
    lastRank: number;
  }[] | null = null;
  private cachedStaticHud: {
    recall: HTMLDivElement;
    recallBar: HTMLElement;
    deathOverlay: HTMLElement;
    targetPanel: HTMLElement;
    targetHealthBar: HTMLElement;
    toast: HTMLElement;
    lastRecallWidth: string;
    lastTargetWidth: string;
  } | null = null;
  private cachedCompanionStatus: HTMLElement | null = null;
  private cachedRoleQuestStatus: HTMLElement | null = null;
  private cachedFocusPips: HTMLElement[] | null = null;
  private cachedTrinket: {
    button: HTMLButtonElement;
    icon: HTMLImageElement;
    charges: Element;
    cooldown: Element;
  } | null = null;
  private lastTrinketAria = '';
  private lastTrinketTitle = '';
  private byId<T extends HTMLElement = HTMLElement>(id: string): T | null {
    let el = this.elementCache.get(id);
    if (el === undefined) {
      el = this.root.querySelector<HTMLElement>(`#${id}`);
      this.elementCache.set(id, el);
    }
    return el as T | null;
  }
  private invalidateHudElementCache(): void {
    this.elementCache.clear();
    this.widthCache.clear();
    this.cachedAbilityButtons = null;
    this.cachedLearnButtons = null;
    this.cachedStaticHud = null;
    this.cachedCompanionStatus = null;
    this.cachedRoleQuestStatus = null;
    this.cachedFocusPips = null;
    this.cachedTrinket = null;
    this.lastTrinketAria = '';
    this.lastTrinketTitle = '';
  }
  private scoreboardOpen = false;
  private minimapPointer: number | null = null;
  private allyCameraGroup: HTMLDivElement;
  private allyCameraButtons: HTMLButtonElement[];
  private tip: HTMLDivElement;
  private itemTooltip: ScoreboardItemTooltip;
  private attackStatTooltip: AttackStatTooltip;
  private hoveredAbility: HTMLButtonElement | null = null;
  private focusedAbility: HTMLButtonElement | null = null;
  private floating: HTMLDivElement;
  private readonly screenFlash: HTMLDivElement;
  private readonly screenFlashReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  private playerImmobilized = false;
  private lastEventId = 0;
  private lastSecond = -1;
  private lastWelcomeTick = -1;
  private lastInventory = '';
  private scoreboardRows = new ScoreboardRows();
  private buyingItem = false;
  private queuedShopItem: string | null = null;
  private shopSale: { slot: number; item: string } | null = null;
  private shopHudItemAction: ((selection: NonNullable<Hud['shopSale']>, sell: boolean) => void) | null = null;
  private shopRecipeSelection: ShopRecipeSelection | null = null;
  private shopItemSetSelection: string | null = null;
  private refreshShopRecipe: (() => void) | null = null;
  private refreshShopCatalog: ReturnType<typeof mountShopCatalog> | null = null;
  private readonly shopPingStatus: HTMLElement;
  private shopPingTimer: number | undefined;
  private toastUntil = 0;
  private readonly minimapPortraits = new Map<ChampionIdentity, HTMLImageElement>();
  private readonly rosterPlaytest: boolean;
  private readonly updateBottomHudLayout: () => void;
  constructor(
    host: HTMLElement,
    private world: World,
    private view: GameView,
    private actions: HudActions,
    private options: { soundEnabled?: boolean; rosterPlaytest?: boolean; repaint?: () => void } = {}
  ) {
    this.dummyChallenge = new DummyChallenge(
      world.matchMode === 'practice' ? new ChallengeRecord(world.hero.champion ?? 'ashe') : undefined
    );
    this.sound = options.soundEnabled ?? true;
    this.rosterPlaytest = options.rosterPlaytest ?? false;
    this.root = document.createElement('div');
    this.root.className = 'hud';
    this.root.innerHTML = `
      <div class="screen-flash" aria-hidden="true"></div>
      <div class="hud-top">
        <div class="match-identity"><span class="rift-emblem">◈</span><div><strong>SUMMONER’S RIFT</strong><span>${world.matchMode === 'lanes' ? '5V5 MATCH' : 'PRACTICE TOOL'} <i>•</i> ${this.rosterPlaytest ? 'ROSTER PLAYTEST' : 'LOCAL MATCH'}</span></div></div>
        <div class="match-corner">
          <div class="match-top"><span class="team-score"><b class="blue-number" id="kills">0</b><i>⚔</i><b class="red-number" id="deaths">0</b></span><span class="personal-score" id="personal">0 / 0 / 0</span><span title="Creep score"><i class="gold-symbol">♜</i> <b id="cs">0</b></span><time id="clock">00:00</time><button class="icon-button" id="pause-button" title="Pause (Esc)" aria-label="Pause game"><svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="currentColor"><path d="M2 1h3v10H2zM7 1h3v10H7z"/></svg></button></div>
          <span id="fps" title="Frames per second. Local matches have no server latency.">— FPS</span>
        </div>
        <section class="replay-bar" id="replay-bar" role="region" aria-label="Match replay controls" hidden>
          <span class="replay-badge">REPLAY</span>
          <span class="replay-verify" id="replay-verify">✓ Verified</span>
          <time class="replay-time" id="replay-time">00:00 / 00:00</time>
          <div class="replay-buttons" role="group" aria-label="Replay transport">
            <button type="button" class="replay-btn" data-replay-cmd="restart" aria-label="Restart replay" title="Restart replay"><svg aria-hidden="true" width="13" height="10" viewBox="0 0 13 10" fill="currentColor"><path d="M0 0h2v10H0zM7 0v10L2 5zM13 0v10L8 5z"/></svg></button>
            <button type="button" class="replay-btn" data-replay-cmd="back-5s" aria-label="Rewind 5 seconds" title="Rewind 5s">-5s</button>
            <button type="button" class="replay-btn" data-replay-cmd="toggle-play" id="replay-play-btn" aria-label="Pause replay">Pause</button>
            <button type="button" class="replay-btn" data-replay-cmd="forward-5s" aria-label="Forward 5 seconds" title="Forward 5s">+5s</button>
          </div>
          <div class="replay-speeds" role="group" aria-label="Replay speed">
            ${REPLAY_SPEEDS.map((speed) => `<button type="button" class="replay-btn" data-replay-speed="${speed}" aria-pressed="${speed === 1}">${speed}×</button>`).join('')}
          </div>
          <button type="button" class="replay-btn replay-exit" data-replay-cmd="exit">Exit replay</button>
        </section>
      </div>
      <div class="welcome"><span>THE RIFT AWAITS</span><h1>Welcome to Summoner’s Rift</h1><div class="ornament">━━━━ ◈ ━━━━</div></div>
      <div id="toast" role="status" aria-live="polite"></div>
      <div class="targeting-mode" role="status">Champions only</div>
      <div class="target-panel" id="target-panel" hidden><span class="target-label">SELECTED TARGET</span><strong id="target-name"></strong><div class="target-health"><i></i></div><span id="target-hp"></span></div>
      <section id="dummy-score" aria-label="Dummy challenge" hidden>
        <strong></strong><span></span><small role="status" aria-atomic="true"></small><div><i></i></div>
      </section>
      <div class="practice-corner"><div id="shop-item-ping" role="status" aria-label="Shop ping"></div><button class="quiet-button" id="practice-button">◇ <span>Practice tools</span></button><button class="quiet-button" id="help-button">? <span>Controls</span></button><small>REFERENCE BUILD 0.1</small></div>
      <dl class="advanced-player-stats" aria-label="Advanced player stats" hidden>
        <div><dt>Attack range</dt><dd id="player-attack-range"></dd></div>
        <div><dt>Ability haste</dt><dd id="player-ability-haste"></dd></div>
        <div><dt>Critical strike chance</dt><dd id="player-critical-chance"></dd></div>
        <div><dt>Life steal</dt><dd id="player-life-steal"></dd></div>
        <div><dt>Lethality</dt><dd id="player-lethality"></dd></div>
        <div><dt>Magic penetration</dt><dd id="player-magic-pen"></dd></div>
      </dl>
      <div class="hud-bottom">
      <section class="champion-hud" aria-label="Champion controls">
        <div class="champion-portrait"><img src="assets/icons/${world.hero.champion}.png" alt="${championProfile(world.hero.champion!).name}"><span id="level">1</span><div class="portrait-frame"></div></div>
        <div class="champion-stats"><span title="Attack damage" aria-label="Attack damage"><i class="stat-icon stat-ad" aria-hidden="true"></i><b id="ad">59</b></span><span title="Ability power" aria-label="Ability power"><i class="stat-icon stat-ap" aria-hidden="true"></i><b id="ap">0</b></span><span title="Armor" aria-label="Armor"><i class="stat-icon stat-armor" aria-hidden="true"></i><b id="armor">26</b></span><span title="Magic resistance" aria-label="Magic resistance"><i class="stat-icon stat-mr" aria-hidden="true"></i><b id="mr">33</b></span><span title="Attack speed" aria-label="Attack speed"><i class="stat-icon stat-as" aria-hidden="true"></i><b id="as">0.66</b></span><span title="Movement speed" aria-label="Movement speed"><i class="stat-icon stat-ms" aria-hidden="true"></i><b id="ms">325</b></span></div>
        <div class="champion-core"><div class="champion-buffs" id="champion-buffs" aria-label="Active buffs" hidden><span class="blue-buff" id="blue-buff" tabindex="0" role="img" hidden><img src="assets/icons/buffcampblue.png" alt=""><b>Crest of Insight</b><time id="blue-buff-time"></time><i class="buff-duration"><i id="blue-buff-fill"></i></i></span><span class="blue-buff red-buff" id="red-buff" tabindex="0" role="img" hidden><img src="assets/icons/buffcampred.png" alt=""><b>Crest of Cinders</b><time id="red-buff-time"></time><i class="buff-duration"><i id="red-buff-fill"></i></i></span></div><div class="champion-title"><strong>${championProfile(world.hero.champion!).name.toUpperCase()}</strong><span>${this.championSubtitle(world.hero.champion!)}</span>${this.championPassiveWidget(world.hero.champion!)}</div>
          <div class="ability-row">${(['q', 'w', 'e', 'r'] as Ability[]).map((a) => this.abilityMarkup(a)).join('')}<div class="summoners">${(['d', 'f'] as Ability[]).map((a) => this.abilityMarkup(a)).join('')}</div></div>
          <div class="resource health" role="meter" aria-label="Health" aria-valuemin="0"><i id="health-fill"></i><span id="health-text">610 / 610</span><small id="health-regen">+0.7</small></div>
          <div class="resource mana" role="meter" aria-label="Mana" aria-valuemin="0" ${world.hero.champion === 'garen' ? 'hidden' : ''}><i id="mana-fill"></i><span id="mana-text">280 / 280</span></div>
          <div class="resource garen-resource" ${world.hero.champion === 'garen' ? '' : 'hidden'}><span id="garen-passive"></span></div>
          <div class="experience"><i id="xp-fill"></i></div>
        </div>
        <div class="inventory-panel"><div class="inventory-tools"><div class="inventory-grid" id="inventory">${Array.from({ length: 6 }, (_, i) => `<div class="item-slot"><span>${[1, 2, 3, 5, 6, 7][i]}</span></div>`).join('')}</div><button id="trinket" class="item-slot trinket-slot" aria-label="Stealth Ward"><img src="assets/icons/3340.png" alt="Stealth Ward"><b class="trinket-charges"></b><time class="trinket-cooldown"></time><span>4</span></button></div><button id="shop-button" class="gold-button" title="Open shop (P)" aria-keyshortcuts="P"><span class="shop-gold-mark" aria-hidden="true">◆</span><span class="shop-queue-icon" aria-hidden="true" hidden><img alt=""></span><b id="gold">500</b><kbd>P</kbd></button></div>
      </section>
      <div class="minimap-shell"><div class="ally-portraits" role="group" aria-label="Teammate cameras" hidden>${[2, 3, 4, 5].map((slot) => `<button class="ally-portrait" data-ally-camera="f${slot}" type="button"><img alt=""><kbd>F${slot}</kbd><span class="ally-respawn"></span><span class="ally-health"><i></i></span></button>`).join('')}</div><div class="map-controls"><button id="camera-button" aria-label="Toggle camera lock" aria-pressed="${view.locked}" title="${view.locked ? 'Unlock' : 'Lock'} camera (Y)">▣</button><button id="sound-button" aria-label="Toggle sound" aria-pressed="${this.sound}" title="${this.sound ? 'Mute' : 'Unmute'} sound">♫</button></div><canvas id="minimap" width="${MINIMAP_LOGICAL_SIZE}" height="${MINIMAP_LOGICAL_SIZE}" aria-label="Minimap. Left-click or drag to move the camera; right-click to move your champion."></canvas></div>
      </div>
      <div class="recall-progress" hidden><span>RECALLING</span><div><i></i></div><small>Taking damage or moving cancels recall</small></div>
      <div class="death-overlay" hidden><span>You have been slain</span><strong id="respawn-count"></strong></div>
      <div class="modal-backdrop" id="modal" hidden></div>
    `;
    this.shopPingStatus = this.root.querySelector<HTMLElement>('#shop-item-ping')!;
    this.root
      .querySelector('#champion-buffs')!
      .insertAdjacentHTML(
        'beforeend',
        '<span class="blue-buff baron-buff" id="baron-buff" tabindex="0" role="img" hidden><b>Hand of Baron</b><time id="baron-buff-time"></time></span><span class="blue-buff elder-buff" id="elder-buff" tabindex="0" role="img" hidden><b>Aspect of the Dragon</b><time id="elder-buff-time"></time></span>'
      );
    host.append(this.root);
    this.screenFlash = this.root.querySelector<HTMLDivElement>('.screen-flash')!;
    this.playerImmobilized = this.isPlayerImmobilized();
    this.screenFlashReducedMotion.addEventListener(
      'change',
      (event) => {
        if (event.matches) this.clearScreenFlash();
      },
      { signal: this.abort.signal }
    );
    this.allyCameraGroup = this.root.querySelector<HTMLDivElement>('.ally-portraits')!;
    this.allyCameraButtons = [
      ...this.allyCameraGroup.querySelectorAll<HTMLButtonElement>('button'),
    ];
    for (const button of this.allyCameraButtons) {
      const key = button.dataset.allyCamera!;
      button.addEventListener('click', (event) => {
        if (this.paused || this.modal) return;
        const ally = cameraKeyTarget(this.world, key);
        if (!ally) return;
        this.view.locked = false;
        this.view.recenter(ally);
        if (event.detail > 0) this.view.renderer.domElement.focus({ preventScroll: true });
      });
    }
    this.tip = document.createElement('div');
    this.tip.className = 'tooltip';
    this.tip.id = 'ability-tooltip';
    this.tip.setAttribute('role', 'tooltip');
    this.tip.hidden = true;
    this.root.append(this.tip);
    this.itemTooltip = new ScoreboardItemTooltip(this.root);
    this.attackStatTooltip = new AttackStatTooltip(
      this.root,
      this.root.querySelector<HTMLElement>('[aria-label="Attack damage"]')!,
      world,
      () => this.modal === null
    );
    this.floating = document.createElement('div');
    this.floating.className = 'floating-layer';
    host.append(this.floating);
    this.mini = this.root.querySelector('#minimap')!;
    this.miniCtx = this.mini.getContext('2d')!;
    const bottom = this.root.querySelector<HTMLElement>('.hud-bottom')!;
    const championHud = bottom.querySelector<HTMLElement>('.champion-hud')!;
    const minimap = this.mini.parentElement!;
    this.updateBottomHudLayout = () => {
      const naturalWidth = championHud.offsetWidth;
      if (!naturalWidth) return;
      const gap = Number.parseFloat(getComputedStyle(bottom).getPropertyValue('--hud-gutter'));
      const sideBySide = getComputedStyle(championHud).gridRowStart === '1';
      const minimapBounds = minimap.getBoundingClientRect();
      const minimapWidth = sideBySide ? minimapBounds.width : 0;
      const available = bottom.clientWidth - minimapWidth - 2 * gap;
      const fit = String(Math.max(0, available) / naturalWidth);
      if (bottom.style.getPropertyValue('--champion-hud-fit') !== fit)
        bottom.style.setProperty('--champion-hud-fit', fit);
      const offset = `${Math.max(0, this.root.clientHeight - minimapBounds.bottom)}px`;
      if (this.root.style.getPropertyValue('--minimap-bottom-offset') !== offset)
        this.root.style.setProperty('--minimap-bottom-offset', offset);
      const clearance = `${Math.ceil(this.root.clientHeight - championHud.getBoundingClientRect().top)}px`;
      if (this.root.style.getPropertyValue('--shop-hud-clearance') !== clearance)
        this.root.style.setProperty('--shop-hud-clearance', clearance);
      const { width } = this.mini.getBoundingClientRect();
      if (width > 0 && this.minimapDisplayWidth !== width) {
        this.minimapDisplayWidth = width;
        this.drawMinimap();
      }
    };
    let fitFrame = 0;
    const bottomResize = new ResizeObserver(() => {
      if (fitFrame) return;
      fitFrame = requestAnimationFrame(() => {
        fitFrame = 0;
        this.updateBottomHudLayout();
        this.positionTooltip();
      });
    });
    bottomResize.observe(this.root);
    bottomResize.observe(championHud, { box: 'border-box' });
    bottomResize.observe(minimap, { box: 'border-box' });
    this.abort.signal.addEventListener(
      'abort',
      () => {
        bottomResize.disconnect();
        cancelAnimationFrame(fitFrame);
      },
      { once: true }
    );
    this.renderedHeroKey = this.heroIdentityKey();
    this.bind();
    this.root.querySelector<HTMLButtonElement>('#practice-button')!.hidden =
      world.matchMode === 'lanes';
    this.updateCameraButton();
    this.updateSoundButton();
    this.applySettingsToHud(this.currentSettings(), false);
    this.updateGold();
    this.updateResourceMeter('health-text', Math.ceil(world.hero.hp), Math.ceil(world.hero.maxHp));
    this.updateResourceMeter(
      'mana-text',
      Math.floor(world.hero.mana),
      Math.floor(world.hero.maxMana)
    );
  }
  private heroIdentityKey(): string {
    return `${this.world.hero.champion}:${this.world.player.summoners.d}:${this.world.player.summoners.f}`;
  }
  private championSubtitle(champion: ChampionIdentity): string {
    if (isOriginalChampion(champion)) return ORIGINAL_LINEUP[champion].subtitle.toUpperCase();
    if (champion === 'garen') return 'THE MIGHT OF DEMACIA';
    if (champion === 'lux') return 'THE LADY OF LUMINOSITY';
    if (champion === 'leona') return 'THE RADIANT DAWN';
    if (champion === 'ahri') return 'THE NINE-TAILED FOX';
    if (champion === 'masteryi') return 'THE WUJU BLADESMAN';
    if (champion === 'darius') return 'THE HAND OF NOXUS';
    if (champion === 'vi') return 'THE PILTOVER ENFORCER';
    if (champion === 'ezreal') return 'THE PRODIGAL EXPLORER';
    if (champion === 'morgana') return 'THE FALLEN';
    return 'THE FROST ARCHER';
  }
  private championPassiveWidget(champion: ChampionIdentity): string {
    if (isOriginalChampion(champion)) {
      const passive = ORIGINAL_LINEUP[champion].passive;
      return `<span id="original-passive" class="essence-counter" tabindex="0" title="${passive.description}" aria-label="${passive.name}. ${passive.description}">0 / 3</span>`;
    }
    if (champion === 'ashe')
      return '<div class="focus-pips" aria-label="Focus stacks"><i></i><i></i><i></i><i></i></div>';
    if (champion === 'ahri')
      return '<span id="ahri-essence" class="essence-counter" tabindex="0" aria-label="Essence Theft, 0 of 9 kills">0 / 9</span>';
    if (champion === 'masteryi')
      return '<span id="masteryi-double-strike" class="essence-counter yi-double-strike" tabindex="0" aria-label="Double Strike, 0 of 3 stacks"><img src="assets/icons/MasterYi_Passive1.png" alt=""><b>0 / 3</b></span>';
    return '';
  }
  setWorld(world: World, replaying = false): void {
    const controlsChanged =
      this.world.hero.champion !== world.hero.champion || this.replaying !== replaying;
    this.dummyChallenge.dismiss();
    this.updateChallenge();
    this.world = world;
    this.queuedShopItem = null;
    window.clearTimeout(this.shopPingTimer);
    this.shopPingStatus.textContent = '';
    this.shopRecipeSelection = null;
    this.replaying = replaying;
    this.updateGold();
    this.attackStatTooltip.setWorld(world);
    this.hoveredAbility = null;
    this.focusedAbility = null;
    this.refreshTooltip();
    this.itemTooltip.clear();
    this.syncEventsToCurrentTick();
    const identitySpan = this.root.querySelector<HTMLElement>('.match-identity div > span')!;
    const modeText = world.matchMode === 'lanes' ? '5V5 MATCH' : 'PRACTICE TOOL';
    const tagText = replaying ? 'REPLAY' : this.rosterPlaytest ? 'ROSTER PLAYTEST' : 'LOCAL MATCH';
    identitySpan.innerHTML = `${modeText} <i>•</i> ${tagText}`;
    this.root.querySelector<HTMLButtonElement>('#practice-button')!.hidden =
      replaying || world.matchMode === 'lanes';
    this.root.querySelector<HTMLButtonElement>('#shop-button')!.disabled = replaying;
    const scoreboardTitle = this.root.querySelector<HTMLElement>('.scoreboard-title');
    if (scoreboardTitle)
      scoreboardTitle.textContent = world.matchMode === 'lanes' ? '5V5 MATCH' : 'PRACTICE MATCH';
    const nextHeroKey = this.heroIdentityKey();
    if (nextHeroKey !== this.renderedHeroKey) {
      this.renderedHeroKey = nextHeroKey;
      this.invalidateHudElementCache();
      const champion = world.hero.champion ?? 'ashe';
      const portrait = this.root.querySelector<HTMLImageElement>('.champion-portrait img')!;
      portrait.src = `assets/icons/${champion}.png`;
      portrait.alt = championProfile(champion).name;
      this.root.querySelector<HTMLElement>('.champion-title')!.innerHTML =
        `<strong>${championProfile(champion).name.toUpperCase()}</strong><span>${this.championSubtitle(champion)}</span>${this.championPassiveWidget(champion)}`;
      this.root.querySelector<HTMLElement>('.resource.mana')!.hidden = champion === 'garen';
      this.root.querySelector<HTMLElement>('.resource.garen-resource')!.hidden =
        champion !== 'garen';
      this.root.querySelector<HTMLElement>('.ability-row')!.innerHTML =
        `${(['q', 'w', 'e', 'r'] as Ability[]).map((a) => this.abilityMarkup(a)).join('')}<div class="summoners">${(['d', 'f'] as Ability[]).map((a) => this.abilityMarkup(a)).join('')}</div>`;
      this.bindAbilityButtons();
    }
    if (controlsChanged) this.applySettingsToHud(this.currentSettings(), false);
  }
  syncEventsToCurrentTick(): void {
    this.lastEventId = Math.max(0, ...this.world.events.map((event) => event.id));
    this.lastSecond = -1;
    this.lastWelcomeTick = -1;
    this.lastInventory = '';
    this.scoreboardRows = new ScoreboardRows();
    this.floating.replaceChildren();
    this.playerImmobilized = this.isPlayerImmobilized();
    this.clearScreenFlash();
  }
  private clearScreenFlash(): void {
    for (const animation of this.screenFlash.getAnimations()) animation.cancel();
  }
  private isPlayerImmobilized(): boolean {
    const { hero, tick } = this.world;
    return this.world.alive(hero) &&
      (hero.stunUntil > tick || hero.rootUntil > tick || (hero.charm?.endTick ?? 0) > tick);
  }
  setReplayState(state: ReplayHudState | null): void {
    const bar = this.root.querySelector<HTMLElement>('#replay-bar')!;
    if (!state || !state.active) {
      bar.hidden = true;
      return;
    }
    bar.hidden = false;
    const formatClock = (ticks: number) => {
      const totalSeconds = Math.max(0, Math.floor(ticks / TICK_RATE));
      const m = String(Math.floor(totalSeconds / 60)).padStart(2, '0');
      const s = String(totalSeconds % 60).padStart(2, '0');
      return `${m}:${s}`;
    };
    const verify = bar.querySelector<HTMLElement>('#replay-verify')!;
    if (state.error) {
      verify.textContent = state.error;
      verify.classList.add('error');
    } else {
      verify.textContent = `✓ ${state.verifiedCheckpoints}/${state.totalCheckpoints} hashes`;
      verify.classList.remove('error');
    }
    bar.querySelector<HTMLElement>('#replay-time')!.textContent =
      `${formatClock(state.currentTick)} / ${formatClock(state.endTick)}`;
    const playBtn = bar.querySelector<HTMLButtonElement>('#replay-play-btn')!;
    const label = state.playing ? 'Pause' : 'Play';
    if (playBtn.textContent !== label) playBtn.textContent = label;
    const aria = state.playing ? 'Pause replay' : 'Play replay';
    if (playBtn.getAttribute('aria-label') !== aria) playBtn.setAttribute('aria-label', aria);
    bar.querySelectorAll<HTMLButtonElement>('[data-replay-speed]').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(Number(btn.dataset.replaySpeed) === state.speed));
    });
  }
  dispose(): void {
    this.offlineCleanup?.();
    this.offlineCleanup = null;
    this.releaseMinimapCamera();
    this.abort.abort();
    this.attackStatTooltip.dispose();
    this.itemTooltip.dispose();
    this.floating.remove();
    this.root.remove();
  }
  private spellSpec(a: Ability) {
    if (
      isSummonerSlot(a) ||
      this.world.hero.champion === 'ahri' ||
      this.world.hero.champion === 'masteryi' ||
      isMilestone6Champion(this.world.hero.champion) ||
      isOriginalChampion(this.world.hero.champion)
    )
      return this.world.abilitySpec(a);
    if (this.world.hero.champion === 'garen' && isGarenSpell(a)) return GAREN_SPELLS[a];
    if (this.world.hero.champion === 'leona' && isLeonaSpell(a)) return LEONA_HUD_SPELLS[a];
    return this.world.hero.champion === 'lux' && isLuxSpell(a) ? LUX_SPELLS[a] : ABILITIES[a];
  }
  private isLuxRecast(a: Ability): boolean {
    return this.world.hero.champion === 'lux' && a === 'e' && instantSpell(this.world, a);
  }
  private isGarenRecast(a: Ability): boolean {
    return this.world.hero.champion === 'garen' && a === 'e' && !!this.world.player.garenE;
  }
  private tooltipResources(a: Ability) {
    if (this.isLuxRecast(a)) return { mana: 0, cooldownSeconds: 0 };
    if (a === 'd' || a === 'f' || this.world.abilityRank(a)) return this.world.abilityResources(a);
    if (
      isMilestone6Champion(this.world.hero.champion) ||
      isOriginalChampion(this.world.hero.champion)
    ) {
      const spec = this.world.abilitySpec(a);
      return {
        mana: spec.cost,
        cooldownSeconds: (spec.cooldown * 100) / (100 + this.world.abilityHaste()),
      };
    }
    if (this.world.hero.champion === 'masteryi' && isMasterYiSpell(a)) {
      const preview = masterYiPreviewResources(a);
      return {
        ...preview,
        cooldownSeconds: (preview.cooldownSeconds * 100) / (100 + this.world.abilityHaste()),
      };
    }
    if (this.world.hero.champion === 'ahri' && isAhriSpell(a)) {
      const preview = ahriPreviewResources(a);
      return {
        ...preview,
        cooldownSeconds: (preview.cooldownSeconds * 100) / (100 + this.world.abilityHaste()),
      };
    }
    if (this.world.hero.champion === 'leona' && isLeonaSpell(a)) {
      const preview = leonaPreviewResources(a);
      return {
        ...preview,
        cooldownSeconds: (preview.cooldownSeconds * 100) / (100 + this.world.abilityHaste()),
      };
    }
    if (this.world.hero.champion === 'lux' && isLuxSpell(a)) {
      const preview = luxPreviewResources(a);
      return {
        ...preview,
        cooldownSeconds: (preview.cooldownSeconds * 100) / (100 + this.world.abilityHaste()),
      };
    }
    if (this.world.hero.champion === 'garen' && isGarenSpell(a)) {
      const preview = garenPreviewResources(a);
      return {
        ...preview,
        cooldownSeconds: (preview.cooldownSeconds * 100) / (100 + this.world.abilityHaste()),
      };
    }
    const preview = asheSpellResources(a, 1);
    return {
      ...preview,
      cooldownSeconds: (preview.cooldownSeconds * 100) / (100 + this.world.abilityHaste()),
    };
  }
  private currentSettings(): PlayerSettings {
    return this.actions.playerSettings?.() ?? defaultPlayerSettings(false);
  }
  canCastFromHud(): boolean {
    return (
      !this.replaying && !this.paused && !this.modal && !this.currentSettings().disableHudSpellClick
    );
  }
  private controlsSettings(settings = this.currentSettings()): PlayerSettings {
    return this.replaying ? settings : settingsForChampion(settings, this.world.hero.champion);
  }
  private editingChampion(): ChampionIdentity | null {
    return this.editChampionControls && !this.replaying ? (this.world.hero.champion ?? 'ashe') : null;
  }
  private saveSettings(next: PlayerSettings): PlayerSettings {
    const saved = this.actions.updatePlayerSettings?.(next) ?? next;
    this.applySettingsToHud(saved);
    return saved;
  }
  toggleFpsDisplay(): boolean {
    const settings = this.currentSettings();
    return this.saveSettings({ ...settings, showFpsDisplay: !settings.showFpsDisplay }).showFpsDisplay;
  }
  applySettingsToHud(settings: PlayerSettings, redrawMinimap = true): void {
    settings = this.controlsSettings(settings);
    const doc = document.documentElement;
    if (settings.colorVision === 'default') delete doc.dataset.colorVision;
    else doc.dataset.colorVision = settings.colorVision;
    if (settings.reducedMotion) doc.dataset.reducedMotion = 'true';
    else delete doc.dataset.reducedMotion;
    doc.style.setProperty('--hud-scale', String(settings.hudScale));
    this.root.style.setProperty('--minimap-scale', String(settings.minimapScale / 100));
    this.root.style.setProperty('--shop-scale', String(settings.shopScale / 100));
    doc.style.setProperty('--text-scale', String(settings.textScale));
    this.root.dataset.colorVision = settings.colorVision;
    this.root.dataset.reducedMotion = String(settings.reducedMotion);
    this.root.dataset.hudAnimations = String(settings.hudAnimations);
    this.root.querySelector<HTMLElement>('#fps')!.hidden = !settings.showFpsDisplay;
    const lastFlash = this.screenFlash.dataset.kind;
    if (
      settings.reducedMotion ||
      (lastFlash === 'damage' && !settings.screenFlashOnDamage) ||
      (lastFlash === 'loss-of-control' && !settings.screenFlashOnLossOfControl)
    ) this.clearScreenFlash();
    this.root.dataset.spellCosts = String(settings.showSpellCosts);
    this.root.dataset.cooldownDisplay = settings.abilityCooldownDisplay;
    this.root.dataset.minimapSide = settings.showMinimapOnLeft ? 'left' : 'right';
    this.root.dataset.scoreboardMirrored = String(settings.mirrorScoreboardLayout);
    this.updateBottomHudLayout();
    const teamFramesParent = settings.showTeamFramesOnLeft ? this.root : this.mini.parentElement!;
    if (this.allyCameraGroup.parentElement !== teamFramesParent)
      teamFramesParent.prepend(this.allyCameraGroup);
    this.view.showHealthBars = settings.showHealthBars;
    this.view.nameplateMode = settings.nameplateMode;
    this.view.showLossOfControlUi = settings.showLossOfControlUi;
    this.view.showAttackRange = settings.showAttackRange;
    this.view.lineMissileDisplay = settings.lineMissileDisplay;
    this.mini.setAttribute(
      'aria-label',
      this.replaying || !settings.allowMinimapMovement
        ? 'Minimap. Left-click or drag to move the camera.'
        : 'Minimap. Left-click or drag to move the camera; right-click to move your champion.'
    );
    for (const slot of SPELL_CAST_SLOTS) {
      const label = formatKeybinding(settings.keybindings[slot]);
      const kbd = this.root.querySelector<HTMLElement>(`button[data-ability="${slot}"] kbd`);
      if (kbd) kbd.textContent = label;
      const learn = this.root.querySelector<HTMLButtonElement>(`button[data-learn="${slot}"]`);
      if (learn) learn.title = `Upgrade ${label} (Ctrl+${label})`;
    }
    const trinketSpan = this.root.querySelector<HTMLElement>('#trinket > span');
    if (trinketSpan) trinketSpan.textContent = formatKeybinding(settings.keybindings.trinket);
    const shopBtn = this.root.querySelector<HTMLButtonElement>('#shop-button');
    if (shopBtn) {
      const shopKey = formatKeybinding(settings.keybindings.shop);
      shopBtn.title = `Open shop (${shopKey})`;
      shopBtn.setAttribute('aria-keyshortcuts', `${shopKey} ${SHOP_PING_KEYS}`);
      const kbd = shopBtn.querySelector('kbd');
      if (kbd) kbd.textContent = shopKey;
    }
    const camBtn = this.root.querySelector<HTMLButtonElement>('#camera-button');
    if (camBtn) {
      const camKey = formatKeybinding(settings.keybindings.cameraLock);
      camBtn.title = `${this.view.locked ? 'Unlock' : 'Lock'} camera (${camKey})`;
    }
    this.lastInventory = '';
    if (redrawMinimap) this.drawMinimap();
  }
  private abilityMarkup(a: Ability): string {
    const spec = this.spellSpec(a);
    const label = formatKeybinding(this.controlsSettings().keybindings[a]);
    const button = `<button class="ability ${a === 'd' || a === 'f' ? 'summoner' : ''}" data-ability="${a}" aria-label="${spec.name}"><img src="assets/icons/${spec.icon}.png" alt=""><span class="cooldown-shade"></span><span class="cooldown-text"></span><kbd>${label}</kbd><span class="ability-cost">${spec.cost || ''}</span>${(a === 'e' && this.world.hero.champion === 'ashe') || (a === 'r' && this.world.hero.champion === 'ahri') || this.world.summonerSpell(a) === 'smite' ? '<span class="ability-charges" aria-hidden="true"></span><span class="ability-recharge" aria-hidden="true"><i></i></span>' : ''}</button>`;
    if (a === 'd' || a === 'f') return button;
    return `<div class="ability-slot">${button}<button class="spell-learn" data-learn="${a}" aria-label="Upgrade ${spec.name}" title="Upgrade ${label} (Ctrl+${label})" hidden></button><span class="spell-ranks" aria-hidden="true">${Array.from({ length: a === 'r' ? 3 : 5 }, () => '<i></i>').join('')}</span></div>`;
  }
  private positionTooltip(): void {
    if (this.tip.hidden) return;
    const button = this.root.querySelector<HTMLElement>(
      `button[data-ability="${this.tip.dataset.tooltipAbility}"]`
    );
    if (!button) return;
    positionTooltip(this.tip, button, 14);
    // A tooltip over the practice controls must only take input if it needs scrolling.
    this.tip.style.pointerEvents = this.tip.scrollHeight > this.tip.clientHeight ? 'auto' : 'none';
  }
  private abilityDescription(ability: Ability): string {
    const learned = this.world.abilityRank(ability);
    return `${learned ? '' : 'This ability has not been learned. Rank 1 preview: '}${this.rankedAbilityDescription(ability, Math.max(1, learned))}`;
  }
  private rankedAbilityDescription(ability: Ability, rank: number): string {
    if (this.world.summonerSpell(ability) === 'smite') {
      const p = ownedCompanion(this.world, this.world.player.id);
      if (p) {
        const stage = companionStage(p.fed);
        const passive =
          p.kind === 'gustwalker'
            ? 'Gain 30% Move Speed in brush, decaying over 1.5 seconds after leaving. Large monster kills grant 45% Move Speed, decaying over 1.5 seconds.'
            : p.kind === 'mosstomper'
              ? `Gain a ${mosstomperShield(this.world.player.level)} shield after large monster kills or 10 seconds out of combat.`
              : 'Gain 3 Ember every 0.5 seconds, up to 100. At 100, your next Attack or Ability hit on an enemy champion burns nearby enemies for 5% max health true damage over 4 seconds and slows by 30%, decaying over 3 seconds. Large monster kills ready this immediately.';
        return `Deal ${companionSmiteDamage(p.fed)} true damage to a large or medium monster or enemy lane minion.${stage > 0 ? ' Against champions, deal 40 true damage and slow by 20% for 2 seconds.' : ''}${stage === 2 ? ' Damages monsters within 425 units of the target.' : ''} Companion fed ${p.fed}/35 treats. Regains one charge every 90 seconds. ${stage === 2 ? passive : `At full growth: ${passive}`}`;
      }
      return `${SUMMONERS.smite.description} Regains one charge every ${SUMMONER_SMITE.rechargeSeconds} seconds. Purchase a jungle companion and feed it to upgrade Smite.`;
    }
    if (this.world.hero.champion === 'garen' && isGarenSpell(ability)) {
      const h = this.world.hero;
      const bonusHealth = Math.max(
        0,
        h.maxHp - GAREN.hp - GAREN.hpGrowth * growthAtLevel(this.world.player.level)
      );
      return garenDescription(
        ability,
        rank,
        h.damage,
        bonusHealth,
        garenEStrikes(this.world.player.level)
      );
    }
    if (this.world.hero.champion === 'masteryi' && isMasterYiSpell(ability)) {
      const h = this.world.hero;
      const base =
        MASTER_YI.damage + MASTER_YI.damageGrowth * growthAtLevel(this.world.player.level);
      return masterYiDescription(
        ability,
        rank,
        h.damage,
        Math.max(0, h.damage - base),
        this.world.abilityPower()
      );
    }
    if (this.world.hero.champion === 'ahri' && isAhriSpell(ability))
      return ahriDescription(ability, rank, this.world.abilityPower());
    if (this.world.hero.champion === 'lux' && isLuxSpell(ability))
      return luxDescription(ability, rank, this.world.abilityPower(), this.world.player.level);
    if (this.world.hero.champion === 'leona' && isLeonaSpell(ability))
      return leonaDescription(ability, rank, this.world.abilityPower(), this.world.player.level);
    if (
      (isMilestone6Champion(this.world.hero.champion) ||
        isOriginalChampion(this.world.hero.champion)) &&
      ability !== 'd' &&
      ability !== 'f'
    )
      return this.world.abilitySpec(ability).description;
    if (ability === 'q') {
      const values = asheFocusValues(rank);
      return `Build 4 Focus with attacks. Consume Focus to gain ${Math.round(values.bonusAttackSpeed * 100)}% attack speed for ${ASHE_Q.durationSeconds} seconds and empower attacks to deal ${Math.round(values.damageMultiplier * 100)}% damage. Activating resets your attack timer.`;
    }
    if (ability === 'e')
      return `Send a hawk that reveals its route, then grants destination vision for ${ASHE_E.visionSeconds} seconds. Stores ${ASHE_E.maximumCharges} charges, restoring one every ${Number(((asheHawkshotValues(rank).rechargeSeconds * 100) / (100 + this.world.abilityHaste())).toFixed(2))} seconds.`;
    if (ability === 'w')
      return `Fire ${asheVolleyValues(rank, 0).arrows} frost arrows in a cone, dealing ${Math.round(this.world.volleyDamage(this.world.hero, rank))} physical damage before armor. Each enemy takes damage from one arrow and is slowed.`;
    if (ability === 'r')
      return crystalArrowDescription(this.world.crystalArrowDamage(this.world.hero, rank));
    if (this.world.summonerSpell(ability) === 'heal') {
      const base = this.world.summonerHealAmount();
      const self = this.world.summonerHealAmount(this.world.hero, this.world.hero);
      return `Restore up to ${Math.round(base)} health to yourself and one nearby allied champion. Both gain ${SUMMONER_HEAL.speedBonus * 100}% movement speed for ${SUMMONER_HEAL.speedDurationSeconds} second. Healing is reduced by ${100 - SUMMONER_HEAL.repeatHealMultiplier * 100}% on targets recently affected by Summoner Heal.${self < base ? ` Your healing is currently reduced to ${Math.round(self)}.` : ''}`;
    }
    return this.world.abilitySpec(ability).description;
  }
  private tooltipInstruction(ability: Ability): string {
    if (!this.world.abilityRank(ability) && ability !== 'd' && ability !== 'f') {
      const reason = this.world.spellLearningError(ability);
      return reason
        ? `Cannot learn yet: ${reason}.`
        : `Press Ctrl+${ability.toUpperCase()} to learn.`;
    }
    if (this.isLuxRecast(ability)) return 'Press E to detonate. No additional mana cost.';
    if (this.isGarenRecast(ability))
      return garenRecastLockTicks(this.world)
        ? 'Press E again after the first second to end Judgment.'
        : 'Press E to end Judgment. Its full cooldown then starts.';
    return this.spellInputInstruction(ability);
  }
  private spellInputInstruction(ability: Ability): string {
    const settings = this.controlsSettings();
    const key = formatKeybinding(settings.keybindings[ability]);
    if (instantSpell(this.world, ability))
      return settings.disableHudSpellClick ? `Press ${key} to cast.` : 'Press to cast';
    if (targetedSpell(this.world, ability)) return targetInstruction(this.world, ability, settings);
    const mode = effectiveSpellCastMode(this.world, ability, settings);
    if (mode === 'quick') return `Aim, then press ${key} to cast.`;
    if (mode === 'normal') return `Press ${key} to aim, then click to cast.`;
    return 'Hold the key to aim. Release to cast.';
  }
  private updateShopPurchases(): void {
    if (this.modal !== 'shop') return;
    const canShop = this.world.canShop();
    const quotes = new Map<string, ReturnType<typeof shopItemQuote>>();
    this.root.querySelectorAll<HTMLButtonElement>(shopPurchaseControls).forEach((button) => {
      const id = shopPurchaseItemId(button);
      let quote = quotes.get(id);
      const item = shopItems.get(id)!;
      if (!quote) {
        quote = shopItemQuote(this.world, item, canShop);
        quotes.set(id, quote);
      }
      const state = quote.state === 'ready' && this.buyingItem ? 'pending' : quote.state;
      const reason = quote.reason ?? (this.buyingItem ? 'Preparing purchase…' : null);
      const price = `◆ ${quote.cost}`;
      const locked = state === 'locked';
      if (button.dataset.purchaseState !== state) button.dataset.purchaseState = state;
      button.toggleAttribute('data-purchase-blocked', !!reason);
      const instruction = reason ?? 'Select item. Double-click or right-click to purchase.';
      if (button.dataset.quickBuy) {
        const title = `${item.name} · ${locked ? 'Item unavailable' : price}\n${item.description}\n${instruction}`;
        if (button.title !== title) button.title = title;
      } else if (button.dataset.purchaseReason !== instruction) {
        button.dataset.purchaseReason = instruction;
      }
      updateShopTilePrice(button, price, locked);
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-trinket]').forEach((button) => {
      const kind = button.dataset.trinket as TrinketKind;
      const reason =
        trinketSwapError(this.world, kind) ?? (this.buyingItem ? 'Preparing purchase…' : null);
      button.setAttribute('aria-disabled', String(!!reason));
      button.title =
        reason ??
        (kind === 'ward'
          ? 'Free. Place hidden wards that grant team vision.'
          : kind === 'farsight'
            ? 'Free (Level 9+). Place untargetable long-range vision up to 4,000 units away.'
            : 'Free. Scan for 8 seconds to reveal and disable enemy wards and warn of hidden champions.');
      const equipped = this.world.player.trinket.kind === kind;
      button.classList.toggle('equipped', equipped);
      updateShopTilePrice(button, 'Free', !equipped && this.world.player.level < TRINKETS[kind].minLevel);
      const label = `${TRINKETS[kind].name}${equipped ? ', equipped' : reason ? `, ${reason}` : ', free'}`;
      if (button.getAttribute('aria-label') !== label) button.setAttribute('aria-label', label);
    });
    const undoBtn = this.root.querySelector<HTMLButtonElement>('[data-action="undo-shop"]');
    if (undoBtn) {
      const canUndo = !this.buyingItem && !!this.world.player.itemState?.undoHistory.length && canShop;
      undoBtn.disabled = !canUndo;
    }
    this.updateShopSale();
    this.refreshShopRecipe?.();
    this.refreshShopCatalog?.(
      this.world.player.inventory,
      !!ownedCompanion(this.world, this.world.player.id),
      !!this.world.summonerSlot('smite'),
      quotes,
      this.world.player.itemState?.slotStacks
    );
  }
  private updateShopSale(): void {
    const sell = this.root.querySelector<HTMLButtonElement>('[data-confirm-sale]')!;
    if (this.shopSale && this.world.player.inventory[this.shopSale.slot] !== this.shopSale.item)
      this.shopSale = null;
    const selection = this.shopSale;
    const item = selection ? shopItems.get(selection.item)! : null;
    const reason = !item
      ? 'Select an owned item'
      : companionItemKind(item.id)
        ? 'Jungle companions cannot be sold'
        : this.buyingItem
          ? 'Preparing purchase…'
          : this.world.canShop()
            ? ''
            : 'Return to your fountain to sell items';
    const label = item && !companionItemKind(item.id) ? `Sell · ◆ ${item.sell}` : 'Sell';
    if (sell.textContent !== label) sell.textContent = label;
    sell.disabled = !!reason;
    sell.title = reason || `Sell ${item!.name}`;
    const ariaLabel = item && !companionItemKind(item.id) ? `Sell ${item.name} for ${item.sell} gold` : 'Sell';
    if (sell.getAttribute('aria-label') !== ariaLabel) sell.setAttribute('aria-label', ariaLabel);
    this.root.querySelectorAll<HTMLButtonElement>('[data-sell]').forEach((button) => {
      const pressed = String(!!selection && Number(button.dataset.sell) === selection.slot);
      if (button.getAttribute('aria-pressed') !== pressed) button.setAttribute('aria-pressed', pressed);
    });
    const inventory = this.root.querySelector('#inventory')!;
    const previous = inventory.querySelector('[data-shop-selected]');
    const next = selection ? inventory.children[selection.slot] : null;
    if (previous !== next) {
      previous?.removeAttribute('data-shop-selected');
      next?.setAttribute('data-shop-selected', '');
    }
  }
  private updateShopOwnedItems(): void {
    const owned = this.root.querySelector<HTMLElement>('.shop-owned');
    if (!owned) return;
    const stacks = this.world.player.itemState?.slotStacks ?? {};
    const count = maxInventorySlotsForQuest(this.world.player.roleQuest);
    const key = JSON.stringify({ inv: this.world.player.inventory, stacks, count });
    if (owned.dataset.inventory === key) return;
    const focused = owned.contains(document.activeElement)
      ? (document.activeElement as HTMLButtonElement)
      : null;
    const focusedSlot = Number(focused?.dataset.sell);
    const controls: HTMLElement[] = [];
    for (let slot = 0; slot < count; slot++) {
      const id = this.world.player.inventory[slot];
      const stackCount = stacks[slot] ?? 1;
      const slotKey = id ? `${id}:${stackCount}` : '';
      const previous = owned.children[slot] as HTMLElement | undefined;
      if (previous?.dataset.slotKey === slotKey) {
        controls.push(previous);
        continue;
      }
      if (id) {
        const item = shopItems.get(id)!;
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'shop-quick-icon';
        button.dataset.slotKey = slotKey;
        button.dataset.sell = String(slot);
        button.dataset.item = id;
        const label = `${item.name}${stackCount > 1 ? ` (${stackCount} stacked)` : ''}, slot ${slot + 1}`;
        button.setAttribute('aria-label', label);
        button.title = companionItemKind(id)
          ? `${label}. Jungle companions cannot be sold.`
          : `${label}. Right-click to sell for ${item.sell} gold.`;
        button.innerHTML = `<img src="assets/icons/${item.icon}.png" alt="">${stackCount > 1 ? `<b aria-hidden="true">${stackCount}</b>` : ''}`;
        controls.push(button);
      } else {
        const empty = document.createElement('span');
        empty.className = 'shop-quick-icon empty';
        empty.dataset.slotKey = '';
        empty.setAttribute('aria-hidden', 'true');
        controls.push(empty);
      }
    }
    controls.forEach((control, index) => {
      const previous = owned.children[index];
      if (!previous) owned.append(control);
      else if (previous !== control) previous.replaceWith(control);
    });
    while (owned.children.length > count) owned.lastElementChild!.remove();
    owned.dataset.inventory = key;
    if (focused && !focused.isConnected) {
      const buttons = [...owned.querySelectorAll<HTMLButtonElement>('button')];
      const next = buttons.find((button) => Number(button.dataset.sell) >= focusedSlot) ?? buttons.at(-1);
      (next ?? shopInventoryControl(this.root)).focus({ preventScroll: true });
    }
  }
  private bind(): void {
    const signal = this.abort.signal;
    window.addEventListener('resize', () => this.positionTooltip(), { signal });
    const inventory = this.root.querySelector<HTMLElement>('#inventory')!;
    inventory.addEventListener('mousedown', (event) => {
      // Shop shortcuts should not move focus out of the dialog.
      if (this.shopHudItemAction) event.preventDefault();
    });
    for (const eventName of ['click', 'contextmenu'] as const) {
      inventory.addEventListener(eventName, (event) => {
        const slot = (event.target as Element).closest<HTMLElement>('[data-inventory-item]');
        if (!slot || this.modal !== 'shop' || !this.shopHudItemAction) return;
        if (eventName === 'contextmenu') event.preventDefault();
        this.shopHudItemAction(
          { slot: Number(slot.dataset.inventorySlot), item: slot.dataset.inventoryItem! },
          eventName === 'contextmenu'
        );
      });
    }
    let dragged: { slot: number; item: string } | null = null;
    inventory.addEventListener('dragstart', (event) => {
      const slot = (event.target as HTMLElement).closest<HTMLElement>('[data-inventory-slot]');
      const index = Number(slot?.dataset.inventorySlot);
      const item = this.world.player.inventory[index];
      if (!slot || !item || this.replaying || this.modal || this.paused || this.world.winner) {
        event.preventDefault();
        return;
      }
      dragged = { slot: index, item };
      event.dataTransfer!.effectAllowed = 'move';
      event.dataTransfer!.setData('text/plain', String(index));
    });
    inventory.addEventListener('dragover', (event) => {
      if (!dragged || this.replaying || this.modal || this.paused) return;
      event.preventDefault();
      event.dataTransfer!.dropEffect = 'move';
    });
    inventory.addEventListener('drop', (event) => {
      event.preventDefault();
      const target = (event.target as HTMLElement).closest<HTMLElement>('[data-inventory-slot]');
      if (
        dragged &&
        target &&
        !this.replaying &&
        !this.modal &&
        !this.paused &&
        this.world.player.inventory[dragged.slot] === dragged.item
      ) {
        const error = this.world.moveItem(dragged.slot, Number(target.dataset.inventorySlot));
        if (error) this.toast(error);
      }
      dragged = null;
    });
    inventory.addEventListener('dragend', () => {
      dragged = null;
    });
    const on = (id: string, fn: () => void) =>
      this.root.querySelector(`#${id}`)!.addEventListener('click', fn);
    const pauseBtn = this.root.querySelector('#pause-button')!;
    pauseBtn.addEventListener('pointerenter', preloadPauseModalModules, { once: true });
    pauseBtn.addEventListener('focus', preloadPauseModalModules, { once: true });
    pauseBtn.addEventListener('click', () => this.toggleModal('pause'));
    on('shop-button', () => {
      if (this.replaying) return;
      if (this.modal !== 'shop' && this.queuedShopItem)
        this.shopRecipeSelection = { root: this.queuedShopItem, path: '0' };
      this.toggleModal('shop');
    });
    const shopButton = this.root.querySelector<HTMLButtonElement>('#shop-button')!;
    mountShopPing(shopButton, '#shop-button', () => {
      if (this.replaying || this.paused || this.modal) return;
      const item = this.queuedShopItem ? shopItems.get(this.queuedShopItem) : null;
      this.shopPingStatus.textContent = item
        ? shopItemPingMessage(this.world, item)
        : `${Math.floor(this.world.player.gold)} gold`;
      window.clearTimeout(this.shopPingTimer);
      this.shopPingTimer = window.setTimeout(() => {
        this.shopPingStatus.textContent = '';
      }, 6000);
    });
    const clearQueue = (event: Event) => {
      if (!this.queuedShopItem) return;
      event.preventDefault();
      this.queuedShopItem = null;
      this.updateGold();
      this.refreshShopRecipe?.();
    };
    shopButton.addEventListener('contextmenu', clearQueue);
    shopButton.addEventListener('keydown', (event) => {
      if (event.key === 'Delete') clearQueue(event);
    });
    on('help-button', () => this.toggleModal('help'));
    on('practice-button', () => {
      if (!this.replaying) this.toggleModal('practice');
    });
    on('camera-button', () => this.toggleCamera());
    on('sound-button', () => {
      this.sound = !this.sound;
      this.actions.sound(this.sound);
      this.updateSoundButton();
    });
    this.root.querySelector('#replay-bar')!.addEventListener('click', (event) => {
      const btn = (event.target as HTMLElement).closest<HTMLButtonElement>('button');
      if (!btn) return;
      const cmd = btn.dataset.replayCmd;
      if (cmd === 'toggle-play') this.actions.replayControl?.({ type: 'toggle-play' });
      else if (cmd === 'restart') this.actions.replayControl?.({ type: 'restart' });
      else if (cmd === 'back-5s')
        this.actions.replayControl?.({ type: 'seek-delta', deltaTicks: -5 * TICK_RATE });
      else if (cmd === 'forward-5s')
        this.actions.replayControl?.({ type: 'seek-delta', deltaTicks: 5 * TICK_RATE });
      else if (cmd === 'exit') this.actions.replayControl?.({ type: 'exit' });
      else if (btn.dataset.replaySpeed) {
        this.actions.replayControl?.({
          type: 'speed',
          speed: Number(btn.dataset.replaySpeed) as ReplaySpeed,
        });
      }
    });
    this.mini.addEventListener('contextmenu', (e) => e.preventDefault());
    this.mini.addEventListener('pointerdown', (e) => {
      if (this.modal || (this.paused && !this.replaying)) return;
      if (e.button === 2) {
        const point = this.minimapMovementPoint(e.clientX, e.clientY);
        if (!point) return;
        this.world.enqueue({
          type: 'order',
          unit: this.world.player.id,
          order: { type: e.shiftKey ? 'attackMove' : 'move', point },
        });
      } else if (e.button === 0 && e.isPrimary && this.minimapPointer === null) {
        const point = this.minimapPoint(e.clientX, e.clientY);
        if (!point) return;
        e.preventDefault();
        this.view.renderer.domElement.focus({ preventScroll: true });
        if (this.onMinimapCast?.(point)) return;
        this.minimapPointer = e.pointerId;
        this.mini.setPointerCapture(e.pointerId);
        this.view.locked = false;
        this.view.center = point;
      }
    });
    this.mini.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.minimapPointer) return;
      if (this.modal || (this.paused && !this.replaying) || !(e.buttons & 1)) {
        this.releaseMinimapCamera();
        return;
      }
      const bounds = this.mini.getBoundingClientRect();
      if (bounds.width <= 0 || bounds.height <= 0) return;
      const fraction = (value: number, start: number, size: number) =>
        Math.max(0, Math.min(1, (value - start) / size));
      const half = this.world.battlefield.half;
      this.view.locked = false;
      this.view.center = {
        x: (fraction(e.clientX, bounds.left, bounds.width) - 0.5) * half * 2,
        y: (fraction(e.clientY, bounds.top, bounds.height) - 0.5) * half * 2,
      };
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
      this.mini.addEventListener(type, (e) => {
        if (e.pointerId === this.minimapPointer) this.releaseMinimapCamera();
      });
    window.addEventListener('blur', () => this.releaseMinimapCamera(), { signal });
    this.bindAbilityButtons();
  }
  private bindAbilityButtons(): void {
    this.root.querySelectorAll<HTMLButtonElement>('[data-learn]').forEach((button) => {
      button.addEventListener('click', () => {
        if (this.replaying || this.paused || this.modal) return;
        this.world.enqueue({
          type: 'learn',
          unit: this.world.player.id,
          ability: button.dataset.learn as 'q' | 'w' | 'e' | 'r',
        });
      });
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-ability]').forEach((button) => {
      const ability = button.dataset.ability as Ability;
      button.addEventListener('pointerenter', () => {
        this.hoveredAbility = button;
        this.refreshTooltip(button);
      });
      button.addEventListener('pointerleave', () => {
        if (this.hoveredAbility === button) this.hoveredAbility = null;
        this.refreshTooltip();
      });
      button.addEventListener('focus', () => {
        this.focusedAbility = button;
        this.refreshTooltip(button);
      });
      button.addEventListener('blur', () => {
        if (this.focusedAbility === button) this.focusedAbility = null;
        this.refreshTooltip();
      });
      button.addEventListener('click', () => {
        if (!this.canCastFromHud()) return;
        if (instantSpell(this.world, ability)) {
          this.onInstantCast?.();
          this.world.enqueue({
            type: 'cast',
            unit: this.world.player.id,
            ability,
            point: this.world.hero,
          });
        } else this.toast(this.spellInputInstruction(ability));
      });
    });
  }
  private refreshTooltip(preferred?: HTMLButtonElement): void {
    const current = [this.hoveredAbility, this.focusedAbility].find(
      (button) => button && button.dataset.ability === this.tip.dataset.tooltipAbility
    );
    const button = preferred ?? current ?? this.hoveredAbility ?? this.focusedAbility;
    this.root
      .querySelectorAll('[aria-describedby="ability-tooltip"]')
      .forEach((element) => element.removeAttribute('aria-describedby'));
    if (this.modal || !button) {
      this.tip.hidden = true;
      delete this.tip.dataset.tooltipAbility;
      return;
    }
    const ability = button.dataset.ability as Ability;
    const spec = this.spellSpec(ability);
    const resources = this.tooltipResources(ability);
    this.tip.dataset.tooltipResources = JSON.stringify(resources);
    this.tip.innerHTML = `<span class="tooltip-key">${ability.toUpperCase()}</span><strong>${spec.name}</strong><div class="tooltip-meta">${resources.mana ? `${resources.mana} MANA` : 'NO COST'} <span>·</span> ${resources.cooldownSeconds ? `${Number(resources.cooldownSeconds.toFixed(2))}s COOLDOWN` : 'NO COOLDOWN'}</div><p>${this.abilityDescription(ability)}</p><small>${this.tooltipInstruction(ability)}</small>`;
    this.tip.dataset.tooltipAbility = ability;
    this.tip.dataset.tooltipRank = String(this.world.abilityRank(ability));
    this.tip.hidden = false;
    button.setAttribute('aria-describedby', this.tip.id);
    this.positionTooltip();
  }
  toggleCamera(): void {
    this.view.locked = !this.view.locked;
    if (this.view.locked) this.view.recenterLockedCamera(this.world.hero);
    this.updateCameraButton();
  }
  private updateSoundButton(): void {
    const button = this.root.querySelector<HTMLButtonElement>('#sound-button')!;
    button.classList.toggle('off', !this.sound);
    button.setAttribute('aria-pressed', String(this.sound));
    button.title = this.sound ? 'Mute sound' : 'Unmute sound';
  }
  private updateGold(): void {
    const gold = String(Math.floor(this.world.player.gold));
    const text = this.root.querySelector<HTMLElement>('#gold')!;
    if (text.textContent !== gold) text.textContent = gold;
    const button = this.root.querySelector<HTMLButtonElement>('#shop-button')!;
    button.toggleAttribute('data-shop-in-range', !this.replaying && this.world.canShop());
    const queued = this.queuedShopItem ? shopItems.get(this.queuedShopItem)! : null;
    const icon = button.querySelector<HTMLElement>('.shop-queue-icon')!;
    if (icon.hidden === !!queued) {
      icon.hidden = !queued;
      button.querySelector<HTMLElement>('.shop-gold-mark')!.hidden = !!queued;
    }
    let label = `Open item shop, ${gold} gold`;
    const key = button.querySelector('kbd')!.textContent;
    let title = `Open shop (${key}). Alt/Ctrl-click or Alt/Ctrl+Enter to ping gold.`;
    if (queued) {
      const { remaining, percent } = queuedItemProgress(this.world, queued);
      const progress = `${percent}%`;
      const src = `assets/icons/${queued.icon}.png`;
      const image = icon.querySelector('img')!;
      if (image.getAttribute('src') !== src) image.src = src;
      if (icon.style.getPropertyValue('--queue-progress') !== progress)
        icon.style.setProperty('--queue-progress', progress);
      icon.classList.toggle('ready', remaining === 0);
      const status = remaining ? `${remaining} gold needed` : 'enough gold';
      label = `Open queued recipe: ${queued.name}, ${status}. ${gold} gold available`;
      title = `${queued.name} · ${status}. Alt/Ctrl-click or Alt/Ctrl+Enter to ping. Right-click or press Delete to clear.`;
    }
    if (button.title !== title) button.title = title;
    if (button.getAttribute('aria-label') !== label) button.setAttribute('aria-label', label);
  }
  private updateResourceMeter(id: string, value: number, maximum: number): void {
    const text = this.byId(id)!;
    const display = `${value} / ${maximum}`;
    if (text.textContent !== display) text.textContent = display;
    const meter = text.parentElement!;
    const now = String(Math.max(0, Math.min(maximum, value)));
    if (meter.getAttribute('aria-valuenow') !== now) meter.setAttribute('aria-valuenow', now);
    const max = String(maximum);
    if (meter.getAttribute('aria-valuemax') !== max) meter.setAttribute('aria-valuemax', max);
  }
  private updateCameraButton(): void {
    const button = this.byId<HTMLButtonElement>('camera-button')!;
    button.classList.toggle('active', this.view.locked);
    const pressed = String(this.view.locked);
    if (button.getAttribute('aria-pressed') !== pressed)
      button.setAttribute('aria-pressed', pressed);
    const key = formatKeybinding(this.controlsSettings().keybindings.cameraLock);
    const title = `${this.view.locked ? 'Unlock' : 'Lock'} camera (${key})`;
    if (button.title !== title) button.title = title;
  }
  setGraphicsState(state: Hud['graphicsState']): void {
    this.graphicsState = state;
    this.modal = null;
    this.toggleModal(
      state ? 'graphics' : !this.replaying && this.world.winner ? 'result' : 'pause'
    );
    this.focusModal();
  }
  focusModal(): void {
    this.root.querySelector<HTMLElement>('.game-dialog')?.focus();
  }
  private isResultSubmenu(which: string | null): boolean {
    return (
      which === 'match-history' ||
      (which === 'new-match' &&
        !!this.world.battlefield.publicRift &&
        this.world.matchMode === 'lanes')
    );
  }
  toggleModal(which: string): void {
    if (this.replacingMatch && which !== 'graphics') return;
    if (this.graphicsState && which !== 'graphics') return;
    if (
      !this.replaying &&
      this.world.winner &&
      which !== 'result' &&
      !this.isResultSubmenu(which) &&
      which !== 'graphics' &&
      which !== 'replay'
    )
      return;
    this.releaseMinimapCamera();
    if (this.modal === which) {
      this.closeModal();
      return;
    }
    this.offlineCleanup?.();
    this.offlineCleanup = null;
    this.keybindCleanup?.();
    this.keybindCleanup = null;
    this.capturingKeybind = false;
    this.refreshShopRecipe = null;
    this.refreshShopCatalog = null;
    this.shopHudItemAction = null;
    this.shopSale = null;
    this.modal = which;
    this.updateHudInventory();
    this.itemTooltip.clear();
    this.attackStatTooltip.refresh();
    this.hoveredAbility = null;
    this.focusedAbility = null;
    this.refreshTooltip();
    const backdrop = this.root.querySelector<HTMLDivElement>('#modal')!;
    backdrop.hidden = false;
    const playerChoices: readonly ChampionIdentity[] = this.world.battlefield.publicRift
      ? PLAYABLE_CHAMPIONS
      : this.world.battlefield.developmentRosterBots
        ? ['ashe', 'lux', 'garen', 'masteryi', 'leona', 'ahri']
        : ['ashe', 'lux'];
    const historyButton = this.world.battlefield.publicRift
      ? '<button class="menu-button" data-action="match-history">Match history</button>'
      : '';
    const currentChampion = this.world.hero.champion;
    let chosenChampion: ChampionIdentity =
      currentChampion && playerChoices.includes(currentChampion) ? currentChampion : 'ashe';
    let chosenDifficulty: BotDifficulty = this.world.botDifficulty;
    let runesCustomized = !!this.world.player.runeState;
    let chosenRunes: RuneLoadout = this.world.player.runeState
      ? {
          keystone: this.world.player.runeState.loadout.keystone,
          secondary: this.world.player.runeState.loadout.secondary,
          shards: { ...this.world.player.runeState.loadout.shards },
        }
      : defaultRuneLoadoutForRole(PLAYER_CHAMPION_ROLES[chosenChampion]);
    const isJunglerChoice = (champ: ChampionIdentity) => PLAYER_CHAMPION_ROLES[champ] === 'jungle';
    const laneDescription = () =>
      this.world.battlefield.publicRift
        ? `Play ${championProfile(chosenChampion).name} in ${ROLE_LABELS[PLAYER_CHAMPION_ROLES[chosenChampion]].toLowerCase()} in a ten-champion match.${isOriginalChampion(chosenChampion) ? ' Your allies fill out the original lineup.' : ''}${isJunglerChoice(chosenChampion) ? ' Equip Smite to buy a jungle companion.' : ''}`
        : this.world.battlefield.developmentRosterBots
          ? `Play ${championProfile(chosenChampion).name} in ${ROLE_LABELS[PLAYER_CHAMPION_ROLES[chosenChampion]].toLowerCase()} with four allied bots against five opponents. Your champion takes that allied position in the ${this.rosterPlaytest ? 'playtest' : 'development'} roster. Jungle bots use Smite and a paid companion.${chosenChampion === 'masteryi' ? ' Smite is required to buy your own jungle companion.' : ''} Major objectives and complete team strategy are in development.`
          : `Play ${chosenChampion === 'lux' ? 'Lux in mid' : 'Ashe in bottom lane'} with four allied bots against five opponents. Each team has top, jungle, mid, bottom and support assignments. Jungle bots use Smite and a companion. Ashe and Lux are selectable here; major objectives and complete team strategy are in development.`;
    const canPractice = () =>
      !!this.world.battlefield.publicRift || chosenChampion === 'ashe' || chosenChampion === 'lux';
    const practiceDescription = () =>
      canPractice()
        ? 'Train with a sparring partner, target dummy and practice tools. Rift jungle camps and Scuttlers follow their normal spawn calendars.'
        : 'Choose Ashe or Lux for practice in this trial.';
    const chosenSummoners = { ...this.world.player.summoners };
    const championButtons = (original: boolean) =>
      playerChoices
        .filter((champion) => isOriginalChampion(champion) === original)
        .map(
          (champion) =>
            `<button class="menu-button" data-action="${original ? 'choose-original-champion' : 'choose-champion'}" data-champion="${champion}" aria-pressed="${champion === chosenChampion}"><img src="assets/icons/${champion}.png" alt=""><span>${championProfile(champion).name}</span></button>`
        )
        .join('');
    const originalButtons = championButtons(true);
    const summonerChoices = () =>
      `<div class="summoner-selection" role="group" aria-label="Choose summoner spells">${(['d', 'f'] as const).map((slot) => `<fieldset><legend>${slot.toUpperCase()} spell</legend><div class="summoner-choices">${(Object.keys(SUMMONERS) as SummonerSpell[]).map((spell) => `<button class="menu-button" data-action="choose-summoner" data-summoner-slot="${slot}" data-spell="${spell}" aria-pressed="${chosenSummoners[slot] === spell}"><img src="assets/icons/${SUMMONERS[spell].icon}.png" alt="">${SUMMONERS[spell].name}</button>`).join('')}</div></fieldset>`).join('')}</div>`;
    const botSkillChoices = () =>
      `<div class="summoner-selection bot-difficulty-selection" role="group" aria-label="Choose bot skill"><fieldset><legend>Bot skill</legend><div class="summoner-choices bot-difficulty-choices">${(Object.keys(BOT_DIFFICULTIES) as BotDifficulty[]).map((level) => `<button class="menu-button" data-action="choose-bot-difficulty" data-bot-difficulty="${level}" aria-pressed="${chosenDifficulty === level}" title="${BOT_DIFFICULTIES[level].description}">${BOT_DIFFICULTIES[level].name}</button>`).join('')}</div></fieldset></div>`;
    const runeChoices = () =>
      this.world.battlefield.publicRift
        ? `<div class="rune-selection" role="group" aria-label="Choose runes and stat shards">
            <h4>Keystone &amp; Secondary Rune</h4>
            <div class="rune-row">${KEYSTONE_IDS.map((k) => `<button type="button" class="menu-button rune-choice" data-action="choose-keystone" data-keystone="${k}" aria-pressed="${chosenRunes.keystone === k}" title="${KEYSTONES[k].description}"><img src="assets/icons/${KEYSTONES[k].icon}.png" alt="">${KEYSTONES[k].name}</button>`).join('')}</div>
            <div class="rune-row">${SECONDARY_RUNE_IDS.map((s) => `<button type="button" class="menu-button rune-choice" data-action="choose-secondary-rune" data-secondary-rune="${s}" aria-pressed="${chosenRunes.secondary === s}" title="${SECONDARY_RUNES[s].description}">${SECONDARY_RUNES[s].name}</button>`).join('')}</div>
            <h4>Stat Shards</h4>
            <div class="rune-row">${OFFENSE_SHARD_IDS.map((o) => `<button type="button" class="menu-button rune-choice" data-action="choose-shard" data-shard-row="offense" data-shard-id="${o}" aria-pressed="${chosenRunes.shards.offense === o}">${STAT_SHARD_LABELS.offense[o]}</button>`).join('')}</div>
            <div class="rune-row">${FLEX_SHARD_IDS.map((f) => `<button type="button" class="menu-button rune-choice" data-action="choose-shard" data-shard-row="flex" data-shard-id="${f}" aria-pressed="${chosenRunes.shards.flex === f}">${STAT_SHARD_LABELS.flex[f]}</button>`).join('')}</div>
            <div class="rune-row">${DEFENSE_SHARD_IDS.map((d) => `<button type="button" class="menu-button rune-choice" data-action="choose-shard" data-shard-row="defense" data-shard-id="${d}" aria-pressed="${chosenRunes.shards.defense === d}">${STAT_SHARD_LABELS.defense[d]}</button>`).join('')}</div>
          </div>`
        : '';
    let content = '',
      title = '',
      subtitle = '';
    let shopSets: ItemSet[] = [];
    let shopSetsError = '';
    const setApplies = (set: ItemSet) =>
      itemSetApplies(set, {
        champion: currentChampion ?? 'ashe',
        map: this.world.battlefield.id,
        mode: this.world.matchMode,
      });
    if (which === 'graphics') {
      title =
        this.graphicsState === 'failed'
          ? 'Graphics recovery interrupted'
          : 'Restoring the battlefield';
      subtitle = 'The match is paused.';
      const message =
        this.graphicsState === 'lost'
          ? 'Waiting for graphics to recover. Your match is kept in this tab.'
          : this.graphicsState === 'restoring'
            ? 'Preparing the battlefield. You can resume once it is ready.'
            : 'Graphics could not be restored. Save your match or restart to try again.';
      content = `<p class="practice-note" role="status">${message}</p>${this.replaying ? '' : '<button class="menu-button" data-action="save">Save match</button>'}<button class="menu-button" data-action="export">Download current match</button><button class="primary-button" data-action="reset">Restart match</button><p class="practice-note">Restarting starts a new match.</p>`;
    } else if (which === 'result') {
      title = this.world.winner === 'blue' ? 'Victory' : 'Defeat';
      subtitle =
        this.world.winner === 'blue' ? 'The enemy Nexus has fallen.' : 'Your Nexus has fallen.';
      const newMatch = this.isResultSubmenu('new-match')
        ? '<button class="menu-button" data-action="new-match">New match</button>'
        : '';
      content = `<button class="primary-button" data-action="reset">Play again</button>${newMatch}<button class="menu-button" data-action="watch-replay">Watch replay</button><button class="menu-button" data-action="export-replay">Download replay</button><button class="menu-button" data-action="export">Download current match</button>`;
      if (this.world.matchMode === 'lanes')
        content = `<div class="result-actions">${content}${historyButton}</div><section aria-label="Match report"></section>`;
    } else if (which === 'pause') {
      title = this.replaying ? 'Replay paused' : 'Game paused';
      subtitle = this.replaying
        ? 'Deterministic command-log playback.'
        : 'A moment of clarity before the next move.';
      content = this.replaying
        ? '<button class="primary-button" data-action="resume">Return to replay</button><button class="menu-button" data-action="replay">Replay files</button><button class="menu-button" data-action="settings">Controls &amp; accessibility</button><button class="menu-button" data-action="audio">Sound & mix</button><button class="menu-button" data-action="reference-audit">Reference &amp; patch 26.18</button><button class="menu-button" data-action="help">Controls & keybindings</button><button class="menu-button" data-action="exit-replay">Exit replay</button>'
        : `<button class="primary-button" data-action="resume">Return to the Rift</button><button class="menu-button" data-action="save">Save match</button><button class="menu-button" data-action="files">Match files</button><button class="menu-button" data-action="replay">Replay</button>${historyButton}<button class="menu-button" data-action="item-sets">Item Sets</button><button class="menu-button" data-action="settings">Controls &amp; accessibility</button><button class="menu-button" data-action="audio">Sound & mix</button><button class="menu-button" data-action="offline">Offline files</button><button class="menu-button" data-action="reference-audit">Reference &amp; patch 26.18</button>${this.world.battlefield.id === 'rift' ? '<button class="menu-button" data-action="new-match">New match</button>' : ''}<button class="menu-button" data-action="help">Controls & keybindings</button><button class="menu-button" data-action="reset">${this.world.matchMode === 'lanes' ? 'Restart 5v5 match' : 'Restart practice'}</button>`;
    } else if (which === 'match-history') {
      title = 'Match history';
      subtitle = `Your last ${HISTORY_LIMIT} completed 5v5 matches in this browser. Select a match to see its report.`;
      content = `<div class="history-panel"></div><button class="menu-button" data-action="${this.world.winner ? 'result-back' : 'back'}">Back to ${this.world.winner ? 'match result' : 'pause menu'}</button>`;
    } else if (which === 'item-sets') {
      title = 'Item Sets';
      subtitle = 'Create or import a build to use in the shop. Sets are saved only in this browser.';
      content = cachedItemSetManager
        ? cachedItemSetManager.itemSetManagerMarkup
        : '<div class="item-set-manager"><p class="practice-note" role="status">Loading item sets…</p><button class="menu-button" data-action="back">Back to pause menu</button></div>';
    } else if (which === 'settings') {
      const base = this.currentSettings();
      const champion = this.editingChampion();
      const championName = championProfile(this.world.hero.champion ?? 'ashe').name;
      const s = champion ? this.controlsSettings(base) : base;
      const profile = champion ? base.championControls[champion] : undefined;
      const defaultMode = champion ? profile?.castMode : base.castMode;
      const slotModes = champion ? profile?.castModeOverrides : base.castModeOverrides;
      const scopeLabel = champion ? 'Inherit' : 'Use default';
      title = 'Controls & accessibility';
      subtitle = 'Tailor casting, keybindings, scaling, and color clarity for this browser.';
      const castOptions: Array<[CastMode, string]> = [
        ['quick-indicator', 'Quick + indicator'],
        ['quick', 'Quick cast'],
        ['normal', 'Normal cast'],
      ];
      const castSelect = (
        slot: (typeof SPELL_CAST_SLOTS)[number] | (typeof POINT_CAST_SLOTS)[number],
        fixed?: CastMode
      ) => {
        const mode = fixed ?? slotModes?.[slot];
        const label = slot === 'item6' ? `Bonus item slot (${BONUS_ITEM_KEY})` : REBINDABLE_ACTION_LABELS[slot];
        return `<label class="keybind-row"><span>${label}</span><select class="menu-button keybind-btn cast-mode-select" data-slot-cast="${slot}"${fixed ? ' disabled aria-describedby="fixed-cast-mode-note"' : ''}>
          <option value="">${scopeLabel}</option>${castOptions.map(([id, name]) => `<option value="${id}"${mode === id ? ' selected' : ''}>${name}</option>`).join('')}
        </select></label>`;
      };
      const dedicatedCastSection = (title: string, slots: readonly CastKey['slot'][]) =>
        champion || this.replaying
          ? ''
          : `<details class="mix-group keybind-section dedicated-cast-keys">
          <summary class="mix-label">${title}</summary>
          <p class="practice-note">Add optional keys without changing the main bindings. These keys apply to all champions; forced quick casts and instant actions still fire immediately.</p>
          <p class="practice-note keybind-status" role="status">Select a binding, then press a key. Press Backspace or Delete to clear it, or Esc to cancel.</p>
          ${castOptions.map(([mode, label]) => `<div class="mix-group" role="group" aria-label="${label}">
            <span class="mix-label">${label}</span>
            <div class="keybind-grid">${slots.map((slot) => {
              const binding = s.dedicatedCastKeys.find((key) => key.slot === slot && key.mode === mode);
              const id = `dedicated-cast-key-${slot}-${mode}`;
              return `<div class="keybind-row"><span>${REBINDABLE_ACTION_LABELS[slot]}</span><button type="button" class="menu-button keybind-btn" data-cast-key-slot="${slot}" data-cast-key-mode="${mode}" aria-label="Bind ${REBINDABLE_ACTION_LABELS[slot]} for ${label}" aria-describedby="${id}"><kbd id="${id}">${binding ? formatKeybinding(binding.key) : 'Unbound'}</kbd></button></div>`;
            }).join('')}</div>
          </div>`).join('')}
        </details>`;
      const attackMoveOptions: Array<[AttackMoveMode, string]> = [
        ['click', 'Key + click'],
        ['quick', 'Quick attack-move'],
      ];
      const tcoOptions: Array<[TargetChampionsOnlyMode, string]> = [
        ['hold', 'Hold'],
        ['toggle', 'Toggle'],
      ];
      content = `<div class="settings-scroll">
        ${this.replaying ? '' : `<label class="keybind-row"><span>Control settings scope</span><select class="menu-button keybind-btn cast-mode-select" data-controls-scope><option value="global">All champions</option><option value="champion"${champion ? ' selected' : ''}>${championName} only</option></select></label>${champion ? '<p class="practice-note">Bindings and casting can override global controls for this champion. Other settings are always global.</p>' : ''}`}
        <div class="mix-group" role="group" aria-label="Default spell cast mode"><span class="mix-label">Default spell cast mode</span><div class="mix-presets">${champion ? `<button type="button" class="menu-button mix-preset" data-setting-cast="" aria-pressed="${!defaultMode}">Use global</button>` : ''}${castOptions.map(([id, label]) => `<button type="button" class="menu-button mix-preset" data-setting-cast="${id}" aria-pressed="${defaultMode === id}">${label}</button>`).join('')}</div></div>
        <div class="mix-group" role="group" aria-label="Per-slot spell cast modes">
          <span class="mix-label">Per-slot spell cast modes</span>
          <p class="practice-note">Overrides follow the spell slot, not its key. Spells that do not need aiming still cast immediately.</p>
          ${SPELL_CAST_SLOTS.some((slot) => fixedSpellCastMode(this.world, slot)) ? '<p class="practice-note" id="fixed-cast-mode-note">Locked slots always use Quick cast for the current spell.</p>' : ''}
          <div class="keybind-grid">${SPELL_CAST_SLOTS.map((slot) => castSelect(slot, fixedSpellCastMode(this.world, slot))).join('')}</div>
        </div>
        ${dedicatedCastSection('Dedicated spell cast keys', SPELL_CAST_SLOTS)}
        <div class="mix-group" role="group" aria-label="Item and trinket cast modes">
          <span class="mix-label">Item and trinket cast modes</span>
          <p class="practice-note">These keys use Quick + indicator by default. Point-free actives still cast immediately. When HUD spell clicks are enabled, click an item or trinket in the HUD to aim it manually.</p>
          <div class="keybind-grid">${POINT_CAST_SLOTS.map((slot) => castSelect(slot)).join('')}</div>
          <button type="button" class="menu-button" data-action="toggle-cast-handoff" aria-pressed="${s.castHeldOnNextInput}" aria-describedby="cast-handoff-note">Cast held spell on next cast key</button>
          ${champion ? `<button type="button" class="menu-button" data-action="inherit-cast-handoff" aria-pressed="${profile?.castHeldOnNextInput === undefined}">Use global cast handoff</button>` : ''}
          <p class="practice-note" id="cast-handoff-note">Press another ability, summoner, item active or trinket key to release a held indicator at the current pointer. Normal casts still require a click.</p>
        </div>
        ${dedicatedCastSection('Dedicated item and trinket cast keys', DEDICATED_POINT_CAST_SLOTS)}
        <div class="mix-group" role="group" aria-label="Attack-move input"><span class="mix-label">Attack-move input</span><div class="mix-presets">${attackMoveOptions.map(([id, label]) => `<button type="button" class="menu-button mix-preset" data-setting-attack-move="${id}" aria-pressed="${s.attackMoveMode === id}">${label}</button>`).join('')}</div><button type="button" class="menu-button" data-action="toggle-attack-move-cursor" aria-pressed="${s.attackMoveOnCursor}" aria-describedby="attack-move-cursor-note">Attack move on cursor</button><p class="practice-note" id="attack-move-cursor-note">When attack-moving onto the battlefield, prefer an enemy near the cursor if it is in attack range.</p></div>
        <div class="mix-group" role="group" aria-label="Minimap">
          <button type="button" class="menu-button" data-action="toggle-minimap-movement" aria-pressed="${s.allowMinimapMovement}" aria-describedby="minimap-movement-note">Allow minimap movement</button>
          <p class="practice-note" id="minimap-movement-note">Allow movement and attack-move orders from the minimap. Camera navigation and spell targeting are unaffected.</p>
          <button type="button" class="menu-button" data-action="toggle-minimap-side" aria-pressed="${s.showMinimapOnLeft}">Show Minimap on left</button>
          <button type="button" class="menu-button" data-action="toggle-neutral-camps" aria-pressed="${s.showNeutralCamps}">Show Neutral Camps</button>
          <button type="button" class="menu-button" data-action="toggle-camp-timers" aria-pressed="${s.enableAllCampTimers}" aria-describedby="camp-timers-note">Enable All Camp Timers</button>
          <p class="practice-note" id="camp-timers-note">Show known jungle respawn times as text without opening the scoreboard.</p>
        </div>
        <div class="mix-group" role="group" aria-label="Team frames">
          <button type="button" class="menu-button" data-action="toggle-team-frames" aria-pressed="${s.showTeamFramesOnLeft}" aria-describedby="team-frames-note">Show Team Frames on Left</button>
          <p class="practice-note" id="team-frames-note">Stack teammate portraits along the left edge in 5v5 matches instead of above the minimap.</p>
        </div>
        <div class="mix-group" role="group" aria-label="Scoreboard">
          <button type="button" class="menu-button" data-action="toggle-mirror-scoreboard" aria-pressed="${s.mirrorScoreboardLayout}" aria-describedby="mirror-scoreboard-note">Mirror Scoreboard Layout</button>
          <p class="practice-note" id="mirror-scoreboard-note">Reverse the left team's layout so both sets of champion portraits face the center.</p>
        </div>
        <div class="mix-group" role="group" aria-label="Camera input">
          <label class="keybind-row"><span>Default camera mode</span><select class="menu-button keybind-btn cast-mode-select" data-setting-default-camera aria-describedby="default-camera-note">${DEFAULT_CAMERA_MODES.map((mode) => `<option value="${mode}"${s.defaultCameraMode === mode ? ' selected' : ''}>${mode === 'free' ? 'Free' : 'Locked'}</option>`).join('')}</select></label>
          <p class="practice-note" id="default-camera-note">Applies the next time a match loads. The live camera lock can still be toggled separately.</p>
          <label class="keybind-row"><span>Camera lock mode</span><select class="menu-button keybind-btn cast-mode-select" data-setting-camera-lock-mode aria-describedby="lock-mode-note">${CAMERA_LOCK_MODES.map((mode) => `<option value="${mode}"${s.cameraLockMode === mode ? ' selected' : ''}>${CAMERA_LOCK_MODE_LABELS[mode]}</option>`).join('')}</select></label>
          <p class="practice-note" id="lock-mode-note">Fixed centers your champion. Per-Side shows more of the Rift toward the enemy base. Semi-Locked lets you pan while keeping your champion in view.</p>
          ${CAMERA_SPEED_CONTROLS.map(([key, label]) => percentageControl(label, key, s[key], { min: 0, max: 100, step: 1 })).join('')}
          <button type="button" class="menu-button" data-action="toggle-smooth-camera" aria-pressed="${s.smoothCamera}" aria-describedby="smooth-camera-note">Enable smooth camera</button>
          <p class="practice-note" id="smooth-camera-note">Ease into mouse edge scrolling and keyboard panning. The camera stops when input ends.</p>
          <button type="button" class="menu-button" data-action="toggle-drag-scroll" aria-pressed="${s.mouseButtonDragScroll}" aria-describedby="drag-scroll-note">Mouse button drag scroll</button>
          <p class="practice-note" id="drag-scroll-note">Hold the middle mouse button on the battlefield. On: drag the ground with the cursor. Off: pan away from where you pressed.</p>
          <button type="button" class="menu-button" data-action="toggle-revive-camera" aria-pressed="${s.moveCameraOnRevive}" aria-describedby="revive-camera-note">Move camera on revive</button>
          <p class="practice-note" id="revive-camera-note">Recenter an unlocked camera when your champion respawns in a live match.</p>
          <button type="button" class="menu-button" data-action="toggle-wheel-zoom" aria-pressed="${s.zoomCameraOnWheel}">Zoom camera on mouse wheel</button>
        </div>
        <div class="mix-group" role="group" aria-label="Target champions only"><span class="mix-label">Target champions only</span><div class="mix-presets">${tcoOptions.map(([id, label]) => `<button type="button" class="menu-button mix-preset" data-setting-tco="${id}" aria-pressed="${s.targetChampionsOnlyMode === id}">${label}</button>`).join('')}</div></div>
        <button type="button" class="menu-button" data-action="toggle-self-cast" aria-pressed="${s.selfCastModifier}">${s.selfCastModifier ? 'Alt + ability self-cast: On' : 'Alt + ability self-cast: Off'}</button>
        <div class="mix-group" role="group" aria-label="Item shop">
          <button type="button" class="menu-button" data-action="toggle-component-purchasing" aria-pressed="${s.enableItemComponentPurchasing}" aria-describedby="component-purchasing-note">Enable Item Component Purchasing</button>
          <p class="practice-note" id="component-purchasing-note">Allow shop item double-click and right-click to purchase affordable components. The explicit Purchase Components button works either way.</p>
        </div>
        <div class="mix-group" role="group" aria-label="HUD abilities">
          <button type="button" class="menu-button" data-action="toggle-attack-range" aria-pressed="${s.showAttackRange}" aria-describedby="attack-range-note">Show Attack Range</button>
          <p class="practice-note" id="attack-range-note">Draw the range ring during attack-move aiming, while holding Shift, or while holding Ctrl+C for advanced statistics.</p>
          <button type="button" class="menu-button" data-action="disable-hud-spell-click" aria-pressed="${s.disableHudSpellClick}" aria-describedby="hud-spell-click-note">Disable HUD spell click</button>
          <p class="practice-note" id="hud-spell-click-note">Cast spells, item actives and trinkets with hotkeys instead of HUD clicks. Ability upgrades still work with a click.</p>
          <button type="button" class="menu-button" data-action="toggle-spell-costs" aria-pressed="${s.showSpellCosts}" aria-describedby="spell-costs-note">Show spell costs</button>
          <p class="practice-note" id="spell-costs-note">Show resource costs on spell icons. Ability tooltips always include the cost.</p>
          <button type="button" class="menu-button" data-action="toggle-line-missile-display" aria-pressed="${s.lineMissileDisplay}" aria-describedby="line-missile-note">Enable Line Missile display</button>
          <p class="practice-note" id="line-missile-note">Turn off to show a maximum-range circle instead of a directional guide for finite line spells.</p>
          <button type="button" class="menu-button" data-action="toggle-spell-recommendation" aria-pressed="${s.showSpellRecommendation}" aria-describedby="spell-recommendation-note">Show Spell Recommendation</button>
          <p class="practice-note" id="spell-recommendation-note">Highlight a suggested spell when you have an unspent skill point. You can still choose any available upgrade.</p>
          <label class="keybind-row"><span>Ability Cooldown Display</span><select class="menu-button keybind-btn cast-mode-select" data-setting-cooldown-display aria-describedby="cooldown-display-note">${ABILITY_COOLDOWN_DISPLAYS.map((mode) => `<option value="${mode}"${s.abilityCooldownDisplay === mode ? ' selected' : ''}>${ABILITY_COOLDOWN_DISPLAY_LABELS[mode]}</option>`).join('')}</select></label>
          <p class="practice-note" id="cooldown-display-note">Choose the countdown format for spell icons, or None for just the radial timer.</p>
        </div>
        <div class="mix-group" role="group" aria-label="Target frame">
          <button type="button" class="menu-button" data-action="toggle-target-frame" aria-pressed="${s.showTargetFrameOnAttack}" aria-describedby="target-frame-note">Show Target Frame on attack</button>
          <p class="practice-note" id="target-frame-note">Inspect the target when you issue an attack order against a specific unit.</p>
        </div>
        <div class="mix-group" role="group" aria-label="Health and resource bars">
          <button type="button" class="menu-button" data-action="toggle-health-bars" aria-pressed="${s.showHealthBars}" aria-describedby="health-bars-note">Show Health Bars</button>
          <p class="practice-note" id="health-bars-note">Show health bars and their attached labels above units. Your bottom HUD and target frame are unaffected.</p>
          <label class="keybind-row"><span>Show Names Above Health Bar</span><select class="menu-button keybind-btn cast-mode-select" data-setting-nameplate aria-describedby="nameplate-note">${NAMEPLATE_MODES.map((mode) => `<option value="${mode}"${s.nameplateMode === mode ? ' selected' : ''}>${NAMEPLATE_MODE_LABELS[mode]}</option>`).join('')}</select></label>
          <p class="practice-note" id="nameplate-note">Change champion names above health bars without hiding the bars or status labels. Summoner Name uses local player and bot labels.</p>
          <button type="button" class="menu-button" data-action="toggle-loss-of-control-ui" aria-pressed="${s.showLossOfControlUi}" aria-describedby="loss-of-control-note">Show Loss of Control UI</button>
          <p class="practice-note" id="loss-of-control-note">Show crowd-control labels above champions. Other statuses and health bars are unaffected.</p>
          <button type="button" class="menu-button" data-action="toggle-hud-animations" aria-pressed="${s.hudAnimations}" aria-describedby="hud-animations-note">Enable HUD Animations</button>
          <p class="practice-note" id="hud-animations-note">Animate changes in the bottom HUD health and mana bars unless reduced motion is enabled.</p>
        </div>
        <div class="mix-group" role="group" aria-label="Notifications">
          <button type="button" class="menu-button" data-action="toggle-damage-flash" aria-pressed="${s.screenFlashOnDamage}" aria-describedby="damage-flash-note">Screen flash on damage</button>
          <p class="practice-note" id="damage-flash-note">Briefly tint the screen edges red when your champion takes damage. Reduced motion disables the flash.</p>
          <button type="button" class="menu-button" data-action="toggle-control-flash" aria-pressed="${s.screenFlashOnLossOfControl}" aria-describedby="control-flash-note">Screen flash on loss of control</button>
          <p class="practice-note" id="control-flash-note">Briefly tint the screen edges white when your champion becomes immobilized. Reduced motion disables the flash.</p>
        </div>
        <div class="mix-group" role="group" aria-label="3D resolution" aria-describedby="render-scale-note">
          <span class="mix-label">3D resolution</span>
          <div class="mix-presets">${RENDER_MODES.map((scale) => `<button type="button" class="menu-button mix-preset" data-render-scale="${scale}" aria-pressed="${s.renderScale === scale}">${scale === 'auto' ? 'Auto' : scale + '%'}</button>`).join('')}</div>
          <p class="practice-note" id="render-scale-note">Auto lowers detail during sustained slowdowns and restores it when frame rate recovers. The HUD and minimap stay sharp. Press Ctrl+F to see FPS and the current Auto setting.</p>
        </div>
        <div class="mix-group" role="group" aria-label="Performance display">
          <button type="button" class="menu-button" data-action="toggle-fps" aria-pressed="${s.showFpsDisplay}" aria-describedby="fps-display-note" aria-keyshortcuts="Control+F">Show FPS and Latency</button>
          <p class="practice-note" id="fps-display-note">Show measured frame rate in the top-right corner, or press Ctrl+F on the battlefield. Local matches have no server latency to display.</p>
        </div>
        <div class="mix-group" role="group" aria-label="Color vision palette"><span class="mix-label">Color vision palette</span><div class="mix-presets">${COLOR_VISION_MODES.map((mode) => `<button type="button" class="menu-button mix-preset" data-setting-color="${mode}" aria-pressed="${s.colorVision === mode}">${COLOR_VISION_LABELS[mode]}</button>`).join('')}</div></div>
        <div class="mix-group" role="group" aria-label="HUD scale"><span class="mix-label">HUD scale</span><div class="mix-presets">${HUD_SCALES.map((scale) => `<button type="button" class="menu-button mix-preset" data-setting-hud-scale="${scale}" aria-pressed="${s.hudScale === scale}">${Math.round(scale * 100)}%</button>`).join('')}</div></div>
        <div class="mix-group" role="group" aria-label="Interface size">
          ${INTERFACE_SCALE_CONTROLS.map(([key, label]) => percentageControl(label, key, s[key], INTERFACE_SCALE_PERCENT)).join('')}
          <p class="practice-note">Resize the minimap or shop independently of the champion HUD. Small windows may limit their displayed size.</p>
        </div>
        <div class="mix-group" role="group" aria-label="Text scale"><span class="mix-label">Text scale</span><div class="mix-presets">${TEXT_SCALES.map((scale) => `<button type="button" class="menu-button mix-preset" data-setting-text-scale="${scale}" aria-pressed="${s.textScale === scale}">${Math.round(scale * 100)}%</button>`).join('')}</div></div>
        <button type="button" class="menu-button" data-action="toggle-reduced-motion" aria-pressed="${s.reducedMotion}">${s.reducedMotion ? 'Reduced motion: On' : 'Reduced motion: Off'}</button>
        <div class="mix-group keybind-section"><span class="mix-label">Keybindings (click a binding, then press a new key; Esc cancels)</span><p class="practice-note keybind-status" role="status">Saved per browser. Assigning an in-use key swaps bindings cleanly.</p><div class="keybind-grid">${REBINDABLE_ACTIONS.map((act) => `<div class="keybind-row"><span>${REBINDABLE_ACTION_LABELS[act]}</span><button type="button" class="menu-button keybind-btn" data-rebind="${act}" aria-label="Rebind ${REBINDABLE_ACTION_LABELS[act]}"><kbd>${formatKeybinding(s.keybindings[act])}</kbd></button></div>`).join('')}</div></div>
      </div>
      <div class="settings-footer"><button type="button" class="menu-button" data-action="reset-settings">${champion ? `Reset ${championName} controls` : 'Reset defaults'}</button><button type="button" class="menu-button" data-action="back">Back to pause menu</button></div>`;
    } else if (which === 'reference-audit') {
      title = 'Reference & Patch 26.18';
      subtitle =
        'Separated implementation, reference-source, and presentation evidence with explicit player deviations.';
      content = `<div class="audit-content">${
        cachedReferenceCoverage
          ? buildReferenceAuditInnerMarkup(cachedReferenceCoverage)
          : '<p class="practice-note" role="status">Loading reference ledger…</p>'
      }</div>
      <button class="menu-button" data-action="back">Back to pause menu</button>`;
    } else if (which === 'replay') {
      title = 'Match replay';
      subtitle = 'Deterministic command-log verification and spectator playback.';
      content = `${this.replaying ? '' : '<button class="primary-button" data-action="watch-replay">Watch current replay</button><button class="menu-button" data-action="export-replay">Download replay file</button>'}<button class="menu-button" data-action="choose-replay-file">Choose replay file</button><input type="file" accept=".json,application/json" aria-label="Replay file" hidden><p class="practice-note replay-file-status" role="status">Choose a replay file from this game version and ruleset to verify and watch it.</p><button class="primary-button" data-action="load-replay-file" hidden>Watch loaded replay</button><button class="menu-button" data-action="${!this.replaying && this.world.winner ? 'result-back' : 'back'}">${!this.replaying && this.world.winner ? 'Back to match result' : 'Back to pause menu'}</button>`;
    } else if (which === 'audio') {
      title = 'Sound & mix';
      subtitle = 'Balance combat effects, feedback cues, and busy-fight limiting.';
      const mix = this.actions.soundMix?.() ?? DEFAULT_SOUND_MIX;
      const presets = [0, 0.25, 0.5, 0.75, 1] as const;
      const mixRow = (channel: 'master' | 'combat' | 'feedback', label: string) =>
        `<div class="mix-group" role="group" aria-label="${label}"><span class="mix-label">${label}</span><div class="mix-presets">${presets.map((val) => `<button type="button" class="menu-button mix-preset" data-mix-channel="${channel}" data-mix-value="${val}" aria-pressed="${Math.abs(mix[channel] - val) < 0.01}">${Math.round(val * 100)}%</button>`).join('')}</div></div>`;
      content = `<button type="button" class="menu-button" data-action="toggle-sound-modal" aria-pressed="${this.sound}">${this.sound ? 'Sound: Enabled (click to mute)' : 'Sound: Muted (click to unmute)'}</button>${mixRow('master', 'Master volume')}${mixRow('combat', 'Combat SFX')}${mixRow('feedback', 'UI & feedback cues')}<button type="button" class="menu-button" data-action="toggle-limiter" aria-pressed="${mix.dynamicLimiter}">${mix.dynamicLimiter ? 'Dynamic fight limiter: On' : 'Dynamic fight limiter: Off'}</button><button type="button" class="menu-button" data-action="reset-mix">Reset mix defaults</button><button type="button" class="menu-button" data-action="back">Back to pause menu</button>`;
    } else if (which === 'new-match') {
      title = 'Choose your match';
      subtitle = this.rosterPlaytest
        ? 'Internal roster playtest. Saves are separate from the public game.'
        : 'Play locally. Your browser runs the match.';
      content = `<div class="match-setup-scroll">
        <div class="match-setup-grid">
          <div class="match-roster">
            <h3 class="lineup-label" id="match-champion-heading">Choose your champion</h3>
            <div class="champion-choice" role="group" aria-labelledby="match-champion-heading">${championButtons(false)}</div>
            ${originalButtons ? `<h3 class="lineup-label" id="match-original-heading">Original lineup</h3><div class="champion-choice" role="group" aria-labelledby="match-original-heading">${originalButtons}</div>` : ''}
            <div class="match-mode-notes">
              <p class="practice-note"><strong>5v5:</strong> <span class="lane-description" id="match-lane-description">${laneDescription()}</span></p>
              <p class="practice-note"><strong>Practice:</strong> <span class="practice-description" id="match-practice-description">${practiceDescription()}</span></p>
              <p class="practice-note">Download a match file first if you want to keep it.</p>
            </div>
          </div>
          <div class="match-loadout">
            <h3 class="lineup-label">Match loadout</h3>
            ${summonerChoices()}${botSkillChoices()}${runeChoices()}
          </div>
        </div>
      </div>
      <div class="match-setup-footer">
        <p class="practice-note" id="match-replacement-note">Starting replaces your current match and browser save.</p>
        <div class="match-setup-actions">
          <button class="primary-button" data-action="start-lanes" aria-describedby="match-lane-description match-replacement-note">Start 5v5 match</button>
          <button class="menu-button" data-action="start-practice" aria-describedby="match-practice-description match-replacement-note" ${canPractice() ? '' : 'disabled'}>Start practice</button>
          <button class="menu-button" data-action="${this.world.winner ? 'result-back' : 'back'}">Back to ${this.world.winner ? 'match result' : 'pause menu'}</button>
        </div>
      </div>`;
    } else if (which === 'offline') {
      title = 'Offline files';
      subtitle = 'Keep a complete game pack on this browser.';
      content =
        '<div class="offline-panel"></div><button class="menu-button" data-action="back">Back to pause menu</button>';
    } else if (which === 'files') {
      title = 'Match files';
      subtitle = 'Keep a copy. Continue on another browser.';
      content =
        '<button class="menu-button" data-action="export">Download current match</button><button class="menu-button" data-action="choose-file">Choose match file</button><button class="menu-button" data-action="recovery">Preview recovery checkpoint</button><p class="practice-note">An automatic backup is kept separately from your manual save.</p><input type="file" accept=".json,application/json" aria-label="Match file" hidden><p class="practice-note file-status" role="status">Choose a file from this game version to preview it before loading.</p><button class="primary-button" data-action="load-file" hidden>Load this match</button><button class="menu-button" data-action="back">Back to pause menu</button>';
    } else if (which === 'help') {
      title = 'Master the Rift';
      subtitle = 'Every movement begins with a decision.';
      const { keybindings } = this.controlsSettings();
      const controls = [
        ['Right-click', 'Move / attack target'],
        ['Hold right-click', 'Follow cursor movement / target changes'],
        ['A → click', 'Attack move'],
        ['Shift + right-click', 'Attack move immediately'],
        ['Hold &#96;', 'Champion-only right-click and targeted spells'],
        ['S', 'Stop'],
        ...(this.world.hero.champion === 'masteryi'
          ? [
              ['Hold Q', 'Point at an enemy in range, then release Alpha Strike'],
              ['W / E / R', 'Activate Meditate / Wuju Style / Highlander'],
              ['Right-click during Q', 'Choose your return side'],
              ['Move or Stop during W', 'End Meditate'],
            ]
          : this.world.hero.champion === 'garen'
            ? [
                ['Q / W / E', 'Activate Decisive Strike / Courage / Judgment'],
                ['E again', 'End Judgment after its first second'],
                ['Hold R', 'Point at an enemy champion in range, then release'],
              ]
            : this.world.hero.champion === 'ahri'
              ? [
                  ['Hold Q / E / R', 'Aim Orb of Deception / Charm / Spirit Rush, then release'],
                  ['W', 'Activate Fox-Fire'],
                  ['R again', 'Use a stored Spirit Rush cast while its window is active'],
                ]
              : this.world.hero.champion === 'leona'
                ? [
                    ['Q / W', 'Activate Shield of Daybreak / Eclipse'],
                    ['Hold E / R', 'Aim Zenith Blade / Solar Flare, then release'],
                  ]
                : this.world.hero.champion === 'lux'
                  ? [
                      ['Hold Q / W / E / R', 'Aim, then release to cast'],
                      ['E again', 'Detonate Lucent Singularity'],
                    ]
                  : this.world.hero.champion === 'darius'
                    ? [
                        ['Q / W', 'Activate Decimate / Crippling Strike'],
                        ['Hold E', 'Aim Apprehend cone pull, then release'],
                        ['Hold R', 'Point at an enemy champion for Noxian Guillotine'],
                      ]
                    : this.world.hero.champion === 'vi'
                      ? [
                          ['Hold Q', 'Aim Vault Breaker dash, then release'],
                          ['E', 'Empower next attack with Relentless Force'],
                          ['Hold R', 'Point at an enemy champion for Cease and Desist'],
                        ]
                      : this.world.hero.champion === 'ezreal'
                        ? [
                            [
                              'Hold Q / W / E / R',
                              'Aim Mystic Shot / Essence Flux / Arcane Shift / Trueshot Barrage',
                            ],
                            ['R over minimap', 'Aim Trueshot Barrage globally across the map'],
                          ]
                        : this.world.hero.champion === 'morgana'
                          ? [
                              ['Hold Q / W', 'Aim Dark Binding / Tormented Shadow, then release'],
                              [
                                'Hold E',
                                'Hover an ally (or empty ground for self) to grant Black Shield',
                              ],
                              ['R', 'Bind nearby enemy champions with Soul Shackles'],
                            ]
                          : [
                              ['Q', 'Activate Focus at 4 stacks'],
                              ['Hold W / E / R', 'Aim, then release to cast'],
                              [
                                'E / R over minimap',
                                'Aim across the map without moving the camera',
                              ],
                            ]),
        ['D / F', `${this.spellSpec('d').name} / ${this.spellSpec('f').name}`],
        ['1–3, 5–8', 'Use active or consumable item in slot'],
        ['B', 'Recall to fountain'],
        ['4', 'Stealth Ward / Farsight Alteration (aim) or Oracle Lens (instant)'],
        ['P', 'Open item shop'],
        ['Space / Y', 'Recenter / lock camera'],
        [
          CAMERA_PAN_ACTIONS.map((action) => formatKeybinding(keybindings[action])).join(' / '),
          'Pan the free or semi-locked camera',
        ],
        [
          'Hold middle mouse',
          this.currentSettings().mouseButtonDragScroll
            ? 'Drag the ground under the cursor'
            : 'Scroll away from the press point',
        ],
        [
          'Drag minimap',
          this.replaying || !this.currentSettings().allowMinimapMovement
            ? 'Move camera'
            : 'Move camera; right-click to move your champion',
        ],
        ['F1', 'Hold to follow your champion'],
        ...(this.world.matchMode === 'lanes'
          ? [
              ['F2–F5', 'Hold to follow a teammate'],
              ['Ally portraits', 'Click a teammate portrait to follow their camera'],
            ]
          : []),
        ['Shift', 'Hold to preview attack range when enabled'],
        ['Ctrl+C', 'Hold to show advanced player stats and attack range when enabled'],
        ['Tab', 'Hold scoreboard'],
        ['Esc', 'Cancel aiming / pause'],
      ];
      content = `<div class="controls-list">${controls.map(([key, desc]) => `<kbd>${key}</kbd><span>${desc}</span>`).join('')}</div><button class="primary-button" data-action="resume">Return to the Rift</button>`;
    } else if (which === 'practice') {
      title = 'Practice tools';
      const challenge = this.dummyChallenge;
      const active = challenge.phase !== 'idle';
      const showDrill =
        !this.replaying &&
        this.world.matchMode === 'practice' &&
        this.world.units.some((unit) => unit.kind === 'dummy');
      subtitle = showDrill
        ? 'Hit the dummy to start. Deal as much damage as you can in 10 seconds.'
        : 'Make room for the next perfect play.';
      const drill = showDrill
        ? `<div class="challenge-actions">
        <button class="menu-button" data-action="challenge">${active ? 'Retry' : 'Start'} dummy challenge</button>
        <button class="menu-button" data-action="dismiss-challenge" ${active ? '' : 'hidden'}>${challenge.phase === 'complete' ? 'Dismiss' : 'Cancel'}</button>
      </div>${this.challengeHistory()}`
        : '';
      content =
        drill +
        '<div class="practice-grid"><button class="menu-button" data-action="restore">Restore health & mana</button><button class="menu-button" data-action="cooldowns">Reset cooldowns</button><button class="menu-button" data-action="gold">Add 1,000 gold</button><button class="menu-button" data-action="dummy">Restore target dummy</button><button class="menu-button" data-action="level-up">Level up (+1)</button><button class="menu-button" data-action="max-level">Max level (18)</button><button class="menu-button" data-action="reset-enemy">Restore opponent</button><button class="menu-button" data-action="fast-forward-30s">Advance 30s</button></div><p class="practice-note">Spend skill points to learn and upgrade abilities. Reset cooldowns readies learned abilities, summoners and your trinket, while preserving your skill choices.</p><button class="primary-button" data-action="resume">Return to the Rift</button>';
    } else if (which === 'shop') {
      title = 'Item shop';
      subtitle = 'Prepare for the fight ahead.';
      const role =
        this.world.player.role ?? PLAYER_CHAMPION_ROLES[this.world.hero.champion ?? 'ashe'];
      try {
        shopSets = loadItemSets().filter(setApplies);
      } catch (error) {
        console.warn('Could not read saved item sets.', error);
        shopSetsError = 'Saved item sets could not be read.';
      }
      content = `<div class="shop-balance"><span class="shop-wallet"><span class="shop-balance-label">Available gold </span><b>◆ ${Math.floor(this.world.player.gold)}</b></span><button type="button" class="menu-button shop-undo-button" data-action="undo-shop" ${this.world.player.itemState?.undoHistory.length && this.world.canShop() ? '' : 'disabled'}>↶ Undo</button></div>
      <div class="shop-panels">
        ${shopQuickbuyRail}
        ${shopCatalogMarkup(role, shopSets.length > 0)}
        ${shopRecipePanel}</div><div class="shop-foot">${shopQuickbuyNavigation}<p class="shop-message" role="status">${shopSetsError || 'Buy at base or while dead.'}</p></div>`;
    }
    if (which !== 'shop') this.actions.pause(true);
    const body = `<p class="dialog-subtitle">${subtitle}</p><div class="dialog-rule">◈</div>${content}`;
    const separateScroll = !['settings', 'new-match', 'reference-audit', 'shop'].includes(which);
    backdrop.innerHTML = `<section class="game-dialog ${which}${which === 'result' ? (this.world.winner === 'blue' ? ' victory' : ' defeat') : ''}" role="dialog" tabindex="-1" aria-modal="true" aria-labelledby="dialog-title"><div class="dialog-dismiss"><button class="close-button" aria-label="Close menu">×</button></div><span class="dialog-kicker">SUMMONER’S RIFT</span><h2 id="dialog-title">${title}</h2>${separateScroll ? `<div class="menu-scroll">${body}</div>` : body}</section>`;
    backdrop
      .querySelector('[data-action="start-practice"]')
      ?.classList.toggle('practice-unavailable', !canPractice());
    if (this.importError) {
      const error = document.createElement('p');
      error.className = 'practice-note import-error';
      error.setAttribute('role', 'alert');
      error.textContent = this.importError;
      backdrop.querySelector('.dialog-rule')!.after(error);
    }
    if (which === 'match-history') {
      mountMatchHistory(backdrop.querySelector<HTMLElement>('.history-panel')!, this.matchHistory);
    }
    if (which === 'result') {
      const report = matchReport(this.world);
      if (report) {
        if (this.world.battlefield.publicRift && !this.replaying)
          this.matchHistory.record(report.result);
        mountMatchReport(
          backdrop.querySelector<HTMLElement>('section[aria-label="Match report"]')!,
          report
        );
      }
    }
    if (which === 'result' || which === 'graphics')
      backdrop.querySelector<HTMLButtonElement>('.close-button')!.hidden = true;
    backdrop.querySelector('.close-button')!.addEventListener('click', () => this.closeModal());
    backdrop.onmousedown = (event) => {
      if (which === 'shop' && event.target === backdrop) event.preventDefault();
    };
    backdrop.onkeydown = (event) => {
      if (
        event.key === 'Escape' &&
        !event.isComposing &&
        (event.target instanceof HTMLSelectElement ||
          event.target instanceof HTMLTextAreaElement ||
          (event.target instanceof HTMLInputElement &&
            (which === 'item-sets' || event.target.type === 'search')))
      ) {
        event.preventDefault();
        this.closeModal();
        return;
      }
      if (event.key !== 'Tab') return;
      const controls = Array.from(
        backdrop.querySelectorAll<HTMLElement>(
          'button, select, textarea, input, a[href], details > summary:first-of-type, [tabindex]'
        )
      ).filter(
        (control) =>
          control.tabIndex >= 0 &&
          control.getClientRects().length > 0 &&
          !control.matches(':disabled') &&
          !control.closest('[inert]') &&
          getComputedStyle(control).visibility === 'visible' &&
          // A closed disclosure exposes only its own summary, not nested controls.
          !(control.matches('summary') ? control.parentElement?.parentElement : control)?.closest(
            'details:not([open])'
          )
      );
      const active = document.activeElement;
      const index = controls.findIndex((control) => control === active);
      const next =
        index < 0
          ? event.shiftKey
            ? controls.length - 1
            : 0
          : (index + (event.shiftKey ? -1 : 1) + controls.length) % controls.length;
      event.preventDefault();
      controls[next]?.focus();
    };
    backdrop.querySelectorAll<HTMLButtonElement>('[data-action]').forEach((button) =>
      button.addEventListener('click', () => {
        const action = button.dataset.action;
        if (this.replacingMatch) return;
        if (action === 'new-match') {
          this.importError = '';
          this.toggleModal('new-match');
        }
        if (action === 'choose-summoner') {
          const slot = button.dataset.summonerSlot as SummonerSlot,
            spell = button.dataset.spell as SummonerSpell;
          const other = slot === 'd' ? 'f' : 'd';
          if (chosenSummoners[other] === spell) chosenSummoners[other] = chosenSummoners[slot];
          chosenSummoners[slot] = spell;
          backdrop
            .querySelectorAll<HTMLButtonElement>('[data-summoner-slot]')
            .forEach((choice) =>
              choice.setAttribute(
                'aria-pressed',
                String(
                  chosenSummoners[choice.dataset.summonerSlot as SummonerSlot] ===
                    choice.dataset.spell
                )
              )
            );
        }
        if (action === 'choose-bot-difficulty') {
          const level = button.dataset.botDifficulty;
          if (!isBotDifficulty(level)) return;
          chosenDifficulty = level;
          backdrop
            .querySelectorAll<HTMLButtonElement>('[data-bot-difficulty]')
            .forEach((choice) =>
              choice.setAttribute(
                'aria-pressed',
                String(choice.dataset.botDifficulty === chosenDifficulty)
              )
            );
        }
        if (action === 'choose-champion' || action === 'choose-original-champion') {
          const champion = button.dataset.champion as ChampionIdentity;
          if (!playerChoices.includes(champion)) return;
          chosenChampion = champion;
          if (!runesCustomized) {
            chosenRunes = defaultRuneLoadoutForRole(PLAYER_CHAMPION_ROLES[chosenChampion]);
            backdrop
              .querySelectorAll<HTMLButtonElement>('[data-keystone]')
              .forEach((btn) =>
                btn.setAttribute(
                  'aria-pressed',
                  String(btn.dataset.keystone === chosenRunes.keystone)
                )
              );
            backdrop
              .querySelectorAll<HTMLButtonElement>('[data-secondary-rune]')
              .forEach((btn) =>
                btn.setAttribute(
                  'aria-pressed',
                  String(btn.dataset.secondaryRune === chosenRunes.secondary)
                )
              );
            backdrop.querySelectorAll<HTMLButtonElement>('[data-shard-row]').forEach((btn) => {
              const row = btn.dataset.shardRow as 'offense' | 'flex' | 'defense';
              btn.setAttribute(
                'aria-pressed',
                String(btn.dataset.shardId === chosenRunes.shards[row])
              );
            });
          }
          backdrop
            .querySelectorAll<HTMLButtonElement>('[data-champion]')
            .forEach((choice) =>
              choice.setAttribute(
                'aria-pressed',
                String(choice.dataset.champion === chosenChampion)
              )
            );
          backdrop.querySelector('.lane-description')!.textContent = laneDescription();
          backdrop.querySelector<HTMLButtonElement>('[data-action="start-practice"]')!.disabled =
            !canPractice();
          backdrop
            .querySelector('[data-action="start-practice"]')!
            .classList.toggle('practice-unavailable', !canPractice());
          backdrop.querySelector('.practice-description')!.textContent = practiceDescription();
        }
        if (action === 'choose-keystone') {
          const k = button.dataset.keystone as KeystoneId;
          if (!KEYSTONE_IDS.includes(k)) return;
          runesCustomized = true;
          chosenRunes = { ...chosenRunes, keystone: k };
          backdrop
            .querySelectorAll<HTMLButtonElement>('[data-keystone]')
            .forEach((btn) =>
              btn.setAttribute(
                'aria-pressed',
                String(btn.dataset.keystone === chosenRunes.keystone)
              )
            );
        }
        if (action === 'choose-secondary-rune') {
          const s = button.dataset.secondaryRune as SecondaryRuneId;
          if (!SECONDARY_RUNE_IDS.includes(s)) return;
          runesCustomized = true;
          chosenRunes = { ...chosenRunes, secondary: s };
          backdrop
            .querySelectorAll<HTMLButtonElement>('[data-secondary-rune]')
            .forEach((btn) =>
              btn.setAttribute(
                'aria-pressed',
                String(btn.dataset.secondaryRune === chosenRunes.secondary)
              )
            );
        }
        if (action === 'choose-shard') {
          const row = button.dataset.shardRow as 'offense' | 'flex' | 'defense';
          const id = button.dataset.shardId!;
          runesCustomized = true;
          if (row === 'offense' && (OFFENSE_SHARD_IDS as readonly string[]).includes(id))
            chosenRunes = {
              ...chosenRunes,
              shards: { ...chosenRunes.shards, offense: id as OffenseShardId },
            };
          if (row === 'flex' && (FLEX_SHARD_IDS as readonly string[]).includes(id))
            chosenRunes = {
              ...chosenRunes,
              shards: { ...chosenRunes.shards, flex: id as FlexShardId },
            };
          if (row === 'defense' && (DEFENSE_SHARD_IDS as readonly string[]).includes(id))
            chosenRunes = {
              ...chosenRunes,
              shards: { ...chosenRunes.shards, defense: id as DefenseShardId },
            };
          backdrop
            .querySelectorAll<HTMLButtonElement>(`[data-shard-row="${row}"]`)
            .forEach((btn) =>
              btn.setAttribute(
                'aria-pressed',
                String(btn.dataset.shardId === chosenRunes.shards[row])
              )
            );
        }
        if (action === 'start-lanes' || action === 'start-practice') {
          if (action === 'start-practice' && !canPractice()) return;
          this.replacingMatch = true;
          backdrop.querySelectorAll<HTMLButtonElement>('button').forEach((control) => {
            control.disabled = true;
          });
          const dialog = backdrop.querySelector<HTMLElement>('.game-dialog')!;
          dialog.focus({ preventScroll: true });
          const status = document.createElement('p');
          status.className = 'practice-note';
          status.setAttribute('role', 'status');
          status.textContent = 'Starting match…';
          dialog.querySelector('.dialog-rule')!.after(status);
          const mode = action === 'start-lanes' ? 'lanes' : 'practice';
          const passRunes =
            this.world.battlefield.publicRift && (mode === 'lanes' || runesCustomized)
              ? chosenRunes
              : undefined;
          void (
            passRunes
              ? this.actions.startMatch(
                  mode,
                  chosenChampion,
                  chosenSummoners,
                  chosenDifficulty,
                  passRunes
                )
              : chosenDifficulty === DEFAULT_BOT_DIFFICULTY
                ? this.actions.startMatch(mode, chosenChampion, chosenSummoners)
                : this.actions.startMatch(mode, chosenChampion, chosenSummoners, chosenDifficulty)
          ).catch((error) => {
            this.replacingMatch = false;
            this.importError =
              error instanceof Error ? error.message : 'Match could not be started.';
            this.setGraphicsState(this.graphicsState);
          });
        }
        if (action === 'reference-audit') this.toggleModal('reference-audit');
        if (action === 'undo-shop') {
          const err = this.world.undoShop();
          showShopResult(err, 'Last shop transaction undone');
          if (err === null) this.options.repaint?.();
        }
        if (action === 'offline') this.toggleModal('offline');
        if (action === 'match-history') this.toggleModal('match-history');
        if (action === 'files') this.toggleModal('files');
        if (action === 'item-sets') this.toggleModal('item-sets');
        if (action === 'replay') this.toggleModal('replay');
        if (action === 'audio') this.toggleModal('audio');
        if (action === 'settings') this.toggleModal('settings');
        if (action === 'back') this.toggleModal('pause');
        if (action === 'result-back') this.toggleModal('result');
        if (action === 'exit-replay') {
          this.closeModal();
          this.actions.replayControl?.({ type: 'exit' });
        }
        if (action === 'export') {
          try {
            this.actions.exportMatch();
          } catch {
            this.toast('Match could not be downloaded.');
          }
        }
        if (action === 'export-replay') {
          button.disabled = true;
          void (this.actions.exportReplay?.() ?? Promise.resolve())
            .then(() => this.toast('Replay file downloaded.'))
            .catch((error) =>
              this.toast(error instanceof Error ? error.message : 'Replay could not be downloaded.')
            )
            .finally(() => {
              if (button.isConnected) button.disabled = false;
            });
        }
        if (action === 'watch-replay') {
          button.disabled = true;
          void (this.actions.watchCurrentReplay?.() ?? Promise.resolve())
            .catch((error) =>
              this.toast(error instanceof Error ? error.message : 'Replay could not be started.')
            )
            .finally(() => {
              if (button.isConnected) button.disabled = false;
            });
        }
        if (action === 'toggle-sound-modal') {
          this.sound = !this.sound;
          this.actions.sound(this.sound);
          this.updateSoundButton();
          button.setAttribute('aria-pressed', String(this.sound));
          button.textContent = this.sound
            ? 'Sound: Enabled (click to mute)'
            : 'Sound: Muted (click to unmute)';
        }
        if (action === 'toggle-limiter') {
          const current = this.actions.soundMix?.() ?? DEFAULT_SOUND_MIX;
          const updated = this.actions.updateSoundMix?.({
            dynamicLimiter: !current.dynamicLimiter,
          }) ?? { ...current, dynamicLimiter: !current.dynamicLimiter };
          button.setAttribute('aria-pressed', String(updated.dynamicLimiter));
          button.textContent = updated.dynamicLimiter
            ? 'Dynamic fight limiter: On'
            : 'Dynamic fight limiter: Off';
        }
        if (action === 'reset-mix') {
          const updated =
            this.actions.updateSoundMix?.({ ...DEFAULT_SOUND_MIX }) ?? DEFAULT_SOUND_MIX;
          backdrop.querySelectorAll<HTMLButtonElement>('[data-mix-channel]').forEach((preset) => {
            const channel = preset.dataset.mixChannel as 'master' | 'combat' | 'feedback';
            preset.setAttribute(
              'aria-pressed',
              String(Math.abs(updated[channel] - Number(preset.dataset.mixValue)) < 0.01)
            );
          });
          const limiterBtn = backdrop.querySelector<HTMLButtonElement>(
            '[data-action="toggle-limiter"]'
          );
          if (limiterBtn) {
            limiterBtn.setAttribute('aria-pressed', String(updated.dynamicLimiter));
            limiterBtn.textContent = updated.dynamicLimiter
              ? 'Dynamic fight limiter: On'
              : 'Dynamic fight limiter: Off';
          }
          this.toast('Sound mix reset to defaults.');
        }
        if (action === 'challenge') {
          const dummy = this.world.units.find((unit) => unit.kind === 'dummy');
          if (!dummy || this.replaying || this.world.matchMode !== 'practice') return;
          if (this.actions.practiceTool) this.actions.practiceTool('dummy');
          else applyImmediatePracticeTool(this.world, 'dummy');
          this.dummyChallenge.arm(dummy);
          this.updateChallenge();
          this.closeModal();
          return;
        }
        if (action === 'dismiss-challenge') {
          this.dummyChallenge.dismiss();
          this.updateChallenge();
          this.closeModal();
          return;
        }
        if (action === 'resume') this.closeModal();
        if (action === 'help') this.toggleModal('help');
        if (action === 'reset') this.actions.reset();
        if (action === 'save') {
          button.disabled = true;
          void this.actions
            .save()
            .then(() => this.toast('Match saved on this browser.'))
            .catch((error) =>
              this.toast(error instanceof Error ? error.message : 'Match could not be saved.')
            )
            .finally(() => {
              button.disabled = false;
            });
        }
        if (isImmediatePracticeAction(action) || action === 'fast-forward-30s') {
          if (this.dummyChallenge.phase === 'running' || this.dummyChallenge.phase === 'ready') {
            this.dummyChallenge.dismiss();
            this.updateChallenge();
            const start = backdrop.querySelector('[data-action="challenge"]');
            if (start) start.textContent = 'Start dummy challenge';
            const dismiss = backdrop.querySelector<HTMLElement>('[data-action="dismiss-challenge"]');
            if (dismiss) dismiss.hidden = true;
          }
          const feedback = this.actions.practiceTool
            ? this.actions.practiceTool(action)
            : action === 'fast-forward-30s'
              ? (() => {
                  this.world.step(30 * TICK_RATE);
                  return 'Advanced match by 30 seconds';
                })()
              : applyImmediatePracticeTool(this.world, action);
          this.toast(feedback);
        }
      })
    );
    if (which === 'settings') {
      const champion = this.editingChampion();
      const commitSettings = (next: PlayerSettings) => this.saveSettings(next);
      const profileFor = (settings: PlayerSettings, id: ChampionIdentity) =>
        settings.championControls[id] ?? { keybindings: {}, castModeOverrides: {} };
      const commitProfile = (id: ChampionIdentity, profile: ChampionControlOverrides) => {
        const settings = this.currentSettings();
        return commitSettings({
          ...settings,
          championControls: { ...settings.championControls, [id]: profile },
        });
      };
      const redrawSettings = () => {
        this.modal = null;
        this.toggleModal('settings');
        this.root.querySelector<HTMLSelectElement>('[data-controls-scope]')?.focus();
      };
      const scope = backdrop.querySelector<HTMLSelectElement>('[data-controls-scope]');
      scope?.addEventListener('change', () => {
        this.editChampionControls = scope.value === 'champion';
        redrawSettings();
      });
      const stopCapture = () => {
        this.keybindCleanup?.();
        this.keybindCleanup = null;
        this.capturingKeybind = false;
        backdrop
          .querySelectorAll<HTMLButtonElement>('.keybind-btn.capturing')
          .forEach((b) => b.classList.remove('capturing'));
      };
      const syncKeybindButtons = (settings: PlayerSettings) => {
        backdrop.querySelectorAll<HTMLButtonElement>('[data-rebind]').forEach((btn) => {
          const act = btn.dataset.rebind as RebindableAction;
          const kbd = btn.querySelector('kbd');
          if (kbd) kbd.textContent = formatKeybinding(settings.keybindings[act]);
        });
      };
      backdrop.querySelectorAll<HTMLButtonElement>('[data-setting-cast]').forEach((btn) => {
        btn.addEventListener('click', () => {
          stopCapture();
          const settings = this.currentSettings();
          const mode = CAST_MODES.find((candidate) => btn.dataset.settingCast === candidate);
          if (champion) commitProfile(champion, { ...profileFor(settings, champion), castMode: mode });
          else if (mode) commitSettings({ ...settings, castMode: mode });
          backdrop
            .querySelectorAll<HTMLButtonElement>('[data-setting-cast]')
            .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.settingCast === (mode ?? ''))));
        });
      });
      for (const slot of [...SPELL_CAST_SLOTS, ...POINT_CAST_SLOTS]) {
        const select = backdrop.querySelector<HTMLSelectElement>(`[data-slot-cast="${slot}"]`);
        if (!select || select.disabled) continue;
        select.addEventListener('focus', stopCapture);
        select.addEventListener('change', () => {
          const settings = this.currentSettings();
          const profile = champion ? profileFor(settings, champion) : undefined;
          const overrides = { ...(profile ? profile.castModeOverrides : settings.castModeOverrides) };
          const mode = CAST_MODES.find((candidate) => select.value === candidate);
          if (mode) overrides[slot] = mode;
          else delete overrides[slot];
          if (champion && profile) commitProfile(champion, { ...profile, castModeOverrides: overrides });
          else commitSettings({ ...settings, castModeOverrides: overrides });
        });
      }
      const castHandoff = backdrop.querySelector<HTMLButtonElement>('[data-action="toggle-cast-handoff"]');
      const inheritHandoff = backdrop.querySelector<HTMLButtonElement>('[data-action="inherit-cast-handoff"]');
      castHandoff?.addEventListener('click', () => {
        stopCapture();
        const settings = this.currentSettings();
        const enabled = !(champion ? this.controlsSettings(settings) : settings).castHeldOnNextInput;
        if (champion) commitProfile(champion, { ...profileFor(settings, champion), castHeldOnNextInput: enabled });
        else commitSettings({ ...settings, castHeldOnNextInput: enabled });
        inheritHandoff?.setAttribute('aria-pressed', 'false');
        castHandoff.setAttribute('aria-pressed', String(enabled));
      });
      inheritHandoff?.addEventListener('click', () => {
        if (!champion) return;
        stopCapture();
        const settings = this.currentSettings();
        commitProfile(champion, { ...profileFor(settings, champion), castHeldOnNextInput: undefined });
        inheritHandoff.setAttribute('aria-pressed', 'true');
        castHandoff?.setAttribute('aria-pressed', String(settings.castHeldOnNextInput));
      });
      backdrop.querySelectorAll<HTMLButtonElement>('[data-setting-attack-move]').forEach((btn) => {
        btn.addEventListener('click', () => {
          stopCapture();
          const mode = btn.dataset.settingAttackMove as AttackMoveMode;
          const updated = commitSettings({ ...this.currentSettings(), attackMoveMode: mode });
          backdrop
            .querySelectorAll<HTMLButtonElement>('[data-setting-attack-move]')
            .forEach((b) =>
              b.setAttribute('aria-pressed', String(b.dataset.settingAttackMove === updated.attackMoveMode))
            );
        });
      });
      const attackMoveCursor = backdrop.querySelector<HTMLButtonElement>(
        '[data-action="toggle-attack-move-cursor"]'
      );
      attackMoveCursor?.addEventListener('click', () => {
        stopCapture();
        const settings = this.currentSettings();
        const updated = commitSettings({ ...settings, attackMoveOnCursor: !settings.attackMoveOnCursor });
        attackMoveCursor.setAttribute('aria-pressed', String(updated.attackMoveOnCursor));
      });
      const minimapMovement = backdrop.querySelector<HTMLButtonElement>(
        '[data-action="toggle-minimap-movement"]'
      );
      minimapMovement?.addEventListener('click', () => {
        stopCapture();
        const settings = this.currentSettings();
        const updated = commitSettings({
          ...settings,
          allowMinimapMovement: !settings.allowMinimapMovement,
        });
        minimapMovement.setAttribute('aria-pressed', String(updated.allowMinimapMovement));
      });
      const minimapSide = backdrop.querySelector<HTMLButtonElement>(
        '[data-action="toggle-minimap-side"]'
      );
      minimapSide?.addEventListener('click', () => {
        stopCapture();
        const settings = this.currentSettings();
        const updated = commitSettings({ ...settings, showMinimapOnLeft: !settings.showMinimapOnLeft });
        minimapSide.setAttribute('aria-pressed', String(updated.showMinimapOnLeft));
      });
      for (const [action, setting] of [
        ['toggle-neutral-camps', 'showNeutralCamps'],
        ['toggle-camp-timers', 'enableAllCampTimers'],
      ] as const) {
        const button = backdrop.querySelector<HTMLButtonElement>(`[data-action="${action}"]`);
        button?.addEventListener('click', () => {
          stopCapture();
          const settings = this.currentSettings();
          const updated = commitSettings({ ...settings, [setting]: !settings[setting] });
          button.setAttribute('aria-pressed', String(updated[setting]));
        });
      }
      backdrop.querySelector<HTMLButtonElement>('[data-action="toggle-team-frames"]')?.addEventListener('click', (ev) => {
        stopCapture();
        const btn = ev.currentTarget as HTMLButtonElement;
        const cur = this.currentSettings();
        const updated = commitSettings({ ...cur, showTeamFramesOnLeft: !cur.showTeamFramesOnLeft });
        btn.setAttribute('aria-pressed', String(updated.showTeamFramesOnLeft));
      });
      backdrop.querySelector<HTMLButtonElement>('[data-action="toggle-mirror-scoreboard"]')?.addEventListener('click', (ev) => {
        stopCapture();
        const btn = ev.currentTarget as HTMLButtonElement;
        const cur = this.currentSettings();
        const updated = commitSettings({ ...cur, mirrorScoreboardLayout: !cur.mirrorScoreboardLayout });
        btn.setAttribute('aria-pressed', String(updated.mirrorScoreboardLayout));
      });
      const defaultCamera = backdrop.querySelector<HTMLSelectElement>('[data-setting-default-camera]');
      defaultCamera?.addEventListener('focus', stopCapture);
      defaultCamera?.addEventListener('change', () => {
        const mode = DEFAULT_CAMERA_MODES.find((value) => value === defaultCamera.value);
        if (mode) commitSettings({ ...this.currentSettings(), defaultCameraMode: mode });
      });
      const cameraLockMode = backdrop.querySelector<HTMLSelectElement>(
        '[data-setting-camera-lock-mode]'
      );
      cameraLockMode?.addEventListener('focus', stopCapture);
      cameraLockMode?.addEventListener('change', () => {
        const mode = CAMERA_LOCK_MODES.find((value) => value === cameraLockMode.value);
        if (mode) commitSettings({ ...this.currentSettings(), cameraLockMode: mode });
      });
      for (const [key] of [...CAMERA_SPEED_CONTROLS, ...INTERFACE_SCALE_CONTROLS]) {
        const slider = backdrop.querySelector<HTMLInputElement>(
          `[data-percentage-setting="${key}"]`
        )!;
        const readout = slider.nextElementSibling!;
        slider.addEventListener('focus', stopCapture);
        slider.addEventListener('input', () => {
          const value = `${slider.value}%`;
          slider.setAttribute('aria-valuetext', value);
          readout.textContent = value;
        });
        slider.addEventListener('change', () => {
          commitSettings({ ...this.currentSettings(), [key]: slider.valueAsNumber });
        });
      }
      const smoothCamera = backdrop.querySelector<HTMLButtonElement>(
        '[data-action="toggle-smooth-camera"]'
      );
      smoothCamera?.addEventListener('click', () => {
        stopCapture();
        const settings = this.currentSettings();
        const updated = commitSettings({ ...settings, smoothCamera: !settings.smoothCamera });
        smoothCamera.setAttribute('aria-pressed', String(updated.smoothCamera));
      });
      const dragScroll = backdrop.querySelector<HTMLButtonElement>(
        '[data-action="toggle-drag-scroll"]'
      );
      dragScroll?.addEventListener('click', () => {
        stopCapture();
        const settings = this.currentSettings();
        const updated = commitSettings({
          ...settings,
          mouseButtonDragScroll: !settings.mouseButtonDragScroll,
        });
        dragScroll.setAttribute('aria-pressed', String(updated.mouseButtonDragScroll));
      });
      const reviveCamera = backdrop.querySelector<HTMLButtonElement>('[data-action="toggle-revive-camera"]');
      reviveCamera?.addEventListener('click', () => {
        stopCapture();
        const settings = this.currentSettings();
        const updated = commitSettings({ ...settings, moveCameraOnRevive: !settings.moveCameraOnRevive });
        reviveCamera.setAttribute('aria-pressed', String(updated.moveCameraOnRevive));
      });
      const wheelZoom = backdrop.querySelector<HTMLButtonElement>('[data-action="toggle-wheel-zoom"]');
      wheelZoom?.addEventListener('click', () => {
        stopCapture();
        const settings = this.currentSettings();
        const updated = commitSettings({ ...settings, zoomCameraOnWheel: !settings.zoomCameraOnWheel });
        wheelZoom.setAttribute('aria-pressed', String(updated.zoomCameraOnWheel));
      });
      backdrop.querySelectorAll<HTMLButtonElement>('[data-setting-tco]').forEach((btn) => {
        btn.addEventListener('click', () => {
          stopCapture();
          const mode = btn.dataset.settingTco as TargetChampionsOnlyMode;
          const updated = commitSettings({
            ...this.currentSettings(),
            targetChampionsOnlyMode: mode,
          });
          backdrop
            .querySelectorAll<HTMLButtonElement>('[data-setting-tco]')
            .forEach((b) =>
              b.setAttribute('aria-pressed', String(b.dataset.settingTco === updated.targetChampionsOnlyMode))
            );
        });
      });
      backdrop.querySelector<HTMLButtonElement>('[data-action="toggle-self-cast"]')?.addEventListener('click', (ev) => {
        stopCapture();
        const btn = ev.currentTarget as HTMLButtonElement;
        const cur = this.currentSettings();
        const updated = commitSettings({ ...cur, selfCastModifier: !cur.selfCastModifier });
        btn.setAttribute('aria-pressed', String(updated.selfCastModifier));
        btn.textContent = updated.selfCastModifier
          ? 'Alt + ability self-cast: On'
          : 'Alt + ability self-cast: Off';
      });
      backdrop.querySelector<HTMLButtonElement>('[data-action="disable-hud-spell-click"]')?.addEventListener('click', (ev) => {
        stopCapture();
        const btn = ev.currentTarget as HTMLButtonElement;
        const cur = this.currentSettings();
        const updated = commitSettings({ ...cur, disableHudSpellClick: !cur.disableHudSpellClick });
        btn.setAttribute('aria-pressed', String(updated.disableHudSpellClick));
      });
      backdrop.querySelector<HTMLButtonElement>('[data-action="toggle-component-purchasing"]')?.addEventListener('click', (ev) => {
        stopCapture();
        const btn = ev.currentTarget as HTMLButtonElement;
        const cur = this.currentSettings();
        const updated = commitSettings({
          ...cur,
          enableItemComponentPurchasing: !cur.enableItemComponentPurchasing,
        });
        btn.setAttribute('aria-pressed', String(updated.enableItemComponentPurchasing));
      });
      backdrop.querySelector<HTMLButtonElement>('[data-action="toggle-spell-costs"]')?.addEventListener('click', (ev) => {
        stopCapture();
        const btn = ev.currentTarget as HTMLButtonElement;
        const cur = this.currentSettings();
        const updated = commitSettings({ ...cur, showSpellCosts: !cur.showSpellCosts });
        btn.setAttribute('aria-pressed', String(updated.showSpellCosts));
      });
      backdrop.querySelector<HTMLButtonElement>('[data-action="toggle-attack-range"]')?.addEventListener('click', (ev) => {
        stopCapture();
        const btn = ev.currentTarget as HTMLButtonElement;
        const cur = this.currentSettings();
        const updated = commitSettings({ ...cur, showAttackRange: !cur.showAttackRange });
        btn.setAttribute('aria-pressed', String(updated.showAttackRange));
      });
      backdrop.querySelector<HTMLButtonElement>('[data-action="toggle-line-missile-display"]')?.addEventListener('click', (ev) => {
        stopCapture();
        const btn = ev.currentTarget as HTMLButtonElement;
        const cur = this.currentSettings();
        const updated = commitSettings({ ...cur, lineMissileDisplay: !cur.lineMissileDisplay });
        btn.setAttribute('aria-pressed', String(updated.lineMissileDisplay));
      });
      backdrop.querySelector<HTMLButtonElement>('[data-action="toggle-spell-recommendation"]')?.addEventListener('click', (ev) => {
        stopCapture();
        const btn = ev.currentTarget as HTMLButtonElement;
        const cur = this.currentSettings();
        const updated = commitSettings({ ...cur, showSpellRecommendation: !cur.showSpellRecommendation });
        btn.setAttribute('aria-pressed', String(updated.showSpellRecommendation));
      });
      const cooldownDisplay = backdrop.querySelector<HTMLSelectElement>(
        '[data-setting-cooldown-display]'
      );
      cooldownDisplay?.addEventListener('focus', stopCapture);
      cooldownDisplay?.addEventListener('change', () => {
        const mode = ABILITY_COOLDOWN_DISPLAYS.find((value) => value === cooldownDisplay.value);
        if (mode) commitSettings({ ...this.currentSettings(), abilityCooldownDisplay: mode });
      });
      backdrop.querySelector<HTMLButtonElement>('[data-action="toggle-target-frame"]')?.addEventListener('click', (ev) => {
        stopCapture();
        const btn = ev.currentTarget as HTMLButtonElement;
        const cur = this.currentSettings();
        const updated = commitSettings({ ...cur, showTargetFrameOnAttack: !cur.showTargetFrameOnAttack });
        btn.setAttribute('aria-pressed', String(updated.showTargetFrameOnAttack));
      });
      backdrop.querySelector<HTMLButtonElement>('[data-action="toggle-health-bars"]')?.addEventListener('click', (ev) => {
        stopCapture();
        const btn = ev.currentTarget as HTMLButtonElement;
        const cur = this.currentSettings();
        const updated = commitSettings({ ...cur, showHealthBars: !cur.showHealthBars });
        btn.setAttribute('aria-pressed', String(updated.showHealthBars));
      });
      const nameplate = backdrop.querySelector<HTMLSelectElement>('[data-setting-nameplate]');
      nameplate?.addEventListener('focus', stopCapture);
      nameplate?.addEventListener('change', () => {
        const mode = NAMEPLATE_MODES.find((value) => value === nameplate.value);
        if (mode) commitSettings({ ...this.currentSettings(), nameplateMode: mode });
      });
      const lossOfControl = backdrop.querySelector<HTMLButtonElement>(
        '[data-action="toggle-loss-of-control-ui"]'
      );
      lossOfControl?.addEventListener('click', () => {
        stopCapture();
        const settings = this.currentSettings();
        const updated = commitSettings({
          ...settings,
          showLossOfControlUi: !settings.showLossOfControlUi,
        });
        lossOfControl.setAttribute('aria-pressed', String(updated.showLossOfControlUi));
      });
      const hudAnimations = backdrop.querySelector<HTMLButtonElement>(
        '[data-action="toggle-hud-animations"]'
      );
      hudAnimations?.addEventListener('click', () => {
        stopCapture();
        const settings = this.currentSettings();
        const updated = commitSettings({ ...settings, hudAnimations: !settings.hudAnimations });
        hudAnimations.setAttribute('aria-pressed', String(updated.hudAnimations));
      });
      const damageFlash = backdrop.querySelector<HTMLButtonElement>('[data-action="toggle-damage-flash"]');
      damageFlash?.addEventListener('click', () => {
        stopCapture();
        const settings = this.currentSettings();
        const updated = commitSettings({ ...settings, screenFlashOnDamage: !settings.screenFlashOnDamage });
        damageFlash.setAttribute('aria-pressed', String(updated.screenFlashOnDamage));
      });
      const controlFlash = backdrop.querySelector<HTMLButtonElement>('[data-action="toggle-control-flash"]');
      controlFlash?.addEventListener('click', () => {
        stopCapture();
        const settings = this.currentSettings();
        const updated = commitSettings({
          ...settings,
          screenFlashOnLossOfControl: !settings.screenFlashOnLossOfControl,
        });
        controlFlash.setAttribute('aria-pressed', String(updated.screenFlashOnLossOfControl));
      });
      const fpsDisplay = backdrop.querySelector<HTMLButtonElement>('[data-action="toggle-fps"]');
      fpsDisplay?.addEventListener('click', () => {
        stopCapture();
        fpsDisplay.setAttribute('aria-pressed', String(this.toggleFpsDisplay()));
      });
      backdrop.querySelectorAll<HTMLButtonElement>('[data-setting-color]').forEach((btn) => {
        btn.addEventListener('click', () => {
          stopCapture();
          const mode = btn.dataset.settingColor as ColorVisionMode;
          const updated = commitSettings({ ...this.currentSettings(), colorVision: mode });
          backdrop
            .querySelectorAll<HTMLButtonElement>('[data-setting-color]')
            .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.settingColor === updated.colorVision)));
        });
      });
      const resolutions = backdrop.querySelectorAll<HTMLButtonElement>('[data-render-scale]');
      resolutions.forEach((button) => {
        button.addEventListener('click', () => {
          stopCapture();
          const scale = RENDER_MODES.find((value) => String(value) === button.dataset.renderScale);
          if (!scale) return;
          const updated = commitSettings({ ...this.currentSettings(), renderScale: scale });
          for (const option of resolutions)
            option.setAttribute('aria-pressed', String(option.dataset.renderScale === String(updated.renderScale)));
        });
      });
      backdrop.querySelectorAll<HTMLButtonElement>('[data-setting-hud-scale]').forEach((btn) => {
        btn.addEventListener('click', () => {
          stopCapture();
          const scale = Number(btn.dataset.settingHudScale) as HudScale;
          const updated = commitSettings({ ...this.currentSettings(), hudScale: scale });
          backdrop
            .querySelectorAll<HTMLButtonElement>('[data-setting-hud-scale]')
            .forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.settingHudScale) === updated.hudScale)));
        });
      });
      backdrop.querySelectorAll<HTMLButtonElement>('[data-setting-text-scale]').forEach((btn) => {
        btn.addEventListener('click', () => {
          stopCapture();
          const scale = Number(btn.dataset.settingTextScale) as TextScale;
          const updated = commitSettings({ ...this.currentSettings(), textScale: scale });
          backdrop
            .querySelectorAll<HTMLButtonElement>('[data-setting-text-scale]')
            .forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.settingTextScale) === updated.textScale)));
        });
      });
      backdrop.querySelector<HTMLButtonElement>('[data-action="toggle-reduced-motion"]')?.addEventListener('click', (ev) => {
        stopCapture();
        const btn = ev.currentTarget as HTMLButtonElement;
        const cur = this.currentSettings();
        const updated = commitSettings({ ...cur, reducedMotion: !cur.reducedMotion });
        btn.setAttribute('aria-pressed', String(updated.reducedMotion));
        btn.textContent = updated.reducedMotion ? 'Reduced motion: On' : 'Reduced motion: Off';
      });
      backdrop.querySelector<HTMLButtonElement>('[data-action="reset-settings"]')?.addEventListener('click', () => {
        stopCapture();
        if (champion) {
          const settings = this.currentSettings();
          const championControls = { ...settings.championControls };
          delete championControls[champion];
          commitSettings({ ...settings, championControls });
          redrawSettings();
          this.toast(`${championProfile(champion).name} controls now use global settings.`);
          return;
        }
        const updated = this.actions.resetPlayerSettings?.() ?? defaultPlayerSettings(false);
        this.applySettingsToHud(updated);
        this.toggleModal('settings');
        this.toast('Controls and accessibility reset to defaults.');
      });
      const captureKey = (
        btn: HTMLButtonElement,
        label: string,
        assign: (key: string) => { message: string; retry?: boolean },
        canClear = false
      ) => {
        stopCapture();
        const status = btn.closest('.keybind-section')?.querySelector<HTMLElement>('.keybind-status');
        const report = (message: string) => {
          if (status) status.textContent = message;
        };
        this.capturingKeybind = true;
        btn.classList.add('capturing');
        report(`Press a new key for ${label} (${canClear ? 'Backspace to clear, ' : ''}Esc to cancel)…`);
        const onKey = (event: KeyboardEvent) => {
          event.preventDefault();
          event.stopPropagation();
          if (event.repeat) return;
          if (event.key === 'Escape') {
            stopCapture();
            report('Keybinding unchanged.');
            return;
          }
          const clear = canClear && (event.key === 'Backspace' || event.key === 'Delete');
          const key = clear ? '' : normalizeBindingKey(event.key, event.code);
          const hasModifier = event.altKey || event.ctrlKey || event.metaKey || event.shiftKey;
          if (key === null || (canClear && hasModifier)) {
            report(`Key "${event.key}" cannot be assigned. Press another key or Esc.`);
            return;
          }
          const result = assign(key);
          report(result.message);
          if (!result.retry) stopCapture();
        };
        window.addEventListener('keydown', onKey, { capture: true });
        this.keybindCleanup = () => window.removeEventListener('keydown', onKey, { capture: true });
      };
      const occupied = (key: string) => ({
        message: `${formatKeybinding(key)} is already bound. Press another key or Esc.`,
        retry: true,
      });
      backdrop.querySelectorAll<HTMLButtonElement>('[data-rebind]').forEach((btn) => {
        const act = REBINDABLE_ACTIONS.find((action) => action === btn.dataset.rebind);
        if (!act) return;
        btn.addEventListener('click', () =>
          captureKey(btn, REBINDABLE_ACTION_LABELS[act], (key) => {
            const cur = this.currentSettings();
            if (cur.dedicatedCastKeys.some((binding) => binding.key === key)) return occupied(key);
            const bindings = champion ? this.controlsSettings(cur).keybindings : cur.keybindings;
            const result = rebindAction(bindings, act, key);
            if (!result) {
              return { message: 'That key cannot be bound. Press another key or Esc.', retry: true };
            }
            let updated: PlayerSettings;
            if (champion) {
              const profile = profileFor(cur, champion);
              const keybindings = { ...profile.keybindings, [act]: key };
              if (result.swappedWith)
                keybindings[result.swappedWith] = result.keybindings[result.swappedWith];
              updated = this.controlsSettings(commitProfile(champion, { ...profile, keybindings }));
            } else {
              updated = commitSettings({ ...cur, keybindings: result.keybindings });
            }
            syncKeybindButtons(updated);
            const swap = result.swappedWith
              ? ` (swapped with ${REBINDABLE_ACTION_LABELS[result.swappedWith]})`
              : '';
            return { message: `Bound ${REBINDABLE_ACTION_LABELS[act]} to ${formatKeybinding(key)}${swap}.` };
          })
        );
      });
      backdrop.querySelectorAll<HTMLDetailsElement>('.dedicated-cast-keys').forEach((section) => {
        section.addEventListener('toggle', () => {
          if (!section.open && section.querySelector('.capturing')) stopCapture();
        });
      });
      backdrop.querySelectorAll<HTMLButtonElement>('[data-cast-key-slot]').forEach((btn) => {
        const slot = DEDICATED_CAST_SLOTS.find((candidate) => candidate === btn.dataset.castKeySlot);
        const mode = CAST_MODES.find((candidate) => candidate === btn.dataset.castKeyMode);
        if (!slot || !mode) return;
        const label = btn.getAttribute('aria-label')?.slice('Bind '.length) ?? REBINDABLE_ACTION_LABELS[slot];
        btn.addEventListener('click', () =>
          captureKey(
            btn,
            label,
            (key) => {
              const cur = this.currentSettings();
              const dedicatedCastKeys = cur.dedicatedCastKeys.filter(
                (binding) => binding.slot !== slot || binding.mode !== mode
              );
              if (
                key &&
                (primaryBindingOwnsKey(key, cur) || dedicatedCastKeys.some((binding) => binding.key === key))
              )
                return occupied(key);
              if (key) dedicatedCastKeys.push({ slot, mode, key });
              commitSettings({ ...cur, dedicatedCastKeys });
              const kbd = btn.querySelector('kbd');
              if (kbd) kbd.textContent = key ? formatKeybinding(key) : 'Unbound';
              return { message: key ? `Bound ${label} to ${formatKeybinding(key)}.` : `Cleared ${label}.` };
            },
            true
          )
        );
      });
    }
    if (which === 'pause') preloadPauseModalModules();
    if (which === 'reference-audit') {
      if (cachedReferenceCoverage) {
        bindReferenceAuditFilters(backdrop);
      } else {
        const host = backdrop.querySelector<HTMLElement>('.audit-content');
        if (host) {
          void loadReferenceCoverageModule().then((mod) => {
            if (this.modal !== 'reference-audit' || !backdrop.isConnected) return;
            host.innerHTML = buildReferenceAuditInnerMarkup(mod);
            bindReferenceAuditFilters(backdrop);
          });
        }
      }
    }
    if (which === 'audio') {
      backdrop.querySelectorAll<HTMLButtonElement>('[data-mix-channel]').forEach((preset) => {
        preset.addEventListener('click', () => {
          const channel = preset.dataset.mixChannel as 'master' | 'combat' | 'feedback';
          const value = Number(preset.dataset.mixValue);
          const updated = this.actions.updateSoundMix?.({ [channel]: value }) ?? DEFAULT_SOUND_MIX;
          backdrop
            .querySelectorAll<HTMLButtonElement>(`[data-mix-channel="${channel}"]`)
            .forEach((btn) =>
              btn.setAttribute(
                'aria-pressed',
                String(Math.abs(updated[channel] - Number(btn.dataset.mixValue)) < 0.01)
              )
            );
        });
      });
    }
    if (which === 'replay') {
      const dialog = backdrop.querySelector<HTMLElement>('.game-dialog')!;
      const fileInput = dialog.querySelector<HTMLInputElement>('input[type="file"]')!;
      const choose = dialog.querySelector<HTMLButtonElement>('[data-action="choose-replay-file"]')!;
      const watchLoaded = dialog.querySelector<HTMLButtonElement>(
        '[data-action="load-replay-file"]'
      )!;
      const status = dialog.querySelector<HTMLElement>('.replay-file-status')!;
      let preparedLog: MatchReplayLog | null = null;
      let selection = 0;
      choose.onclick = () => fileInput.click();
      fileInput.onchange = () => {
        const file = fileInput.files?.[0];
        fileInput.value = '';
        if (!file || !this.actions.prepareReplay) return;
        const generation = ++selection;
        preparedLog = null;
        watchLoaded.hidden = true;
        status.textContent = 'Verifying replay file…';
        void this.actions
          .prepareReplay(file)
          .then((result) => {
            if (!dialog.isConnected || generation !== selection) return;
            preparedLog = result.log;
            status.textContent = result.description;
            watchLoaded.hidden = false;
            watchLoaded.focus();
          })
          .catch((error) => {
            if (!dialog.isConnected || generation !== selection) return;
            status.textContent =
              error instanceof Error ? error.message : 'Replay file could not be read.';
          });
      };
      watchLoaded.onclick = () => {
        if (!preparedLog || !this.actions.watchPreparedReplay) return;
        watchLoaded.disabled = true;
        status.textContent = 'Opening replay…';
        void this.actions.watchPreparedReplay(preparedLog).catch((error) => {
          if (!dialog.isConnected) return;
          watchLoaded.disabled = false;
          status.textContent =
            error instanceof Error ? error.message : 'Replay could not be opened.';
        });
      };
    }
    if (which === 'files') {
      const dialog = backdrop.querySelector<HTMLElement>('.game-dialog')!;
      const fileInput = dialog.querySelector<HTMLInputElement>('input[type="file"]')!;
      const choose = dialog.querySelector<HTMLButtonElement>('[data-action="choose-file"]')!;
      const recovery = dialog.querySelector<HTMLButtonElement>('[data-action="recovery"]')!;
      const load = dialog.querySelector<HTMLButtonElement>('[data-action="load-file"]')!;
      const status = dialog.querySelector<HTMLElement>('.file-status')!;
      let prepared: PreparedMatchImport | null = null;
      let selection = 0;
      choose.onclick = () => fileInput.click();
      const preview = (prepare: () => Promise<PreparedMatchImport | null>, checking: string) => {
        const generation = ++selection;
        prepared = null;
        load.hidden = true;
        status.textContent = checking;
        void prepare()
          .then((result) => {
            if (!dialog.isConnected || generation !== selection) return;
            if (!result) {
              status.textContent = 'No recovery checkpoint is available on this browser yet.';
              return;
            }
            prepared = result;
            status.textContent = result.description;
            load.hidden = false;
            load.focus();
          })
          .catch((error) => {
            if (!dialog.isConnected || generation !== selection) return;
            status.textContent =
              error instanceof Error ? error.message : 'Match file could not be read.';
          });
      };
      fileInput.onchange = () => {
        const file = fileInput.files?.[0];
        fileInput.value = '';
        if (file) preview(() => this.actions.prepareImport(file), 'Checking match file…');
      };
      recovery.onclick = () =>
        preview(() => this.actions.prepareRecovery(), 'Checking recovery checkpoint…');
      load.onclick = () => {
        if (!prepared || this.replacingMatch) return;
        this.replacingMatch = true;
        this.importError = '';
        dialog.querySelector('.import-error')?.remove();
        dialog.querySelectorAll<HTMLButtonElement>('button').forEach((button) => {
          button.disabled = true;
        });
        dialog.focus({ preventScroll: true });
        status.textContent = 'Loading match…';
        void prepared.load().catch((error) => {
          this.replacingMatch = false;
          dialog.querySelectorAll<HTMLButtonElement>('button').forEach((button) => {
            button.disabled = false;
          });
          status.textContent =
            error instanceof Error ? error.message : 'Match could not be loaded.';
          if (dialog.isConnected) load.focus();
          else {
            // Graphics interruption can replace the import dialog while its write is pending.
            // Rebuild the current recovery/pause surface after releasing the import lock.
            this.importError = status.textContent;
            this.setGraphicsState(this.graphicsState);
            this.toast(status.textContent);
          }
        });
      };
    }
    const showShopResult = (result: string | null, success: string) => {
      const message = backdrop.querySelector<HTMLElement>('.shop-message')!;
      message.textContent = result ?? success;
      message.classList.toggle('error', !!result);
      backdrop.querySelector('.shop-balance b')!.textContent =
        `◆ ${Math.floor(this.world.player.gold)}`;
      this.updateHudInventory();
      this.updateShopOwnedItems();
      this.updateShopPurchases();
    };
    this.updateShopOwnedItems();
    backdrop.querySelectorAll<HTMLButtonElement>('[data-trinket]').forEach((button) => {
      button.addEventListener('click', async () => {
        if (this.buyingItem) return;
        const world = this.world;
        this.buyingItem = true;
        this.updateShopPurchases();
        backdrop.querySelector<HTMLElement>('.shop-message')!.textContent = 'Preparing trinket…';
        try {
          const result = await this.actions.swapTrinket(button.dataset.trinket as TrinketKind);
          if (this.world === world) {
            if (result === null) this.options.repaint?.();
            if (this.modal === 'shop' && button.isConnected)
              showShopResult(result, 'Trinket equipped');
          }
        } finally {
          this.buyingItem = false;
          this.updateShopPurchases();
        }
      });
    });
    if (which === 'shop') {
      this.refreshShopCatalog = mountShopCatalog(
        backdrop,
        this.currentSettings().shopCatalogTab,
        (tab) => this.saveSettings({ ...this.currentSettings(), shopCatalogTab: tab }),
        shopSets,
        this.shopItemSetSelection ?? readItemSetSelection(),
        (key) => {
          this.shopItemSetSelection = writeItemSetSelection(key) ? null : key;
          recipe.syncSelection();
          this.updateShopPurchases();
        },
        (id, source) => recipe.inspect(id, source)
      );
      const buy = async (id: string, button: HTMLButtonElement, firstComponent?: string) => {
        if (this.buyingItem) return;
        const world = this.world;
        this.buyingItem = true;
        this.updateShopPurchases();
        backdrop.querySelector<HTMLElement>('.shop-message')!.textContent = 'Preparing purchase…';
        let count = 0;
        try {
          let next = firstComponent ?? id;
          let result: string | null;
          for (;;) {
            result = await this.actions.buyItem(next);
            if (result !== null || this.world !== world) break;
            count++;
            if (!firstComponent) {
              if (this.queuedShopItem === id) this.queuedShopItem = null;
              break;
            }
            if (this.modal !== 'shop' || !button.isConnected) break;
            const action = recipeAction(world, shopItems.get(id)!, id);
            if (action.kind !== 'components') break;
            next = action.next.id;
          }
          if (this.world === world && this.modal === 'shop' && button.isConnected) {
            const status = firstComponent
              ? `${count} component${count === 1 ? '' : 's'} purchased`
              : 'Item purchased';
            showShopResult(result, status);
          }
        } finally {
          this.buyingItem = false;
          this.updateGold();
          this.updateShopPurchases();
          if (count && this.world === world) this.options.repaint?.();
        }
      };
      const panels = backdrop.querySelector<HTMLElement>('.shop-panels')!;
      const shopMessage = backdrop.querySelector<HTMLElement>('.shop-message')!;
      mountShopPing(
        panels,
        `${shopPurchaseControls}, [data-recipe-id], [data-recipe-upgrade]`,
        (button) => {
          const item = shopItems.get(
            button.dataset.recipeId ?? button.dataset.recipeUpgrade ?? shopPurchaseItemId(button)
          )!;
          shopMessage.classList.remove('error');
          shopMessage.textContent = shopItemPingMessage(this.world, item);
        }
      );
      const quick = mountShopQuickbuy(backdrop, this.currentSettings().shopQuickbuyPins, (group, pinned) => {
        const settings = this.currentSettings();
        this.saveSettings({
          ...settings,
          shopQuickbuyPins: { ...settings.shopQuickbuyPins, [group]: pinned },
        });
      });
      const recipe = mountShopRecipe(
        panels,
        this.shopRecipeSelection,
        {
          world: () => this.world,
          busy: () => this.buyingItem,
          queued: () => this.queuedShopItem,
          componentShortcuts: () => this.currentSettings().enableItemComponentPurchasing,
          activate: (id, action, button) => {
            if (action.kind === 'purchase') {
              void buy(id, button);
            } else if (action.kind === 'components') {
              this.queuedShopItem = id;
              void buy(id, button, action.next.id);
            } else if (action.kind === 'queue' || action.kind === 'replace') {
              this.queuedShopItem = id;
              this.updateGold();
              showShopResult(null, `${shopItems.get(id)!.name} queued`);
            } else if (action.kind === 'unavailable') {
              showShopResult(action.reason, '');
            }
          },
          select: (selection) => {
            this.shopRecipeSelection = selection;
          },
          syncQuickbuy: quick.syncCompact,
        }
      );
      this.refreshShopRecipe = recipe.refresh;
      const shopOwned = panels.querySelector<HTMLElement>('.shop-owned')!;
      const sell = ({ slot, item }: NonNullable<Hud['shopSale']>) => {
        if (this.buyingItem) {
          showShopResult('Wait for the current purchase to finish.', '');
          return;
        }
        if (this.world.player.inventory[slot] !== item) {
          showShopResult('Inventory changed. Select the item again.', '');
          return;
        }
        const result = this.world.sell(slot);
        showShopResult(result, 'Item sold');
        if (result === null) this.options.repaint?.();
      };
      const selectOwned = (selection: NonNullable<Hud['shopSale']>, source?: HTMLButtonElement) => {
        if (this.world.player.inventory[selection.slot] !== selection.item) {
          showShopResult('Inventory changed. Select the item again.', '');
          return;
        }
        if (!source) {
          this.updateShopOwnedItems();
          quick.openInventory();
          source = shopOwned.querySelector<HTMLButtonElement>(`[data-sell="${selection.slot}"]`)!;
          source.focus({ preventScroll: true });
        }
        this.shopSale = selection;
        recipe.inspect(selection.item, source);
        this.updateShopSale();
      };
      this.shopHudItemAction = (selection, immediate) => {
        if (immediate) sell(selection);
        else selectOwned(selection);
      };
      for (const eventName of ['click', 'contextmenu'] as const) {
        shopOwned.addEventListener(eventName, (event) => {
          const button = (event.target as Element).closest<HTMLButtonElement>('[data-sell]');
          if (!button) return;
          const selection = { slot: Number(button.dataset.sell), item: button.dataset.item! };
          if (eventName === 'contextmenu') {
            event.preventDefault();
            button.focus({ preventScroll: true });
            sell(selection);
          } else {
            selectOwned(selection, button);
          }
        });
      }
      const confirmSale = panels.querySelector<HTMLButtonElement>('[data-confirm-sale]')!;
      confirmSale.addEventListener('click', () => {
        if (!this.shopSale) return;
        const wasFocused = document.activeElement === confirmSale;
        const { slot } = this.shopSale;
        sell(this.shopSale);
        if (!this.shopSale && wasFocused) {
          const buttons = [...shopOwned.querySelectorAll<HTMLButtonElement>('[data-sell]')];
          const next = buttons.find((button) => Number(button.dataset.sell) >= slot) ?? buttons.at(-1);
          (next ?? shopInventoryControl(backdrop)).focus();
        }
      });
      panels.closest<HTMLElement>('.game-dialog')!.addEventListener('keydown', (event) => {
        if (
          event.defaultPrevented || event.isComposing || event.repeat ||
          event.ctrlKey || event.altKey || event.metaKey || event.shiftKey ||
          event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement
        ) return;
        const key = normalizeBindingKey(event.key, event.code);
        const settings = this.controlsSettings();
        const slot = key === BONUS_ITEM_KEY
          ? ITEM_HOTKEY_SLOTS.length
          : ITEM_HOTKEY_SLOTS.findIndex((action) => settings.keybindings[action] === key);
        const button = shopOwned.querySelector<HTMLButtonElement>(`[data-sell="${slot}"]`);
        if (!button) return;
        event.preventDefault();
        selectOwned({ slot, item: button.dataset.item! });
      });
      this.updateShopPurchases();
    }
    if (which === 'item-sets') {
      const dialog = backdrop.querySelector<HTMLElement>('.game-dialog')!;
      const { inventory, itemState } = this.world.player;
      const currentBuild =
        this.world.battlefield.publicRift && inventory.some(Boolean)
          ? {
              title: `${championProfile(currentChampion ?? 'ashe').name} build`,
              inventory,
              slotStacks: itemState?.slotStacks,
            }
          : null;
      if (cachedItemSetManager) {
        cachedItemSetManager.mountItemSetManager(dialog, setApplies, currentBuild);
      } else {
        void loadItemSetManagerModule().then(({ itemSetManagerMarkup, mountItemSetManager }) => {
          if (this.modal !== 'item-sets' || !backdrop.isConnected) return;
          const placeholder = dialog.querySelector<HTMLElement>('.item-set-manager');
          if (!placeholder) return;
          placeholder.outerHTML = itemSetManagerMarkup;
          dialog
            .querySelector<HTMLButtonElement>('.item-set-manager [data-action="back"]')
            ?.addEventListener('click', () => {
              if (!this.replacingMatch) this.toggleModal('pause');
            });
          mountItemSetManager(dialog, setApplies, currentBuild);
          dialog.querySelector<HTMLButtonElement>('.primary-button:not([hidden])')?.focus();
        });
      }
    }
    if (which === 'offline') {
      const panel = backdrop.querySelector<HTMLElement>('.offline-panel')!;
      if (cachedOfflinePack) {
        this.offlineCleanup = cachedOfflinePack.mountOfflinePack(panel);
      } else {
        void loadOfflinePackModule().then(({ mountOfflinePack }) => {
          if (this.modal !== 'offline' || !backdrop.isConnected) return;
          this.offlineCleanup = mountOfflinePack(panel);
        });
      }
    }
    const initialFocus =
      (which === 'graphics' ||
      which === 'match-history' ||
      which === 'practice' ||
      which === 'offline' ||
      which === 'new-match' ||
      which === 'reference-audit' ||
      which === 'help' ||
      which === 'shop'
        ? backdrop.querySelector<HTMLElement>('.game-dialog')
        : null) ??
      backdrop.querySelector<HTMLButtonElement>('.primary-button:not([hidden])') ??
      backdrop.querySelector<HTMLButtonElement>('.menu-button:not([hidden])') ??
      backdrop.querySelector<HTMLButtonElement>('.shop-item') ??
      backdrop.querySelector<HTMLButtonElement>('.close-button');
    initialFocus?.focus();
  }
  releaseMinimapCamera(): void {
    const pointer = this.minimapPointer;
    this.minimapPointer = null;
    if (pointer !== null && this.mini.hasPointerCapture(pointer))
      this.mini.releasePointerCapture(pointer);
  }
  private updateAllyCameras(): void {
    const allies = teammateCameraTargets(this.world);
    const hidden = allies.length === 0;
    if (this.allyCameraGroup.hidden !== hidden) this.allyCameraGroup.hidden = hidden;
    if (hidden) return;
    for (const [index, button] of this.allyCameraButtons.entries()) {
      const key = button.dataset.allyCamera!;
      const ally = allies[index];
      if (button.hidden !== !ally) button.hidden = !ally;
      if (!ally) continue;
      const state = this.world.championState(ally.id);
      const role = state?.role ? ROLE_LABELS[state.role] : 'Teammate';
      const alive = this.world.alive(ally);
      const seconds =
        !alive && ally.respawnTick !== null
          ? Math.max(0, Math.ceil((ally.respawnTick - this.world.tick) / TICK_RATE))
          : null;
      const name = championProfile(ally.champion!).name;
      const life = alive
        ? `${Math.ceil(ally.hp)} / ${Math.ceil(ally.maxHp)} health`
        : `Dead${seconds === null ? '' : `, respawns in ${seconds} seconds`}`;
      const label = `View ${name}, ${role}. ${life}. ${key.toUpperCase()}`;
      if (button.getAttribute('aria-label') !== label) {
        button.setAttribute('aria-label', label);
        button.title = label;
      }
      if (button.dataset.champion !== ally.champion) {
        button.dataset.champion = ally.champion!;
        button.querySelector('img')!.src = `assets/icons/${ally.champion}.png`;
      }
      if (button.dataset.unitId !== String(ally.id)) button.dataset.unitId = String(ally.id);
      button.classList.toggle('dead', !alive);
      button.classList.toggle('focused', this.view.cameraFocusId === ally.id);
      const health = button.querySelector<HTMLElement>('.ally-health i')!;
      const width = `${Math.round(Math.max(0, Math.min(1, ally.hp / ally.maxHp)) * 1000) / 10}%`;
      if (health.style.width !== width) health.style.width = width;
      const counter = button.querySelector<HTMLElement>('.ally-respawn')!;
      const text = alive ? '' : seconds === null ? '†' : String(seconds);
      if (counter.textContent !== text) counter.textContent = text;
    }
  }
  minimapPoint(clientX: number, clientY: number): { x: number; y: number } | null {
    const bounds = this.mini.getBoundingClientRect();
    if (
      bounds.width <= 0 ||
      bounds.height <= 0 ||
      clientX < bounds.left ||
      clientX >= bounds.right ||
      clientY < bounds.top ||
      clientY >= bounds.bottom ||
      document.elementFromPoint(clientX, clientY) !== this.mini
    )
      return null;
    return {
      x: ((clientX - bounds.left) / bounds.width - 0.5) * this.world.battlefield.half * 2,
      y: ((clientY - bounds.top) / bounds.height - 0.5) * this.world.battlefield.half * 2,
    };
  }
  minimapMovementPoint(clientX: number, clientY: number): { x: number; y: number } | null {
    if (this.replaying || this.paused || this.modal || !this.currentSettings().allowMinimapMovement)
      return null;
    return this.minimapPoint(clientX, clientY);
  }
  closeModal(): void {
    if (this.replacingMatch) return;
    if (!this.replaying && this.world.winner && this.isResultSubmenu(this.modal)) {
      this.toggleModal('result');
      return;
    }
    if ((!this.replaying && this.world.winner) || this.graphicsState || document.hidden) return;
    this.offlineCleanup?.();
    this.offlineCleanup = null;
    this.keybindCleanup?.();
    this.keybindCleanup = null;
    this.capturingKeybind = false;
    this.refreshShopRecipe = null;
    this.refreshShopCatalog = null;
    this.shopHudItemAction = null;
    this.shopSale = null;
    this.modal = null;
    this.updateHudInventory();
    this.importError = '';
    this.root.querySelector<HTMLElement>('#modal')!.hidden = true;
    this.actions.pause(false);
    this.view.renderer.domElement.focus({ preventScroll: true });
  }
  toast(message: string): void {
    this.root.querySelector('#toast')!.textContent = message;
    this.root.querySelector('#toast')!.classList.add('visible');
    this.toastUntil = performance.now() + 2600;
  }
  private objectiveTimeLeft(endTick: number): string {
    const seconds = Math.ceil((endTick - this.world.tick) / TICK_RATE);
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  }
  private updateBaronObjective(panel: HTMLElement): void {
    const w = this.world;
    const objective = w.riftBaron;
    panel.hidden = !objective;
    if (!objective) return;
    const boss = objective.unitId === null ? undefined : w.unit(objective.unitId);
    const readyTick = baronCountdownTick(w);
    const message =
      w.tick < RIFT_BARON.firstReadyTick
        ? `Baron Nashor in ${this.objectiveTimeLeft(RIFT_BARON.firstReadyTick)}`
        : boss && w.alive(boss) && w.vulnerable(boss) && w.visible(boss, w.hero.team)
          ? 'Baron Nashor in sight'
          : readyTick !== null
            ? `Baron Nashor respawns in ${this.objectiveTimeLeft(readyTick)}`
            : 'Scout the top river pit for Baron Nashor.';
    if (panel.textContent !== message) panel.textContent = message;
  }
  private updateRiverObjectives(panel: HTMLElement): void {
    const w = this.world;
    panel.hidden = !w.scuttlers;
    if (!w.scuttlers) return;
    const statuses: string[] = [];
    if (w.tick < SCUTTLER_POLICY.firstReadyTick) {
      statuses.push(`First Scuttlers in ${this.objectiveTimeLeft(SCUTTLER_POLICY.firstReadyTick)}`);
    } else {
      const names = { dragon: 'Bottom river', baron: 'Top river' };
      for (const { side, readyTick } of scuttlerCountdowns(w))
        statuses.push(`${names[side]}: Scuttler in ${this.objectiveTimeLeft(readyTick)}`);
      for (const side of RIVER_SIDES) {
        const id = w.scuttlers.unitIds[side];
        const crab = id === null ? undefined : w.unit(id);
        if (
          crab?.kind === 'monster' &&
          crab.monster.phase !== 'spawning' &&
          w.alive(crab) &&
          w.visible(crab, w.hero.team)
        )
          statuses.push(`${names[side]}: Scuttler in sight`);

        const shrine = w.scuttlers.shrines.find((entry) => entry.river === side);
        if (
          shrine &&
          shrine.endTick > w.tick &&
          w.pointVisible(shrinePoint(side, w.battlefield), w.hero.team)
        )
          statuses.push(
            `${names[side]}: ${shrine.team === w.hero.team ? 'Allied' : 'Enemy'} shrine (${this.objectiveTimeLeft(shrine.endTick)})`
          );
      }
    }
    const message = statuses.join(' · ') || 'Scout the river for Scuttlers.';
    if (panel.textContent !== message) panel.textContent = message;
  }
  private updateEpicObjectives(panel: HTMLElement): void {
    const w = this.world;
    const obj = w.riftObjectives;
    panel.hidden = !obj;
    if (!obj) return;
    const parts: string[] = [];
    const drakeUnit = obj.dragon.unitId === null ? undefined : w.unit(obj.dragon.unitId);
    const dragonReady = dragonCountdownTick(w);
    const elem = obj.dragon.nextElement;
    if (obj.dragon.soulTeam && obj.dragon.soulElement) {
      const soulLabel = `${obj.dragon.soulTeam === 'blue' ? 'Blue' : 'Red'} ${DRAGON_SOUL_NAMES[obj.dragon.soulElement]}`;
      parts.push(soulLabel);
      if (drakeUnit && w.alive(drakeUnit) && w.visible(drakeUnit, w.hero.team)) {
        parts.push('Elder Dragon in sight');
      } else if (dragonReady !== null) {
        parts.push(`Elder Dragon in ${this.objectiveTimeLeft(dragonReady)}`);
      } else {
        parts.push('Scout bottom pit for Elder Dragon');
      }
    } else if (w.tick < EPIC_OBJECTIVE_TIMING.dragonFirstReadyTick) {
      parts.push(
        `${DRAGON_ELEMENT_NAMES[elem]} in ${this.objectiveTimeLeft(EPIC_OBJECTIVE_TIMING.dragonFirstReadyTick)}`
      );
    } else if (drakeUnit && w.alive(drakeUnit) && w.visible(drakeUnit, w.hero.team)) {
      parts.push(`${DRAGON_ELEMENT_NAMES[elem]} in sight`);
    } else if (dragonReady !== null) {
      parts.push(
        `${DRAGON_ELEMENT_NAMES[elem]} in ${this.objectiveTimeLeft(dragonReady)}`
      );
    } else {
      parts.push(`Scout bottom pit for ${DRAGON_ELEMENT_NAMES[elem]}`);
    }
    parts.push(`Drakes B:${obj.dragon.stacks.blue.length} R:${obj.dragon.stacks.red.length}`);
    const topPit = topPitCountdown(w);
    if (topPit && topPit.objective !== 'Baron Nashor') {
      parts.push(`${topPit.objective} in ${this.objectiveTimeLeft(topPit.readyTick)}`);
    } else if (w.tick < EPIC_OBJECTIVE_TIMING.voidgrubDespawnTick) {
      const visible = obj.voidgrubs.unitIds.some((id) => {
        const grub = w.unit(id);
        return grub && w.alive(grub) && w.visible(grub, w.hero.team);
      });
      if (visible) parts.push('Voidgrubs in sight');
    } else if (obj.herald.unitId !== null) {
      const herald = w.unit(obj.herald.unitId);
      if (herald && w.alive(herald) && w.visible(herald, w.hero.team))
        parts.push('Rift Herald in sight');
    }
    if (obj.voidgrubs.stacks.blue || obj.voidgrubs.stacks.red) {
      parts.push(`Grubs B:${obj.voidgrubs.stacks.blue} R:${obj.voidgrubs.stacks.red}`);
    }
    const message = parts.join(' · ');
    if (panel.textContent !== message) panel.textContent = message;
  }
  showAdvancedStats(show: boolean): void {
    this.root.querySelector<HTMLElement>('.advanced-player-stats')!.hidden = !show;
  }
  scoreboard(show: boolean): void {
    const changed = this.scoreboardOpen !== show;
    this.scoreboardOpen = show;
    let panel = this.root.querySelector<HTMLDivElement>('.scoreboard');
    if (!panel) {
      panel = document.createElement('div');
      panel.className = 'scoreboard';
      panel.innerHTML = `<div class="scoreboard-title">${this.world.matchMode === 'lanes' ? '5V5 MATCH' : 'PRACTICE MATCH'}</div><section class="scoreboard-objectives" aria-label="River objectives" hidden></section><section class="scoreboard-objectives" aria-label="Epic objectives" hidden></section><section class="scoreboard-objectives" aria-label="Baron Nashor" hidden></section><div class="scoreboard-teams"></div>`;
      panel.addEventListener('contextmenu', (event) => event.preventDefault());
      this.root.append(panel);
    }
    if (panel.hidden !== !show) panel.hidden = !show;
    if (changed) this.drawMinimap();
    if (!show) {
      this.itemTooltip.clear();
      return;
    }
    this.updateRiverObjectives(
      panel.querySelector<HTMLElement>('[aria-label="River objectives"]')!
    );
    this.updateEpicObjectives(panel.querySelector<HTMLElement>('[aria-label="Epic objectives"]')!);
    this.updateBaronObjective(panel.querySelector<HTMLElement>('[aria-label="Baron Nashor"]')!);
    this.scoreboardRows.render(
      this.world,
      panel.querySelector('.scoreboard-teams')!,
      this.itemTooltip
    );
  }

  private updateHudInventory(settings = this.controlsSettings()): void {
    const { player, tick } = this.world;
    const inShop = this.modal === 'shop';
    const maxSlots = maxInventorySlotsForQuest(player.roleQuest);
    this.root.querySelector('.inventory-panel')!.classList.toggle('seven-slots', maxSlots === 7);
    const stacks = player.itemState?.slotStacks;
    const cooldowns = player.itemState?.activeCooldowns;
    const secondsLeft = (id: string) =>
      Math.max(0, Math.ceil(((cooldowns?.[id] ?? 0) - tick) / TICK_RATE));
    const contents = player.inventory.map((id, i) =>
      id ? `${id}:${stacks?.[i] ?? 1}:${secondsLeft(id)}` : ''
    );
    const key = `${maxSlots}:${inShop}:${contents.join('|')}`;
    if (this.lastInventory === key) return;
    this.lastInventory = key;
    const keys = [
      ...ITEM_HOTKEY_SLOTS.map((slot) => formatKeybinding(settings.keybindings[slot])),
      BONUS_ITEM_KEY,
    ];
    this.root.querySelector('#inventory')!.innerHTML = Array.from({ length: maxSlots }, (_, i) => {
      const id = player.inventory[i];
      const item = id ? shopItems.get(id)! : null;
      const stack = item ? (stacks?.[i] ?? 1) : 1;
      const cd = item ? secondsLeft(item.id) : 0;
      const active = item ? getExpandedItem(item.id)?.active : undefined;
      const hint = !item
        ? ''
        : inShop
          ? companionItemKind(item.id)
            ? ' · Click to inspect. Jungle companions cannot be sold.'
            : ` · Click to inspect. Right-click to sell for ${item.sell} gold.`
          : active?.targetedPoint
            ? ` · ${pointCastInstruction(keys[i], pointCastMode(settings, ITEM_CAST_SLOTS[i]), 'a location on the battlefield')} · Drag to move`
            : active
              ? ` · Press ${keys[i]} to activate ${active.name} · Drag to move`
              : ' · Drag to move';
      const title = item ? `${item.name}${stack > 1 ? ` ×${stack}` : ''}${hint}` : 'Empty item slot';
      return `<div class="item-slot${active && cd === 0 && !inShop ? ' active-ready' : ''}" data-inventory-slot="${i}"${item ? ` data-inventory-item="${item.id}"` : ''} draggable="${!!item && !inShop}" title="${title}">${item ? `<img draggable="false" src="assets/icons/${item.icon}.png" alt="${item.name}">` : ''}${stack > 1 ? `<b class="item-stack">×${stack}</b>` : ''}${cd > 0 ? `<time class="item-cooldown">${cd}</time>` : ''}<span>${keys[i]}</span></div>`;
    }).join('');
  }
  private challengeHistory(): string {
    const record = this.dummyChallenge.record;
    if (!record?.recent.length) return '';
    const [latest, previous] = record.recent;
    const delta = Math.round(latest) - Math.round(previous);
    const comparison = previous === undefined
      ? 'First attempt'
      : delta === 0 ? 'Same damage as last time' : `${delta > 0 ? '+' : ''}${delta} damage vs. previous`;
    const rows = record.recent.map((damage, index) =>
      `<li><span>${index === 0 ? 'Latest' : `${index} ago`}</span>
      <meter min="0" max="${record.best}" value="${damage}" aria-label="Damage relative to best"></meter>
      <b>${Math.round(damage)} damage</b><span>${(damage / CHALLENGE_SECONDS).toFixed(1)} DPS</span></li>`
    ).join('');
    return `<details class="challenge-history">
      <summary>Recent attempts <strong>Best ${Math.round(record.best)}</strong></summary>
      <p>${comparison}</p>
      <ol aria-label="Recent dummy scores">${rows}</ol>
      <small>${record.sessionOnly ? 'Browser storage unavailable. Scores last for this session.' : 'Saved for this champion on this browser.'}</small>
    </details>`;
  }

  private updateChallenge(): void {
    const score = this.byId('dummy-score')!;
    const drill = this.dummyChallenge;
    score.hidden = drill.phase === 'idle';
    if (score.hidden) return;
    const complete = drill.phase === 'complete';
    const remaining = drill.remaining(this.world.tick);
    const heading = drill.phase === 'ready'
      ? 'Hit the dummy'
      : complete ? 'Challenge complete' : `Dummy · ${(Math.ceil(remaining * 10) / 10).toFixed(1)}s`;
    const stats = complete
      ? `${Math.round(drill.damage)} damage · ${(drill.damage / CHALLENGE_SECONDS).toFixed(1)} DPS`
      : drill.phase === 'ready' ? '10s damage challenge' : `${Math.round(drill.damage)} damage`;
    const label = score.querySelector('strong')!;
    const value = score.querySelector('span')!;
    if (label.textContent !== heading) label.textContent = heading;
    let text = drill.best ? `${stats}\nBest ${Math.round(drill.best)}` : stats;
    // Leave the running countdown and damage changes out of the live region.
    if (drill.phase === 'running') text += `\n${drill.comparison}`;
    if (value.textContent !== text) value.textContent = text;
    const status = score.querySelector('small')!;
    const result = complete ? drill.comparison : '';
    if (status.textContent !== result) status.textContent = result;
    const fill = score.querySelector('i')!;
    fill.style.transform = `scaleX(${complete ? 1 : remaining / CHALLENGE_SECONDS})`;
  }

  update(fps: number | null): void {
    if (this.dummyChallenge.phase !== 'idle') this.updateChallenge();
    const originalPassive = this.byId('original-passive');
    if (originalPassive && this.world.player.original) {
      const value = `${this.world.player.original.hits} / 3`;
      if (originalPassive.textContent !== value) originalPassive.textContent = value;
    }
    if (
      !this.replaying &&
      this.world.winner &&
      this.modal !== 'result' &&
      !this.isResultSubmenu(this.modal)
    )
      this.toggleModal('result');
    this.updateAllyCameras();
    this.attackStatTooltip.refresh();
    this.floating.hidden = !!this.world.winner;
    const w = this.world,
      p = w.player,
      h = w.hero;
    let trinketCache = this.cachedTrinket;
    if (!trinketCache) {
      const button = this.root.querySelector<HTMLButtonElement>('#trinket')!;
      trinketCache = {
        button,
        icon: button.querySelector('img')!,
        charges: button.querySelector('.trinket-charges')!,
        cooldown: button.querySelector('.trinket-cooldown')!,
      };
      this.cachedTrinket = trinketCache;
    }
    const trinket = trinketCache.button;
    const settings = this.controlsSettings();
    const trinketKey = formatKeybinding(settings.keybindings.trinket);
    const instantTrinketInput = `Press ${trinketKey}${settings.disableHudSpellClick ? '' : ' or click'}`;
    const trinketCastMode = pointCastMode(settings, 'trinket');
    const holdingHeraldEye = hasHeraldEmpoweredRecall(w, p);
    const kind = p.trinket.kind,
      definition = TRINKETS[kind];
    if (trinket.dataset.kind !== kind) {
      trinket.dataset.kind = kind;
      trinketCache.icon.src = `assets/icons/${definition.icon}.png`;
      trinketCache.icon.alt = definition.name;
    }
    const charges = p.trinket.charges;
    const cooldown = Math.max(0, p.trinket.cooldownTick - w.tick);
    const recharge =
      p.trinket.rechargeEndTick === null ? 0 : Math.max(0, p.trinket.rechargeEndTick - w.tick);
    let placed = 0;
    const wards = w.wardUnits();
    for (let i = 0; i < wards.length; i++) {
      const u = wards[i];
      if (
        u.kind === 'ward' &&
        u.ward!.ownerId === h.id &&
        (u.ward!.variant ?? 'stealth') === 'stealth' &&
        u.hp > 0
      )
        placed++;
    }
    const maxPlaced = maxStealthWardsForQuest(p.roleQuest);
    const maxCharges =
      kind === 'ward' ? WARD_SOURCE.maxCharges : kind === 'farsight' ? 1 : ORACLE_SOURCE.maxCharges;
    if (holdingHeraldEye) {
      const eyeLeft = Math.max(
        1,
        Math.ceil(((w.riftObjectives?.herald.chargeHolder?.endTick ?? w.tick) - w.tick) / TICK_RATE)
      );
      if (trinket.dataset.heraldEye !== 'true') trinket.dataset.heraldEye = 'true';
      if (trinketCache.charges.textContent !== 'EYE') trinketCache.charges.textContent = 'EYE';
      const eyeLabel = `${eyeLeft}s`;
      if (trinketCache.cooldown.textContent !== eyeLabel)
        trinketCache.cooldown.textContent = eyeLabel;
      trinket.classList.remove('empty');
      trinket.classList.add('active');
      const aria = `Eye of the Herald (${trinketKey}): Summon Rift Herald (${eyeLeft}s remaining)`;
      if (this.lastTrinketAria !== aria) {
        trinket.setAttribute('aria-label', aria);
        this.lastTrinketAria = aria;
      }
      const title = `Eye of the Herald (${trinketKey}) · ${eyeLeft}s remaining. ${instantTrinketInput} to summon a lane-charging Rift Herald siege mercenary, or attack a turret directly for Herald Siege Charge.`;
      if (this.lastTrinketTitle !== title) {
        trinket.title = title;
        this.lastTrinketTitle = title;
      }
    } else {
      if (trinket.dataset.heraldEye !== undefined) delete trinket.dataset.heraldEye;
      const chargeStr = String(charges);
      if (trinketCache.charges.textContent !== chargeStr)
        trinketCache.charges.textContent = chargeStr;
      const cdStr =
        cooldown > 0
          ? String(Math.ceil(cooldown / 60))
          : charges === 0
            ? String(Math.ceil(recharge / 60))
            : '';
      if (trinketCache.cooldown.textContent !== cdStr) trinketCache.cooldown.textContent = cdStr;
      trinket.classList.toggle('empty', charges === 0);
      const scanLeft = Math.max(0, (p.trinket.scan?.endTick ?? 0) - w.tick);
      trinket.classList.toggle('active', scanLeft > 0);
      const aria = `${definition.name}: ${charges}/${maxCharges} charges${kind === 'ward' ? `, ${placed}/${maxPlaced} placed` : scanLeft > 0 ? `, scan active ${Math.ceil(scanLeft / 60)} seconds` : ''}`;
      if (this.lastTrinketAria !== aria) {
        trinket.setAttribute('aria-label', aria);
        this.lastTrinketAria = aria;
      }
      const title =
        kind === 'ward'
          ? `Stealth Ward (${trinketKey}) · ${charges}/${WARD_SOURCE.maxCharges} charges · ${placed}/${maxPlaced} placed. ${pointCastInstruction(trinketKey, trinketCastMode, 'a location on the battlefield')} Grants ${WARD_SOURCE.sightRadius} sight; up to ${maxPlaced} wards. Next charge: ${Math.ceil(recharge / 60)}s.`
          : kind === 'farsight'
            ? `Farsight Alteration (${trinketKey}) · ${charges}/1 charge. ${pointCastInstruction(trinketKey, trinketCastMode, 'a location on the battlefield or minimap')} Reveals the target area up to ${FARSIGHT_POLICY.range} units away and leaves an untargetable visible Farsight Ward (${FARSIGHT_POLICY.sightRadius} sight). Next charge: ${Math.ceil(recharge / 60)}s.`
            : `Oracle Lens (${trinketKey}) · ${charges}/${ORACLE_SOURCE.maxCharges} charges. ${instantTrinketInput} to scan for ${ORACLE_SOURCE.durationSeconds}s. Reveals and disables enemy wards; warns of hidden champions without granting sight. ${scanLeft > 0 ? `Scan active: ${Math.ceil(scanLeft / 60)}s. ` : ''}Next charge: ${Math.ceil(recharge / 60)}s.`;
      if (this.lastTrinketTitle !== title) {
        trinket.title = title;
        this.lastTrinketTitle = title;
      }
    }
    // Seek the announcement with match time so loading, pause and time jumps
    // cannot advance or replay its presentation independently of the simulation.
    const welcomeTick = Math.min(w.tick, 8 * TICK_RATE);
    if (welcomeTick !== this.lastWelcomeTick) {
      this.lastWelcomeTick = welcomeTick;
      this.root.style.setProperty('--welcome-age', `${-welcomeTick / TICK_RATE}s`);
    }
    if (!this.tip.hidden && this.tip.dataset.tooltipAbility) {
      if (
        this.tip.dataset.tooltipRank !==
          String(w.abilityRank(this.tip.dataset.tooltipAbility as Ability)) ||
        this.tip.dataset.tooltipResources !==
          JSON.stringify(this.tooltipResources(this.tip.dataset.tooltipAbility as Ability))
      )
        this.refreshTooltip();
      const description = this.abilityDescription(this.tip.dataset.tooltipAbility as Ability);
      const instruction = this.tip.querySelector('small')!;
      const nextInstruction = this.tooltipInstruction(this.tip.dataset.tooltipAbility as Ability);
      if (instruction.textContent !== nextInstruction) {
        instruction.textContent = nextInstruction;
        this.positionTooltip();
      }
      const paragraph = this.tip.querySelector('p')!;
      if (paragraph.textContent !== description) {
        paragraph.textContent = description;
        this.positionTooltip();
      }
    }
    const text = (id: string, value: string | number) => {
      const element = this.byId(id)!;
      const v = String(value);
      if (element.textContent !== v) element.textContent = v;
    };
    const width = (id: string, value: number) => {
      const pct = `${Math.max(0, value) * 100}%`;
      if (this.widthCache.get(id) !== pct) {
        this.widthCache.set(id, pct);
        this.byId(id)!.style.width = pct;
      }
    };
    this.updateResourceMeter('health-text', Math.ceil(h.hp), Math.ceil(h.maxHp));
    this.updateResourceMeter('mana-text', Math.floor(h.mana), Math.floor(h.maxMana));
    const blueBuff = p.blueBuff && p.blueBuff.endTick > w.tick ? p.blueBuff : null;
    const redBuff = redBuffActive(p, w.tick) ? p.redBuff : null;
    const baronEnd = w.handOfBaronEndTick(h);
    const baronBuff = this.byId('baron-buff')!;
    if (baronBuff.hidden !== (baronEnd === null)) baronBuff.hidden = baronEnd === null;
    if (baronEnd !== null) {
      const time = this.objectiveTimeLeft(baronEnd);
      text('baron-buff-time', time);
      const bonus = Math.round((RIFT_BARON.handStructureMultiplier - 1) * 100);
      const description = `Hand of Baron: nearby allied minions deal ${bonus}% more damage to structures. ${time} remaining. Lost on death.`;
      if (baronBuff.title !== description) {
        baronBuff.title = description;
        baronBuff.setAttribute('aria-label', description);
      }
    }
    const elderActive =
      w.riftObjectives?.dragon.elderBuff &&
      w.riftObjectives.dragon.elderBuff.team === h.team &&
      w.riftObjectives.dragon.elderBuff.endTick > w.tick &&
      w.riftObjectives.dragon.elderBuff.holders.includes(h.id)
        ? w.riftObjectives.dragon.elderBuff
        : null;
    const elderBuff = this.byId('elder-buff')!;
    if (elderBuff.hidden !== !elderActive) elderBuff.hidden = !elderActive;
    if (elderActive) {
      const time = this.objectiveTimeLeft(elderActive.endTick);
      text('elder-buff-time', time);
      const description = `Aspect of the Dragon: attacks and abilities burn enemies and execute enemy champions below ${Math.round(EPIC_OBJECTIVE_TIMING.elderExecuteThreshold * 100)}% HP. ${time} remaining.`;
      if (elderBuff.title !== description) {
        elderBuff.title = description;
        elderBuff.setAttribute('aria-label', description);
      }
    }
    const champBuffs = this.byId('champion-buffs')!;
    const hideChampBuffs = !blueBuff && !redBuff && baronEnd === null && !elderActive;
    if (champBuffs.hidden !== hideChampBuffs) champBuffs.hidden = hideChampBuffs;
    const blueBuffEl = this.byId('blue-buff')!;
    if (blueBuffEl.hidden !== !blueBuff) blueBuffEl.hidden = !blueBuff;
    const redBuffEl = this.byId('red-buff')!;
    if (redBuffEl.hidden !== !redBuff) redBuffEl.hidden = !redBuff;
    if (blueBuff) {
      const seconds = Math.ceil((blueBuff.endTick - w.tick) / TICK_RATE);
      text(
        'blue-buff-time',
        `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
      );
      width('blue-buff-fill', (blueBuff.endTick - w.tick) / BLUE_BUFF_DURATION_TICKS);
      const description = `Crest of Insight: +${blueBuffHaste(p, w.tick)} Ability Haste${h.maxMana ? `, +${blueBuffManaPerSecond(h.maxMana).toFixed(1)} Mana per second` : ''}. ${seconds}s remaining. Transfers to your killer when slain.`;
      if (blueBuffEl.title !== description) {
        blueBuffEl.title = description;
        blueBuffEl.setAttribute('aria-label', description);
      }
    }
    if (redBuff) {
      const seconds = Math.ceil((redBuff.endTick - w.tick) / TICK_RATE);
      text('red-buff-time', `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`);
      width('red-buff-fill', (redBuff.endTick - w.tick) / RED_BUFF_DURATION_TICKS);
      const healing =
        w.tick < p.redBuffHealReadyTick
          ? 'Healing paused after damage'
          : `+${redBuffHealingPerSecond(p, h.maxHp, w.tick).toFixed(1)} Health per second`;
      const description = `Crest of Cinders: attacks burn for ${(3 * cinderDamagePerTick(p.level)).toFixed(1)} true damage and slow by ${(100 * cinderSlow(p.level, isMeleeChampion(h.champion))).toFixed(1)}%. ${healing}. ${seconds}s remaining. Transfers to your killer when slain.`;
      if (redBuffEl.title !== description) {
        redBuffEl.title = description;
        redBuffEl.setAttribute('aria-label', description);
      }
    }
    text(
      'health-regen',
      `+${(championProfile(h.champion!).healthRegen + championProfile(h.champion!).healthRegenGrowth * growthAtLevel(p.level) + w.perseveranceRegenPerSecond(h) + (w.alive(h) ? redBuffHealingPerSecond(p, h.maxHp, w.tick) : 0)).toFixed(1)}`
    );
    width('health-fill', h.hp / h.maxHp);
    width('mana-fill', h.maxMana ? h.mana / h.maxMana : 0);
    if (h.champion === 'garen') {
      const readyIn = Math.max(0, p.garenPassiveReadyTick - w.tick);
      const passive = !w.alive(h)
        ? 'DEFEATED'
        : readyIn
          ? `PERSEVERANCE IN ${Math.ceil(readyIn / TICK_RATE)}s`
          : 'PERSEVERANCE READY';
      const courage = p.spellRanks.w
        ? `COURAGE ${p.garenCourageStacks}/${Math.ceil(GAREN_W.maxResistGain / GAREN_W.resistGainPerStack)}`
        : 'COURAGE UNLEARNED';
      text('garen-passive', `${passive} · ${courage}`);
    }
    const maxHeroLevel = maxChampionLevelForQuest(p.roleQuest);
    width('xp-fill', p.level >= maxHeroLevel ? 1 : p.xp / experienceToNextLevel(p.level));
    text('level', p.level);
    this.updateGold();
    this.updateHudInventory(settings);
    const shopBalance = this.modal === 'shop' ? this.root.querySelector('.shop-balance b') : null;
    if (shopBalance) {
      this.updateShopPurchases();
      this.updateShopOwnedItems();
    }
    const balanceLabel = `◆ ${Math.floor(p.gold)}`;
    if (shopBalance && shopBalance.textContent !== balanceLabel)
      shopBalance.textContent = balanceLabel;
    text('ad', Math.round(h.damage));
    text('armor', Math.round(w.effectiveArmor(h)));
    text('mr', Math.round(w.effectiveMagicResist(h)));
    text('ap', Math.round(w.abilityPower()));
    text('ms', Math.round(statPrecision(w.movementSpeed(h))));
    text('as', ((60 / h.attackPeriod) * w.attackSpeedMultiplier(h, undefined)).toFixed(2));
    if (!this.root.querySelector<HTMLElement>('.advanced-player-stats')!.hidden) {
      const { flat, percent } = itemMagicPen(p);
      text('player-attack-range', Math.round(w.attackRange(h)));
      text('player-ability-haste', Number(w.abilityHaste().toFixed(1)));
      text('player-critical-chance', `${Math.round(w.criticalChance(h) * 100)}%`);
      text('player-life-steal', `${Math.round(itemLifesteal(p) * 100)}%`);
      text('player-lethality', itemLethality(p));
      text('player-magic-pen', `${flat} / ${Math.round(percent * 100)}%`);
    }
    let blueKills = 0;
    let redKills = 0;
    const champList = w.championUnits();
    for (let i = 0; i < champList.length; i++) {
      const u = champList[i];
      if (u.kind !== 'champion') continue;
      const kills = w.championStateOf(u)!.kills;
      if (u.team === 'blue') blueKills += kills;
      else if (u.team === 'red') redKills += kills;
    }
    text('kills', blueKills);
    text('deaths', redKills);
    if (this.scoreboardOpen) this.scoreboard(true);
    text('personal', `${p.kills} / ${p.deaths} / ${p.assists}`);
    text('cs', Math.floor(p.cs));
    this.cachedFocusPips ??= [...this.root.querySelectorAll<HTMLElement>('.focus-pips i')];
    for (let i = 0; i < this.cachedFocusPips.length; i++)
      this.cachedFocusPips[i].classList.toggle('charged', i < p.qStacks);
    const yiCounter = this.byId('masteryi-double-strike');
    if (yiCounter) {
      const stacks = p.doubleStrike?.stacks ?? 0;
      const b = yiCounter.querySelector('b')!;
      const label = `${stacks} / 3`;
      if (b.textContent !== label) b.textContent = label;
      yiCounter.classList.toggle('ready', stacks === 3);
      const aria = stacks === 3 ? 'Double Strike ready' : `Double Strike, ${stacks} of 3 stacks`;
      if (yiCounter.getAttribute('aria-label') !== aria) yiCounter.setAttribute('aria-label', aria);
      const desc = masterYiPassiveDescription(stacks);
      if (yiCounter.title !== desc) yiCounter.title = desc;
    }
    const ahriRush = h.champion === 'ahri' ? activeSpiritRush(w, h.id) : undefined;
    const essence = this.byId('ahri-essence');
    if (essence) {
      const stacks = w.ahriCounters.find((c) => c.sourceId === h.id)?.stacks ?? 0;
      const label = `${stacks} / 9`;
      if (essence.textContent !== label) essence.textContent = label;
      const aria = `Essence Theft, ${stacks} of 9 kills`;
      if (essence.getAttribute('aria-label') !== aria) essence.setAttribute('aria-label', aria);
      const desc = ahriPassiveDescription(p.level, w.abilityPower());
      if (essence.title !== desc) essence.title = desc;
    }
    const cooldownDisplay = this.currentSettings().abilityCooldownDisplay;
    this.cachedAbilityButtons ??= [
      ...this.root.querySelectorAll<HTMLButtonElement>('[data-ability]'),
    ].map((button) => {
      const recharge = button.querySelector<HTMLElement>('.ability-recharge');
      return {
        button,
        ability: button.dataset.ability as Ability,
        cooldown: button.querySelector('.cooldown-text')!,
        cost: button.querySelector('.ability-cost')!,
        img: button.querySelector('img'),
        charges: button.querySelector('.ability-charges'),
        recharge,
        rechargeBar: recharge?.querySelector<HTMLElement>('i') ?? null,
        lastElapsed: '',
        lastCost: '\0',
        lastAria: '',
        lastCharges: '\0',
        lastRechargeTransform: '',
      };
    });
    for (let bi = 0; bi < this.cachedAbilityButtons.length; bi++) {
      const entry = this.cachedAbilityButtons[bi];
      const button = entry.button,
        a = entry.ability,
        spinning = this.isGarenRecast(a),
        lock = spinning ? garenRecastLockTicks(w) : 0,
        recast =
          this.isLuxRecast(a) ||
          (spinning && lock === 0) ||
          (a === 'r' &&
            !!ahriRush &&
            ahriRush.remainingCasts > 0 &&
            w.abilityCooldownTicks(a) === 0),
        remainingTicks = spinning ? lock : recast ? 0 : w.abilityCooldownTicks(a),
        cd = remainingTicks / TICK_RATE;
      const label = recast ? 'RECAST' : abilityCooldownText(cd, cooldownDisplay);
      if (entry.cooldown.textContent !== label) entry.cooldown.textContent = label;
      button.classList.toggle('recasting', recast);
      button.classList.toggle('cooling', remainingTicks > 0);
      const { mana, cooldownSeconds } = recast
        ? { mana: 0, cooldownSeconds: 0 }
        : w.abilityResources(a);
      const smite = w.summonerSpell(a) === 'smite';
      if (remainingTicks > 0) {
        let duration = Math.ceil(cooldownSeconds * TICK_RATE);
        if (spinning) duration = GAREN_E_RECAST_TICKS;
        else if (smite && p.smite) {
          duration =
            (p.smite.charges === 0 && (p.smite.rechargeTick ?? 0) > p.cooldowns[a]
              ? SUMMONER_SMITE.rechargeSeconds
              : SUMMONER_SMITE.cooldownSeconds) * TICK_RATE;
        } else if (
          a === 'e' &&
          h.champion === 'ashe' &&
          p.eCharges === 0 &&
          (p.eRechargeTick ?? 0) > p.cooldowns.e
        ) {
          duration = p.eRechargeDurationTicks;
        } else if (a === 'r' && ahriRush?.remainingCasts === 0) {
          duration = Math.max(ahriRush.endTick, p.cooldowns.r) - ahriRush.startTick;
        }
        const elapsedPct = `${(1 - remainingTicks / Math.max(remainingTicks, duration)) * 100}%`;
        if (entry.lastElapsed !== elapsedPct) {
          button.style.setProperty('--cooldown-elapsed', elapsedPct);
          entry.lastElapsed = elapsedPct;
        }
      } else if (entry.lastElapsed !== '') {
        button.style.removeProperty('--cooldown-elapsed');
        entry.lastElapsed = '';
      }
      if (smite && entry.img) {
        const spec = w.abilitySpec(a),
          src = `assets/icons/${spec.icon}.png`;
        if (entry.img.getAttribute('src') !== src) entry.img.setAttribute('src', src);
      }
      const costText = mana ? String(mana) : '';
      if (entry.lastCost !== costText) {
        entry.cost.textContent = costText;
        entry.lastCost = costText;
      }
      button.classList.toggle('insufficient', !w.abilityRank(a) || h.mana < mana);
      button.classList.toggle(
        'empowered',
        recast ||
          (a === 'q' && p.qUntil > w.tick) ||
          (h.champion === 'leona' &&
            ((a === 'q' && !!p.leonaQ && w.tick < p.leonaQ.endTick) ||
              (a === 'w' && !!p.leonaW && w.tick < p.leonaW.endTick) ||
              (a === 'e' && (!!p.leonaEWindup || !!p.leonaDash)) ||
              (a === 'r' && !!p.leonaR))) ||
          (h.champion === 'masteryi' &&
            ((a === 'q' && !!p.alphaStrike) ||
              (a === 'w' && p.meditate?.stopTick === null) ||
              (a === 'e' && !!p.wujuStyle && w.tick < p.wujuStyle.endTick) ||
              (a === 'r' && !!p.highlander && w.tick < p.highlander.endTick))) ||
          (h.champion === 'garen' &&
            ((a === 'q' && !!p.garenQ && !p.garenQ.consumed && w.tick < p.garenQ.attackUntil) ||
              (a === 'w' && !!p.garenW && w.tick < p.garenW.defenseUntil) ||
              spinning))
      );
      if (h.champion === 'lux' && a === 'e') {
        const aria = recast ? 'Detonate Lucent Singularity' : 'Lucent Singularity';
        if (entry.lastAria !== aria) {
          button.setAttribute('aria-label', aria);
          entry.lastAria = aria;
        }
      }
      if (h.champion === 'garen' && a === 'e') {
        const aria = spinning
          ? lock
            ? `Judgment, spinning, recast in ${Math.ceil(lock / TICK_RATE)} seconds`
            : 'End Judgment'
          : 'Judgment';
        if (entry.lastAria !== aria) {
          button.setAttribute('aria-label', aria);
          entry.lastAria = aria;
        }
      }
      if (smite && p.smite) {
        const remaining = Math.max(0, (p.smite.rechargeTick ?? w.tick) - w.tick) / TICK_RATE;
        const chargeStr = String(p.smite.charges);
        if (entry.charges && entry.lastCharges !== chargeStr) {
          entry.charges.textContent = chargeStr;
          entry.lastCharges = chargeStr;
        }
        const rechargeHidden = p.smite.rechargeTick === null;
        if (entry.recharge && entry.recharge.hidden !== rechargeHidden)
          entry.recharge.hidden = rechargeHidden;
        const transform = `scaleX(${Math.max(0, Math.min(1, 1 - remaining / SUMMONER_SMITE.rechargeSeconds))})`;
        if (entry.rechargeBar && entry.lastRechargeTransform !== transform) {
          entry.rechargeBar.style.transform = transform;
          entry.lastRechargeTransform = transform;
        }
        const aria = `${w.abilitySpec(a).name}, ${p.smite.charges} charges${remaining > 0 ? `, next charge in ${Math.ceil(remaining)} seconds` : ''}`;
        if (entry.lastAria !== aria) {
          button.setAttribute('aria-label', aria);
          entry.lastAria = aria;
        }
      }
      if (a === 'r' && h.champion === 'ahri') {
        const charges = ahriRush?.remainingCasts ?? (p.spellRanks.r ? AHRI_R.maxCasts : 0),
          remaining = ahriRush ? Math.max(0, ahriRush.endTick - w.tick) / TICK_RATE : 0;
        const chargeStr = String(charges);
        if (entry.charges && entry.lastCharges !== chargeStr) {
          entry.charges.textContent = chargeStr;
          entry.lastCharges = chargeStr;
        }
        const hideWindow = !ahriRush;
        if (entry.recharge && entry.recharge.hidden !== hideWindow)
          entry.recharge.hidden = hideWindow;
        const transform = `scaleX(${Math.min(1, remaining / AHRI_R.recastWindowSeconds)})`;
        if (entry.rechargeBar && entry.lastRechargeTransform !== transform) {
          entry.rechargeBar.style.transform = transform;
          entry.lastRechargeTransform = transform;
        }
        const aria = ahriRush
          ? `Spirit Rush, ${charges} of 3 casts, ${Math.ceil(remaining)} seconds to recast`
          : `Spirit Rush, ${charges} casts when ready${cd > 0 ? `, ${Math.ceil(cd)} seconds cooldown` : ''}`;
        if (entry.lastAria !== aria) {
          button.setAttribute('aria-label', aria);
          entry.lastAria = aria;
        }
      }
      if (a === 'e' && h.champion === 'ashe') {
        const remaining = Math.max(0, (p.eRechargeTick ?? w.tick) - w.tick) / TICK_RATE;
        const chargeStr = String(p.eCharges);
        if (entry.charges && entry.lastCharges !== chargeStr) {
          entry.charges.textContent = chargeStr;
          entry.lastCharges = chargeStr;
        }
        const rechargeHidden = p.eRechargeTick === null;
        if (entry.recharge && entry.recharge.hidden !== rechargeHidden)
          entry.recharge.hidden = rechargeHidden;
        const transform = `scaleX(${Math.max(0, Math.min(1, 1 - remaining / (p.eRechargeDurationTicks / TICK_RATE)))})`;
        if (entry.rechargeBar && entry.lastRechargeTransform !== transform) {
          entry.rechargeBar.style.transform = transform;
          entry.lastRechargeTransform = transform;
        }
        const aria = `Hawkshot, ${p.eCharges} of ${ASHE_E.maximumCharges} charges${p.eRechargeTick === null ? '' : `, next charge in ${Math.ceil(remaining)} seconds`}`;
        if (entry.lastAria !== aria) {
          button.setAttribute('aria-label', aria);
          entry.lastAria = aria;
        }
      }
    }
    const recommended =
      settings.showSpellRecommendation && !this.replaying && p.skillPoints && w.battlefield.id === 'rift'
        ? recommendedSpellUpgrade(
            h.champion,
            p.spellRanks.q + p.spellRanks.w + p.spellRanks.e + p.spellRanks.r,
            (spell) => w.spellLearningError(spell) === null
          )
        : undefined;
    this.cachedLearnButtons ??= [
      ...this.root.querySelectorAll<HTMLButtonElement>('[data-learn]'),
    ].map((button) => ({
      button,
      ability: button.dataset.learn as 'q' | 'w' | 'e' | 'r',
      pips: [...button.parentElement!.querySelectorAll('.spell-ranks i')],
      lastRank: -1,
    }));
    for (let li = 0; li < this.cachedLearnButtons.length; li++) {
      const entry = this.cachedLearnButtons[li];
      const button = entry.button,
        ability = entry.ability;
      const hideLearn = w.spellLearningError(ability) !== null;
      if (button.hidden !== hideLearn) button.hidden = hideLearn;
      const learnTitle = `Upgrade ${ability.toUpperCase()} (Ctrl+${ability.toUpperCase()}) · ${p.skillPoints} skill points`;
      if (button.title !== learnTitle) button.title = learnTitle;
      const suggested = !button.hidden && ability === recommended;
      if (suggested !== button.hasAttribute('data-recommended')) {
        button.toggleAttribute('data-recommended', suggested);
        if (suggested) button.setAttribute('aria-description', 'Recommended upgrade');
        else button.removeAttribute('aria-description');
      }
      const rank = p.spellRanks[ability];
      if (entry.lastRank !== rank) {
        entry.lastRank = rank;
        for (let pi = 0; pi < entry.pips.length; pi++)
          entry.pips[pi].classList.toggle('learned', pi < rank);
      }
    }
    this.updateCameraButton();
    const companion = ownedCompanion(w, p.id);
    if (companion && !this.cachedCompanionStatus) {
      const el =
        this.root.querySelector<HTMLElement>('#companion-status') ?? document.createElement('div');
      if (!el.parentElement) {
        el.id = 'companion-status';
        el.className = 'companion-status';
        this.root.append(el);
      }
      this.cachedCompanionStatus = el;
    }
    const companionStatus = this.cachedCompanionStatus;
    if (companionStatus) {
      if (companionStatus.hidden !== !companion) companionStatus.hidden = !companion;
      if (companion) {
        const passive = companion.passive;
        const effect =
          passive?.kind === 'gustwalker'
            ? ` · Move speed +${Math.round(companionMovementBonus(w, h) * 100)}%`
            : passive?.kind === 'scorchclaw'
              ? ` · Ember ${passive.stacks}/100`
              : passive?.kind === 'mosstomper'
                ? ` · Shield ${Math.ceil(h.shields.filter((s) => s.companionGrantTick !== undefined).reduce((n, s) => n + s.amount, 0))}${passive.rechargeTick !== null ? ` · refresh ${Math.ceil(Math.max(0, passive.rechargeTick - w.tick) / 60)}s` : ''}`
                : '';
        const textValue = `${COMPANION_SOURCE.profiles[companion.kind].name} · ${companion.fed}/35 treats · ${companion.bonusTreats} bonus · Smite ${companionSmiteDamage(companion.fed)}${effect}`;
        if (companionStatus.textContent !== textValue) companionStatus.textContent = textValue;
      }
    }
    if (p.roleQuest && !this.cachedRoleQuestStatus) {
      const el =
        this.root.querySelector<HTMLElement>('#role-quest-status') ?? document.createElement('div');
      if (!el.parentElement) {
        el.id = 'role-quest-status';
        el.className = 'role-quest-status';
        this.root.append(el);
      }
      this.cachedRoleQuestStatus = el;
    }
    const roleQuestStatus = this.cachedRoleQuestStatus;
    if (roleQuestStatus) {
      if (roleQuestStatus.hidden !== !p.roleQuest) roleQuestStatus.hidden = !p.roleQuest;
      if (p.roleQuest) {
        const meta = ROLE_QUESTS[p.roleQuest.role];
        const done = isRoleQuestComplete(p.roleQuest);
        roleQuestStatus.classList.toggle('completed', done);
        const runeTag = p.runeState ? ` · ${KEYSTONES[p.runeState.loadout.keystone].name}` : '';
        const textValue = done
          ? `✓ ${meta.name}: ${meta.rewardName}${runeTag}`
          : `${meta.name}: ${Math.floor(p.roleQuest.progress)} / ${p.roleQuest.target} ${meta.unitLabel}${runeTag}`;
        if (roleQuestStatus.textContent !== textValue) roleQuestStatus.textContent = textValue;
        const questTitle = `${meta.summary} → ${meta.rewardSummary}`;
        if (roleQuestStatus.title !== questTitle) roleQuestStatus.title = questTitle;
      }
    }
    let staticHud = this.cachedStaticHud;
    if (!staticHud) {
      const recall = this.root.querySelector<HTMLDivElement>('.recall-progress')!;
      const targetPanel = this.root.querySelector<HTMLElement>('#target-panel')!;
      staticHud = {
        recall,
        recallBar: recall.querySelector<HTMLElement>('i')!,
        deathOverlay: this.root.querySelector<HTMLElement>('.death-overlay')!,
        targetPanel,
        targetHealthBar: targetPanel.querySelector<HTMLElement>('.target-health i')!,
        toast: this.root.querySelector<HTMLElement>('#toast')!,
        lastRecallWidth: '',
        lastTargetWidth: '',
      };
      this.cachedStaticHud = staticHud;
    }
    const recallHidden = p.recallEnd === null;
    if (staticHud.recall.hidden !== recallHidden) staticHud.recall.hidden = recallHidden;
    if (p.recallEnd !== null) {
      const rw = `${(1 - (p.recallEnd - w.tick) / 480) * 100}%`;
      if (staticHud.lastRecallWidth !== rw) {
        staticHud.recallBar.style.width = rw;
        staticHud.lastRecallWidth = rw;
      }
    }
    const deathHidden = h.hp > 0;
    if (staticHud.deathOverlay.hidden !== deathHidden) staticHud.deathOverlay.hidden = deathHidden;
    if (h.respawnTick)
      text('respawn-count', `Respawning in ${Math.ceil((h.respawnTick - w.tick) / 60)}`);
    const target = this.view.selected === null ? undefined : w.unit(this.view.selected);
    const panel = staticHud.targetPanel;
    const panelHidden = !target || target.id === p.id || !w.visible(target) || !w.alive(target);
    if (panel.hidden !== panelHidden) panel.hidden = panelHidden;
    if (target && !panelHidden) {
      text('target-name', target.name);
      text(
        'target-hp',
        `${Math.ceil(target.hp)} / ${Math.ceil(target.maxHp)}${w.vulnerable(target) ? '' : ' · Protected'}${w.baronEmpoweredMinion(target) ? ' · Baron-empowered' : ''}`
      );
      const tw = `${(target.hp / target.maxHp) * 100}%`;
      if (staticHud.lastTargetWidth !== tw) {
        staticHud.targetHealthBar.style.width = tw;
        staticHud.lastTargetWidth = tw;
      }
    }
    if (Math.floor(w.time) !== this.lastSecond) {
      this.lastSecond = Math.floor(w.time);
      text(
        'clock',
        `${String(Math.floor(w.time / 60)).padStart(2, '0')}:${String(Math.floor(w.time) % 60).padStart(2, '0')}`
      );
    }
    const rate = fps === null ? '— FPS' : `${Math.round(fps)} FPS`;
    text('fps', settings.renderScale === 'auto' ? `${rate} · Auto ${this.view.currentRenderScale}%` : rate);
    if (performance.now() > this.toastUntil && staticHud.toast.classList.contains('visible'))
      staticHud.toast.classList.remove('visible');
    let playerHit = false;
    const events = w.events;
    if (events.length > 0 && events[events.length - 1].id > this.lastEventId) {
      let start = events.length - 1;
      while (start > 0 && events[start - 1].id > this.lastEventId) start--;
      for (let ei = start; ei < events.length; ei++) {
        const event = events[ei];
        if (event.id <= this.lastEventId) continue;
        this.lastEventId = event.id;
        if (!w.eventVisible(event)) continue;
        if (event.type === 'damage' && event.unit === p.id && (event.value ?? 0) > 0) {
          playerHit = true;
        }
        if (event.type === 'message' && isPlayerFeedback(event, p.id)) this.toast(event.text ?? '');
        if (
          event.type === 'damage' ||
          event.type === 'gold' ||
          event.type === 'heal' ||
          event.type === 'level'
        ) {
          const screen = this.view.screenPoint(event, 1.6);
          const element = document.createElement('span');
          element.className = `combat-text ${event.type}`;
          element.textContent =
            event.type === 'gold'
              ? `+${event.value}g`
              : event.type === 'heal'
                ? `+${Math.round(event.value ?? 0)}`
                : event.type === 'level'
                  ? 'LEVEL UP!'
                  : String(event.value);
          element.style.left = `${screen.x}px`;
          element.style.top = `${screen.y}px`;
          this.floating.append(element);
          if (this.currentSettings().reducedMotion) {
            window.setTimeout(() => element.remove(), 750);
          } else {
            element.addEventListener('animationend', () => element.remove(), { once: true });
          }
        }
      }
    }
    const immobilized = this.isPlayerImmobilized();
    const lostControl = immobilized && !this.playerImmobilized;
    this.playerImmobilized = immobilized;
    const flash = lostControl && settings.screenFlashOnLossOfControl
      ? 'loss-of-control'
      : playerHit && settings.screenFlashOnDamage
        ? 'damage'
        : null;
    if (
      flash &&
      !this.paused &&
      !this.replaying &&
      !settings.reducedMotion &&
      !this.screenFlashReducedMotion.matches &&
      this.screenFlash.getAnimations().length === 0
    ) {
      // Share a single fade so simultaneous or repeated effects cannot stack.
      this.screenFlash.dataset.kind = flash;
      this.screenFlash.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: 420,
        easing: 'ease-out',
      });
    }
    this.drawMinimap();
  }
  private minimapPortrait(champion: ChampionIdentity): HTMLImageElement {
    let image = this.minimapPortraits.get(champion);
    if (!image) {
      image = new Image();
      const { signal } = this.abort;
      image.addEventListener('load', () => this.drawMinimap(), { once: true, signal });
      image.addEventListener(
        'error',
        () => console.warn(`Could not load the minimap portrait for ${champion}`),
        { once: true, signal }
      );
      image.src = `assets/icons/${champion}.png`;
      this.minimapPortraits.set(champion, image);
    }
    return image;
  }
  private drawMinimapChampion(
    ctx: CanvasRenderingContext2D,
    unit: Unit,
    { x, y }: { x: number; y: number },
    radius: number,
    color: string
  ): void {
    const image = unit.champion && this.minimapPortrait(unit.champion);
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    if (image && image.complete && image.naturalWidth > 0) {
      ctx.save();
      ctx.clip();
      ctx.drawImage(image, x - radius, y - radius, 2 * radius, 2 * radius);
      ctx.restore();
    } else {
      ctx.fillStyle = color;
      ctx.fill();
    }
    ctx.strokeStyle = '#102228';
    ctx.lineWidth = 3.5;
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  private drawMinimap(): void {
    const n = MINIMAP_LOGICAL_SIZE;
    const pixels = Math.max(
      n,
      Math.round(this.minimapDisplayWidth * Math.min(window.devicePixelRatio, 2))
    );
    if (this.mini.width !== pixels) this.mini.width = this.mini.height = pixels;
    const ctx = this.miniCtx,
      w = this.world,
      settings = this.currentSettings(),
      palette = MINIMAP_PALETTES[settings.colorVision] ?? MINIMAP_PALETTES.default;
    ctx.clearRect(0, 0, pixels, pixels);
    ctx.drawImage(this.view.mapTexture.image as HTMLCanvasElement, 0, 0, pixels, pixels);
    ctx.fillStyle = 'rgba(4,16,18,.38)';
    ctx.fillRect(0, 0, pixels, pixels);
    ctx.drawImage(this.view.fogCanvas, 0, 0, pixels, pixels);
    ctx.save();
    ctx.scale(pixels / n, pixels / n);
    const invSpan = n / (w.battlefield.half * 2);
    const halfN = n * 0.5;
    const xy = (p: { x: number; y: number }) => ({
      x: p.x * invSpan + halfN,
      y: p.y * invSpan + halfN,
    });
    const camps = settings.showNeutralCamps ? minimapCampMarkers(w) : [];
    const textTimers = settings.enableAllCampTimers || this.scoreboardOpen;
    const team = w.hero.team;
    if (camps.length)
      drawMinimapCampMarkers(ctx, camps, xy, textTimers, palette.neutral, palette.player);
    for (const shrine of w.scuttlers?.shrines ?? []) {
      const point = shrinePoint(shrine.river, w.battlefield);
      if (shrine.endTick <= w.tick || !w.pointVisible(point, team)) continue;
      const p = xy(point);
      ctx.strokeStyle = shrine.team === team ? palette.shrineAlly : palette.shrineEnemy;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (w.battlefield.publicRift && w.matchMode === 'lanes') {
      const transformed = isElementalRiftTransformed(w);
      for (const ring of FAELIGHT_NODES) {
        if (ring.elementalOnly && !transformed) continue;
        if (!w.pointVisible(ring, team)) continue;
        const rp = xy(ring);
        ctx.strokeStyle = 'rgba(110, 243, 255, 0.55)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, 2.5, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    const champions = this.minimapChampions;
    const structures = this.minimapStructures;
    champions.length = 0;
    structures.length = 0;
    for (let i = 0; i < w.units.length; i++) {
      const u = w.units[i];
      const knownDestroyed = w.knownStructureDestroyed(u, team);
      if (knownDestroyed ?? (u.hp <= 0 || !w.visible(u, team))) continue;
      if (isMinimapStructure(u)) {
        structures.push(u);
        continue;
      }
      if (u.kind === 'champion') {
        champions.push(u);
        continue;
      }
      const isEpicMonster =
        u.kind === 'monster' &&
        (u.monster.species === 'baron' ||
          u.monster.species === 'elder-dragon' ||
          u.monster.species.startsWith('dragon-') ||
          u.monster.species === 'riftherald' ||
          u.monster.species === 'voidgrub');
      const px = u.x * invSpan + halfN,
        py = u.y * invSpan + halfN,
        r = isEpicMonster ? 4 : u.kind === 'ward' ? 3 : 1.5;
      ctx.fillStyle = isEpicMonster
        ? u.monster.species.startsWith('dragon-') || u.monster.species === 'elder-dragon'
          ? palette.dragon
          : palette.baron
        : palette[u.team];
      ctx.strokeStyle = '#102228';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      if (u.kind === 'ward') {
        const variant = u.ward?.variant ?? 'stealth';
        ctx.fillStyle =
          u.team === 'blue'
            ? variant === 'farsight'
              ? '#66c9ff'
              : variant === 'control'
                ? '#ff75a0'
                : '#aed986'
            : '#ee7b81';
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(px, py, 1, 0, Math.PI * 2);
        ctx.fillStyle = '#18332b';
        ctx.fill();
        continue;
      }
      ctx.fill();
      ctx.stroke();
    }
    drawMinimapStructures(ctx, structures, xy, palette);
    ctx.strokeStyle = 'rgba(231,240,225,.7)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const [i, corner] of [
      [0, 0],
      [this.view.width, 0],
      [this.view.width, this.view.height],
      [0, this.view.height],
    ].entries()) {
      const p = this.view.worldPoint(corner[0], corner[1]);
      if (!p) continue;
      const q = xy(p);
      if (i === 0) ctx.moveTo(q.x, q.y);
      else ctx.lineTo(q.x, q.y);
    }
    ctx.closePath();
    ctx.stroke();
    for (const champion of champions) {
      if (champion.id !== w.player.id)
        this.drawMinimapChampion(ctx, champion, xy(champion), 6, palette[champion.team]);
    }
    const player = champions.find((champion) => champion.id === w.player.id);
    if (player) this.drawMinimapChampion(ctx, player, xy(player), 7, palette.player);
    if (settings.showNeutralCamps) {
      if (textTimers && camps.length) drawMinimapCampCountdowns(ctx, camps, xy, palette.player);
      drawMinimapObjectiveCountdown(
        ctx,
        w.tick,
        dragonCountdownTick(w),
        xy(DRAGON_PIT_POINT),
        palette.player
      );
      const topPit = topPitCountdown(w);
      if (topPit)
        drawMinimapObjectiveCountdown(
          ctx,
          w.tick,
          topPit.readyTick,
          xy(topPit.point),
          palette.player
        );
    }
    ctx.restore();
  }
}
