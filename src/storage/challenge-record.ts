const historyLimit = 5;
type ScoreStorage = Pick<Storage, 'getItem' | 'setItem'>;

function validScore(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    value > 0 &&
    value <= Number.MAX_SAFE_INTEGER
  );
}

/** Scores belong to a browser and a champion, never a match snapshot. */
export class ChallengeRecord {
  private readonly key: string;
  private scores: number[] = [];
  private high = 0;
  private localOnly = false;

  constructor(
    champion: string,
    private readonly storage?: ScoreStorage
  ) {
    this.key = 'browser-moba.dummy-challenge.v1.' + champion;
    this.load();
  }

  get best(): number {
    return this.high;
  }

  get recent(): readonly number[] {
    return this.scores;
  }

  get sessionOnly(): boolean {
    return this.localOnly;
  }

  private load(): void {
    try {
      const raw = (this.storage ?? globalThis.localStorage).getItem(this.key);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (!Array.isArray(data?.recent)) return;
      this.scores = data.recent.filter(validScore).slice(0, historyLimit);
      this.high = Math.max(this.high, validScore(data.best) ? data.best : 0, ...this.scores);
    } catch {
      // Missing storage or damaged local data must not interrupt practice.
    }
  }

  add(damage: number): void {
    if (!validScore(damage)) return;
    // Pick up attempts made in another tab, preserving any unsaved session results.
    if (!this.localOnly) this.load();
    this.high = Math.max(this.high, damage);
    this.scores = [damage, ...this.scores.slice(0, historyLimit - 1)];
    try {
      (this.storage ?? globalThis.localStorage).setItem(
        this.key,
        JSON.stringify({ best: this.high, recent: this.scores })
      );
      this.localOnly = false;
    } catch {
      this.localOnly = true;
    }
  }
}
