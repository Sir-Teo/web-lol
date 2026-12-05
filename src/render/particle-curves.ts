export type ParticleCurve = {
  times: readonly number[];
  values: readonly (readonly number[])[];
};
export function sampleParticleCurve(curve: ParticleCurve, time: number, axis: number): number {
  const times = curve.times;
  const values = curve.values;
  const len = times.length;
  if (len === 1 || time <= times[0]) return values[0][axis];
  for (let i = 1; i < len; i++) {
    const ti = times[i];
    if (time <= ti) {
      const prev = values[i - 1][axis];
      const tPrev = times[i - 1];
      return prev + ((values[i][axis] - prev) * (time - tPrev)) / (ti - tPrev);
    }
  }
  return values[len - 1][axis];
}
/** Right-endpoint source rates on the local 60 Hz reconstruction grid, with
 * interpolation of the next step. Native update cadence is not claimed identical. */
export function accumulateParticleCurve(
  curve: ParticleCurve,
  age: number,
  life: number,
  axis: number
): number {
  const ticks = age * 60,
    whole = Math.floor(ticks);
  let value = 0;
  for (let tick = 1; tick <= whole; tick++)
    value += sampleParticleCurve(curve, tick / 60 / life, axis) / 60;
  return value + ((ticks - whole) * sampleParticleCurve(curve, (whole + 1) / 60 / life, axis)) / 60;
}
