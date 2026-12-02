import { ASHE_SKILL_RECOMMENDATION } from '../content/ashe-skill-recommendation';
import type { Ability, ChampionIdentity } from '../simulation/types';

type Spell = Exclude<Ability, 'd' | 'f'>;
type Recommendation = { early: readonly Spell[]; priority?: readonly Spell[] };

// Patch 26.18 map-11 default records; source pins are in docs/SPELL-RANKS.md.
const recommendations: Partial<Record<ChampionIdentity, Recommendation>> = {
  ahri: { early: ['w', 'q', 'e', 'q'] },
  ashe: ASHE_SKILL_RECOMMENDATION,
  darius: { early: ['w', 'q', 'e', 'q'], priority: ['r', 'q', 'e', 'w'] },
  ezreal: { early: ['q', 'e', 'w', 'q'], priority: ['r', 'q', 'e', 'w'] },
  garen: { early: ['e', 'q', 'w', 'e'], priority: ['r', 'e', 'q', 'w'] },
  leona: { early: ['q', 'e', 'w', 'w'], priority: ['r', 'w', 'e', 'q'] },
  lux: { early: ['e', 'q', 'w', 'e'], priority: ['r', 'e', 'q', 'w'] },
  masteryi: { early: ['q', 'e', 'w', 'q'], priority: ['r', 'q', 'e', 'w'] },
  morgana: { early: ['q', 'w', 'e', 'q'] },
  vi: { early: ['w', 'e', 'q', 'q'], priority: ['r', 'q', 'e', 'w'] },
};

export function recommendedSpellUpgrade(
  champion: ChampionIdentity | undefined,
  allocated: number,
  canLearn: (spell: Spell) => boolean
): Spell | undefined {
  const recommendation = champion && recommendations[champion];
  if (!recommendation) return;
  const early = recommendation.early[allocated];
  return early && canLearn(early) ? early : recommendation.priority?.find(canLearn);
}
