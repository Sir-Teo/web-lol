import { ITEMS, ITEM_RECIPES } from '../content/rules';
import type { World } from '../simulation/world';
import { recipeAction, shopItemQuote, shopItems as items, type RecipeAction } from './shop-queue';
import { shopPurchaseControls, shopPurchaseItemId } from './shop-quickbuy';

type Item = (typeof ITEMS)[number];
const MAX_UPGRADE_SLOTS = 7;
const upgrades = new Map<string, Item[]>();
for (const item of ITEMS) {
  for (const component of new Set(ITEM_RECIPES[item.id] ?? [])) {
    const parents = upgrades.get(component) ?? [];
    parents.push(item);
    upgrades.set(component, parents);
  }
}

export type ShopRecipeSelection = { root: string; path: string };

const unavailableCaption = {
  locked: 'Item Unavailable',
  gold: 'Not Enough Gold',
  range: 'Too Far From Shop',
};

export const shopRecipePanel = `<section class="shop-details" id="shop-details" aria-labelledby="shop-details-title" hidden>
  <header class="shop-details-header">
    <h3 id="shop-details-title"></h3>
    <button type="button" class="menu-button shop-category-btn" data-expand-recipe aria-controls="shop-recipe-scroll" aria-expanded="false" aria-label="View recipe">Recipe</button>
    <button type="button" class="menu-button shop-category-btn" data-close-recipe>Back to items</button>
  </header>
  <div class="shop-details-scroll" id="shop-recipe-scroll">
    <h4>Builds Into</h4>
    <div class="shop-recipe-upgrades" role="group" aria-label="Builds Into">
      <div class="shop-recipe-upgrade-row"></div>
      <div class="shop-recipe-upgrade-list" id="shop-recipe-more-upgrades" role="group" aria-label="Additional upgrades" hidden></div>
    </div>
    <h4>Recipe</h4>
    <div class="shop-recipe-diagram"></div>
    <div class="shop-recipe-description">
      <h4 id="shop-recipe-item"></h4>
      <span class="shop-recipe-total"></span>
      <p class="shop-recipe-effect"></p>
    </div>
  </div>
  <footer class="shop-recipe-footer">
    <button type="button" class="primary-button" data-purchase-recipe aria-describedby="shop-recipe-reason"><span class="shop-recipe-action-label"><span class="shop-recipe-purchase-verb"></span><span class="shop-recipe-action-name"></span></span><span class="shop-recipe-action-price" hidden></span></button>
    <p id="shop-recipe-reason" hidden></p>
  </footer>
</section>`;

function itemIcon(item: Item): string {
  return `<img src="assets/icons/${item.icon}.png" alt="">`;
}

function recipeBranch(id: string, path: string, showCredits: boolean): string {
  const item = items.get(id)!;
  const children = ITEM_RECIPES[id] ?? [];
  const direct = showCredits && /^0\.\d+$/.test(path);
  const credit = direct ? '<span class="shop-recipe-credit" aria-hidden="true" hidden>✓</span>' : '';
  return `<li class="shop-recipe-branch"><button type="button" class="shop-recipe-icon" data-recipe-path="${path}" data-recipe-id="${id}"${direct ? ' data-direct-component' : ''} aria-pressed="false" aria-label="${item.name}" title="${item.name}">${itemIcon(item)}${credit}</button>${
    children.length
      ? `<ul class="shop-recipe-children" role="list">${children.map((component, index) => recipeBranch(component, `${path}.${index}`, showCredits)).join('')}</ul>`
      : ''
  }</li>`;
}

export function itemRecipeTreeMarkup(id: string, showCredits = false): string {
  return `<ul class="shop-recipe-tree" role="list" aria-label="Recipe">${recipeBranch(id, '0', showCredits)}</ul>`;
}

export function mountShopRecipe(
  panels: HTMLElement,
  initial: ShopRecipeSelection | null,
  options: {
    world: () => World;
    busy: () => boolean;
    queued: () => string | null;
    componentShortcuts: () => boolean;
    activate: (id: string, action: RecipeAction, button: HTMLButtonElement) => void;
    select: (selection: ShopRecipeSelection | null) => void;
    syncQuickbuy: () => void;
  }
) {
  const panel = panels.querySelector<HTMLElement>('.shop-details')!;
  const title = panel.querySelector<HTMLElement>('#shop-details-title')!;
  const expand = panel.querySelector<HTMLButtonElement>('[data-expand-recipe]')!;
  const back = panel.querySelector<HTMLButtonElement>('[data-close-recipe]')!;
  const purchase = panel.querySelector<HTMLButtonElement>('[data-purchase-recipe]')!;
  const actionName = purchase.querySelector<HTMLElement>('.shop-recipe-action-name')!;
  const purchaseVerb = purchase.querySelector<HTMLElement>('.shop-recipe-purchase-verb')!;
  const actionPrice = purchase.querySelector<HTMLElement>('.shop-recipe-action-price')!;
  const reason = panel.querySelector<HTMLElement>('#shop-recipe-reason')!;
  const name = panel.querySelector<HTMLElement>('#shop-recipe-item')!;
  const total = panel.querySelector<HTMLElement>('.shop-recipe-total')!;
  const effect = panel.querySelector<HTMLElement>('.shop-recipe-effect')!;
  const buildsInto = panel.querySelector<HTMLElement>('.shop-recipe-upgrades')!;
  const upgradeRow = buildsInto.querySelector<HTMLElement>('.shop-recipe-upgrade-row')!;
  const extraUpgrades = buildsInto.querySelector<HTMLElement>('#shop-recipe-more-upgrades')!;
  const scroll = panel.querySelector<HTMLElement>('.shop-details-scroll')!;
  const diagram = panel.querySelector<HTMLElement>('.shop-recipe-diagram')!;
  const recommended = new Set(
    Array.from(
      panels.querySelectorAll<HTMLButtonElement>('[data-item-recommended="true"]'),
      shopPurchaseItemId
    )
  );
  let branchButtons: HTMLButtonElement[] = [];
  let root: Item | null = null;
  let selected: Item | null = null;
  let opener: HTMLButtonElement | null = null;

  const upgradesToggle = () => upgradeRow.querySelector<HTMLButtonElement>('[data-more-upgrades]')!;
  const setUpgradesExpanded = (expanded: boolean) => {
    if (extraUpgrades.hidden === !expanded) return;
    upgradesToggle().setAttribute('aria-expanded', String(expanded));
    extraUpgrades.hidden = !expanded;
    if (expanded) extraUpgrades.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };
  const upgradeIcon = (item: Item) => {
    const star = recommended.has(item.id)
      ? '<span class="shop-recipe-recommended" aria-hidden="true">★</span>'
      : '';
    return `<button type="button" class="shop-recipe-icon" data-recipe-upgrade="${item.id}" aria-label="Inspect ${item.name}" title="${item.name}">${itemIcon(item)}${star}</button>`;
  };

  const syncSelection = () => {
    for (const card of panels.querySelectorAll<HTMLButtonElement>(shopPurchaseControls)) {
      card.setAttribute('aria-pressed', String(!panel.hidden && shopPurchaseItemId(card) === selected?.id));
    }
  };

  const refresh = () => {
    if (panel.hidden || !selected || !root) return;
    const world = options.world();
    const quote = shopItemQuote(world, selected);
    const action = recipeAction(world, selected, options.queued(), 'button', quote);
    const busy = options.busy();
    const unavailable = busy || action.kind === 'unavailable' || action.kind === 'queued';
    const label = busy
      ? 'Preparing Purchase…'
      : action.kind === 'unavailable'
        ? unavailableCaption[action.state]
        : action.kind === 'components'
          ? 'Purchase Components'
          : action.kind === 'replace'
            ? 'Replace Queued Item'
            : action.kind === 'queue'
              ? `Queue ${selected.name}`
              : action.kind === 'queued'
                ? 'Item Queued'
                : selected.name;
    const price = action.kind === 'purchase' && !busy ? ` · ◆ ${quote.cost}` : '';
    const remaining = `◆ ${quote.cost} remaining`;
    const hint =
      busy || action.kind === 'purchase'
        ? ''
        : action.kind === 'unavailable'
          ? quote.state === 'range'
            ? 'Return to your fountain'
            : action.reason
          : action.kind === 'queue'
            ? remaining
            : `${selected.name} · ${remaining}`;
    if (actionName.textContent !== label) actionName.textContent = label;
    const verb = price ? 'Purchase ' : '';
    if (purchaseVerb.textContent !== verb) purchaseVerb.textContent = verb;
    if (actionPrice.textContent !== price) actionPrice.textContent = price;
    if (actionPrice.hidden !== !price) actionPrice.hidden = !price;
    const accessibleLabel = verb + label + price;
    if (purchase.title !== accessibleLabel) {
      purchase.title = accessibleLabel;
      purchase.setAttribute('aria-label', accessibleLabel);
    }
    if (purchase.getAttribute('aria-disabled') !== String(unavailable))
      purchase.setAttribute('aria-disabled', String(unavailable));
    if (reason.textContent !== hint) reason.textContent = hint;
    if (reason.title !== hint) reason.title = hint;
    if (reason.hidden !== !hint) reason.hidden = !hint;

    const rootPlan = root === selected ? quote : world.purchasePlan(root.id)!;
    const credited = new Map<string, number>();
    for (const slot of rootPlan.consumed) {
      const id = world.player.inventory[slot]!;
      credited.set(id, (credited.get(id) ?? 0) + 1);
    }
    for (const button of branchButtons) {
      if (!button.hasAttribute('data-direct-component')) continue;
      const id = button.dataset.recipeId!;
      const quantity = credited.get(id) ?? 0;
      const badge = button.querySelector<HTMLElement>('.shop-recipe-credit')!;
      if (badge.hidden !== !quantity) {
        badge.hidden = !quantity;
        const label = `${items.get(id)!.name}${quantity ? `, owned and counted toward ${root.name}` : ''}`;
        button.setAttribute('aria-label', label);
        button.title = label;
      }
      if (quantity) credited.set(id, quantity - 1);
    }
  };

  const selectBranch = (button: HTMLButtonElement) => {
    selected = items.get(button.dataset.recipeId!)!;
    options.select({ root: root!.id, path: button.dataset.recipePath! });
    syncSelection();
    for (const branch of branchButtons)
      branch.setAttribute('aria-pressed', String(branch === button));
    name.textContent = selected.name;
    total.textContent = `◆ ${selected.price} total`;
    effect.textContent = selected.description;

    const parents = upgrades.get(selected.id) ?? [];
    const ordered = [...parents].sort(
      (a, b) => Number(recommended.has(b.id)) - Number(recommended.has(a.id))
    );
    const overflow =
      ordered.length > MAX_UPGRADE_SLOTS ? ordered.slice(MAX_UPGRADE_SLOTS - 1) : [];
    const visible = ordered.slice(0, ordered.length - overflow.length);
    setUpgradesExpanded(false);
    upgradeRow.style.setProperty(
      '--shop-upgrade-slots',
      String(Math.max(1, Math.min(ordered.length, MAX_UPGRADE_SLOTS)))
    );
    upgradeRow.innerHTML = visible.length
      ? visible.map(upgradeIcon).join('') +
        (overflow.length
          ? `<button type="button" class="shop-recipe-icon" data-more-upgrades aria-expanded="false" aria-controls="shop-recipe-more-upgrades" aria-label="Show ${overflow.length} more upgrades">+${overflow.length}</button>`
          : '')
      : '<p>No further upgrades.</p>';
    extraUpgrades.innerHTML = overflow.map(upgradeIcon).join('');
    refresh();
  };

  const show = (id: string, path: string) => {
    if (!panel.hidden && root?.id === id) {
      const branch = branchButtons.find((button) => button.dataset.recipePath === path)!;
      if (branch.getAttribute('aria-pressed') !== 'true') selectBranch(branch);
      return;
    }
    root = items.get(id)!;
    title.textContent = root.name;
    diagram.innerHTML = itemRecipeTreeMarkup(id, true);
    branchButtons = [...diagram.querySelectorAll<HTMLButtonElement>('[data-recipe-path]')];
    panel.hidden = false;
    selectBranch(
      branchButtons.find((button) => button.dataset.recipePath === path) ?? branchButtons[0]
    );
    scroll.scrollTop = 0;
    diagram.scrollLeft = 0;
  };

  const activateSelected = (shortcut: boolean) => {
    if (!selected || options.busy()) return;
    const action = recipeAction(
      options.world(),
      selected,
      options.queued(),
      !shortcut ? 'button' : options.componentShortcuts() ? 'shortcut' : 'queue-only'
    );
    if (shortcut || (action.kind !== 'unavailable' && action.kind !== 'queued'))
      options.activate(selected.id, action, purchase);
  };

  const inspect = (id: string, source: HTMLButtonElement, shortcut = false) => {
    opener = source;
    show(id, '0');
    if (shortcut) activateSelected(true);
  };
  for (const eventName of ['click', 'dblclick', 'contextmenu'] as const) {
    panels.addEventListener(eventName, (event) => {
      const card = (event.target as Element).closest<HTMLButtonElement>(shopPurchaseControls);
      if (!card) return;
      if (eventName === 'contextmenu') event.preventDefault();
      inspect(shopPurchaseItemId(card), card, eventName !== 'click');
    });
  }
  const setExpanded = (expanded: boolean) => {
    panels.classList.toggle('shop-recipe-expanded', expanded);
    expand.setAttribute('aria-expanded', String(expanded));
    options.syncQuickbuy();
  };
  expand.addEventListener('click', () => {
    setExpanded(true);
    back.focus();
  });
  back.addEventListener('click', () => {
    setUpgradesExpanded(false);
    setExpanded(false);
    if (expand.getClientRects().length) {
      expand.focus();
      return;
    }
    panel.hidden = true;
    syncSelection();
    options.select(null);
    const target = opener?.getClientRects().length
      ? opener
      : panels.querySelector<HTMLElement>('[data-shop-tab="sets"][aria-selected="true"]')
        ?? panels.querySelector<HTMLInputElement>('input[type="search"]');
    target?.focus();
  });
  buildsInto.addEventListener('click', (event) => {
    const button = (event.target as Element).closest<HTMLButtonElement>(
      '[data-recipe-upgrade], [data-more-upgrades]'
    );
    if (!button) return;
    if (button.hasAttribute('data-more-upgrades')) {
      button.focus({ preventScroll: true });
      setUpgradesExpanded(extraUpgrades.hidden);
      return;
    }
    show(button.dataset.recipeUpgrade!, '0');
    back.focus();
  });
  buildsInto.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || event.isComposing || extraUpgrades.hidden) return;
    event.preventDefault();
    event.stopPropagation();
    setUpgradesExpanded(false);
    upgradesToggle().focus();
  });
  buildsInto.addEventListener('mousedown', (event) => {
    // WebKit can focus the dialog on mouse-down and close the list before click.
    if (!extraUpgrades.hidden && event.button === 0) event.preventDefault();
  });
  buildsInto.addEventListener('focusout', (event) => {
    if (!(event.relatedTarget instanceof Node) || !buildsInto.contains(event.relatedTarget))
      setUpgradesExpanded(false);
  });
  panels.closest<HTMLElement>('.game-dialog')!.addEventListener('pointerdown', (event) => {
    if (extraUpgrades.hidden || !(event.target instanceof Node) || buildsInto.contains(event.target))
      return;
    if (extraUpgrades.contains(document.activeElement)) upgradesToggle().focus({ preventScroll: true });
    setUpgradesExpanded(false);
  });
  for (const eventName of ['click', 'dblclick', 'contextmenu'] as const) {
    diagram.addEventListener(eventName, (event) => {
      const button = (event.target as Element).closest<HTMLButtonElement>('[data-recipe-path]');
      if (!button) return;
      if (eventName === 'contextmenu') event.preventDefault();
      if (button.getAttribute('aria-pressed') !== 'true') selectBranch(button);
      if (eventName !== 'click') activateSelected(true);
    });
  }
  purchase.addEventListener('click', () => activateSelected(false));

  if (initial) show(initial.root, initial.path);
  return { refresh, inspect, syncSelection };
}
