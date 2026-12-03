import { expect, test } from 'vitest';
import { PRACTICE_FIXTURE } from '../src/content/practice-fixture';
import { World } from '../src/simulation/world';
import { recipeAction, shopItemPingMessage, shopItemQuote, shopItems } from '../src/ui/shop-queue';

function shoppingWith(gold: number, inventory: string[]) {
  const world = new World(false, PRACTICE_FIXTURE);
  world.player.gold = 10_000;
  for (const id of inventory) expect(world.buy(id)).toBeNull();
  world.player.gold = gold;
  return world;
}

test('component selection prioritizes total price over the reduced quote', () => {
  const world = shoppingWith(500, ['ruby', 'dagger']);
  const action = recipeAction(world, shopItems.get('triforce')!, null);
  expect(action).toMatchObject({ kind: 'components', next: { id: 'kindlegem' } });
  expect(world.purchasePlan('kindlegem')?.cost).toBeLessThan(
    world.purchasePlan('recurve-bow')!.cost
  );
});

test('a shared subcomponent is protected until a spare copy can cover the other branch', () => {
  const world = shoppingWith(550, ['ruby']);
  const steraks = shopItems.get('steraks')!;
  expect(world.purchaseError('belt')).toBeNull();
  expect(recipeAction(world, steraks, null)).toMatchObject({
    kind: 'components',
    next: { id: 'ruby' },
  });
  expect(world.buy('ruby')).toBeNull();
  world.player.gold = 500;
  expect(recipeAction(world, steraks, steraks.id)).toMatchObject({
    kind: 'components',
    next: { id: 'belt' },
  });
  expect(world.buy('belt')).toBeNull();
  expect(world.purchasePlan('steraks')?.consumed).toHaveLength(2);
});

test('an owned unique item cannot be queued or buy components just because gold masks the lock', () => {
  const world = shoppingWith(1500, ['deathcap']);
  expect(world.purchaseError('deathcap')).toBe('Not enough gold');
  const deathcap = shopItems.get('deathcap')!;
  const locked = {
    kind: 'unavailable',
    state: 'locked',
    reason: `You already own ${deathcap.name}`,
  };
  expect(recipeAction(world, deathcap, null)).toEqual(locked);
  world.hero.x += 1000;
  expect(recipeAction(world, deathcap, null)).toEqual(locked);
});

test('stack and Smite requirements stay locked outside the shop', () => {
  const potion = shopItems.get('health-potion')!;
  const world = shoppingWith(0, Array(5).fill(potion.id));
  world.hero.x += 1000;
  expect(shopItemQuote(world, potion)).toMatchObject({
    state: 'locked',
    reason: 'Maximum 5 Health Potion allowed',
  });
  expect(shopItemQuote(world, shopItems.get('gustwalker')!)).toMatchObject({
    state: 'locked',
    reason: 'Requires Smite',
  });
});

test('shop pings credit owned components and distinguish affordability from range and locks', () => {
  const world = shoppingWith(649.25, ['sword']);
  world.hero.x += 1000;
  expect(world.canShop()).toBe(false);
  const dirk = shopItems.get('dirk')!;
  expect(shopItemPingMessage(world, dirk)).toBe('Serrated Dirk — Need 1 more gold');
  world.player.gold = 650;
  expect(shopItemPingMessage(world, dirk)).toBe('Serrated Dirk — Can afford');
  expect(shopItemPingMessage(world, shopItems.get('gustwalker')!)).toBe(
    'Gustwalker Hatchling — Requires Smite'
  );
});
