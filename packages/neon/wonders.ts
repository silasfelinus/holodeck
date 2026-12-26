// The three rare events of Neon Neko Underground (Conductor resonance-worlds t-022). When each
// comes is the director's (packages/resonance/rare.ts); what each does, at any second of it, is
// here in plain numbers. The Neon Cat God is the owner's design of 2026-12-24: "A towering
// holographic feline materializes above the nightclub during a dramatic musical drop."
import { defineEffect } from '../resonance/effects.ts'
import type { EffectRack } from '../resonance/effects.ts'
import { RareDirector, defineRare, rareWish } from '../resonance/rare.ts'
import type { RareCalendar } from '../resonance/rareCalendar.ts'
import { smooth } from '../space-couch/sculpt.ts'
import type { Vec3 } from './blob.ts'
import { GOD } from './cats.ts'
import { PODIUMS, SPEAKERS, TOWERS, WALL, godPoint } from './plan.ts'

export const CAT_GOD = defineRare({
  id: 'neon-cat-god', label: 'A cat of light as tall as the city rises behind it, leans on the roofs, looks for whoever is there, and beckons',
  follows: 'A drop: after a rise or a quiet part, or as the lowest notes come back with everything else.',
  moments: [
    { on: ['drop'], now: { least: { active: 0.8 }, seconds: 0 }, after: { least: { build: 0.25 }, seconds: 1.2, within: 10 } },
    { on: ['drop'], now: { least: { active: 0.8 }, seconds: 0 }, after: { most: { intensity: 0.45 }, least: { active: 0.8 }, seconds: 3, within: 8 } },
    // Most drops are no sudden leap to the engine, because the rise before them was loud too. What tells them is the lowest octave: nothing in it for a while, and then all of it, with the whole song at its height.
    { now: { least: { sub: 0.6, intensity: 0.75 }, seconds: 0.4 }, after: { most: { sub: 0.15 }, least: { active: 0.7 }, seconds: 5, within: 4 } },
  ],
  chance: 0.3, lasts: 72, cooldown: 1200,
})
export const NINE_LIVES = defineRare({
  id: 'neon-nine-lives', label: 'Nine cats run along the roofs in time with the beat, down through the club and up again, and become stars',
  follows: 'A sure beat that has gone on for forty seconds.',
  moments: [{ now: { least: { beatSure: 0.7, intensity: 0.5 }, seconds: 40 } }],
  chance: 0.16, lasts: 46, cooldown: 1080,
})
export const CITY_DREAMS = defineRare({
  id: 'neon-city-dreams', label: 'The city puts its lights out, the notes light single windows again, and together they are a cat that sleeps across all of it',
  follows: 'A hush with clear notes after something loud, or a long passage of notes with no beat.',
  moments: [
    { now: { most: { intensity: 0.34 }, least: { active: 0.85, noteSure: 0.35 }, seconds: 5 }, after: { least: { intensity: 0.55 }, seconds: 8, within: 14 } },
    { now: { most: { intensity: 0.5, beatSure: 0.35 }, least: { active: 0.9, noteSure: 0.6 }, seconds: 45 } },
  ],
  chance: 0.2, lasts: 82, cooldown: 1080,
})
export const WONDERS = [CAT_GOD, NINE_LIVES, CITY_DREAMS] as const
export type WonderId = typeof WONDERS[number]['id']
export const RARE_IN_THE_CLUB = defineEffect({
  whenReduced: true,
  id: 'neon-rare-events', label: 'Now and then something that may not come again tonight', follows: 'The shape of the music, and luck.',
  channels: { heard: { mix: { active: 1 }, up: 900, down: 1600 } }, cost: { draws: 3, triangles: 10_400, particles: 260 },
})

const TAU = Math.PI * 2
const over = (age: number, lasts: number, comes: number, goes: number) => smooth(0, comes, age) * smooth(lasts, lasts - goes, age)

// ---- The nine
/** Where they set their feet, one hop after another: along the roofs, down by a speaker, round the floor, over the wall and up to a roof again. */
export const HOPS: readonly Vec3[] = (() => {
  const roofs = TOWERS.filter(t => t.band >= 0).map((t): Vec3 => [t.x, t.high, t.z]), top = (i: number): Vec3 => [SPEAKERS[i]![0], 3.55, SPEAKERS[i]![2]], podium = (i: number): Vec3 => [PODIUMS[i]!.at[0], PODIUMS[i]!.high + 0.02, PODIUMS[i]!.at[2]]
  const round = Array.from({ length: 7 }, (_, i): Vec3 => { const a = 0.55 + i / 6 * 2.05; return [Math.sin(a * 1.0 + 0.9) * 4.7, 0.02, Math.cos(a * 1.0 + 0.9) * 4.4 - 1.6] })
  return [...roofs, [12.4, 5.6, 14.5], top(1), podium(1), [4.6, 0.02, 1.2], ...round, [-4.6, 0.02, 0.6], podium(0), top(0), [-3.4, WALL.high + 0.03, WALL.z + 0.1], [0, WALL.high + 0.03, WALL.z + 0.1], [3.2, WALL.high + 0.03, WALL.z + 0.1], [4.6, 5, 14], roofs[8]!]
})()
/** Hops between one cat and the next, and how large each is: they are cats of the city, and not of a house. */
const BEHIND = 1, SIZES = [5.2, 4.6, 5.6, 4.8, 5, 4.4, 5.4, 4.7, 6]
/** Where each ends: nine stars in the shape of a cat's face, far out over the city; and which of them a line joins. */
export const STARS: readonly Vec3[] = [[-15, 44, 78], [-21, 58, 78], [-9, 52, 78], [9, 52, 78], [21, 58, 78], [15, 44, 78], [9, 33, 78], [0, 29, 78], [-9, 33, 78]]
export const STAR_LINES: readonly (readonly [number, number])[] = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 0]]
export const LEAP = 3.4
export type Runner = { at: Vec3; yaw: number; pitch: number; /** Where in a stride. */ stride: number; size: number; shown: number; /** 0 on its way, up to 1 a star. */ star: number }
/** One of the nine, `hops` hops into the run. In the air for most of a hop, and gathered for the next where it lands. */
export function runnerAt(i: number, hops: number): Runner {
  const u = hops - i * BEHIND, last = HOPS.length - 1, big = SIZES[i]!
  // As large as the roofs ask for up there, and as the floor does down here.
  const sizeAt = (y: number) => big * (0.36 + 0.64 * smooth(2.5, 6, y))
  if (u <= 0) return { at: [...HOPS[0]!], yaw: Math.PI / 2, pitch: 0, stride: 0, size: big, shown: 0, star: 0 }
  if (u < last) {
    const k = Math.floor(u), t = u - k, a = HOPS[k]!, b = HOPS[k + 1]!, e = smooth(0.06, 0.94, t), flat = Math.hypot(b[0] - a[0], b[2] - a[2]), high = 0.35 + 0.2 * flat + 0.3 * Math.max(0, b[1] - a[1]), y = a[1] + (b[1] - a[1]) * e + high * 4 * e * (1 - e)
    const next = HOPS[Math.min(last, k + 2)]!, way = Math.atan2(b[0] - a[0], b[2] - a[2]), then = Math.atan2(next[0] - b[0], next[2] - b[2]), turn = Math.atan2(Math.sin(then - way), Math.cos(then - way)) * smooth(0.7, 1, t) * 0.5, before = HOPS[Math.max(0, k - 1)]!, came = Math.atan2(a[0] - before[0], a[2] - before[2]), back = k ? Math.atan2(Math.sin(came - way), Math.cos(came - way)) * smooth(0.3, 0, t) * 0.5 : 0
    const climb = (b[1] - a[1] + high * 4 * (1 - 2 * e)) / (flat + 1)
    return { at: [a[0] + (b[0] - a[0]) * e, y, a[2] + (b[2] - a[2]) * e], yaw: way + turn + back, pitch: Math.max(-0.75, Math.min(0.75, climb * 0.75)) * Math.sin(Math.PI * t) ** 0.5, stride: t, size: sizeAt(y), shown: smooth(0, 0.7, u), star: 0 }
  }
  // Off the last roof, and up.
  const t = Math.min(1, (u - last) / LEAP), a = HOPS[last]!, b = STARS[i]!, e = t * t * (3 - 2 * t)
  return { at: [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e + 9 * Math.sin(Math.PI * e), a[2] + (b[2] - a[2]) * e], yaw: Math.atan2(b[0] - a[0], b[2] - a[2]), pitch: 0.75 * (1 - e), stride: (t * 3) % 1, size: big * (1 - 0.4 * e), shown: 1 - smooth(0.8, 1, t), star: smooth(0.8, 1, t) }
}
/** Hops until the last of them is a star. */
export const ALL_HOPS = HOPS.length - 1 + 8 * BEHIND + LEAP

const calm = () => ({
  /** 0 to 1, how much there is of each. */
  god: 0, nine: 0, night: 0, picture: 0,
  /** Metres that the god has still to rise; how much of it is there from below, and how much is still there from below as it goes. */
  sunk: 0, made: 0, kept: 1,
  /** How far its eyes are open, where its head is turned, and how far its paw is raised. */
  open: 0, yaw: 0, pitch: 0, paw: 0, nod: 0,
  /** Seconds since it last beckoned; light runs out over the roofs from it. */
  beckoned: 99,
  /** How far the lights of the city go down for it, 0 to 1. */
  hush: 0,
  /** Hops that the nine have done, and how much of the stars' lines there is. */
  hops: 0, lines: 0,
})
export class ClubWonders {
  readonly now = calm()
  readonly director: RareDirector
  /** The windows that each note has lit again while the city dreams, 0 to 1. */
  readonly windows = new Float32Array(12)
  /** Its bell: as it has come, and as it goes; and the first of the nine as it lands. */
  onBell: (note: number | null, going: boolean) => void = () => {}
  onLand: (at: Vec3, hop: number) => void = () => {}
  private off: (() => void) | null = null
  private wanted = 0
  private rung = 0
  private landed = 0
  private swing = 0
  constructor(random?: () => number, calendar?: RareCalendar) { this.director = new RareDirector(WONDERS, random, calendar) }
  get on(): WonderId | null { return this.director.running?.id as WonderId | undefined ?? null }
  mount(rack: EffectRack, eyes: () => Vec3) {
    if (this.off) return
    this.off = rack.mount(RARE_IN_THE_CLUB, ({ sound, heard, profile, deltaMs }) => {
      const { creatures } = profile.settings, dt = deltaMs / 1000
      this.director.where = eyes
      // No cat comes to somebody who has asked for none. The city may still dream.
      if (this.director.update(heard, deltaMs, rareWish(profile), id => id === CITY_DREAMS.id || creatures >= 0.05)) this.begins(sound.bpm)
      this.wanted += (this.director.wanted - this.wanted) * (1 - Math.exp(-dt / 0.7))
      this.tell(eyes(), dt, sound.beatCount + sound.beatPhase, sound.beatSure, sound.bpm, sound.home ?? sound.note, sound.chroma, sound.noteSure)
    })
  }
  leave() { if (!this.off) return; this.off(); this.off = null; this.director.leave(); Object.assign(this.now, calm()); this.windows.fill(0); this.wanted = 0 }
  /** Somebody asked the lucky cat. */
  invite() { this.director.invite() }
  /** Begins one whatever plays: for tests and pictures, and later for a visit that comes into the middle of one. */
  show(id: WonderId, seed?: number, age = 0) { this.director.begin(id, seed, age); this.begins(); this.wanted = 1 }
  /** One of the nine now, whichever way they came. */
  runner(i: number): Runner {
    const { running, gentle } = this.director
    if (!gentle) return runnerAt(i, this.now.hops)
    return { at: [...STARS[i]!], yaw: 0, pitch: 0, stride: 0, size: SIZES[i]!, shown: 0, star: smooth(2 + i * 2.6, 7 + i * 2.6, running?.age ?? 0) }
  }
  private begins(bpm: number | null = null) {
    this.rung = 0; this.landed = 0; this.swing = 0; Object.assign(this.now, calm()); this.windows.fill(0)
    // Somebody who comes into the middle of one has missed its bells, and finds the nine as far as they have run.
    const { id, age, place, gentle } = this.director.running!
    if (!place || age < 1) return
    if (id === CAT_GOD.id) this.rung = age > 59 ? 2 : age > 15 ? 1 : 0
    if (id === NINE_LIVES.id && !gentle) { this.now.hops = age * hopsIn(bpm ? bpm / 60 : 0); this.landed = Math.min(HOPS.length - 1, Math.floor(this.now.hops)) }
  }

  private tell(eyes: Vec3, dt: number, beats: number, sure: number, bpm: number | null, note: number | null, chroma: ArrayLike<number>, noteSure: number) {
    const { now, director: { running }, windows } = this, { gentle } = this.director, age = running?.age ?? 0, want = this.wanted, id = running?.id
    // The god
    if (id === CAT_GOD.id) {
      const gone = smooth(61, 71, age)
      now.god = want; now.made = smooth(0.4, 13, age); now.kept = 1 - gone; now.sunk = 13 * (1 - smooth(0, 15, age)); now.hush = 0.62 * smooth(0, 5, age) * smooth(72, 62, age) * want
      // It opens its eyes when all of it is there, and before it goes shuts them slowly at whoever is there, as cats do with friends.
      now.open = smooth(13, 14.6, age) * (1 - 0.94 * smooth(52.5, 54, age) * smooth(56.4, 55, age)) * (1 - 0.9 * smooth(59.5, 61, age)) * (1 - 0.95 * Math.max(0, 1 - Math.abs(age - 27.2) / 0.16) - 0.95 * Math.max(0, 1 - Math.abs(age - 41.4) / 0.16))
      // With company it looks at the one it came to, for everybody.
      const seen = running!.place ?? eyes, at = godPoint(GOD.head), dx = seen[0] - at[0], dz = at[2] - seen[2], aim = -Math.atan2(dx, Math.max(6, dz)), down = Math.atan2(at[1] - seen[1], Math.hypot(dx, dz)), k = 1 - Math.exp(-dt / 0.9), awake = smooth(14, 17, age) * smooth(62, 59, age), look = 0.07 * Math.sin(age * 0.43)
      now.yaw += ((Math.max(-0.55, Math.min(0.55, aim)) + look) * awake - now.yaw) * k; now.pitch += (Math.max(-0.1, Math.min(0.5, down * 0.8)) * awake - now.pitch) * k
      // Gently it comes slowly out of the dark where it stands, looks once round, and holds up its paw in greeting: no wave of light, no wink.
      if (gentle) {
        now.made = smooth(0.4, 24, age); now.sunk = 0; now.hush *= 0.5; now.open = smooth(22, 28, age) * smooth(62, 56, age); now.pitch *= 0.5; now.nod = 0; now.beckoned = 99
        now.paw = 0.7 * smooth(28, 36, age) * smooth(58, 50, age)
      } else {
      // The paw goes in time: up on one beat and down on the next but one, and slowly by itself without any.
      this.swing = follow(this.swing, 3.2, beats / 4, sure, dt)
      const turn = this.swing - Math.floor(this.swing), was = now.paw, beckons = smooth(17, 20, age) * smooth(60, 57, age)
      now.paw = beckons * smooth(0, 0.35, turn) * smooth(1, 0.55, turn); now.nod = beckons * 0.035 * Math.sin(this.swing * 2 * TAU)
      now.beckoned += dt; if (was > 0.8 && now.paw <= 0.8 && now.paw < was && beckons > 0.9) now.beckoned = 0
      }
      if (this.rung === 0 && age > 14.2) { this.rung = 1; this.onBell(note, false) } else if (this.rung === 1 && age > 59) { this.rung = 2; this.onBell(note, true) }
    } else if (now.god) Object.assign(now, { god: 0, made: 0, kept: 1, open: 0, paw: 0, nod: 0, yaw: 0, pitch: 0, beckoned: 99 })
    // The nine: a hop to a beat, or to every other one when the music hurries.
    if (id === NINE_LIVES.id && gentle) {
      // No running: the nine are stars from the first, and come out one after another.
      now.hops = 0; now.nine = want * smooth(NINE_LIVES.lasts, NINE_LIVES.lasts - 8, age); now.lines = smooth(29, 36, age) * now.nine
    } else if (id === NINE_LIVES.id) {
      const beat = bpm ? bpm / 60 : 0, rate = hopsIn(sure > 0.35 ? beat : 0), before = now.hops
      now.nine = want * smooth(NINE_LIVES.lasts, NINE_LIVES.lasts - 2, age); now.hops += dt * rate
      if (sure > 0.35 && beat && rate === beat) { const off = ((beats - now.hops) % 1 + 1.5) % 1 - 0.5; now.hops += off * (1 - Math.exp(-dt / 0.4)) }
      now.hops = Math.max(now.hops, before)
      for (let hop = this.landed + 1; hop <= Math.min(now.hops, HOPS.length - 1); hop++) { this.landed = hop; this.onLand(HOPS[hop]!, hop) }
      now.lines = smooth(ALL_HOPS - 1, ALL_HOPS + 3, now.hops) * want * smooth(NINE_LIVES.lasts, NINE_LIVES.lasts - 5, age)
    } else { now.nine = 0; now.lines = 0; now.hops = 0 }
    // The city
    if (id === CITY_DREAMS.id) {
      now.night = (gentle ? 0.7 * over(age, CITY_DREAMS.lasts, 20, 20) : over(age, CITY_DREAMS.lasts, 9, 11)) * want; now.picture = smooth(24, 42, age) * smooth(75, 66, age) * want; now.hush = 0.7 * now.night
      if (age > 8) for (let n = 0; n < 12; n++) windows[n] = Math.min(1, windows[n]! + chroma[n]! ** 2 * Math.min(1, noteSure * 1.6) * dt * 0.75)
      if (age > 70) for (let n = 0; n < 12; n++) windows[n] = windows[n]! * Math.exp(-dt / 3)
    } else if (now.night) { now.night = 0; now.picture = 0; windows.fill(0) }
    if (id !== CAT_GOD.id && id !== CITY_DREAMS.id) now.hush = 0
  }
}
/** Hops a second to so many beats a second; 0 for none that can be told. */
const hopsIn = (beat: number) => !beat ? 1.9 : beat > 2.5 ? beat / 2 : beat < 1.1 ? beat * 2 : beat
/** Turns once in `seconds`, or with `turns` of the music as far as it is sure of them; always onward. */
export function follow(at: number, seconds: number, turns: number, sure: number, dt: number): number {
  const off = ((turns - at) % 1 + 1.5) % 1 - 0.5
  return Math.max(at, at + dt / seconds * (1 - sure * 0.5) + off * (1 - Math.exp(-dt / 0.5)) * sure)
}
