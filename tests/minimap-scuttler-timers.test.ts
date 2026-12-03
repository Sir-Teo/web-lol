import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { createRift } from '../src/content/rift';
import { TICK_RATE } from '../src/content/rules';
import { SCUTTLER_POLICY as policy, SCUTTLER_SOURCE } from '../src/content/scuttler-policy';
import { PRACTICE_FIXTURE } from '../src/content/practice-fixture';
import { MatchReplayPlayer, MatchReplayRecorder } from '../src/replay/match-replay';
import { NavGrid } from '../src/simulation/navgrid';
import { World } from '../src/simulation/world';
import { scuttlerCountdowns } from '../src/ui/minimap-camp-timers';

const bytes = readFileSync('public/assets/maps/rift-nav.bin');
const rift = createRift(
  new NavGrid(
    JSON.parse(readFileSync('public/assets/maps/rift-nav.json', 'utf8')),
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
  ),
  JSON.parse(readFileSync('public/assets/maps/rift-layout.json', 'utf8'))
);

test('opening countdowns belong to both pinned river anchors through protected emergence', () => {
  expect(scuttlerCountdowns(new World(true, PRACTICE_FIXTURE))).toEqual([]);
  const world = new World(true, rift);
  world.tick = policy.firstReadyTick - policy.leadupTicks - 1;
  const opening = [
    { side: 'dragon', point: SCUTTLER_SOURCE.camps[0].point, readyTick: 175 * TICK_RATE },
    { side: 'baron', point: SCUTTLER_SOURCE.camps[1].point, readyTick: 175 * TICK_RATE },
  ];
  expect(scuttlerCountdowns(world)).toEqual(opening);
  world.step(policy.leadupTicks);
  expect(world.scuttlers?.pending).toBeNull();
  expect(scuttlerCountdowns(world)).toEqual(opening);
  world.step();
  expect(scuttlerCountdowns(world)).toEqual([]);
});

test('hidden kills do not reveal the selected river early, including on checkpoint and replay seeks', async () => {
  const world = new World(true, rift);
  for (const unit of world.units) unit.ai = false;
  world.nextWaveTick = 1_000_000_000;
  world.step(policy.firstReadyTick);
  const scuttlers = world.scuttlers!;
  const red = world.units.find((unit) => unit.kind === 'champion' && unit.team === 'red')!;
  const [dragon, baron] = [
    world.unit(scuttlers.unitIds.dragon!)!,
    world.unit(scuttlers.unitIds.baron!)!,
  ];
  for (const crab of [dragon, baron]) expect(world.visible(crab, 'blue')).toBe(false);
  world.damage(red, dragon, 99_999, 'true', 'ability');
  expect(scuttlerCountdowns(world)).toEqual([]);
  expect(scuttlers.pending).toBeNull();
  world.damage(red, baron, 99_999, 'true', 'ability');
  expect(scuttlerCountdowns(world)).toEqual([]);
  const { readyTick, side } = scuttlers.pending!;
  const point = SCUTTLER_SOURCE.camps.find((camp) => camp.id === `${side}-scuttler`)!.point;
  const cueTick = readyTick - 30 * TICK_RATE;
  world.step(cueTick - 1 - world.tick);
  const restored = World.fromSnapshot(world.snapshot(), rift);
  expect(scuttlerCountdowns(restored)).toEqual([]);
  world.step();
  restored.step();
  expect(scuttlerCountdowns(world)).toEqual([{ readyTick, side, point }]);
  expect(scuttlerCountdowns(restored)).toEqual(scuttlerCountdowns(world));

  const startTick = readyTick - policy.leadupTicks - 1;
  world.step(startTick - world.tick);
  const recorder = new MatchReplayRecorder(world, 1);
  recorder.step(policy.leadupTicks + 1);
  const player = new MatchReplayPlayer(await recorder.exportLog(), rift, 1);
  player.seek(readyTick);
  await player.flushVerifications();
  expect(player.divergenceError).toBeNull();
  expect(player.world.snapshot()).toBe(world.snapshot());
  expect(scuttlerCountdowns(player.world)).toEqual([]);
  player.seek(readyTick - 1);
  expect(player.world.scuttlers?.pending).toBeNull();
  expect(scuttlerCountdowns(player.world)).toEqual([{ readyTick, side, point }]);
});
