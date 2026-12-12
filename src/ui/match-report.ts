import { MATCH_ROLES, ROLE_LABELS } from '../content/bot-roles';
import { championProfile } from '../content/champion-profiles';
import { ITEMS } from '../content/rules';
import type { Team } from '../simulation/types';
import type { World } from '../simulation/world';

// Final inventories and CS include information that was hidden during the match.
export function matchReport(world: World) {
  if (!world.winner || world.matchMode !== 'lanes') return null;
  const teamReport = (team: Team) => {
    const members = world.units
      .filter((u) => u.kind === 'champion' && u.team === team)
      .map((u) => {
        const state = world.championState(u.id)!;
        return {
          champion: u.champion!,
          player: u.id === world.player.id,
          role: state.role,
          level: state.level,
          kills: state.kills,
          deaths: state.deaths,
          assists: state.assists,
          cs: Math.floor(state.cs),
          inventory: state.inventory.slice(),
        };
      })
      .sort((a, b) => MATCH_ROLES.indexOf(a.role!) - MATCH_ROLES.indexOf(b.role!));
    const kills = members.reduce((sum, member) => sum + member.kills, 0);
    const cs = members.reduce((sum, member) => sum + member.cs, 0);
    const rows = members.map((member) => ({
      ...member,
      participation: kills ? Math.round((100 * (member.kills + member.assists)) / kills) : null,
      pace: world.time > 0 ? ((member.cs * 60) / world.time).toFixed(1) : null,
    }));
    return { team, kills, cs, rows };
  };
  const minutes = Math.floor(world.time / 60);
  const seconds = String(Math.floor(world.time % 60)).padStart(2, '0');
  return { duration: `${minutes}:${seconds}`, teams: [teamReport('blue'), teamReport('red')] };
}

function buildIcons(inventory: (string | null)[]): string {
  const icons = inventory
    .map((id) => {
      const item = ITEMS.find((i) => i.id === id);
      return item
        ? `<img src="assets/icons/${item.icon}.png" alt="${item.name}" title="${item.name}">`
        : '';
    })
    .join('');
  return icons || 'No items';
}

export function mountMatchReport(panel: HTMLElement, world: World) {
  const report = matchReport(world);
  if (!report) return;
  panel.className = 'match-report';
  panel.innerHTML = `
    <div class="report-bar"><strong>Match report · ${report.duration}</strong>
      <button type="button" aria-pressed="false">Final builds</button>
    </div>
    <div class="report-teams">
    ${report.teams
      .map(
        ({ team, kills, cs, rows }) => `
      <table data-team="${team}">
        <caption><span>${team === 'blue' ? 'Your team' : 'Opponents'}</span> ${kills} ${kills === 1 ? 'kill' : 'kills'} · ${cs} CS</caption>
        <thead><tr><th scope="col">Champion</th>
          <th scope="col">K / D / A</th><th scope="col">KP</th>
          <th scope="col">CS</th><th scope="col">CS/min</th>
          <th scope="col" class="report-build">Items</th>
        </tr></thead>
        <tbody>${rows
          .map(
            (row) => `
          <tr${row.player ? ' class="report-player"' : ''}>
            <th scope="row"><div><img src="assets/icons/${row.champion}.png" alt="">
            <span>${championProfile(row.champion).name}
              <small>${row.player ? 'You · ' : ''}${row.role ? ROLE_LABELS[row.role] + ' · ' : ''}Lv ${row.level}</small>
            </span></div></th>
            <td>${row.kills} / ${row.deaths} / ${row.assists}</td>
            <td>${row.participation === null ? '—' : row.participation + '%'}</td>
            <td>${row.cs}</td><td>${row.pace ?? '—'}</td>
            <td class="report-build"><div>${buildIcons(row.inventory)}</div></td>
          </tr>`
          )
          .join('')}
        </tbody>
      </table>`
      )
      .join('')}
    </div>
    <p>K / D / A = kills, deaths and assists. KP is the share of team kills you helped secure.</p>`;
  const toggle = panel.querySelector('button')!;
  toggle.addEventListener('click', () => {
    toggle.setAttribute('aria-pressed', String(panel.classList.toggle('show-builds')));
  });
}
