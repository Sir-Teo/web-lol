import type { VisionSource } from '../simulation/vision';
import type { Vec2 } from '../simulation/math';

interface ObserverSamples {
  x0: number;
  y0: number;
  width: number;
  height: number;
  /** 0 = unknown, 1 = visible, 2 = blocked. Includes radial rejection. */
  samples: Uint8Array;
}

/** Exact presentation sampling. Gameplay never reads this cache. */
export class FogSampler {
  private observers = new Map<string, ObserverSamples>();
  private nextObservers = new Map<string, ObserverSamples>();
  private revision: number | undefined;
  private sight?: (from: Vec2, to: Vec2) => boolean;
  private mask: Uint8Array;
  private prevMask: Uint8Array;
  private maskU32: Uint32Array | null;
  private prevMaskU32: Uint32Array | null;
  private hasSampled = false;
  changed = true;
  private coordinates: Float64Array;
  private readonly point: Vec2 = { x: 0, y: 0 };

  constructor(
    readonly size: number,
    readonly span: number
  ) {
    this.mask = new Uint8Array(size * size);
    this.prevMask = new Uint8Array(size * size);
    this.maskU32 = (size * size) % 4 === 0 ? new Uint32Array(this.mask.buffer) : null;
    this.prevMaskU32 = (size * size) % 4 === 0 ? new Uint32Array(this.prevMask.buffer) : null;
    this.coordinates = Float64Array.from(
      { length: size },
      (_, i) => ((i + 0.5) / size - 0.5) * span
    );
  }

  /** A revision is an explicit promise that terrain sight is unchanged until it advances.
   * Omitting it disables cross-update reuse, including for mutable custom battlefields.
   * Only current source keys survive an update; dead/expired/moved observers are evicted.
   */
  sample(
    sources: readonly VisionSource[],
    sight: (from: Vec2, to: Vec2) => boolean,
    revision?: number
  ): Uint8Array {
    if (revision === undefined || revision !== this.revision || sight !== this.sight)
      this.observers.clear();
    this.revision = revision;
    this.sight = sight;
    const mask = this.mask;
    mask.fill(0);
    const prevObservers = this.observers;
    const current = this.nextObservers;
    current.clear();
    const point = this.point;
    const size = this.size,
      span = this.span,
      invSpanSize = size / span,
      halfSize = size * 0.5,
      coords = this.coordinates;
    for (let s = 0; s < sources.length; s++) {
      const source = sources[s];
      const sx = source.x,
        sy = source.y,
        r = source.radius,
        unobstructed = !!source.unobstructed;
      // No quantization: sub-cell movement can change a terrain ray.
      const key = `${sx},${sy},${r},${unobstructed}`;
      let entry = current.get(key) ?? prevObservers.get(key);
      if (!entry) {
        const x0 = Math.max(0, Math.floor((sx - r) * invSpanSize + halfSize));
        const y0 = Math.max(0, Math.floor((sy - r) * invSpanSize + halfSize));
        const x1 = Math.min(size - 1, Math.ceil((sx + r) * invSpanSize + halfSize));
        const y1 = Math.min(size - 1, Math.ceil((sy + r) * invSpanSize + halfSize));
        const width = Math.max(0, x1 - x0 + 1),
          height = Math.max(0, y1 - y0 + 1);
        entry = { x0, y0, width, height, samples: new Uint8Array(width * height) };
      }
      current.set(key, entry);
      const { x0, y0, width, height, samples } = entry;
      const r2 = r * r;
      const r2Eps = r2 * 1.000001;
      const r2Low = r2 * 0.999999;
      for (let y = 0; y < height; y++) {
        const py = coords[y0 + y];
        const dy = sy - py;
        if (dy > r || dy < -r) continue;
        const dy2 = dy * dy;
        point.y = py;
        const outRow = (y0 + y) * size + x0;
        const sampleRow = y * width;
        for (let x = 0; x < width; x++) {
          const output = outRow + x;
          if (mask[output]) continue;
          const index = sampleRow + x;
          let value = samples[index];
          if (!value) {
            const px = coords[x0 + x];
            const dx = sx - px;
            if (dx > r || dx < -r) {
              value = 2;
            } else {
              const d2 = dx * dx + dy2;
              if (d2 > r2Eps) {
                value = 2;
              } else if (d2 < r2Low) {
                point.x = px;
                value = unobstructed || sight(source, point) ? 1 : 2;
              } else {
                point.x = px;
                value = Math.hypot(dx, dy) <= r && (unobstructed || sight(source, point)) ? 1 : 2;
              }
            }
            samples[index] = value;
          }
          if (value === 1) mask[output] = 1;
        }
      }
    }
    prevObservers.clear();
    this.observers = current;
    this.nextObservers = prevObservers;

    let changed = !this.hasSampled;
    if (!changed) {
      const m32 = this.maskU32,
        p32 = this.prevMaskU32;
      if (m32 && p32) {
        for (let i = 0; i < m32.length; i++) {
          if (m32[i] !== p32[i]) {
            changed = true;
            break;
          }
        }
      } else {
        const prev = this.prevMask;
        for (let i = 0; i < mask.length; i++) {
          if (mask[i] !== prev[i]) {
            changed = true;
            break;
          }
        }
      }
    }
    this.hasSampled = true;
    this.changed = changed;
    if (changed) this.prevMask.set(mask);
    return mask;
  }
}
