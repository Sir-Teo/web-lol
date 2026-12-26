import { reportItem } from './match-history';
import {
  loadItemSets,
  MAX_ITEM_SET_NAME,
  nativeItemSetId,
  parseItemSet,
  saveItemSets,
  type ItemSet,
  type SavedItemSet,
} from './item-sets';

export interface ReportBuild {
  inventory: readonly (string | null)[];
  slotStacks?: Readonly<Record<number, number>>;
}

export function buildItemSet(title: string, build: ReportBuild, blockName: string): ItemSet {
  const name = title.trim();
  if (!name || name.length > MAX_ITEM_SET_NAME)
    throw new Error(`Enter a name between 1 and ${MAX_ITEM_SET_NAME} characters.`);

  // Repeated slots become one quantity at the position of the first copy.
  const counts = new Map<string, number>();
  const { inventory, slotStacks } = build;
  for (const [slot, localId] of inventory.entries()) {
    if (localId === null) continue;
    const item = reportItem(localId, slotStacks?.[slot]);
    const id = item && nativeItemSetId(item.id);
    if (!id) throw new Error('This build contains an item unavailable in item sets.');
    counts.set(id, (counts.get(id) ?? 0) + item.quantity);
  }
  if (!counts.size) throw new Error('This build has no items to save.');
  const items = Array.from(counts, ([id, count]) => ({ id, count }));
  return parseItemSet(
    JSON.stringify({
      title: name,
      associatedMaps: [11],
      blocks: [{ type: blockName, items }],
    })
  );
}

export function saveReportBuild(
  title: string,
  build: ReportBuild,
  storage?: Pick<Storage, 'getItem' | 'setItem'>
): SavedItemSet {
  const set = buildItemSet(title, build, 'Final build');

  // Accessing the storage property itself can throw when browser storage is blocked.
  try {
    storage ??= localStorage;
  } catch {
    throw new Error('Browser storage is unavailable.');
  }
  const current = loadItemSets(storage);
  if (current.some((entry) => entry.title.toLowerCase() === set.title.toLowerCase()))
    throw new Error('An item set with this name already exists.');
  const saved = { ...set, authored: true as const };
  saveItemSets([...current, saved], storage);
  return saved;
}
