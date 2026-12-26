import { TICK_RATE } from '../content/rules';

import type { ChallengeRecord } from '../storage/challenge-record';

export const CHALLENGE_SECONDS = 10;
const duration = CHALLENGE_SECONDS * TICK_RATE;

/** A local scorecard. Only observe HP after live steps, never mutate the match. */
export class DummyChallenge {
  private target: { hp: number } | null = null;
  private lastHealth = 0;
  private startTick: number | null = null;
  private previousBest = 0;
  damage = 0;
  best: number;

  constructor(readonly record?: ChallengeRecord) {
    this.best = record?.best ?? 0;
  }

  phase: 'idle' | 'ready' | 'running' | 'complete' = 'idle';

  arm(target: { hp: number }): void {
    this.record?.refresh();
    this.best = this.record?.best ?? this.best;
    this.previousBest = this.best;
    this.target = target;
    this.lastHealth = target.hp;
    this.startTick = null;
    this.damage = 0;
    this.phase = 'ready';
  }

  dismiss(): void {
    this.target = null;
    this.phase = 'idle';
  }

  sample(tick: number): void {
    if (!this.target) return;
    if (this.startTick !== null && tick >= this.startTick + duration) {
      this.previousBest = this.record?.add(this.damage) ?? this.best;
      this.best = Math.max(this.best, this.damage, this.record?.best ?? 0);
      this.target = null;
      this.phase = 'complete';
      return;
    }
    const loss = this.lastHealth - this.target.hp;
    this.lastHealth = this.target.hp;
    if (loss <= 0) return;
    this.startTick ??= tick;
    this.phase = 'running';
    this.damage += loss;
  }

  remaining(tick: number): number {
    if (this.startTick === null) return CHALLENGE_SECONDS;
    return Math.max(0, this.startTick + duration - tick) / TICK_RATE;
  }

  get comparison(): string {
    if (this.phase !== 'running' && this.phase !== 'complete') return '';
    const complete = this.phase === 'complete';
    if (!this.previousBest) return complete ? 'First personal best' : 'First attempt';
    const difference = this.damage - this.previousBest;
    if (difference === 0) return 'Personal best tied';
    // Distinguish fractional improvements even when both displayed totals round alike.
    const gap = Math.abs(difference) < 1 ? '<1' : Math.round(Math.abs(difference));
    if (difference < 0) return complete ? `${gap} below best` : `${gap} to tie best`;
    return complete ? `New best by ${gap}` : `${gap} above best`;
  }
}
