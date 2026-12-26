import { expect, test, vi } from 'vitest';
import { TICK_RATE } from '../src/content/rules';
import type { HistoryEntry } from '../src/storage/match-history';
import { downloadMatchHistory, matchHistoryCsv } from '../src/storage/match-history-csv';

vi.mock('../src/content/rules', async (importOriginal) => {
  const rules = await importOriginal<typeof import('../src/content/rules')>();
  return { ...rules, ITEMS: [...rules.ITEMS, { id: 'quoted', name: 'Ring of "Luck"\nII' }] };
});

function fixture(): HistoryEntry {
  const ally = {
    champion: 'brannic' as const,
    player: false,
    role: 'top' as const,
    level: 12,
    kills: 2,
    deaths: 4,
    assists: 3,
    cs: 120,
    inventory: [],
  };
  return {
    recordedAt: Date.UTC(2026, 0, 2),
    result: {
      tick: (20 * 60 + 5) * TICK_RATE,
      randomState: 42,
      winner: 'blue',
      difficulty: 'intro',
      blue: [
        ally,
        {
          ...ally,
          champion: 'vess',
          player: true,
          role: 'carry',
          kills: 3,
          assists: 4,
          cs: 141,
          inventory: ['blade', null, 'boots', 'boots'],
        },
        ally,
        ally,
        ally,
      ],
      red: Array(5).fill({ ...ally, kills: 4 }),
    },
  };
}

test('CSV uses report values, readable item names, and newest first without reordering history', () => {
  const earlier = fixture();
  const later = fixture();
  later.recordedAt += 1000;
  later.result.winner = 'red';
  const entries = [earlier, later];
  const lines = matchHistoryCsv(entries).split('\r\n');
  expect(lines).toHaveLength(4);
  expect(lines[0].split(',')).toHaveLength(18);
  expect(lines[1]).toMatch(/^2026-01-02T00:00:01.000Z,Defeat,/);
  expect(lines[2]).toBe(
    '2026-01-02T00:00:00.000Z,Victory,Intro,Vess,Bottom,20:05,12,3,4,4,141,7.0,64,11,621,20,600,"Doran’s Blade, Boots, Boots"'
  );
  expect(entries[0]).toBe(earlier);
});

test('CSV escapes quotes and newlines and leaves unavailable rate fields empty', () => {
  const entry = fixture();
  entry.result.tick = 0;
  for (const row of entry.result.blue) row.kills = 0;
  const player = entry.result.blue[1];
  player.role = null;
  player.inventory = ['quoted'];
  expect(matchHistoryCsv([entry])).toContain(
    'Vess,,0:00,12,0,4,4,141,,,0,621,20,600,"Ring of ""Luck""\nII"\r\n'
  );
});

test('CSV labels stacks once per occupied slot and leaves single copies unchanged', () => {
  const entry = fixture();
  const player = entry.result.blue[1];
  player.inventory = ['control-ward', null, 'health-potion', 'boots', 'boots'];
  player.slotStacks = { 2: 3 };
  expect(matchHistoryCsv([entry])).toContain('"Control Ward, Health Potion ×3, Boots, Boots"');
});

test('empty history formats a header only and skips the download', () => {
  expect(matchHistoryCsv([]).trim().split('\r\n')).toHaveLength(1);
  expect(() => downloadMatchHistory([])).not.toThrow();
});
