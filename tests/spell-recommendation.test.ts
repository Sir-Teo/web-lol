import { expect, it } from 'vitest';
import { recommendedSpellUpgrade } from '../src/ui/spell-recommendation';

it('uses the pinned opening, then skips illegal choices in the pinned priority', () => {
  expect(recommendedSpellUpgrade('ashe', 0, (slot) => slot !== 'r')).toBe('w');
  expect(recommendedSpellUpgrade('ashe', 1, (slot) => slot === 'w' || slot === 'e')).toBe('w');
  expect(recommendedSpellUpgrade('ashe', 5, (slot) => slot === 'r' || slot === 'q')).toBe('r');
  expect(recommendedSpellUpgrade('ashe', 18, () => false)).toBeUndefined();
});

it('does not use bot orders or invent an unrecorded fallback', () => {
  expect(recommendedSpellUpgrade('ahri', 0, () => true)).toBe('w');
  expect(recommendedSpellUpgrade('ahri', 4, () => true)).toBeUndefined();
  expect(recommendedSpellUpgrade('morgana', 1, (slot) => slot !== 'w')).toBeUndefined();
  expect(recommendedSpellUpgrade('vess', 0, () => true)).toBeUndefined();
});
