// The three rare events of the ocean (Conductor resonance-worlds t-012): when each comes is
// the director's (packages/resonance/rare.ts), and what each does, at any second of it, is
// here in plain numbers. abyssWonders.ts draws them, out of what is in the sea already: the
// drifting plankton, the fish, the corals and the daylight. Only the Leviathan is new.
import { defineEffect } from '../resonance/effects.ts'
import type { EffectRack } from '../resonance/effects.ts'
import { RareDirector, defineRare, rareWish } from '../resonance/rare.ts'
import type { RareCalendar } from '../resonance/rareCalendar.ts'
import { smooth } from '../space-couch/sculpt.ts'
import { keepTime } from './hearing.ts'
import { CROSSING, backAt, besideTo, courseTo, leviathan, nearAt, seenAt, trailAt } from './leviathan.ts'
import type { Back, Course } from './leviathan.ts'
import { triangles } from './shapes.ts'
import type { Vec3 } from './plan.ts'

export const LEVIATHAN = defineRare({
  id: 'abyss-leviathan', label: 'A whale as long as the hall is wide comes up from the deep, all lights, swims over whoever is there, and plankton snows from it',
  follows: 'A long rise to its top, or a quiet passage that has grown to the full height of the song.',
  moments: [
    { on: ['crescendo'], now: { least: { active: 0.8 }, seconds: 0 } },
    { now: { least: { build: 0.3 }, seconds: 2 } },
    { now: { least: { intensity: 0.7 }, seconds: 6 }, after: { most: { intensity: 0.42 }, least: { active: 0.9 }, seconds: 4, within: 16 } },
  ],
  // Its plankton goes on falling after it has gone.
  chance: 0.25, lasts: CROSSING + 24, cooldown: 1200,
})
export const GREAT_SPIRAL = defineRare({
  id: 'abyss-great-spiral', label: 'Every fish in the sea, and half its plankton, winds round the hall in one spiral as high as the light',
  follows: 'A drop with a sure beat under it, or a beat that has gone on for forty seconds.',
  moments: [
    { on: ['drop'], now: { least: { beatSure: 0.4 }, seconds: 0 } },
    { now: { least: { beatSure: 0.7, intensity: 0.55 }, seconds: 40 } },
  ],
  chance: 0.15, lasts: 52, cooldown: 1080,
})
export const CORAL_MOON = defineRare({
  id: 'abyss-coral-moon', label: 'Night falls in the water, a moon comes up behind the arch, and all the corals let their pearls go at once',
  follows: 'A hush with clear notes after something loud, or a long passage of notes with no beat.',
  moments: [
    { now: { most: { intensity: 0.32 }, least: { active: 0.85, noteSure: 0.35 }, seconds: 5 }, after: { least: { intensity: 0.55 }, seconds: 8, within: 14 } },
    { now: { most: { intensity: 0.5, beatSure: 0.35 }, least: { active: 0.9, noteSure: 0.6 }, seconds: 45 } },
  ],
  chance: 0.2, lasts: 84, cooldown: 1080,
})
export const WONDERS = [LEVIATHAN, GREAT_SPIRAL, CORAL_MOON] as const
export type WonderId = typeof WONDERS[number]['id']
const WHALE = triangles(leviathan())
/** All three together, as the rack sees them. */
export const RARE_IN_THE_SEA = defineEffect({
  whenReduced: true,
  id: 'abyss-rare-events', label: 'Now and then something that may not come again today', follows: 'The shape of the music, and luck.',
  channels: { heard: { mix: { active: 1 }, up: 900, down: 1600 }, pulse: { mix: { beat: 0.8, intensity: 0.2 }, up: 40, down: 420 } }, cost: { draws: 1, triangles: WHALE, particles: 0 },
})

/** Seconds from the first pearl to the last bed's, and how long one is on its way up. */
export const SPAWNING = 14, RISES = 24
const TAU = Math.PI * 2
/** When the whale calls, as it comes and as it goes. */
const VOICES = [3.5, 31] as const
const over = (age: number, lasts: number, comes: number, goes: number) => smooth(0, comes, age) * smooth(lasts, lasts - goes, age)
const calm = () => ({
  /** 0 to 1: how much there is of each, for as long as it is there. */
  whale: 0, snow: 0, spiral: 0, night: 0, pearls: 0,
  /** How far the spiral has turned. */
  turned: 0,
  /** Seconds since the corals let go. */
  spawned: 0,
  /** The beat, as a light that runs from its head to its tail. */
  pulse: 0, run: 0,
  /** How far fish keep away, 0 to 1. */
  flee: 0,
  /** How high the moon stands, 0 to 1. */
  moon: 0,
})
export class SeaWonders {
  readonly now = calm()
  readonly director: RareDirector
  back: Back[] = []
  trail: [number, number, number, number][] = []
  /** Beats of its tail: it swims in time once there is a sure beat. */
  stroke = 0
  /** Its voice, once as it comes and once as it goes. */
  onVoice: (at: Vec3, going: boolean, note: number | null) => void = () => {}
  private course: Course = courseTo([0, 0, 0], 0)
  private off: (() => void) | null = null
  private voices = 0
  /** Somebody who turns the music effects off in the middle of one sees it fade. */
  private wanted = 0
  constructor(random?: () => number, calendar?: RareCalendar) { this.director = new RareDirector(WONDERS, random, calendar) }

  get on(): WonderId | null { return this.director.running?.id as WonderId | undefined ?? null }
  /** `eyes`: where whoever is there has them, in the sanctuary's metres. */
  mount(rack: EffectRack, eyes: () => Vec3) {
    if (this.off) return
    this.off = rack.mount(RARE_IN_THE_SEA, ({ values, sound, heard, profile, deltaMs }) => {
      const { creatures } = profile.settings, dt = deltaMs / 1000
      // Nothing large comes to somebody who wants the sea to themselves.
      this.director.where = eyes
      const began = this.director.update(heard, deltaMs, rareWish(profile), id => id === CORAL_MOON.id || !(creatures < 0.05))
      if (began) this.begins(eyes())
      this.now.pulse = values.pulse; this.now.run = sound.beatCount + sound.beatPhase
      this.wanted += (this.director.wanted - this.wanted) * (1 - Math.exp(-dt / 0.7))
      this.stroke = keepTime(this.stroke, 5.2, sound.beatCount + sound.beatPhase, 8, sound.beatSure, dt)
      this.tell(eyes(), dt, sound.home ?? sound.note)
    })
  }
  leave() { if (!this.off) return; this.off(); this.off = null; this.director.leave(); Object.assign(this.now, calm()); this.back = []; this.wanted = 0 }
  /** Somebody blew the conch. */
  invite() { this.director.invite() }
  /** Begins one whatever plays: for the tests, and later for a visit that comes into the middle of one. */
  show(id: WonderId, eyes: Vec3, seed?: number) { this.director.begin(id, seed); this.begins(eyes) }
  private begins(eyes: Vec3) {
    const { gentle } = this.director, { seed, place, age } = this.director.running!
    // One whale for everybody: over the one it came to. The calmer one keeps its distance from whoever it is shown to.
    this.course = gentle ? besideTo(eyes, seed) : courseTo(place ?? eyes, seed)
    // Whoever comes into the middle of it has missed its voice, and sees the spiral turned as far as it is.
    this.voices = VOICES.filter(at => age > at + 1).length
    if (place) this.now.turned = age * (gentle ? 0.05 : 0.24) % TAU
  }

  private tell(eyes: Vec3, dt: number, note: number | null) {
    const { now, director: { running } } = this, age = running?.age ?? 0, want = this.wanted, { gentle } = this.director, is = (id: WonderId) => running?.id === id
    const whale = is(LEVIATHAN.id)
    now.whale = whale ? seenAt(age) * want : 0; now.snow = whale && !gentle ? smooth(8, 16, age) * smooth(LEVIATHAN.lasts, LEVIATHAN.lasts - 12, age) * want : 0; now.flee = whale && !gentle ? nearAt(age) * want : 0
    // The calmer spiral is slower to come, and hardly turns.
    now.spiral = is(GREAT_SPIRAL.id) ? (gentle ? over(age, GREAT_SPIRAL.lasts, 18, 18) : over(age, GREAT_SPIRAL.lasts, 10, 11)) * want : 0; now.turned = (now.turned + dt * (gentle ? 0.05 : 0.24)) % TAU
    const moon = is(CORAL_MOON.id)
    now.night = moon ? (gentle ? 0.6 * over(age, CORAL_MOON.lasts, 20, 24) : over(age, CORAL_MOON.lasts, 9, 13)) * want : 0; now.moon = moon ? smooth(3, 30, age) : 0
    now.spawned = moon ? Math.max(0, age - 11) : 0; now.pearls = moon ? smooth(10, 13, age) * smooth(CORAL_MOON.lasts - 4, CORAL_MOON.lasts - 14, age) * (gentle ? 0.6 : 1) * want : 0
    if (!whale) { this.back = []; return }
    if (age > CROSSING) { this.back = []; now.whale = 0 }
    else {
      // It follows whoever it came to until it is nearly over them.
      if (age < 15 && !gentle && !running!.place) { const to = courseTo(eyes, running!.seed).to, k = 1 - Math.exp(-dt / 2.5); for (let i = 0; i < 3; i++) this.course.to[i]! += (to[i]! - this.course.to[i]!) * k }
      this.back = backAt(this.course, age, this.stroke)
      for (const [i, at] of VOICES.entries()) if (this.voices === i && age > at) { this.voices++; this.onVoice(this.back[1]!.at, i > 0, note) }
    }
    this.trail = trailAt(this.course, age)
  }
  /** Which way something gives way to it, and how far. */
  aside([x, y, z]: Vec3, room = 13): Vec3 {
    if (!this.back.length || this.now.whale <= 0) return [0, 0, 0]
    let least = Infinity, way: Vec3 = [0, 0, 0]
    for (const { at } of this.back) { const d: Vec3 = [x - at[0], y - at[1], z - at[2]], far = Math.hypot(...d); if (far < least) { least = far; way = d } }
    const k = smooth(room, room * 0.25, least) * room * 0.5 / (least + 0.5)
    return [way[0] * k, way[1] * k * 0.5, way[2] * k * 0.4]
  }
  /** Its shadow, as a line on the ground of the hall from nose to tail along the daylight: x and z of either end. */
  shadow(day: Vec3): [number, number, number, number] {
    const a = this.back[1]?.at ?? [0, -99, 0], b = this.back[8]?.at ?? a
    return [a[0] - day[0] / day[1] * a[1], a[2] - day[2] / day[1] * a[1], b[0] - day[0] / day[1] * b[1], b[2] - day[2] / day[1] * b[1]]
  }
}
/** Where a fish of a school swims in the spiral: three strands of them, one for each school. `u` is how far along its school it is, 0 to 1, and `turned` how far the whole of it has turned. The shader does the same sum. */
export function strandAt(school: number, u: number, turned: number, aside = 0): Vec3 {
  const high = 3.6 + u * 9.6, a = school * TAU / 3 + high * 0.62 - turned + aside * 0.06, r = 8.9 + aside * 0.3 + Math.max(0, high - 8.6) * 0.75
  return [Math.sin(a) * r, high, Math.cos(a) * r]
}
