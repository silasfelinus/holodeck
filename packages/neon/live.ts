// What everything in Neon Neko Underground is doing (Conductor resonance-worlds t-018, t-022), as
// plain numbers once a frame: where each cat, dancer, pixel and beam is, and why. It hears the
// music and sees hands through the effect rack like every other world; neonClub.ts only draws what
// it says, so node can play it a song, wave at it, and look.
import { defineEffect } from '../resonance/effects.ts'
import type { EffectRack } from '../resonance/effects.ts'
import { WORLD_PALETTES, noteColor } from '../resonance/color.ts'
import { aimPoint } from '../resonance/motionEffects.ts'
import type { BodyMotion } from '../resonance/motion.ts'
import { paceOf, paletteFor } from '../resonance/profiles.ts'
import { WorldColor } from '../resonance/worldColor.ts'
import { smooth } from '../space-couch/sculpt.ts'
import type { Vec3 } from './blob.ts'
import { CLUB_FX, CLUB_PRESETS, CLUB_REST, cityBar } from './club.ts'
import type { ClubPreset, ClubValues } from './club.ts'
import { DANCE_NAMES, FRAME, figure } from './dancers.ts'
import type { Figure } from './dancers.ts'
import { PICTURE_NAMES, places, stand } from './formations.ts'
import type { Picture } from './formations.ts'
import { BASKET, HEADS, LAMPS, PODIUMS, ROUND, TILES } from './plan.ts'

export const CLUB_HANDS = defineEffect({
  id: 'neon-hands', label: 'The cats, dancers, pixels, rings and beams of the club go along with hands and bodies',
  follows: 'Pointing, gathering and throwing, circles, dancing, sweeping arms, and standing still',
  channels: { sweep: { mix: { sweep: 1 }, up: 160, down: 700 }, gather: { mix: { gather: 1 }, up: 120, down: 260 }, point: { mix: { point: 1 }, up: 160, down: 420 }, dance: { mix: { dance: 1 }, up: 300, down: 1400 }, still: { mix: { still: 1 }, up: 200, down: 400 } },
  cost: { draws: 0, triangles: 0, particles: 0 },
})
const TAU = Math.PI * 2, clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x)), ease = (now: number, to: number, dt: number, s: number) => now + (to - now) * (1 - Math.exp(-dt / s))
const glide = (now: Vec3, to: Vec3, dt: number, s: number) => { const k = 1 - Math.exp(-dt / s); for (let i = 0; i < 3; i++) now[i]! += (to[i]! - now[i]!) * k }
const turnTo = (now: number, to: number, most: number) => { const off = Math.atan2(Math.sin(to - now), Math.cos(to - now)); return now + clamp(off, -most, most) }

/** The most pixels there are; each preset has its share of them. */
export const PIXELS = CLUB_PRESETS.midnight.swarm
export const BEAMS = LAMPS.length, WAVES = 4
/** Seconds that a picture stands, and a ring that somebody has drawn. */
export const PICTURE_STANDS = 7, HOOP_STANDS = 8

// ---- The small cat
export type Mood = 'waits' | 'goes' | 'hunts' | 'crouches' | 'pounces' | 'sits' | 'purrs'
export class SmallCat {
  readonly at: Vec3 = [...BASKET]
  yaw = Math.PI; speed = 0; stride = 0
  /** 0 on its feet, 1 sitting; how low it crouches; where in a jump it is, 0 to 1, or -1. */
  sit = 1; low = 0; jump = -1
  mood: Mood = 'waits'
  /** Where it looks. */
  look: Vec3 = [0, 1.6, -11]
  /** Seconds left of a purr, and how often it has caught the dot. */
  purring = 0; caught = 0
  private from: Vec3 = [0, 0, 0]
  private to: Vec3 = [0, 0, 0]
  private ready = 0
  private stay = 0
  private friend = false
  onPounce: () => void = () => {}
  onSettle: () => void = () => {}

  /** `dot`: the light of somebody's finger on the floor. `still`: how long whoever is there has been quiet, 0 to 1. */
  update(dt: number, dot: Vec3 | null, eyes: Vec3, still: number) {
    this.purring = Math.max(0, this.purring - dt)
    if (this.jump >= 0) {
      this.mood = 'pounces'; this.jump += dt / 0.42
      const t = Math.min(1, this.jump); for (const i of [0, 2]) this.at[i] = this.from[i]! + (this.to[i]! - this.from[i]!) * t
      this.at[1] = 0.42 * 4 * t * (1 - t); this.stride = t; this.sit = 0; this.low = 0
      if (this.jump >= 1) { this.jump = -1; this.at[1] = 0; this.ready = 0.9; if (dot && Math.hypot(dot[0] - this.at[0], dot[2] - this.at[2]) < 0.28) { this.caught++; this.onPounce() } }
      return
    }
    this.ready = Math.max(0, this.ready - dt)
    if (dot) {
      // The dot is the only thing in the world.
      this.friend = false; this.look = [dot[0], 0.05, dot[2]]
      const far = this.walk(dot, dt, 4.6, 0.95); this.sit = ease(this.sit, 0, dt, 0.1)
      if (far > 1.25) { this.mood = 'hunts'; this.low = ease(this.low, 0, dt, 0.15); return }
      this.mood = 'crouches'; this.low = ease(this.low, 1, dt, 0.16)
      if (this.low > 0.85 && this.ready <= 0) { const d = Math.max(0.01, far), k = 0.93; this.jump = 0; this.from = [...this.at]; this.to = [this.at[0] + (dot[0] - this.at[0]) * k * Math.min(1, 1.3 / d), 0, this.at[2] + (dot[2] - this.at[2]) * k * Math.min(1, 1.3 / d)] }
      return
    }
    this.low = ease(this.low, 0, dt, 0.25)
    if (still > 0.3) { this.friend = true; this.stay = 3.5 } else if (this.friend) { this.stay -= dt; if (this.stay <= 0 || Math.hypot(eyes[0] - this.at[0], eyes[2] - this.at[2]) > 4) this.friend = false }
    if (this.friend) {
      this.look = eyes
      const away: Vec3 = [this.at[0] - eyes[0], 0, this.at[2] - eyes[2]], d = Math.hypot(away[0], away[2]) || 1, by: Vec3 = [eyes[0] + away[0] / d * 0.85, 0, eyes[2] + away[2] / d * 0.85]
      // It comes as near as an arm, sits down, and looks up.
      const far = this.walk(by, dt, 1.25, 0.12), there = far < 0.16 || d < 1; this.mood = there ? (this.purring > 0 ? 'purrs' : 'sits') : 'goes'
      if (there) { this.yaw = turnTo(this.yaw, Math.atan2(eyes[0] - this.at[0], eyes[2] - this.at[2]), dt * 2.4); if (this.sit < 0.5 && this.sit + dt * 1.6 >= 0.5) { this.purring = Math.max(this.purring, 8); this.onSettle() } this.sit = Math.min(1, this.sit + dt * 1.6) } else this.sit = ease(this.sit, 0, dt, 0.18)
      return
    }
    const far = this.walk(BASKET, dt, 1.1, 0.1); this.look = eyes
    if (far < 0.14) { this.mood = 'waits'; this.sit = ease(this.sit, 1, dt, 0.4); this.yaw = turnTo(this.yaw, Math.atan2(eyes[0] - this.at[0], eyes[2] - this.at[2]), dt * 0.8) } else { this.mood = 'goes'; this.sit = ease(this.sit, 0, dt, 0.2) }
  }
  /** Toward a place, round what stands in the way; stops `near` it. Answers how far it still is. */
  private walk(to: Vec3, dt: number, most: number, near: number): number {
    const dx = to[0] - this.at[0], dz = to[2] - this.at[2], far = Math.hypot(dx, dz), want = far > near ? Math.min(most, 0.5 + (far - near) * 2.6) * (1 - this.sit * 0.9) : 0
    this.speed = ease(this.speed, want, dt, 0.13)
    if (far > near) {
      let x = dx / far, z = dz / far
      // Round about: beside a thing it goes along it, on the side it is on already.
      for (const [ox, oz, r] of ROUND) { const ax = this.at[0] - ox, az = this.at[2] - oz, d = Math.hypot(ax, az) || 0.01, room = r + 0.55, toward = -(x * ax + z * az) / d; if (d < room && toward > 0 && Math.hypot(to[0] - ox, to[2] - oz) > r * 0.6) { const side = ax * z - az * x > 0 ? 1 : -1, k = toward * smooth(room, r, d); x += (az / d * side * 1.2 + ax / d * 0.8) * k; z += (-ax / d * side * 1.2 + az / d * 0.8) * k } }
      this.yaw = turnTo(this.yaw, Math.atan2(x, z), dt * (5 + this.speed * 2.4))
    }
    const go = this.speed * dt; this.at[0] += Math.sin(this.yaw) * go; this.at[2] += Math.cos(this.yaw) * go; this.at[1] = 0
    for (const [ox, oz, r] of ROUND) { const ax = this.at[0] - ox, az = this.at[2] - oz, d = Math.hypot(ax, az); if (d < r && d > 0.001 && Math.hypot(to[0] - ox, to[2] - oz) > r * 0.6) { this.at[0] = ox + ax / d * r; this.at[2] = oz + az / d * r } }
    this.stride += go * (this.speed > 2.4 ? 1.05 : 2.3)
    return Math.hypot(to[0] - this.at[0], to[2] - this.at[2])
  }
  /** Somebody touched it. */
  pet() { this.purring = 6 }
}

export type Head = { at: Vec3; yaw: number; pitch: number; /** 1 with its eyes open. */ open: number; wink: number; spin: number; tone: number }
export type Dancer = { at: Vec3; yaw: number; figure: Figure; shown: number }
export type Beam = { from: Vec3; to: Vec3; lit: number }
export type Hoop = { at: Vec3; normal: Vec3; radius: number; /** Of the way to where somebody drew it, 0 to 1. */ come: number; left: number }

export class ClubLife {
  values: ClubValues = { ...CLUB_REST }
  preset: ClubPreset = 'groove'
  readonly color = new WorldColor(WORLD_PALETTES.neon)
  readonly notes = new Float32Array(12)
  /** How high each band stands in the city, 0 to 1, and its slow crest. */
  readonly bands = new Float32Array(6)
  readonly crests = new Float32Array(6)
  readonly cat = new SmallCat()
  readonly heads: Head[] = HEADS.map((at, i) => ({ at: [...at], yaw: Math.PI, pitch: 0, open: 1, wink: 0, spin: 0, tone: i }))
  readonly dancers: Dancer[] = PODIUMS.map(({ at, high }) => ({ at: [at[0], high + 0.012, at[2]], yaw: Math.PI, shown: 1, figure: figure({ beats: 0, now: 0, dance: 0, was: 0, change: 1, much: 0, size: 1 }) }))
  /** x, y, z and how bright, by pixel. */
  readonly pixels = new Float32Array(PIXELS * 4)
  readonly beams: Beam[] = LAMPS.map(at => ({ from: [...at], to: [at[0], 0, at[2] - 6], lit: 0 }))
  readonly hoops: Hoop[] = [0, 1, 2].map(i => ({ at: [0, 4.9 + i * 0.65, 2.2], normal: [0, 1, 0], radius: 1.15 + i * 0.6, come: 0, left: 0 }))
  /** x, z, seconds old and how strong, by wave over the lit floor. */
  readonly waves = Array.from({ length: WAVES }, () => ({ x: 0, z: 0, age: 9, much: 0 }))
  /** The light of a finger on the floor, and how much of it there is. */
  readonly dot = { at: [0, 0, 0] as Vec3, much: 0 }
  now = 0; pace = 1; soft = false; music = 0; beat = 0; drop = 0; strength = 0
  particles = 0.65; creatures = 0.7; danceFloor = 0.7
  /** Beats since the music began, for whatever keeps time. */
  beats = 0
  /** The paw of the lucky cat, 0 to 1. */
  luck = 0
  picture: Picture | null = null
  /** How many times each thing has happened, for tests and for whoever checks. */
  readonly went: Record<string, number> = {}
  onHands: (what: 'gather' | 'throw' | 'hoop', at: Vec3) => void = () => {}
  private readonly goals = new Float32Array(PIXELS * 3)
  private away: (() => void)[] = []
  private aim: Vec3 | null = null
  private floorDot: Vec3 | null = null
  private still = 0
  private gather = { much: 0, at: [0, 1.3, 0] as Vec3 }
  private copy: { hands: [Vec3, Vec3]; much: number } = { hands: [[0, 0, 0.3], [0, 0, 0.3]], much: 0 }
  private pictureLeft = 0
  private pictureAt: { at: Vec3; size: number; yaw: number } = { at: [0, 4.7, 4.4], size: 2.4, yaw: 0 }
  private pictures = 0
  private pattern = 0
  private lead = { dance: 0, was: 0, change: 1, much: 0 }
  private lastWave = -Infinity
  private lastDance = 0
  private wagging = 0
  private blink = [2.4, 4.1]
  private origin: Vec3 = [0, 0, 0]
  private count(id: string) { this.went[id] = (this.went[id] ?? 0) + 1 }

  get on() { return this.away.length > 0 }
  /** `origin`: the middle of the club in the scene, which is what hands are measured in. */
  mount(rack: EffectRack, origin: Vec3) {
    if (this.on) return
    this.origin = origin
    this.away = [
      rack.mount(CLUB_FX, ({ values, sound, fired, profile, deltaMs }) => {
        const { settings } = profile, dt = deltaMs / 1000
        Object.assign(this.values, values); this.soft = settings.soft; this.strength = profile.reacting ? profile.strength : 0; this.pace = paceOf(settings); this.particles = settings.particles; this.creatures = settings.creatures; this.danceFloor = settings.dance
        this.music = profile.reacting ? sound.active : 0; this.beat = profile.reacting ? sound.beat * profile.strength : 0; this.beats = sound.beatCount + sound.beatPhase
        this.color.setPalette(paletteFor(settings, WORLD_PALETTES.neon)); this.color.update(sound, deltaMs, profile.reacting)
        const power = CLUB_PRESETS[this.preset].power, bands = [sound.sub, sound.bass, sound.low, sound.mid, sound.treble, sound.hitHigh]
        // Each note starts up three times a second at most (WorldColor), and only swells with reduced flashing.
        for (let n = 0; n < 12; n++) this.notes[n] = ease(this.notes[n]!, this.color.notes[n]! * this.strength, dt, this.soft ? 0.6 : 0.05)
        for (let i = 0; i < 6; i++) { const v = this.soft ? values.facades : bands[i]! * this.strength * 0.68 + values.facades * 0.32; this.bands[i] = ease(this.bands[i]!, cityBar(v, power), dt, 0.33); this.crests[i] = Math.max(this.bands[i]!, this.crests[i]! - dt * 0.16) }
        if (fired && !this.soft) { this.drop = 1; this.pattern++; this.form(PICTURE_NAMES[this.pictures++ % PICTURE_NAMES.length]!) }
        // A new part of the song is a new dance; and so is every thirty-second beat of a long one.
        // Heard with others, it goes by the part of the song and the seconds in it, which are the same for everybody.
        const moved = (profile.reacting && sound.events.includes('section')) || this.beats - this.lastDance >= 32, dance = sound.shared ? (sound.section + Math.floor(sound.sectionAge / 16)) % DANCE_NAMES.length : moved ? (this.lead.dance + 1) % DANCE_NAMES.length : this.lead.dance
        if (sound.active > 0.5 && dance !== this.lead.dance && this.lead.change >= 1) { this.lead.was = this.lead.dance; this.lead.dance = dance; this.lead.change = 0; this.lastDance = this.beats; this.count('dance') }
        if (this.beats < this.lastDance) this.lastDance = this.beats
        this.lead.much = ease(this.lead.much, profile.reacting && sound.active > 0.5 && sound.beatSure > 0.12 ? 1 : 0, dt, 0.8)
      }),
      rack.mount(CLUB_HANDS, ({ values, motion, profile, deltaMs }) => {
        const dt = deltaMs / 1000, { me } = motion, on = profile.reacting && profile.settings.motion > 0
        this.still = on || me.who !== 'nobody' ? values.still : 0
        const to = on ? aimPoint(me, 9) : null
        this.aim = to && this.local(to); this.floorDot = null
        if (on && me.pointing) {
          const { at, way } = me.hands[me.pointing], from = this.local(at)
          if (way[1] < -0.06) { const t = from[1] / -way[1], p: Vec3 = [from[0] + way[0] * t, 0, from[2] + way[2] * t]; if (t < 16 && Math.abs(p[0]) < 10.5 && p[2] > -12 && p[2] < 6.2) this.floorDot = p }
          if (this.floorDot) glide(this.dot.at, this.floorDot, dt, this.dot.much < 0.05 ? 0.001 : 0.05)
        }
        this.dot.much = ease(this.dot.much, this.floorDot ? values.point : 0, dt, 0.09)
        this.gather.much = on ? values.gather : 0; if (values.gather > 0.05) glide(this.gather.at, this.local(me.middle), dt, 0.05)
        for (const mark of on ? motion.marks : []) {
          const at = this.local(mark.at)
          if (mark.kind === 'together' && mark.who === 'me') { this.count('gather'); this.onHands('gather', at) }
          if (mark.kind === 'apart') {
            // What had gathered flies out and becomes a picture before them.
            const yaw = me.yaw; this.pictureAt = { at: [at[0] + Math.sin(yaw) * 2.6, clamp(at[1] + 0.35, 1.5, 3.4), at[2] + Math.cos(yaw) * 2.6], size: 0.7 + 0.5 * mark.strength, yaw }
            this.picture = PICTURE_NAMES[this.pictures++ % PICTURE_NAMES.length]!; this.pictureLeft = PICTURE_STANDS; this.count('throw'); this.onHands('throw', at)
          }
          if (mark.kind === 'circle') { const hoop = this.hoops.reduce((a, b) => b.left < a.left ? b : a); hoop.left = HOOP_STANDS; hoop.come = Math.min(hoop.come, 0.3); this.drawn.set(hoop, { at, normal: mark.normal[1] < 0 ? mark.normal.map(v => -v) as Vec3 : [...mark.normal], radius: clamp(mark.radius * 1.5, 0.3, 1.1) }); this.count('hoop'); this.onHands('hoop', at) }
          if (mark.kind === 'dance-step' && Math.abs(at[0]) < TILES.half + 0.6 && at[2] > TILES.from - 0.6 && at[2] < TILES.to + 0.6) this.ripple(at[0], at[2], 0.6 + 0.4 * mark.strength)
        }
        this.imitate(me, on ? Math.max(values.dance, values.sweep) : 0, dt)
      }),
    ]
  }
  leave() { for (const off of this.away) off(); this.away = []; Object.assign(this.values, CLUB_REST); this.picture = null; this.pictureLeft = 0; this.drop = 0; this.aim = this.floorDot = null; this.dot.much = 0; this.gather.much = 0; this.copy.much = 0; this.notes.fill(0); for (const h of this.hoops) { h.left = 0; h.come = 0 } }
  private readonly drawn = new Map<Hoop, { at: Vec3; normal: Vec3; radius: number }>()
  private local(p: readonly number[]): Vec3 { return [p[0]! - this.origin[0], p[1]! - this.origin[1], p[2]! - this.origin[2]] }
  /** Over the booth, for everybody. */
  private form(name: Picture) { this.picture = name; this.pictureLeft = PICTURE_STANDS; this.pictureAt = { at: [0, 4.75, 4.6], size: 1.9, yaw: 0 }; this.count('picture') }
  /** Light that runs out over the floor from where somebody stepped; never so soon after the last that the floor flashes. */
  ripple(x: number, z: number, much: number) {
    if (this.now - this.lastWave < 0.34 || this.danceFloor <= 0) return
    this.lastWave = this.now; const wave = this.waves.reduce((a, b) => b.age > a.age ? b : a); Object.assign(wave, { x, z, age: 0, much: much * this.danceFloor }); this.count('step')
  }
  /** Hands of whoever is there, as the dancers would hold theirs: they face each other, so their right is her left. */
  private imitate(me: BodyMotion, much: number, dt: number) {
    const s = Math.sin(me.yaw), c = Math.cos(me.yaw), arm = FRAME.upper + FRAME.fore, seen = [me.hands.right, me.hands.left]
    let any = false
    seen.forEach((hand, i) => {
      const goal: Vec3 = [i ? 0.1 : -0.1, -0.44, 0.12]
      if (hand.seen) { any = true; const dx = hand.at[0] - me.eyes[0], dy = hand.at[1] - me.eyes[1] + 0.24, dz = hand.at[2] - me.eyes[2], right = dx * c - dz * s, ahead = dx * s + dz * c, x = (i ? right + 0.17 : right - 0.17); goal[0] = -x / 0.6 * arm; goal[1] = dy / 0.6 * arm; goal[2] = ahead / 0.6 * arm; const l = Math.hypot(...goal); if (l > arm) for (let k = 0; k < 3; k++) goal[k]! *= arm / l }
      glide(this.copy.hands[i]!, goal, dt, 0.09)
    })
    const was = this.copy.much; this.copy.much = ease(this.copy.much, any && much > 0.18 ? 1 : 0, dt, any && much > 0.18 ? 0.3 : 0.9); if (was < 0.6 && this.copy.much >= 0.6) this.count('copy')
  }
  /** One of the heads has been touched. */
  boop(i: number) { const head = this.heads[i]!; if (head.spin > 0) return; head.spin = 1; head.wink = 1.6; this.count('boop') }
  wag() { this.wagging = 6; this.count('luck') }

  /** Once a frame, after the rack. `eyes` in the club's own metres. */
  step(deltaMs: number, eyes: Vec3) {
    const dt = clamp(deltaMs, 0, 100) / 1000, slow = dt * this.pace * CLUB_PRESETS[this.preset].speed, { lead } = this
    this.now += dt; this.idle += slow
    this.drop = Math.max(0, this.drop - dt * 0.3); this.pictureLeft = Math.max(0, this.pictureLeft - dt); if (!this.pictureLeft) this.picture = null
    for (const wave of this.waves) wave.age = Math.min(9, wave.age + dt)
    this.wagging = Math.max(0, this.wagging - dt); this.luck = ease(this.luck, 0.5 + 0.5 * Math.sin(this.now * (this.wagging > 0 ? 7 : 1.5)), dt, 0.06)
    if (this.creatures >= 0.05) this.cat.update(dt, this.floorDot, eyes, this.still)
    this.faces(dt, eyes)
    lead.change = Math.min(1, lead.change + dt / 1.1)
    this.dancers.forEach((dancer, i) => {
      dancer.shown = ease(dancer.shown, this.creatures >= (i < 2 ? 0.05 : 0.45) ? 1 : 0, dt, 0.6)
      // They look a little toward whoever is there, and half a beat apart from side to side.
      const to = Math.atan2(eyes[0] - dancer.at[0], eyes[2] - dancer.at[2]), base = Math.PI + clamp(Math.atan2(Math.sin(to - Math.PI), Math.cos(to - Math.PI)), -0.9, 0.9)
      dancer.yaw = turnTo(dancer.yaw, base, dt * 0.9)
      dancer.figure = figure({ beats: this.beats + (i % 2), now: this.idle + i * 2.3, dance: lead.dance, was: lead.was, change: lead.change, much: lead.much, size: 0.4 + 0.6 * this.values.skyline, copy: this.copy.much > 0.01 ? this.copy : undefined })
    })
    this.rings(dt); this.swarm(dt); this.light(dt)
  }
  private idle = 0
  private faces(dt: number, eyes: Vec3) {
    this.heads.forEach((head, i) => {
      const home = HEADS[i]!, v = this.values.holoCats * CLUB_PRESETS[this.preset].power, look = this.floorDot ?? (this.aim && this.dot.much < 0.05 ? this.aim : null) ?? eyes
      head.at[1] = home[1] + 0.16 * Math.sin(this.idle * 1.3 + i * 2) + 0.42 * v; head.at[0] = home[0] + 0.1 * Math.sin(this.idle * 0.7 + i)
      const dx = look[0] - head.at[0], dy = look[1] - head.at[1], dz = look[2] - head.at[2], quick = this.floorDot ? 0.12 : 0.5
      head.yaw += Math.atan2(Math.sin(Math.atan2(dx, dz) - head.yaw), Math.cos(Math.atan2(dx, dz) - head.yaw)) * (1 - Math.exp(-dt / quick)); head.pitch = ease(head.pitch, Math.atan2(-dy, Math.hypot(dx, dz)), dt, quick)
      this.blink[i]! -= dt; if (this.blink[i]! < -0.16) this.blink[i] = 2.2 + 3.7 * Math.abs(Math.sin(this.now * 7.7 + i))
      head.spin = Math.max(0, head.spin - dt / 0.9); head.wink = Math.max(0, head.wink - dt)
      head.open = this.blink[i]! < 0 ? 0.08 : 1
    })
  }
  private rings(dt: number) {
    this.hoops.forEach((hoop, i) => {
      hoop.left = Math.max(0, hoop.left - dt); hoop.come = ease(hoop.come, hoop.left > 0 ? 1 : 0, dt, hoop.left > 0 ? 0.35 : 0.8)
      const goal = this.drawn.get(hoop), k = hoop.come, sway = 0.2 * Math.sin(this.idle * 1.7 + i * 0.63), rest: Vec3 = [0, 4.6 + i * 0.6 + 0.3 * this.values.rings, 2.2], up: Vec3 = [Math.sin(sway), Math.cos(sway), 0.12 * i], r = (1.15 + i * 0.6) * (0.92 + 0.2 * this.values.rings)
      for (let c = 0; c < 3; c++) { hoop.at[c] = rest[c]! + ((goal?.at[c] ?? rest[c]!) - rest[c]!) * k; hoop.normal[c] = up[c]! + ((goal?.normal[c] ?? up[c]!) - up[c]!) * k }
      hoop.radius = r + ((goal?.radius ?? r) - r) * k
    })
  }
  /** How many pixels there are now. */
  get many() { return Math.round(CLUB_PRESETS[this.preset].swarm * (0.35 + 0.65 * this.particles) * (this.soft ? 0.5 : 1)) }
  private swarm(dt: number) {
    const { pixels, goals, many } = this, t = this.idle, hands = this.gather.much, picture = this.picture && places(this.picture, many), { at, size, yaw } = this.pictureAt, follow = this.aim && !hands ? (this.floorDot ?? this.aim) : null, v = this.values.flock
    for (let i = 0; i < PIXELS; i++) {
      const o = i * 3, p = i * 4, u = (i * 0.618034) % 1, w = (i * 0.754878 + 0.31) % 1; let quick = 0.35 + 0.35 * u, lit = 0.62 + 0.38 * v
      if (hands > 0.05) { const a = i * 2.399 + this.now * (2.2 + 2 * w), r = (0.55 - 0.38 * hands) * (0.35 + 0.65 * w) + 0.05, e = (u - 0.5) * 0.34; goals[o] = this.gather.at[0] + Math.sin(a) * r; goals[o + 1] = this.gather.at[1] + e; goals[o + 2] = this.gather.at[2] + Math.cos(a) * r; quick = 0.1 + 0.16 * u; lit = 1 }
      else if (picture && i < many) { const q = stand(picture[i]!, at, size * (1 + 0.035 * this.beat), yaw), out = smooth(0, 0.8, this.pictureLeft); goals[o] = q[0]; goals[o + 1] = q[1]; goals[o + 2] = q[2]; quick = 0.16 + 0.22 * u; lit = 0.6 + 0.4 * out }
      else if (follow) { const a = i * 2.399 + this.now * (1 + w), r = 0.12 + 0.85 * u; goals[o] = follow[0] + Math.sin(a) * r; goals[o + 1] = Math.max(0.12, follow[1] + 0.3 + (w - 0.5) * 1.3 * u); goals[o + 2] = follow[2] + Math.cos(a) * r; quick = 0.2 + 0.7 * u; lit = 0.9 }
      else { const a = i / Math.max(1, many) * TAU + t * 0.1, wave = Math.sin(a * 3 + t * 1.1); goals[o] = Math.cos(a) * (5.1 + 0.35 * wave); goals[o + 1] = 4.15 + 0.35 * wave + 1.1 * v + 0.3 * Math.sin(i * 1.7); goals[o + 2] = 1.2 + Math.sin(a) * (4.4 + 0.3 * wave); quick = 0.5 + 0.5 * u }
      const k = 1 - Math.exp(-dt / quick); for (let c = 0; c < 3; c++) pixels[p + c]! += (goals[o + c]! - pixels[p + c]!) * k
      pixels[p + 3] = ease(pixels[p + 3]!, i < many ? lit : 0, dt, 0.25)
    }
  }
  private light(dt: number) {
    const { beams, pattern, drop, aim } = this, t = this.idle, v = this.values.lasers, power = CLUB_PRESETS[this.preset].power, point = aim && this.dot.much < 0.05
    beams.forEach((beam, i) => {
      const side = i % 2 ? 1 : -1, pair = i >> 1, slow = Math.sin(t * 0.5 + pair * 1.3); let to: Vec3
      if (point) to = aim
      else if (this.floorDot) to = this.floorDot
      else if (drop > 0.02) {
        // Four figures, one for each drop in turn: a star, a tunnel, a fan and a lattice, each slowly turning.
        const a = i / BEAMS * TAU + t * 0.9, wide = 5.5
        to = [[Math.sin(a) * wide, 0.1, Math.cos(a) * wide - 1], [Math.sin(a) * 2.4, 3 + Math.cos(a) * 2.4, -9], [side * (1.4 + pair * 2.3 + 0.8 * Math.sin(t)), 0.1, -8 + pair * 2], [-side * (6 - pair * 2.2), 0.1, -4 + pair * 2.6 + Math.sin(t)]][pattern % 4] as Vec3
      } else to = [side * (2.8 + pair * 1.8 + slow * 1.6), pair === 3 ? 4.6 : 6.2 + 1.3 * slow, -8.5 + pair * 2.6]
      glide(beam.to, to, dt, point || this.floorDot ? 0.16 : 0.45)
      beam.lit = ease(beam.lit, Math.max(0.1 + 0.55 * v * power, drop > 0.02 ? 0.35 + 0.45 * power : 0, point ? 0.8 : this.floorDot ? 0.3 : 0) * (this.soft ? 0.6 : 1), dt, 0.3)
    })
  }
  /** Colours of the twelve notes here, as one row. */
  tones(): number[] { return Array.from({ length: 12 }, (_, n) => noteColor(n, this.color.palette, 0.55)).flat() }
}
