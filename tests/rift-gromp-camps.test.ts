import { expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { createRift } from '../src/content/rift';
import { NavGrid } from '../src/simulation/navgrid';
import { createLaneMatch } from '../src/simulation/lane-match';
import { World } from '../src/simulation/world';
import { PRACTICE_FIXTURE } from '../src/content/practice-fixture';
import {
  RIFT_GROMP_CAMPS,
  GROMP_FIRST_SPAWN_TICK,
  GROMP_RESPAWN_TICKS,
} from '../src/content/rift-gromp-camps';
import { GROMP_POLICY, GROMP_SPAWN_LEADUP_TICKS } from '../src/content/gromp';
import { RIFT_CAMPS } from '../src/content/rift-camps';
import { TICK_RATE } from '../src/content/rules';
import { minimapCampMarkers } from '../src/ui/minimap-camp-timers';
import { equipSummoners } from '../src/simulation/smite';
import { MatchReplayPlayer, MatchReplayRecorder } from '../src/replay/match-replay';

const bytes = readFileSync('public/assets/maps/rift-nav.bin');
const rift = createRift(
  new NavGrid(
    JSON.parse(readFileSync('public/assets/maps/rift-nav.json', 'utf8')),
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
  ),
  JSON.parse(readFileSync('public/assets/maps/rift-layout.json', 'utf8'))
);

function match() {
  const world = createLaneMatch(rift);
  world.nextWaveTick = 1_000_000_000;
  for (const u of world.units) u.ai = false;
  return world;
}
function spawned() {
  const world = match();
  world.tick = GROMP_FIRST_SPAWN_TICK - 1;
  world.step();
  return world;
}

test('both Gromps emerge before their ready deadline at distinct source locators', () => {
  const world = match();
  world.tick = GROMP_FIRST_SPAWN_TICK - GROMP_SPAWN_LEADUP_TICKS - 2;
  world.step();
  expect(world.units.some((u) => u.kind === 'monster' && u.monster.species === 'gromp')).toBe(
    false
  );
  world.step();
  expect(
    world.units.filter((u) => u.kind === 'monster' && u.monster.species === 'gromp')
  ).toHaveLength(2);
  expect(
    world.jungleCamps
      .filter((c) => c.id.endsWith('gromp'))
      .every((c) => world.unit(c.unitIds[0]!)?.monster?.phase === 'spawning')
  ).toBe(true);
  world.step(GROMP_SPAWN_LEADUP_TICKS);
  for (const [i, camp] of world.jungleCamps.filter((c) => c.id.endsWith('gromp')).entries()) {
    const unit = world.unit(camp.unitIds[0]!)!;
    const definition = RIFT_GROMP_CAMPS[i];
    expect(unit).toMatchObject({
      kind: 'monster',
      team: 'neutral',
      ...definition.point,
      monster: { home: definition.point, phase: 'idle', targetId: null },
    });
    expect(camp.nextSpawnTick).toBeNull();
    expect(unit.facing).toBe(
      Math.atan2(definition.facingPoint.x - unit.x, definition.facingPoint.y - unit.y)
    );
    expect(rift.reachable(unit, 40)).toEqual(definition.point);
    expect(world.visible(unit, 'blue')).toBe(false);
    expect(world.visible(unit, 'red')).toBe(false);
  }
  world.step(10);
  expect(
    world.units.filter((u) => u.kind === 'monster' && u.monster.species === 'gromp')
  ).toHaveLength(2);
});

test('a clear schedules only its own camp from the death tick, surviving corpse removal', () => {
  const world = spawned(),
    camp = world.jungleCamps[0],
    other = world.jungleCamps[1];
  const corpse = world.unit(camp.unitIds[0]!)!,
    untouched = other.unitIds[0];
  world.damage(world.hero, corpse, 99999, 'true');
  const deadline = world.tick + GROMP_RESPAWN_TICKS;
  expect(camp).toMatchObject({ unitIds: [null], nextSpawnTick: deadline });
  expect(other).toMatchObject({ unitIds: [untouched], nextSpawnTick: null });
  const gold = world.player.gold;
  world.damage(world.hero, corpse, 99999, 'true');
  expect(world.player.gold).toBe(gold);
  expect(camp.nextSpawnTick).toBe(deadline);
  world.step(GROMP_POLICY.corpseLifetimeTicks + 1);
  expect(world.unit(corpse.id)).toBeUndefined();
  const restored = World.fromSnapshot(world.snapshot(), rift);
  world.tick = restored.tick = deadline - 2;
  world.step();
  restored.step();
  expect(world.unit(camp.unitIds[0]!)?.monster?.phase).toBe('spawning');
  expect(world.vulnerable(world.unit(camp.unitIds[0]!)!)).toBe(false);
  world.step();
  restored.step();
  const fresh = world.unit(camp.unitIds[0]!)!;
  expect(fresh.id).not.toBe(corpse.id);
  expect(fresh).toMatchObject({
    hp: fresh.maxHp,
    monster: { home: RIFT_GROMP_CAMPS[0].point, phase: 'idle' },
  });
  expect(other.unitIds[0]).toBe(untouched);
  expect(restored.snapshot()).toBe(world.snapshot());
});

test.each([
  ['chaos-gromp', 10],
  ['chaos-blue', 60],
] as const)('minimap learns an unseen %s respawn only from late team sight', (id, seconds) => {
  const world = match();
  const def = RIFT_CAMPS.find((entry) => entry.id === id)!;
  const camp = world.jungleCamps.find((entry) => entry.id === id)!;
  const marker = (w = world) =>
    minimapCampMarkers(w).find(({ point }) => point === def.point)?.seconds;
  const away = { x: world.hero.x, y: world.hero.y };
  expect(marker()).toBe(Math.ceil(def.firstReadyTick / TICK_RATE));

  world.tick = def.firstReadyTick - 1;
  world.step();
  const monster = world.unit(camp.unitIds[0]!)!;
  expect(world.pointVisible(def.point)).toBe(false);
  world.damage(monster, monster, monster.hp, 'true', 'cleanup');
  const respawn = camp.nextSpawnTick!;
  expect(respawn).toBeGreaterThan(world.tick);
  expect(marker()).toBeNull();

  world.tick = respawn - seconds * TICK_RATE - 2;
  Object.assign(world.hero, def.point);
  expect(world.pointVisible(def.point)).toBe(true);
  world.step();
  expect(marker()).toBeNull();
  world.step();
  expect(world.tick).toBe(respawn - seconds * TICK_RATE);
  expect(marker()).toBe(seconds);
  Object.assign(world.hero, away);
  world.step(TICK_RATE);
  expect(marker()).toBe(seconds - 1);
  expect(marker(World.fromSnapshot(world.snapshot(), rift))).toBe(seconds - 1);

  world.tick = respawn - 2;
  world.step();
  expect(camp.nextSpawnTick).toBeNull();
  expect(marker()).toBe(1);
  expect(marker(World.fromSnapshot(world.snapshot(), rift))).toBe(1);
  world.step();
  expect(marker()).toBeNull();
  expect(camp.knownRespawnTicks).toEqual({ blue: null, red: null });
});

test('only the team witnessing the final kill learns immediately, independent of the killer', () => {
  const world = spawned();
  const camp = world.jungleCamps.find((entry) => entry.id === 'chaos-gromp')!;
  const gromp = world.unit(camp.unitIds[0]!)!;
  const enemy = world.units.find((unit) => unit.kind === 'champion' && unit.team === 'red')!;
  Object.assign(enemy, gromp.monster!.home);
  expect(world.visible(gromp, 'blue')).toBe(false);
  expect(world.visible(gromp, 'red')).toBe(true);

  world.damage(world.hero, gromp, 99999, 'true');
  const respawn = world.tick + GROMP_RESPAWN_TICKS;
  expect(camp.knownRespawnTicks).toEqual({ blue: null, red: respawn });
  Object.assign(enemy, rift.spawns.red);
  Object.assign(world.hero, gromp.monster!.home);
  world.step(GROMP_POLICY.corpseLifetimeTicks + 1);
  const saved = world.snapshot();
  const restored = World.fromSnapshot(saved, rift);
  expect(restored.snapshot()).toBe(saved);
  expect(restored.jungleCamps.find((entry) => entry.id === camp.id)?.knownRespawnTicks).toEqual({
    blue: null,
    red: respawn,
  });

  const invalid = JSON.parse(saved);
  invalid.jungleCamps.find((entry: { id: string }) => entry.id === camp.id).knownRespawnTicks.red++;
  expect(() => World.fromSnapshot(JSON.stringify(invalid), rift)).toThrow(/observed respawn/);
});

test('schema-191 migration does not grant knowledge from a hidden camp deadline', () => {
  const world = spawned();
  const camp = world.jungleCamps[1];
  const gromp = world.unit(camp.unitIds[0]!)!;
  world.damage(gromp, gromp, 99999, 'true', 'cleanup');
  const legacy = JSON.parse(world.snapshot());
  legacy.version = 191;
  legacy.ruleset = '985aa6c8936fd1f0e4aeb858c755e87342fb2399d3abda4bc44e72df61f4e7f8';
  for (const entry of legacy.jungleCamps) delete entry.knownRespawnTicks;
  const loaded = World.fromSnapshot(JSON.stringify(legacy), rift);
  expect(loaded.jungleCamps[1]).toMatchObject({
    nextSpawnTick: camp.nextSpawnTick,
    knownRespawnTicks: { blue: null, red: null },
  });
  legacy.jungleCamps[1].knownRespawnTicks = { blue: camp.nextSpawnTick, red: null };
  expect(() => World.fromSnapshot(JSON.stringify(legacy), rift)).toThrow(/game version/);
});

test('a current replay reconstructs witnessed timers when seeking across a clear', async () => {
  const world = spawned();
  world.step(10 * TICK_RATE);
  const camp = world.jungleCamps[0];
  const gromp = world.unit(camp.unitIds[0]!)!;
  const point = { x: gromp.x, y: gromp.y };
  Object.assign(world.hero, point, { previous: { ...point } });
  gromp.hp = 500;
  equipSummoners(world.player, { d: 'flash', f: 'smite' }, world.tick);
  const recorder = new MatchReplayRecorder(world, 1);
  const start = world.tick;
  world.enqueue({ type: 'cast', unit: world.hero.id, ability: 'f', targetId: gromp.id, point });
  recorder.step(3);
  expect(camp.knownRespawnTicks.blue).toBe(start + 1 + GROMP_RESPAWN_TICKS);

  const player = new MatchReplayPlayer(await recorder.exportLog(), rift, 1);
  player.seek(world.tick);
  await player.flushVerifications();
  expect(player.divergenceError).toBeNull();
  expect(player.world.snapshot()).toBe(world.snapshot());
  player.seek(start);
  expect(player.world.jungleCamps[0].knownRespawnTicks.blue).toBeNull();
  player.seek(start + 1);
  expect(player.world.jungleCamps[0].knownRespawnTicks.blue).toBe(camp.nextSpawnTick);
});

test('retaliation and a leash reset never restart the camp calendar', () => {
  const world = spawned(),
    camp = world.jungleCamps[0],
    target = world.unit(camp.unitIds[0]!)!;
  Object.assign(world.hero, { x: target.x + 250, y: target.y });
  world.damage(world.hero, target, 10, 'true');
  world.step();
  expect(target.monster?.phase).toBe('engaged');
  Object.assign(world.hero, { x: target.x + 1300, y: target.y });
  world.step();
  expect(target.monster?.phase).toBe('returning');
  const restored = World.fromSnapshot(world.snapshot(), rift);
  world.step(120);
  restored.step(120);
  expect(target.monster?.phase).toBe('idle');
  expect(camp).toMatchObject({ unitIds: [target.id], nextSpawnTick: null });
  expect(restored.snapshot()).toBe(world.snapshot());
});

test('a pre-spawn checkpoint resumes both camps once and game end freezes their calendar', () => {
  const world = match();
  world.tick = GROMP_FIRST_SPAWN_TICK - GROMP_SPAWN_LEADUP_TICKS - 2;
  world.step();
  const saved = world.snapshot(),
    restored = World.fromSnapshot(saved, rift);
  expect(restored.snapshot()).toBe(saved);
  world.step();
  restored.step();
  expect(restored.snapshot()).toBe(world.snapshot());
  world.step(GROMP_SPAWN_LEADUP_TICKS);
  const target = world.unit(world.jungleCamps[0].unitIds[0]!)!;
  world.damage(world.hero, target, 99999, 'true');
  world.winner = 'blue';
  const ended = world.snapshot();
  world.step(GROMP_RESPAWN_TICKS + 1);
  expect(world.snapshot()).toBe(ended);
});

test('the controlled practice fixture retains its isolated encounter calendar', () => {
  const world = new World(false, PRACTICE_FIXTURE);
  world.tick = GROMP_FIRST_SPAWN_TICK - 1;
  world.step();
  expect(world.jungleCamps).toEqual([]);
  expect(world.scuttlers).toBeNull();
  expect(world.units.some((u) => u.kind === 'monster')).toBe(false);
});

test('checkpoint validation rejects missing, duplicate, premature and inconsistent camp ownership', () => {
  const world = spawned(),
    active = JSON.parse(world.snapshot());
  const invalid = (mutate: (s: any) => void, source = active) => {
    const state = structuredClone(source);
    mutate(state);
    expect(() => World.fromSnapshot(JSON.stringify(state), rift)).toThrow();
  };
  invalid((s) => {
    s.jungleCamps = [];
  });
  invalid((s) => {
    s.jungleCamps[1].id = s.jungleCamps[0].id;
  });
  invalid((s) => {
    s.jungleCamps[1].unitIds[0] = s.jungleCamps[0].unitIds[0];
  });
  invalid((s) => {
    s.jungleCamps[0].unitIds[0] = s.player.id;
  });
  invalid((s) => {
    s.jungleCamps[0].nextSpawnTick = s.tick + 1;
  });
  invalid((s) => {
    s.tick = GROMP_FIRST_SPAWN_TICK - GROMP_SPAWN_LEADUP_TICKS - 1;
  });
  invalid((s) => {
    s.units.find((u: any) => u.id === s.jungleCamps[0].unitIds[0]).monster.home.x++;
  });
  invalid((s) => {
    s.battlefield = 'practice-fixture';
  });
  invalid((s) => {
    s.version = 87;
  });
  const before = JSON.parse(match().snapshot());
  invalid((s) => {
    s.jungleCamps[0].nextSpawnTick--;
  }, before);
  invalid((s) => {
    s.jungleCamps[0].nextSpawnTick = null;
  }, before);
  world.damage(world.hero, world.unit(world.jungleCamps[0].unitIds[0]!)!, 99999, 'true');
  const waiting = JSON.parse(world.snapshot());
  invalid((s) => {
    s.jungleCamps[0].nextSpawnTick = s.tick;
  }, waiting);
  invalid((s) => {
    s.jungleCamps[0].nextSpawnTick++;
  }, waiting);
});
