import { expect, test } from 'vitest';
import { ChallengeRecord } from '../src/storage/challenge-record';
import { DummyChallenge } from '../src/practice/dummy-challenge';
import { TICK_RATE } from '../src/content/rules';

function memory() {
  const db = new Map<string, string>();
  return {
    getItem: (key: string) => db.get(key) ?? null,
    setItem: (key: string, value: string) => {
      db.set(key, value);
    },
  };
}

test('five newest attempts survive reload and an older best stays per champion', () => {
  const store = memory();
  const record = new ChallengeRecord('brannic', store);
  for (const score of [770, 154, 224, 353, 421, 688.25]) record.add(score);
  const next = new ChallengeRecord('brannic', store);
  expect(next.recent).toEqual([688.25, 421, 353, 224, 154]);
  expect(next.best).toBe(770);
  expect(new ChallengeRecord('taviq', store).recent).toEqual([]);
  expect(new DummyChallenge(next).best).toBe(770);
});

test('only completed runs are recorded, once per attempt', () => {
  const store = memory();
  const record = new ChallengeRecord('vess', store);
  const drill = new DummyChallenge(record);
  const dummy = { hp: 100 };
  drill.arm(dummy);
  dummy.hp = 20;
  drill.sample(1);
  drill.dismiss();
  expect(record.recent).toEqual([]);
  drill.arm(dummy);
  dummy.hp = 10;
  drill.sample(2);
  drill.sample(2 + 10 * TICK_RATE);
  drill.sample(3 + 10 * TICK_RATE);
  expect(new ChallengeRecord('vess', store).recent).toEqual([10]);
});

test('ignores invalid stored data and retains attempted scores when writes fail', () => {
  const record = new ChallengeRecord('irielle', {
    getItem: () => '{"recent":[-1,"bad",30,null],"best":"oops"}',
    setItem: () => {
      throw new Error('quota');
    },
  });
  record.add(10);
  record.add(20);
  expect(record.sessionOnly).toBe(true);
  expect(record.recent).toEqual([20, 10, 30]);
  expect(record.best).toBe(30);
});

test('picks up a new best from another tab before arming and again when saving a run', () => {
  const store = memory();
  const drill = new DummyChallenge(new ChallengeRecord('vess', store));
  const other = new ChallengeRecord('vess', store);
  other.add(100);
  const dummy = { hp: 500 };
  drill.arm(dummy);
  expect(drill.best).toBe(100);
  dummy.hp -= 125;
  drill.sample(1);
  expect(drill.comparison).toBe('25 above best');
  other.add(150);
  drill.sample(1 + 10 * TICK_RATE);
  expect(drill.best).toBe(150);
  expect(drill.comparison).toBe('25 below best');
  expect(new ChallengeRecord('vess', store).recent).toEqual([125, 150, 100]);
});
