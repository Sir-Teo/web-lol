import { clamp, distance, lerp, segmentDistance, type Vec2 } from './math';
import type { Team } from './types';
import type { TerrainQueries, NavigationCircle } from './battlefield';

export interface NavGridMetadata {
  width: number;
  height: number;
  cellSize: number;
  minimum: number[];
  heightWidth: number;
  heightHeight: number;
  heightSpacing: number[];
  sections: { flags: number[]; heights: number[] };
}

const BRUSH = 1,
  WALL = 2,
  STRUCTURE = 4,
  TRANSPARENT = 64;
const BLUE_GATE = 1024,
  RED_GATE = 2048,
  NEUTRAL_VISION = 4096;
const HALF = 7425;

/** Source X/Z to centered simulation X/Y. Heights remain in source game units. */
export const fromRiot = (x: number, z: number): Vec2 => ({ x: x - HALF, y: HALF - z });
export const toRiot = (point: Vec2): Vec2 => ({ x: point.x + HALF, y: HALF - point.y });

/** Exact squared distance between a segment and an axis-aligned cell rectangle. */
function segmentBoxDistance(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  x: number,
  y: number,
  size: number
): number {
  const dx = bx - ax,
    dy = by - ay;
  const xMax = x + size,
    yMax = y + size;
  let lo = 0,
    hi = 1;
  if (dx === 0) {
    if (ax < x || ax > xMax) lo = 2;
  } else {
    const t1 = (x - ax) / dx,
      t2 = (xMax - ax) / dx;
    lo = Math.max(lo, Math.min(t1, t2));
    hi = Math.min(hi, Math.max(t1, t2));
  }
  if (lo !== 2) {
    if (dy === 0) {
      if (ay < y || ay > yMax) lo = 2;
    } else {
      const t1 = (y - ay) / dy,
        t2 = (yMax - ay) / dy;
      lo = Math.max(lo, Math.min(t1, t2));
      hi = Math.min(hi, Math.max(t1, t2));
    }
  }
  if (lo <= hi) return 0;
  const acx = ax < x ? x : ax > xMax ? xMax : ax;
  const acy = ay < y ? y : ay > yMax ? yMax : ay;
  const bcx = bx < x ? x : bx > xMax ? xMax : bx;
  const bcy = by < y ? y : by > yMax ? yMax : by;
  const da = (ax - acx) ** 2 + (ay - acy) ** 2;
  const db = (bx - bcx) ** 2 + (by - bcy) ** 2;
  let best = da < db ? da : db;
  const length = dx * dx + dy * dy;
  let t = length ? clamp(((x - ax) * dx + (y - ay) * dy) / length, 0, 1) : 0;
  let d = (x - ax - dx * t) ** 2 + (y - ay - dy * t) ** 2;
  if (d < best) best = d;
  t = length ? clamp(((xMax - ax) * dx + (y - ay) * dy) / length, 0, 1) : 0;
  d = (xMax - ax - dx * t) ** 2 + (y - ay - dy * t) ** 2;
  if (d < best) best = d;
  t = length ? clamp(((x - ax) * dx + (yMax - ay) * dy) / length, 0, 1) : 0;
  d = (x - ax - dx * t) ** 2 + (yMax - ay - dy * t) ** 2;
  if (d < best) best = d;
  t = length ? clamp(((xMax - ax) * dx + (yMax - ay) * dy) / length, 0, 1) : 0;
  d = (xMax - ax - dx * t) ** 2 + (yMax - ay - dy * t) ** 2;
  if (d < best) best = d;
  return best;
}

export class NavGrid implements TerrainQueries {
  readonly flags: Uint16Array;
  readonly heightRange: [number, number] = [Infinity, -Infinity];
  private readonly width: number;
  private readonly height: number;
  private readonly cellSize: number;
  private readonly minX: number;
  private readonly minZ: number;
  private heights: Float32Array;
  private brush: Int32Array;
  private gates: Int32Array;
  private passability = new Map<string, Uint8Array>();
  private edgePassability = new Map<string, Uint16Array>();
  private costs: Float64Array;
  private parents: Int32Array;
  private stamps: Uint32Array;
  private generation = 0;
  private heapIndex = new Int32Array(256);
  private heapScore = new Float64Array(256);
  private heapCost = new Float64Array(256);
  private heapLen = 0;

  constructor(
    readonly metadata: NavGridMetadata,
    bytes: ArrayBuffer
  ) {
    const m = metadata,
      count = m.width * m.height,
      view = new DataView(bytes);
    if (
      !Number.isInteger(count) ||
      count <= 0 ||
      count > 4_000_000 ||
      m.cellSize <= 0 ||
      m.heightSpacing.some((x) => !Number.isFinite(x) || x <= 0)
    )
      throw new Error('Invalid navigation dimensions');
    this.width = m.width;
    this.height = m.height;
    this.cellSize = m.cellSize;
    this.minX = m.minimum[0];
    this.minZ = m.minimum[2];
    this.flags = Uint16Array.from({ length: count }, (_, i) =>
      view.getUint16(m.sections.flags[0] + i * 2, true)
    );
    this.heights = Float32Array.from({ length: m.heightWidth * m.heightHeight }, (_, i) =>
      view.getFloat32(m.sections.heights[0] + i * 4, true)
    );
    if (this.heights.some((x) => !Number.isFinite(x)))
      throw new Error('Invalid navigation elevation');
    for (const value of this.heights) {
      this.heightRange[0] = Math.min(this.heightRange[0], value);
      this.heightRange[1] = Math.max(this.heightRange[1], value);
    }
    this.brush = this.components(BRUSH);
    this.gates = this.components(NEUTRAL_VISION);
    this.costs = new Float64Array(count);
    this.parents = new Int32Array(count);
    this.stamps = new Uint32Array(count);
  }
  private heapPush(index: number, score: number, cost: number): void {
    let i = this.heapLen++;
    if (this.heapLen > this.heapIndex.length) {
      const nextCap = this.heapIndex.length * 2;
      const ni = new Int32Array(nextCap);
      const ns = new Float64Array(nextCap);
      const nc = new Float64Array(nextCap);
      ni.set(this.heapIndex);
      ns.set(this.heapScore);
      nc.set(this.heapCost);
      this.heapIndex = ni;
      this.heapScore = ns;
      this.heapCost = nc;
    }
    const hi = this.heapIndex,
      hs = this.heapScore,
      hc = this.heapCost;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      const ps = hs[parent];
      if (!(score < ps || (score === ps && index < hi[parent]))) break;
      hi[i] = hi[parent];
      hs[i] = ps;
      hc[i] = hc[parent];
      i = parent;
    }
    hi[i] = index;
    hs[i] = score;
    hc[i] = cost;
  }
  private heapPopTop(): void {
    const len = --this.heapLen;
    if (len <= 0) return;
    const hi = this.heapIndex,
      hs = this.heapScore,
      hc = this.heapCost;
    const lastI = hi[len],
      lastS = hs[len],
      lastC = hc[len];
    let i = 0;
    while (true) {
      let child = (i << 1) + 1;
      if (child >= len) break;
      const right = child + 1;
      if (
        right < len &&
        (hs[right] < hs[child] || (hs[right] === hs[child] && hi[right] < hi[child]))
      )
        child = right;
      const cs = hs[child];
      if (!(cs < lastS || (cs === lastS && hi[child] < lastI))) break;
      hi[i] = hi[child];
      hs[i] = cs;
      hc[i] = hc[child];
      i = child;
    }
    hi[i] = lastI;
    hs[i] = lastS;
    hc[i] = lastC;
  }
  private index(x: number, z: number): number {
    return x >= 0 && z >= 0 && x < this.width && z < this.height ? z * this.width + x : -1;
  }
  cell(point: Vec2): number {
    const size = this.cellSize;
    return this.index(
      Math.floor((point.x + HALF - this.minX) / size),
      Math.floor((HALF - point.y - this.minZ) / size)
    );
  }
  center(index: number): Vec2 {
    return fromRiot(
      this.minX + ((index % this.width) + 0.5) * this.cellSize,
      this.minZ + (Math.floor(index / this.width) + 0.5) * this.cellSize
    );
  }
  flagsAt(point: Vec2): number {
    const i = this.cell(point);
    return i < 0 ? WALL : this.flags[i];
  }
  inBrush(point: Vec2): boolean {
    return (this.flagsAt(point) & BRUSH) !== 0;
  }
  heightAt(point: Vec2): number {
    const m = this.metadata;
    const lx = point.x + HALF - this.minX,
      lz = HALF - point.y - this.minZ;
    const x = clamp(lx / m.heightSpacing[0], 0, m.heightWidth - 1),
      z = clamp(lz / m.heightSpacing[1], 0, m.heightHeight - 1);
    const ix = Math.floor(x),
      iz = Math.floor(z),
      tx = x - ix,
      tz = z - iz;
    const ix1 = Math.min(ix + 1, m.heightWidth - 1),
      iz1 = Math.min(iz + 1, m.heightHeight - 1);
    const row0 = iz * m.heightWidth,
      row1 = iz1 * m.heightWidth;
    return lerp(
      lerp(this.heights[row0 + ix], this.heights[row0 + ix1], tx),
      lerp(this.heights[row1 + ix], this.heights[row1 + ix1], tx),
      tz
    );
  }
  private blocked(index: number, team: Team): boolean {
    if (index < 0) return true;
    const flags = this.flags[index];
    return !!(flags & (WALL | STRUCTURE)) || !!(flags & (team === 'blue' ? RED_GATE : BLUE_GATE));
  }
  private components(mask: number): Int32Array {
    const labels = new Int32Array(this.flags.length),
      queue = new Int32Array(this.flags.length);
    let next = 0;
    for (let start = 0; start < labels.length; start++) {
      if (labels[start] || !(this.flags[start] & mask)) continue;
      let read = 0,
        write = 1;
      queue[0] = start;
      labels[start] = ++next;
      while (read < write) {
        const i = queue[read++],
          x = i % this.width,
          z = Math.floor(i / this.width);
        for (const [dx, dz] of [
          [-1, 0],
          [1, 0],
          [0, -1],
          [0, 1],
        ]) {
          const j = this.index(x + dx, z + dz);
          if (j >= 0 && !labels[j] && this.flags[j] & mask) {
            labels[j] = next;
            queue[write++] = j;
          }
        }
      }
    }
    return labels;
  }
  walkable(point: Vec2, radius: number, team: Team = 'blue'): boolean {
    const px = point.x,
      py = point.y;
    if (!Number.isFinite(px) || !Number.isFinite(py) || !Number.isFinite(radius) || radius < 0)
      return false;
    const ax = px + HALF - this.minX,
      az = HALF - py - this.minZ;
    const size = this.cellSize,
      width = this.width,
      height = this.height;
    if (ax < radius || az < radius || ax > width * size - radius || az > height * size - radius)
      return false;
    const pad = Math.ceil(radius / size),
      threshold = radius * radius;
    const blockMask = WALL | STRUCTURE | (team === 'blue' ? RED_GATE : BLUE_GATE);
    const flags = this.flags;
    const cx = Math.floor(ax / size),
      cz = Math.floor(az / size);
    for (let dz = -pad; dz <= pad; dz++) {
      const gz = cz + dz;
      const inZ = gz >= 0 && gz < height;
      const row = gz * width;
      const bz0 = gz * size,
        bz1 = bz0 + size;
      const clampedZ = az < bz0 ? bz0 : az > bz1 ? bz1 : az;
      const ez = az - clampedZ;
      const ez2 = ez * ez;
      for (let dx = -pad; dx <= pad; dx++) {
        const gx = cx + dx;
        if (inZ && gx >= 0 && gx < width && !(flags[row + gx] & blockMask)) continue;
        const bx0 = gx * size,
          bx1 = bx0 + size;
        const clampedX = ax < bx0 ? bx0 : ax > bx1 ? bx1 : ax;
        const ex = ax - clampedX;
        if (ex * ex + ez2 <= threshold) return false;
      }
    }
    return true;
  }
  lineWalkable(from: Vec2, to: Vec2, radius: number, team: Team = 'blue'): boolean {
    if (
      !Number.isFinite(from.x) ||
      !Number.isFinite(from.y) ||
      !Number.isFinite(to.x) ||
      !Number.isFinite(to.y) ||
      !Number.isFinite(radius) ||
      radius < 0
    )
      return false;
    const ax = from.x + HALF - this.minX,
      az = HALF - from.y - this.minZ;
    const bx = to.x + HALF - this.minX,
      bz = HALF - to.y - this.minZ;
    const size = this.cellSize,
      width = this.width,
      height = this.height;
    const maxW = width * size - radius,
      maxH = height * size - radius;
    if (
      ax < radius ||
      az < radius ||
      ax > maxW ||
      az > maxH ||
      bx < radius ||
      bz < radius ||
      bx > maxW ||
      bz > maxH
    )
      return false;
    const pad = Math.ceil(radius / size),
      threshold = radius * radius;
    const blockMask = WALL | STRUCTURE | (team === 'blue' ? RED_GATE : BLUE_GATE);
    const flags = this.flags;
    const cellClear = (cx: number, cz: number): boolean => {
      for (let dz = -pad; dz <= pad; dz++) {
        const gz = cz + dz;
        const inZ = gz >= 0 && gz < height;
        const row = gz * width;
        const y0 = gz * size;
        for (let dx = -pad; dx <= pad; dx++) {
          const gx = cx + dx;
          if (inZ && gx >= 0 && gx < width && !(flags[row + gx] & blockMask)) continue;
          if (segmentBoxDistance(ax, az, bx, bz, gx * size, y0, size) <= threshold) return false;
        }
      }
      return true;
    };
    // Supercover DDA includes both side cells when a ray crosses a grid corner.
    const dx = bx - ax,
      dz = bz - az;
    let x = Math.floor(ax / size),
      z = Math.floor(az / size);
    const ex = Math.floor(bx / size),
      ez = Math.floor(bz / size),
      sx = Math.sign(dx),
      sz = Math.sign(dz);
    const stepX = dx ? size / Math.abs(dx) : Infinity,
      stepZ = dz ? size / Math.abs(dz) : Infinity;
    let tx = dx ? ((x + (sx > 0 ? 1 : 0)) * size - ax) / dx : Infinity;
    let tz = dz ? ((z + (sz > 0 ? 1 : 0)) * size - az) / dz : Infinity;
    const maxSteps = Math.abs(ex - x) + Math.abs(ez - z) + 2;
    for (let n = 0; n <= maxSteps; n++) {
      if (!cellClear(x, z)) return false;
      if (x === ex && z === ez) return true;
      if (Math.abs(tx - tz) < 1e-12) {
        if (!cellClear(x + sx, z) || !cellClear(x, z + sz)) return false;
        x += sx;
        z += sz;
        tx += stepX;
        tz += stepZ;
      } else if (tx < tz) {
        x += sx;
        tx += stepX;
      } else {
        z += sz;
        tz += stepZ;
      }
    }
    return false;
  }
  lineOfSight(from: Vec2, to: Vec2): boolean {
    if (
      !Number.isFinite(from.x) ||
      !Number.isFinite(from.y) ||
      !Number.isFinite(to.x) ||
      !Number.isFinite(to.y)
    )
      return false;
    const size = this.cellSize,
      width = this.width,
      height = this.height;
    const ax = from.x + HALF - this.minX,
      az = HALF - from.y - this.minZ;
    const bx = to.x + HALF - this.minX,
      bz = HALF - to.y - this.minZ;
    let x = Math.floor(ax / size),
      z = Math.floor(az / size);
    const ex = Math.floor(bx / size),
      ez = Math.floor(bz / size);
    if (x < 0 || z < 0 || x >= width || z >= height || ex < 0 || ez < 0 || ex >= width || ez >= height)
      return false;
    const start = z * width + x,
      end = ez * width + ex;
    const flags = this.flags,
      brushLabels = this.brush,
      gateLabels = this.gates;
    const brush = brushLabels[start],
      sourceGate = gateLabels[start],
      targetGate = gateLabels[end];
    // Supercover DDA includes both side cells when a ray crosses a grid corner.
    const dx = bx - ax,
      dz = bz - az;
    const sx = Math.sign(dx),
      sz = Math.sign(dz);
    const stepX = dx ? size / Math.abs(dx) : Infinity,
      stepZ = dz ? size / Math.abs(dz) : Infinity;
    let tx = dx ? ((x + (sx > 0 ? 1 : 0)) * size - ax) / dx : Infinity;
    let tz = dz ? ((z + (sz > 0 ? 1 : 0)) * size - az) / dz : Infinity;
    const maxSteps = Math.abs(ex - x) + Math.abs(ez - z) + 2;
    for (let n = 0; n <= maxSteps; n++) {
      if (x < 0 || z < 0 || x >= width || z >= height) return false;
      const i = z * width + x;
      const f = flags[i];
      if (f & WALL && !(f & TRANSPARENT) && i !== end) return false;
      const b = brushLabels[i];
      if (b && b !== brush) return false;
      const g = gateLabels[i];
      if (g && g !== sourceGate && g !== targetGate) return false;
      if (x === ex && z === ez) return true;
      if (Math.abs(tx - tz) < 1e-12) {
        const x1 = x + sx;
        if (x1 < 0 || x1 >= width) return false;
        const i1 = z * width + x1;
        const f1 = flags[i1];
        if (f1 & WALL && !(f1 & TRANSPARENT) && i1 !== end) return false;
        const b1 = brushLabels[i1];
        if (b1 && b1 !== brush) return false;
        const g1 = gateLabels[i1];
        if (g1 && g1 !== sourceGate && g1 !== targetGate) return false;
        const z2 = z + sz;
        if (z2 < 0 || z2 >= height) return false;
        const i2 = z2 * width + x;
        const f2 = flags[i2];
        if (f2 & WALL && !(f2 & TRANSPARENT) && i2 !== end) return false;
        const b2 = brushLabels[i2];
        if (b2 && b2 !== brush) return false;
        const g2 = gateLabels[i2];
        if (g2 && g2 !== sourceGate && g2 !== targetGate) return false;
        x = x1;
        z = z2;
        tx += stepX;
        tz += stepZ;
      } else if (tx < tz) {
        x += sx;
        tx += stepX;
      } else {
        z += sz;
        tz += stepZ;
      }
    }
    return false;
  }
  private passable(radius: number, team: Team): Uint8Array {
    const key = `${radius}:${team}`;
    let result = this.passability.get(key);
    if (!result) {
      result = Uint8Array.from(this.flags, (_, i) =>
        Number(!this.blocked(i, team) && this.walkable(this.center(i), radius, team))
      );
      this.passability.set(key, result);
    }
    return result;
  }
  private edgeCache(radius: number, team: Team): Uint16Array {
    const key = `${radius}:${team}`;
    let cache = this.edgePassability.get(key);
    if (!cache) {
      cache = new Uint16Array(this.flags.length);
      this.edgePassability.set(key, cache);
    }
    return cache;
  }
  reachable(point: Vec2, radius: number, team: Team = 'blue'): Vec2 {
    // Callers may pass a Unit as a Vec2. Navigation owns positions only: copying
    // the entire entity leaks combat state into paths and invalidates saves.
    if (this.walkable(point, radius, team)) return { x: point.x, y: point.y };
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y) || !Number.isFinite(radius) || radius < 0)
      throw new Error('Invalid navigation request');
    const passable = this.passable(radius, team);
    const width = this.width,
      height = this.height,
      size = this.cellSize,
      minX = this.minX,
      minZ = this.minZ,
      fx = (point.x + HALF - minX) / size - 0.5,
      fz = (HALF - point.y - minZ) / size - 0.5,
      cx = clamp(Math.round(fx), 0, width - 1),
      cz = clamp(Math.round(fz), 0, height - 1),
      maxRing = Math.max(cx, width - 1 - cx, cz, height - 1 - cz);
    let best = -1,
      score = Infinity;
    const visit = (x: number, z: number) => {
      const i = z * width + x;
      if (!passable[i]) return;
      const px = minX + (x + 0.5) * size - HALF,
        py = HALF - (minZ + (z + 0.5) * size),
        d = (px - point.x) ** 2 + (py - point.y) ** 2;
      if (d < score || (d === score && i < best)) {
        best = i;
        score = d;
      }
    };
    for (let ring = 0; ring <= maxRing; ring++) {
      if (best >= 0) {
        // Any cell at Chebyshev distance >= ring has |x-cx| >= ring or |z-cz| >= ring.
        // Stop once the nearest reachable ring boundary strictly exceeds current best score.
        let minEdge = Infinity;
        if (cx - ring >= 0) minEdge = Math.min(minEdge, Math.max(0, (fx - (cx - ring)) * size));
        if (cx + ring < width) minEdge = Math.min(minEdge, Math.max(0, (cx + ring - fx) * size));
        if (cz - ring >= 0) minEdge = Math.min(minEdge, Math.max(0, (fz - (cz - ring)) * size));
        if (cz + ring < height) minEdge = Math.min(minEdge, Math.max(0, (cz + ring - fz) * size));
        if (minEdge * minEdge > score) break;
      }
      if (ring === 0) {
        visit(cx, cz);
        continue;
      }
      const x0 = Math.max(0, cx - ring),
        x1 = Math.min(width - 1, cx + ring),
        z0 = Math.max(0, cz - ring),
        z1 = Math.min(height - 1, cz + ring);
      if (cz - ring >= 0) for (let x = x0; x <= x1; x++) visit(x, cz - ring);
      if (cz + ring < height) for (let x = x0; x <= x1; x++) visit(x, cz + ring);
      const iz0 = cz - ring >= 0 ? z0 + 1 : z0,
        iz1 = cz + ring < height ? z1 - 1 : z1;
      if (cx - ring >= 0) for (let z = iz0; z <= iz1; z++) visit(cx - ring, z);
      if (cx + ring < width) for (let z = iz0; z <= iz1; z++) visit(cx + ring, z);
    }
    if (best < 0) throw new Error('No walkable navigation cells');
    return this.center(best);
  }
  findPath(
    from: Vec2,
    requested: Vec2,
    radius: number,
    team: Team = 'blue',
    avoid: readonly NavigationCircle[] = []
  ): Vec2[] {
    const hasAvoid = avoid.length > 0;
    if (hasAvoid) {
      for (let i = 0; i < avoid.length; i++) {
        const c = avoid[i];
        if (!Number.isFinite(c.x) || !Number.isFinite(c.y) || !Number.isFinite(c.radius) || c.radius < 0)
          throw new Error('Invalid navigation exclusion');
      }
    }
    const avoidClear = (a: Vec2, b: Vec2) => {
      for (let i = 0; i < avoid.length; i++)
        if (segmentDistance(avoid[i], a, b) < avoid[i].radius) return false;
      return true;
    };
    const clear = (a: Vec2, b: Vec2) =>
      this.lineWalkable(a, b, radius, team) && (!hasAvoid || avoidClear(a, b));
    const start = this.reachable(from, radius, team),
      end = this.reachable(requested, radius, team);
    if (hasAvoid) {
      for (let i = 0; i < avoid.length; i++) {
        const c = avoid[i];
        if (distance(start, c) < c.radius || distance(end, c) < c.radius) return [];
      }
    }
    if (clear(start, end)) return [end];
    const passable = this.passable(radius, team),
      edges = this.edgeCache(radius, team),
      ei = this.cell(end),
      width = this.width,
      height = this.height,
      size = this.cellSize,
      minX = this.minX,
      minZ = this.minZ;
    let si = this.cell(start);
    // Connect arbitrary endpoints to the grid without jumping through a wall.
    if (!passable[si] || !clear(start, this.center(si))) {
      const origin = si,
        ox = origin % width,
        oz = Math.floor(origin / width);
      let score = Infinity;
      si = -1;
      for (let dz = -4; dz <= 4; dz++)
        for (let dx = -4; dx <= 4; dx++) {
          const i = this.index(ox + dx, oz + dz);
          if (i < 0 || !passable[i]) continue;
          const p = this.center(i),
            d = distance(start, p);
          if (d < score && clear(start, p)) {
            si = i;
            score = d;
          }
        }
      if (si < 0) return [];
    }
    if (++this.generation === 0xffffffff) {
      this.stamps.fill(0);
      this.generation = 1;
    }
    const stamp = this.generation;
    const costs = this.costs,
      stamps = this.stamps,
      parents = this.parents;
    costs[si] = 0;
    stamps[si] = stamp;
    parents[si] = -1;
    this.heapLen = 0;
    const endX = end.x,
      endY = end.y;
    const initialDist = Math.hypot(start.x - endX, start.y - endY);
    this.heapPush(si, initialDist, 0);
    let best = si,
      nearest = initialDist,
      arrived = false;
    const goalSnap = size * 2;
    const curPt: Vec2 = { x: 0, y: 0 };
    const nextPt: Vec2 = { x: 0, y: 0 };
    while (this.heapLen > 0) {
      const i = this.heapIndex[0],
        currentCost = this.heapCost[0];
      this.heapPopTop();
      if (currentCost !== costs[i]) continue;
      const x = i % width,
        z = (i - x) / width;
      const curX = minX + (x + 0.5) * size - HALF,
        curY = HALF - (minZ + (z + 0.5) * size);
      const remaining = Math.hypot(curX - endX, curY - endY);
      if (remaining < nearest) {
        best = i;
        nearest = remaining;
      }
      if (i === ei || remaining < goalSnap) {
        curPt.x = curX;
        curPt.y = curY;
        if (clear(curPt, end)) {
          best = i;
          arrived = true;
          break;
        }
      }
      let dir = 0;
      for (let dz = -1; dz <= 1; dz++) {
        const nz = z + dz;
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dz) continue;
          const shift = dir++ << 1;
          const nx = x + dx;
          if (nx < 0 || nz < 0 || nx >= width || nz >= height) continue;
          const next = nz * width + nx;
          if (
            !passable[next] ||
            (dx && dz && (!passable[z * width + nx] || !passable[nz * width + x]))
          )
            continue;
          const cost = currentCost + size * (dx && dz ? Math.SQRT2 : 1);
          if (stamps[next] === stamp && cost >= costs[next]) continue;
          const nextX = minX + (nx + 0.5) * size - HALF,
            nextY = HALF - (minZ + (nz + 0.5) * size);
          let edgeState = (edges[i] >>> shift) & 3;
          if (edgeState === 0) {
            curPt.x = curX;
            curPt.y = curY;
            nextPt.x = nextX;
            nextPt.y = nextY;
            edgeState = this.lineWalkable(curPt, nextPt, radius, team) ? 2 : 1;
            edges[i] |= edgeState << shift;
          }
          if (edgeState === 1) continue;
          if (hasAvoid) {
            curPt.x = curX;
            curPt.y = curY;
            nextPt.x = nextX;
            nextPt.y = nextY;
            if (!avoidClear(curPt, nextPt)) continue;
          }
          costs[next] = cost;
          stamps[next] = stamp;
          parents[next] = i;
          this.heapPush(next, cost + Math.hypot(nextX - endX, nextY - endY), cost);
        }
      }
    }
    const raw: Vec2[] = [];
    for (let i = best; i !== -1; i = parents[i]) raw.push(this.center(i));
    raw.reverse();
    if (arrived) raw.push(end);
    // Greedy visibility smoothing preserves continuous radius clearance.
    const result: Vec2[] = [];
    let anchor = start,
      index = 0;
    while (index < raw.length) {
      let last = index;
      while (last + 1 < raw.length && clear(anchor, raw[last + 1])) last++;
      if (distance(anchor, raw[last]) > 0.01) result.push(raw[last]);
      anchor = raw[last];
      index = last + 1;
    }
    return result;
  }
}
