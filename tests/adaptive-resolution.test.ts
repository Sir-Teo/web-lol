import { expect, test } from 'vitest';
import { AdaptiveResolution } from '../src/render/adaptive-resolution';
import { FrameRate } from '../src/render/frame-rate';
import { sanitizePlayerSettings, type RenderScale } from '../src/storage/player-settings';

function play(initial: RenderScale = 100) {
  const controller = new AdaptiveResolution();
  let scale = initial;
  return {
    sample(fps: number, count = 1) {
      for (let i = 0; i < count; i++) scale = controller.observe(fps, scale);
      return scale;
    },
    reset: () => controller.reset(),
  };
}

test('ignores a single stall and sustained 30 FPS, and clears samples on pause', () => {
  const game = play();
  expect(game.sample(1)).toBe(100);
  expect(game.sample(30, 24)).toBe(100);
  expect(game.sample(25, 2)).toBe(100);
  game.reset();
  expect(game.sample(25, 2)).toBe(100);
  expect(game.sample(25)).toBe(85);
});

test('reduces detail one step at a time and needs longer to restore it', () => {
  const game = play();
  for (const next of [85, 70, 50, 50]) expect(game.sample(8, 3)).toBe(next);
  expect(game.sample(60, 9)).toBe(50);
  expect(game.sample(50)).toBe(50);
  for (const next of [70, 85, 100, 100]) expect(game.sample(52, 10)).toBe(next);
});

test('a struggling upgrade takes longer to retry and a stable one clears the delay', () => {
  const game = play(70);
  for (const wait of [10, 20, 40, 40]) {
    expect(game.sample(60, wait - 1)).toBe(70);
    expect(game.sample(60)).toBe(85);
    expect(game.sample(12, 3)).toBe(70);
  }
  expect(game.sample(60, 40)).toBe(85);
  expect(game.sample(36, 8)).toBe(85);
  expect(game.sample(60, 10)).toBe(100);
});

test('new FPS samples are emitted once per window, including when the measured value repeats', () => {
  const rate = new FrameRate();
  const game = play();
  const samples = [];
  for (let now = 0; now <= 1500; now += 50) {
    const fps = rate.record(now);
    if (fps !== null) samples.push([fps, game.sample(fps)]);
  }
  expect(samples).toEqual([
    [20, 100],
    [20, 100],
    [20, 85],
  ]);
  rate.reset();
  expect(rate.record(120000)).toBeNull();
  expect(rate.value).toBe(20);
});

test('the browser retains auto as a preference without accepting arbitrary strings', () => {
  expect(sanitizePlayerSettings({ renderScale: 'auto' }).renderScale).toBe('auto');
  expect(sanitizePlayerSettings({ renderScale: '85' }).renderScale).toBe(100);
  expect(sanitizePlayerSettings({}).renderScale).toBe(100);
});
