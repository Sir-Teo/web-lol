import { ABILITIES } from '../content/rules';
import type { Ability, Unit } from '../simulation/types';
import { GAREN_R } from '../content/garen-r';
import { GAREN_E_RECAST_TICKS } from '../simulation/garen-e';
import { distance } from '../simulation/math';
import type { World } from '../simulation/world';
import { isSummonerSlot } from '../content/summoners';
import { smiteTarget } from '../simulation/smite';
import { alphaTarget } from '../simulation/masteryi-alpha-strike';
import { MASTER_YI_Q } from '../content/masteryi-q';
import { DARIUS_KIT, VI_KIT } from '../content/milestone6-champions';
import { isOriginalChampion, ORIGINAL_LINEUP } from '../content/original-lineup';
import {
  formatKeyLabel,
  spellCastMode,
  type CastMode,
  type PlayerSettings,
  type CastKey,
} from '../storage/player-settings';

export function fixedSpellCastMode(world: World, ability: Ability): 'quick' | undefined {
  return (world.hero.champion === 'ahri' && ability === 'r') ||
    world.summonerSpell(ability) === 'flash'
    ? 'quick'
    : undefined;
}

export function effectiveSpellCastMode(
  world: World,
  ability: Ability,
  settings?: PlayerSettings,
  explicitMode?: CastMode
): CastMode {
  return (
    fixedSpellCastMode(world, ability) ??
    explicitMode ??
    (settings ? spellCastMode(settings, ability) : 'quick-indicator')
  );
}

/** Input policy follows the current caster, including Lux's point-free E recast. */
export function instantSpell(world: World, ability: Ability): boolean {
  if (isSummonerSlot(ability)) return world.summonerSpell(ability) === 'heal';
  if (isOriginalChampion(world.hero.champion))
    return ORIGINAL_LINEUP[world.hero.champion].spells[ability].shape === 'self';
  if (world.hero.champion === 'garen') return ability === 'q' || ability === 'w' || ability === 'e';
  if (world.hero.champion === 'ahri') return ability === 'w';
  if (world.hero.champion === 'masteryi') return ability !== 'q';
  if (world.hero.champion === 'leona') return ability === 'q' || ability === 'w';
  if (world.hero.champion === 'darius') return ability === 'q' || ability === 'w';
  if (world.hero.champion === 'vi') return ability === 'w' || ability === 'e';
  if (world.hero.champion === 'ezreal') return false;
  if (world.hero.champion === 'morgana') return ability === 'r';
  if (world.hero.champion !== 'lux') return ability === 'q';
  return (
    ability === 'e' &&
    (world.player.pendingCast?.ability === 'e' ||
      world.singularities.some(
        (zone) => zone.sourceId === world.hero.id && zone.detonatedTick === null
      ))
  );
}

export function minimapSpell(world: World, ability: Ability): boolean {
  if (world.hero.champion === 'ezreal' && ability === 'r') return true;
  // Lux's local aimed spells currently use the battlefield; do not inherit Hawkshot's policy.
  return world.hero.champion === 'ashe' && !!ABILITIES[ability].minimapTargeting;
}

export function targetedSpell(world: World, ability: Ability): boolean {
  return (
    world.summonerSpell(ability) === 'smite' ||
    (world.hero.champion === 'garen' && ability === 'r') ||
    (world.hero.champion === 'masteryi' && ability === 'q') ||
    (world.hero.champion === 'darius' && ability === 'r') ||
    (world.hero.champion === 'vi' && ability === 'r')
  );
}
export function spellTarget(
  world: World,
  ability: Ability,
  target: Unit | undefined
): Unit | undefined {
  if (world.summonerSpell(ability) === 'smite')
    return smiteTarget(world, world.hero, target) ? target : undefined;
  if (world.hero.champion === 'masteryi' && ability === 'q')
    return alphaTarget(world, world.hero, target) &&
      distance(world.hero, target) <= MASTER_YI_Q.castRange
      ? target
      : undefined;
  if (world.hero.champion === 'darius' && ability === 'r')
    return enemyChampionTargetInRange(world, target, DARIUS_KIT.r.range);
  if (world.hero.champion === 'vi' && ability === 'r')
    return enemyChampionTargetInRange(world, target, VI_KIT.r.range);
  return garenRTarget(world, target);
}
export function targetInstruction(
  world: World,
  ability: Ability,
  settings?: PlayerSettings,
  binding?: Pick<CastKey, 'key' | 'mode'>
): string {
  const key = formatKeyLabel(binding?.key ?? settings?.keybindings[ability] ?? ability);
  const target =
    world.summonerSpell(ability) === 'smite'
      ? `a large or medium monster or enemy lane minion${world.companions.some((p) => p.ownerId === world.player.id && p.fed >= 15) ? ' or champion' : ''} within 500 range`
      : world.hero.champion === 'masteryi' && ability === 'q'
        ? 'a visible enemy within 600 range'
        : 'an enemy champion in range';
  const mode = effectiveSpellCastMode(world, ability, settings, binding?.mode);
  if (mode === 'quick') return `Point at ${target}, then press ${key} to cast.`;
  if (mode === 'normal') return `Press ${key}, then click ${target} to cast.`;
  return `Hold ${key}, point at ${target}, then release`;
}

function enemyChampionTargetInRange(
  world: World,
  target: Unit | undefined,
  range: number
): Unit | undefined {
  return target &&
    target.kind === 'champion' &&
    target.team !== world.hero.team &&
    world.alive(target) &&
    world.visible(target, world.hero.team) &&
    world.targetable(target) &&
    distance(world.hero, target) <= range
    ? target
    : undefined;
}

/** Input preview only. The queued command is revalidated by the simulation. */
export function garenRTarget(world: World, target: Unit | undefined): Unit | undefined {
  return target &&
    target.kind === 'champion' &&
    target.team !== world.hero.team &&
    world.alive(target) &&
    world.visible(target, world.hero.team) &&
    world.targetable(target) &&
    distance(world.hero, target) <= GAREN_R.castRange
    ? target
    : undefined;
}

export function garenRecastLockTicks(world: World): number {
  return world.hero.champion === 'garen' && world.player.garenE
    ? Math.max(0, world.player.garenE.startTick + GAREN_E_RECAST_TICKS - world.tick)
    : 0;
}
