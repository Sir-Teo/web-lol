import { expect, test } from 'vitest';
import {
  ITEM_SETS_STORAGE_KEY,
  MAX_ITEM_SET_BYTES,
  itemSetApplies,
  itemSetJSON,
  itemSetUnsupportedCount,
  loadItemSets,
  localItemSetId,
  nativeItemSetId,
  parseItemSet,
  saveItemSets,
} from '../src/storage/item-sets';

const set = {
  title: 'First recall',
  blocks: [{ type: 'Components', items: [{ id: '1028' }] }],
};
const match = { champion: 'ashe', map: 'rift', mode: 'practice' } as const;

test('preserves ordered blocks and repeated native items across browser storage', () => {
  const parsed = parseItemSet(
    '\uFEFF' +
      JSON.stringify({
        ...set,
        blocks: [
          { type: 'First', items: [{ id: 1028, count: 2 }, { id: '999999' }] },
          { type: 'Later', items: [{ id: '1028' }, { id: '1011' }] },
        ],
        preferredItemSlots: [{ id: '1028', preferredItemSlot: 2 }],
      })
  );
  const data = new Map<string, string>();
  const storage = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
  };
  expect(loadItemSets(storage)).toEqual([]);
  saveItemSets([parsed], storage);
  const [restored] = loadItemSets(storage);
  expect(restored.blocks).toEqual([
    {
      type: 'First',
      items: [
        { id: '1028', count: 2 },
        { id: '999999', count: 0 },
      ],
    },
    {
      type: 'Later',
      items: [
        { id: '1028', count: 0 },
        { id: '1011', count: 0 },
      ],
    },
  ]);
  expect(restored).not.toHaveProperty('preferredItemSlots');
  expect(itemSetUnsupportedCount(restored)).toBe(1);
  data.set(ITEM_SETS_STORAGE_KEY, '{"title":"broken"}');
  expect(() => loadItemSets(storage)).toThrow('Saved item sets could not be read');
  expect(() =>
    saveItemSets([parsed], {
      setItem() {
        throw new Error('QuotaExceededError');
      },
    })
  ).toThrow('Item sets could not be saved');
});

test('modern and legacy scopes intersect without broadening to other champions, maps, or modes', () => {
  const modern = parseItemSet(
    JSON.stringify({ ...set, associatedChampions: [22, 99], associatedMaps: [11] })
  );
  expect(itemSetApplies(modern, match)).toBe(true);
  expect(itemSetApplies(modern, { ...match, champion: 'lux' })).toBe(true);
  expect(itemSetApplies(modern, { ...match, champion: 'oona' })).toBe(false);
  expect(itemSetApplies(modern, { ...match, map: 'practice-fixture' })).toBe(false);
  const classic = parseItemSet(
    JSON.stringify({
      ...set,
      associatedMaps: [11],
      map: 'SR',
      mode: 'CLASSIC',
    })
  );
  expect(itemSetApplies(classic, match)).toBe(false);
  expect(itemSetApplies(classic, { ...match, mode: 'lanes' })).toBe(true);
  const wrongMap = parseItemSet(JSON.stringify({ ...set, associatedMaps: [12], map: 'SR' }));
  expect(itemSetApplies(wrongMap, match)).toBe(false);
  expect(itemSetApplies(parseItemSet(JSON.stringify(set)), { ...match, champion: 'oona' })).toBe(
    true
  );
});

test('rejects invalid, oversized, and wholly unsupported imports', () => {
  expect(() => parseItemSet('{')).toThrow('valid JSON');
  expect(() => parseItemSet(JSON.stringify({ ...set, associatedChampions: '22' }))).toThrow(
    'associatedChampions'
  );
  expect(() =>
    parseItemSet(
      JSON.stringify({
        ...set,
        blocks: [{ type: 'Invalid', items: [{ id: '1028', count: -1 }] }],
      })
    )
  ).toThrow('blocks.0.items.0.count');
  expect(() =>
    parseItemSet(
      JSON.stringify({
        ...set,
        blocks: [{ type: 'Trinket', items: [{ id: '3340' }] }],
      })
    )
  ).toThrow('no items supported');
  expect(() => parseItemSet('é'.repeat(MAX_ITEM_SET_BYTES / 2 + 1))).toThrow('maximum 64 KB');
});

test('authorship is local and exports retain canonical item IDs without granting edit access on import', () => {
  const nativeItem = nativeItemSetId('ludens');
  expect(nativeItem && localItemSetId(nativeItem)).toBe('ludens');
  const original = parseItemSet(
    JSON.stringify({
      ...set,
      blocks: [{ type: 'Core', items: [{ id: nativeItem, count: 1 }] }],
      authored: true,
    })
  );
  expect(original).not.toHaveProperty('authored');
  let stored: string | null = null;
  const storage = {
    getItem: () => stored,
    setItem: (_key: string, value: string) => {
      stored = value;
    },
  };
  saveItemSets([{ ...original, authored: true }, parseItemSet(JSON.stringify(set))], storage);
  const [authored, imported] = loadItemSets(storage);
  expect(authored.authored).toBe(true);
  expect(imported.authored).toBeUndefined();
  expect(parseItemSet(itemSetJSON(authored))).toEqual(original);
  expect(JSON.parse(itemSetJSON(authored))).not.toHaveProperty('authored');
});
