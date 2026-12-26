import { BOT_DIFFICULTIES } from '../content/bot-difficulty';
import { ROLE_LABELS } from '../content/bot-roles';
import { championProfile } from '../content/champion-profiles';
import { reportFromResult, type HistoryEntry, type MatchHistory } from '../storage/match-history';
import { downloadMatchHistory } from '../storage/match-history-csv';
import { mountMatchTrends } from './match-trends';
import { mountMatchReport } from './match-report';

export function mountMatchHistory(panel: HTMLElement, history: MatchHistory) {
  const entries = history.recent().map((entry) => {
    const { result } = entry;
    const report = reportFromResult(result);
    return {
      entry,
      victory: result.winner === 'blue',
      difficulty: BOT_DIFFICULTIES[result.difficulty].name,
      player: report.teams[0].rows.find((row) => row.player)!,
      report,
    };
  });
  if (history.sessionOnly) {
    const notice = document.createElement('p');
    notice.className = 'practice-note';
    notice.textContent = 'Browser storage unavailable. New results will be lost on reload.';
    panel.append(notice);
  }
  if (!entries.length) {
    panel.insertAdjacentHTML(
      'beforeend',
      '<p>Finish a 5v5 match to see your first report here.</p>'
    );
    return;
  }

  panel.insertAdjacentHTML(
    'beforeend',
    `
    <div class="history-tools">
      <div class="history-filters">
        <select aria-label="Filter by champion"><option value="">All champions</option></select>
        <select aria-label="Filter by bot difficulty"><option value="">All difficulties</option></select>
        <button type="button" class="history-reset" disabled>Reset filters</button>
      </div>
      <div role="status"></div>
      <button type="button" class="history-export" title="Download the displayed matches as a CSV file">
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5">
          <path d="M8 1v9m-4-4 4 4 4-4M2 10v4h12v-4"/>
        </svg>Download CSV
      </button>
    </div>
    <div class="history-trends"></div>
    <div class="history-list"></div>`
  );
  const [championFilter, difficultyFilter] = panel.querySelectorAll('select');
  const stats = panel.querySelector<HTMLElement>('[role="status"]')!;
  const trends = panel.querySelector<HTMLElement>('.history-trends')!;
  const list = panel.querySelector<HTMLElement>('.history-list')!;
  const reset = panel.querySelector<HTMLButtonElement>('.history-reset')!;
  const download = panel.querySelector<HTMLButtonElement>('.history-export')!;
  const champions = new Set(entries.map(({ player }) => player.champion));
  for (const champion of [...champions].sort()) {
    championFilter.add(new Option(championProfile(champion).name, champion));
  }
  for (const { id, name } of Object.values(BOT_DIFFICULTIES)) {
    difficultyFilter.add(new Option(name, id));
  }
  const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  function render() {
    const matches = entries.filter(
      ({ entry, player }) =>
        (!championFilter.value || championFilter.value === player.champion) &&
        (!difficultyFilter.value || difficultyFilter.value === entry.result.difficulty)
    );
    const selected = matches.map(({ entry }) => entry);
    reset.disabled = !championFilter.value && !difficultyFilter.value;
    download.disabled = !matches.length;
    download.onclick = () => downloadMatchHistory(selected);
    list.replaceChildren();
    const openReport = new Map<HistoryEntry, () => void>();
    mountMatchTrends(trends, selected, (entry) => openReport.get(entry)?.());
    if (!matches.length) {
      stats.textContent = 'No matches for these filters.';
      return;
    }
    const wins = matches.filter((match) => match.victory).length;
    const losses = matches.length - wins;
    const rate = Math.round((100 * wins) / matches.length);
    stats.innerHTML = `<b>${rate}%</b> win rate · ${wins} ${wins === 1 ? 'win' : 'wins'} · ${losses} ${losses === 1 ? 'loss' : 'losses'}`;
    for (const { entry, victory, difficulty, player, report } of matches) {
      const { recordedAt } = entry;
      const row = document.createElement('details');
      row.className = victory ? 'history-win' : 'history-loss';
      row.innerHTML = `
        <summary>
          <img src="assets/icons/${player.champion}.png" alt="">
          <span>${championProfile(player.champion).name}<small>${player.role ? ROLE_LABELS[player.role] : ''}</small></span>
          <span class="history-outcome">${victory ? 'Victory' : 'Defeat'}<small>${report.duration} · ${difficulty}</small></span>
          <span>${player.kills} / ${player.deaths} / ${player.assists}<small>K / D / A</small></span>
          <span class="history-farm">${player.cs} CS<small>${player.participation === null ? '—' : player.participation + '%'} KP</small></span>
          <time datetime="${new Date(recordedAt).toISOString()}"></time>
        </summary>
        <section aria-label="Match report"></section>`;
      row.querySelector('time')!.textContent = date.format(recordedAt);
      const reportPanel = row.querySelector('section')!;
      function showReport() {
        if (!reportPanel.hasChildNodes()) mountMatchReport(reportPanel, report);
      }
      row.addEventListener('toggle', () => {
        if (row.open) showReport();
      });
      openReport.set(entry, () => {
        // Lay out the report before scrolling, even when it's the last row.
        showReport();
        row.open = true;
        const summary = row.querySelector('summary')!;
        summary.focus({ preventScroll: true });
        summary.scrollIntoView({ block: 'start' });
      });
      list.append(row);
    }
  }
  championFilter.addEventListener('change', render);
  difficultyFilter.addEventListener('change', render);
  reset.addEventListener('click', () => {
    championFilter.value = difficultyFilter.value = '';
    render();
    championFilter.focus();
  });
  render();
}
