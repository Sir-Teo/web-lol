import { expect, it } from 'vitest';
import {
  REBINDABLE_ACTIONS,
  loadPlayerSettings,
  rebindAction,
  savePlayerSettings,
  sanitizePlayerSettings,
  settingsForChampion,
  spellCastMode,
} from '../src/storage/player-settings';

it('resolves sparse champion profiles over current globals without shadowing another action', () => {
  let serialized = JSON.stringify({
    keybindings: { q: 'z', stop: 'x' },
    castModeOverrides: { e: 'normal' },
    castHeldOnNextInput: true,
    championControls: {
      ashe: {
        keybindings: { w: 'z', item0: 'z', r: 'Escape' },
        castMode: 'quick',
        castModeOverrides: { w: 'quick-indicator', q: 'invalid' },
        castHeldOnNextInput: false,
      },
      unsupported: { keybindings: { w: 'v' } },
    },
  });
  const storage = {
    getItem: () => serialized,
    setItem: (_key: string, value: string) => {
      serialized = value;
    },
  };
  const settings = loadPlayerSettings(storage, false);
  savePlayerSettings(settings, storage);
  const restored = loadPlayerSettings(storage, false);
  expect(restored).toEqual(settings);
  const ashe = settingsForChampion(restored, 'ashe');
  expect(ashe.keybindings).toMatchObject({ q: 'w', w: 'z', stop: 'x', item0: '1', r: 'r' });
  expect(new Set(Object.values(ashe.keybindings)).size).toBe(REBINDABLE_ACTIONS.length);
  expect(spellCastMode(ashe, 'q')).toBe('quick');
  expect(spellCastMode(ashe, 'w')).toBe('quick-indicator');
  expect(spellCastMode(ashe, 'e')).toBe('normal');
  expect(ashe.castHeldOnNextInput).toBe(false);
  const lux = settingsForChampion(restored, 'lux');
  expect(lux.keybindings).toMatchObject({ q: 'z', w: 'w', stop: 'x' });
  expect(spellCastMode(lux, 'q')).toBe('quick-indicator');
  expect(lux.castHeldOnNextInput).toBe(true);
  expect(Object.keys(restored.championControls)).toEqual(['ashe']);
});

it('migrates only distinct legacy spell keys free in every champion profile', () => {
  const settings = sanitizePlayerSettings({
    keybindings: { w: 'z' },
    championControls: { lux: { keybindings: { e: 'v' } } },
    spellCastKeys: [
      { ability: 'w', mode: 'quick', key: 'x' },
      { ability: 'w', mode: 'quick', key: 'm' },
      { ability: 'q', mode: 'normal', key: 'X' },
      { ability: 'w', mode: 'normal', key: 'Z' },
      { ability: 'w', mode: 'normal', key: 'v' },
      { ability: 'w', mode: 'normal', key: '8' },
      { ability: 'w', mode: 'normal', key: 'Escape' },
      { ability: 'item0', mode: 'normal', key: 'm' },
      { ability: 'd', mode: 'unknown', key: 'm' },
      { ability: 'w', mode: 'normal', key: 'C' },
      { ability: 'd', mode: 'quick-indicator', key: 'm' },
    ],
  });
  const expected = [
    { slot: 'w', mode: 'quick', key: 'x' },
    { slot: 'w', mode: 'normal', key: 'c' },
    { slot: 'd', mode: 'quick-indicator', key: 'm' },
  ];
  expect(settingsForChampion(settings, 'lux').dedicatedCastKeys).toEqual(expected);
  expect(sanitizePlayerSettings(JSON.parse(JSON.stringify(settings))).dedicatedCastKeys).toEqual(
    expected
  );
});

it('enforces a shared key space for dedicated spells, standard items, and trinket', () => {
  const settings = sanitizePlayerSettings({
    spellCastKeys: [{ ability: 'q', mode: 'normal', key: 'z' }],
    dedicatedCastKeys: [
      { slot: 'item0', mode: 'normal', key: 'Z' },
      { slot: 'q', mode: 'quick', key: 'z' },
      { slot: 'trinket', mode: 'quick', key: '4' },
      { slot: 'trinket', mode: 'quick', key: '8' },
      { slot: 'item6', mode: 'quick', key: 'x' },
      { slot: 'trinket', mode: 'quick', key: 'x' },
    ],
  });
  expect(settings.dedicatedCastKeys).toEqual([
    { slot: 'item0', mode: 'normal', key: 'z' },
    { slot: 'trinket', mode: 'quick', key: 'x' },
  ]);
});

it('preserves older keybindings and lets camera bindings swap with other actions', () => {
  const legacy = sanitizePlayerSettings({ keybindings: { w: 'z' } });
  const swap = rebindAction(legacy.keybindings, 'cameraRight', 'z');
  expect(swap?.swappedWith).toBe('w');
  const restored = sanitizePlayerSettings({
    keybindings: swap?.keybindings,
    dedicatedCastKeys: [
      { slot: 'q', mode: 'quick', key: 'ArrowRight' },
      { slot: 'q', mode: 'normal', key: 'z' },
    ],
  });
  expect(restored.keybindings).toMatchObject({
    w: 'arrowright',
    cameraRight: 'z',
    cameraUp: 'arrowup',
  });
  expect(restored.dedicatedCastKeys).toEqual([]);
});

it('keeps the initial camera mode global and rejects unsupported saved values', () => {
  const settings = sanitizePlayerSettings({
    defaultCameraMode: 'locked',
    championControls: { lux: { castMode: 'quick', defaultCameraMode: 'free' } },
  });
  expect(settingsForChampion(settings, 'lux').defaultCameraMode).toBe('locked');
  expect(sanitizePlayerSettings({ defaultCameraMode: 'semi-locked' }).defaultCameraMode).toBe(
    'free'
  );
});

it('keeps revive recentering global and disabled in older or malformed settings', () => {
  const legacy = { championControls: { lux: { castMode: 'quick', moveCameraOnRevive: true } } };
  expect(settingsForChampion(sanitizePlayerSettings(legacy), 'lux').moveCameraOnRevive).toBe(false);
  expect(sanitizePlayerSettings({ moveCameraOnRevive: 'true' }).moveCameraOnRevive).toBe(false);
  const settings = sanitizePlayerSettings({ ...legacy, moveCameraOnRevive: true });
  expect(settingsForChampion(settings, 'lux').moveCameraOnRevive).toBe(true);
});

it('sanitizes independent camera speeds without applying champion overrides', () => {
  const settings = sanitizePlayerSettings({
    mouseCameraSpeed: 80.4,
    keyboardCameraSpeed: -1,
    championControls: { lux: { castMode: 'quick', mouseCameraSpeed: 10 } },
  });
  expect(settingsForChampion(settings, 'lux')).toMatchObject({
    mouseCameraSpeed: 80,
    keyboardCameraSpeed: 0,
  });
  expect(
    sanitizePlayerSettings({ mouseCameraSpeed: Infinity, keyboardCameraSpeed: 105 })
  ).toMatchObject({
    mouseCameraSpeed: 50,
    keyboardCameraSpeed: 100,
  });
});

it('keeps smooth camera opt-in and global', () => {
  const legacy = { championControls: { lux: { castMode: 'quick', smoothCamera: true } } };
  expect(settingsForChampion(sanitizePlayerSettings(legacy), 'lux').smoothCamera).toBe(false);
  expect(sanitizePlayerSettings({ smoothCamera: 'true' }).smoothCamera).toBe(false);
  const settings = sanitizePlayerSettings({ ...legacy, smoothCamera: true });
  expect(settingsForChampion(settings, 'lux').smoothCamera).toBe(true);
});

it('keeps middle mouse drag scroll opt-in and global', () => {
  const legacy = { championControls: { lux: { castMode: 'quick', mouseButtonDragScroll: true } } };
  expect(settingsForChampion(sanitizePlayerSettings(legacy), 'lux').mouseButtonDragScroll).toBe(
    false
  );
  expect(sanitizePlayerSettings({ mouseButtonDragScroll: 'true' }).mouseButtonDragScroll).toBe(
    false
  );
  const settings = sanitizePlayerSettings({ ...legacy, mouseButtonDragScroll: true });
  expect(settingsForChampion(settings, 'lux').mouseButtonDragScroll).toBe(true);
});

it('keeps camera lock framing global and separate from startup lock', () => {
  const settings = sanitizePlayerSettings({
    defaultCameraMode: 'free',
    cameraLockMode: 'per-side',
    championControls: { lux: { castMode: 'quick', cameraLockMode: 'semi-locked' } },
  });
  expect(settingsForChampion(settings, 'lux').cameraLockMode).toBe('per-side');
  expect(settingsForChampion(settings, 'lux').defaultCameraMode).toBe('free');
  expect(sanitizePlayerSettings({ cameraLockMode: 'locked' }).cameraLockMode).toBe('fixed');
  expect(sanitizePlayerSettings({ cameraLockMode: 'semi-locked' }).cameraLockMode).toBe(
    'semi-locked'
  );
});

it('preserves the global HUD spell click preference across storage and champion profiles', () => {
  let serialized = JSON.stringify({
    disableHudSpellClick: 'true',
    championControls: { lux: { castMode: 'quick', disableHudSpellClick: true } },
  });
  const storage = {
    getItem: () => serialized,
    setItem: (_key: string, value: string) => {
      serialized = value;
    },
  };
  const settings = loadPlayerSettings(storage, false);
  expect(settingsForChampion(settings, 'lux').disableHudSpellClick).toBe(false);
  savePlayerSettings({ ...settings, disableHudSpellClick: true }, storage);
  expect(settingsForChampion(loadPlayerSettings(storage, false), 'lux').disableHudSpellClick).toBe(
    true
  );
});

it('keeps target frame on attack off for legacy settings and global when enabled', () => {
  const legacy = {
    championControls: { lux: { castMode: 'quick', showTargetFrameOnAttack: true } },
  };
  expect(settingsForChampion(sanitizePlayerSettings(legacy), 'lux').showTargetFrameOnAttack).toBe(
    false
  );
  expect(sanitizePlayerSettings({ showTargetFrameOnAttack: 'true' }).showTargetFrameOnAttack).toBe(
    false
  );
  const settings = sanitizePlayerSettings({ ...legacy, showTargetFrameOnAttack: true });
  expect(settingsForChampion(settings, 'lux').showTargetFrameOnAttack).toBe(true);
});

it('keeps the cooldown format global and falls back to seconds for older or invalid settings', () => {
  const legacy = {
    championControls: { lux: { castMode: 'quick', abilityCooldownDisplay: 'none' } },
  };
  expect(settingsForChampion(sanitizePlayerSettings(legacy), 'lux').abilityCooldownDisplay).toBe(
    'seconds'
  );
  expect(
    sanitizePlayerSettings({ abilityCooldownDisplay: 'radial-only' }).abilityCooldownDisplay
  ).toBe('seconds');
  const settings = sanitizePlayerSettings({ ...legacy, abilityCooldownDisplay: 'minutes-seconds' });
  expect(settingsForChampion(settings, 'lux').abilityCooldownDisplay).toBe('minutes-seconds');
});

it('preserves the global health bar choice without letting champion profiles hide it', () => {
  const legacy = { championControls: { lux: { castMode: 'quick', showHealthBars: false } } };
  expect(settingsForChampion(sanitizePlayerSettings(legacy), 'lux').showHealthBars).toBe(true);
  expect(sanitizePlayerSettings({ showHealthBars: 'false' }).showHealthBars).toBe(true);
  const settings = sanitizePlayerSettings({ ...legacy, showHealthBars: false });
  expect(settingsForChampion(settings, 'ashe').showHealthBars).toBe(false);
});

it('keeps the minimap on the right for older settings and uses one side across champions', () => {
  const legacy = { championControls: { lux: { castMode: 'quick', showMinimapOnLeft: true } } };
  expect(settingsForChampion(sanitizePlayerSettings(legacy), 'lux').showMinimapOnLeft).toBe(false);
  expect(sanitizePlayerSettings({ showMinimapOnLeft: 'true' }).showMinimapOnLeft).toBe(false);
  const settings = sanitizePlayerSettings({ ...legacy, showMinimapOnLeft: true });
  expect(settingsForChampion(settings, 'ashe').showMinimapOnLeft).toBe(true);
});

it('keeps champion control labels on for older settings and independent of health bars', () => {
  const legacy = {
    showHealthBars: false,
    championControls: { lux: { castMode: 'quick', showLossOfControlUi: false } },
  };
  expect(settingsForChampion(sanitizePlayerSettings(legacy), 'lux').showLossOfControlUi).toBe(true);
  expect(sanitizePlayerSettings({ showLossOfControlUi: 'false' }).showLossOfControlUi).toBe(true);
  const settings = sanitizePlayerSettings({ showLossOfControlUi: false });
  expect(settingsForChampion(settings, 'ashe')).toMatchObject({
    showHealthBars: true,
    showLossOfControlUi: false,
  });
});

it('keeps HUD animations enabled for older settings and separate from reduced motion', () => {
  const legacy = {
    reducedMotion: true,
    championControls: { lux: { castMode: 'quick', hudAnimations: false } },
  };
  expect(settingsForChampion(sanitizePlayerSettings(legacy), 'lux')).toMatchObject({
    hudAnimations: true,
    reducedMotion: true,
  });
  expect(sanitizePlayerSettings({ hudAnimations: 'false' }).hudAnimations).toBe(true);
  expect(sanitizePlayerSettings({ hudAnimations: false, reducedMotion: false })).toMatchObject({
    hudAnimations: false,
    reducedMotion: false,
  });
});

it('keeps scoreboard mirroring disabled for older settings and global when enabled', () => {
  const legacy = { championControls: { lux: { castMode: 'quick', mirrorScoreboardLayout: true } } };
  expect(settingsForChampion(sanitizePlayerSettings(legacy), 'lux').mirrorScoreboardLayout).toBe(false);
  expect(sanitizePlayerSettings({ mirrorScoreboardLayout: 'true' }).mirrorScoreboardLayout).toBe(false);
  const settings = sanitizePlayerSettings({ ...legacy, mirrorScoreboardLayout: true });
  expect(settingsForChampion(settings, 'ashe').mirrorScoreboardLayout).toBe(true);
});

it('keeps damage flashes enabled for older settings and separate from HUD animations', () => {
  const legacy = { hudAnimations: false, championControls: { lux: { screenFlashOnDamage: false } } };
  expect(settingsForChampion(sanitizePlayerSettings(legacy), 'lux')).toMatchObject({
    hudAnimations: false,
    screenFlashOnDamage: true,
  });
  expect(sanitizePlayerSettings({ screenFlashOnDamage: 'false' }).screenFlashOnDamage).toBe(true);
  const settings = sanitizePlayerSettings({ screenFlashOnDamage: false });
  expect(settingsForChampion(settings, 'ashe')).toMatchObject({
    hudAnimations: true,
    screenFlashOnDamage: false,
  });
});

it('keeps the immobilization flash separate from damage flashes and overhead control labels', () => {
  const legacy = { screenFlashOnDamage: false, showLossOfControlUi: false };
  expect(sanitizePlayerSettings(legacy).screenFlashOnLossOfControl).toBe(true);
  expect(sanitizePlayerSettings({ screenFlashOnLossOfControl: 'false' }).screenFlashOnLossOfControl)
    .toBe(true);
  const settings = sanitizePlayerSettings({ screenFlashOnLossOfControl: false });
  expect(settingsForChampion(settings, 'lux')).toMatchObject({
    screenFlashOnDamage: true,
    showLossOfControlUi: true,
    screenFlashOnLossOfControl: false,
  });
});

it('preserves a global nameplate mode independently of health bars and control labels', () => {
  const legacy = { nameplateMode: 'invalid', championControls: { lux: { nameplateMode: 'none' } } };
  expect(settingsForChampion(sanitizePlayerSettings(legacy), 'lux').nameplateMode).toBe('champion');
  const settings = sanitizePlayerSettings({ nameplateMode: 'none', showLossOfControlUi: false });
  expect(settingsForChampion(settings, 'ashe')).toMatchObject({
    nameplateMode: 'none',
    showHealthBars: true,
    showLossOfControlUi: false,
  });
  expect(sanitizePlayerSettings({ nameplateMode: 'summoner' }).nameplateMode).toBe('summoner');
});

it('retains the visible frame-rate readout for older settings and honors a global opt-out', () => {
  expect(sanitizePlayerSettings({ showFpsDisplay: 'false' }).showFpsDisplay).toBe(true);
  const settings = sanitizePlayerSettings({ showFpsDisplay: false });
  expect(settingsForChampion(settings, 'ashe').showFpsDisplay).toBe(false);
});

it('keeps camp visibility and text preference independent across champion profiles', () => {
  const legacy = { showNeutralCamps: 'false', enableAllCampTimers: 'true' };
  expect(sanitizePlayerSettings(legacy)).toMatchObject({
    showNeutralCamps: true,
    enableAllCampTimers: false,
  });
  const settings = sanitizePlayerSettings({
    showNeutralCamps: false,
    enableAllCampTimers: true,
    championControls: { lux: { castMode: 'quick', showNeutralCamps: true } },
  });
  expect(settingsForChampion(settings, 'lux')).toMatchObject({
    showNeutralCamps: false,
    enableAllCampTimers: true,
  });
});

it('keeps team-frame placement global and independent of the minimap side', () => {
  const legacy = { championControls: { lux: { castMode: 'quick', showTeamFramesOnLeft: true } } };
  expect(settingsForChampion(sanitizePlayerSettings(legacy), 'lux').showTeamFramesOnLeft).toBe(false);
  expect(sanitizePlayerSettings({ showTeamFramesOnLeft: 'true' }).showTeamFramesOnLeft).toBe(false);
  const settings = sanitizePlayerSettings({ ...legacy, showTeamFramesOnLeft: true });
  expect(settingsForChampion(settings, 'ashe')).toMatchObject({
    showMinimapOnLeft: false,
    showTeamFramesOnLeft: true,
  });
});

it('keeps the attack range guide for older settings and applies the opt-out globally', () => {
  const legacy = { championControls: { lux: { castMode: 'quick', showAttackRange: false } } };
  expect(settingsForChampion(sanitizePlayerSettings(legacy), 'lux').showAttackRange).toBe(true);
  expect(sanitizePlayerSettings({ showAttackRange: 'false' }).showAttackRange).toBe(true);
  const settings = sanitizePlayerSettings({ ...legacy, showAttackRange: false });
  expect(settingsForChampion(settings, 'ashe').showAttackRange).toBe(false);
  expect(settingsForChampion(settings, 'lux').showAttackRange).toBe(false);
});

it('keeps directional missile guides for older settings and applies the opt-out globally', () => {
  const legacy = { championControls: { lux: { castMode: 'quick', lineMissileDisplay: false } } };
  expect(settingsForChampion(sanitizePlayerSettings(legacy), 'lux').lineMissileDisplay).toBe(true);
  expect(sanitizePlayerSettings({ lineMissileDisplay: 'false' }).lineMissileDisplay).toBe(true);
  const settings = sanitizePlayerSettings({ ...legacy, lineMissileDisplay: false });
  expect(settingsForChampion(settings, 'ashe').lineMissileDisplay).toBe(false);
});

it('keeps spell recommendations on for older settings and lets all champions share the opt-out', () => {
  const legacy = {
    championControls: { lux: { castMode: 'quick', showSpellRecommendation: false } },
  };
  expect(settingsForChampion(sanitizePlayerSettings(legacy), 'lux').showSpellRecommendation).toBe(
    true
  );
  expect(sanitizePlayerSettings({ showSpellRecommendation: 'false' }).showSpellRecommendation).toBe(
    true
  );
  const settings = sanitizePlayerSettings({ ...legacy, showSpellRecommendation: false });
  expect(settingsForChampion(settings, 'ashe').showSpellRecommendation).toBe(false);
});
