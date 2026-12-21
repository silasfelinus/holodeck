// A plucked string (Karplus-Strong), computed once per note into a plain
// sample array that the client copies into an AudioBuffer and caches. Local
// synthesis: no sample file is shipped or fetched for the ukulele.

/** Seeded so a cached note always sounds the same. */
function noise(seed: number) {
  let a = seed >>> 0 || 1
  return () => {
    a ^= a << 13; a >>>= 0
    a ^= a >>> 17
    a ^= a << 5; a >>>= 0
    return (a / 4294967296) * 2 - 1
  }
}

/**
 * `seconds` of a string at `frequency` hertz. `brightness` 0..1 shapes the
 * pick (0 soft, 1 bright); `sustain` 0..1 sets how long it rings.
 */
export function pluckSamples(frequency: number, sampleRate: number, seconds = 1.6, brightness = 0.5, sustain = 0.6, seed = 1): Float32Array {
  const period = Math.max(2, Math.round(sampleRate / frequency))
  const length = Math.max(period, Math.round(sampleRate * seconds))
  const ring = new Float32Array(period)
  const random = noise(seed + period)
  // A softer pick: average neighbouring noise values, more for a darker sound.
  let last = 0
  const smooth = 1 - Math.min(1, Math.max(0, brightness)) * 0.9
  for (let i = 0; i < period; i++) { last = last * smooth + random() * (1 - smooth); ring[i] = last }
  let mean = 0
  for (const v of ring) mean += v
  mean /= period
  let peak = 0
  for (let i = 0; i < period; i++) { ring[i]! -= mean; peak = Math.max(peak, Math.abs(ring[i]!)) }
  if (peak > 0) for (let i = 0; i < period; i++) ring[i]! /= peak
  // Higher strings lose energy faster per second, as real ones do; the loss is per period.
  const decay = 0.985 + 0.0145 * Math.min(1, Math.max(0, sustain))
  const out = new Float32Array(length)
  for (let i = 0; i < length; i++) {
    const at = i % period
    out[i] = ring[at]!
    ring[at] = decay * 0.5 * (ring[at]! + ring[(at + 1) % period]!)
  }
  // A short fade at the very end so a cached note never clicks off.
  const fade = Math.min(length, Math.round(sampleRate * 0.03))
  for (let i = 0; i < fade; i++) out[length - 1 - i]! *= i / fade
  return out
}
