import { BOT_DIFFICULTIES } from '../content/bot-difficulty';
import { ROLE_LABELS } from '../content/bot-roles';
import { championProfile } from '../content/champion-profiles';
import { reportFromResult, reportItem, type HistoryEntry } from './match-history';

const header =
  'Recorded at (UTC),Result,Bot difficulty,Champion,Role,Duration (mm:ss),Level,Kills,Deaths,Assists,CS,CS/min,KP (%),Team kills,Team CS,Opponent kills,Opponent CS,Final build';

function csvCell(value: string | number | null): string {
  const text = String(value ?? '');
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function matchHistoryCsv(entries: readonly HistoryEntry[]): string {
  const lines = [header];
  const newestFirst = [...entries].sort((a, b) => b.recordedAt - a.recordedAt);
  for (const { recordedAt, result } of newestFirst) {
    const {
      duration,
      teams: [allies, enemies],
    } = reportFromResult(result);
    const player = allies.rows.find((row) => row.player)!;
    const build = player.inventory
      .map((id, slot) => reportItem(id, player.slotStacks?.[slot])?.name)
      .filter(Boolean)
      .join(', ');
    const cells = [
      new Date(recordedAt).toISOString(),
      result.winner === 'blue' ? 'Victory' : 'Defeat',
      BOT_DIFFICULTIES[result.difficulty].name,
      championProfile(player.champion).name,
      player.role && ROLE_LABELS[player.role],
      duration,
      player.level,
      player.kills,
      player.deaths,
      player.assists,
      player.cs,
      player.pace,
      player.participation,
      allies.kills,
      allies.cs,
      enemies.kills,
      enemies.cs,
      build,
    ];
    lines.push(cells.map(csvCell).join(','));
  }
  return lines.join('\r\n') + '\r\n';
}

export function downloadMatchHistory(entries: readonly HistoryEntry[]): void {
  if (!entries.length) return;
  // A UTF-8 signature keeps item names intact in desktop spreadsheets.
  const file = new Blob(['\uFEFF', matchHistoryCsv(entries)], { type: 'text/csv;charset=utf-8' });
  const link = document.createElement('a');
  const url = URL.createObjectURL(file);
  link.href = url;
  link.download = 'web-lol-match-history.csv';
  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
}
