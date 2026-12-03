import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { EPIC_OBJECTIVE_TIMING as timing } from '../src/content/epic-objectives';
import { createRift } from '../src/content/rift';
import { TICK_RATE } from '../src/content/rules';
import {
  MatchReplayPlayer,
  MatchReplayRecorder,
  parseMatchReplayLog,
} from '../src/replay/match-replay';
import { createLaneMatch } from '../src/simulation/lane-match';
import { NavGrid } from '../src/simulation/navgrid';
import { World } from '../src/simulation/world';
import { topPitCountdown } from '../src/ui/minimap-camp-timers';

const bytes = readFileSync('public/assets/maps/rift-nav.bin');
const rift = {
  ...createRift(
    new NavGrid(
      JSON.parse(readFileSync('public/assets/maps/rift-nav.json', 'utf8')),
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
    ),
    JSON.parse(readFileSync('public/assets/maps/rift-layout.json', 'utf8'))
  ),
  publicRift: true as const,
};
const ready = 8 * 60 * TICK_RATE;
const emergence = ready - timing.topPitEmergenceTicks;
const previousRuleset = '4eb97df72af49f24bab70c831c683b74499a331155093d44fce6e37a4bd459e1';

function match(champion: 'garen' | 'ashe' = 'garen') {
  const world = createLaneMatch(rift, champion);
  world.nextWaveTick = 1_000_000_000;
  for (const unit of world.units) unit.ai = false;
  return world;
}

function advanceTo(world: World, tick: number) {
  world.tick = tick - 1;
  world.step();
}

test('one wave of three emerges at 8:00 and a hidden clear cannot advance the top-pit rotation', () => {
  const w = match();
  const { voidgrubs, herald } = w.riftObjectives!;
  advanceTo(w, 6 * 60 * TICK_RATE);
  expect(voidgrubs.unitIds).toEqual([]);
  expect(topPitCountdown(w)).toMatchObject({ objective: 'Voidgrubs', readyTick: ready });
  advanceTo(w, emergence - 1);
  expect(voidgrubs.unitIds).toEqual([]);
  w.step();
  expect(voidgrubs.unitIds).toHaveLength(3);
  const grubs = voidgrubs.unitIds.map((id) => w.unit(id)!);
  expect(grubs.every((grub) => !w.vulnerable(grub))).toBe(true);
  w.step(timing.topPitEmergenceTicks - 1);
  expect(topPitCountdown(w)?.readyTick).toBe(ready);
  w.step();
  expect(topPitCountdown(w)).toBeNull();
  const enemy = w.units.find((unit) => unit.kind === 'champion' && unit.team === 'red')!;
  for (const grub of grubs) {
    expect(w.vulnerable(grub)).toBe(true);
    expect(w.visible(grub, w.hero.team)).toBe(false);
    w.damage(enemy, grub, 99_999, 'true', 'ability');
  }
  expect(voidgrubs.stacks).toEqual({ blue: 0, red: 3 });
  expect(voidgrubs.nextReadyTick).toBeNull();
  advanceTo(w, 12 * 60 * TICK_RATE);
  expect(voidgrubs.unitIds).toEqual([]);
  expect(voidgrubs.spawnsCompleted).toBe(1);
  advanceTo(w, 885 * TICK_RATE - 1);
  expect(topPitCountdown(w)).toBeNull();
  w.step();
  expect(topPitCountdown(w)).toMatchObject({
    objective: 'Rift Herald',
    readyTick: 15 * 60 * TICK_RATE,
  });
  advanceTo(w, timing.heraldFirstReadyTick - timing.topPitEmergenceTicks);
  w.step(timing.topPitEmergenceTicks - 1);
  expect(topPitCountdown(w)?.objective).toBe('Rift Herald');
  w.step();
  expect(topPitCountdown(w)).toBeNull();
  const heraldUnit = w.unit(herald.unitId!)!;
  expect(w.visible(heraldUnit, w.hero.team)).toBe(false);
  w.damage(enemy, heraldUnit, 99_999, 'true', 'ability');
  expect(herald.clearedTick).toBe(w.tick);
  advanceTo(w, 1185 * TICK_RATE - 1);
  expect(topPitCountdown(w)).toBeNull();
  w.step();
  expect(topPitCountdown(w)).toMatchObject({
    objective: 'Baron Nashor',
    readyTick: 20 * 60 * TICK_RATE,
  });
});

test.each([
  ['voidgrub', ready, 885 * TICK_RATE],
  ['riftherald', 15 * 60 * TICK_RATE, 1185 * TICK_RATE],
] as const)(
  '%s despawns at its deadline or the hard combat grace cutoff',
  (species, ready, end) => {
    for (const engaged of [false, true]) {
      const w = match();
      advanceTo(w, ready - timing.topPitEmergenceTicks);
      w.step(timing.topPitEmergenceTicks);
      const monster = w.units.find((u) => u.kind === 'monster' && u.monster.species === species)!;
      if (engaged) {
        Object.assign(w.hero, monster.monster!.home);
        w.damage(w.hero, monster, 1, 'true', 'ability');
        expect(monster.monster!.phase).toBe('engaged');
      }
      advanceTo(w, end - 1);
      expect(w.alive(monster)).toBe(true);
      w.step();
      if (engaged) {
        expect(w.alive(monster)).toBe(true);
        advanceTo(w, end + 10 * TICK_RATE - 1);
        expect(w.alive(monster)).toBe(true);
        w.step();
      }
      expect(w.alive(monster)).toBe(false);
      expect(w.riftObjectives!.voidgrubs.stacks.blue).toBe(0);
      expect(w.riftObjectives!.herald.clearedTick).toBeNull();
    }
  }
);

test.each([
  ['garen', 12, 16],
  ['ashe', 6, 8],
] as const)(
  '%s keeps burn ticks on refresh and earns one siege mite at three stacks',
  (champion, two, three) => {
    const w = match(champion);
    const grubs = w.riftObjectives!.voidgrubs;
    advanceTo(w, emergence);
    w.step(timing.topPitEmergenceTicks);
    const [first, second, third] = grubs.unitIds.map((id) => w.unit(id)!);
    for (const grub of [first, second]) w.damage(w.hero, grub, 99_999, 'true', 'ability');
    const turret = w.units.find(
      (u) => u.kind === 'turret' && u.team === 'red' && u.structure?.role === 'outer-turret'
    )!;
    const mites = () => w.units.filter((u) => u.summonedObjective === 'voidmite');
    w.damage(w.hero, turret, 1, 'true', 'proc');
    expect(turret.voidTouchBurn).toBeUndefined();
    w.damage(w.hero, turret, 1, 'true', 'ability');
    expect(mites()).toHaveLength(0);
    let hp = turret.hp;
    const halfSecond = TICK_RATE / 2;
    w.step(halfSecond);
    expect(turret.hp).toBeCloseTo(hp - two);
    w.damage(w.hero, third, 99_999, 'true', 'ability');
    w.damage(w.hero, turret, 1, 'true', 'direct');
    expect(mites()).toHaveLength(1);
    expect(mites()[0].maxHp).toBe(rift.unitStats!.melee!.blue!.maxHp);
    const cooldown = w.tick + 15 * TICK_RATE;
    expect(grubs.miteCooldowns?.[w.hero.id]).toBe(cooldown);
    mites()[0].ai = false;
    mites()[0].order = { type: 'idle' };
    w.step(halfSecond - 1);
    w.damage(w.hero, turret, 1, 'true', 'direct');
    hp = turret.hp;
    w.step();
    expect(turret.hp).toBeCloseTo(hp - three);
    expect(mites()).toHaveLength(1);
    w.step(4 * TICK_RATE);
    expect(turret.hp).toBeCloseTo(hp - 8 * three);
    expect(turret.voidTouchBurn).toBeUndefined();
    advanceTo(w, cooldown - 1);
    w.damage(w.hero, turret, 1, 'true', 'direct');
    expect(mites()).toHaveLength(1);
    w.step();
    w.damage(w.hero, turret, 1, 'true', 'direct');
    expect(mites()).toHaveLength(2);
  }
);

test('schema 192 migrates the pending first spawn without losing witnessed camp deadlines', () => {
  const w = match();
  w.step(80 * TICK_RATE);
  const camp = w.jungleCamps.find((entry) => entry.id === 'order-gromp')!;
  const gromp = w.unit(camp.unitIds[0]!)!;
  Object.assign(w.hero, gromp.monster!.home);
  w.damage(w.hero, gromp, 99_999, 'true', 'ability');
  expect(camp.knownRespawnTicks.blue).toBe(camp.nextSpawnTick);
  expect(camp.nextSpawnTick!).toBeGreaterThan(w.tick);
  const legacy = JSON.parse(w.snapshot());
  legacy.version = 192;
  legacy.ruleset = previousRuleset;
  legacy.riftObjectives.voidgrubs.nextReadyTick = 6 * 60 * TICK_RATE;
  const copy = World.fromSnapshot(JSON.stringify(legacy), rift);
  expect(copy.jungleCamps.find((entry) => entry.id === camp.id)?.knownRespawnTicks).toEqual(
    camp.knownRespawnTicks
  );
  expect(topPitCountdown(copy)?.readyTick).toBe(ready);
  expect(World.fromSnapshot(copy.snapshot(), rift).snapshot()).toBe(copy.snapshot());
  legacy.ruleset = '0'.repeat(64);
  expect(() => World.fromSnapshot(JSON.stringify(legacy), rift)).toThrow(/game version/);
});

test('schema 192 cancels queued second waves but keeps living groups, earned stacks and burns', () => {
  const w = match();
  advanceTo(w, emergence);
  w.step(timing.topPitEmergenceTicks);
  const saved = JSON.parse(w.snapshot());
  saved.version = 192;
  saved.ruleset = previousRuleset;
  const live = World.fromSnapshot(JSON.stringify(saved), rift);
  expect(live.riftObjectives!.voidgrubs.unitIds).toEqual(w.riftObjectives!.voidgrubs.unitIds);
  expect(live.riftObjectives!.voidgrubs.nextReadyTick).toBeNull();

  for (const id of w.riftObjectives!.voidgrubs.unitIds)
    w.damage(w.hero, w.unit(id)!, 99_999, 'true', 'ability');
  const legacy = JSON.parse(w.snapshot());
  legacy.version = 192;
  legacy.ruleset = previousRuleset;
  legacy.riftObjectives.voidgrubs.nextReadyTick = w.tick + 4 * 60 * TICK_RATE;
  legacy.riftObjectives.voidgrubs.stacks.blue = 3;
  const queued = World.fromSnapshot(JSON.stringify(legacy), rift);
  advanceTo(queued, legacy.riftObjectives.voidgrubs.nextReadyTick);
  expect(queued.riftObjectives!.voidgrubs).toMatchObject({
    unitIds: [],
    spawnsCompleted: 1,
    nextReadyTick: null,
    stacks: { blue: 3, red: 0 },
  });

  const turret = legacy.units.find(
    (u: { kind: string; team: string }) => u.kind === 'turret' && u.team === 'red'
  );
  const burn = {
    sourceId: w.hero.id,
    dps: 20,
    nextTick: w.tick + TICK_RATE,
    endTick: w.tick + 4 * TICK_RATE,
  };
  turret.voidTouchBurn = burn;
  legacy.riftObjectives.voidgrubs.spawnsCompleted = 2;
  legacy.riftObjectives.voidgrubs.nextReadyTick = null;
  legacy.riftObjectives.voidgrubs.stacks.blue = 5;
  const finished = World.fromSnapshot(JSON.stringify(legacy), rift);
  expect(finished.riftObjectives!.voidgrubs.stacks.blue).toBe(5);
  expect(finished.unit(turret.id)?.voidTouchBurn).toEqual(burn);
});

test('current replay seeks reconstruct the emergence countdown and reject schema 192 logs', async () => {
  const w = match();
  advanceTo(w, emergence - 1);
  const recorder = new MatchReplayRecorder(w, 1);
  recorder.step(timing.topPitEmergenceTicks + 1);
  const log = await recorder.exportLog();
  const player = new MatchReplayPlayer(log, rift, 1);
  player.seek(ready);
  await player.flushVerifications();
  expect(player.divergenceError).toBeNull();
  expect(player.world.snapshot()).toBe(w.snapshot());
  expect(topPitCountdown(player.world)).toBeNull();
  player.seek(emergence);
  expect(topPitCountdown(player.world)?.readyTick).toBe(ready);
  expect(player.world.riftObjectives!.voidgrubs.unitIds).toHaveLength(3);
  await expect(
    parseMatchReplayLog(JSON.stringify({ ...log, version: 192, ruleset: previousRuleset }), rift)
  ).rejects.toThrow('different game version');
});
