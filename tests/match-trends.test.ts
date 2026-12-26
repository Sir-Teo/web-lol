import { expect, test } from 'vitest';
import { TICK_RATE } from '../src/content/rules';
import type { HistoryEntry } from '../src/storage/match-history';
import { matchTrends } from '../src/ui/match-trends';

function game(
  minutes: number,
  cs: number,
  kills: number,
  deaths: number,
  assists: number,
  allyKills: number
): HistoryEntry {
  const player = {
    champion: 'vess' as const,
    player: true,
    role: 'carry' as const,
    level: 12,
    inventory: [],
    cs,
    kills,
    deaths,
    assists,
  };
  const ally = { ...player, player: false, kills: allyKills };
  return {
    recordedAt: 0,
    result: {
      winner: 'blue',
      difficulty: 'standard',
      randomState: 0,
      tick: minutes * 60 * TICK_RATE,
      blue: [ally, player],
      red: [{ ...ally, kills: 30 }],
    },
  };
}

test('uses player averages and weights rates by elapsed time and allied kills', () => {
  const games = [game(10, 100, 2, 0, 2, 2), game(30, 180, 5, 3, 3, 11)];
  expect(matchTrends(games)).toEqual({
    averages: ['3.5', '1.5', '2.5'],
    pace: '7.0',
    participation: 60,
  });
  expect(matchTrends(games.slice(1))).toEqual({
    averages: ['5.0', '3.0', '3.0'],
    pace: '6.0',
    participation: 50,
  });
});

test('a match without elapsed time or team kills has no rates and contributes no CS', () => {
  const instant = game(0, 8, 0, 0, 0, 0);
  expect(matchTrends([instant])).toEqual({
    averages: ['0.0', '0.0', '0.0'],
    pace: null,
    participation: null,
  });
  expect(matchTrends([instant, game(10, 50, 0, 0, 0, 1)])).toMatchObject({
    pace: '5.0',
    participation: 0,
  });
  expect(matchTrends([])).toBeNull();
});
