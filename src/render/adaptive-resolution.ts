import { RENDER_SCALES, type RenderScale } from '../storage/player-settings';

/** One observation per complete half-second FPS window, independent of simulation time. */
export class AdaptiveResolution {
  private slow = 0;
  private fast = 0;
  private sinceUpgrade = Infinity;
  private upgradeDelay = 10;

  reset(): void {
    this.slow = this.fast = 0;
    this.sinceUpgrade = Infinity;
    this.upgradeDelay = 10;
  }

  observe(fps: number, scale: RenderScale): RenderScale {
    const level = RENDER_SCALES.indexOf(scale);
    this.sinceUpgrade++;
    this.slow = fps < 28 ? this.slow + 1 : 0;
    this.fast = fps >= 52 ? this.fast + 1 : 0;
    if (this.slow >= 3 && level > 0) {
      // An upgrade that immediately overloaded the device should not be retried
      // every few seconds. Back off until the higher setting proves sustainable.
      if (this.sinceUpgrade <= 6) this.upgradeDelay = Math.min(40, this.upgradeDelay * 2);
      this.sinceUpgrade = Infinity;
      this.slow = 0;
      return RENDER_SCALES[level - 1];
    }
    if (this.sinceUpgrade > 6 && this.sinceUpgrade !== Infinity) this.upgradeDelay = 10;
    if (this.fast >= this.upgradeDelay && level < RENDER_SCALES.length - 1) {
      this.fast = this.sinceUpgrade = 0;
      return RENDER_SCALES[level + 1];
    }
    return scale;
  }
}
