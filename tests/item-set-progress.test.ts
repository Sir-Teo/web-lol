import { expect, test } from 'vitest';
import { parseItemSet } from '../src/storage/item-sets';
import { itemSetProgress } from '../src/ui/item-set-progress';

test('repeated entries claim copies in order within each block independently', () => {
  const { blocks } = parseItemSet(
    JSON.stringify({
      title: 'Components',
      blocks: [
        { type: 'Early', items: [{ id: 1036 }, { id: 1036, count: 2 }, { id: 1036, count: 1 }] },
        { type: 'Later', items: [{ id: 1036, count: 2 }] },
      ],
    })
  );
  const inventory = Object.freeze(['sword', null, 'sword', 'boots']);
  const stacks = Object.freeze({ 0: 3, 1: 2 });
  expect(itemSetProgress(blocks[0], inventory, stacks)).toEqual({
    owned: 2,
    target: 4,
    unavailable: 0,
    entries: [
      { owned: 1, target: 1 },
      { owned: 1, target: 2 },
      { owned: 0, target: 1 },
    ],
  });
  expect(itemSetProgress(blocks[1], inventory, stacks)).toEqual({
    owned: 2,
    target: 2,
    unavailable: 0,
    entries: [{ owned: 2, target: 2 }],
  });
});

test('progress follows remaining charges by slot and caps credit at the target', () => {
  const block = {
    type: 'Consumables',
    items: [
      { id: '2055', count: 2 },
      { id: '2003', count: 3 },
    ],
  };
  const inventory = [null, 'health-potion', 'control-ward'];
  const stacks = { 1: 4, 2: 2 };
  expect(itemSetProgress(block, inventory, stacks).entries).toEqual([
    { owned: 2, target: 2 },
    { owned: 3, target: 3 },
  ]);
  stacks[1] = 2;
  inventory[2] = null;
  expect(itemSetProgress(block, inventory, stacks).owned).toBe(2);
  expect(itemSetProgress(block, inventory, {}).owned).toBe(1);
});

test('unknown entries keep their place but do not contribute to totals', () => {
  const block = {
    type: 'Upgrades',
    items: [
      { id: '999999', count: 9 },
      { id: '3006', count: 1 },
      { id: '1001', count: 0 },
    ],
  };
  // Boots count only as Boots, even when they could contribute to Greaves.
  expect(itemSetProgress(block, ['boots'], {})).toEqual({
    owned: 1,
    target: 2,
    unavailable: 1,
    entries: [null, { owned: 0, target: 1 }, { owned: 1, target: 1 }],
  });
  expect(itemSetProgress({ type: 'Empty', items: [] }, ['boots'], {})).toEqual({
    owned: 0,
    target: 0,
    unavailable: 0,
    entries: [],
  });
});
