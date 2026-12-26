import { expect, test, vi } from 'vitest';
import {
  ITEM_SET_SELECTION_KEY,
  itemSetSelectionKey,
  readItemSetSelection,
  updateItemSetSelection,
  writeItemSetSelection,
} from '../src/storage/item-set-preference';
import { itemSetApplies, parseItemSet } from '../src/storage/item-sets';

function build(id: string, associatedChampions: number[] = []) {
  return parseItemSet(
    JSON.stringify({
      title: 'First recall',
      associatedChampions,
      blocks: [{ type: 'Components', items: [{ id }] }],
    })
  );
}

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: vi.fn((key: string, value: string) => data.set(key, value)),
    removeItem: vi.fn((key: string) => data.delete(key)),
  };
}

test('saves a compact key that distinguishes same-title sets across reloads and reordering', () => {
  const storage = memoryStorage();
  const selected = { ...build('1028'), authored: true };
  expect(readItemSetSelection(storage)).toBeNull();
  expect(storage.data.size).toBe(0);
  expect(writeItemSetSelection(itemSetSelectionKey(selected), storage)).toBe(true);
  expect(storage.data.get(ITEM_SET_SELECTION_KEY)).toMatch(/^[0-9a-f]{16}$/);
  const restored = readItemSetSelection(storage);
  expect(restored).toBe(itemSetSelectionKey(build('1028')));
  expect(restored).not.toBe(itemSetSelectionKey(build('1011')));
});

test('follows edits to the selected set and clears its preference on removal', () => {
  const storage = memoryStorage();
  const original = build('1028');
  const edited = { ...build('1011'), title: 'Second recall' };
  writeItemSetSelection(itemSetSelectionKey(original), storage);
  updateItemSetSelection(original, edited, storage);
  expect(readItemSetSelection(storage)).toBe(itemSetSelectionKey(edited));
  updateItemSetSelection(edited, null, storage);
  expect(storage.removeItem).toHaveBeenCalledWith(ITEM_SET_SELECTION_KEY);
  expect(readItemSetSelection(storage)).toBeNull();
});

test('unchanged saves and changes to other sets leave the selection alone', () => {
  const storage = memoryStorage();
  const selected = build('1028');
  const other = build('1011');
  updateItemSetSelection(other, selected, storage);
  expect(storage.setItem).not.toHaveBeenCalled();
  writeItemSetSelection(itemSetSelectionKey(selected), storage);
  updateItemSetSelection(selected, selected, storage);
  updateItemSetSelection(other, build('1028', [99]), storage);
  updateItemSetSelection(other, null, storage);
  expect(storage.setItem).toHaveBeenCalledTimes(1);
  expect(storage.removeItem).not.toHaveBeenCalled();
  expect(readItemSetSelection(storage)).toBe(itemSetSelectionKey(selected));
});

test('an unavailable set does not match a similar applicable set or change the preference', () => {
  const chosen = build('1028', [99]);
  const stored = itemSetSelectionKey(chosen);
  const storage = { getItem: () => stored, setItem: vi.fn() };
  const applicable = [chosen, build('1028')].filter((set) =>
    itemSetApplies(set, { champion: 'ashe', map: 'rift', mode: 'practice' })
  );
  expect(applicable).toHaveLength(1);
  expect(applicable.map(itemSetSelectionKey)).not.toContain(readItemSetSelection(storage));
  expect(storage.setItem).not.toHaveBeenCalled();
});

test('ignores malformed keys and tolerates blocked or full storage', () => {
  const storage = { getItem: () => 'a'.repeat(17), setItem: vi.fn() };
  expect(readItemSetSelection(storage)).toBeNull();
  expect(writeItemSetSelection(JSON.stringify(build('1028')), storage)).toBe(false);
  expect(storage.setItem).not.toHaveBeenCalled();
  function blocked(): never {
    throw new Error('Storage unavailable');
  }
  expect(readItemSetSelection({ getItem: blocked })).toBeNull();
  const original = build('1028');
  const key = itemSetSelectionKey(original);
  const readOnly = { getItem: () => key, setItem: blocked, removeItem: blocked };
  expect(writeItemSetSelection(key, readOnly)).toBe(false);
  expect(() => updateItemSetSelection(original, build('1011'), readOnly)).not.toThrow();
  expect(() => updateItemSetSelection(original, null, readOnly)).not.toThrow();
});
