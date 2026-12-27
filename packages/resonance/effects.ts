// The effect registry (Conductor resonance-worlds t-002). An effect says in
// data what it follows, how it eases, what sets it off and what it costs; a
// room mounts it with one function that draws. So a new world is a list of
// effects, and nothing in a world listens to the music by itself.
import { SILENCE } from './engine.ts'
import type { Resonance, ResonanceEvent } from './engine.ts'
import { MAX_BRIGHTNESS_SWING } from './flash.ts'
import { MOTION_SIGNALS, NO_MOTION } from './motion.ts'
import type { MarkKind, Motion, MotionSignal } from './motion.ts'
import { MotionBeat } from './motionTiming.ts'
import { DEFAULT_HANDS, PRESETS } from './profiles.ts'
import { DEFAULT_SCREENS } from './screenSettings.ts'
import type { ResolvedSettings } from './profiles.ts'
import { studioChannel } from './studio.ts'
import { ease, unit } from './spectrum.ts'

export const SIGNALS = ['active', 'calm', 'sub', 'bass', 'mid', 'treble', 'low', 'beat', 'hitLow', 'hitMid', 'hitHigh',
  'energy', 'intensity', 'build', 'surge', 'noteSure', 'height', 'beatSure'] as const
export type Signal = typeof SIGNALS[number]
/** What an effect may follow: what is heard, and what hands and bodies do. */
export type AnySignal = Signal | MotionSignal
const KNOWN: ReadonlySet<string> = new Set([...SIGNALS, ...MOTION_SIGNALS])
const MOVES: ReadonlySet<string> = new Set(MOTION_SIGNALS)
/** Bass response, one of a person's own settings, turns these up and down. */
const BASS_SIGNALS: ReadonlySet<Signal> = new Set(['sub', 'bass', 'low', 'hitLow'])
/** All a full-field effect may follow: slow signals, and those already inside the flash limit. */
const FIELD_SIGNALS: ReadonlySet<AnySignal> = new Set(['active', 'calm', 'beat', 'energy', 'intensity', 'build', 'surge', 'noteSure', 'beatSure', 'height', 'dance', 'still'])
const FIELD_EVENTS: ReadonlySet<ResonanceEvent | MarkKind> = new Set(['beat', 'section', 'drop', 'crescendo', 'start', 'silence'])

export type Channel = {
  /** Signals and how much of each; the sum is held to 0..1. */
  mix: Partial<Record<AnySignal, number>>
  /** Where the channel rests, and where it is at its strongest. */
  rest?: number
  peak?: number
  /** How fast it climbs and falls, in ms; 0 follows at once. */
  up?: number
  down?: number
  /** In a full-field effect, false for a channel that changes no brightness, like a hue or a height; every other one is held to the brightness cap. */
  light?: false
}
export type EffectSpec = {
  id: string
  /** What somebody watching sees, and what in the music or in their own movement does it. */
  label: string
  follows: string
  channels: Readonly<Record<string, Channel>>
  /** Sets off one burst: a ripple, a puff of spores, an event. */
  fires?: { on: readonly (ResonanceEvent | MarkKind)[]; gapMs?: number; when?: Partial<Record<AnySignal, number>> }
  /** It lights or colours most of what somebody sees, so it follows only what cannot flash. */
  fullField?: true
  /** It has a calmer version of its own, so it goes on hearing for somebody who has asked for reduced effects, while every other effect rests. */
  whenReduced?: true
  /** Draw calls, triangles and particles at most, for the world's budget. */
  cost: { draws: number; triangles: number; particles: number }
}

/** A person's own settings, as every effect meets them. */
export type EffectProfile = {
  /** False stops every effect: sound is off, or effects are reduced. */
  reacting: boolean
  /** Effects are reduced: nothing reacts, and only what is marked `whenReduced` still hears. */
  reduced?: boolean
  /** 0..1 each. */
  strength: number
  bass: number
  /** Everything else they chose for this world: particles, creatures, palette and the rest (profiles.ts). */
  settings: ResolvedSettings
}
export const FULL_PROFILE: EffectProfile = { reacting: true, strength: 1, bass: 1,
  settings: { ...DEFAULT_HANDS, ...PRESETS.rave.look, palette: 'world', locomotion: 'world', screen: false, rare: 'sometimes', soft: false, ...DEFAULT_SCREENS } }

/** What reduced flashing takes out of the sound: what comes with a beat, a strike or a drop. */
const SHARP_SIGNALS = ['beat', 'hitLow', 'hitMid', 'hitHigh', 'surge'] as const
const SHARP_EVENTS: ReadonlySet<ResonanceEvent> = new Set(['beat', 'hit-low', 'hit-mid', 'hit-high', 'drop'])
/** And what it lets only swell. */
const QUICK_SIGNALS = ['sub', 'bass', 'low', 'mid', 'treble'] as const
/**
 * What a setting gives. Above the middle it gives more than its number, so that everybody's first evening, at 75%, is not three quarters
 * of a world, and below it a little less, so that Ambient stays ambient. Nothing stays nothing and all of it all of it, so the limits hold as they are.
 */
export const reach = (setting: number) => { const s = unit(setting); return unit(s + 1.5 * s * (1 - s) * (s - 0.36)) }
const SOFT_UP_MS = 700
const SOFT_DOWN_MS = 1200

/** Checks an effect when the page loads, so a mistake never reaches a headset. */
export function defineEffect<const T extends EffectSpec>(spec: T): T {
  const wrong = (why: string) => new Error('Effect ' + spec.id + ': ' + why)
  if (!/^[a-z][a-z0-9-]{2,39}$/.test(spec.id)) throw wrong('needs a short lower-case id')
  if (!spec.label.trim() || !spec.follows.trim()) throw wrong('needs a label and what it follows')
  for (const [name, channel] of Object.entries(spec.channels) as [string, Channel][]) {
    const mix = Object.entries(channel.mix) as [AnySignal, number][]
    if (!mix.length) throw wrong(name + ' follows nothing')
    for (const [signal, weight] of mix) {
      if (!KNOWN.has(signal)) throw wrong(name + ' follows an unknown signal: ' + signal)
      if (!Number.isFinite(weight) || Math.abs(weight) > 4) throw wrong(name + ' has a weight out of range')
      if (spec.fullField && !FIELD_SIGNALS.has(signal)) throw wrong('is full field, so ' + name + ' may not follow ' + signal)
    }
    for (const value of [channel.rest ?? 0, channel.peak ?? 1, channel.up ?? 0, channel.down ?? 0]) if (!Number.isFinite(value)) throw wrong(name + ' has a value that is not a number')
    if (spec.fullField && channel.light !== false && Math.abs((channel.peak ?? 1) - (channel.rest ?? 0)) > MAX_BRIGHTNESS_SWING + 1e-9) throw wrong('swings brightness too far')
  }
  if (spec.fires) {
    if (!spec.fires.on.length) throw wrong('fires on nothing')
    for (const [signal, least] of Object.entries(spec.fires.when ?? {}) as [AnySignal, number][]) {
      if (!KNOWN.has(signal) || !Number.isFinite(least)) throw wrong('waits for an unknown signal: ' + signal)
    }
    for (const event of spec.fires.on) if (spec.fullField && !FIELD_EVENTS.has(event)) throw wrong('is full field, so it may not fire on ' + event)
  }
  for (const value of Object.values(spec.cost)) if (!Number.isFinite(value) || value < 0) throw wrong('needs a cost of zero or more')
  return spec
}

/** Motion as an effect meets it. */
export type FeltMotion = Motion & { beat: Pick<MotionBeat, 'on' | 'phase' | 'count' | 'struck' | 'swell'> }
export type EffectFrame<T extends EffectSpec = EffectSpec> = {
  /** Each channel now, eased, with the person's settings already in it. */
  values: Record<keyof T['channels'] & string, number>
  /** True on the one frame that sets it off. */
  fired: boolean
  /** Everything the engine hears, for shapes and colours, with the person's bass response and reduced flashing already in it. */
  sound: Resonance
  /** The same before any of that, for deciding when something slow begins. Never light anything by it. */
  heard: Resonance
  /** What hands and bodies do, with the person's own timing in it: its marks come on the beat for whoever asked for that. */
  motion: FeltMotion
  profile: EffectProfile
  deltaMs: number
}
export type EffectHandler<T extends EffectSpec = EffectSpec> = (frame: EffectFrame<T>) => void
type Mounted = { spec: EffectSpec; handler: EffectHandler; frame: EffectFrame; weights: Record<string, number>; lastFired: number }

/** The effects standing in one place. */
export class EffectRack {
  private readonly mounted: Mounted[] = []
  private clock = 0
  /** The sound as this person wants it; the same object every frame. */
  private readonly felt = {} as Resonance
  private readonly swells = { sub: 0, bass: 0, low: 0, mid: 0, treble: 0 }
  private readonly timing = new MotionBeat()
  private readonly moved: FeltMotion = { ...NO_MOTION, beat: { on: false, phase: 0, count: 0, struck: false, swell: 0 } }

  /** Puts an effect to work; the answer takes it away again. */
  mount<T extends EffectSpec>(spec: T, handler: EffectHandler<T>): () => void {
    defineEffect(spec)
    if (this.mounted.some(m => m.spec.id === spec.id)) throw new Error('Effect ' + spec.id + ' is already here')
    const values: Record<string, number> = {}, weights: Record<string, number> = {}
    for (const [name, channel] of Object.entries(spec.channels) as [string, Channel][]) { values[name] = channel.rest ?? 0; weights[name] = 0 }
    const entry: Mounted = { spec, handler: handler as unknown as EffectHandler, weights, lastFired: -Infinity,
      frame: { values, fired: false, sound: undefined as unknown as Resonance, heard: SILENCE, motion: this.moved, profile: FULL_PROFILE, deltaMs: 0 } }
    this.mounted.push(entry)
    return () => { const at = this.mounted.indexOf(entry); if (at >= 0) this.mounted.splice(at, 1) }
  }
  list(): readonly EffectSpec[] { return this.mounted.map(m => m.spec) }
  cost() {
    const sum = { draws: 0, triangles: 0, particles: 0 }
    for (const { spec } of this.mounted) for (const key of ['draws', 'triangles', 'particles'] as const) sum[key] += spec.cost[key]
    return sum
  }
  /** Bass response turns the low end up and down; reduced flashing takes the beats out and lets the rest only swell. */
  private feel(heard: Resonance, profile: EffectProfile, delta: number): Resonance {
    const felt = Object.assign(this.felt, heard), bass = reach(profile.bass), soft = profile.settings.soft || !!profile.reduced
    for (const key of BASS_SIGNALS) (felt[key] as number) = heard[key] * bass
    for (const key of QUICK_SIGNALS) {
      const now = felt[key]
      this.swells[key] = soft ? ease(this.swells[key], now, delta, now > this.swells[key] ? SOFT_UP_MS : SOFT_DOWN_MS) : now
      felt[key] = this.swells[key]
    }
    if (soft) {
      for (const key of SHARP_SIGNALS) felt[key] = 0
      if (heard.events.some(e => SHARP_EVENTS.has(e))) felt.events = heard.events.filter(e => !SHARP_EVENTS.has(e))
    }
    return felt
  }
  /** What is done, on the beat it was asked to keep; reduced flashing lets a burst only swell, and takes the beat out of its size. */
  private follow(motion: Motion, sound: Resonance, profile: EffectProfile, delta: number): FeltMotion {
    const { moved, timing } = this, spread = moved.spread, { soft, handTiming } = profile.settings
    Object.assign(moved, motion)
    moved.marks = timing.update(sound, handTiming, motion.marks, delta)
    if (soft) moved.spread = ease(spread, motion.spread, delta, motion.spread > spread ? SOFT_UP_MS : SOFT_DOWN_MS)
    const { on, phase, count, struck, swell } = timing
    Object.assign(moved.beat, { on, phase, count, struck, swell: soft ? 0 : swell })
    return moved
  }
  update(heard: Resonance, profile: EffectProfile, deltaMs: number, doing: Motion = NO_MOTION) {
    const delta = Math.max(0, Math.min(250, Number.isFinite(deltaMs) ? deltaMs : 0))
    this.clock += delta
    const strength = profile.reacting ? reach(profile.strength) : 0
    const rests = !!profile.reduced && !profile.reacting, sound = this.feel(heard, profile, delta), motion = this.follow(profile.reacting ? doing : NO_MOTION, rests ? SILENCE : sound, profile, delta)
    const signal = (name: AnySignal): number => MOVES.has(name) ? motion[name as MotionSignal] : sound[name as Signal]
    for (const entry of this.mounted) {
      const { spec, frame } = entry
      for (const name in spec.channels) {
        const channel = studioChannel(spec.id, name, spec.channels[name]!, profile.settings.studio)
        let target = 0
        for (const key in channel.mix) target += channel.mix[key as AnySignal]! * signal(key as AnySignal)
        target = unit(target) * strength
        const ms = target > entry.weights[name]! ? channel.up ?? 0 : channel.down ?? 0
        const weight = ms > 0 ? ease(entry.weights[name]!, target, delta, ms) : target
        entry.weights[name] = weight
        const rest = channel.rest ?? 0
        frame.values[name] = rest + ((channel.peak ?? 1) - rest) * weight
      }
      frame.fired = false
      if (spec.fires && strength > 0.05 && this.clock - entry.lastFired >= (spec.fires.gapMs ?? 0) && (sound.events.some(e => spec.fires!.on.includes(e)) || motion.marks.some(m => spec.fires!.on.includes(m.kind)))) {
        let ready = true
        for (const key in spec.fires.when) if (signal(key as AnySignal) < spec.fires.when[key as AnySignal]!) ready = false
        if (ready) { frame.fired = true; entry.lastFired = this.clock }
      }
      frame.sound = rests && !spec.whenReduced ? SILENCE : sound; frame.heard = rests && !spec.whenReduced ? SILENCE : heard; frame.profile = profile; frame.deltaMs = delta
      entry.handler(frame)
    }
  }
}
