// What is wrong with the place (owner direction 2026-12-23: "there are sounds, and
// shadows, and things just out of sight. Things should disappear sometimes when you
// look away. Scarecrows might change direction, or follow you as you move."): one
// rule, that nothing is ever caught at it. Whatever moves here moves while it is
// not being looked at. Pure, and tested; the client draws it.
import type { Part, Vec3 } from './cast.ts'
import { lose } from './cast.ts'

const SACK = '#a8946c', STRAW = '#b09a5c', POLE = '#4a3c38', INKY = '#17121a'
/** People made them, to frighten animals. Animals make them now, and there is only one thing they were ever afraid of. */
export type Dummy = 'clerk' | 'builder' | 'driver' | 'mourner'
export const DUMMIES: readonly Dummy[] = ['clerk', 'builder', 'driver', 'mourner']
export function scarecrow(kind: Dummy): Part[] {
  const parts: Part[] = [], put = (shape: Part['shape'], at: Vec3, size: Vec3, color: string, look: Part['look'] = 'cloth', more: Partial<Part> = {}) => { parts.push({ shape, at, size, color, look, seed: parts.length * 7 % 97, ...more }) }
  const stick = (a: Vec3, b: Vec3, wide: number, end: number, color: string, look: Part['look'] = 'cloth') => { const d: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], long = Math.hypot(...d); put('tube', [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - long / 2, (a[2] + b[2]) / 2], [wide, long * 1.03, wide], color, look, { yaw: Math.atan2(d[0], d[2]), tip: Math.acos(d[1] / long), top: Math.max(0.03, end / wide) }) }
  const coat = { clerk: '#3b3840', builder: '#4c4038', driver: '#363c46', mourner: '#262029' }[kind]
  put('tube', [0, 0, 0], [0.11, 2.5, 0.11], POLE, 'plank'); put('box', [0, 1.93, -0.03], [1.9, 0.09, 0.09], POLE, 'plank', { roll: 0.05 })
  // A coat with nobody in it, longer at the back, and in ribbons at the hem.
  put('tube', [0, 1.05, 0], [0.62, 0.98, 0.4], coat, 'cloth', { top: 0.82 }); const long = kind === 'mourner' ? 0.95 : 0.55
  for (let i = 0; i < 11; i++) { const a = i / 11 * Math.PI * 2, x = Math.sin(a) * 0.27, z = Math.cos(a) * 0.17, l = long * (0.55 + 0.6 * lose(i * 3.3 + coat.length)); stick([x, 1.12, z], [x * 1.35 + (lose(i) - 0.5) * 0.1, 1.1 - l, z * 1.5], 0.19, 0.05, coat) }
  for (const s of [-1, 1]) {
    stick([s * 0.2, 1.93, 0], [s * 0.66, 1.88 + s * 0.02, 0.02], 0.27, 0.21, coat); stick([s * 0.64, 1.88 + s * 0.02, 0.02], [s * 0.9, 1.72 + s * 0.05, 0.09], 0.23, 0.2, coat); for (let i = 0; i < 3; i++) stick([s * (0.45 + i * 0.16), 1.83, 0], [s * (0.46 + i * 0.17), 1.5 - lose(i + s) * 0.18, 0], 0.13, 0.02, coat)
    // Fingers. Too many of them.
    for (let i = 0; i < 6; i++) { const a = (i - 2.5) * 0.3; stick([s * 0.88, 1.71 + s * 0.05, 0.09], [s * (0.98 + 0.12 * Math.cos(a)), 1.45 + s * 0.05 + 0.06 * Math.abs(i - 2.5), 0.1 + Math.sin(a) * 0.2], 0.035, 0.01, STRAW, 'plain') }
  }
  // A sack for a head, tied off, with a face drawn by somebody who had seen one once.
  put('ball', [0.02, 2.02, 0.02], [0.4, 0.5, 0.4], SACK, 'cloth', { roll: 0.2 }); put('ring', [0, 1.99, 0], [0.2, 0.05, 0.2], '#6a5638', 'cloth'); for (let i = 0; i < 7; i++) stick([0, 2.02, 0], [Math.sin(i * 0.9) * 0.2, 1.86, Math.cos(i * 0.9) * 0.18], 0.05, 0.01, STRAW, 'plain')
  for (const s of [-1, 1]) { put('tube', [s * 0.085 - 0.03, 2.27 + s * 0.02, 0.185], [0.1, 0.035, 0.1], INKY, 'plain', { tip: Math.PI / 2 }); put('box', [s * 0.085 - 0.03, 2.285 + s * 0.02, 0.21], [0.02, 0.012, 0.02], '#d8ccb0') }
  put('box', [-0.02, 2.13, 0.2], [0.23, 0.014, 0.02], INKY, 'plain', { roll: 0.14 }); for (let i = 0; i < 6; i++) put('box', [-0.12 + i * 0.042, 2.108 + i * 0.006, 0.202], [0.011, 0.055, 0.02], INKY, 'plain', { roll: 0.14 })
  if (kind === 'clerk') { put('box', [0, 1.5, 0.19], [0.09, 0.46, 0.03], '#8a2c26', 'cloth', { tip: -0.1 }); put('tube', [0, 2.43, 0.01], [0.56, 0.03, 0.56], '#2a2430'); put('tube', [0, 2.45, 0.01], [0.36, 0.26, 0.36], '#2a2430', 'cloth', { top: 0.86 }) }
  if (kind === 'builder') { for (const s of [-1, 1]) { put('box', [s * 0.13, 1.2, 0.2], [0.1, 0.8, 0.03], '#c9d23e', 'cloth', { tip: -0.09 }); put('box', [s * 0.13, 1.2, -0.2], [0.1, 0.8, 0.03], '#c9d23e', 'cloth', { tip: 0.09 }) } put('box', [0, 1.32, 0.212], [0.5, 0.1, 0.02], '#c8c4b8', 'cloth', { tip: -0.09 }); put('ball', [0.02, 2.24, 0], [0.5, 0.42, 0.52], '#d8a42c', 'plain', { roll: 0.16 }); put('box', [0.0, 2.41, 0.24], [0.36, 0.03, 0.2], '#d8a42c', 'plain', { roll: 0.16 }) }
  if (kind === 'driver') { put('ball', [0.02, 2.26, 0], [0.44, 0.34, 0.44], '#8a2c26'); put('box', [0, 2.38, 0.25], [0.3, 0.03, 0.26], '#8a2c26', 'cloth', { tip: 0.15 }); put('ring', [0, 1.2, 0.27], [0.44, 0.045, 0.44], INKY, 'plain', { tip: 1.2 }) }
  if (kind === 'mourner') { put('tube', [0, 2.4, 0], [0.86, 0.03, 0.86], '#1c1720'); put('tube', [0, 2.42, 0], [0.4, 0.2, 0.4], '#1c1720', 'cloth', { top: 0.7 }); for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 2.6; stick([Math.sin(a) * 0.38, 2.41, Math.cos(a) * 0.38], [Math.sin(a) * 0.4, 1.98, Math.cos(a) * 0.4], 0.14, 0.12, '#2c2632') } }
  return parts
}
/** Where they stand when somebody arrives. */
export const SCARECROWS: readonly { kind: Dummy; at: Vec3; yaw: number }[] = [
  { kind: 'clerk', at: [-5.2, 0, -37.6], yaw: 2.6 }, { kind: 'builder', at: [6.6, 0, -30.4], yaw: 3.6 }, { kind: 'mourner', at: [-5.2, 0, -25.6], yaw: 1.2 }, { kind: 'driver', at: [10.8, 0, -42.8], yaw: 4.4 },
  { kind: 'mourner', at: [12.6, 0, -30.2], yaw: 2.8 }, { kind: 'clerk', at: [-13, 0, -29.5], yaw: 0.6 }, { kind: 'builder', at: [-33, 0, -14.4], yaw: 2 }, { kind: 'driver', at: [-36, 0, 12.4], yaw: 1.4 },
]

/** Somewhere a shape can stand, a long way from any lamp. `y` for the ones on roofs. */
export const LURKS: readonly Vec3[] = [
  [-20.4, 0, -13.6], [-19.6, 0, 3], [-20, 0, 15.2], [-19.4, 0, 28], [18.4, 0, 14.6], [21, 0, -12.6], [-14.6, 0, -36.6], [14.5, 0, -34.5], [10.5, 0, -25.4], [-10, 0, -24.8], [0, 0, 36.4], [-6.4, 0, 43], [6.8, 0, 51], [-30, 0, -46], [24, 0, -49], [-37.4, 0, 9],
  [-1.8, 8.5, 16.2], [3, 8.5, 16.2], [18.4, 0, 24.6], [-24, 0, -28.6],
]
export type Sight = { eyes: Vec3; /** Which way they look, a stride long. */ gaze: Vec3; /** Half of how wide they see, as a cosine. */ wide: number }
/** What the client is told to be heard, and where. */
export type Noise = { kind: 'rustle' | 'step' | 'whisper' | 'creak' | 'caw' | 'breath' | 'knock' | 'sting'; at: Vec3 }
export type Crow = { kind: Dummy; at: Vec3; yaw: number; home: Vec3; unseen: number; moved: number }
export type Shape = { at: Vec3; yaw: number; /** Nought is nobody, one is somebody. */ here: number; seen: number; going: boolean }
/** A pane somebody could stand behind: the middle of its foot, the way it looks, and how large it is. */
export type Pane = { at: Vec3; yaw: number; width: number; height: number }
export type Watcher = { pane: number; who: number; seen: number; on: boolean }
type Ground = { free(x: number, z: number): boolean; /** Whether there is nothing between the two. */ clear(a: Vec3, b: Vec3): boolean; tall(x: number, z: number): number; quiet(x: number, z: number): boolean }

/** How near a scarecrow ever comes, and how many may be near at once. */
export const CLOSEST = 4.6, NEAR = 9, MOST_NEAR = 2
const toward = (a: Vec3, b: Vec3) => Math.atan2(b[0] - a[0], b[2] - a[2])
const flat = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[2] - b[2])

export class Haunts {
  readonly crows: Crow[] = SCARECROWS.map(({ kind, at, yaw }) => ({ kind, at: [...at], yaw, home: [...at], unseen: 0, moved: 0 }))
  readonly shapes: Shape[] = [0, 1].map(() => ({ at: [0, 0, 0], yaw: 0, here: 0, seen: 0, going: false }))
  readonly watchers: Watcher[] = [0, 1, 2].map(() => ({ pane: -1, who: 0, seen: 0, on: false }))
  /** What goes through the grain: x, z, how wide, and how long it still runs. */
  readonly run = { at: [0, 0] as [number, number], way: [0, 0] as [number, number], wide: 0, left: 0 }
  /** A shadow that crosses the road with nothing to throw it. */
  readonly shadow = { at: [0, 0, 0] as Vec3, yaw: 0, way: [0, 0] as [number, number], left: 0, dark: 0 }
  private readonly random: () => number
  private readonly ground: Ground
  private readonly panes: readonly Pane[]
  private noises: Noise[] = []
  private clock = 0
  private next = { step: 9, shape: 6, watcher: 4, run: 10, shadow: 17, sound: 5, pace: 0 }
  private behind = 0
  private paces = 0
  private was: Vec3 | null = null
  constructor(ground: Ground, panes: readonly Pane[], random: () => number = Math.random) { this.ground = ground; this.panes = panes; this.random = random }

  /** Whether it could be seen from there: in front of them, and nothing between. */
  sees({ eyes, gaze, wide }: Sight, at: Vec3, slack = 0): boolean {
    const d: Vec3 = [at[0] - eyes[0], at[1] + 1.4 - eyes[1], at[2] - eyes[2]], far = Math.hypot(...d) || 1
    // Right beside them counts as seen, whichever way they look.
    if (far < 2.2) return true
    return (d[0] * gaze[0] + d[1] * gaze[1] + d[2] * gaze[2]) / far > wide - slack - 0.9 / far && this.open(eyes, at)
  }
  /** Past either shoulder, or over its head: a sleeve round a corner is seen too. */
  private open(eyes: Vec3, at: Vec3) {
    const far = flat(eyes, at) || 1, x = (at[2] - eyes[2]) / far, z = -(at[0] - eyes[0]) / far
    return [0, 1.1, -1.1].some(k => this.ground.clear(eyes, [at[0] + x * k, at[1] + 1.7, at[2] + z * k]))
  }
  private between(a: number, b: number) { return a + (b - a) * this.random() }
  private say(kind: Noise['kind'], at: Vec3) { this.noises.push({ kind, at }) }

  update(dt: number, sight: Sight): readonly Noise[] {
    this.noises = []; this.clock += dt
    const { eyes } = sight, calm = this.ground.quiet(eyes[0], eyes[2])
    this.turnCrows(dt, sight, calm); this.stand(dt, sight, calm); this.look(dt, sight, calm); this.rush(dt, sight, calm); this.cross(dt, sight, calm); this.follow(dt, sight, calm)
    if (this.clock > this.next.sound) { this.next.sound = this.clock + this.between(7, 16); if (!calm) { const a = this.random() * 6.283, r = this.between(8, 22), at: Vec3 = [eyes[0] + Math.sin(a) * r, this.between(1, 6), eyes[2] + Math.cos(a) * r]; this.say((['creak', 'caw', 'whisper', 'knock', 'creak'] as const)[Math.floor(this.random() * 5)]!, at) } }
    this.was = [...eyes]
    return this.noises
  }

  /** While nobody looks they turn to whoever is there; and now and then one of them is somewhere else. */
  private turnCrows(dt: number, sight: Sight, calm: boolean) {
    const { eyes } = sight
    for (const crow of this.crows) {
      if (this.sees(sight, crow.at, 0.06)) { crow.unseen = 0; continue }
      crow.unseen += dt; const far = flat(crow.at, eyes)
      if (crow.unseen > 0.5 && far < 42) crow.yaw = toward(crow.at, eyes)
      if (far > 55 && crow.unseen > 6 && flat(crow.at, crow.home) > 0.1 && !this.sees(sight, crow.home, 0.06)) { crow.at = [...crow.home]; crow.yaw = toward(crow.at, eyes) }
    }
    if (calm || this.clock < this.next.step) return
    // The nearest one that has been out of sight for long enough.
    const crow = this.crows.filter(c => c.unseen > 2.5 && this.clock - c.moved > 7 && flat(c.at, eyes) < 34).sort((a, b) => flat(a.at, eyes) - flat(b.at, eyes))[0]
    if (!crow) return
    this.next.step = this.clock + this.between(5, 13)
    const near = this.crows.filter(c => c !== crow && flat(c.at, eyes) < NEAR).length, far = flat(crow.at, eyes), least = near >= MOST_NEAR ? NEAR + 0.5 : CLOSEST
    for (let i = 0; i < 9; i++) {
      const reach = Math.max(least, far - this.between(3, 9)), a = toward(eyes, crow.at) + (this.random() - 0.5) * (0.4 + i * 0.22), at: Vec3 = [eyes[0] + Math.sin(a) * reach, 0, eyes[2] + Math.cos(a) * reach]
      if (!this.ground.free(at[0], at[2]) || this.ground.quiet(at[0], at[2]) || this.sees(sight, at, 0.12) || this.crows.some(c => c !== crow && flat(c.at, at) < 1.6)) continue
      crow.at = at; crow.yaw = toward(at, eyes); crow.moved = this.clock; if (this.random() < 0.6) this.say('rustle', at)
      return
    }
  }
  /** Somebody stands there. Look away, and nobody does. */
  private stand(dt: number, sight: Sight, calm: boolean) {
    const { eyes, gaze } = sight
    for (const shape of this.shapes) if (shape.here > 0) {
      const seen = this.sees(sight, shape.at), far = flat(shape.at, eyes), d: Vec3 = [shape.at[0] - eyes[0], shape.at[1] + 1.4 - eyes[1], shape.at[2] - eyes[2]]
      if (seen && (d[0] * gaze[0] + d[1] * gaze[1] + d[2] * gaze[2]) / Math.hypot(...d) > 0.94) { if (!shape.seen) this.say('sting', shape.at); shape.seen += dt }
      // Gone while they look elsewhere; and into the fog, if somebody will not look elsewhere and walks up to it.
      if (!seen && (shape.seen > 0.4 || far > 60 || calm)) shape.here = 0
      if (far < 9.5) shape.going = true
      if (shape.going) shape.here = Math.max(0, shape.here - dt * 2.4)
      if (shape.here <= 0) { shape.here = 0; shape.going = false }
    }
    if (calm || this.clock < this.next.shape) return
    this.next.shape = this.clock + this.between(6, 15)
    const shape = this.shapes.find(s => s.here === 0), spots = LURKS.filter(at => { const far = flat(at, eyes); return far > 13 && far < 46 && !this.sees(sight, at, 0.1) && this.open(eyes, at) && !this.shapes.some(s => s.here > 0 && flat(s.at, at) < 3) })
    if (!shape || !spots.length) return
    shape.at = [...spots[Math.floor(this.random() * spots.length)]!]; shape.yaw = toward(shape.at, eyes); shape.here = 1; shape.seen = 0; shape.going = false
  }
  /** Somebody at a window, until the second look. */
  private look(dt: number, sight: Sight, calm: boolean) {
    for (const one of this.watchers) if (one.on) {
      const { at } = this.panes[one.pane]!
      if (this.sees(sight, [at[0], at[1] - 0.8, at[2]])) one.seen += dt; else if (one.seen > 0.5 || flat(at, sight.eyes) > 40) one.on = false
    }
    if (calm || this.clock < this.next.watcher || !this.panes.length) return
    this.next.watcher = this.clock + this.between(3, 8)
    const one = this.watchers.find(w => !w.on), list = this.panes.map((pane, i) => ({ pane, i })).filter(({ pane: { at, yaw }, i }) => { const dx = sight.eyes[0] - at[0], dz = sight.eyes[2] - at[2]; return Math.hypot(dx, dz) < 30 && dx * Math.sin(yaw) + dz * Math.cos(yaw) > 1.5 && !this.watchers.some(w => w.on && w.pane === i) && !this.sees(sight, [at[0], at[1] - 0.8, at[2]], 0.1) })
    if (!one || !list.length) return
    one.pane = list[Math.floor(this.random() * list.length)]!.i; one.who = Math.floor(this.random() * 6); one.seen = 0; one.on = true
  }
  /** Something goes through the grain, low and fast. It is never seen, only the grain is. */
  private rush(dt: number, { eyes }: Sight, calm: boolean) {
    const { run, ground } = this
    if (run.left > 0) {
      run.left -= dt; run.at[0] += run.way[0] * dt; run.at[1] += run.way[1] * dt; run.wide = 1.5 * Math.min(1, run.left * 2)
      if (!ground.tall(run.at[0], run.at[1]) || Math.hypot(run.at[0] - eyes[0], run.at[1] - eyes[2]) < 2.6) run.left = Math.min(run.left, 0.25)
      if (run.left <= 0) { run.left = 0; run.wide = 0 }
      return
    }
    if (calm || this.clock < this.next.run) return
    this.next.run = this.clock + this.between(3, 6)
    for (let i = 0; i < 12; i++) {
      const a = this.random() * 6.283, r = this.between(7, 17), x = eyes[0] + Math.sin(a) * r, z = eyes[2] + Math.cos(a) * r
      if (!ground.tall(x, z)) continue
      // Past them, not at them.
      const b = Math.atan2(eyes[0] - x, eyes[2] - z) + (this.random() < 0.5 ? 1 : -1) * this.between(0.5, 1.2), fast = this.between(4.2, 6.5)
      run.at = [x, z]; run.way = [Math.sin(b) * fast, Math.cos(b) * fast]; run.left = this.between(1.8, 3.6); this.next.run = this.clock + this.between(16, 38); this.say('rustle', [x, 0.8, z])
      return
    }
  }
  private cross(dt: number, { eyes, gaze }: Sight, calm: boolean) {
    const { shadow } = this
    if (shadow.left > 0) { shadow.left -= dt; shadow.at[0] += shadow.way[0] * dt; shadow.at[2] += shadow.way[1] * dt; shadow.dark = Math.min(1, shadow.left * 1.6, shadow.dark + dt * 1.6); if (shadow.left <= 0) shadow.dark = shadow.left = 0; return }
    if (calm || this.clock < this.next.shadow) return
    this.next.shadow = this.clock + this.between(20, 45)
    const long = Math.hypot(gaze[0], gaze[2]) || 1, far = this.between(8, 14), side = this.random() < 0.5 ? 1 : -1, x = eyes[0] + gaze[0] / long * far, z = eyes[2] + gaze[2] / long * far, cx = gaze[2] / long * side, cz = -gaze[0] / long * side
    if (![-4, 0, 4].every(k => this.ground.free(x + cx * k, z + cz * k))) { this.next.shadow = this.clock + 3; return }
    // Long, and lying toward whoever sees it, as everything does here that stands before the moon.
    shadow.at = [x - cx * 5.5, 0, z - cz * 5.5]; shadow.way = [cx * 2.6, cz * 2.6]; shadow.yaw = Math.PI; shadow.left = 4.2; shadow.dark = 0.001
  }
  /** Steps behind whoever walks. They stop when they are listened to with the eyes. */
  private follow(dt: number, { eyes, gaze }: Sight, calm: boolean) {
    const { was } = this, dx = was ? eyes[0] - was[0] : 0, dz = was ? eyes[2] - was[2] : 0, moved = Math.hypot(dx, dz), ahead = moved > 1e-4 ? (dx * gaze[0] + dz * gaze[2]) / moved : 0
    if (calm || moved > 1.5 || ahead < 0.3 && moved > 1e-3) { this.behind = 0; this.paces = 0; return }
    if (moved > 0.4 * dt) this.behind += dt; else this.behind = Math.max(0, this.behind - dt * 0.7)
    if (this.behind < 7 || this.clock < this.next.pace) return
    this.next.pace = this.clock + 0.58; this.paces++
    const a = Math.atan2(-gaze[0], -gaze[2]) + 0.3; this.say('step', [eyes[0] + Math.sin(a) * 5, 0, eyes[2] + Math.cos(a) * 5])
    // One more than there should have been, close by, and then not for a long while.
    if (this.paces > 9 && this.random() < 0.3) { this.say('breath', [eyes[0] + Math.sin(a) * 1.4, 1.6, eyes[2] + Math.cos(a) * 1.4]); this.behind = -this.between(18, 40); this.paces = 0 }
  }
}
