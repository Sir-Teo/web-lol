import { TICK_RATE } from '../content/rules';

/** Local fixed-grid semi-implicit acceleration/drag with final-step interpolation.
 * Reconstructing from age supports random seeks; this is not native cadence proof.
 */
export function particleTravel(
  velocity: readonly number[],
  acceleration: readonly number[],
  drag: readonly number[],
  age: number
) {
  const v0 = velocity[0],
    v1 = velocity[1],
    v2 = velocity[2];
  const ac0 = acceleration[0],
    ac1 = acceleration[1],
    ac2 = acceleration[2];
  if (v0 === 0 && v1 === 0 && v2 === 0 && ac0 === 0 && ac1 === 0 && ac2 === 0)
    return { position: [0, 0, 0], travel: [0, 0, 0] };
  const ticks = age * TICK_RATE,
    whole = Math.floor(ticks),
    fraction = ticks - whole;
  let px = 0,
    py = 0,
    pz = 0,
    tx = v0,
    ty = v1,
    tz = v2;
  const ax = ac0 / TICK_RATE,
    ay = ac1 / TICK_RATE,
    az = ac2 / TICK_RATE;
  const dx = Math.max(0, 1 - drag[0] / TICK_RATE),
    dy = Math.max(0, 1 - drag[1] / TICK_RATE),
    dz = Math.max(0, 1 - drag[2] / TICK_RATE);
  for (let step = 1; step <= whole; step++) {
    tx = (tx + ax) * dx;
    px += tx / TICK_RATE;
    ty = (ty + ay) * dy;
    py += ty / TICK_RATE;
    tz = (tz + az) * dz;
    pz += tz / TICK_RATE;
  }
  if (fraction > 0) {
    tx = (tx + ax) * dx;
    px += (tx / TICK_RATE) * fraction;
    ty = (ty + ay) * dy;
    py += (ty / TICK_RATE) * fraction;
    tz = (tz + az) * dz;
    pz += (tz / TICK_RATE) * fraction;
  }
  return { position: [px, py, pz], travel: [tx, ty, tz] };
}
