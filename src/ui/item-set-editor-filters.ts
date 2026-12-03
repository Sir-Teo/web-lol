import { companionItemKind } from '../content/companion-items-policy';
import type { ITEMS } from '../content/rules';
import { shopItemCategory, shopItemHasStat } from './shop-catalog';

type Item = (typeof ITEMS)[number];
type Predicate = (item: Item) => boolean;

const stat =
  (label: Parameters<typeof shopItemHasStat>[1]): Predicate =>
  (item) =>
    shopItemHasStat(item.id, label);
const category =
  (value: ReturnType<typeof shopItemCategory>): Predicate =>
  (item) =>
    shopItemCategory(item) === value;
const ids =
  (...values: Item['id'][]): Predicate =>
  (item) =>
    values.includes(item.id);

const groups = [
  [
    'Starting items',
    [
      ['Jungle', (item) => !!companionItemKind(item.id)],
      ['Lane', (item) => shopItemCategory(item) === 'starter' && !companionItemKind(item.id)],
    ],
  ],
  [
    'Tools',
    [
      ['Consumable', category('consumable')],
      ['Vision', ids('control-ward')],
    ],
  ],
  [
    'Defense',
    [
      ['Armor', stat('Armor')],
      ['Health', stat('Health')],
      ['Health recovery', ids('dorans-shield', 'health-potion')],
      ['Magic resistance', stat('Magic resistance')],
      ['Tenacity', stat('Tenacity')],
    ],
  ],
  [
    'Attack',
    [
      ['Attack speed', stat('Attack speed')],
      ['Critical strike', stat('Critical strike chance')],
      ['Attack damage', stat('Attack damage')],
      ['Life steal', stat('Life steal')],
      ['Armor penetration', stat('Armor penetration')],
      ['Lethality', stat('Lethality')],
      ['On-hit', ids('recurve-bow', 'bork', 'kraken', 'sheen', 'triforce')],
    ],
  ],
  [
    'Magic',
    [
      ['Ability haste', stat('Ability haste')],
      ['Mana', stat('Mana')],
      ['Mana recovery', ids('dorans-ring')],
      ['Ability power', stat('Ability power')],
      ['Magic penetration', stat('Magic penetration')],
    ],
  ],
  [
    'Movement',
    [
      ['Boots', category('boots')],
      [
        'Other movement',
        (item) => shopItemCategory(item) !== 'boots' && shopItemHasStat(item.id, 'Movement speed'),
      ],
    ],
  ],
] satisfies [string, [string, Predicate][]][];

const predicates = new Map(groups.flatMap(([, filters]) => filters));

export const itemSetFilterRailMarkup = `
  <section class="set-editor-filters" id="set-editor-filters" aria-label="Item filters">
    ${groups
      .map(
        ([group, filters]) => `<fieldset><legend>${group}</legend>
      ${filters.map(([label]) => `<label><input type="checkbox" value="${label}">${label}</label>`).join('')}
    </fieldset>`
      )
      .join('')}
    <button class="menu-button" type="button" data-clear-editor-filters disabled>Clear filters</button>
  </section>`;

export function mountItemSetFilterRail(panel: HTMLElement, onChange: () => void) {
  const rail = panel.querySelector<HTMLElement>('#set-editor-filters')!;
  const toggle = panel.querySelector<HTMLButtonElement>('[data-toggle-editor-filters]')!;
  const clear = rail.querySelector<HTMLButtonElement>('[data-clear-editor-filters]')!;
  const checks = Array.from(rail.querySelectorAll('input'), (input) => ({
    input,
    matches: predicates.get(input.value)!,
  }));
  let active: Predicate[] = [];

  const update = () => {
    active = checks.filter(({ input }) => input.checked).map(({ matches }) => matches);
    clear.disabled = active.length === 0;
    toggle.textContent = active.length ? `Filters (${active.length})` : 'Filters';
    onChange();
  };
  const clearChecks = () => {
    for (const { input } of checks) input.checked = false;
    update();
  };
  const expand = (expanded: boolean) => {
    rail.toggleAttribute('data-expanded', expanded);
    toggle.setAttribute('aria-expanded', String(expanded));
  };
  rail.onchange = update;
  clear.onclick = () => {
    if (document.activeElement === clear) checks[0].input.focus();
    clearChecks();
  };
  toggle.onclick = () => {
    if (rail.contains(document.activeElement)) toggle.focus();
    expand(!rail.hasAttribute('data-expanded'));
  };
  return {
    matches: (item: Item) => active.every((matches) => matches(item)),
    reset() {
      expand(false);
      clearChecks();
    },
  };
}
