import { championProfile } from '../content/champion-profiles';
import { TICK_RATE } from '../content/rules';
import type { HistoryEntry } from '../storage/match-history';
import './match-trends.css';

export function matchTrends(entries: readonly HistoryEntry[]) {
  if (!entries.length) return null;
  let kills = 0,
    deaths = 0,
    assists = 0,
    teamKills = 0,
    cs = 0,
    ticks = 0;
  for (const { result } of entries) {
    const player = result.blue.find((row) => row.player)!;
    kills += player.kills;
    deaths += player.deaths;
    assists += player.assists;
    teamKills += result.blue.reduce((sum, member) => sum + member.kills, 0);
    if (result.tick > 0) {
      cs += player.cs;
      ticks += result.tick;
    }
  }
  // Pool the denominators so short matches and low-kill games don't skew the rates.
  return {
    averages: [kills, deaths, assists].map((stat) => (stat / entries.length).toFixed(1)),
    pace: ticks ? ((cs * 60 * TICK_RATE) / ticks).toFixed(1) : null,
    participation: teamKills ? Math.round((100 * (kills + assists)) / teamKills) : null,
  };
}

export function mountMatchTrends(
  panel: HTMLElement,
  entries: readonly HistoryEntry[],
  onSelect: (entry: HistoryEntry) => void
) {
  const trends = matchTrends(entries);
  if (!trends) {
    panel.replaceChildren();
    return;
  }
  panel.innerHTML = `
    <div class="match-trends">
      <div>
        <span>Recent form · oldest to newest</span>
        <div class="trend-form" role="group" aria-label="Open a match report, oldest to newest"></div>
      </div>
      <dl>
        <div><dt>Avg. K / D / A</dt><dd>${trends.averages.join(' / ')}</dd></div>
        <div><dt>CS/min</dt><dd>${trends.pace ?? '—'}</dd></div>
        <div><dt title="Share of your team's kills you helped secure" aria-label="Kill participation">KP</dt>
          <dd>${trends.participation === null ? '—' : trends.participation + '%'}</dd></div>
      </dl>
    </div>`;
  const strip = panel.querySelector<HTMLElement>('.trend-form')!;
  const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  entries
    .slice()
    .reverse()
    .forEach((entry, index) => {
      const player = entry.result.blue.find((row) => row.player)!;
      const win = entry.result.winner === 'blue';
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = win ? 'W' : 'L';
      button.className = win ? 'trend-win' : 'trend-loss';
      button.title = `Match ${index + 1}, ${championProfile(player.champion).name}, ${win ? 'Victory' : 'Defeat'}, ${date.format(entry.recordedAt)}`;
      button.setAttribute('aria-label', button.title);
      button.addEventListener('click', () => onSelect(entry));
      strip.append(button);
    });
}
