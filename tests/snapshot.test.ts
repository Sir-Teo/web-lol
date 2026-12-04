import { expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { encodeSnapshot } from '../src/simulation/snapshot';
import { World } from '../src/simulation/world';
import { PRACTICE_FIXTURE } from '../src/content/practice-fixture';
import { createRift } from '../src/content/rift';
import { NavGrid } from '../src/simulation/navgrid';
const metadata = JSON.parse(readFileSync('public/assets/maps/rift-nav.json', 'utf8'));
const bytes = readFileSync('public/assets/maps/rift-nav.bin');
const rift = createRift(
  new NavGrid(metadata, bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)),
  JSON.parse(readFileSync('public/assets/maps/rift-layout.json', 'utf8'))
);

function continueIdentically(world: World, ticks = 600) {
  const saved = world.snapshot();
  const restored = World.fromSnapshot(saved, world.battlefield);
  expect(restored.snapshot()).toBe(saved);
  expect(restored.hero).not.toBe(world.hero);
  for (let i = 0; i < ticks; i++) {
    world.step();
    restored.step();
    if (i % 30 === 0) expect(restored.snapshot()).toBe(world.snapshot());
  }
  expect(restored.snapshot()).toBe(world.snapshot());
  return restored;
}

for (const mode of ['cast', 'move', 'attackMove'] as const)
  test(`queued ${mode} copies only coordinates from a unit and restores before execution`, () => {
    const w = new World(false);
    w.nextWaveTick = Infinity;
    const target = w.spawn('dummy', 'red', { x: w.hero.x + 300, y: w.hero.y });
    const point = { x: target.x, y: target.y };
    if (mode === 'cast') w.enqueue({ type: 'cast', unit: w.hero.id, ability: 'w', point: target });
    else w.enqueue({ type: 'order', unit: w.hero.id, order: { type: mode, point: target } });
    target.x += 100;
    const command = w.commands[0];
    const queuedPoint =
      command.type === 'cast'
        ? command.point
        : command.type === 'order' && 'point' in command.order
          ? command.order.point
          : undefined;
    expect(queuedPoint).toEqual(point);
    continueIdentically(w, 120);
  });

test('restores active combat, missiles, queued commands, random state and disabled deadlines exactly', () => {
  const w = new World(false);
  w.nextWaveTick = Infinity;
  Object.assign(w.hero, { x: 0, y: 0, previous: { x: 0, y: 0 } });
  const enemy = w.spawn('dummy', 'red', { x: 400, y: 0 });
  w.enqueue({ type: 'cast', unit: w.hero.id, ability: 'w', point: enemy });
  w.step(16);
  expect(w.projectiles.length).toBeGreaterThan(0);
  w.enqueue({ type: 'order', unit: w.hero.id, order: { type: 'attack', target: enemy.id } });
  w.hero.nextThink = Infinity;
  w.random.next();
  const restored = continueIdentically(w);
  expect(restored.nextWaveTick).toBe(Infinity);
  expect(restored.hero.nextThink).toBe(Infinity);
});

test('Milestone 11 checkpoints retain existing facing and apply the new rules to queued Flash', () => {
  const world = new World(false);
  world.nextWaveTick = Infinity;
  Object.assign(world.hero, { x: 0, y: 0, previous: { x: 0, y: 0 }, facing: 0 });
  world.enqueue({ type: 'cast', unit: world.hero.id, ability: 'd', point: { x: 200, y: 0 } });
  const saved = world.snapshot();
  const legacy = {
    ...JSON.parse(saved),
    version: 190,
    ruleset: '578c93f0c76c1740a83fb7617b08563944ecf406bc06902ccdc6739c9347f326',
  };
  const resumed = World.fromSnapshot(JSON.stringify(legacy), world.battlefield);
  expect(resumed.snapshot()).toBe(saved);
  resumed.step();
  expect(resumed.hero).toMatchObject({ x: 200, y: 0, facing: Math.PI / 2 });
  world.step(120);
  resumed.step(119);
  expect(resumed.snapshot()).toBe(world.snapshot());
  legacy.ruleset = 'f'.repeat(64);
  expect(() => World.fromSnapshot(JSON.stringify(legacy), world.battlefield)).toThrow(
    /game version/
  );
});

test('restores full-Rift queued waves and terrain navigation without changing the future', () => {
  const w = new World(true, rift);
  w.step(30 * 60 + 1);
  expect(w.pendingSpawns.length).toBeGreaterThan(0);
  continueIdentically(w);
});

test('preserves hidden structure knowledge and regrowth deadlines', () => {
  const w = new World(true, rift);
  w.nextWaveTick = Infinity;
  const inhibitor = w.units.find((u) => u.kind === 'inhibitor' && u.team === 'red')!;
  inhibitor.hp = 0;
  inhibitor.deadAt = 0;
  inhibitor.respawnTick = 4;
  inhibitor.structureKnowledge = { blue: 0, red: 0 };
  const restored = continueIdentically(w, 60);
  const revived = restored.unit(inhibitor.id)!;
  expect(revived.hp).toBeGreaterThan(0);
  expect(revived.structureKnowledge).toEqual({ blue: 0, red: null });
});

test('restores recall and terminal match state without accidental advancement', () => {
  const w = new World(false);
  w.enqueue({ type: 'recall', unit: w.hero.id });
  w.step();
  expect(w.player.recallEnd).not.toBeNull();
  continueIdentically(w);
  w.winner = 'blue';
  const saved = w.snapshot();
  const restored = World.fromSnapshot(saved, PRACTICE_FIXTURE);
  restored.step(100);
  expect(restored.snapshot()).toBe(saved);
});

for (const field of [
  'version',
  'ruleset',
  'identities',
  'player',
  'health',
  'lane',
  'timer',
  'unknown',
] as const)
  test(`rejects invalid ${field} without mutating the running match`, () => {
    const w = new World(false),
      saved = w.snapshot(),
      bad = JSON.parse(saved);
    if (field === 'version') bad.version = 4;
    if (field === 'ruleset') bad.ruleset = 'old-build';
    if (field === 'identities') bad.units.push(bad.units[0]);
    if (field === 'player') bad.player.id = 999;
    if (field === 'health') bad.units[0].hp = -1;
    if (field === 'lane') bad.units[0].lane = 90;
    if (field === 'timer') bad.nextWaveTick = null;
    if (field === 'unknown') bad.injected = true;
    expect(() => World.fromSnapshot(JSON.stringify(bad), PRACTICE_FIXTURE)).toThrow();
    expect(w.snapshot()).toBe(saved);
  });

test('rejects wrong battlefields, malformed JSON and invalid numeric simulation state', () => {
  const w = new World(false);
  expect(() => World.fromSnapshot(w.snapshot(), rift)).toThrow(/battlefield/);
  expect(() => World.fromSnapshot('{', PRACTICE_FIXTURE)).toThrow('Saved match could not be read.');
  w.hero.x = NaN;
  expect(() => w.snapshot()).toThrow(/numeric/);
});

test('encodeSnapshot matches canonical sorted JSON.stringify across numeric keys, escapes, Infinity and undefined', () => {
  const referenceEncode = (value: unknown): string =>
    JSON.stringify(value, (_key, item) => {
      if (typeof item === 'number' && !Number.isFinite(item)) {
        if (item === Infinity) return 'Infinity';
        throw new Error('Cannot save invalid numeric state.');
      }
      if (item && typeof item === 'object' && !Array.isArray(item))
        return Object.fromEntries(
          Object.entries(item).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        );
      return item;
    });
  const sample = {
    z: 1,
    '10': 'ten',
    '2': [Infinity, undefined, null, true, false, -0, 3.5, 'a"b\\c\n\u0001\ud800'],
    '0': { b: 2, a: undefined, c: 3 },
    '4294967295': 'not-array-index',
    '01': 'leading-zero',
    nested: {
      s: 19,
      r: 18,
      q: 17,
      p: 16,
      o: 15,
      n: 14,
      m: 13,
      l: 12,
      k: 11,
      j: 10,
      i: 9,
      h: 8,
      g: 7,
      f: 6,
      e: 5,
      d: 4,
      c: 3,
      b: 2,
      a: 1,
    },
    withToJson: { toJSON: () => ({ beta: 2, alpha: 1 }) },
  };
  expect(encodeSnapshot(sample)).toBe(referenceEncode(sample));
  expect(() => encodeSnapshot({ bad: -Infinity })).toThrow(/numeric/);
  expect(() => encodeSnapshot({ bad: NaN })).toThrow(/numeric/);
});
