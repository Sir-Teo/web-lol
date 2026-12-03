import { expect, test } from 'vitest';
import {
  loadPlayerSettings,
  sanitizePlayerSettings,
  savePlayerSettings,
} from '../src/storage/player-settings';

test('legacy UI settings keep their minimap size when the champion HUD scale later changes', () => {
  let serialized = JSON.stringify({ hudScale: 0.85 });
  const storage = {
    getItem: () => serialized,
    setItem: (_key: string, value: string) => {
      serialized = value;
    },
  };
  const legacy = loadPlayerSettings(storage, false);
  expect(legacy.minimapScale).toBe(85);
  savePlayerSettings({ ...legacy, hudScale: 1.25, shopScale: 120 }, storage);
  expect(loadPlayerSettings(storage, false)).toMatchObject({
    hudScale: 1.25,
    minimapScale: 85,
    shopScale: 120,
  });
});

test('restored interface scales reject invalid data and fit the slider bounds', () => {
  expect(
    sanitizePlayerSettings({ hudScale: 1.15, minimapScale: '90', shopScale: Infinity })
  ).toMatchObject({ minimapScale: 100, shopScale: 100 });
  expect(sanitizePlayerSettings({ minimapScale: 72, shopScale: 123 })).toMatchObject({
    minimapScale: 75,
    shopScale: 125,
  });
});

test('stored Quickbuy pins restore independently without coercing malformed values', () => {
  const storage = {
    getItem: () =>
      JSON.stringify({
        shopQuickbuyPins: { consumables: true, boots: 'true', inventory: 1, unknown: true },
      }),
  };
  expect(loadPlayerSettings(storage, false).shopQuickbuyPins).toEqual({
    consumables: true,
    boots: false,
    inventory: false,
  });
});

test('the saved catalog view accepts only supported tabs', () => {
  expect(
    loadPlayerSettings({ getItem: () => '{"shopCatalogTab":"recommended"}' }, false).shopCatalogTab
  ).toBe('recommended');
  expect(sanitizePlayerSettings({ shopCatalogTab: 'item-sets' }).shopCatalogTab).toBe('all');
});
