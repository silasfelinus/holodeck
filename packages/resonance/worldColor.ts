// A world's colours, moving with the music (Conductor resonance-worlds
// t-007). One of these stands in each world. It holds the chord as three
// voices, their mix as one light, and the look of the whole song, all in the
// world's own palette. Every colour it gives is safe to fill the view with.
import { RAINBOW, WORLD_PALETTES, colorGap, mixColors, noteColor, restColor } from './color.ts'
import type { Palette, PaletteId, Rgb } from './color.ts'
import type { Resonance } from './engine.ts'
import { PITCHES, easeChroma, strongest } from './pitch.ts'
import { ease, smooth, unit } from './spectrum.ts'

/** A colour chooses where to go at most once in this long. */
export const COLOR_HOLD_MS = 340
const SAME = 0.015

/**
 * A colour that cannot flash. It eases straight towards its goal, which may
 * change about three times a second at most; a flash takes two such changes,
 * one there and one back, so there can never be more than two in a second.
 */
export class SteadyColor {
  readonly rgb: Rgb
  private readonly goal: Rgb
  private since = Infinity
  constructor(start: Readonly<Rgb>) { this.rgb = [...start]; this.goal = [...start] }
  update(target: Readonly<Rgb> | null, deltaMs: number, ms = 500): Rgb {
    const delta = Math.max(0, Math.min(250, Number.isFinite(deltaMs) ? deltaMs : 0))
    this.since += delta
    if (target && this.since >= COLOR_HOLD_MS && colorGap(target, this.goal) > SAME) {
      for (let i = 0; i < 3; i++) this.goal[i] = target[i]!
      this.since = 0
    }
    for (let i = 0; i < 3; i++) this.rgb[i] = ease(this.rgb[i]!, this.goal[i]!, delta, ms)
    return this.rgb
  }
}

export type Voice = {
  /** The note this voice holds; null when it only keeps the strongest one company. */
  pitch: number | null
  /** Its part of the chord, 0..1, easing. */
  share: number
  color: Rgb
}
export type SongLook = {
  /** The song's own colours: those of the three notes it leans on most, the first the strongest. */
  colors: [Rgb, Rgb, Rgb]
  /** Those three notes, null while they are not known, and each one's part of the three. */
  pitches: [number | null, number | null, number | null]
  shares: [number, number, number]
  /** Twelve petals, C at the top and clockwise, the longest near 1: the song's own shape. */
  petals: Float32Array
  /** 0 before anything is known of the song, near 1 once it is. */
  sure: number
}

/** The three notes a song leans on, strongest first. Those already `held` keep their place until another is clearly ahead. */
export function songNotes(signature: ArrayLike<number>, held: readonly (number | null)[] = []): (number | null)[] {
  const weight = (pitch: number) => {
    const place = held.indexOf(pitch)
    return Math.max(0, signature[pitch]!) * (place < 0 ? 1 : 1.4 - 0.15 * place)
  }
  const order = Array.from({ length: PITCHES }, (_, pitch) => pitch).filter(pitch => weight(pitch) > 0).sort((a, b) => weight(b) - weight(a) || a - b)
  return [0, 1, 2].map(i => order[i] ?? order[0] ?? null)
}
/** How far the outline of a song's flower stands from its middle at an angle in degrees, clockwise from C; a circle of 1 until the song is known. */
export function songOutline(look: Pick<SongLook, 'petals' | 'sure'>, degrees: number): number {
  const at = ((degrees % 360) + 360) % 360 / 30, pitch = Math.round(at) % PITCHES, off = at - Math.round(at)
  const lobe = Math.max(0, Math.cos(off * Math.PI)) ** 0.8
  return 1 + (0.4 + 0.6 * unit(look.petals[pitch]!) * lobe - 1) * unit(look.sure)
}

const IN = 0.42
const OUT = 0.26
/** With no music the three voices rest beside each other in the world's own colour. */
const ASIDE = [0, -35, 35] as const

export class WorldColor {
  private shown: Palette
  /** The chord as one light: for water, fog, a sky, a floor. */
  readonly mix: Rgb
  /** The chord as up to three lights, for three groups of anything. A voice keeps its note for as long as it sounds. */
  readonly voices: readonly [Voice, Voice, Voice]
  readonly look: SongLook
  /** How strongly each note sounds, C first, 0..1: quick to rise and slow to fade, for things that belong to one note. Each rises three times a second at most, trills and all. */
  readonly notes = new Float32Array(PITCHES)
  /** 0 with no note to follow, 1 when the colours are the music's. */
  amount = 0
  private readonly chord = new Float32Array(PITCHES)
  private height = 0.5
  private readonly rising = new Uint8Array(PITCHES)
  private readonly rose = new Float32Array(PITCHES).fill(COLOR_HOLD_MS)
  private readonly steady: { mix: SteadyColor; voices: SteadyColor[]; look: SteadyColor[] }

  constructor(palette: Palette | PaletteId = RAINBOW) {
    this.shown = typeof palette === 'string' ? WORLD_PALETTES[palette] : palette
    const rest = ASIDE.map(aside => new SteadyColor(restColor(this.shown, aside)))
    const look = ASIDE.map(aside => new SteadyColor(restColor(this.shown, aside)))
    this.steady = { mix: new SteadyColor(restColor(this.shown)), voices: rest, look }
    this.mix = this.steady.mix.rgb
    this.voices = [0, 1, 2].map(i => ({ pitch: null, share: 0, color: rest[i]!.rgb })) as unknown as [Voice, Voice, Voice]
    this.look = { colors: look.map(s => s.rgb) as [Rgb, Rgb, Rgb], pitches: [null, null, null], shares: [0, 0, 0], petals: new Float32Array(PITCHES), sure: 0 }
  }
  get palette(): Palette { return this.shown }
  /** Another palette, from a person's own settings; the colours glide over to it. */
  setPalette(palette: Palette | PaletteId) { this.shown = typeof palette === 'string' ? WORLD_PALETTES[palette] : palette }

  /** One note's colour at the height the music is at now: deep when it is low, bright when it is high. */
  note(pitch: number): Rgb { return noteColor(pitch, this.shown, this.height) }

  /** Once a frame. `reacting` false (reduced effects, or effects off) brings everything to the world's own colour. */
  update(sound: Resonance, deltaMs: number, reacting = true) {
    const delta = Math.max(0, Math.min(250, Number.isFinite(deltaMs) ? deltaMs : 0))
    const sure = reacting ? unit(sound.noteSure) : 0, palette = this.shown
    this.height = ease(this.height, unit(sound.height), delta, 600)
    easeChroma(this.chord, reacting ? sound.chroma : null, sure, delta, 160, 520)
    for (let i = 0; i < PITCHES; i++) {
      const target = sound.chroma[i]! * sure, level = this.notes[i]!
      this.rose[i]! += delta
      if (target <= level) { this.rising[i] = 0; this.notes[i] = ease(level, target, delta, 500); continue }
      // It may start up again only so often, and waits where it is until then.
      if (!this.rising[i]) { if (this.rose[i]! < COLOR_HOLD_MS) continue; this.rising[i] = 1; this.rose[i] = 0 }
      this.notes[i] = ease(level, target, delta, 60)
    }
    this.amount = ease(this.amount, smooth(sure * 2.5), delta, 700)
    const best = strongest(this.chord), top = best === null ? 0 : this.chord[best]!
    // A chord too faint to trust is let go.
    const heard = top > 0.06

    const held = new Set<number>()
    for (const voice of this.voices) {
      if (voice.pitch !== null && (!heard || held.has(voice.pitch) || this.chord[voice.pitch]! < OUT * top)) voice.pitch = null
      if (voice.pitch !== null) held.add(voice.pitch)
    }
    if (heard) for (const voice of this.voices) {
      if (voice.pitch !== null) continue
      let next = -1
      for (let i = 0; i < PITCHES; i++) if (!held.has(i) && this.chord[i]! >= IN * top && (next < 0 || this.chord[i]! > this.chord[next]!)) next = i
      if (next < 0) break
      voice.pitch = next; held.add(next)
    }
    let sum = 0
    for (const voice of this.voices) if (voice.pitch !== null) sum += this.chord[voice.pitch]!
    const parts: { color: Rgb; share: number }[] = []
    this.voices.forEach((voice, i) => {
      const part = voice.pitch === null || !sum ? 0 : this.chord[voice.pitch]! / sum
      voice.share = ease(voice.share, part, delta, 350)
      if (voice.pitch !== null) parts.push({ color: this.note(voice.pitch), share: part })
      this.steady.voices[i]!.update(voice.pitch !== null ? this.note(voice.pitch) : heard ? this.note(best!) : sure < 0.02 ? restColor(palette, ASIDE[i]) : null, delta, heard ? 300 : 1600)
    })
    this.steady.mix.update(heard ? mixColors(parts) : sure < 0.02 ? restColor(palette) : null, delta, heard ? 500 : 1600)

    // The song's look stays through a pause, and leaves with the music.
    const known = reacting ? unit(sound.signatureSure) * unit(sound.active) : 0
    this.look.sure = ease(this.look.sure, known, delta, 1200)
    const { look } = this, leans = known > 0.02 ? songNotes(sound.signature, look.pitches) : null
    let whole = 0
    if (leans) for (const pitch of leans) if (pitch !== null) whole += sound.signature[pitch]!
    for (let i = 0; i < 3; i++) {
      const pitch = leans?.[i] ?? null
      look.pitches[i] = pitch
      look.shares[i] = ease(look.shares[i]!, pitch === null || !whole ? 0 : sound.signature[pitch]! / whole, delta, 1500)
      this.steady.look[i]!.update(pitch === null ? restColor(palette, ASIDE[i]) : noteColor(pitch, palette, 0.6), delta, 1500)
    }
    const most = strongest(sound.signature)
    if (most !== null) for (let i = 0; i < PITCHES; i++) this.look.petals[i] = ease(this.look.petals[i]!, sound.signature[i]! / sound.signature[most]!, delta, 900)
  }
}
