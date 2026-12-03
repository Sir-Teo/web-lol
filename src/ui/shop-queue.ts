import { companionItemKind, isDoranStarter } from '../content/companion-items-policy';
import { maxInventorySlotsForQuest } from '../content/role-quests';
import { ITEMS, ITEM_RECIPES } from '../content/rules';
import { checkUniqueGroupConflict, findStackableSlot } from '../simulation/item-effects';
import { ownedCompanion } from '../simulation/owned-companions';
import type { World } from '../simulation/world';

type Item = (typeof ITEMS)[number];
export const shopItems: ReadonlyMap<string, Item> = new Map(ITEMS.map((item) => [item.id, item]));

type BlockedPurchase = 'gold' | 'range' | 'locked';
type ShopItemQuote = NonNullable<ReturnType<World['purchasePlan']>> &
  ({ state: 'ready'; reason: null } | { state: BlockedPurchase; reason: string });

export type RecipeAction =
  | { kind: 'purchase' }
  | { kind: 'components'; next: Item }
  | { kind: 'queue' | 'replace' | 'queued' }
  | { kind: 'unavailable'; reason: string; state: BlockedPurchase };

function recipeParts(world: World, id: string) {
  const claimed = new Map<number, string>();
  const missing: { item: Item; path: string }[] = [];
  const visit = (id: string, parent: string) => {
    const children = ITEM_RECIPES[id] ?? [];
    const unowned: typeof missing = [];
    for (const [index, child] of children.entries()) {
      const path = `${parent}.${index}`;
      const slot = world.player.inventory.findIndex(
        (owned, index) => owned === child && !claimed.has(index)
      );
      if (slot < 0) unowned.push({ item: shopItems.get(child)!, path });
      else claimed.set(slot, path);
    }
    for (const branch of unowned) {
      missing.push(branch);
      visit(branch.item.id, branch.path);
    }
  };
  visit(id, '0');
  return { claimed, missing };
}

function nextComponent(world: World, id: string): Item | undefined {
  const { claimed, missing } = recipeParts(world, id);
  return missing
    .sort((a, b) => b.item.price - a.item.price)
    .find(({ item, path }) => {
      if (world.purchaseError(item.id)) return false;
      const { consumed } = world.purchasePlan(item.id)!;
      if (!consumed.length) return true;
      // The transaction may consume an earlier copy. Leave enough copies for other branches.
      const inventory = world.player.inventory;
      const remaining = new Map<string, number>();
      for (const [slot, owned] of inventory.entries())
        if (owned && !consumed.includes(slot))
          remaining.set(owned, (remaining.get(owned) ?? 0) + 1);
      for (const [slot, branch] of claimed) {
        if (branch.startsWith(`${path}.`)) continue;
        const owned = inventory[slot]!;
        const count = remaining.get(owned) ?? 0;
        if (!count) return false;
        remaining.set(owned, count - 1);
      }
      return true;
    })?.item;
}

const missingGold = (cost: number, gold: number) => Math.max(0, Math.ceil(cost - gold));

export function queuedItemProgress(world: World, item: Item) {
  const { cost } = world.purchasePlan(item.id)!;
  const remaining = missingGold(cost, world.player.gold);
  if (!remaining) return { remaining, percent: 100 };
  const { claimed } = recipeParts(world, item.id);
  let investment = world.player.gold;
  for (const slot of claimed.keys())
    investment += shopItems.get(world.player.inventory[slot]!)!.price;
  return {
    remaining,
    percent: Math.min(99, Math.max(0, Math.round((investment / item.price) * 100))),
  };
}

function maskedPurchaseRestriction(world: World, item: Item, consumed: number[]): string | null {
  // The transaction reports range before inventory rules, and price before uniqueness.
  const { inventory, roleQuest, id } = world.player;
  const companion = ownedCompanion(world, id);
  const hasSmite = !!world.summonerSlot('smite');
  if (companionItemKind(item.id)) {
    if (!hasSmite) return 'Requires Smite';
    if (companion || inventory.some((id) => id !== null && companionItemKind(id)))
      return 'You already own a jungle companion';
    if (inventory.some(isDoranStarter)) return 'You already own a Doran item';
  } else {
    if (hasSmite && !companion) return 'Buy a jungle companion first';
    if (isDoranStarter(item.id) && companion)
      return 'Your jungle companion occupies the starter item group';
  }
  const stack = findStackableSlot(world.player, item.id);
  if (stack?.slot === -1) return `Maximum ${stack.maxStack} ${item.name} allowed`;
  if (
    !stack &&
    !consumed.length &&
    inventory.length >= maxInventorySlotsForQuest(roleQuest) &&
    !inventory.includes(null)
  )
    return 'Inventory is full';
  if (['deathcap', 'infinity-edge', 'chapter'].includes(item.id) && inventory.includes(item.id))
    return `You already own ${item.name}`;
  return checkUniqueGroupConflict(inventory, consumed, item.id);
}

export function shopItemQuote(world: World, item: Item, inRange = world.canShop()): ShopItemQuote {
  const plan = world.purchasePlan(item.id)!;
  const reason = world.purchaseError(item.id);
  if (!reason) return { ...plan, state: 'ready', reason: null };
  if (world.winner || (inRange && reason !== 'Not enough gold'))
    return { ...plan, state: 'locked', reason };
  const restriction = maskedPurchaseRestriction(world, item, plan.consumed);
  if (restriction) return { ...plan, state: 'locked', reason: restriction };
  return { ...plan, state: inRange ? 'gold' : 'range', reason };
}

export function shopItemPingMessage(world: World, item: Item): string {
  const quote = shopItemQuote(world, item);
  const remaining = missingGold(quote.cost, world.player.gold);
  const status =
    quote.state === 'locked'
      ? quote.reason
      : remaining
        ? `Need ${remaining} more gold`
        : 'Can afford';
  return `${item.name} — ${status}`;
}

export function recipeAction(
  world: World,
  item: Item,
  queued: string | null,
  activation: 'button' | 'shortcut' | 'queue-only' = 'button',
  quote = shopItemQuote(world, item)
): RecipeAction {
  const { state, reason, cost } = quote;
  if (state === 'ready') return { kind: 'purchase' };
  if (state === 'locked' || !ITEM_RECIPES[item.id]?.length)
    return {
      kind: 'unavailable',
      state: state === 'range' && world.player.gold < cost ? 'gold' : state,
      reason,
    };
  const replacing = queued !== null && queued !== item.id;
  const next =
    state === 'gold' && activation !== 'queue-only' && (!replacing || activation === 'shortcut')
      ? nextComponent(world, item.id)
      : undefined;
  if (next) return { kind: 'components', next };
  return { kind: replacing ? 'replace' : queued === item.id ? 'queued' : 'queue' };
}
