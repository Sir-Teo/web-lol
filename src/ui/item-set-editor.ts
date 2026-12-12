import { championProfile, PUBLIC_SELECTABLE_CHAMPIONS } from '../content/champion-profiles';
import { ITEM_RECIPES, ITEMS } from '../content/rules';
import {
  itemSetJSON,
  MAX_ITEM_SET_BLOCK_ITEMS,
  MAX_ITEM_SET_BLOCKS,
  MAX_ITEM_SET_ITEMS,
  MAX_ITEM_SET_NAME,
  MAX_ITEM_SET_QUANTITY,
  nativeItemSetChampion,
  nativeItemSetId,
  parseItemSet,
  type ItemSet,
} from '../storage/item-sets';
import { itemSetFilterRailMarkup, mountItemSetFilterRail } from './item-set-editor-filters';
import { makeShopItemSearch } from './shop-catalog';
import { itemRecipeTreeMarkup } from './shop-recipe';

const catalog = ITEMS.flatMap((item) => {
  const native = nativeItemSetId(item.id);
  return native ? [{ ...item, native }] : [];
});
const itemsById = new Map(catalog.map((item) => [item.native, item]));
const itemsByLocalId = new Map<string, CatalogItem>(catalog.map((item) => [item.id, item]));
type CatalogItem = (typeof catalog)[number];
type Block = ItemSet['blocks'][number];

const champions = PUBLIC_SELECTABLE_CHAMPIONS.flatMap((champion) => {
  const id = nativeItemSetChampion(champion);
  return id === undefined ? [] : [{ id, name: championProfile(champion).name, champion }];
}).sort((a, b) => a.name.localeCompare(b.name));

export const itemSetEditorMarkup = `
  <div class="item-set-editor" data-set-editor hidden>
    <header class="set-editor-toolbar">
      <label class="set-editor-name"><span>Set name</span><input type="text" data-set-name maxlength="${MAX_ITEM_SET_NAME}" dir="auto" autocomplete="off"></label>
      <button class="primary-button" type="button" data-save-set aria-label="Save item set">Save</button>
      <button class="menu-button" type="button" data-cancel-set aria-label="Cancel editing">Cancel</button>
    </header>
    <details class="set-editor-scope">
      <summary tabindex="0"><span>Champion and map scope</span> <small data-scope-summary></small></summary>
      <fieldset><legend>Champions (none selected means all)</legend>
        <div class="set-editor-champions">
        ${champions.map(({ id, name, champion }) => `<label><input type="checkbox" value="${id}"><img src="assets/icons/${champion}.png" alt="">${name}</label>`).join('')}
        </div>
      </fieldset>
      <label>Map <select data-set-map><option value="">All maps</option><option value="11">Summoner’s Rift</option></select></label>
    </details>
    <div class="set-editor-panes">
      <section class="set-editor-palette" aria-label="Items to add">
        <header>
          <h3>Item catalog</h3>
          <input type="search" aria-label="Search items" placeholder="Item or stat" title="Search items or stats" autocomplete="off">
          <select aria-label="Sort items"><option value="gold">Gold</option><option value="name">Name</option></select>
          <button class="menu-button" type="button" data-toggle-editor-filters aria-controls="set-editor-filters" aria-expanded="false">Filters</button>
        </header>
        ${itemSetFilterRailMarkup}
        <div class="set-editor-picker">
          <div class="set-editor-picker-body">
            <div class="set-editor-catalog"></div>
            <p data-set-empty hidden>No items match this search or filters.</p>
            <section class="set-editor-recipe" id="set-editor-recipe" aria-label="Build path" hidden>
              <div class="set-editor-recipe-header">
                <h4></h4>
                <button class="menu-button" type="button" data-editor-recipe-back>Back to catalog</button>
              </div>
              <div class="shop-recipe-diagram"></div>
            </section>
            <button class="menu-button" type="button" data-editor-recipe-show aria-controls="set-editor-recipe" aria-expanded="false" hidden>View build path</button>
            <p class="set-editor-inspection" data-set-inspection hidden><strong></strong><span></span></p>
          </div>
          <div class="set-editor-add">
            <label><span>Add to block</span><select data-target-block></select></label>
            <button class="menu-button" type="button" data-add-set-item disabled>Add item</button>
          </div>
        </div>
      </section>
      <section class="set-editor-build" aria-label="Build blocks">
        <h3>Build blocks</h3>
        <div data-set-blocks></div>
        <button class="menu-button set-editor-new-block" type="button" data-add-set-block aria-label="Add block" aria-describedby="set-editor-block-hint">Add block <small id="set-editor-block-hint">or drop an item here</small></button>
      </section>
    </div>
  </div>`;

const blockMarkup = `
  <div class="set-editor-block-header">
    <input type="text" aria-label="Block name" maxlength="${MAX_ITEM_SET_NAME}" dir="auto" autocomplete="off">
    <button class="menu-button" type="button" data-block-up aria-label="Move block up">▲</button>
    <button class="menu-button" type="button" data-block-down aria-label="Move block down">▼</button>
    <button class="menu-button" type="button" data-block-remove aria-label="Remove block">×</button>
  </div>
  <div class="set-editor-block-items"></div>`;

function itemIcon(item: CatalogItem): HTMLImageElement {
  const image = document.createElement('img');
  image.src = `assets/icons/${item.icon}.png`;
  image.alt = '';
  image.draggable = false;
  return image;
}

function itemButton(parent: HTMLElement, label: string, text: string, onClick: () => void) {
  const button = parent.appendChild(document.createElement('button'));
  button.type = 'button';
  button.className = 'menu-button';
  button.setAttribute('aria-label', label);
  button.title = label;
  button.textContent = text;
  button.onclick = onClick;
  return button;
}

function move<T>(items: T[], from: number, to: number) {
  items.splice(to, 0, items.splice(from, 1)[0]);
}

export function mountItemSetEditor(
  panel: HTMLElement,
  save: (set: ItemSet) => void,
  cancel: () => void,
  announce: (message: string) => void
) {
  const name = panel.querySelector<HTMLInputElement>('[data-set-name]')!;
  const scope = panel.querySelector('details')!;
  const scopeSummary = scope.querySelector<HTMLElement>('[data-scope-summary]')!;
  const checks = Array.from(scope.querySelectorAll<HTMLInputElement>('input'));
  const map = scope.querySelector('select')!;
  const pickerBody = panel.querySelector<HTMLElement>('.set-editor-picker-body')!;
  const palette = panel.querySelector<HTMLElement>('.set-editor-catalog')!;
  const inspection = panel.querySelector<HTMLElement>('[data-set-inspection]')!;
  const recipe = panel.querySelector<HTMLElement>('.set-editor-recipe')!;
  const recipeTitle = recipe.querySelector('h4')!;
  const diagram = recipe.querySelector<HTMLElement>('.shop-recipe-diagram')!;
  const showRecipe = panel.querySelector<HTMLButtonElement>('[data-editor-recipe-show]')!;
  const back = recipe.querySelector<HTMLButtonElement>('[data-editor-recipe-back]')!;
  const search = panel.querySelector<HTMLInputElement>('input[type="search"]')!;
  const sort = panel.querySelector<HTMLSelectElement>('[aria-label="Sort items"]')!;
  const target = panel.querySelector<HTMLSelectElement>('[data-target-block]')!;
  const addItem = panel.querySelector<HTMLButtonElement>('[data-add-set-item]')!;
  const addBlock = panel.querySelector<HTMLButtonElement>('[data-add-set-block]')!;
  const blockList = panel.querySelector<HTMLElement>('[data-set-blocks]')!;
  const tiles = catalog.map((item) => {
    const tile = document.createElement('button');
    tile.type = 'button';
    tile.className = 'set-editor-tile';
    tile.draggable = true;
    tile.setAttribute('aria-label', item.name);
    tile.title = `${item.name} — ${item.description}`;
    tile.append(itemIcon(item), String(item.price));
    tile.onclick = () => select(item);
    tile.ondragstart = (event) => {
      if (!event.dataTransfer) return;
      event.dataTransfer.effectAllowed = 'copy';
      event.dataTransfer.setData('text/plain', item.native);
      dragged = item;
    };
    tile.ondragend = () => {
      dragged = null;
      highlightDrop(null);
    };
    return { item, tile };
  });
  let draft: ItemSet;
  let recipeRoot: CatalogItem | null = null;
  let selected: CatalogItem | null = null;
  let dragged: CatalogItem | null = null;
  let dropTarget: HTMLElement | null = null;

  const updateScope = () => {
    draft.associatedChampions = checks
      .filter((check) => check.checked)
      .map((check) => Number(check.value));
    draft.associatedMaps = map.value ? [Number(map.value)] : [];
    const count = draft.associatedChampions.length;
    const championLabel = count
      ? `${count} ${count === 1 ? 'champion' : 'champions'}`
      : 'All champions';
    scopeSummary.textContent = `${championLabel} · ${map.selectedOptions[0].textContent}`;
  };
  scope.onchange = updateScope;

  function inspect(item: CatalogItem | null) {
    selected = item;
    inspection.hidden = !item;
    addItem.disabled = !item;
    if (!item) return;
    inspection.querySelector('strong')!.textContent = `${item.name} · ${item.price} gold`;
    inspection.querySelector('span')!.textContent = item.description;
  }

  function setRecipeExpanded(expanded: boolean) {
    panel.toggleAttribute('data-set-recipe-open', expanded);
    showRecipe.setAttribute('aria-expanded', String(expanded));
  }

  function select(item: CatalogItem | null) {
    recipeRoot = item;
    for (const entry of tiles) entry.tile.setAttribute('aria-pressed', String(entry.item === item));
    setRecipeExpanded(false);
    const hasRecipe = !!item && !!ITEM_RECIPES[item.id]?.length;
    recipe.hidden = showRecipe.hidden = !hasRecipe;
    if (item && hasRecipe) {
      recipeTitle.textContent = item.name;
      diagram.innerHTML = itemRecipeTreeMarkup(item.id);
      diagram.querySelector('[data-recipe-path="0"]')!.setAttribute('aria-pressed', 'true');
      diagram.scrollLeft = 0;
    } else diagram.replaceChildren();
    inspect(item);
  }

  diagram.onclick = (event) => {
    const button = (event.target as Element).closest<HTMLButtonElement>('[data-recipe-id]');
    if (!button) return;
    const item = itemsByLocalId.get(button.dataset.recipeId!);
    if (!item) {
      announce('This component is not available to add to an item set.');
      return;
    }
    diagram.querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed', 'false');
    button.setAttribute('aria-pressed', 'true');
    inspect(item);
  };
  showRecipe.onclick = () => {
    setRecipeExpanded(true);
    pickerBody.scrollTop = 0;
    back.focus();
  };
  const returnToCatalog = () => {
    setRecipeExpanded(false);
    showRecipe.focus();
  };
  back.onclick = returnToCatalog;
  panel.addEventListener('keydown', (event) => {
    if (
      event.key === 'Escape' &&
      !event.isComposing &&
      panel.hasAttribute('data-set-recipe-open') &&
      back.getClientRects().length
    ) {
      event.preventDefault();
      event.stopPropagation();
      returnToCatalog();
    }
  });

  const filterCatalog = () => {
    const matchesSearch = makeShopItemSearch(search.value);
    const matches = (item: CatalogItem) => matchesSearch(item.id) && filterRail.matches(item);
    for (const { item, tile } of tiles) tile.hidden = !matches(item);
    panel.querySelector<HTMLElement>('[data-set-empty]')!.hidden = tiles.some(
      ({ tile }) => !tile.hidden
    );
    if (recipeRoot && !matches(recipeRoot)) select(null);
    palette.scrollTop = 0;
  };
  const filterRail = mountItemSetFilterRail(panel, filterCatalog);
  const sortCatalog = () => {
    tiles.sort(
      (a, b) =>
        (sort.value === 'gold' ? a.item.price - b.item.price : 0) ||
        a.item.name.localeCompare(b.item.name)
    );
    palette.replaceChildren(...tiles.map(({ tile }) => tile));
    palette.scrollTop = 0;
  };
  search.oninput = filterCatalog;
  sort.onchange = sortCatalog;

  function highlightDrop(next: HTMLElement | null) {
    if (dropTarget === next) return;
    dropTarget?.removeAttribute('data-set-drop-active');
    dropTarget = next;
    dropTarget?.setAttribute('data-set-drop-active', '');
  }
  function dropZone(element: HTMLElement, onDrop: (item: CatalogItem) => void) {
    element.ondragover = (event) => {
      if (!dragged || !event.dataTransfer) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
      highlightDrop(element);
    };
    element.ondragleave = (event) => {
      if (!(event.relatedTarget instanceof Node && element.contains(event.relatedTarget)))
        highlightDrop(null);
    };
    element.ondrop = (event) => {
      if (!dragged) return;
      event.preventDefault();
      const item = dragged;
      dragged = null;
      highlightDrop(null);
      onDrop(item);
    };
  }

  function setTarget(index: number) {
    target.replaceChildren(
      ...draft.blocks.map(
        (block, i) => new Option(block.type.trim() || `Block ${i + 1}`, String(i))
      )
    );
    target.selectedIndex = index;
    Array.from(blockList.children).forEach((section, i) =>
      section.toggleAttribute('data-set-target', i === index)
    );
  }
  target.onchange = () => setTarget(target.selectedIndex);

  function appendItem(item: CatalogItem, index: number, createBlock = false) {
    if (
      draft.blocks.reduce((total, block) => total + block.items.length, 0) >= MAX_ITEM_SET_ITEMS
    ) {
      announce(`An item set can contain at most ${MAX_ITEM_SET_ITEMS} entries.`);
      return;
    }
    if (createBlock && !appendBlock()) return;
    const block = draft.blocks[index];
    if (!block) return;
    if (block.items.length >= MAX_ITEM_SET_BLOCK_ITEMS) {
      announce(`A block can contain at most ${MAX_ITEM_SET_BLOCK_ITEMS} entries.`);
      return;
    }
    block.items.push({ id: item.native, count: 1 });
    renderBlocks(index);
    announce(`Added ${item.name} to ${block.type.trim() || `block ${index + 1}`}.`);
  }
  addItem.onclick = () => {
    if (selected) appendItem(selected, target.selectedIndex);
  };

  function appendBlock() {
    if (draft.blocks.length >= MAX_ITEM_SET_BLOCKS) {
      announce(`An item set can contain at most ${MAX_ITEM_SET_BLOCKS} blocks.`);
      return false;
    }
    draft.blocks.push({ type: `Block ${draft.blocks.length + 1}`, items: [] });
    return true;
  }
  addBlock.onclick = () => {
    if (!appendBlock()) return;
    const index = draft.blocks.length - 1;
    renderBlocks(index);
    blockList.children[index].querySelector('input')?.focus();
    announce('Added a build block.');
  };
  dropZone(addBlock, (item) => appendItem(item, draft.blocks.length, true));

  function renderEntries(grid: HTMLElement, block: Block) {
    grid.replaceChildren();
    if (!block.items.length) {
      grid.appendChild(document.createElement('p')).textContent = 'Drop items here';
      return;
    }
    for (const [index, entry] of block.items.entries()) {
      const item = itemsById.get(entry.id);
      const label = item?.name ?? `Item ${entry.id}`;
      const cell = grid.appendChild(document.createElement('div'));
      cell.className = 'set-editor-entry';
      cell.title = label;
      if (item) cell.append(itemIcon(item));
      const quantity = cell.appendChild(document.createElement('input'));
      quantity.type = 'number';
      quantity.setAttribute('aria-label', `${label} quantity`);
      quantity.min = '0';
      quantity.max = String(MAX_ITEM_SET_QUANTITY);
      quantity.value = Number.isNaN(entry.count) ? '' : String(entry.count);
      quantity.oninput = () => {
        entry.count = quantity.valueAsNumber;
      };
      const actions = cell.appendChild(document.createElement('div'));
      const reorder = (offset: number) => {
        const next = index + offset;
        move(block.items, index, next);
        renderEntries(grid, block);
        grid.children[next].querySelector('input')?.focus();
        announce(`Moved ${label} ${offset < 0 ? 'earlier' : 'later'}.`);
      };
      itemButton(actions, `Move ${label} earlier`, '‹', () => reorder(-1)).disabled = index === 0;
      itemButton(actions, `Move ${label} later`, '›', () => reorder(1)).disabled =
        index === block.items.length - 1;
      itemButton(actions, `Remove ${label}`, '×', () => {
        block.items.splice(index, 1);
        renderEntries(grid, block);
        const next = grid.children[Math.min(index, block.items.length - 1)];
        (next?.querySelector('input') ?? grid.parentElement?.querySelector('input'))?.focus();
        announce(`Removed ${label}.`);
      });
    }
  }

  function renderBlocks(active: number) {
    blockList.replaceChildren();
    for (const [index, block] of draft.blocks.entries()) {
      const group = blockList.appendChild(document.createElement('div'));
      group.className = 'set-editor-block';
      group.setAttribute('role', 'group');
      group.setAttribute('aria-label', `Block ${index + 1}`);
      group.innerHTML = blockMarkup;
      const title = group.querySelector('input')!;
      title.value = block.type;
      title.oninput = () => {
        block.type = title.value;
        setTarget(target.selectedIndex);
      };
      const up = group.querySelector<HTMLButtonElement>('[data-block-up]')!;
      const down = group.querySelector<HTMLButtonElement>('[data-block-down]')!;
      const remove = group.querySelector<HTMLButtonElement>('[data-block-remove]')!;
      const reorder = (offset: number) => {
        const next = index + offset;
        move(draft.blocks, index, next);
        renderBlocks(next);
        blockList.children[next].querySelector('input')?.focus();
        announce(`Moved block ${offset < 0 ? 'up' : 'down'}.`);
      };
      up.disabled = index === 0;
      down.disabled = index === draft.blocks.length - 1;
      remove.disabled = draft.blocks.length === 1;
      up.onclick = () => reorder(-1);
      down.onclick = () => reorder(1);
      remove.onclick = () => {
        draft.blocks.splice(index, 1);
        const next = Math.min(index, draft.blocks.length - 1);
        renderBlocks(next);
        blockList.children[next].querySelector('input')?.focus();
        announce('Removed a build block.');
      };
      const grid = group.querySelector<HTMLElement>('.set-editor-block-items')!;
      dropZone(group, (item) => appendItem(item, index));
      renderEntries(grid, block);
    }
    setTarget(active);
  }

  panel.querySelector<HTMLButtonElement>('[data-save-set]')!.onclick = () => {
    draft.title = name.value;
    if (!draft.title.trim()) {
      announce('Enter a name for this item set.');
      name.focus();
      return;
    }
    const invalid = Array.from(blockList.querySelectorAll('input')).find((input) =>
      input.type === 'text' ? !input.value.trim() : input.value === '' || !input.validity.valid
    );
    if (invalid) {
      announce(
        invalid.type === 'text'
          ? 'Give every block a name.'
          : `Enter a whole quantity from 0 to ${MAX_ITEM_SET_QUANTITY}.`
      );
      invalid.focus();
      return;
    }
    try {
      save(parseItemSet(itemSetJSON(draft)));
    } catch (error) {
      announce(error instanceof Error ? error.message : 'The item set could not be saved.');
    }
  };
  panel.querySelector<HTMLButtonElement>('[data-cancel-set]')!.onclick = cancel;

  return (original?: ItemSet) => {
    draft = original
      ? structuredClone(original)
      : {
          title: '',
          associatedChampions: [],
          associatedMaps: [],
          map: 'any',
          mode: 'any',
          blocks: [{ type: 'Starting Items', items: [] }],
        };
    name.value = draft.title;
    map.value = draft.associatedMaps.includes(11) ? '11' : '';
    for (const checkbox of checks)
      checkbox.checked = draft.associatedChampions.includes(Number(checkbox.value));
    scope.open = false;
    search.value = '';
    sort.value = 'gold';
    sortCatalog();
    select(null);
    updateScope();
    filterRail.reset();
    renderBlocks(0);
    panel.hidden = false;
    panel.scrollTop = 0;
    name.focus();
  };
}
