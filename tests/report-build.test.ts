import { expect, test, vi } from 'vitest';
import { ITEMS } from '../src/content/rules';
import {
  itemSetApplies,
  itemSetJSON,
  loadItemSets,
  localItemSetId,
  MAX_ITEM_SET_NAME,
  parseItemSet,
  saveItemSets,
} from '../src/storage/item-sets';
import { buildItemSet, saveReportBuild, type ReportBuild } from '../src/storage/report-build';

function memory() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
  };
}

test('a current inventory draft preserves counts without touching storage or the inventory', () => {
  const storage = { getItem: vi.fn(), setItem: vi.fn() };
  vi.stubGlobal('localStorage', storage);
  try {
    const build: ReportBuild = Object.freeze({
      inventory: Object.freeze(['sword', null, 'health-potion', 'sword']),
      slotStacks: Object.freeze({ 2: 3 }),
    });
    const draft = buildItemSet('  In progress  ', build, 'Current inventory');
    expect(draft.title).toBe('In progress');
    expect(draft.associatedMaps).toEqual([11]);
    expect(draft.blocks).toEqual([
      {
        type: 'Current inventory',
        items: [
          { id: '1036', count: 2 },
          { id: '2003', count: 3 },
        ],
      },
    ]);
    expect(draft).not.toHaveProperty('authored');
    expect(storage.getItem).not.toHaveBeenCalled();
    expect(storage.setItem).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});

test('a draft validates its custom block name', () => {
  expect(() => buildItemSet('Start', { inventory: ['boots'] }, '   ')).toThrow('blocks.0.type');
});

test('a seven-slot build becomes an editable Rift set ordered by first occupied slot', () => {
  const store = memory();
  const inventory = Object.freeze(['sword', null, 'boots', 'sword', 'blade', null, 'sword']);
  const saved = saveReportBuild('  Vess build  ', { inventory }, store);
  expect(loadItemSets(store)).toEqual([saved]);
  expect(saved).toEqual({
    title: 'Vess build',
    authored: true,
    associatedChampions: [],
    associatedMaps: [11],
    map: 'any',
    mode: 'any',
    blocks: [
      {
        type: 'Final build',
        items: [
          { id: '1036', count: 3 },
          { id: '1001', count: 1 },
          { id: '1055', count: 1 },
        ],
      },
    ],
  });
  expect(itemSetApplies(saved, { champion: 'oona', map: 'rift', mode: 'lanes' })).toBe(true);
  expect(itemSetApplies(saved, { champion: 'ashe', map: 'rift', mode: 'practice' })).toBe(true);
  expect(
    itemSetApplies(saved, { champion: 'ashe', map: 'practice-fixture', mode: 'practice' })
  ).toBe(false);
});

test('every catalog item can be saved and recovered by its native ID', () => {
  for (const { id } of ITEMS) {
    const set = saveReportBuild('Catalog', { inventory: [id] }, memory());
    expect(localItemSetId(set.blocks[0].items[0].id)).toBe(id);
  }
});

test('stack quantities and repeated slots survive saving and item set export', () => {
  const store = memory();
  const build = {
    inventory: ['sword', null, 'control-ward', 'sword', null, null, 'health-potion'],
    slotStacks: { 2: 2, 6: 4 },
  };
  const saved = saveReportBuild('Stocked', build, store);
  expect(loadItemSets(store)).toEqual([saved]);
  expect(saved.authored).toBe(true);
  expect(parseItemSet(itemSetJSON(saved)).blocks[0].items).toEqual([
    { id: '1036', count: 2 },
    { id: '2055', count: 2 },
    { id: '2003', count: 4 },
  ]);
});

test('new saves preserve imported sets and reject duplicate titles across tabs', () => {
  const store = memory();
  const imported = parseItemSet(
    JSON.stringify({
      title: 'First set',
      blocks: [{ type: 'Start', items: [{ id: '1001' }, { id: '999999' }] }],
    })
  );
  saveItemSets([imported], store);
  const saved = saveReportBuild('Next set', { inventory: ['sword'] }, store);
  for (const title of ['  First SET ', 'next set'])
    expect(() => saveReportBuild(title, { inventory: ['blade'] }, store)).toThrow('already exists');
  expect(loadItemSets(store)).toEqual([imported, saved]);
});

test('invalid names, empty inventories, and unmapped items never save a partial set', () => {
  const store = memory();
  for (const title of ['   ', 'X'.repeat(MAX_ITEM_SET_NAME + 1)])
    expect(() => saveReportBuild(title, { inventory: ['boots'] }, store)).toThrow('name');
  expect(() => saveReportBuild('Empty', { inventory: [null, null] }, store)).toThrow('no items');
  expect(() => saveReportBuild('Partial', { inventory: ['boots', 'missing'] }, store)).toThrow(
    'unavailable'
  );
  expect(loadItemSets(store)).toEqual([]);
});

test('a full library and storage failures leave existing sets intact', () => {
  const store = memory();
  const set = saveReportBuild('First', { inventory: ['boots'] }, store);
  const full = Array.from({ length: 32 }, (_, i) => ({ ...set, title: String(i) }));
  saveItemSets(full, store);
  expect(() => saveReportBuild('Full', { inventory: ['sword'] }, store)).toThrow('32 item sets');
  expect(loadItemSets(store)).toEqual(full);
  saveItemSets([set], store);
  const blocked = () => {
    throw new Error('Access denied');
  };
  expect(() =>
    saveReportBuild('Next', { inventory: ['sword'] }, { ...store, getItem: blocked })
  ).toThrow('could not be read');
  expect(() =>
    saveReportBuild('Next', { inventory: ['sword'] }, { ...store, setItem: blocked })
  ).toThrow('could not be saved');
  expect(loadItemSets(store)).toEqual([set]);
});
