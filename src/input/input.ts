import type { Ability, Order, Unit } from '../simulation/types';
import type { Vec2 } from '../simulation/math';
import type { World } from '../simulation/world';
import type { GameView } from '../render/view';
import type { Hud } from '../ui/hud';
import { cameraKeyTarget } from './camera-targets';
import {
  effectiveSpellCastMode,
  instantSpell,
  minimapSpell,
  targetedSpell,
  spellTarget,
  targetInstruction,
} from './spell-controls';
import { getExpandedItem } from '../simulation/item-effects';
import { hasHeraldEmpoweredRecall } from '../simulation/epic-objectives';

import {
  BONUS_ITEM_KEY,
  CAMERA_PAN_ACTIONS,
  ITEM_CAST_SLOTS,
  ITEM_HOTKEY_SLOTS,
  SPELL_CAST_SLOTS,
  defaultPlayerSettings,
  matchesActionKey,
  matchesBindingKey,
  pointCastMode,
  settingsForChampion,
  type CameraPanAction,
  type CastKey,
  type CastMode,
  type PlayerSettings,
  type PointCastSlot,
  type RebindableAction,
} from '../storage/player-settings';

const ATTACK_MOVE_CURSOR_RADIUS = 200;
const CAMERA_PAN_RAMP_SECONDS = 0.24;
const CAMERA_DRAG_DEAD_ZONE = 12;
const CAMERA_DRAG_FULL_SPEED = 96;
type PointCastTarget =
  { type: 'ward' } | { type: 'farsight' } | { type: 'use-item'; slot: number; itemId: string };
type CastTrigger = { key: string; code: string };
type KeyboardPointCast = { mode: CastMode; trigger: CastTrigger; handoff: boolean };
type PointAim =
  | { target: PointCastTarget; mode: 'hud' | 'normal' }
  | { target: PointCastTarget; mode: 'quick-indicator'; trigger: CastTrigger };

function releasedKey(trigger: CastTrigger, event: KeyboardEvent): boolean {
  return trigger.code && event.code
    ? trigger.code === event.code
    : matchesBindingKey(trigger.key, event.key, event.code);
}

function cameraPanScale(speed: number): number {
  return 1 + (speed - 50) * 0.015;
}

export class GameInput {
  pointer = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  inside = false;
  recenterHeld = false;
  readOnly = false;
  private readonly abort = new AbortController();
  private cameraKeys: string[] = [];
  private readonly cameraPanKeys = new Map<CameraPanAction, CastTrigger>();
  private cameraPanMotion: { keyboard: boolean; x: number; y: number; elapsed: number } | null =
    null;
  private cameraDrag: { pointerId: number; anchor: Vec2; point: Vec2; grab: boolean } | null = null;
  private aiming: (CastKey<Ability> & CastTrigger) | null = null;
  private pointAim: PointAim | null = null;
  private attackMove = false;
  private shiftRangeHeld = false;
  private advancedStatsKey: CastTrigger | null = null;
  private championsOnly = false;
  private hitCache: { x: number; y: number; overCanvas: boolean } | null = null;
  private heldOrder: {
    pointerId: number;
    point: { x: number; y: number };
    inside: boolean;
    attackMove: boolean;
    elapsed: number;
  } | null = null;
  private readonly getSettings: () => PlayerSettings;
  constructor(
    private world: World,
    private view: GameView,
    private hud: Hud,
    unlockAudio: () => void,
    getSettings?: () => PlayerSettings
  ) {
    this.getSettings = () => {
      const settings = getSettings?.() ?? defaultPlayerSettings(false);
      return this.readOnly ? settings : settingsForChampion(settings, this.world.hero.champion);
    };
    const canvas = view.renderer.domElement;
    const signal = this.abort.signal;
    view.onBeforeAim = () => {
      if (this.aiming || this.pointAim) {
        this.updateHover();
        this.refreshAim();
      }
    };
    hud.onInstantCast = () => {
      this.heldOrder = null;
      if (this.pointAim) this.cancelAim();
    };
    hud.onMinimapCast = (point) => {
      if (
        this.readOnly ||
        this.pointAim?.mode !== 'normal' ||
        this.pointAim.target.type !== 'farsight'
      )
        return false;
      this.commitPointCast(this.pointAim.target, point);
      this.cancelAim();
      return true;
    };
    window.addEventListener(
      'pointermove',
      (e) => {
        this.pointer = { x: e.clientX, y: e.clientY };
        this.hitCache = { x: e.clientX, y: e.clientY, overCanvas: e.target === canvas };
        const drag = this.cameraDrag;
        if (drag?.pointerId === e.pointerId) {
          if (!(e.buttons & 4) || !this.canDragCamera()) this.cameraDrag = null;
          else {
            if (drag.grab) view.dragCamera(drag.point, this.pointer);
            drag.point = this.pointer;
          }
        }
        if (this.heldOrder?.pointerId === e.pointerId) {
          if (!(e.buttons & 2)) this.heldOrder = null;
          else {
            this.heldOrder.point = { ...this.pointer };
            this.heldOrder.attackMove = e.shiftKey;
          }
        }
        this.refreshAim();
      },
      { signal }
    );
    window.addEventListener(
      'pointerup',
      (e) => {
        this.hitCache = null;
        if (this.cameraDrag?.pointerId === e.pointerId) this.cameraDrag = null;
        if (this.heldOrder?.pointerId === e.pointerId && (e.button === 2 || !(e.buttons & 2)))
          this.heldOrder = null;
      },
      { signal }
    );
    window.addEventListener(
      'pointercancel',
      (e) => {
        this.hitCache = null;
        if (this.cameraDrag?.pointerId === e.pointerId) this.cameraDrag = null;
        if (this.heldOrder?.pointerId === e.pointerId) this.heldOrder = null;
      },
      { signal }
    );
    // Pointerup fires only when the last mouse button in a chord is released.
    window.addEventListener(
      'mouseup',
      (e) => {
        if (e.button === 1) this.cameraDrag = null;
      },
      { signal }
    );
    window.addEventListener(
      'pointerout',
      (e) => {
        if (e.relatedTarget === null && this.cameraDrag?.pointerId === e.pointerId)
          this.cameraDrag = null;
      },
      { signal }
    );
    window.addEventListener(
      'pointerdown',
      (e) => {
        unlockAudio();
        this.pointer = { x: e.clientX, y: e.clientY };
        this.hitCache = { x: e.clientX, y: e.clientY, overCanvas: e.target === canvas };
        if (e.button === 2 && hud.minimapMovementPoint(e.clientX, e.clientY)) this.cancelAim();
      },
      { signal }
    );
    window.addEventListener(
      'keydown',
      () => {
        this.hitCache = null;
      },
      { signal }
    );
    window.addEventListener(
      'keyup',
      () => {
        this.hitCache = null;
      },
      { signal }
    );
    window.addEventListener(
      'resize',
      () => {
        this.hitCache = null;
        this.cameraDrag = null;
      },
      { signal }
    );
    window.addEventListener(
      'blur',
      () => {
        this.hitCache = null;
      },
      { signal }
    );
    canvas.addEventListener('contextmenu', (e) => e.preventDefault(), { signal });
    for (const type of ['mousedown', 'auxclick'] as const) {
      canvas.addEventListener(
        type,
        (e) => {
          if (e.button === 1) e.preventDefault();
        },
        { signal }
      );
    }
    canvas.addEventListener(
      'pointermove',
      (e) => {
        this.pointer = { x: e.clientX, y: e.clientY };
        this.hitCache = { x: e.clientX, y: e.clientY, overCanvas: e.target === canvas };
        this.inside = true;
        if (this.heldOrder?.pointerId === e.pointerId) this.heldOrder.inside = true;
        this.updateHover();
      },
      { signal }
    );
    canvas.addEventListener(
      'pointerleave',
      (e) => {
        this.inside = false;
        this.hitCache = null;
        if (this.heldOrder?.pointerId === e.pointerId) this.heldOrder.inside = false;
        this.updateHover();
      },
      { signal }
    );
    canvas.addEventListener(
      'pointerdown',
      (e) => {
        if (hud.paused || hud.modal) return;
        this.pointer = { x: e.clientX, y: e.clientY };
        if (e.button === 0 && e.isPrimary && this.updateShopkeeper(true) && !this.pick()) {
          e.preventDefault();
          this.heldOrder = null;
          hud.toggleModal('shop');
          this.updateHover();
          return;
        }
        canvas.focus({ preventScroll: true });
        if (e.button === 1) {
          if (e.pointerType === 'mouse' && e.buttons === 4 && this.canDragCamera()) {
            this.cameraDrag = {
              pointerId: e.pointerId,
              anchor: this.pointer,
              point: this.pointer,
              grab: this.getSettings().mouseButtonDragScroll,
            };
            this.cameraPanMotion = null;
          }
          return;
        }
        const point = view.worldPoint(e.clientX, e.clientY);
        if (!point) return;
        if (this.readOnly) {
          if (e.button === 0)
            view.selected = view.pick(this.world, e.clientX, e.clientY)?.id ?? this.world.player.id;
          return;
        }
        if (e.button === 0 && this.aiming?.mode === 'normal') {
          this.commitAimedCast(this.aiming);
          this.cancelAim();
          return;
        }
        if (e.button === 0 && this.pointAim && this.pointAim.mode !== 'quick-indicator') {
          this.commitPointCast(this.pointAim.target, point);
          this.cancelAim();
          return;
        }
        if (e.button === 2 || (e.button === 0 && this.attackMove)) {
          const attackMove = e.button === 0 || e.shiftKey;
          this.cancelAim();
          this.submitPointerOrder(
            this.pointerOrder(attackMove ? 'attackMove' : 'move', point, this.pointer)
          );
          if (e.button === 2 && e.isPrimary)
            this.heldOrder = {
              pointerId: e.pointerId,
              point: { ...this.pointer },
              inside: true,
              attackMove: e.shiftKey,
              elapsed: 0,
            };
        } else if (e.button === 0) {
          view.selected = view.pick(this.world, e.clientX, e.clientY)?.id ?? this.world.player.id;
        }
      },
      { signal }
    );
    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        if (!hud.modal && this.getSettings().zoomCameraOnWheel)
          view.zoom = Math.max(0.7, Math.min(1.35, view.zoom + e.deltaY * 0.0005));
      },
      { passive: false, signal }
    );
    window.addEventListener(
      'keydown',
      (e) => {
        if (hud.capturingKeybind) return;
        const typing =
          e.target instanceof HTMLInputElement ||
          e.target instanceof HTMLTextAreaElement ||
          e.target instanceof HTMLSelectElement;
        if (typing) return;
        const settings = this.getSettings();
        const bindings = settings.keybindings;
        const key = e.key.toLowerCase();
        const matchAction = (action: RebindableAction) =>
          matchesActionKey(bindings, action, e.key, e.code);
        const matchedAbility = SPELL_CAST_SLOTS.find((slot) => matchAction(slot));
        const dedicated =
          !matchedAbility && !e.shiftKey
            ? settings.dedicatedCastKeys.find((binding) =>
                matchesBindingKey(binding.key, e.key, e.code)
              )
            : undefined;
        const learnAbility = (['q', 'w', 'e', 'r'] as const).find(
          (slot) => matchAction(slot) || key === slot
        );
        const learnShortcut = e.ctrlKey && !e.altKey && !e.metaKey && !!learnAbility;
        if (
          e.ctrlKey &&
          !e.altKey &&
          !e.metaKey &&
          !e.shiftKey &&
          key === 'f' &&
          !learnShortcut &&
          !hud.paused &&
          !hud.modal &&
          e.target === canvas
        ) {
          e.preventDefault();
          if (!e.repeat) hud.toggleFpsDisplay();
          return;
        }
        if (
          e.ctrlKey &&
          !e.altKey &&
          !e.metaKey &&
          !e.shiftKey &&
          key === 'c' &&
          !learnShortcut &&
          !hud.paused &&
          !hud.modal &&
          !(e.target instanceof HTMLElement && e.target.isContentEditable) &&
          document.getSelection()?.isCollapsed !== false
        ) {
          e.preventDefault();
          if (!e.repeat) this.setAdvancedStatsKey({ key, code: e.code });
          return;
        }
        const selfCastShortcut =
          settings.selfCastModifier && e.altKey && !e.ctrlKey && !e.metaKey && !!matchedAbility;
        if ((e.ctrlKey || e.altKey || e.metaKey) && !learnShortcut && !selfCastShortcut) return;
        const championTargeting = matchAction('targetChampionsOnly');
        if (championTargeting && !hud.paused && !hud.modal) e.preventDefault();
        const cameraTarget = cameraKeyTarget(this.world, key);
        // Reserve repeat events too, especially F1 help and F3 browser search.
        if (cameraTarget && !hud.paused && !hud.modal) e.preventDefault();
        // Reserve learning and self-cast chords even on repeat; enqueue only on first keydown.
        if ((learnShortcut || selfCastShortcut) && !hud.paused && !hud.modal) e.preventDefault();
        // Autoplay activation belongs to the first real gameplay/HUD gesture.
        // Printable keys, gameplay arrows and button Enter/Space qualify; repeats and browser
        // modifier shortcuts must not enqueue more context transitions.
        if (
          !e.repeat &&
          !e.ctrlKey &&
          !e.altKey &&
          !e.metaKey &&
          (key.length === 1 ||
            (e.key.startsWith('Arrow') && !hud.paused && !hud.modal) ||
            (key === 'enter' && e.target instanceof HTMLButtonElement))
        )
          unlockAudio();
        // HUD controls retain native focus traversal, including focusable buffs.
        if (key === 'tab' && e.target instanceof Node && hud.root.contains(e.target)) return;
        // Let focused HUD buttons keep their native Space activation.
        if (key === ' ' && e.target instanceof HTMLButtonElement) return;
        const cameraPan = CAMERA_PAN_ACTIONS.find(matchAction);
        if (cameraPan && !hud.paused && !hud.modal) {
          e.preventDefault();
          if (!e.repeat)
            this.cameraPanKeys.set(cameraPan, { key: bindings[cameraPan], code: e.code });
          return;
        }
        if (!hud.modal && (key === 'tab' || key === ' ')) e.preventDefault();
        if (e.repeat) return;
        if (key === 'escape') {
          if (this.aiming || this.pointAim || this.attackMove) this.cancelAim();
          else if (hud.modal) hud.closeModal();
          else hud.toggleModal('pause');
          return;
        }
        if (matchAction('shop') && !this.readOnly && !e.altKey && !e.ctrlKey) {
          this.cancelAim();
          hud.toggleModal('shop');
          return;
        }
        if (matchAction('help') && !e.altKey && !e.ctrlKey) {
          this.cancelAim();
          hud.toggleModal('help');
          return;
        }
        if (hud.paused || hud.modal) return;
        if (championTargeting && !this.readOnly && !e.altKey && !e.ctrlKey) {
          this.setChampionTargeting(
            settings.targetChampionsOnlyMode === 'toggle' ? !this.championsOnly : true
          );
          this.updateHover();
          return;
        }
        if (cameraTarget) {
          this.cameraKeys = [...this.cameraKeys.filter((held) => held !== key), key];
          const focus = this.updateCameraFocus();
          if (focus) view.recenter(focus);
          return;
        }
        if (key === 'tab') hud.scoreboard(true);
        if (matchAction('recenter') && !e.altKey && !e.ctrlKey) {
          this.recenterHeld = true;
          this.updateCameraFocus();
          view.recenter(this.world.hero);
        }
        if (matchAction('cameraLock') && !e.altKey && !e.ctrlKey) hud.toggleCamera();
        if (key === 'shift') {
          this.shiftRangeHeld = true;
          this.updateAttackRange();
          if (this.heldOrder) this.heldOrder.attackMove = true;
        }
        if (this.readOnly) return;
        if (learnShortcut && learnAbility) {
          e.preventDefault();
          this.cancelAim();
          this.world.enqueue({
            type: 'learn',
            unit: this.world.player.id,
            ability: learnAbility,
          });
          return;
        }
        const spell = matchedAbility ?? SPELL_CAST_SLOTS.find((slot) => slot === dedicated?.slot);
        if (selfCastShortcut && spell) {
          e.preventDefault();
          this.heldOrder = null;
          if (settings.castHeldOnNextInput && spell !== this.aiming?.slot) this.commitHeldCast();
          this.cancelAim();
          const selfTarget =
            this.world.hero.champion === 'morgana' && spell === 'e'
              ? { targetId: this.world.hero.id }
              : {};
          this.world.enqueue({
            type: 'cast',
            unit: this.world.player.id,
            ability: spell,
            point: { x: this.world.hero.x, y: this.world.hero.y },
            ...selfTarget,
          });
          return;
        }
        const keyboardPointCast = (slot: PointCastSlot): KeyboardPointCast => {
          const alternate = dedicated?.slot === slot ? dedicated : undefined;
          return {
            mode: alternate?.mode ?? pointCastMode(settings, slot),
            trigger: {
              code: e.code,
              key: alternate?.key ?? (slot === 'item6' ? BONUS_ITEM_KEY : bindings[slot]),
            },
            handoff: settings.castHeldOnNextInput,
          };
        };
        if (matchAction('trinket') || dedicated?.slot === 'trinket') {
          this.activateTrinket(keyboardPointCast('trinket'));
          return;
        }
        const itemSlot =
          ITEM_HOTKEY_SLOTS.find((slot) => matchAction(slot) || slot === dedicated?.slot) ??
          (key === BONUS_ITEM_KEY ? 'item6' : undefined);
        if (itemSlot) {
          this.activateItemSlot(ITEM_CAST_SLOTS.indexOf(itemSlot), keyboardPointCast(itemSlot));
          return;
        }
        if (matchAction('stop')) {
          this.heldOrder = null;
          this.cancelAim();
          this.world.enqueue({
            type: 'order',
            unit: this.world.player.id,
            order: { type: 'idle' },
          });
        }
        if (matchAction('attackMove')) {
          this.heldOrder = null;
          this.cancelAim();
          if (settings.attackMoveMode === 'quick') {
            const screen = this.overCanvas() ? this.pointer : null;
            const point = screen
              ? view.worldPoint(screen.x, screen.y)
              : hud.minimapMovementPoint(this.pointer.x, this.pointer.y);
            if (point) this.submitPointerOrder(this.pointerOrder('attackMove', point, screen));
          } else {
            this.attackMove = true;
            this.updateAttackRange();
            canvas.classList.add('aiming');
          }
        }
        if (matchAction('recall')) {
          this.heldOrder = null;
          this.world.enqueue({ type: 'recall', unit: this.world.player.id });
        }
        if (!spell) return;
        this.heldOrder = null;
        if (settings.castHeldOnNextInput && spell !== this.aiming?.slot) this.commitHeldCast();
        if (this.pointAim) this.cancelAim();
        if (instantSpell(this.world, spell)) {
          const point =
            this.world.summonerSpell(spell) === 'heal' &&
            document.elementFromPoint(this.pointer.x, this.pointer.y) === canvas
              ? (this.pick() ?? view.worldPoint(this.pointer.x, this.pointer.y) ?? this.world.hero)
              : this.world.hero;
          this.world.enqueue({
            type: 'cast',
            unit: this.world.player.id,
            ability: spell,
            point: { x: point.x, y: point.y },
          });
        } else {
          const mode = effectiveSpellCastMode(this.world, spell, settings, dedicated?.mode);
          const binding = { slot: spell, mode, key: dedicated?.key ?? bindings[spell] };
          if (mode === 'quick') {
            this.commitAimedCast(binding);
            this.cancelAim();
          } else {
            this.aiming = { ...binding, code: e.code };
            canvas.classList.add('aiming');
            view.setAim(spell, this.castPoint(spell));
          }
        }
      },
      { signal }
    );
    window.addEventListener(
      'keyup',
      (e) => {
        if (this.advancedStatsKey && (!e.ctrlKey || releasedKey(this.advancedStatsKey, e)))
          this.setAdvancedStatsKey(null);
        if (hud.capturingKeybind) return;
        const settings = this.getSettings();
        const bindings = settings.keybindings;
        const key = e.key.toLowerCase();
        const matchAction = (action: RebindableAction) =>
          matchesActionKey(bindings, action, e.key, e.code);
        for (const [action, trigger] of this.cameraPanKeys) {
          if (releasedKey(trigger, e)) {
            this.cameraPanKeys.delete(action);
            if (this.cameraPanKeys.size === 0 && this.cameraPanMotion?.keyboard)
              this.cameraPanMotion = null;
            e.preventDefault();
            return;
          }
        }
        if (matchAction('targetChampionsOnly') && settings.targetChampionsOnlyMode === 'hold') {
          this.setChampionTargeting(false);
          this.updateHover();
        }
        if (this.cameraKeys.includes(key)) {
          e.preventDefault();
          this.cameraKeys = this.cameraKeys.filter((held) => held !== key);
          this.updateCameraFocus();
        }
        const pointAim = this.pointAim;
        if (pointAim?.mode === 'quick-indicator' && releasedKey(pointAim.trigger, e)) {
          if (!this.readOnly && !hud.paused && !hud.modal) this.commitPointCast(pointAim.target);
          this.cancelAim();
        }
        if (key === 'tab') hud.scoreboard(false);
        if (matchAction('recenter')) {
          this.recenterHeld = false;
          this.updateCameraFocus();
        }
        if (key === 'shift') {
          this.shiftRangeHeld = e.shiftKey;
          this.updateAttackRange();
          if (this.heldOrder) this.heldOrder.attackMove = e.shiftKey;
        }
        const aim = this.aiming;
        if (aim?.mode === 'quick-indicator' && releasedKey(aim, e)) {
          if (!this.readOnly && !hud.paused && !hud.modal) {
            this.commitAimedCast(aim);
          }
          this.cancelAim();
        }
      },
      { signal }
    );
    hud.root.querySelector('#trinket')?.addEventListener(
      'click',
      () => {
        if (!this.readOnly && hud.canCastFromHud()) this.activateTrinket();
      },
      { signal }
    );
    hud.root.querySelector('#inventory')?.addEventListener(
      'click',
      (e) => {
        if (this.readOnly || !hud.canCastFromHud()) return;
        const slotEl = (e.target as HTMLElement).closest<HTMLElement>('[data-inventory-slot]');
        if (!slotEl) return;
        const slot = Number(slotEl.dataset.inventorySlot);
        if (Number.isInteger(slot) && slot >= 0) this.activateItemSlot(slot);
      },
      { signal }
    );
    window.addEventListener('blur', () => this.release(), { signal });
  }
  setWorld(world: World, readOnly = false): void {
    this.release();
    this.world = world;
    this.readOnly = readOnly;
  }
  dispose(): void {
    this.release();
    this.abort.abort();
  }
  private activateItemSlot(slot: number, keyboard?: KeyboardPointCast): void {
    const itemId = this.world.player.inventory[slot];
    if (!itemId) return;
    const expanded = getExpandedItem(itemId);
    if (!expanded?.active) return;
    const active = this.pointAim?.target;
    if (keyboard?.handoff && !(active?.type === 'use-item' && active.slot === slot))
      this.commitHeldCast();
    this.heldOrder = null;
    this.cancelAim();
    if (expanded.active.targetedPoint) {
      this.beginPointCast({ type: 'use-item', slot, itemId }, keyboard);
      return;
    }
    this.world.enqueue({ type: 'use-item', unit: this.world.player.id, slot });
  }
  private activateTrinket(keyboard?: KeyboardPointCast): void {
    if (keyboard?.handoff && (!this.pointAim || this.pointAim.target.type === 'use-item'))
      this.commitHeldCast();
    this.heldOrder = null;
    this.cancelAim();
    if (hasHeraldEmpoweredRecall(this.world, this.world.player)) {
      const point = this.pointCastPosition(false) ?? {
        x: this.world.hero.x + 120,
        y: this.world.hero.y,
      };
      this.world.enqueue({
        type: 'summon-herald',
        unit: this.world.player.id,
        point,
      });
      return;
    }
    if (this.world.player.trinket.kind === 'oracle') {
      this.world.enqueue({ type: 'oracle', unit: this.world.player.id });
      return;
    }
    this.beginPointCast({ type: this.world.player.trinket.kind }, keyboard);
  }
  private beginPointCast(target: PointCastTarget, keyboard?: KeyboardPointCast): void {
    if (keyboard?.mode === 'quick') {
      this.commitPointCast(target);
      return;
    }
    this.pointAim =
      keyboard?.mode === 'quick-indicator'
        ? { target, mode: keyboard.mode, trigger: keyboard.trigger }
        : { target, mode: keyboard?.mode ?? 'hud' };
    this.view.renderer.domElement.classList.add('aiming');
    this.refreshAim();
  }
  private commitHeldCast(): void {
    if (this.pointAim?.mode === 'quick-indicator') this.commitPointCast(this.pointAim.target);
    else if (this.aiming?.mode === 'quick-indicator') this.commitAimedCast(this.aiming);
    else return;
    this.cancelAim();
  }
  private pointTargetCurrent(target: PointCastTarget): boolean {
    return target.type === 'use-item'
      ? this.world.player.inventory[target.slot] === target.itemId
      : this.world.player.trinket.kind === target.type;
  }
  private commitPointCast(
    target: PointCastTarget,
    point = this.pointCastPosition(target.type === 'farsight')
  ): void {
    if (!point || !this.pointTargetCurrent(target)) return;
    const unit = this.world.player.id;
    if (target.type === 'use-item')
      this.world.enqueue({ type: target.type, unit, slot: target.slot, point });
    else this.world.enqueue({ type: target.type, unit, point });
  }
  private pointCastPosition(allowMinimap: boolean): Vec2 | null {
    if (allowMinimap) {
      const minimap = this.hud.minimapPoint(this.pointer.x, this.pointer.y);
      if (minimap) return minimap;
    }
    if (document.elementFromPoint(this.pointer.x, this.pointer.y) !== this.view.renderer.domElement)
      return null;
    return this.view.worldPoint(this.pointer.x, this.pointer.y);
  }
  private refreshAim(): void {
    if (this.pointAim) {
      const { type } = this.pointAim.target;
      this.view.setAim(
        type === 'use-item' ? 'control-ward' : type,
        this.pointCastPosition(type === 'farsight') ?? this.world.hero
      );
    } else if (this.aiming) this.view.setAim(this.aiming.slot, this.castPoint(this.aiming.slot));
  }
  release(): void {
    this.heldOrder = null;
    this.cameraDrag = null;
    this.setChampionTargeting(false);
    this.recenterHeld = false;
    this.cameraKeys = [];
    this.cameraPanKeys.clear();
    this.cameraPanMotion = null;
    this.view.cameraFocusId = null;
    this.inside = false;
    this.shiftRangeHeld = false;
    this.setAdvancedStatsKey(null);
    this.updateHover();
    this.cancelAim();
    this.hud.scoreboard(false);
  }
  private castPoint(ability: Ability): { x: number; y: number } | null {
    const { x, y } = this.pointer;
    const minimap = this.hud.minimapPoint(x, y);
    if (minimap) return minimapSpell(this.world, ability) ? minimap : null;
    if (document.elementFromPoint(x, y) !== this.view.renderer.domElement) return null;
    return this.view.worldPoint(x, y);
  }
  private setChampionTargeting(value: boolean): void {
    if (this.championsOnly === value) return;
    this.championsOnly = value;
    this.hud.root.classList.toggle('champions-only', value);
  }
  private pick() {
    return this.view.pick(this.world, this.pointer.x, this.pointer.y, this.championsOnly);
  }
  private pointerOrder(type: 'move' | 'attackMove', point: Vec2, screen: Vec2 | null): Order {
    const target = screen
      ? this.view.pick(this.world, screen.x, screen.y, type === 'move' && this.championsOnly)
      : undefined;
    if (target && target.team !== this.world.hero.team)
      return { type: 'attack', target: target.id };
    if (type === 'attackMove' && screen && this.getSettings().attackMoveOnCursor) {
      const nearest = this.cursorAttackTarget(point);
      if (nearest) return { type: 'attack', target: nearest.id };
    }
    return { type, point };
  }
  private submitPointerOrder(order: Order): void {
    if (this.world.winner) return;
    this.world.enqueue({ type: 'order', unit: this.world.player.id, order });
    if (order.type === 'attack' && this.getSettings().showTargetFrameOnAttack)
      this.view.selected = order.target;
  }
  private cursorAttackTarget(point: Vec2): Unit | undefined {
    const world = this.world;
    const hero = world.hero;
    const reach = world.attackRange(hero);
    let best: Unit | undefined;
    let bestDistance = ATTACK_MOVE_CURSOR_RADIUS;
    for (const candidate of world.units) {
      if (candidate.team === hero.team) continue;
      const distance = Math.hypot(candidate.x - point.x, candidate.y - point.y);
      if (
        distance > bestDistance ||
        (distance === bestDistance && best && best.id < candidate.id) ||
        Math.hypot(candidate.x - hero.x, candidate.y - hero.y) > reach + candidate.radius ||
        (candidate.kind === 'monster' && candidate.monster.phase === 'returning') ||
        !world.targetable(candidate) ||
        !world.visible(candidate, hero.team)
      )
        continue;
      best = candidate;
      bestDistance = distance;
    }
    return best;
  }
  private samePointerOrder(a: Order, b: Order): boolean {
    if (a.type === 'attack' && b.type === 'attack') return a.target === b.target;
    return (
      (a.type === 'move' || a.type === 'attackMove') &&
      b.type === a.type &&
      Math.hypot(a.point.x - b.point.x, a.point.y - b.point.y) < 4
    );
  }
  private refreshHeldOrder(): void {
    const held = this.heldOrder;
    if (!held) return;
    if (this.hud.paused || this.hud.modal || this.world.winner) {
      this.heldOrder = null;
      return;
    }
    if (held.elapsed < 0.12 || !held.inside) return;
    held.elapsed = 0;
    const canvas = this.view.renderer.domElement;
    if (document.elementFromPoint(held.point.x, held.point.y) !== canvas) return;
    this.view.refreshCamera();
    const point = this.view.worldPoint(held.point.x, held.point.y);
    if (!point) return;
    const order = this.pointerOrder(held.attackMove ? 'attackMove' : 'move', point, held.point);
    // Only the newest queued order describes the destination we will execute.
    let current = this.world.hero.order;
    for (let i = this.world.commands.length - 1; i >= 0; i--) {
      const command = this.world.commands[i];
      if (command.type === 'order' && command.unit === this.world.player.id) {
        current = command.order;
        break;
      }
    }
    if (
      this.samePointerOrder(order, current) ||
      ((order.type === 'move' || order.type === 'attackMove') &&
        current.type === 'idle' &&
        Math.hypot(point.x - this.world.hero.x, point.y - this.world.hero.y) < 4)
    )
      return;
    this.submitPointerOrder(order);
  }
  private overCanvas(): boolean {
    return (
      document.elementFromPoint(this.pointer.x, this.pointer.y) === this.view.renderer.domElement
    );
  }
  private commitAimedCast(binding: CastKey<Ability>): void {
    if (this.readOnly || this.hud.paused || this.hud.modal) return;
    const { slot: ability } = binding;
    const point = this.castPoint(ability);
    if (!point) return;
    const hovered = this.overCanvas() ? this.pick() : undefined;
    const target = targetedSpell(this.world, ability)
      ? spellTarget(this.world, ability, hovered)
      : this.world.hero.champion === 'morgana' &&
          ability === 'e' &&
          hovered?.kind === 'champion' &&
          hovered.team === this.world.hero.team &&
          this.world.alive(hovered)
        ? hovered
        : undefined;
    if (targetedSpell(this.world, ability) && !target)
      this.hud.toast(targetInstruction(this.world, ability, this.getSettings(), binding));
    else
      this.world.enqueue({
        type: 'cast',
        unit: this.world.player.id,
        ability,
        point,
        ...(target ? { targetId: target.id } : {}),
      });
  }
  cancelAim(): void {
    this.aiming = null;
    this.pointAim = null;
    this.attackMove = false;
    this.view.setAim(null, null);
    this.updateAttackRange();
    this.view.renderer.domElement.classList.remove('aiming');
  }
  private updateAttackRange(): void {
    this.view.rangeVisible = this.attackMove || this.shiftRangeHeld || this.advancedStatsKey !== null;
  }
  private setAdvancedStatsKey(trigger: CastTrigger | null): void {
    if (!trigger && !this.advancedStatsKey) return;
    this.advancedStatsKey = trigger;
    this.hud.showAdvancedStats(trigger !== null);
    this.updateAttackRange();
  }
  private updateCameraFocus() {
    const target = this.recenterHeld
      ? this.world.hero
      : cameraKeyTarget(this.world, this.cameraKeys.at(-1) ?? '');
    this.view.cameraFocusId = target?.id ?? null;
    if (target) this.cameraDrag = null;
    return target;
  }
  private canDragCamera(): boolean {
    return (
      !this.hud.paused &&
      !this.hud.modal &&
      this.view.canPanCamera &&
      this.view.cameraFocusId === null
    );
  }
  private panRampScale(keyboard: boolean, x: number, y: number, dt: number): number {
    let motion = this.cameraPanMotion;
    if (!motion || motion.keyboard !== keyboard || motion.x !== x || motion.y !== y)
      motion = this.cameraPanMotion = { keyboard, x, y, elapsed: 0 };

    // Average the ramp and steady speed over the frame, including a frame that crosses the cap.
    const elapsed = motion.elapsed;
    const rampTime = Math.min(dt, CAMERA_PAN_RAMP_SECONDS - elapsed);
    motion.elapsed += rampTime;
    const rampSpeed = (elapsed + rampTime / 2) / CAMERA_PAN_RAMP_SECONDS;
    return (rampTime * rampSpeed + (dt - rampTime)) / dt;
  }
  private updateCamera(dt: number): void {
    const cameraTarget = this.updateCameraFocus();
    if (cameraTarget || !this.view.canPanCamera) {
      this.cameraPanMotion = null;
      this.cameraDrag = null;
      if (cameraTarget) this.view.recenter(cameraTarget);
      return;
    }
    const drag = this.cameraDrag;
    if (drag) {
      if (!drag.grab && dt > 0) {
        const x = drag.point.x - drag.anchor.x;
        const y = drag.point.y - drag.anchor.y;
        const distance = Math.hypot(x, y);
        if (distance > CAMERA_DRAG_DEAD_ZONE) {
          const fraction = Math.min(
            1,
            (distance - CAMERA_DRAG_DEAD_ZONE) / (CAMERA_DRAG_FULL_SPEED - CAMERA_DRAG_DEAD_ZONE)
          );
          this.view.pan(
            x / distance,
            y / distance,
            dt,
            fraction * cameraPanScale(this.getSettings().mouseCameraSpeed)
          );
        }
      }
      return;
    }

    const keyboard = this.cameraPanKeys.size > 0;
    const axis = (positive: CameraPanAction, negative: CameraPanAction) =>
      Number(this.cameraPanKeys.has(positive)) - Number(this.cameraPanKeys.has(negative));
    const edge = (pointer: number, size: number) =>
      !this.inside ? 0 : pointer < 16 ? -1 : pointer > size - 16 ? 1 : 0;
    const x = keyboard
      ? axis('cameraRight', 'cameraLeft')
      : edge(this.pointer.x, window.innerWidth);
    const y = keyboard ? axis('cameraDown', 'cameraUp') : edge(this.pointer.y, window.innerHeight);
    if (!x && !y) {
      this.cameraPanMotion = null;
      return;
    }
    if (dt <= 0) return;

    const settings = this.getSettings();
    const speed = cameraPanScale(keyboard ? settings.keyboardCameraSpeed : settings.mouseCameraSpeed);
    if (!settings.smoothCamera) this.cameraPanMotion = null;
    const ramp = settings.smoothCamera ? this.panRampScale(keyboard, x, y, dt) : 1;
    this.view.pan(x, y, dt, speed * ramp);
  }
  update(dt: number): void {
    if (this.pointAim && !this.pointTargetCurrent(this.pointAim.target)) this.cancelAim();
    if (this.hud.paused || this.hud.modal) {
      this.heldOrder = null;
      this.setChampionTargeting(false);
      this.recenterHeld = false;
      this.cameraKeys = [];
      this.cameraPanKeys.clear();
      this.cameraPanMotion = null;
      this.cameraDrag = null;
      this.view.cameraFocusId = null;
      this.shiftRangeHeld = false;
      this.setAdvancedStatsKey(null);
      this.cancelAim();
      return;
    }
    if (this.heldOrder)
      this.heldOrder.elapsed = Math.min(0.12, this.heldOrder.elapsed + Math.max(0, dt));
    this.updateCamera(dt);
    this.refreshHeldOrder();
  }
  private pointerOverCanvas(canvas: HTMLCanvasElement): boolean {
    if (this.hitCache && this.hitCache.x === this.pointer.x && this.hitCache.y === this.pointer.y)
      return this.hitCache.overCanvas;
    const overCanvas = document.elementFromPoint(this.pointer.x, this.pointer.y) === canvas;
    this.hitCache = { x: this.pointer.x, y: this.pointer.y, overCanvas };
    return overCanvas;
  }
  private updateShopkeeper(underPointer: boolean): boolean {
    const available = !this.readOnly && !this.hud.paused && !this.hud.modal && !this.world.winner;
    const hover = underPointer && !this.aiming && !this.pointAim && !this.attackMove;
    return this.view.updateShopkeeper(
      available ? this.world.hero.team : null,
      hover ? this.pointer : null
    );
  }
  updateHover(): void {
    const canvas = this.view.renderer.domElement;
    const overCanvas = this.inside && !this.hud.modal && this.pointerOverCanvas(canvas);
    const target = overCanvas ? this.pick() : undefined;
    this.view.hovered = target?.id ?? null;
    canvas.classList.toggle('enemy-hover', !!target && target.team !== this.world.hero.team);
    canvas.classList.toggle('shopkeeper-hover', this.updateShopkeeper(overCanvas && !target));
  }
  updateHoverAfterRender(): void {
    // Active gestures already refresh against this frame's poses before drawing.
    // Keep ordinary/manual-preview hover behavior without a second ray query.
    if (!this.aiming && !this.pointAim) this.updateHover();
  }
}
