import type { World } from '../simulation/world';
import type { Unit } from '../simulation/types';

/** F1 is the human; F2–F5 follow the allied order used by the scoreboard. */
export function cameraKeyTarget(world: World, key: string): Unit | null {
  if (!/^f[1-5]$/.test(key)) return null;
  const slot = Number(key[1]) - 1;
  if (slot === 0) return world.hero;
  return teammateCameraTargets(world)[slot - 1] ?? null;
}

/** Collect the four portrait targets together without touching the simulation's unit order. */
export function teammateCameraTargets(world: World): Unit[] {
  if (world.matchMode !== 'lanes') return [];
  const team = world.hero.team;
  return world.units
    .filter((unit) => unit.kind === 'champion' && unit.team === team && unit.id !== world.player.id)
    .sort((a, b) => a.id - b.id);
}
