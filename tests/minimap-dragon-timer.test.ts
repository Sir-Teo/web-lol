import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { EPIC_OBJECTIVE_TIMING } from '../src/content/epic-objectives';
import { createRift } from '../src/content/rift';
import { createLaneMatch } from '../src/simulation/lane-match';
import { NavGrid } from '../src/simulation/navgrid';
import { dragonCountdownTick } from '../src/ui/minimap-camp-timers';

test('the Dragon pit countdown follows enemy clears through the transition to Elder Dragon', () => {
  const nav = readFileSync('public/assets/maps/rift-nav.bin');
  const rift = createRift(
    new NavGrid(
      JSON.parse(readFileSync('public/assets/maps/rift-nav.json', 'utf8')),
      nav.buffer.slice(nav.byteOffset, nav.byteOffset + nav.byteLength)
    ),
    JSON.parse(readFileSync('public/assets/maps/rift-layout.json', 'utf8'))
  );
  const world = createLaneMatch({ ...rift, publicRift: true }, 'ashe');
  world.nextWaveTick = 1_000_000_000;
  for (const unit of world.units) unit.ai = false;
  const enemy = world.units.find((unit) => unit.kind === 'champion' && unit.team === 'red')!;
  const timing = EPIC_OBJECTIVE_TIMING;
  let deadline = timing.dragonFirstReadyTick;
  for (const delay of [
    timing.dragonRespawnTicks,
    timing.dragonRespawnTicks,
    timing.dragonRespawnTicks,
    timing.elderFirstDelayAfterSoulTicks,
    timing.elderRespawnTicks,
  ]) {
    world.tick = deadline - 73;
    world.step(72);
    expect(dragonCountdownTick(world)).toBe(deadline);
    world.step();
    expect(dragonCountdownTick(world)).toBeNull();
    const dragon = world.unit(world.riftObjectives!.dragon.unitId!)!;
    expect(world.visible(dragon)).toBe(false);
    world.damage(enemy, dragon, 99_999, 'true', 'ability');
    expect(dragon.hp).toBe(0);
    deadline += delay;
    expect(dragonCountdownTick(world)).toBe(deadline);
  }
});
