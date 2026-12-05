import { describe, expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { z } from '../src/simulation/fast-schema';
import { distance, distanceGt, distanceLeq, distanceLt } from '../src/simulation/math';
import { encodeSnapshot } from '../src/simulation/snapshot';
import { LUX_BEAM_LAYERS } from '../src/content/lux-beam-layers';
import { LUX_SCORCHES } from '../src/content/lux-scorches';
import { LUX_R } from '../src/content/lux-r';
import { LUX_E_HIT_SECONDS, LUX_E_HIT_HISTORY_TICKS } from '../src/content/lux-e-hit';
import { SUNLIGHT_VISUAL_HISTORY_TICKS } from '../src/content/leona-sunlight-presentation';
import luxEParticles from '../src/content/lux-e-particles.json';
import sunlightParticles from '../src/content/leona-sunlight-particles.json';
import { NavGrid, type NavGridMetadata } from '../src/simulation/navgrid';
import { StaticGeometryBacking } from '../src/render/rift-assets';

describe('Comprehensive optimization invariants', () => {
  test('fast-schema matches strict/optional/default/transform/discriminatedUnion semantics', () => {
    const schema = z.strictObject({
      kind: z.enum(['a', 'b']),
      optNullableTransform: z
        .number()
        .int()
        .nullable()
        .optional()
        .transform((v) => v ?? null),
      tags: z.array(z.string().trim().min(1)).default([]),
      event: z.discriminatedUnion('type', [
        z.strictObject({ type: z.literal('ping'), n: z.number().positive().lt(10) }),
        z.strictObject({ type: z.literal('pong'), pair: z.tuple([z.boolean(), z.null()]) }),
      ]),
    });

    const ok1 = schema.safeParse({ kind: 'a', event: { type: 'ping', n: 5 } });
    expect(ok1.success).toBe(true);
    if (ok1.success) {
      expect(ok1.data.optNullableTransform).toBeNull();
      expect(ok1.data.tags).toEqual([]);
      ok1.data.tags.push('mutated');
    }
    const ok2 = schema.safeParse({ kind: 'b', event: { type: 'pong', pair: [true, null] } });
    expect(ok2.success).toBe(true);
    if (ok2.success) expect(ok2.data.tags).toEqual([]);

    const badKey = schema.safeParse({ kind: 'a', extra: 1, event: { type: 'ping', n: 5 } });
    expect(badKey.success).toBe(false);

    const badBound = schema.safeParse({ kind: 'a', event: { type: 'ping', n: 10 } });
    expect(badBound.success).toBe(false);
    if (!badBound.success) expect(badBound.error.issues[0].path).toEqual(['event', 'n']);
  });

  test('inlined presentation timing constants stay bit-exact with source tables', () => {
    const expectedLuxR =
      Math.max(...[...LUX_BEAM_LAYERS, ...LUX_SCORCHES].map((l) => l.delay + l.life)) -
      LUX_R.castSeconds;
    expect(LUX_R.presentationSeconds).toBe(expectedLuxR);

    const expectedLuxEHit = luxEParticles.find((p) => p.role === 'hit')!.life;
    expect(LUX_E_HIT_SECONDS).toBe(expectedLuxEHit);
    expect(LUX_E_HIT_HISTORY_TICKS).toBe(Math.ceil(expectedLuxEHit * 60) + 1);

    const sunLife = Math.max(
      ...sunlightParticles
        .filter((p) => p.role === 'hit')
        .map((p) => {
          const t = p.life.probabilities?.[0];
          return (
            p.life.value[0] * (t ? Math.max(...(t.values.length ? t.values : [t.single])) : 1)
          );
        })
    );
    expect(SUNLIGHT_VISUAL_HISTORY_TICKS).toBe(Math.ceil(sunLife * 60) + 2);
  });

  test('exact squared distance helpers match Math.hypot including boundary cases', () => {
    const cases: [number, number, number][] = [
      [3, 4, 5],
      [3, 4, 5 - 1e-12],
      [3, 4, 5 + 1e-12],
      [1000, 1000, Math.hypot(1000, 1000)],
      [0, 0, 0],
      [1, 0, -1],
    ];
    for (const [dx, dy, r] of cases) {
      const a = { x: 10, y: -20 };
      const b = { x: 10 + dx, y: -20 + dy };
      const d = distance(a, b);
      expect(distanceLeq(a, b, r)).toBe(d <= r);
      expect(distanceLt(a, b, r)).toBe(d < r);
      expect(distanceGt(a, b, r)).toBe(d > r);
    }
  });

  test('NavGrid indexed 4-ary heap finds valid walkable paths across Rift corridors', () => {
    const meta = JSON.parse(readFileSync('public/assets/maps/rift-nav.json', 'utf8')) as NavGridMetadata;
    const raw = readFileSync('public/assets/maps/rift-nav.bin');
    const grid = new NavGrid(meta, raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
    const path = grid.findPath({ x: -5500, y: -5500 }, { x: 5500, y: 5500 }, 35, 'blue');
    expect(path.length).toBeGreaterThan(0);
    let prev = grid.reachable({ x: -5500, y: -5500 }, 35, 'blue');
    for (const wp of path) {
      expect(grid.lineWalkable(prev, wp, 35, 'blue')).toBe(true);
      prev = wp;
    }
  });

  test('NavGrid LoS and A* caches return identical results and isolate caller mutations', () => {
    const meta = JSON.parse(readFileSync('public/assets/maps/rift-nav.json', 'utf8')) as NavGridMetadata;
    const raw = readFileSync('public/assets/maps/rift-nav.bin');
    const grid = new NavGrid(meta, raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));

    const from = { x: -4200, y: -2100 };
    const to = { x: 2400, y: 3100 };
    const p1 = grid.findPath(from, to, 35, 'blue');
    const snapshotP1 = p1.map((p) => ({ ...p }));
    p1.shift();
    if (p1[0]) p1[0].x = 999999;
    const p2 = grid.findPath(from, to, 35, 'blue');
    expect(p2).toEqual(snapshotP1);

    const pairs: Array<[{ x: number; y: number }, { x: number; y: number }]> = [
      [{ x: -500, y: -500 }, { x: 500, y: 500 }],
      [{ x: -3000, y: -1500 }, { x: -1800, y: -1200 }],
      [{ x: 100, y: -2600 }, { x: 1100, y: -1600 }],
    ];
    for (const [a, b] of pairs) {
      const first = grid.lineOfSight(a, b);
      const second = grid.lineOfSight(a, b);
      expect(second).toBe(first);
    }
  });

  test('encodeSnapshot fast-tag shapes match canonical key-sorted JSON including edge cases', () => {
    const referenceCanonical = (v: unknown): string => {
      const norm = (val: unknown): unknown => {
        if (val === Infinity) return 'Infinity';
        if (val === null || typeof val !== 'object') return val;
        if (Array.isArray(val)) return val.map(norm);
        const entries = Object.entries(val as Record<string, unknown>)
          .filter(([, x]) => x !== undefined)
          .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
        return Object.fromEntries(entries.map(([k, x]) => [k, norm(x)]));
      };
      return JSON.stringify(norm(v));
    };

    const sample = {
      idle: { type: 'idle' },
      move: { type: 'attackMove', point: { x: 12.5, y: -4.25 } },
      knowledge: { blue: 123, red: null },
      knowledgeInf: { blue: Infinity, red: 0 },
      clock: { startTick: 10, previous: 0.5, current: 0.5166666666666667 },
      pending: { tick: 1800, team: 'blue', lane: 1, kind: 'melee', offset: 0 },
      timelineNull: {
        tick: 120,
        primary: {
          kind: 'run',
          clip: 'run',
          time: 0.25,
          rate: 1.1,
          loop: true,
          unclampedTime: 1.25,
          cut: false,
          settled: true,
        },
        transition: null,
      },
      timelineEscaped: {
        tick: 121,
        primary: {
          kind: 'idle',
          clip: 'idle"1',
          time: 0,
          rate: 1,
          loop: true,
          unclampedTime: 0,
          cut: false,
          settled: false,
        },
        transition: { startTick: 120, duration: 5 },
      },
    };
    expect(encodeSnapshot(sample)).toBe(referenceCanonical(sample));
  });

  test('StaticGeometryBacking drops non-kept CPU buffers on upload and restores exact bytes after context loss', async () => {
    const raw = new Float32Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 0.25, 0.75, 0.5, 0.5, 0.1, 0.9]);
    const fullBytes = raw.buffer.slice(0);
    const posBuf = fullBytes.slice(0, 9 * 4);
    const uvBuf = fullBytes.slice(9 * 4, 15 * 4);
    const viewMeta = new WeakMap<ArrayBuffer, { readonly byteOffset: number; readonly byteLength: number }>([
      [posBuf, { byteOffset: 0, byteLength: 9 * 4 }],
      [uvBuf, { byteOffset: 9 * 4, byteLength: 6 * 4 }],
    ]);

    const propGeo = new THREE.BufferGeometry();
    const propPos = new THREE.BufferAttribute(new Float32Array(posBuf), 3);
    const propUv = new THREE.BufferAttribute(new Float32Array(uvBuf), 2);
    propGeo.setAttribute('position', propPos);
    propGeo.setAttribute('uv', propUv);

    const groundGeo = new THREE.BufferGeometry();
    const groundPos = new THREE.BufferAttribute(new Float32Array(posBuf), 3);
    const groundUv = new THREE.BufferAttribute(new Float32Array(uvBuf), 2);
    groundGeo.setAttribute('position', groundPos);
    groundGeo.setAttribute('uv', groundUv);

    let reloads = 0;
    const backing = new StaticGeometryBacking(async () => {
      reloads++;
      return fullBytes.slice(0);
    });
    backing.attach(propGeo, false, viewMeta);
    backing.attach(groundGeo, true, viewMeta);

    expect(propGeo.boundingBox).not.toBeNull();
    expect(propGeo.boundingSphere).not.toBeNull();

    // Simulate WebGL upload callbacks
    propPos.onUploadCallback();
    propUv.onUploadCallback();
    groundPos.onUploadCallback();
    groundUv.onUploadCallback();

    expect(propPos.array.byteLength).toBe(0);
    expect(propUv.array.byteLength).toBe(0);
    expect(groundPos.array.byteLength).toBe(9 * 4);
    expect(groundUv.array.byteLength).toBe(0);

    // Simulate WebGL context loss & restoration (flush skipped via lost context check -> verify restore)
    backing.markContextLost();
    const restoredArrays: number[] = [];
    const fakeRenderer = {
      getContext: () => ({ isContextLost: () => false }),
      getRenderTarget: () => null,
      setRenderTarget: () => {},
      autoClear: true,
      render: () => {
        restoredArrays.push(propPos.array.byteLength, propUv.array.byteLength, groundUv.array.byteLength);
        expect(Array.from(propPos.array)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
        expect(Array.from(propUv.array)).toEqual(Array.from(new Float32Array(uvBuf)));
        propPos.onUploadCallback();
        propUv.onUploadCallback();
        groundUv.onUploadCallback();
      },
    } as unknown as THREE.WebGLRenderer;

    await backing.restoreIfNeeded(fakeRenderer);
    expect(reloads).toBe(1);
    expect(restoredArrays).toEqual([36, 24, 24]);
    expect(propPos.array.byteLength).toBe(0);
    expect(propUv.array.byteLength).toBe(0);
    expect(groundUv.array.byteLength).toBe(0);
  });
});
