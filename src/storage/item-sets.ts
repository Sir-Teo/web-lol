import { z } from '../simulation/fast-schema';
import type { ITEMS } from '../content/rules';
import type { Battlefield } from '../simulation/battlefield';
import type { ChampionIdentity } from '../simulation/types';

export const ITEM_SETS_STORAGE_KEY = 'web-lol-item-sets-v1';
export const MAX_ITEM_SET_BYTES = 64 * 1024;
export const MAX_ITEM_SET_NAME = 96;
export const MAX_ITEM_SET_BLOCKS = 32;
export const MAX_ITEM_SET_BLOCK_ITEMS = 64;
export const MAX_ITEM_SET_ITEMS = 256;
export const MAX_ITEM_SET_QUANTITY = 999;
const maxSavedSets = 32;

// Patch 16.18.1 Data Dragon item keys, independent of the catalog's artwork.
const itemIds = new Map<string, (typeof ITEMS)[number]['id']>([
  ['1001', 'boots'],
  ['1011', 'belt'],
  ['1018', 'agility'],
  ['1026', 'wand'],
  ['1027', 'sapphire'],
  ['1028', 'ruby'],
  ['1029', 'cloth'],
  ['1031', 'vest'],
  ['1033', 'mantle'],
  ['1036', 'sword'],
  ['1037', 'pickaxe'],
  ['1038', 'bf-sword'],
  ['1042', 'dagger'],
  ['1043', 'recurve-bow'],
  ['1052', 'tome'],
  ['1053', 'vamp-scepter'],
  ['1054', 'dorans-shield'],
  ['1055', 'blade'],
  ['1056', 'dorans-ring'],
  ['1057', 'cloak'],
  ['1058', 'rod'],
  ['1101', 'scorchclaw'],
  ['1102', 'gustwalker'],
  ['1103', 'mosstomper'],
  ['2003', 'health-potion'],
  ['2022', 'mote'],
  ['2055', 'control-ward'],
  ['3006', 'greaves'],
  ['3020', 'sorc-shoes'],
  ['3031', 'infinity-edge'],
  ['3036', 'ldr'],
  ['3046', 'phantom-dancer'],
  ['3047', 'steelcaps'],
  ['3053', 'steraks'],
  ['3057', 'sheen'],
  ['3067', 'kindlegem'],
  ['3068', 'sunfire'],
  ['3071', 'black-cleaver'],
  ['3072', 'bloodthirster'],
  ['3075', 'thornmail'],
  ['3078', 'triforce'],
  ['3089', 'deathcap'],
  ['3108', 'codex'],
  ['3111', 'mercs'],
  ['3134', 'dirk'],
  ['3135', 'void-staff'],
  ['3142', 'youmuus'],
  ['3153', 'bork'],
  ['3157', 'zhonyas'],
  ['3158', 'ionian-boots'],
  ['3190', 'locket'],
  ['3802', 'chapter'],
  ['4401', 'force-of-nature'],
  ['6653', 'liandrys'],
  ['6655', 'ludens'],
  ['6660', 'bamis'],
  ['6672', 'kraken'],
]);

const nativeItemIds = new Map(Array.from(itemIds, ([id, local]) => [local, id]));

const championIds: Partial<Record<ChampionIdentity, number>> = {
  ahri: 103,
  ashe: 22,
  darius: 122,
  ezreal: 81,
  garen: 86,
  leona: 89,
  lux: 99,
  masteryi: 11,
  morgana: 25,
  vi: 254,
};

const name = z.string().trim().min(1).max(MAX_ITEM_SET_NAME);
const scope = z
  .string()
  .trim()
  .regex(/^[a-z0-9_]{1,32}$/i)
  .toLowerCase()
  .default('any');
const id = z.int().positive().max(999_999_999);
const itemSetSchema = z
  .object({
    title: name,
    associatedChampions: z.array(id).max(256).default([]),
    associatedMaps: z.array(id).max(32).default([]),
    map: scope,
    mode: scope,
    blocks: z
      .array(
        z.object({
          type: name,
          items: z
            .array(
              z.object({
                id: z.union([z.string().regex(/^[1-9][0-9]{0,8}$/), id]).transform(String),
                count: z.int().min(0).max(MAX_ITEM_SET_QUANTITY).default(0),
              })
            )
            .max(MAX_ITEM_SET_BLOCK_ITEMS),
        })
      )
      .min(1)
      .max(MAX_ITEM_SET_BLOCKS),
  })
  .refine(
    (set) =>
      set.blocks.reduce((total, block) => total + block.items.length, 0) <= MAX_ITEM_SET_ITEMS,
    `An item set can contain at most ${MAX_ITEM_SET_ITEMS} entries.`
  );

export type ItemSet = z.output<typeof itemSetSchema>;
const savedItemSetSchema = itemSetSchema.safeExtend({ authored: z.literal(true).optional() });
export type SavedItemSet = z.output<typeof savedItemSetSchema>;

export const localItemSetId = (id: string) => itemIds.get(id);
export const nativeItemSetId = (id: (typeof ITEMS)[number]['id']) => nativeItemIds.get(id);
export const nativeItemSetChampion = (id: ChampionIdentity) => championIds[id];

export function itemSetJSON({ authored: _authored, ...set }: SavedItemSet): string {
  return JSON.stringify(set);
}

export function itemSetUnsupportedCount(set: ItemSet): number {
  return set.blocks.reduce(
    (total, block) => total + block.items.filter((item) => !localItemSetId(item.id)).length,
    0
  );
}

export function itemSetApplies(
  set: ItemSet,
  match: { champion: ChampionIdentity; map: Battlefield['id']; mode: 'practice' | 'lanes' }
): boolean {
  const nativeChampion = nativeItemSetChampion(match.champion);
  const rift = match.map === 'rift';
  return (
    (set.associatedChampions.length === 0 ||
      (nativeChampion !== undefined && set.associatedChampions.includes(nativeChampion))) &&
    (set.associatedMaps.length === 0 || (rift && set.associatedMaps.includes(11))) &&
    (set.map === 'any' || (rift && set.map === 'sr')) &&
    (set.mode === 'any' || set.mode === (match.mode === 'practice' ? 'practicetool' : 'classic'))
  );
}

export function parseItemSet(text: string): ItemSet {
  if (
    text.length > MAX_ITEM_SET_BYTES ||
    new TextEncoder().encode(text).length > MAX_ITEM_SET_BYTES
  )
    throw new Error('Item set JSON is too large (maximum 64 KB).');
  let data: unknown;
  try {
    data = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    throw new Error('Item set must be valid JSON.');
  }
  const result = itemSetSchema.safeParse(data);
  if (!result.success) {
    const field = result.error.issues[0]?.path.join('.');
    throw new Error(field ? `Invalid item set field: ${field}.` : 'Invalid item set structure.');
  }
  const set = result.data;
  if (!set.blocks.some((block) => block.items.some((item) => localItemSetId(item.id))))
    throw new Error('This item set has no items supported by the shop.');
  return set;
}

export function loadItemSets(storage: Pick<Storage, 'getItem'> = localStorage): SavedItemSet[] {
  try {
    const raw = storage.getItem(ITEM_SETS_STORAGE_KEY);
    return raw === null ? [] : z.array(savedItemSetSchema).max(maxSavedSets).parse(JSON.parse(raw));
  } catch (error) {
    throw new Error('Saved item sets could not be read.', { cause: error });
  }
}

export function saveItemSets(
  sets: readonly SavedItemSet[],
  storage: Pick<Storage, 'setItem'> = localStorage
): void {
  if (sets.length > maxSavedSets)
    throw new Error(
      `This browser can keep ${maxSavedSets} item sets. Remove one before adding another.`
    );
  try {
    storage.setItem(ITEM_SETS_STORAGE_KEY, JSON.stringify(sets));
  } catch {
    throw new Error('Item sets could not be saved in this browser.');
  }
}
