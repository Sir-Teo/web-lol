import { ROLE_LABELS } from '../content/bot-roles';
import { championProfile } from '../content/champion-profiles';
import type { World } from '../simulation/world';
import {
  finalResult,
  reportFromResult,
  reportItem,
  type MatchResult,
} from '../storage/match-history';
import { mountBuildSaving } from './report-build';

export function matchReport(world: World) {
  const result = finalResult(world);
  return result && { result, ...reportFromResult(result) };
}

function buildIcons({ inventory, slotStacks }: MatchResult['blue'][number]): string {
  const icons = inventory
    .map((id, slot) => {
      const item = reportItem(id, slotStacks?.[slot]);
      if (!item) return '';
      const icon = `<img src="assets/icons/${item.icon}.png" alt="${item.name}" title="${item.name}">`;
      return item.quantity > 1
        ? `<span class="report-stack">${icon}<b aria-hidden="true">${item.quantity}</b></span>`
        : icon;
    })
    .join('');
  return icons || 'No items';
}

export function mountMatchReport(panel: HTMLElement, report: ReturnType<typeof reportFromResult>) {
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
          <th scope="col" class="report-build">Item set</th>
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
            <td class="report-build"><div>${buildIcons(row)}</div></td>
            <td class="report-build report-set"></td>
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
  const closeBuildForm = mountBuildSaving(
    panel,
    report.teams.flatMap((team) => team.rows),
    report.duration
  );
  toggle.addEventListener('click', () => {
    closeBuildForm();
    toggle.setAttribute('aria-pressed', String(panel.classList.toggle('show-builds')));
  });
}
