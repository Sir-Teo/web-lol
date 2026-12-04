export interface FloatMasterSpec {
  frames: number;
  sampleRate: number;
  channels: number;
}
const IS_LITTLE_ENDIAN = new Uint16Array(new Uint8Array([1, 0]).buffer)[0] === 1;
const HEX_LUT: string[] = Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, '0'));

/** Read authored float PCM directly: no decoder clipping, gain or resampling. */
export function floatSourceChannels(
  raw: ArrayBuffer,
  expected: FloatMasterSpec
): Float32Array<ArrayBuffer>[] {
  const bytes = new Uint8Array(raw),
    view = new DataView(raw);
  if (
    bytes.length < 12 ||
    bytes[0] !== 0x52 || // 'R'
    bytes[1] !== 0x49 || // 'I'
    bytes[2] !== 0x46 || // 'F'
    bytes[3] !== 0x46 || // 'F'
    bytes[8] !== 0x57 || // 'W'
    bytes[9] !== 0x41 || // 'A'
    bytes[10] !== 0x56 || // 'V'
    bytes[11] !== 0x45 || // 'E'
    view.getUint32(4, true) + 8 !== bytes.length
  )
    throw Error('Invalid source WAV extent');
  const chunks = new Map<string, { start: number; length: number }>();
  let offset = 12;
  while (offset < bytes.length) {
    if (offset + 8 > bytes.length) throw Error('Truncated source WAV header');
    const key = String.fromCharCode(
        bytes[offset],
        bytes[offset + 1],
        bytes[offset + 2],
        bytes[offset + 3]
      ),
      length = view.getUint32(offset + 4, true),
      start = offset + 8;
    if (chunks.has(key) || start + length > bytes.length) throw Error('Invalid source WAV chunk');
    chunks.set(key, { start, length });
    offset = start + length + (length & 1);
  }
  if (offset !== bytes.length) throw Error('Invalid source WAV padding');
  const format = chunks.get('fmt '),
    data = chunks.get('data');
  if (!format || format.length < 16 || !data) throw Error('Source WAV lacks format/data');
  const at = format.start,
    channels = view.getUint16(at + 2, true),
    rate = view.getUint32(at + 4, true),
    alignment = view.getUint16(at + 12, true);
  if (
    view.getUint16(at, true) !== 3 ||
    view.getUint16(at + 14, true) !== 32 ||
    !Number.isSafeInteger(channels) ||
    channels < 1 ||
    !Number.isSafeInteger(rate) ||
    rate < 1 ||
    channels !== expected.channels ||
    rate !== expected.sampleRate ||
    alignment !== channels * 4 ||
    view.getUint32(at + 8, true) !== rate * alignment ||
    !Number.isSafeInteger(expected.frames) ||
    expected.frames < 1 ||
    data.length !== expected.frames * alignment
  )
    throw Error('Source float PCM format or frame count differs');
  const frames = expected.frames;
  if (IS_LITTLE_ENDIAN && (data.start & 3) === 0) {
    const totalSamples = frames * channels;
    const srcU32 = new Uint32Array(raw, data.start, totalSamples);
    const srcF32 = new Float32Array(raw, data.start, totalSamples);
    if (channels === 1) {
      for (let i = 0; i < frames; i++) {
        if ((srcU32[i] & 0x7f800000) === 0x7f800000) throw Error('Non-finite source float PCM');
      }
      const out = new Float32Array(frames);
      out.set(srcF32);
      return [out];
    }
    if (channels === 2) {
      const c0 = new Float32Array(frames),
        c1 = new Float32Array(frames);
      for (let i = 0, j = 0; i < frames; i++, j += 2) {
        if (
          (srcU32[j] & 0x7f800000) === 0x7f800000 ||
          (srcU32[j + 1] & 0x7f800000) === 0x7f800000
        )
          throw Error('Non-finite source float PCM');
        c0[i] = srcF32[j];
        c1[i] = srcF32[j + 1];
      }
      return [c0, c1];
    }
    const result = Array.from({ length: channels }, () => new Float32Array(frames));
    for (let i = 0, base = 0; i < frames; i++, base += channels) {
      for (let c = 0; c < channels; c++) {
        const idx = base + c;
        if ((srcU32[idx] & 0x7f800000) === 0x7f800000) throw Error('Non-finite source float PCM');
        result[c][i] = srcF32[idx];
      }
    }
    return result;
  }
  const result = Array.from({ length: channels }, () => new Float32Array(frames));
  for (let i = 0; i < frames; i++)
    for (let c = 0; c < channels; c++) {
      const value = view.getFloat32(data.start + i * alignment + c * 4, true);
      if (!Number.isFinite(value)) throw Error('Non-finite source float PCM');
      result[c][i] = value;
    }
  return result;
}
export function floatSourceBuffer(raw: ArrayBuffer, spec: FloatMasterSpec): AudioBuffer {
  const channels = floatSourceChannels(raw, spec);
  const buffer = new AudioBuffer({
    numberOfChannels: spec.channels,
    length: spec.frames,
    sampleRate: spec.sampleRate,
  });
  for (let c = 0; c < channels.length; c++) buffer.copyToChannel(channels[c], c);
  return buffer;
}
export async function verifySourceWave(raw: ArrayBuffer, expectedSha256: string): Promise<void> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', raw));
  let actual = '';
  for (let i = 0; i < digest.length; i++) actual += HEX_LUT[digest[i]];
  if (actual !== expectedSha256) throw Error('Source WAV SHA-256 differs');
}
