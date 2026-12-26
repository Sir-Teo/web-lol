import { getExpandedItem } from '../simulation/item-effects';
import { localItemSetId, type ItemSet } from '../storage/item-sets';

/** A block is an independent shopping list. Earlier entries claim matching copies first. */
export function itemSetProgress(
  block: ItemSet['blocks'][number],
  inventory: readonly (string | null)[],
  stacks: Readonly<Record<number, number>>
) {
  const remaining = new Map<string, number>();
  inventory.forEach((item, slot) => {
    if (!item) return;
    const stackable = (getExpandedItem(item)?.maxStack ?? 1) > 1;
    const quantity = stackable ? (stacks[slot] ?? 1) : 1;
    remaining.set(item, (remaining.get(item) ?? 0) + quantity);
  });

  let owned = 0;
  let target = 0;
  let unavailable = 0;
  const entries = block.items.map(({ id, count }) => {
    const item = localItemSetId(id);
    if (!item) {
      unavailable++;
      return null;
    }
    // Imports use zero when the author didn't suggest a quantity.
    const requested = Math.max(1, count);
    const available = remaining.get(item) ?? 0;
    const matched = Math.min(requested, available);
    if (matched) remaining.set(item, available - matched);
    owned += matched;
    target += requested;
    return { owned: matched, target: requested };
  });
  return { owned, target, unavailable, entries };
}
