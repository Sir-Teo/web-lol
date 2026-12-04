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
  private revision: number | undefined;
  private sight?: (from: Vec2, to: Vec2) => boolean;
  private mask: Uint8Array;
  private coordinates: Float64Array;

  constructor(
    readonly size: number,
    readonly span: number
  ) {
    this.mask = new Uint8Array(size * size);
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
    const current = new Map<string, ObserverSamples>();
    const point = { x: 0, y: 0 };
    const size = this.size,
      span = this.span,
      coords = this.coordinates;
    for (let s = 0; s < sources.length; s++) {
      const source = sources[s];
      const sx = source.x,
        sy = source.y,
        r = source.radius,
        unobstructed = !!source.unobstructed;
      // No quantization: sub-cell movement can change a terrain ray.
      const key = `${sx},${sy},${r},${unobstructed}`;
      let entry = current.get(key) ?? this.observers.get(key);
      if (!entry) {
        const x0 = Math.max(0, Math.floor(((sx - r) / span + 0.5) * size));
        const y0 = Math.max(0, Math.floor(((sy - r) / span + 0.5) * size));
        const x1 = Math.min(size - 1, Math.ceil(((sx + r) / span + 0.5) * size));
        const y1 = Math.min(size - 1, Math.ceil(((sy + r) / span + 0.5) * size));
        const width = Math.max(0, x1 - x0 + 1),
          height = Math.max(0, y1 - y0 + 1);
        entry = { x0, y0, width, height, samples: new Uint8Array(width * height) };
      }
      current.set(key, entry);
      const { x0, y0, width, height, samples } = entry;
      const r2Eps = r * r * 1.000001;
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
            if (dx > r || dx < -r || dx * dx + dy2 > r2Eps) {
              value = 2;
            } else {
              point.x = px;
              value = Math.hypot(dx, dy) <= r && (unobstructed || sight(source, point)) ? 1 : 2;
            }
            samples[index] = value;
          }
          if (value === 1) mask[output] = 1;
        }
      }
    }
    this.observers = current;
    return mask;
  }
}
