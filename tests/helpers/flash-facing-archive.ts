import deltas from '../../docs/reference/flash-facing-projection-deltas.json';

const updatedHashes: Readonly<Record<string, string>> = deltas.sha256;

/** Preserve every archived sample except the verified post-Flash facing changes. */
export function withFlashFacing(samples: readonly { tick: number; sha256: string }[]) {
  return samples.map(({ tick, sha256 }) => ({ tick, sha256: updatedHashes[sha256] ?? sha256 }));
}
