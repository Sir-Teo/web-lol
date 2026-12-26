import { ITEM_RECIPES, ITEMS } from '../content/rules';
import type { MatchRole } from '../content/bot-roles';
import type { ExpandedItemEntry } from '../content/expanded-items';
import { companionItemKind } from '../content/companion-items-policy';
import { getExpandedItem } from '../simulation/item-effects';
import { localItemSetId, type ItemSet } from '../storage/item-sets';
import { itemSetSelectionKey } from '../storage/item-set-preference';
import type { ShopCatalogTab } from '../storage/player-settings';
import { itemSetProgress } from './item-set-progress';
import { positionTooltip } from './position-tooltip';
import type { shopItemQuote } from './shop-queue';
import { shopPurchaseControls, shopPurchaseItemId, shopPurchaseLock } from './shop-quickbuy';

const generalViews = [
  ['all', 'All'],
  ['popular', 'Popular'],
] as const;

const classViews = [
  ['fighter', 'Fighter'],
  ['marksman', 'Marksman'],
  ['assassin', 'Assassin'],
  ['mage', 'Mage'],
  ['tank', 'Tank'],
  ['support-class', 'Support'],
] as const;

const categoryViews = [
  ['starter', 'Starter & Consumable'],
  ['boots', 'Boots'],
  ['attack', 'Attack'],
  ['magic', 'Magic'],
  ['defense', 'Defense'],
  ['support', 'Support gear'],
] as const;

const views = [...generalViews, ...classViews, ...categoryViews];

const tabs = [
  ['recommended', 'Recommended'],
  ['all', 'All Items'],
  ['sets', 'Item Sets'],
] as const satisfies readonly (readonly [ShopCatalogTab, string])[];

const tiers = ['Starter', 'Basic', 'Epic', 'Legendary'] as const;
type Item = (typeof ITEMS)[number];
type Tier = (typeof tiers)[number];

const classBuilds = {
  fighter: [
    'blade',
    'dorans-shield',
    'steelcaps',
    'mercs',
    'triforce',
    'black-cleaver',
    'steraks',
    'bork',
  ],
  marksman: [
    'blade',
    'greaves',
    'steelcaps',
    'mercs',
    'infinity-edge',
    'kraken',
    'phantom-dancer',
    'ldr',
    'bloodthirster',
    'bork',
    'triforce',
  ],
  assassin: ['blade', 'ionian-boots', 'mercs', 'youmuus', 'black-cleaver'],
  mage: [
    'dorans-ring',
    'sorc-shoes',
    'ionian-boots',
    'mercs',
    'ludens',
    'zhonyas',
    'void-staff',
    'liandrys',
    'deathcap',
  ],
  tank: [
    'dorans-shield',
    'steelcaps',
    'mercs',
    'sunfire',
    'force-of-nature',
    'thornmail',
    'locket',
  ],
  'support-class': [
    'dorans-ring',
    'ionian-boots',
    'steelcaps',
    'mercs',
    'locket',
    'sunfire',
    'thornmail',
  ],
} as const satisfies Record<(typeof classViews)[number][0], readonly Item['id'][]>;

function withRecipeComponents(ids: Iterable<string>): Set<string> {
  const items = new Set(ids);
  // Set iteration also visits newly added components.
  for (const id of items) {
    for (const component of ITEM_RECIPES[id] ?? []) items.add(component);
  }
  return items;
}

const classItems = new Map<string, ReadonlySet<string>>(
  classViews.map(([id]) => [
    id,
    withRecipeComponents(['health-potion', 'control-ward', ...classBuilds[id]]),
  ])
);

export function shopItemCategory(item: Item) {
  return (
    getExpandedItem(item.id)?.category ??
    (item.id === 'boots'
      ? 'boots'
      : item.id === 'blade' || companionItemKind(item.id)
        ? 'starter'
        : 'component')
  );
}

function itemTier(item: Item, category: ReturnType<typeof shopItemCategory>): Tier {
  if (category === 'starter' || category === 'consumable') return 'Starter';
  if (
    item.id === 'infinity-edge' ||
    item.id === 'deathcap' ||
    category === 'attack' ||
    category === 'magic' ||
    category === 'defense' ||
    category === 'support'
  )
    return 'Legendary';
  return ITEM_RECIPES[item.id] ? 'Epic' : 'Basic';
}

function isRecommended(item: Item, role: MatchRole): boolean {
  return (
    !!getExpandedItem(item.id)?.recommendedRoles?.includes(role) ||
    (role === 'jungle' && !!companionItemKind(item.id)) ||
    (role === 'carry' && (item.id === 'infinity-edge' || item.id === 'blade')) ||
    (role === 'mid' && (item.id === 'chapter' || item.id === 'deathcap'))
  );
}

const laneStarts = {
  top: ['dorans-shield', 'blade', 'boots'],
  jungle: ['blade', 'dorans-shield', 'boots'],
  mid: ['dorans-ring', 'dorans-shield', 'boots'],
  carry: ['blade', 'dorans-shield', 'boots'],
  support: ['dorans-shield', 'dorans-ring', 'boots'],
} satisfies Record<MatchRole, readonly Item['id'][]>;

const stats = [
  ['Attack damage', 'AD', ['damage']],
  ['Attack speed', 'AS', ['attackSpeed']],
  ['Critical strike chance', 'crit', ['criticalChance']],
  ['Life steal', 'lifesteal', ['lifesteal']],
  ['Ability power', 'AP', ['abilityPower']],
  ['Ability haste', 'AH', ['abilityHaste']],
  ['Health', 'HP', ['hp']],
  ['Mana', 'MP', ['mana']],
  ['Armor', '', ['armor']],
  ['Magic resistance', 'MR magic resist', ['magicResist']],
  ['Movement speed', 'MS move speed', ['speed']],
  ['Tenacity', '', ['tenacity']],
  ['Lethality', '', ['lethality']],
  ['Armor penetration', 'armor pen', ['armorPenPercent']],
  ['Magic penetration', 'magic pen', ['magicPenFlat', 'magicPenPercent']],
] as const satisfies readonly (readonly [string, string, readonly (keyof ExpandedItemEntry)[]])[];

type StatField = (typeof stats)[number][2][number];
type SearchItem = Pick<ExpandedItemEntry, 'id' | 'name' | 'description'> &
  Partial<Record<StatField, number>>;

function searchWords(text: string): string[] {
  return (
    text
      .normalize('NFKD')
      .replace(/\p{M}|['’]/gu, '')
      .toLowerCase()
      .match(/[\p{L}\p{N}]+/gu) ?? []
  );
}

const itemIndex = new Map<
  string,
  { item: Item; words: string[]; grantedStats: (typeof stats)[number][] }
>(
  ITEMS.map((item) => {
    const searchable: SearchItem = item;
    const grantedStats = stats.filter(([, , fields]) =>
      fields.some((key) => (searchable[key] ?? 0) > 0)
    );
    const words = searchWords(
      `${item.name} ${item.description} ${grantedStats.map(([label, aliases]) => `${label} ${aliases}`).join(' ')}`
    );
    return [item.id, { item, words, grantedStats }] as const;
  })
);

function matchesItemWords(words: readonly string[], terms: readonly string[]): boolean {
  return terms.every((term) => words.some((word) => word.startsWith(term)));
}

export function makeShopItemSearch(query: string): (id: string) => boolean {
  const terms = searchWords(query);
  return (id) => {
    const entry = itemIndex.get(id);
    return entry !== undefined && matchesItemWords(entry.words, terms);
  };
}

export function shopItemHasStat(id: string, label: (typeof stats)[number][0]): boolean {
  return itemIndex.get(id)?.grantedStats.some(([stat]) => stat === label) ?? false;
}

function itemTile(
  item: Item,
  attributes: string,
  marker = '',
  label: string = item.name,
  caption?: string
): string {
  const name = caption ? `<strong class="shop-suggestion-name">${item.name}</strong>` : '';
  const metadata = caption
    ? `<em class="shop-suggestion-tag">${caption}</em><small class="shop-suggestion-reason"></small>`
    : '';
  return `<button type="button" class="shop-item" ${attributes} aria-label="${label}" aria-controls="shop-details" aria-pressed="false">${name}<img src="assets/icons/${item.icon}.png" alt="">${marker}<b>◆ ${item.price}</b>${shopPurchaseLock}${metadata}</button>`;
}

export function shopCatalogMarkup(role: MatchRole, hasSets: boolean): string {
  const items = ITEMS.map((item) => {
    const category = shopItemCategory(item);
    return {
      item,
      category,
      tier: itemTier(item, category),
      recommended: isRecommended(item, role),
    };
  }).sort((a, b) => a.item.price - b.item.price || a.item.name.localeCompare(b.item.name));

  const starts: readonly Item['id'][] = laneStarts[role];
  const roleCards = items
    .map(({ item, tier, recommended }) => {
      const starter = starts.indexOf(item.id);
      const companion = !!companionItemKind(item.id);
      if (!recommended && starter < 0 && !companion) return '';
      const rank = starter < 0 ? '' : ` data-start-rank="${starter}"`;
      const build = recommended && tier === 'Legendary' ? ' data-build-pick' : '';
      const caption = companion ? 'Jungle companion' : item.id === 'boots' ? 'Movement speed' : tier;
      return itemTile(
        item,
        `data-recommend-buy="${item.id}"${rank}${build}${recommended ? ' data-role-item' : ''}`,
        recommended ? '<span aria-hidden="true">★</span>' : '',
        item.name,
        caption
      );
    })
    .join('');

  return `<section class="shop-catalog-panel" aria-label="Item catalog">
  <div class="shop-catalog-header"${hasSets ? ' data-shop-has-sets' : ''}>
    <div class="shop-catalog-tabs" role="tablist" aria-label="Shop views">
      ${tabs.filter(([id]) => id !== 'sets' || hasSets).map(([id, label]) => `<button type="button" class="shop-tab" id="shop-tab-${id}" role="tab" data-shop-tab="${id}" aria-controls="shop-view-${id}" aria-selected="false" tabindex="-1">${label}</button>`).join('')}
    </div>
    <button type="button" class="menu-button shop-category-btn shop-tier-order" data-shop-reverse aria-label="Swap item order" aria-pressed="false" title="Swap item order: highest tier first">
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 13V3m-3 3 3-3 3 3m3-3v10m-3-3 3 3 3-3"/></svg>
    </button>
  </div>
  <div class="shop-catalog-view" id="shop-view-recommended" role="tabpanel" aria-labelledby="shop-tab-recommended" hidden>
    <div class="shop-recommendations">
      <p class="shop-search-status" role="status"></p>
      <section class="shop-catalog-tier" aria-label="Suggested Items" hidden>
        <h3>Suggested Items</h3>
        <div class="shop-suggestion-grid"></div>
      </section>
      <section class="shop-catalog-tier" aria-label="Role Items">
        <h3>Role Items</h3>
        <div class="shop-tier-grid shop-role-grid">${roleCards}</div>
      </section>
    </div>
  </div>
  <div class="shop-catalog-view" id="shop-view-all" role="tabpanel" aria-labelledby="shop-tab-all">
    <div class="shop-catalog-content">
  <div class="shop-search">
    <div class="shop-search-field">
      <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><circle cx="7" cy="7" r="4.25"/><path d="m10 10 3.5 3.5"/></svg>
      <input type="search" aria-label="Search items" placeholder="Search" autocomplete="off" spellcheck="false">
      <button type="button" aria-label="Clear search" data-shop-clear-search hidden>×</button>
    </div>
    <select class="shop-category-select" aria-label="Item category" data-shop-category-select>
      ${generalViews.map(([id, label]) => `<option value="${id}">${label}</option>`).join('')}
      <optgroup label="Champion class">${classViews.map(([id, label]) => `<option value="${id}">${label}</option>`).join('')}</optgroup>
      <optgroup label="Item type">${categoryViews.map(([id, label]) => `<option value="${id}">${id === 'starter' ? 'Starter' : label}</option>`).join('')}</optgroup>
    </select>
    <button type="button" class="menu-button shop-category-btn" data-shop-stats-toggle aria-expanded="false" aria-controls="shop-stats">Stats</button>
  </div>
  <div data-shop-filters>
  <div id="shop-stats" class="shop-filter-strip" role="group" aria-label="Filter by item stats" hidden>
    <button type="button" class="menu-button shop-category-btn" data-shop-clear-stats disabled>Clear stats</button>
    ${stats.map(([label], index) => `<button type="button" class="menu-button shop-category-btn" data-shop-stat="${index}" aria-pressed="false">${label}</button>`).join('')}
  </div>
  <div class="shop-categories" role="group" aria-label="Item categories">
    ${views.map(([id, label]) => `<button type="button" class="menu-button shop-category-btn" data-shop-category="${id}" aria-pressed="${id === 'all'}">${label}</button>`).join('')}
  </div>
  </div>
  <div class="shop-catalog">
    <p class="shop-search-status" role="status"></p>
    ${tiers
      .map(
        (tier) => `<section class="shop-catalog-tier" aria-label="${tier}">
      <h3>${tier}</h3>
      <div class="shop-tier-grid">
      ${items
        .filter((entry) => entry.tier === tier)
        .map(
          ({ item, category, recommended }) =>
            itemTile(
              item,
              `data-buy="${item.id}" data-item-category="${category}" data-item-recommended="${recommended}"`,
              recommended ? '<span aria-hidden="true">★</span>' : ''
            )
        )
        .join('')}
      </div>
    </section>`
      )
      .join('')}
  </div>
    </div>
  </div>
  ${hasSets ? '<div class="shop-catalog-view" id="shop-view-sets" role="tabpanel" aria-labelledby="shop-tab-sets" hidden><div class="shop-set-header"></div><div class="shop-catalog"></div></div>' : ''}
  </section>`;
}

type CatalogQuotes = ReadonlyMap<string, ReturnType<typeof shopItemQuote>>;
type InspectItem = (id: string, source: HTMLButtonElement) => void;

function mountBlockProgress(
  bar: HTMLElement,
  grid: HTMLElement,
  block: ItemSet['blocks'][number],
  inspect: InspectItem
) {
  const progress = bar.appendChild(document.createElement('span'));
  progress.className = 'shop-set-progress';
  const next = bar.appendChild(document.createElement('button'));
  next.type = 'button';
  next.className = 'shop-set-next';
  next.setAttribute('aria-controls', 'shop-details');
  next.setAttribute('aria-description', `Inspect next item in ${block.type} without buying`);
  next.append('Next');
  const label = next.appendChild(document.createElement('span'));
  let nextId: string | undefined;
  next.onclick = () => {
    if (nextId) inspect(nextId, next);
  };

  const tiles = grid.querySelectorAll<HTMLElement>(':scope > *');
  return (
    inventory: readonly (string | null)[],
    stacks: Readonly<Record<number, number>>,
    quotes: CatalogQuotes
  ) => {
    const { entries, owned, target, unavailable } = itemSetProgress(block, inventory, stacks);
    progress.textContent = target ? `${owned}/${target} owned` : 'Unavailable';
    progress.classList.toggle('complete', owned === target && !unavailable);
    progress.title = unavailable ? `${unavailable} unavailable, excluded from total` : '';
    nextId = undefined;
    entries.forEach((entry, index) => {
      if (!entry) return;
      const tile = tiles[index];
      const id = tile.dataset.setBuy!;
      const { owned, target } = entry;
      const complete = owned === target;
      tile.dataset.setProgress = `Owned ${owned} of ${target} suggested`;
      const badge = tile.querySelector<HTMLElement>('.shop-set-count')!;
      badge.classList.toggle('complete', complete);
      if (complete) badge.textContent = target === 1 ? '✓' : `✓${target}`;
      else if (owned) badge.textContent = `${owned}/${target}`;
      else badge.textContent = target > 1 ? `×${target}` : '';
      if (!nextId && !complete && quotes.get(id)?.state !== 'locked') nextId = id;
    });
    next.hidden = !nextId;
    if (nextId) {
      const name = itemIndex.get(nextId)!.item.name;
      label.textContent = ` · ${name}`;
      next.title = `Inspect ${name}`;
      next.setAttribute('aria-label', `Next · ${name}`);
    }
  };
}

function mountSetView(
  view: HTMLElement,
  sets: readonly ItemSet[],
  selection: string | null,
  onSelect: (key: string) => void,
  inspect: InspectItem
) {
  const header = view.querySelector<HTMLElement>('.shop-set-header')!;
  const catalog = view.querySelector<HTMLElement>('.shop-catalog')!;
  const keys = sets.map(itemSetSelectionKey);
  const updates: ReturnType<typeof mountBlockProgress>[] = [];
  let previous: string | undefined;
  const initial = Math.max(0, selection === null ? -1 : keys.indexOf(selection));
  const render = (set: ItemSet) => {
    updates.length = 0;
    previous = undefined;
    catalog.replaceChildren();
    catalog.scrollTop = 0;
    for (const [index, block] of set.blocks.entries()) {
      const section = catalog.appendChild(document.createElement('section'));
      section.className = 'shop-catalog-tier';
      const bar = section.appendChild(document.createElement('div'));
      bar.className = 'shop-set-bar';
      const heading = bar.appendChild(document.createElement('h3'));
      heading.id = `shop-set-block-${index}`;
      heading.dir = 'auto';
      heading.textContent = block.type;
      section.setAttribute('aria-labelledby', heading.id);
      if (!block.items.length) {
        section.appendChild(document.createElement('p')).textContent = 'No items in this block.';
        continue;
      }
      const grid = section.appendChild(document.createElement('div'));
      grid.className = 'shop-tier-grid';
      grid.innerHTML = block.items.map(({ id, count }) => {
        const local = localItemSetId(id);
        const entry = local && itemIndex.get(local);
        if (!entry)
          return `<div class="shop-set-unavailable" role="img" aria-label="Item ${id} is not available in this shop" title="Item ${id} is not available in this shop"><span aria-hidden="true">?</span><small aria-hidden="true">#${id}</small></div>`;
        return itemTile(
          entry.item,
          `data-set-buy="${entry.item.id}"`,
          '<span class="shop-set-count" aria-hidden="true"></span>',
          count > 1 ? `${entry.item.name}, ${count} suggested` : entry.item.name
        );
      }).join('');
      updates.push(mountBlockProgress(bar, grid, block, inspect));
    }
  };
  if (sets.length === 1) {
    const title = header.appendChild(document.createElement('h3'));
    title.dir = 'auto';
    title.title = title.textContent = sets[0].title;
  } else {
    const picker = header.appendChild(document.createElement('select'));
    picker.className = 'shop-set-select';
    picker.setAttribute('aria-label', 'Choose item set');
    picker.dir = 'auto';
    for (const set of sets) picker.appendChild(document.createElement('option')).textContent = set.title;
    picker.selectedIndex = initial;
    picker.addEventListener('change', () => {
      const index = picker.selectedIndex;
      if (index < 0) return;
      render(sets[index]);
      onSelect(keys[index]);
    });
  }
  render(sets[initial]);
  return (
    inventory: readonly (string | null)[],
    quotes: CatalogQuotes,
    stacks: Readonly<Record<number, number>> = {}
  ) => {
    // Gold and range change frequently, but only inventory and locks affect the checklist.
    let snapshot = inventory.map((id, slot) => `${id}:${stacks[slot] ?? 1}`).join('|');
    for (const [id, quote] of quotes) if (quote.state === 'locked') snapshot += `/${id}`;
    if (snapshot === previous) return;
    previous = snapshot;
    for (const update of updates) update(inventory, stacks, quotes);
  };
}

function mountRecommended(view: HTMLElement) {
  const catalog = view.querySelector<HTMLElement>('.shop-recommendations')!;
  const status = catalog.querySelector<HTMLElement>('.shop-search-status')!;
  const suggestions = catalog.querySelector<HTMLElement>('.shop-suggestion-grid')!;
  const roleGrid = catalog.querySelector<HTMLElement>('.shop-role-grid')!;
  const cards = [...roleGrid.querySelectorAll<HTMLButtonElement>('[data-recommend-buy]')];
  const starts = cards
    .filter((card) => card.dataset.startRank !== undefined)
    .sort((a, b) => Number(a.dataset.startRank) - Number(b.dataset.startRank));
  const companions = cards.filter((card) => companionItemKind(shopPurchaseItemId(card)));
  const builds = cards.filter((card) => card.hasAttribute('data-build-pick'));
  let picks: HTMLButtonElement[] = [];
  let terms: string[] = [];

  const render = () => {
    const focused = document.activeElement;
    const featured = terms.length ? [] : picks;
    suggestions.parentElement!.hidden = !featured.length;
    // Keep the same buttons when cards move so inspection and pending purchase references stay valid.
    let next: ChildNode | null = null;
    for (const card of [...featured].reverse()) {
      if (card.parentElement !== suggestions || card.nextSibling !== next)
        suggestions.insertBefore(card, next);
      card.hidden = false;
      next = card;
    }
    let hasRoleItems = false;
    next = null;
    for (let index = cards.length - 1; index >= 0; index--) {
      const card = cards[index];
      if (featured.includes(card)) continue;
      if (card.parentElement !== roleGrid || card.nextSibling !== next)
        roleGrid.insertBefore(card, next);
      next = card;
      const { words } = itemIndex.get(shopPurchaseItemId(card))!;
      const searchable =
        card.hasAttribute('data-role-item') ||
        (terms.length > 0 && (starts.includes(card) || picks.includes(card)));
      card.hidden = !searchable || !matchesItemWords(words, terms);
      hasRoleItems ||= !card.hidden;
    }
    roleGrid.parentElement!.hidden = !hasRoleItems;
    const message = featured.length || hasRoleItems ? '' : 'No items match. Try another search.';
    if (status.textContent !== message) status.textContent = message;
    if (focused instanceof HTMLButtonElement && cards.includes(focused)) {
      if (focused.hidden) view.querySelector<HTMLInputElement>('input[type="search"]')?.focus();
      else if (document.activeElement !== focused) focused.focus({ preventScroll: true });
    }
  };

  return {
    search(next: string[]) {
      terms = next;
      render();
      catalog.scrollTop = 0;
    },
    update(
      inventory: readonly (string | null)[],
      hasCompanion: boolean,
      hasSmite: boolean,
      quotes: CatalogQuotes
    ) {
      const starting =
        !hasCompanion &&
        !inventory.some((id) => id !== null && getExpandedItem(id)?.category !== 'consumable');
      const available = (card: HTMLButtonElement) =>
        quotes.get(shopPurchaseItemId(card))!.state !== 'locked';
      const credit = (card: HTMLButtonElement) => {
        const id = shopPurchaseItemId(card);
        return itemIndex.get(id)!.item.price - quotes.get(id)!.cost;
      };
      const next =
        hasSmite && !hasCompanion
          ? companions.filter(available)
          : starting
            ? starts.filter(available)
            : builds
                .filter((card) => available(card) && !inventory.includes(shopPurchaseItemId(card)))
                .sort((a, b) => credit(b) - credit(a))
                .slice(0, 3);
      for (const card of next) {
        const reason = card.querySelector<HTMLElement>('.shop-suggestion-reason')!;
        const text =
          credit(card) > 0 ? 'Uses owned components' : starting ? 'Opening purchase' : 'For your role';
        if (reason.textContent !== text) reason.textContent = text;
      }
      if (next.length === picks.length && next.every((card, index) => card === picks[index])) return;
      picks = next;
      render();
    },
  };
}

export function mountShopCatalog(
  shop: HTMLElement,
  initialTab: ShopCatalogTab,
  saveTab: (tab: ShopCatalogTab) => void,
  itemSets: readonly ItemSet[],
  setSelection: string | null,
  selectSet: (key: string) => void,
  inspect: InspectItem
) {
  const panel = shop.querySelector<HTMLElement>('.shop-catalog-panel')!;
  const content = panel.querySelector<HTMLElement>('.shop-catalog-content')!;
  const activeTabs = tabs.flatMap(([id]) => {
    const button = panel.querySelector<HTMLButtonElement>(`#shop-tab-${id}`);
    return button ? [{ id, button, view: panel.querySelector<HTMLElement>(`#shop-view-${id}`)! }] : [];
  });
  const setView = activeTabs.find(({ id }) => id === 'sets')?.view;
  const refreshSets = setView
    ? mountSetView(setView, itemSets, setSelection, selectSet, inspect)
    : null;
  const recommendedView = panel.querySelector<HTMLElement>('#shop-view-recommended')!;
  const recommended = mountRecommended(recommendedView);
  const filters = panel.querySelector<HTMLElement>('[data-shop-filters]')!;
  const reverse = panel.querySelector<HTMLButtonElement>('[data-shop-reverse]')!;
  const searchControls = content.querySelector<HTMLElement>('.shop-search')!;
  const search = panel.querySelector<HTMLInputElement>('input[type="search"]')!;
  const catalog = content.querySelector<HTMLElement>('.shop-catalog')!;
  const status = catalog.querySelector<HTMLElement>('.shop-search-status')!;
  const categoryButtons = [...panel.querySelectorAll<HTMLButtonElement>('[data-shop-category]')];
  const categorySelect = panel.querySelector<HTMLSelectElement>('[data-shop-category-select]')!;
  const statButtons = [...panel.querySelectorAll<HTMLButtonElement>('[data-shop-stat]')];
  const filterStrip = panel.querySelector<HTMLElement>('#shop-stats')!;
  const toggle = panel.querySelector<HTMLButtonElement>('[data-shop-stats-toggle]')!;
  const clearSearch = panel.querySelector<HTMLButtonElement>('[data-shop-clear-search]')!;
  const clearStats = panel.querySelector<HTMLButtonElement>('[data-shop-clear-stats]')!;
  const groups = [...catalog.querySelectorAll<HTMLElement>('.shop-catalog-tier')!].map(
    (section) => ({
      section,
      cards: [...section.querySelectorAll<HTMLButtonElement>('[data-buy]')],
    })
  );
  const popular = withRecipeComponents(
    Array.from(
      catalog.querySelectorAll<HTMLButtonElement>('[data-item-recommended="true"]'),
      (card) => card.dataset.buy!
    )
  );
  const active = new Set<(typeof stats)[number]>();
  let category = 'all',
    tab = initialTab,
    reversed = false;
  const refreshTooltip = mountCatalogTooltip(shop, panel);

  const updateResults = () => {
    clearSearch.hidden = search.value.length === 0;
    const terms = searchWords(search.value);
    if (tab === 'recommended') {
      recommended.search(terms);
      refreshTooltip();
      return;
    }
    const selectedStats = [...active];
    const viewItems = category === 'popular' ? popular : classItems.get(category);
    let matches = false;
    for (const { section, cards } of groups) {
      for (const card of cards) {
        const id = card.dataset.buy!;
        const { words, grantedStats } = itemIndex.get(id)!;
        const itemCategory = card.dataset.itemCategory;
        const visible =
          (viewItems
            ? viewItems.has(id)
            : category === 'all' ||
              itemCategory === category ||
              (category === 'starter' && itemCategory === 'consumable')) &&
          selectedStats.every((stat) => grantedStats.includes(stat));
        card.hidden = !visible || !matchesItemWords(words, terms);
      }
      section.hidden = cards.every((card) => card.hidden);
      matches ||= !section.hidden;
    }
    catalog.scrollTop = 0;
    const message = matches ? '' : 'No items match. Try another search or filter.';
    if (status.textContent !== message) status.textContent = message;
    refreshTooltip();
  };

  const selectTab = (next: ShopCatalogTab) => {
    tab = next;
    for (const { id, button, view } of activeTabs) {
      button.setAttribute('aria-selected', String(id === tab));
      button.tabIndex = id === tab ? 0 : -1;
      view.hidden = id !== tab;
    }
    if (tab === 'recommended') recommendedView.prepend(searchControls);
    else if (tab === 'all') content.prepend(searchControls);
    filters.hidden = reverse.hidden = toggle.hidden = categorySelect.hidden = tab !== 'all';
    if (tab === 'sets') refreshTooltip();
    else updateResults();
  };
  selectTab(initialTab === 'sets' && !setView ? 'all' : initialTab);
  activeTabs.forEach(({ button, id }, index) => {
    button.addEventListener('click', () => {
      if (tab !== id) {
        selectTab(id);
        saveTab(id);
      }
    });
    button.addEventListener('keydown', (event) => {
      const next =
        event.key === 'Home'
          ? activeTabs[0]
          : event.key === 'End'
            ? activeTabs.at(-1)
            : event.key === 'ArrowLeft' || event.key === 'ArrowRight'
              ? activeTabs[
                  (index + (event.key === 'ArrowLeft' ? -1 : 1) + activeTabs.length) %
                    activeTabs.length
                ]
              : null;
      if (!next) return;
      event.preventDefault();
      next.button.click();
      next.button.focus();
    });
  });
  reverse.addEventListener('click', () => {
    reversed = !reversed;
    reverse.setAttribute('aria-pressed', String(reversed));
    reverse.title = `Swap item order: ${reversed ? 'lowest' : 'highest'} tier first`;
    const ordered = reversed ? [...groups].reverse() : groups;
    catalog.append(...ordered.map(({ section }) => section));
    catalog.scrollTop = 0;
    refreshTooltip();
  });

  const updateStats = () => {
    statButtons.forEach((button, index) =>
      button.setAttribute('aria-pressed', String(active.has(stats[index])))
    );
    toggle.textContent = active.size ? `Stats (${active.size})` : 'Stats';
    clearStats.disabled = !active.size;
    updateResults();
  };

  search.addEventListener('input', updateResults);
  clearSearch.addEventListener('click', () => {
    search.value = '';
    search.focus();
    updateResults();
  });
  toggle.addEventListener('click', () => {
    filterStrip.hidden = !filterStrip.hidden;
    toggle.setAttribute('aria-expanded', String(!filterStrip.hidden));
  });
  clearStats.addEventListener('click', () => {
    active.clear();
    toggle.focus();
    updateStats();
  });
  statButtons.forEach((button, index) => {
    button.addEventListener('click', () => {
      const stat = stats[index];
      if (!active.delete(stat)) active.add(stat);
      updateStats();
    });
  });
  const selectCategory = (next: string) => {
    category = next;
    categorySelect.value = next;
    for (const option of categoryButtons)
      option.setAttribute('aria-pressed', String(option.dataset.shopCategory === next));
    updateResults();
  };
  categorySelect.addEventListener('change', () => selectCategory(categorySelect.value));
  for (const button of categoryButtons)
    button.addEventListener('click', () => selectCategory(button.dataset.shopCategory!));
  return (
    inventory: readonly (string | null)[],
    hasCompanion: boolean,
    hasSmite: boolean,
    quotes: CatalogQuotes,
    stacks?: Readonly<Record<number, number>>
  ) => {
    refreshSets?.(inventory, quotes, stacks);
    recommended.update(inventory, hasCompanion, hasSmite, quotes);
    refreshTooltip();
  };
}

function mountCatalogTooltip(shop: HTMLElement, panel: HTMLElement): () => void {
  const tip = document.createElement('div');
  tip.className = 'tooltip shop-catalog-tooltip';
  tip.id = 'shop-catalog-tooltip';
  tip.setAttribute('role', 'tooltip');
  tip.hidden = true;
  tip.innerHTML =
    '<strong></strong><div class="tooltip-meta"></div><p></p><small class="shop-tooltip-suggestion" hidden></small><small class="shop-tooltip-availability"></small>';
  shop.append(tip);
  const name = tip.querySelector('strong')!;
  const price = tip.querySelector<HTMLElement>('.tooltip-meta')!;
  const effect = tip.querySelector('p')!;
  const suggestion = tip.querySelector<HTMLElement>('.shop-tooltip-suggestion')!;
  const availability = tip.querySelector<HTMLElement>('.shop-tooltip-availability')!;
  const itemButton = (target: EventTarget | null) =>
    target instanceof Element ? target.closest<HTMLButtonElement>(shopPurchaseControls) : null;
  let hovered: HTMLButtonElement | null = null;
  let focused: HTMLButtonElement | null = null;
  let owner: HTMLButtonElement | null = null;
  const visible = (button: HTMLButtonElement | null) => {
    const box = button?.getBoundingClientRect();
    const clip = button?.closest('.shop-catalog, .shop-recommendations')?.getBoundingClientRect();
    return box && clip && box.width && box.bottom > clip.top && box.top < clip.bottom
      ? button
      : null;
  };
  const refresh = () => {
    const current = visible(hovered) ?? visible(focused);
    if (owner !== current) {
      owner?.removeAttribute('aria-describedby');
      owner = current;
      owner?.setAttribute('aria-describedby', tip.id);
      // Filtering can move a focused tile without resizing the panel. Check its
      // final position after focus and the browser's scroll adjustment settle.
      if (owner) {
        const anchor = owner;
        requestAnimationFrame(() => {
          if (owner === anchor && anchor.isConnected) positionTooltip(tip, anchor, 8);
        });
      }
    }
    if (!owner) {
      tip.hidden = true;
      return;
    }
    const { item } = itemIndex.get(shopPurchaseItemId(owner))!;
    const text =
      owner.dataset.purchaseState === 'locked'
        ? 'Item unavailable'
        : owner.querySelector('b')!.textContent;
    const reason = owner.dataset.purchaseReason ?? '';
    const featured = owner.closest('.shop-suggestion-grid')
      ? owner.querySelector('.shop-suggestion-reason')!.textContent
      : owner.dataset.setProgress ?? '';
    if (name.textContent !== item.name) name.textContent = item.name;
    if (price.textContent !== text) price.textContent = text;
    if (effect.textContent !== item.description) effect.textContent = item.description;
    if (suggestion.textContent !== featured) suggestion.textContent = featured;
    suggestion.hidden = !featured;
    if (availability.textContent !== reason) availability.textContent = reason;
    availability.hidden = !reason;
    tip.hidden = false;
    positionTooltip(tip, owner, 8);
  };
  // A fixed tooltip can drift when the grid reflows or a font finishes loading.
  // Re-anchor it after layout, including while the match is paused.
  const layout = new ResizeObserver(() => {
    if (shop.isConnected) refresh();
    else layout.disconnect();
  });
  layout.observe(panel);
  layout.observe(tip);
  panel.addEventListener('pointerover', (event) => {
    if (event.pointerType !== 'mouse') return;
    hovered = itemButton(event.target);
    refresh();
  });
  panel.addEventListener('pointerout', (event) => {
    hovered = itemButton(event.relatedTarget);
    refresh();
  });
  panel.addEventListener('focusin', (event) => {
    focused = itemButton(event.target);
    refresh();
  });
  panel.addEventListener('focusout', (event) => {
    focused = itemButton(event.relatedTarget);
    refresh();
  });
  panel.addEventListener('scroll', refresh, true);
  return refresh;
}
