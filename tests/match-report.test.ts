import { expect, test } from 'vitest';
import { MATCH_ROLES } from '../src/content/bot-roles';
import { PRACTICE_FIXTURE } from '../src/content/practice-fixture';
import { TICK_RATE } from '../src/content/rules';
import { World } from '../src/simulation/world';
import { matchReport } from '../src/ui/match-report';

function fixture() {
  return new World(false, { ...PRACTICE_FIXTURE, initialUnits: [], publicRift: true }, 'vess');
}

test('final team data stays unavailable during a match and in practice', () => {
  const w = fixture();
  w.matchMode = 'lanes';
  expect(matchReport(w)).toBeNull();
  w.matchMode = 'practice';
  w.winner = 'blue';
  expect(matchReport(w)).toBeNull();
});

test('the report uses final stats, sorts by role, and leaves the frozen world untouched', () => {
  const w = fixture();
  w.matchMode = 'lanes';
  w.tick = (20 * 60 + 5) * TICK_RATE;
  Object.assign(w.player, { kills: 3, deaths: 2, assists: 4, cs: 141, role: 'carry' });
  for (const role of MATCH_ROLES.filter((r) => r !== 'carry')) {
    const ally = w.spawn('champion', 'blue', w.hero, 'brannic');
    Object.assign(w.championState(ally.id)!, { role, kills: 2, cs: 100 });
  }
  const opponent = w.spawn('champion', 'red', w.hero, 'irielle');
  Object.assign(w.championState(opponent.id)!, {
    role: 'mid',
    cs: 153,
    inventory: ['boots', null, 'sword'],
  });
  w.winner = 'blue';
  const snapshot = w.snapshot();
  const report = matchReport(w)!;
  expect(report.duration).toBe('20:05');
  const [blue, red] = report.teams;
  expect(blue.rows.map((r) => r.role)).toEqual(MATCH_ROLES);
  expect(blue).toMatchObject({ kills: 11, cs: 541 });
  expect(blue.rows[3]).toMatchObject({ player: true, participation: 64, pace: '7.0', deaths: 2 });
  expect(red.rows[0]).toMatchObject({
    cs: 153,
    participation: null,
    inventory: ['boots', null, 'sword'],
  });
  expect(w.snapshot()).toEqual(snapshot);
});

test('a match ending immediately has no per-minute rate or participation', () => {
  const w = fixture();
  w.matchMode = 'lanes';
  w.winner = 'red';
  expect(matchReport(w)!.teams[0].rows[0]).toMatchObject({ pace: null, participation: null });
});
