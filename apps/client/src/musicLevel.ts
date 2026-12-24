// Even loudness between tracks (Conductor resonance-worlds t-003). A track is
// listened to while it plays, the way ITU-R BS.1770 measures loudness: short
// blocks, silence and quiet passages left out. What was heard is remembered on
// this device, so the next time the track starts at the right level. Pure.
/** Where every track is brought to, in LUFS. Loud modern records come down to it, so nothing has to be pushed into clipping. */
export const TARGET = -16
/** Before anything is known about a track: most records are a few decibels louder than the target. */
const GUESS_DB = -4
const LOUDEST_DB = 8, QUIETEST_DB = -14
const BLOCKS_KNOWN = 40
const FLOOR = -70, STEP = 0.5
const BINS = Math.round(-FLOOR / STEP) + 20

export const toDb = (gain: number) => 20 * Math.log10(Math.max(1e-6, gain))
export const toGain = (db: number) => 10 ** (db / 20)

export class LoudnessMeter {
  #bins = new Uint32Array(BINS)
  #count = 0
  peak = 0
  /** One short block of K-weighted sound, both channels heard as one. */
  add(samples: Float32Array) {
    let sum = 0
    for (const value of samples) { sum += value * value; const size = Math.abs(value); if (size > this.peak) this.peak = size }
    // Two channels alike add up to three decibels more than one.
    const level = -0.691 + 10 * Math.log10(2 * sum / Math.max(1, samples.length) + 1e-12)
    if (!(level > FLOOR)) return
    this.#bins[Math.min(BINS - 1, Math.floor((level - FLOOR) / STEP))]!++
    this.#count++
  }
  /** Blocks with sound in them. */
  get heard() { return this.#count }
  /** The loudness of what was heard, quiet passages left out. */
  loudness(): number | undefined {
    if (!this.#count) return undefined
    const mean = (from: number) => {
      let power = 0, count = 0
      for (let bin = Math.max(0, from); bin < BINS; bin++) { const n = this.#bins[bin]!; if (n) { power += n * 10 ** ((FLOOR + (bin + 0.5) * STEP) / 10); count += n } }
      return count ? 10 * Math.log10(power / count) : undefined
    }
    const all = mean(0)!
    return mean(Math.floor((all - 10 - FLOOR) / STEP)) ?? all
  }
}

/** What to add to a track of this loudness, in decibels. A quiet one is only raised as far as its own peaks allow. */
export function levelFor(loudness: number, peak = 0) {
  const wanted = Math.max(QUIETEST_DB, Math.min(LOUDEST_DB, TARGET - loudness))
  return wanted > 0 && peak > 0 ? Math.max(0, Math.min(wanted, -1 - toDb(peak))) : wanted
}

/**
 * The gain of one track as it plays. Known tracks start where they belong. For
 * a new one the gain moves so slowly that it is not heard moving, down sooner
 * than up: a quiet opening must not make the rest too loud.
 */
export class TrackLevel {
  readonly meter = new LoudnessMeter()
  db: number
  readonly known: boolean
  constructor(remembered?: number) { this.known = remembered !== undefined; this.db = remembered === undefined ? GUESS_DB : levelFor(remembered) }
  hear(samples: Float32Array, seconds: number) {
    this.meter.add(samples)
    if (this.known || this.meter.heard < 12) return
    const loudness = this.meter.loudness()!
    const wanted = levelFor(loudness, this.meter.peak)
    if (wanted < this.db) this.db = Math.max(wanted, this.db - 1.5 * seconds)
    else if (this.meter.heard >= BLOCKS_KNOWN * 2) this.db = Math.min(wanted, this.db + 0.25 * seconds)
  }
  /** Worth remembering: enough of it was heard. */
  get learned() { return this.meter.heard >= BLOCKS_KNOWN * 3 ? this.meter.loudness() : undefined }
}

type Store = Pick<Storage, 'getItem' | 'setItem'>
const KEY = 'holodeck:music-levels:v1'
const MOST = 4000
/** How loud each track was, by a piece of its opaque ID. Nothing else about it is kept. */
export class LevelMemory {
  #levels = new Map<string, number>()
  readonly #store?: Store
  constructor(store?: Store) {
    this.#store = store
    try {
      const rows: unknown = JSON.parse(store?.getItem(KEY) ?? '[]')
      if (Array.isArray(rows)) for (const row of rows.slice(-MOST)) if (Array.isArray(row) && typeof row[0] === 'string' && /^[0-9a-f]{16}$/.test(row[0]) && typeof row[1] === 'number' && row[1] > FLOOR && row[1] < 10) this.#levels.set(row[0], row[1])
    } catch { /* nothing remembered */ }
  }
  get(id: string) { return this.#levels.get(id.slice(0, 16)) }
  set(id: string, loudness: number) {
    const key = id.slice(0, 16)
    this.#levels.delete(key)
    this.#levels.set(key, Math.round(loudness * 10) / 10)
    while (this.#levels.size > MOST) this.#levels.delete(this.#levels.keys().next().value!)
    try { this.#store?.setItem(KEY, JSON.stringify([...this.#levels])) } catch { /* storage full or blocked */ }
  }
}
