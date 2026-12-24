// Pure sky logic (Conductor holodeck t-105): which sky to show, how it drifts,
// how its detail steps down, and each person's own settings. No Babylon and no
// DOM here, so node can test it; skyDome.ts draws what this decides.
import { SKY_PRESETS, defaultSky, isSkyPreset } from '../../../packages/scene-protocol/sky.ts'
import { glideHue, hsv, hueOf } from '../../../packages/resonance/color.ts'
import type { Rgb } from '../../../packages/resonance/color.ts'
import type { SkyFollow, SkyPreset, SkySpec } from '../../../packages/scene-protocol/sky.ts'

export const SKY_LABELS: Record<SkyPreset, string> = {
  day: 'Day with drifting clouds', sunset: 'Sunset', starfield: 'Starfield and two moons', aurora: 'Aurora',
  kaleidoscope: 'Kaleidoscope', plasma: 'Liquid plasma', tunnel: 'Tunnel', bloom: 'Fractal bloom',
}
/** The psychedelic skies move and react the most; reduced effects slows them furthest. */
export function isPsychedelic(preset: SkyPreset) { return SKY_PRESETS.indexOf(preset) >= 4 }
export function nextSkyPreset(preset: SkyPreset, step = 1): SkyPreset {
  const count = SKY_PRESETS.length
  return SKY_PRESETS[((SKY_PRESETS.indexOf(preset) + step) % count + count) % count]!
}

/** The launch hub is a planted atrium under an open canopy: a daytime sky by default. */
export const HUB_BACKGROUND = '#0b1321'
export const HUB_SKY: SkySpec = { version: 1, preset: 'day', seed: 20261219, reactive: true, intensity: 0.6, follow: { music: true, video: false } }

/** One person's own choices, kept in this browser only. Nothing here changes the room. */
export type SkySettings = {
  /** One-press off: the flat background colour, no pulses and no room effects. */
  enabled: boolean
  /** 'room' shows whatever the room (or the hub) is set to. */
  preset: SkyPreset | 'room'
  reactive: 'room' | 'on' | 'off'
  /** null follows the room's default strength. */
  intensity: number | null
  /** null follows the room's choice of sounds. */
  follow: SkyFollow | null
  /** null follows the system's reduced-motion setting. */
  reduced: boolean | null
  /** Manual beat correction in milliseconds; positive makes pulses land later. */
  beatOffsetMs: number
}
export const DEFAULT_SKY_SETTINGS: SkySettings = {
  enabled: true, preset: 'room', reactive: 'room', intensity: null, follow: null, reduced: null, beatOffsetMs: 0,
}
export const SKY_SETTINGS_KEY = 'holodeck.sky'
export const BEAT_OFFSET_LIMIT = 250

export const STRENGTH_STEPS = [0, 0.25, 0.5, 0.75, 1] as const
export function strengthLabel(value: number) {
  return value <= 0 ? 'off' : value <= 0.25 ? 'low' : value <= 0.5 ? 'medium' : value <= 0.75 ? 'strong' : 'full'
}
/** One step weaker or stronger than `value`, on the tablet's five steps. */
export function stepStrength(value: number, direction: 1 | -1) {
  const steps = direction > 0 ? STRENGTH_STEPS.filter(s => s > value + 1e-6) : STRENGTH_STEPS.filter(s => s < value - 1e-6)
  return direction > 0 ? steps[0] ?? 1 : steps.at(-1) ?? 0
}
export function stepOffset(value: number, direction: 1 | -1) {
  return Math.max(-BEAT_OFFSET_LIMIT, Math.min(BEAT_OFFSET_LIMIT, Math.round(value / 10) * 10 + direction * 10))
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))

/** Stored settings are untrusted text: anything unexpected falls back to the default. */
export function parseSkySettings(value: unknown): SkySettings {
  const row = value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
  const follow = row.follow && typeof row.follow === 'object' ? row.follow as Record<string, unknown> : null
  return {
    enabled: typeof row.enabled === 'boolean' ? row.enabled : true,
    preset: isSkyPreset(row.preset) ? row.preset : 'room',
    reactive: row.reactive === 'on' || row.reactive === 'off' ? row.reactive : 'room',
    intensity: typeof row.intensity === 'number' && Number.isFinite(row.intensity) ? clamp(row.intensity, 0, 1) : null,
    follow: follow && typeof follow.music === 'boolean' && typeof follow.video === 'boolean' ? { music: follow.music, video: follow.video } : null,
    reduced: typeof row.reduced === 'boolean' ? row.reduced : null,
    beatOffsetMs: typeof row.beatOffsetMs === 'number' && Number.isFinite(row.beatOffsetMs)
      ? Math.round(clamp(row.beatOffsetMs, -BEAT_OFFSET_LIMIT, BEAT_OFFSET_LIMIT)) : 0,
  }
}
export function loadSkySettings(storage: Pick<Storage, 'getItem'> | undefined): SkySettings {
  try { return parseSkySettings(JSON.parse(storage?.getItem(SKY_SETTINGS_KEY) ?? 'null')) } catch { return { ...DEFAULT_SKY_SETTINGS } }
}
export function saveSkySettings(storage: Pick<Storage, 'setItem'> | undefined, settings: SkySettings) {
  try { storage?.setItem(SKY_SETTINGS_KEY, JSON.stringify(settings)) } catch { /* private mode: keep the choice for this visit */ }
}

export type ResolvedSky = {
  /** false: draw nothing and leave the flat background colour. */
  visible: boolean
  preset: SkyPreset
  seed: number
  reactive: boolean
  /** Strength of the reaction, 0..1; 0 whenever it is not reactive. */
  intensity: number
  follow: SkyFollow
  reduced: boolean
  /** The room's background colour, linear 0..1, tinting the horizon haze and the ground. */
  tint: [number, number, number]
}

export function hexTint(background: string): [number, number, number] {
  const hex = /^#[0-9a-fA-F]{6}$/.test(background) ? background : HUB_BACKGROUND
  return [1, 3, 5].map(i => Number.parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number]
}

/**
 * The sky one person sees: the room's saved sky (or a calm default picked from
 * the room's background colour when none is saved), adjusted by their own settings.
 */
export function resolveSky(room: { background: string; sky?: SkySpec; key: string } | null, settings: SkySettings, systemReducedMotion: boolean): ResolvedSky {
  const base = room ? room.sky ?? defaultSky(room.background, room.key) : HUB_SKY
  const reduced = settings.reduced ?? systemReducedMotion
  const reactive = settings.enabled && !reduced && (settings.reactive === 'room' ? base.reactive : settings.reactive === 'on')
  return {
    visible: settings.enabled,
    preset: settings.preset === 'room' ? base.preset : settings.preset,
    seed: base.seed,
    reactive,
    intensity: reactive ? clamp(settings.intensity ?? base.intensity, 0, 1) : 0,
    follow: settings.follow ?? base.follow,
    reduced,
    tint: hexTint(room ? room.background : HUB_BACKGROUND),
  }
}

/** What "make this the room's sky" saves: what this person is looking at now, as the room default. */
export function roomSkyFrom(resolved: ResolvedSky, settings: SkySettings, current: SkySpec): SkySpec {
  return {
    version: 1, preset: resolved.preset, seed: current.seed,
    reactive: settings.reactive === 'room' ? current.reactive : settings.reactive === 'on',
    intensity: Math.round(clamp(settings.intensity ?? current.intensity, 0, 1) * 100) / 100,
    follow: { ...(settings.follow ?? current.follow) },
  }
}

/** What the sound is doing right now, each 0..1. All zero when nothing is playing or nothing is followed. */
export type SkyDrive = {
  bass: number; mid: number; treble: number
  /** Beat envelope: 1 on the beat, easing to 0 before the next one. */
  beat: number
  /** Slow loudness of the last few seconds; rises into a loud section, falls in a quiet one. */
  energy: number
  /** Seconds into what is playing (the shared playback clock for shared media). */
  position: number
  /** 0 with no sound, easing to 1 while sound is followed. */
  active: number
  /** 1 on a drop (the music suddenly much louder than the last few seconds), easing to 0. */
  surge: number
  /** Hue of the chord, 0..1 round the circle, and how surely it is known, 0..1. */
  hue: number
  tone: number
  /** The song's own three colours with how settled they are, 0..1, and those of the up to three notes of the chord. */
  song?: { colors: readonly Readonly<Rgb>[]; voices: readonly Readonly<Rgb>[]; sure: number }
  /** Which part of the piece this is, and for how many seconds; without it, the playback clock decides. */
  section?: { index: number; age: number }
}
export const SILENT_DRIVE: SkyDrive = { bass: 0, mid: 0, treble: 0, beat: 0, energy: 0, position: 0, active: 0, surge: 0, hue: 0, tone: 0 }

export const SKY_TIME_WRAP = 4096
/** Seconds of shared playback between larger pattern changes; your own music sets its own. */
export const SKY_SECTION_SECONDS = 24
/** A new section eases in over this many seconds. */
export const SKY_SECTION_EASE = 2.5
/** How far a psychedelic sky's colours turn towards the note, and how far a calm sky is tinted by it. */
const TONE_TURN = 0.75
const TONE_TINT = 0.6
/** How far a psychedelic sky starts out from the song's main colour instead of its own. */
const SONG_TURN = 0.7

function unit(seed: number, salt: number) {
  let x = (seed ^ Math.imul(salt + 1, 0x9e3779b1)) >>> 0
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0
  return ((x ^ (x >>> 16)) >>> 0) / 0x100000000
}

/** From one place on the colour circle (0..1) towards another, blended as arrows: the stronger the lean, the nearer it gets. */
function leanTo(from: number, to: number, lean: number) {
  if (!(lean > 0)) return from
  const a = 2 * Math.PI * from, b = 2 * Math.PI * to
  return Math.atan2((1 - lean) * Math.sin(a) + lean * Math.sin(b), (1 - lean) * Math.cos(a) + lean * Math.cos(b)) / (2 * Math.PI)
}

export type SkyFrame = {
  /** Drift time in seconds, already wrapped and slowed for reduced effects. */
  time: number
  seed: number
  /** Extra forward push of the pattern while the music is loud. */
  flow: number
  /** Where the palette rotation is heading, 0..1; roomSky glides there, so a new target is never a jump. */
  hue: number
  /** Pattern shape, 0..1: where a section change moves the pattern to. */
  morph: number
  /** Colour strength of the psychedelic skies, 0..1. */
  vivid: number
  pulse: [number, number, number, number]
  /** The colour of the chord, 0..1, and how much of it to show. */
  tone: [number, number, number, number]
  /** The song's own second colour, for whatever is not lit by the chord, and how much of it to show. */
  song: [number, number, number, number]
  /** The chord's notes one by one, for a sky with three of something. */
  voices: [Rgb, Rgb, Rgb]
}

/**
 * Everything the shader needs for one frame, from nothing but the sky, a clock
 * and the sound. Two clients with the same room seed, the same clock and the
 * same playback position get the same frame: no sky state travels over the network.
 */
export function skyFrame(sky: ResolvedSky, clockSeconds: number, drive: SkyDrive = SILENT_DRIVE): SkyFrame {
  const speed = sky.reduced ? (isPsychedelic(sky.preset) ? 0.2 : 0.5) : 1
  const offset = sky.seed % SKY_TIME_WRAP
  const time = ((((Number.isFinite(clockSeconds) ? clockSeconds : 0) * speed + offset) % SKY_TIME_WRAP) + SKY_TIME_WRAP) % SKY_TIME_WRAP
  const strength = sky.reactive ? sky.intensity * clamp(drive.active, 0, 1) : 0
  const position = Math.max(0, Number.isFinite(drive.position) ? drive.position : 0)
  const section = drive.section?.index ?? Math.floor(position / SKY_SECTION_SECONDS)
  const age = clamp((drive.section?.age ?? position % SKY_SECTION_SECONDS) / SKY_SECTION_EASE, 0, 1)
  const settled = section > 0 ? age * age * (3 - 2 * age) : 1
  /** A value that belongs to this section, eased from the one before. */
  const look = (salt: number) => { const now = unit(sky.seed, salt + section); return settled >= 1 ? now : unit(sky.seed, salt + section - 1) * (1 - settled) + now * settled }
  const level = (value: number) => clamp(Number.isFinite(value) ? value : 0, 0, 1) * strength
  const tone = level(drive.tone)
  const start = (unit(sky.seed, 1) + strength * (look(100) * 0.35 + clamp(drive.treble, 0, 1) * 0.04)) % 1
  // The rainbow in the shader runs from red to blue to green, so a hue is found the other way round it.
  const across = (hue: number) => (1 - (Number.isFinite(hue) ? hue : 0) % 1) % 1
  const sure = level(drive.song?.sure ?? 0)
  // The sky's own colour first, then the song's, then the chord's.
  const base = leanTo(start, across(hueOf(drive.song?.colors[0] ?? [0, 0, 0]) / 360), SONG_TURN * Math.min(1, sure * 1.6))
  const hue = leanTo(base, across(drive.hue), TONE_TURN * Math.min(1, tone * 1.6))
  const chord = hsv((Number.isFinite(drive.hue) ? drive.hue : 0) * 360, 0.65, 1)
  return {
    time, seed: sky.seed % 1000,
    flow: level(drive.energy) * 1.2 + level(drive.surge) * 0.6,
    hue: (hue % 1 + 1) % 1,
    // Larger pattern changes come with each new section of the music and on a drop.
    morph: clamp(strength * look(500) + level(drive.surge) * 0.35, 0, 1),
    vivid: sky.reduced ? 0.55 : 0.8 + 0.2 * sky.intensity,
    pulse: [level(drive.bass), level(drive.mid), level(drive.treble), level(drive.beat)],
    tone: [...chord, tone * TONE_TINT],
    song: [...(drive.song?.colors[1] ?? chord), Math.min(sure, tone * 2) * TONE_TINT] as [number, number, number, number],
    voices: [0, 1, 2].map(i => [...(drive.song?.voices[i] ?? chord)]) as [Rgb, Rgb, Rgb],
  }
}

/** The one palette rotation both skies of a cross-fade show, a step nearer to where they are heading. */
export function glideSkyHue(shown: number | null, from: number, to: number, blend: number, deltaMs: number): number {
  const target = from + (((to - from) % 1 + 1.5) % 1 - 0.5) * blend
  return shown === null ? (target % 1 + 1) % 1 : glideHue(shown * 360, target * 360, deltaMs, 450) / 360
}

/**
 * Detail steps: the sky is drawn into a texture, so its cost is the texture
 * size times how often it is redrawn, whatever the headset's resolution.
 */
export const SKY_TIERS = [
  { width: 2048, height: 1024, every: 1, octaves: 5 },
  { width: 1024, height: 512, every: 1, octaves: 5 },
  { width: 1024, height: 512, every: 2, octaves: 4 },
  { width: 512, height: 256, every: 2, octaves: 3 },
  { width: 512, height: 256, every: 4, octaves: 2 },
  { width: 256, height: 128, every: 6, octaves: 2 },
] as const
/**
 * Where the sky starts: one step below the best on a desktop screen (it climbs
 * after twenty smooth seconds), two steps lower in a headset.
 */
export function startTier(headset: boolean) { return headset ? 2 : 1 }
/** The best step a device may climb to: a headset never goes above where it starts. */
export function bestTier(headset: boolean) { return headset ? 2 : 0 }

/**
 * Steps sky detail down before the frame rate goes: a second and a half under
 * 90% of the target drops one step, and a second under 60% drops two at once.
 * It climbs back only after twenty smooth seconds, never above `best`, and
 * never above a step that has already proved too heavy.
 */
export class SkyQuality {
  tier: number
  private floor: number
  private slowMs = 0
  private severeMs = 0
  private smoothMs = 0
  private sinceChangeMs = 0
  private climbedAtMs = -Infinity
  private clockMs = 0
  constructor(start: number, best = start) {
    this.tier = clamp(Math.round(start), 0, SKY_TIERS.length - 1)
    this.floor = clamp(Math.round(Math.min(best, start)), 0, SKY_TIERS.length - 1)
  }
  /** Start again, for example when entering or leaving VR. */
  reset(start: number, best = start) {
    this.tier = clamp(Math.round(start), 0, SKY_TIERS.length - 1)
    this.floor = clamp(Math.round(Math.min(best, start)), 0, SKY_TIERS.length - 1)
    this.slowMs = this.severeMs = this.smoothMs = this.sinceChangeMs = 0
    this.climbedAtMs = -Infinity
  }
  /** Returns true when the step changed. */
  update(fps: number, targetFps: number, deltaMs: number): boolean {
    if (!Number.isFinite(fps) || !Number.isFinite(targetFps) || !Number.isFinite(deltaMs) || fps <= 0 || targetFps <= 0 || deltaMs <= 0) return false
    const dt = Math.min(deltaMs, 250)
    this.clockMs += dt
    this.sinceChangeMs += dt
    const last = SKY_TIERS.length - 1
    // Far too slow: do not wait out the settling time.
    this.severeMs = fps < targetFps * 0.6 ? this.severeMs + dt : 0
    if (this.severeMs >= 1000 && this.tier < last) {
      if (this.clockMs - this.climbedAtMs < 15000) this.floor = this.tier + 1
      this.tier = Math.min(last, this.tier + 2)
      this.slowMs = this.severeMs = this.smoothMs = this.sinceChangeMs = 0
      return true
    }
    if (this.sinceChangeMs < 3000) return false
    if (fps < targetFps * 0.9) { this.slowMs += dt; this.smoothMs = 0 }
    else if (fps >= targetFps * 0.97) { this.smoothMs += dt; this.slowMs = Math.max(0, this.slowMs - dt) }
    else { this.slowMs = Math.max(0, this.slowMs - dt); this.smoothMs = 0 }
    if (this.slowMs >= 1500 && this.tier < last) {
      // A step that failed straight after climbing to it is not tried again.
      if (this.clockMs - this.climbedAtMs < 15000) this.floor = this.tier + 1
      this.tier++
      this.slowMs = this.severeMs = this.smoothMs = this.sinceChangeMs = 0
      return true
    }
    if (this.smoothMs >= 20000 && this.tier > this.floor) {
      this.tier--
      this.climbedAtMs = this.clockMs
      this.slowMs = this.severeMs = this.smoothMs = this.sinceChangeMs = 0
      return true
    }
    return false
  }
}

/** Eases one sky into the next over a few seconds instead of popping. */
export const SKY_FADE_MS = 2500
export class SkyFade {
  from: ResolvedSky
  to: ResolvedSky
  private elapsed = SKY_FADE_MS
  constructor(initial: ResolvedSky) { this.from = this.to = initial }
  /** A different sky (preset or seed) cross-fades; the same sky with new settings applies at once. */
  target(next: ResolvedSky) {
    if (next.preset === this.to.preset && next.seed === this.to.seed) { this.to = next; if (!this.fading) this.from = next; return }
    this.from = this.fading && this.blend < 0.5 ? this.from : this.to
    this.to = next
    this.elapsed = 0
  }
  advance(deltaMs: number) {
    if (!this.fading) return
    this.elapsed = Math.min(SKY_FADE_MS, this.elapsed + Math.max(0, Math.min(deltaMs, 250)))
    if (!this.fading) this.from = this.to
  }
  get fading() { return this.elapsed < SKY_FADE_MS }
  /** 0 = entirely the old sky, 1 = entirely the new one. */
  get blend() { const t = this.elapsed / SKY_FADE_MS; return t * t * (3 - 2 * t) }
}
