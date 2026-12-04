import type * as THREE from 'three';

/** GPU-only LRU eviction. Original CPU texture data stays available for an exact
 * re-upload. Textures drawn this frame are never evicted to satisfy a budget. */
export class MapTextureResidency {
  private frame = 0;
  private entries = new Map<
    THREE.Texture,
    { bytes: number; lastFrame: number; drawnFrame: number; resident: boolean }
  >();
  private _residentBytes = 0;
  private _residentCount = 0;
  private _currentFrameBytes = 0;
  evictions = 0;
  constructor(readonly budgetBytes = 256 * 1024 * 1024) {}
  /** The restored WebGL context has no old allocations. Keep original CPU
   * textures and lifetime eviction counters, but forget all residency claims. */
  contextRestored() {
    this.entries.clear();
    this._residentBytes = 0;
    this._residentCount = 0;
    this._currentFrameBytes = 0;
  }
  beginFrame() {
    this.frame++;
    this._currentFrameBytes = 0;
  }
  isResident(texture: THREE.Texture): boolean {
    return this.entries.get(texture)?.resident === true;
  }
  touch(texture: THREE.Texture, bytes: number) {
    const existing = this.entries.get(texture);
    if (existing) {
      if (!existing.resident) {
        this._residentBytes += bytes;
        this._residentCount++;
        existing.resident = true;
        existing.bytes = bytes;
      } else if (existing.bytes !== bytes) {
        this._residentBytes += bytes - existing.bytes;
        if (existing.drawnFrame === this.frame) this._currentFrameBytes += bytes - existing.bytes;
        existing.bytes = bytes;
      }
      if (existing.drawnFrame !== this.frame) {
        this._currentFrameBytes += existing.bytes;
        existing.drawnFrame = this.frame;
      }
      existing.lastFrame = this.frame;
    } else {
      this.entries.set(texture, {
        bytes,
        lastFrame: this.frame,
        drawnFrame: this.frame,
        resident: true,
      });
      this._residentBytes += bytes;
      this._residentCount++;
      this._currentFrameBytes += bytes;
    }
  }
  endFrame() {
    if (this._residentBytes <= this.budgetBytes) return;
    const candidates: Array<
      [THREE.Texture, { bytes: number; lastFrame: number; drawnFrame: number; resident: boolean }]
    > = [];
    for (const pair of this.entries) {
      const e = pair[1];
      if (e.resident && e.drawnFrame !== this.frame) candidates.push(pair);
    }
    candidates.sort((a, b) => a[1].lastFrame - b[1].lastFrame);
    for (let i = 0; i < candidates.length; i++) {
      if (this._residentBytes <= this.budgetBytes) break;
      const [texture, entry] = candidates[i];
      texture.dispose();
      entry.resident = false;
      this._residentBytes -= entry.bytes;
      this._residentCount--;
      this.evictions++;
    }
  }
  /** Warm nearby textures after drawing. Never displace visible or other nearby
   * textures, and never exceed the residency target for speculative uploads. */
  prefetch(
    nearby: ReadonlyMap<THREE.Texture, number>,
    upload: (texture: THREE.Texture) => void,
    now = () => performance.now(),
    maxUploads = 2,
    maxMS = 2,
    prepare?: (texture: THREE.Texture) => boolean
  ) {
    const start = now();
    let count = 0;
    for (const [texture, bytes] of nearby) {
      if (count >= maxUploads || now() - start >= maxMS) break;
      const existing = this.entries.get(texture);
      if (existing?.resident) continue;
      let available = this.budgetBytes - this._residentBytes;
      let candidates:
        | Array<
            [
              THREE.Texture,
              { bytes: number; lastFrame: number; drawnFrame: number; resident: boolean },
            ]
          >
        | undefined;
      if (available < bytes) {
        candidates = [];
        let reclaimable = 0;
        for (const pair of this.entries) {
          const e = pair[1];
          if (e.resident && e.drawnFrame !== this.frame && !nearby.has(pair[0])) {
            candidates.push(pair);
            reclaimable += e.bytes;
          }
        }
        if (available + reclaimable < bytes) continue;
        candidates.sort((a, b) => a[1].lastFrame - b[1].lastFrame);
      }
      if (prepare && !prepare(texture)) continue;
      if (candidates) {
        for (let i = 0; i < candidates.length; i++) {
          if (available >= bytes) break;
          const [old, entry] = candidates[i];
          old.dispose();
          entry.resident = false;
          available += entry.bytes;
          this._residentBytes -= entry.bytes;
          this._residentCount--;
          this.evictions++;
        }
      }
      upload(texture);
      if (existing) {
        existing.bytes = bytes;
        existing.lastFrame = this.frame;
        existing.drawnFrame = -1;
        existing.resident = true;
      } else {
        this.entries.set(texture, {
          bytes,
          lastFrame: this.frame,
          drawnFrame: -1,
          resident: true,
        });
      }
      this._residentBytes += bytes;
      this._residentCount++;
      count++;
    }
    return count;
  }
  get residentBytes() {
    return this._residentBytes;
  }
  get currentFrameBytes() {
    return this._currentFrameBytes;
  }
  get residentCount() {
    return this._residentCount;
  }
}
