/** Count presented frames against wall time, independently of simulation catch-up limits. */
export class FrameRate {
  value: number | null = null;
  private started: number | undefined;
  private frames = 0;

  reset(): void {
    this.started = undefined;
    this.frames = 0;
  }

  /** Return each new measurement once. The HUD can still read the last value between samples. */
  record(now: number): number | null {
    if (this.started === undefined) {
      this.started = now;
      return null;
    }
    this.frames++;
    const elapsed = now - this.started;
    if (elapsed < 500) return null;
    this.value = (this.frames * 1000) / elapsed;
    this.started = now;
    this.frames = 0;
    return this.value;
  }
}
