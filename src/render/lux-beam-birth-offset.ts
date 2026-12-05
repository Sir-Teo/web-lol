type ProbabilityTable = {
  readonly times: readonly number[];
  readonly values: readonly number[];
  readonly single?: number;
};
interface BirthOffset {
  readonly value: readonly number[];
  readonly probabilities: readonly ProbabilityTable[] | null;
}
function sampleBirthAxis(
  value: number,
  probabilities: readonly ProbabilityTable[] | null,
  axis: number,
  chance: number
): number {
  if (!probabilities) return value;
  const table = probabilities[axis];
  // An absent table leaves the channel alone; an empty table uses singleValue (default 1).
  if (!table) return value;
  const times = table.times;
  const values = table.values;
  const len = times.length;
  if (len !== values.length) return 0;
  if (len === 0) return value * (table.single ?? 1);
  if (chance <= times[0]) return value * values[0];
  for (let i = 1; i < len; i++) {
    const ti = times[i];
    if (chance <= ti) {
      const tPrev = times[i - 1];
      const f = (chance - tPrev) / (ti - tPrev);
      const vPrev = values[i - 1];
      return value * (vPrev + f * (values[i] - vPrev));
    }
  }
  return value * values[len - 1];
}
/** Mutates `sample` in place with the shared birth-chance per-axis multipliers. */
export function applyBirthOffsetInPlace(
  sample: number[],
  probabilities: readonly ProbabilityTable[] | null,
  chance: number
): number[] {
  if (!Number.isFinite(chance) || chance < 0 || chance > 1)
    throw new RangeError('Invalid birth chance');
  if (!probabilities) return sample;
  for (let axis = 0; axis < sample.length; axis++)
    sample[axis] = sampleBirthAxis(sample[axis], probabilities, axis, chance);
  return sample;
}
/** One shared birth chance drives the source per-axis multiplier tables. */
export function luxBeamBirthOffset(profile: BirthOffset, chance: number): number[] {
  if (!Number.isFinite(chance) || chance < 0 || chance > 1)
    throw new RangeError('Invalid birth chance');
  const vals = profile.value;
  const len = vals.length;
  const out = new Array<number>(len);
  const probs = profile.probabilities;
  for (let axis = 0; axis < len; axis++) out[axis] = sampleBirthAxis(vals[axis], probs, axis, chance);
  return out;
}
