import { ROLE_LABELS } from '../content/bot-roles';
import { championProfile } from '../content/champion-profiles';
import { ITEMS, TICK_RATE } from '../content/rules';
import { SUMMONERS } from '../content/summoners';
import type { Unit } from '../simulation/types';
import type { World } from '../simulation/world';
import { alliedChampionIntent } from './allied-intent';
import type { ScoreboardItemTooltip } from './scoreboard-item-tooltip';

const itemsById = new Map<string, (typeof ITEMS)[number]>(ITEMS.map((item) => [item.id, item]));

function displayData(world: World, unit: Unit) {
  const state = world.championState(unit.id)!;
  const team = world.hero.team;
  const observed =
    unit.team === team || world.visible(unit, team) ? state : state.observedStats[team];
  const dead = !world.alive(unit);
  const player = unit.id === world.player.id;
  // Spell identities are public. Only the player's upgraded spell art is live.
  const spell = (slot: 'd' | 'f') =>
    player ? world.abilitySpec(slot, unit.id) : SUMMONERS[state.summoners[slot]];
  return {
    id: unit.id,
    team: unit.team,
    name: unit.name,
    champion: unit.champion!,
    player,
    role: state.role,
    d: spell('d'),
    f: spell('f'),
    dead,
    seconds:
      dead && unit.respawnTick !== null
        ? Math.max(0, Math.ceil((unit.respawnTick - world.tick) / TICK_RATE))
        : null,
    level: observed?.level ?? null,
    kda: `${state.kills} / ${state.deaths} / ${state.assists}`,
    cs: `${observed ? Math.floor(observed.cs) : '?'} CS`,
    intent: alliedChampionIntent(world, unit),
    // Match inventories can change in place between two draws at the same tick.
    inventory: observed?.inventory.slice() ?? null,
  };
}
type Data = ReturnType<typeof displayData>;

function createRow(data: Data) {
  const row = document.createElement('div');
  row.className = `scoreboard-row${data.team === 'red' ? ' enemy' : ''}`;
  row.dataset.champion = String(data.id);
  row.dataset.role = data.role ?? '';
  row.innerHTML =
    '<span class="scoreboard-portrait" role="img"><img><span class="scoreboard-death-timer" aria-hidden="true"></span><span class="scoreboard-level"></span></span><span class="scoreboard-summoners" role="group" aria-label="Summoner spells"></span><strong></strong><span class="scoreboard-kda"></span><span class="scoreboard-cs"></span><span class="scoreboard-items" role="group"></span>';
  const portrait = row.querySelector('img')!;
  portrait.src = `assets/icons/${data.champion}.png`;
  portrait.alt = championProfile(data.champion).name;
  const spells = row.querySelector('.scoreboard-summoners')!;
  for (const spell of [data.d, data.f]) {
    const icon = document.createElement('img');
    icon.src = `assets/icons/${spell.icon}.png`;
    icon.alt = icon.title = spell.name;
    spells.append(icon);
  }
  const name = row.querySelector('strong')!;
  name.textContent = name.title = data.name;
  const role = document.createElement('small');
  role.textContent = [
    data.player ? 'You' : data.team === 'blue' ? 'Ally' : 'Opponent',
    data.role ? ROLE_LABELS[data.role] : null,
  ]
    .filter(Boolean)
    .join(' · ');
  name.append(role);
  return row;
}

function itemCell(data: Data, slot: number) {
  const cell = document.createElement('span');
  cell.className = 'scoreboard-item';
  const id = data.inventory?.[slot];
  const item = id && itemsById.get(id);
  if (item) {
    cell.tabIndex = 0;
    cell.dataset.scoreboardItem = item.id;
    cell.dataset.itemKey = `${data.id}:${slot}`;
    const image = document.createElement('img');
    image.src = `assets/icons/${item.icon}.png`;
    image.alt = item.name;
    cell.append(image);
  } else {
    cell.title = data.inventory === null ? 'Inventory unknown' : `Empty item slot ${slot + 1}`;
    cell.setAttribute('aria-label', cell.title);
    if (data.inventory === null) cell.textContent = '?';
  }
  return cell;
}

function updateRow(row: HTMLElement, data: Data, prev?: Data) {
  let layoutChanged = false;
  if (prev?.level !== data.level || prev.dead !== data.dead || prev.seconds !== data.seconds) {
    row.classList.toggle('dead', data.dead);
    const level = row.querySelector('.scoreboard-level')!;
    level.textContent = data.level === null ? '?' : String(data.level);
    level.setAttribute('aria-label', data.level === null ? 'Level unknown' : `Level ${data.level}`);
    const timer = row.querySelector<HTMLElement>('.scoreboard-death-timer')!;
    timer.hidden = !data.dead;
    timer.textContent = data.seconds === null ? '†' : String(data.seconds);
    const identity = `${championProfile(data.champion).name}, ${data.level === null ? 'level unknown' : `level ${data.level}`}`;
    row
      .querySelector('.scoreboard-portrait')!
      .setAttribute(
        'aria-label',
        data.dead
          ? `${identity}, dead${data.seconds === null ? '' : `, respawns in ${data.seconds} seconds`}`
          : identity
      );
  }
  if (prev?.kda !== data.kda) row.querySelector('.scoreboard-kda')!.textContent = data.kda;
  if (prev?.cs !== data.cs) row.querySelector('.scoreboard-cs')!.textContent = data.cs;
  if (prev?.intent !== data.intent) {
    const name = row.querySelector('strong')!;
    name.querySelector('.scoreboard-intent')?.remove();
    if (data.intent) {
      const intent = document.createElement('span');
      intent.className = 'scoreboard-intent';
      intent.textContent = intent.title = data.intent;
      intent.setAttribute('aria-label', `Team intent: ${data.intent}`);
      name.append(intent);
    }
    layoutChanged = true;
  }
  const known = data.inventory !== null;
  const count = Math.max(6, data.inventory?.length ?? 0);
  const reset = !prev || known !== (prev.inventory !== null);
  if (
    reset ||
    prev.inventory?.length !== data.inventory?.length ||
    data.inventory?.some((id, i) => id !== prev.inventory?.[i])
  ) {
    const inventory = row.querySelector('.scoreboard-items')!;
    inventory.classList.toggle('seven-slots', count === 7);
    inventory.setAttribute('aria-label', known ? 'Items' : 'Inventory unknown');
    while (inventory.childElementCount > count) inventory.lastElementChild!.remove();
    for (let i = 0; i < count; i++) {
      const old = inventory.children[i];
      if (!old) inventory.append(itemCell(data, i));
      else if (reset || data.inventory?.[i] !== prev.inventory?.[i])
        old.replaceWith(itemCell(data, i));
    }
    layoutChanged = true;
  }
  return layoutChanged;
}

/** Keep the live scoreboard's focus and scroll position through score and timer changes. */
export class ScoreboardRows {
  private rows: { element: HTMLElement; data: Data }[] = [];

  render(world: World, teams: HTMLElement, tooltip: ScoreboardItemTooltip) {
    const data = world.units
      .filter((u) => u.kind === 'champion')
      .sort((a, b) => Number(a.team === 'red') - Number(b.team === 'red') || a.id - b.id)
      .map((u) => displayData(world, u));
    const focused = tooltip.focusKey();
    const rebuild =
      this.rows.length !== data.length ||
      !teams.childElementCount ||
      data.some((next, i) => {
        const prev = this.rows[i].data;
        return (
          next.id !== prev.id ||
          next.team !== prev.team ||
          next.player !== prev.player ||
          next.name !== prev.name ||
          next.role !== prev.role ||
          next.champion !== prev.champion ||
          next.d.icon !== prev.d.icon ||
          next.f.icon !== prev.f.icon ||
          next.d.name !== prev.d.name ||
          next.f.name !== prev.f.name
        );
      });
    if (rebuild) {
      teams.innerHTML =
        '<section class="scoreboard-team" data-team="blue" aria-label="Blue team"><h2>BLUE TEAM</h2></section><section class="scoreboard-team" data-team="red" aria-label="Red team"><h2>RED TEAM</h2></section>';
      this.rows = data.map((entry) => {
        const element = createRow(entry);
        updateRow(element, entry);
        teams.querySelector(`[data-team="${entry.team}"]`)!.append(element);
        return { element, data: entry };
      });
      tooltip.refresh(focused);
      return;
    }
    let refresh = false;
    for (const [i, row] of this.rows.entries()) {
      if (updateRow(row.element, data[i], row.data)) refresh = true;
      row.data = data[i];
    }
    if (refresh) tooltip.refresh(focused);
  }
}
