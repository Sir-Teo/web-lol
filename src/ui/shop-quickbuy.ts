import { getExpandedItem } from '../simulation/item-effects';
import { TRINKETS, type TrinketKind } from '../content/trinkets';
import type { PlayerSettings, ShopQuickbuyPanel } from '../storage/player-settings';
import { shopItems } from './shop-queue';

const quickbuyGroups = [
  ['consumables', 'Consumables'],
  ['boots', 'Boots'],
  ['inventory', 'Inventory'],
] as const;

const consumables = [...shopItems.values()].filter(
  (item) => getExpandedItem(item.id)?.category === 'consumable'
);
const boots = [
  shopItems.get('boots')!,
  ...[...shopItems.values()].filter((item) => getExpandedItem(item.id)?.category === 'boots'),
];

export const shopPurchaseControls =
  '[data-buy], [data-quick-buy], [data-set-buy], [data-recommend-buy]';

export const shopPurchaseItemId = (button: HTMLButtonElement) =>
  (button.dataset.buy ?? button.dataset.quickBuy ?? button.dataset.setBuy ?? button.dataset.recommendBuy)!;

export const shopPurchaseLock = `<svg class="shop-purchase-lock" viewBox="3 1 10 13" aria-hidden="true" focusable="false" hidden><path d="M5 7V5a3 3 0 0 1 6 0v2M4 7h8v6H4zM8 9v2"/></svg>`;

export function updateShopTilePrice(button: HTMLButtonElement, label: string, locked: boolean) {
  const price = button.querySelector('b')!;
  if (price.textContent !== label) price.textContent = label;
  if (price.hidden !== locked) price.hidden = locked;
  button.querySelector('.shop-purchase-lock')!.toggleAttribute('hidden', !locked);
}

function quickItem(item: (typeof boots)[number], extra: boolean): string {
  return `<button type="button" class="shop-quick-icon shop-quick-item" data-quick-buy="${item.id}"${extra ? ' data-quick-extra' : ''} aria-label="${item.name}" aria-controls="shop-details" aria-pressed="false"><img src="assets/icons/${item.icon}.png" alt=""><b aria-hidden="true"></b>${shopPurchaseLock}</button>`;
}

function quickSection(group: ShopQuickbuyPanel, name: string, content: string): string {
  return `<section id="shop-${group}" class="shop-quick-section" aria-label="${group === 'inventory' ? 'Owned items' : name}">
    <header>
      <h3>${name}</h3>
      <button type="button" class="shop-quick-toggle" data-quick-toggle aria-expanded="false" aria-controls="shop-${group}-items">${group === 'inventory' ? '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 2h12v12H2zM2 8h12M8 2v12"/></svg>' : ''}${name}</button>
      <button type="button" class="shop-quick-pin" data-quick-pin aria-label="Pin ${name}" aria-pressed="false" title="Pin ${name}">
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 2h6l-1 5 2 3H4l2-3-1-5Zm3 8v4"/></svg>
      </button>
    </header>
    ${content}
  </section>`;
}

export const shopQuickbuyRail = `<aside class="shop-quick" aria-label="Quick access">
  ${quickSection(
    'consumables',
    'Consumables',
    `<div id="shop-consumables-items" class="shop-quick-slots">
      ${consumables.map((item, index) => quickItem(item, index >= 3)).join('')}
      ${(Object.keys(TRINKETS) as TrinketKind[])
        .map(
          (kind, index) =>
            `<button type="button" class="shop-quick-icon shop-quick-item" data-trinket="${kind}"${index + consumables.length >= 3 ? ' data-quick-extra' : ''} aria-label="${TRINKETS[kind].name}"><img src="assets/icons/${TRINKETS[kind].icon}.png" alt=""><b aria-hidden="true">Free</b>${shopPurchaseLock}</button>`
        )
        .join('')}
    </div>`
  )}
  ${quickSection(
    'boots',
    'Boots',
    `<div id="shop-boots-items" class="shop-quick-slots">${boots.map((item, index) => quickItem(item, index >= 3)).join('')}</div>`
  )}
  ${quickSection(
    'inventory',
    'Inventory',
    `<div id="shop-inventory-items" data-quick-extra>
      <div class="shop-owned shop-quick-slots"></div>
      <button type="button" class="menu-button shop-category-btn" data-confirm-sale disabled>Sell</button>
    </div>`
  )}
</aside>`;

export const shopQuickbuyNavigation = `<div class="shop-quick-nav">
  <button type="button" class="menu-button shop-category-btn" data-shop-quick="trade" aria-expanded="false" aria-controls="shop-consumables shop-boots">Quickbuy</button>
  <button type="button" class="menu-button shop-category-btn" data-shop-quick="inventory" aria-expanded="false" aria-controls="shop-inventory">Inventory</button>
</div>`;

export function shopInventoryControl(shop: HTMLElement): HTMLButtonElement {
  const compact = shop.querySelector<HTMLButtonElement>('[data-shop-quick="inventory"]')!;
  return compact.getClientRects().length
    ? compact
    : shop.querySelector<HTMLButtonElement>('#shop-inventory [data-quick-toggle]')!;
}

export function mountShopQuickbuy(
  shop: HTMLElement,
  pins: PlayerSettings['shopQuickbuyPins'],
  savePin: (group: ShopQuickbuyPanel, pinned: boolean) => void
) {
  const panels = shop.querySelector<HTMLElement>('.shop-panels')!;
  const compactTrade = shop.querySelector<HTMLButtonElement>('[data-shop-quick="trade"]')!;
  const compactInventory = shop.querySelector<HTMLButtonElement>('[data-shop-quick="inventory"]')!;
  const syncCompact = () => {
    const { quick } = panels.dataset;
    const viewingRecipe = panels.classList.contains('shop-recipe-expanded');
    compactTrade.setAttribute('aria-expanded', String(quick === 'trade' && !viewingRecipe));
    compactInventory.setAttribute('aria-expanded', String(quick === 'inventory'));
  };
  const setCompact = (mode?: 'trade' | 'inventory') => {
    if (mode && panels.classList.contains('shop-recipe-expanded'))
      panels.querySelector<HTMLButtonElement>('[data-close-recipe]')!.click();
    if (mode) panels.dataset.quick = mode;
    else delete panels.dataset.quick;
    syncCompact();
  };
  for (const [mode, button] of [
    ['trade', compactTrade],
    ['inventory', compactInventory],
  ] as const) {
    button.addEventListener('click', () => {
      setCompact(button.getAttribute('aria-expanded') === 'true' ? undefined : mode);
      button.focus();
    });
  }

  const openPanels = new Map<ShopQuickbuyPanel, () => void>();
  for (const [group, name] of quickbuyGroups) {
    const section = panels.querySelector<HTMLElement>(`#shop-${group}`)!;
    const toggle = section.querySelector<HTMLButtonElement>('[data-quick-toggle]')!;
    const pin = section.querySelector<HTMLButtonElement>('[data-quick-pin]')!;
    let pinned = pins[group];
    let hovering = false;
    let opened = false;
    let suppressHover = false;
    const refresh = (focus = document.activeElement) => {
      // Do not hide a focused slot when the pointer leaves the panel.
      const focusInExtra = !!focus?.closest('[data-quick-extra]') && section.contains(focus);
      const expanded = pinned || opened || (hovering && !suppressHover) || focusInExtra;
      section.toggleAttribute('data-expanded', expanded);
      toggle.setAttribute('aria-expanded', String(expanded));
      toggle.setAttribute('aria-disabled', String(pinned));
      pin.setAttribute('aria-pressed', String(pinned));
      pin.title = pinned ? `Unpin ${name}` : `Pin ${name}`;
    };
    section.addEventListener('pointerenter', (event) => {
      if (event.pointerType !== 'mouse') return;
      hovering = true;
      refresh();
    });
    section.addEventListener('pointerleave', (event) => {
      if (event.pointerType !== 'mouse') return;
      hovering = false;
      suppressHover = false;
      refresh();
    });
    section.addEventListener('focusout', (event) =>
      refresh(event.relatedTarget instanceof Element ? event.relatedTarget : null)
    );
    toggle.addEventListener('click', () => {
      if (pinned) return;
      opened = !opened;
      suppressHover = !opened;
      refresh();
    });
    pin.addEventListener('click', () => {
      pinned = !pinned;
      opened = false;
      savePin(group, pinned);
      refresh();
    });
    refresh();
    openPanels.set(group, () => {
      opened = true;
      refresh();
    });
  }

  return {
    openInventory: () => {
      if (compactInventory.getClientRects().length) setCompact('inventory');
      else openPanels.get('inventory')!();
    },
    syncCompact,
  };
}
