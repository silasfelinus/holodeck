// The Resonance Engine (Conductor resonance-worlds t-002): one listener for
// every world. It turns what is playing into plain signals that anything can
// follow, each easing by itself and, where it can be wrong, saying how sure
// it is. Pure: spectra in, signals out, so node can test it with synthetic
// music. It never sees a microphone; the browser side chooses what it hears.
//
// With a steady tempo the beats are predicted, which lets the manual offset
// move them earlier as well as later; until then they follow the low end.
import { FLASH_LEVEL, FlashGuard } from './flash.ts'
import { NoteLead, OCTAVES, PITCHES, PitchReader, concentration, easeChroma, strongest } from './pitch.ts'
import { BeatFinder } from './tempo.ts'
import { BANDS, RiseFinder, bandLevel, clamp, ease, loudness, smooth, unit } from './spectrum.ts'

export const BEAT_OFFSET_LIMIT = 250
/** With nothing new in the music for this long, the scenery moves on by itself. */
export const LONGEST_SECTION_MS = 48000
const SHORTEST_SECTION_MS = 9000
/** Pieces whose look is remembered while the page is open. */
const REMEMBERED = 64
/** With company, seconds over which the notes of a song are forgotten again, so that somebody who comes late soon sees it in the same colours. */
const COMPANY_LOOK = 25
/** With company, how far ahead a new part is told, in milliseconds, and how long to wait for word of it. */
const AHEAD = 350, TOLD = 3000
/** Anything in a world turns once in 2 to 32 beats, so counts that differ by this many look the same. */
const ROUND_OF_BEATS = 32
/** What a full passage usually measures, so that a quiet opening is known for one. */
const LOUD_MUSIC = -22
/** Below this there is nothing to measure, in decibels. */
const QUIETEST = -75

export type ResonanceEvent =
  /** A beat, already inside the flash limit. */
  | 'beat'
  /** One drum or pluck: low (kick), mid (snare, chords) or high (hi-hat). For small, local bursts only. */
  | 'hit-low' | 'hit-mid' | 'hit-high'
  /** Another note leads. */
  | 'note'
  /** The music moved on: a verse to a chorus, a break, a new idea. */
  | 'section'
  /** Suddenly much louder than the last few seconds. */
  | 'drop'
  /** The top of a long, steady rise. */
  | 'crescendo'
  /** Music began, or went quiet for two seconds. */
  | 'start' | 'silence'

/** What a world can follow. Every number is 0..1 unless it says otherwise. */
export type Resonance = {
  /** 0 with no sound, easing to 1 while sound is followed. */
  active: number
  /** The other side of it: 1 in silence, when a world moves only by itself. */
  calm: number
  sub: number; bass: number; mid: number; treble: number
  /** Sub-bass and bass as one, without the careful ear's delay. */
  low: number
  /** 1 on the beat, easing to 0 before the next; never more than three flashes a second. */
  beat: number
  /** Place between two beats, 0 to 1, and beats counted since the music began; both stand still while no tempo is known. */
  beatPhase: number
  beatCount: number
  bpm: number | null
  beatSure: number
  hitLow: number; hitMid: number; hitHigh: number
  /** Slow loudness of the last few seconds. */
  energy: number
  /** How big the music is now, against the rest of this piece and how busy it is. */
  intensity: number
  /** Climbs through a long rise in the music; 1 at the top of a crescendo. */
  build: number
  /** 1 on a drop, easing to 0. */
  surge: number
  /** The twelve notes sounding now, C first, strongest near 1. The same array every frame. */
  chroma: Float32Array
  /** The twelve notes over the last few seconds: the harmony. The same array every frame. */
  harmony: Float32Array
  /** The twelve notes over the whole piece so far, adding up to 1: its own look. A piece heard before goes on from there. The same array every frame. */
  signature: Float32Array
  /** How settled that is, 0 to 1: about ten seconds of clear notes make it half sure, and thirty nearly so. */
  signatureSure: number
  /** The leading note now, and of the harmony; 0 is C. */
  note: number | null
  home: number | null
  noteSure: number
  /** How strong each octave is, C2 first, and where the notes lie, 0 low to 1 high. */
  octaves: Float32Array
  height: number
  /** Sections since the piece began, and how many seconds this one has been heard for; seeking does not turn it back. */
  section: number
  sectionAge: number
  /** Seconds into what is playing. */
  position: number
  /** Which piece that is, as the page names it; null when nobody can say. */
  piece: string | null
  /** Others hear the same song at the same place, and its parts are the same for all of them. */
  shared: boolean
  events: readonly ResonanceEvent[]
}
/** Others who hear the same song (resonance-worlds t-024). Its parts begin for everybody at one moment, which one of them hears for all. */
export type SongCompany = {
  piece: string
  /** This one hears them. It asks for a new part with `moves`, and like everybody else takes it from here once it is told. */
  leads: boolean
  /** The part everybody is in, and since when in `nowMs`; a little ahead of now when it has just been told. */
  section: { count: number; at: number }
}

export type ResonanceInput = {
  /** Byte spectrum of this frame (QUICK_FFT), or null when nothing followed is playing. */
  quick: ArrayLike<number> | null
  /** Byte spectrum of the careful ear (CAREFUL_FFT) on the frames it was read, else null. */
  careful?: ArrayLike<number> | null
  sampleRate: number
  /** Monotonic milliseconds. */
  nowMs: number
  /** Seconds into what is playing (shared media follows the room's shared clock). */
  position: number
  /** Manual beat correction in ms; positive makes beats land later. */
  offsetMs?: number
  /** Changes with the piece, so that one song's look does not run into the next. */
  piece?: string
  company?: SongCompany | null
}

/** How slowly the quietest and the loudest are forgotten, and the least there has to be between them: five decibels. */
const LATELY_MS = 5000, LEAST_SPAN = 0.07
/** A moment's gap is not the quietest it gets. */
const DIP_MS = 500
/** What is left of a level that never changes. */
const STEADY = 0.3
/** How strongly a band answers, 0 to 1: where it stands between the quietest and the loudest it has lately been, over a little that is there for as long as it sounds at all. */
export function answer(raw: number, low: number, peak: number): number {
  const top = Math.max(peak, 1e-6), span = Math.max(top - low, LEAST_SPAN), rise = unit((raw - (top - span)) / span)
  return unit(raw / top) * STEADY + (1 - STEADY) * rise * rise * (1.5 - 0.5 * rise)
}
const LEVELS = ['sub', 'bass', 'mid', 'treble', 'low'] as const
type Level = typeof LEVELS[number]
const levels = (value: number): Record<Level, number> => ({ sub: value, bass: value, mid: value, treble: value, low: value })

/** One second of music, as the section and crescendo finders compare it. */
type Second = { loud: number; levels: number[]; busy: number; chroma: number[] }

/** Hears when the music moves on, and when it climbs. */
class ShapeFinder {
  private halves: Second[] = []
  /** Loudness of every half second, kept through a change of section. */
  private loud: number[] = []
  private build: Second = { loud: 0, levels: [0, 0, 0], busy: 0, chroma: new Array(PITCHES).fill(0) }
  private frames = 0
  private since = 0
  private news: number[] = []
  rise = 0
  topped = false
  moved = false

  /** Once a frame. Every half second it looks back and sets `moved`, `rise` and `topped`. */
  hear(loud: number, bands: readonly number[], hits: number, chroma: ArrayLike<number>, delta: number) {
    this.moved = false; this.topped = false
    const b = this.build
    b.loud += 10 ** (loud / 10); b.busy += hits
    for (let i = 0; i < 3; i++) b.levels[i]! += bands[i]!
    for (let i = 0; i < PITCHES; i++) b.chroma[i]! += chroma[i]!
    this.frames++; this.since += delta
    if (this.since < 500) return
    this.halves.push({ loud: 10 * Math.log10(b.loud / this.frames + 1e-10), busy: b.busy / (this.since / 1000),
      levels: b.levels.map(v => v / this.frames), chroma: b.chroma.map(v => v / this.frames) })
    if (this.halves.length > 28) this.halves.shift()
    this.loud.push(this.halves.at(-1)!.loud)
    if (this.loud.length > 54) this.loud.shift()
    this.build = { loud: 0, levels: [0, 0, 0], busy: 0, chroma: new Array(PITCHES).fill(0) }
    this.frames = 0; this.since = 0
    this.look()
  }
  private look() {
    const n = this.halves.length
    // Moved on: the last two and a half seconds are unlike the ten before them.
    if (n >= 17) {
      const now = mean(this.halves.slice(n - 5)), was = mean(this.halves.slice(Math.max(0, n - 25), n - 5))
      const sound = Math.hypot(...now.levels.map((v, i) => v - was.levels[i]!)) * 2.2
      const loud = Math.abs(now.loud - was.loud) / 9
      const busy = Math.abs(now.busy - was.busy) / 9
      const notes = 0.35 * Math.min(concentration(now.chroma), concentration(was.chroma)) * apart(now.chroma, was.chroma)
      const news = sound + loud + busy + notes
      this.news.push(news)
      if (this.news.length > 40) this.news.shift()
      const usual = this.news.slice().sort((a, b) => a - b)[Math.floor(this.news.length / 2)]!
      this.moved = news > 0.4 && news > usual * 1.6
    }
    // Climbing: it keeps getting louder, second by second or phrase by phrase, and not in one step up.
    const quick = this.climb(2), long = this.climb(6)
    this.rise = Math.max(quick.rise, long.rise)
    this.topped = quick.topped || long.topped
  }
  /** The last nine spans of `size` half seconds, each against the one before. */
  private climb(size: number): { rise: number; topped: boolean } {
    const spans: number[] = []
    for (let end = this.loud.length; end >= size && spans.length < 9; end -= size) {
      let sum = 0
      for (let i = end - size; i < end; i++) sum += this.loud[i]!
      spans.unshift(sum / size)
    }
    let up = 0, biggest = 0, next = 0, climbing = 0
    for (let i = 1; i < spans.length; i++) {
      const step = spans[i]! - spans[i - 1]!
      up += step; if (step > -0.4) climbing++
      if (step > biggest) { next = biggest; biggest = step } else if (step > next) next = step
    }
    const steady = spans.length >= 5 && climbing >= spans.length - 2 && up > 1.5 && biggest + next < up * 0.6
    return { rise: steady ? unit(up / 7) * unit((spans.length - 3) / 6) : 0, topped: steady && spans.length >= 9 && up >= 6 }
  }
  /** After a change the comparison starts again from here. */
  settle() { this.halves = this.halves.slice(-5); this.news = [] }
}
function mean(list: Second[]): Second {
  const out: Second = { loud: 0, levels: [0, 0, 0], busy: 0, chroma: new Array(PITCHES).fill(0) }
  for (const s of list) {
    out.loud += s.loud / list.length; out.busy += s.busy / list.length
    for (let i = 0; i < 3; i++) out.levels[i]! += s.levels[i]! / list.length
    for (let i = 0; i < PITCHES; i++) out.chroma[i]! += s.chroma[i]! / list.length
  }
  return out
}
/** 0 for the same notes, 1 for nothing in common. */
function apart(a: number[], b: number[]) {
  let dot = 0, aa = 0, bb = 0
  for (let i = 0; i < a.length; i++) { dot += a[i]! * b[i]!; aa += a[i]! ** 2; bb += b[i]! ** 2 }
  return aa && bb ? 1 - dot / Math.sqrt(aa * bb) : 0
}

export class ResonanceEngine {
  private readonly pitch = new PitchReader()
  private readonly guard = new FlashGuard()
  private beats = new BeatFinder()
  private shape = new ShapeFinder()
  private lead = new NoteLead()
  private readonly rises = { low: new RiseFinder(0.02, 1.8, 110), mid: new RiseFinder(0.012, 2, 110), high: new RiseFinder(0.012, 2, 90) }
  private last: Uint8Array | null = null
  private bands = levels(0)
  private peaks = levels(0.12)
  /** The quietest and the loudest each has been lately. A level is measured between the two, because a record made to be loud never leaves the top tenth of the scale. */
  private lows = levels(0)
  private tops = levels(0.06)
  /** The levels against the peak alone: how full the sound is, for loudness and for drops. */
  private full = levels(0)
  private carefulLevels: { sub: number; bass: number } | null = null
  private carefulAt = -Infinity
  private lastNow: number | null = null
  private lastLoud = -Infinity
  private heardSince = Infinity
  private piece: string | undefined
  private active = 0
  private energy = 0
  private fast = 0
  private surge = 0
  private lastSurge = -Infinity
  private lastTop = -Infinity
  private hits = { low: 0, mid: 0, high: 0 }
  private busy = 0
  private loud = -100
  private ceiling = LOUD_MUSIC
  private floor = 0
  private build = 0
  private beatSure = 0
  private readonly chroma = new Float32Array(PITCHES)
  private readonly shown = new Float32Array(PITCHES)
  private readonly harmony = new Float32Array(PITCHES)
  /** Seconds of each note, and in all, over the piece so far. */
  private readonly signature = new Float32Array(PITCHES)
  /** The same for pieces heard since the page opened, so one played again opens in its own colours. Never stored or sent. */
  private readonly pieces = new Map<string, Float32Array>()
  private readonly octaves = new Float32Array(OCTAVES)
  private reading: { chroma: Float32Array; clarity: number } | null = null
  private noteSure = 0
  private height = 0.5
  private section = 0
  private sectionAge = 0
  private waiting = 0
  private position = 0
  private above = false
  private company: SongCompany | null = null
  /** Seconds of clear notes in this piece; the signature forgets, and this does not. */
  private known = 0
  /** Added to the count of beats, so that it is everybody's, and whether it has been since this part began. */
  private counts = 0
  private counted = false
  private asked = -Infinity
  /** On the frame it hears that the song moves on, with company to lead: when that should be, on a beat. */
  moves: number | null = null

  /** Remembers the look of the piece that is over. */
  private keep() {
    const last = this.piece!
    if (!this.signature.some(v => v > 0)) return
    this.pieces.delete(last); this.pieces.set(last, this.signature.slice())
    if (this.pieces.size > REMEMBERED) this.pieces.delete(this.pieces.keys().next().value!)
  }
  /** Another piece: its own tuning, look, loudness range and sections. */
  private newPiece(next: string | undefined) {
    this.piece = next
    this.pitch.retune(); this.lead.reset()
    // With company everybody starts from nothing, whoever has heard it before.
    const known = next && !this.company ? this.pieces.get(next) : undefined
    if (known) this.signature.set(known); else this.signature.fill(0)
    this.harmony.fill(0)
    this.beats = new BeatFinder(); this.shape = new ShapeFinder()
    this.ceiling = LOUD_MUSIC; this.floor = 0; this.loud = -100; this.build = 0
    this.section = 0; this.sectionAge = 0; this.waiting = 0; this.asked = -Infinity
    this.known = 0; this.counts = 0; this.counted = false
    this.heardSince = Infinity
  }
  /** Others come to hear the same song, or are gone. */
  private meet(company: SongCompany | null) {
    if (!!company === !!this.company && company?.piece === this.company?.piece) { this.company = company; return }
    this.company = company; this.counted = false; this.asked = -Infinity; this.waiting = 0
    if (!company) return
    // What was heard before they came soon counts for little.
    const sum = this.signature.reduce((a, b) => a + b, 0), most = COMPANY_LOOK / 4
    this.known = sum
    if (sum > most) for (let i = 0; i < PITCHES; i++) this.signature[i]! *= most / sum
  }

  update(input: ResonanceInput): Resonance {
    const now = input.nowMs, events: ResonanceEvent[] = []
    const delta = this.lastNow === null ? 16 : clamp(now - this.lastNow, 0, 250)
    this.lastNow = now
    const offset = clamp(Number.isFinite(input.offsetMs) ? input.offsetMs! : 0, -BEAT_OFFSET_LIMIT, BEAT_OFFSET_LIMIT)
    if (Number.isFinite(input.position)) this.position = Math.max(0, input.position)
    this.moves = null
    const company = input.company && input.quick && input.company.piece === input.piece ? input.company : input.quick ? null : this.company
    // The look of a piece heard alone is kept.
    if (input.quick && input.piece !== this.piece) { if (!this.company && this.piece) this.keep(); this.company = company; this.newPiece(input.piece) }
    this.meet(company)
    for (const key of ['low', 'mid', 'high'] as const) this.hits[key] *= Math.exp(-delta / (key === 'low' ? 150 : key === 'mid' ? 110 : 80))
    if (input.quick) this.listen(input.quick, input.careful ?? null, input.sampleRate, now, delta, offset, events)
    else this.rest(now, delta, events)
    return this.state(now, offset, delta, events)
  }

  private rest(now: number, delta: number, events: ResonanceEvent[]) {
    // A stall or a short pause is not the end of the music: only two seconds of it are.
    if (this.heardSince !== Infinity && now - this.lastLoud >= 2000) { this.heardSince = Infinity; this.shape = new ShapeFinder(); events.push('silence') }
    this.active = ease(this.active, 0, delta, 1500)
    for (const key of LEVELS) { this.bands[key] = ease(this.bands[key], 0, delta, 300); this.full[key] = ease(this.full[key], 0, delta, 300) }
    this.energy = ease(this.energy, 0, delta, 1500); this.fast = ease(this.fast, 0, delta, 300)
    this.surge = ease(this.surge, 0, delta, 600); this.build = ease(this.build, 0, delta, 800); this.busy = ease(this.busy, 0, delta, 1000)
    this.last = null; this.carefulLevels = null; this.reading = null
    this.beats.quiet(now)
    this.notes(now, delta, events)
  }

  private listen(quick: ArrayLike<number>, careful: ArrayLike<number> | null, rate: number, now: number, delta: number, offset: number, events: ResonanceEvent[]) {
    if (careful) {
      this.carefulLevels = { sub: bandLevel(careful, rate, BANDS.sub), bass: bandLevel(careful, rate, BANDS.bass) }
      const heard = this.pitch.read(careful, rate)
      this.reading = heard
      const tonal = heard.clarity
      let centre = 0
      for (let i = 0; i < OCTAVES; i++) centre += heard.octaves[i]! * i / (OCTAVES - 1)
      const since = Math.min(250, now - this.carefulAt)
      for (let i = 0; i < OCTAVES; i++) this.octaves[i] = ease(this.octaves[i]!, heard.octaves[i]! * tonal, since, 160)
      if (tonal > 0.05) this.height = ease(this.height, centre, since, 300)
      // A new analyser gives an empty first read, which says nothing about the music.
      const level = loudness(careful, rate)
      if (level > QUIETEST) this.loud = this.loud < QUIETEST ? level : ease(this.loud, level, since, 700)
      this.carefulAt = now
    } else if (now - this.carefulAt > 1000) { this.carefulLevels = null; this.reading = null }
    const low = bandLevel(quick, rate, BANDS.low)
    const raw: Record<Level, number> = { low, mid: bandLevel(quick, rate, BANDS.mid), treble: bandLevel(quick, rate, BANDS.treble),
      sub: this.carefulLevels?.sub ?? low, bass: this.carefulLevels?.bass ?? low }
    // Sound counts as present for two seconds after anything audible, so quiet gaps between beats do not fade it.
    if (Math.max(raw.low, raw.mid, raw.treble) > 0.12) {
      this.lastLoud = now
      if (this.heardSince === Infinity) { this.heardSince = now; events.push('start') }
    }
    const present = now - this.lastLoud < 2000
    if (!present && this.heardSince !== Infinity) { this.heardSince = Infinity; events.push('silence') }
    this.active = ease(this.active, present ? 1 : 0, delta, present ? 250 : 1500)
    // Loudness-independent: each band is measured against its own slowly falling peak.
    for (const key of LEVELS) {
      this.peaks[key] = Math.max(raw[key], this.peaks[key] * Math.exp(-delta / 6000), 0.06)
      const full = unit(raw[key] / this.peaks[key]), low = this.lows[key]
      this.full[key] = ease(this.full[key], full, delta, full > this.full[key] ? 25 : 180)
      this.lows[key] = raw[key] < low ? ease(low, raw[key], delta, DIP_MS) : ease(low, raw[key], delta, LATELY_MS)
      this.tops[key] = Math.max(0.06, raw[key], ease(this.tops[key], raw[key], delta, LATELY_MS))
      const level = answer(raw[key], this.lows[key], this.tops[key])
      this.bands[key] = ease(this.bands[key], level, delta, level > this.bands[key] ? 25 : 180)
    }
    const level = (this.full.low + this.full.mid + this.full.treble) / 3
    this.energy = ease(this.energy, level, delta, 2500)
    this.fast = ease(this.fast, level, delta, 250)
    const heard = now - this.heardSince
    if (this.energy > 0.05 && this.fast > this.energy * 1.7 && now - this.lastSurge > 4000 && heard > 6000) {
      this.surge = 1; this.lastSurge = now; events.push('drop')
    } else this.surge = ease(this.surge, 0, delta, 900)
    const { struck, rose } = this.strike(quick, rate, now, events)
    this.beats.hear(raw.low + 0.35 * raw.mid, rose, now, offset)
    this.busy = ease(this.busy, struck / Math.max(0.001, delta / 1000), delta, 2500)
    // How big this is, within the range this piece has shown so far.
    if (this.carefulLevels && present && this.loud > QUIETEST) {
      this.ceiling = Math.max(this.loud, this.ceiling - 0.15 * delta / 1000)
      if (heard > 1500) this.floor = Math.min(this.loud, (this.floor || this.loud) + 0.1 * delta / 1000)
      this.shape.hear(this.loud, [raw.low, raw.mid, raw.treble], struck, this.chroma, delta)
      this.build = ease(this.build, this.shape.rise, delta, 700)
      if (this.shape.topped && heard > 11000 && now - this.lastTop > 20000) { this.lastTop = now; events.push('crescendo') }
    }
    this.notes(now, delta, events)
    this.sections(now, delta, events)
  }

  /** Drums and plucks, in three parts of the spectrum. Returns how many were struck this frame, and how much rose in all. */
  private strike(quick: ArrayLike<number>, rate: number, now: number, events: ResonanceEvent[]) {
    const last = this.last?.length === quick.length ? this.last : null
    let struck = 0, rose = 0
    if (last) {
      const hz = rate / (quick.length * 2)
      const rise = (from: number, to: number) => {
        let sum = 0
        const a = Math.max(1, Math.floor(from / hz)), b = Math.min(quick.length - 1, Math.ceil(to / hz))
        for (let i = a; i <= b; i++) { const d = quick[i]! - last[i]!; if (d > 0) sum += d }
        return sum / ((b - a + 1) * 255)
      }
      for (const [key, from, to] of [['low', 30, 160], ['mid', 160, 2500], ['high', 4000, 12000]] as const) {
        const up = rise(from, to), strength = this.rises[key].update(up, now)
        rose += up * (key === 'low' ? 1.2 : 0.8)
        if (!strength) continue
        this.hits[key] = Math.max(this.hits[key], strength); struck++
        events.push(key === 'low' ? 'hit-low' : key === 'mid' ? 'hit-mid' : 'hit-high')
      }
    }
    if (!last) this.last = new Uint8Array(quick.length)
    this.last!.set(quick)
    return { struck, rose }
  }

  private notes(now: number, delta: number, events: ResonanceEvent[]) {
    const clear = this.reading?.clarity ?? 0
    easeChroma(this.chroma, this.reading?.chroma ?? null, clear, delta, 90, 260)
    easeChroma(this.harmony, this.reading?.chroma ?? null, clear, delta, 1800, 2400)
    if (clear > 0) {
      const keep = this.company ? Math.exp(-delta / 1000 / COMPANY_LOOK) : 1
      for (let i = 0; i < PITCHES; i++) { const heard = this.reading!.chroma[i]! * clear * delta / 1000; this.known += heard; this.signature[i] = this.signature[i]! * keep + heard }
    }
    this.noteSure = ease(this.noteSure, clear, delta, clear > this.noteSure ? 200 : 500)
    if (this.lead.update(this.chroma, this.noteSure, now)) events.push('note')
    let most = 0.08
    for (let i = 0; i < PITCHES; i++) most = Math.max(most, this.chroma[i]!)
    for (let i = 0; i < PITCHES; i++) this.shown[i] = this.chroma[i]! / most
  }

  /** A change waits for the next beat, up to 700 ms, so the scenery moves with the music. */
  private sections(now: number, delta: number, events: ResonanceEvent[]) {
    if (this.heardSince === Infinity) return
    this.sectionAge += delta
    const { company } = this
    if (company) {
      const { count, at } = company.section, late = now - at
      if (count !== this.section && late >= 0) {
        this.section = count; this.sectionAge = late; this.waiting = 0; this.counted = false; this.shape.settle()
        // Whoever comes later finds the world as it stands, and sees nothing change.
        if (count > 0 && late < 2500) events.push('section')
      }
      if (!company.leads || now - this.asked < TOLD) return
    }
    const long = this.sectionAge
    if (!this.waiting && long > SHORTEST_SECTION_MS && (this.shape.moved || events.includes('drop') || long > LONGEST_SECTION_MS)) this.waiting = now
    if (!this.waiting) return
    const period = this.beats.period
    if (company) {
      let ahead = AHEAD
      if (period !== null) { ahead = (1 - this.beats.read(now, 0).phase) * period; while (ahead < AHEAD) ahead += period }
      this.moves = now + ahead; this.asked = now; this.waiting = 0
      return
    }
    if (period !== null && now - this.waiting < 700 && this.beats.read(now, 0).phase > 0.12) return
    this.waiting = 0; this.section++; this.sectionAge = 0
    this.shape.settle(); events.push('section')
  }

  private readonly total = new Float32Array(PITCHES)
  private state(now: number, offset: number, delta: number, events: ResonanceEvent[]): Resonance {
    const { level, phase } = this.beats.read(now, offset)
    const beat = this.guard.limit(level * this.active, now)
    const above = beat >= FLASH_LEVEL
    if (above && !this.above) events.push('beat')
    this.above = above
    this.beatSure = ease(this.beatSure, this.beats.sure, delta, 400)
    const range = clamp(this.ceiling - (this.floor || this.loud), 10, 30)
    const big = this.carefulLevels && this.loud > QUIETEST ? unit(1 - (this.ceiling - this.loud) / range) : this.energy
    let sum = 0
    for (const v of this.signature) sum += v
    for (let i = 0; i < PITCHES; i++) this.total[i] = sum > 0 ? this.signature[i]! / sum : 0
    const a = this.active, { bands, hits, beats, company } = this
    // Counted between two beats, never at one: there a hair decides which side it falls.
    if (company && !this.counted && beats.period !== null && beats.sure > 0.3 && Math.abs(phase - 0.5) < 0.25 && company.section.count === this.section && now >= company.section.at) {
      const should = Math.round((now - company.section.at) / beats.period - phase)
      this.counts += (((should - beats.count - this.counts) % ROUND_OF_BEATS) + ROUND_OF_BEATS) % ROUND_OF_BEATS; this.counted = true
    }
    return {
      active: a, calm: 1 - a,
      sub: bands.sub * a, bass: bands.bass * a, mid: bands.mid * a, treble: bands.treble * a, low: bands.low * a,
      beat, beatPhase: phase, beatCount: beats.count + this.counts, bpm: beats.period === null ? null : Math.round(600000 / beats.period) / 10, beatSure: this.beatSure * a,
      hitLow: hits.low * a, hitMid: hits.mid * a, hitHigh: hits.high * a,
      energy: this.energy * a, intensity: big * (0.55 + 0.45 * unit(this.busy / 6)) * a, build: smooth(this.build) * a, surge: this.surge * a,
      chroma: this.shown, harmony: this.harmony, signature: this.total, signatureSure: 1 - Math.exp(-(company ? this.known : sum) / 14),
      note: this.lead.pitch, home: this.noteSure > 0.05 ? strongest(this.harmony) : null, noteSure: this.noteSure * a,
      octaves: this.octaves, height: this.height,
      section: this.section, sectionAge: this.sectionAge / 1000, position: this.position, piece: this.piece ?? null, shared: !!company, events,
    }
  }
}

/** Nothing playing: what a world moves to when it moves by itself. */
export const SILENCE: Resonance = {
  active: 0, calm: 1, sub: 0, bass: 0, mid: 0, treble: 0, low: 0, beat: 0, beatPhase: 0, beatCount: 0, bpm: null, beatSure: 0,
  hitLow: 0, hitMid: 0, hitHigh: 0, energy: 0, intensity: 0, build: 0, surge: 0,
  chroma: new Float32Array(PITCHES), harmony: new Float32Array(PITCHES), signature: new Float32Array(PITCHES), signatureSure: 0, note: null, home: null, noteSure: 0,
  octaves: new Float32Array(OCTAVES), height: 0.5, section: 0, sectionAge: 0, position: 0, piece: null, shared: false, events: [],
}
