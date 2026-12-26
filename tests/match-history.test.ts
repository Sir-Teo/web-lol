import { expect, test } from 'vitest';
import { MATCH_ROLES } from '../src/content/bot-roles';
import { PRACTICE_FIXTURE } from '../src/content/practice-fixture';
import { TICK_RATE } from '../src/content/rules';
import { World } from '../src/simulation/world';
import {
  finalResult,
  HISTORY_LIMIT,
  MatchHistory,
  reportFromResult,
} from '../src/storage/match-history';

function fixture() {
  const world = new World(
    false,
    { ...PRACTICE_FIXTURE, initialUnits: [], publicRift: true },
    'vess'
  );
  world.matchMode = 'lanes';
  world.tick = 1200 * TICK_RATE;
  Object.assign(world.player, {
    role: 'carry',
    kills: 3,
    cs: 145,
    inventory: ['boots', null, 'sword'],
  });
  for (const team of ['blue', 'red'] as const) {
    for (const role of MATCH_ROLES) {
      if (team === 'blue' && role === 'carry') continue;
      const unit = world.spawn('champion', team, world.hero, 'brannic');
      world.championState(unit.id)!.role = role;
    }
  }
  world.winner = 'blue';
  return world;
}

function memory() {
  return {
    raw: '[]',
    getItem() {
      return this.raw;
    },
    setItem(_key: string, value: string) {
      this.raw = value;
    },
  };
}

test('finished reports survive world changes and restoring an older save preserves order and dates', () => {
  const storage = memory();
  const world = fixture();
  const history = new MatchHistory(storage);
  const first = finalResult(world)!;
  history.record(first);
  world.player.inventory[0] = null;
  world.tick++;
  world.winner = 'red';
  new MatchHistory(storage).record(finalResult(world)!);
  const original = storage.raw;
  history.record(JSON.parse(JSON.stringify(first)));
  expect(storage.raw).toBe(original);
  const entries = new MatchHistory(storage).recent();
  expect(entries.map((e) => e.result.winner)).toEqual(['red', 'blue']);
  const report = reportFromResult(entries[1].result);
  expect(report.duration).toBe('20:00');
  expect(report.teams[0].rows[3]).toMatchObject({
    player: true,
    champion: 'vess',
    participation: 100,
    inventory: ['boots', null, 'sword'],
  });
});

test('keeps the most recent 20 finishes and picks up other tabs', () => {
  const storage = memory();
  const history = new MatchHistory(storage);
  const other = new MatchHistory(storage);
  const result = finalResult(fixture())!;
  for (let i = 0; i < HISTORY_LIMIT + 2; i++)
    (i % 2 ? other : history).record({ ...result, randomState: i });
  const entries = history.recent();
  expect(entries).toHaveLength(20);
  expect(entries[0].result.randomState).toBe(21);
  expect(entries.at(-1)!.result.randomState).toBe(2);
});

test('restoring a legacy finish adds its counts in place without recording it again', () => {
  const storage = memory();
  const legacy = finalResult(fixture())!;
  legacy.blue[3].inventory = ['boots', null, 'health-potion'];
  const restored = structuredClone(legacy);
  restored.blue[3].slotStacks = { 2: 5 };
  storage.raw = JSON.stringify([
    { recordedAt: 20, result: { ...legacy, tick: legacy.tick + 1 } },
    { recordedAt: 10, result: legacy },
  ]);
  const history = new MatchHistory(storage);
  history.record(restored);
  history.record(legacy);
  history.record(restored);
  const entries = new MatchHistory(storage).recent();
  expect(entries.map((entry) => entry.recordedAt)).toEqual([20, 10]);
  expect(entries[1].result).toEqual(restored);

  const other = structuredClone(restored);
  other.blue[3].slotStacks = { 2: 3 };
  history.record(other);
  expect(history.recent()).toHaveLength(3);
});

test('history rejects stack metadata for invalid quantities, keys, or slots', () => {
  const storage = memory();
  const result = finalResult(fixture())!;
  result.blue[3].inventory = ['health-potion', 'control-ward', 'sword', null];
  const invalid: unknown[] = [
    {},
    { 0: 1 },
    { 0: 2.5 },
    { 0: '2' },
    { 0: 6 },
    { 1: 3 },
    { 2: 2 },
    { 3: 2 },
    { 4: 2 },
    { '00': 2 },
    { constructor: 2 },
  ];
  storage.raw = JSON.stringify(
    invalid.map((slotStacks) => {
      const copy = structuredClone(result);
      Object.assign(copy.blue[3], { slotStacks });
      return { recordedAt: 1, result: copy };
    })
  );
  expect(new MatchHistory(storage).recent()).toEqual([]);
});

test('skips malformed entries, unsafe fields, and incomplete rosters', () => {
  const storage = memory();
  const history = new MatchHistory(storage);
  const result = finalResult(fixture())!;
  history.record(result);
  const [entry] = JSON.parse(storage.raw);
  const invalid = [
    null,
    { ...result, blue: [] },
    { ...result, red: result.blue },
    { ...result, winner: '<svg>' },
    { ...result, difficulty: 'bad' },
    ...[{ champion: '"><img>' }, { inventory: ['fake'] }, { kills: '<svg>' }, { role: 'bad' }].map(
      (patch) => ({
        ...result,
        blue: result.blue.map((row) => ({ ...row, ...patch })),
      })
    ),
  ];
  storage.raw = JSON.stringify([...invalid.map((result) => ({ ...entry, result })), entry]);
  expect(history.recent()).toEqual([entry]);
  storage.raw = '{bad';
  const next = new MatchHistory(storage);
  expect(next.recent()).toEqual([]);
  next.record(result);
  expect(new MatchHistory(storage).recent()).toHaveLength(1);
});

test.each(['read', 'write'])('storage %s failure keeps results available in memory', (failure) => {
  const history = new MatchHistory({
    getItem() {
      if (failure === 'read') throw new Error('blocked');
      return null;
    },
    setItem() {
      throw new Error('quota');
    },
  });
  const result = finalResult(fixture())!;
  history.record(result);
  history.record(result);
  history.record({ ...result, winner: 'red' });
  expect(history.sessionOnly).toBe(true);
  expect(history.recent().map((entry) => entry.result.winner)).toEqual(['red', 'blue']);
});
