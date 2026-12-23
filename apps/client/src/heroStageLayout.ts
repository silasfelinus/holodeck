// The hero theatre on the Band Stage: a small gilded playhouse on the left
// wall, its runway coming out of the curtain toward the player, and the
// triangle, the cowbell or the spoons' knee and hand within reach. Hero-local metres: x to the
// player's right, y up, z ahead (toward the wall), from where they stand.
// Pure data with the hit tests, unit tested.
import { BUILDS } from '../../../packages/hero/nam/stakes.ts'
import type { Build } from '../../../packages/hero/nam/stakes.ts'
type Vec3 = [number, number, number]

/** Where the player stands, stage-local, and the turn that faces the wall. */
export const HERO_SPOT = { at: [-2.95, 0, 2.3] as Vec3, yaw: -Math.PI / 2 }
export function heroPoint([x, y, z]: Vec3): Vec3 {
  return [HERO_SPOT.at[0] - z, y, HERO_SPOT.at[2] + x]
}

/** The runway: from the curtain down to the strike line, just past the instrument. */
export const HERO_RUNWAY = { near: [0, 0.8, 0.86] as Vec3, far: [0, 1.02, 3.42] as Vec3, laneWidth: 0.3 }
export const heroLaneX = (lane: number) => (lane - 1) * HERO_RUNWAY.laneWidth
/** A place on the runway: 0 at the strike line, 1 at the curtain. */
export function runwayPoint(lane: number, along: number): Vec3 {
  const { near, far } = HERO_RUNWAY
  return [heroLaneX(lane), near[1] + (far[1] - near[1]) * along, near[2] + (far[2] - near[2]) * along]
}

/** The triangle's three bars in lane order: left side, base, right side. */
export const TRIANGLE_AT: Vec3 = [0, 1.18, 0.5]
const HALF = 0.21, TOP = 0.23, FOOT = -0.13
export const TRIANGLE_BARS: readonly (readonly [Vec3, Vec3])[] = [
  [[0, TOP, 0], [-HALF, FOOT, 0]],
  [[-HALF, FOOT, 0], [HALF, FOOT, 0]],
  [[HALF, FOOT, 0], [0, TOP, 0]],
]
/** How near a controller's tip must pass to ring a bar: its tube and the beater. */
export const TRIANGLE_REACH = 0.04

/** The cowbell on its post, low enough to see the strike line over it, mouth to the right: heel, body, mouth by where it is struck. */
export const COWBELL_AT: Vec3 = [0, 0.96, 0.42]
export const COWBELL_SIZE: Vec3 = [0.42, 0.2, 0.18]

/**
 * What spoons are played on: a brass knee, and an open brass hand a short
 * swing above it, palm down, its fingers spread ahead. Bouncing between them
 * takes about ten centimetres of the wrist; a sweep sideways rakes the
 * fingers. Either hand can hold the spoons.
 */
export const SPOONS_AT: Vec3 = [0, 0.92, 0.4]
export const SPOON_KNEE = { at: [0, -0.15, -0.02] as Vec3, radius: 0.09 }
export const SPOON_PALM = { at: [0, 0.1, 0.02] as Vec3, radius: 0.075, thick: 0.045 }
/** Root and tip of each finger, across the hand. They are straight ahead, so a sweep meets them one by one. */
export const SPOON_FINGERS: readonly (readonly [Vec3, Vec3])[] = [-0.066, -0.022, 0.022, 0.066].map((x, i) => {
  const [, y, z] = SPOON_PALM.at, long = [0.15, 0.175, 0.17, 0.135][i]!
  return [[x, y, z + 0.05], [x, y + 0.012, z + 0.05 + long]] as const
})

/** The touch desk at the player's right hand. */
export const HERO_DESK = { at: [0.82, 1.06, 0.42] as Vec3, width: 0.62, height: 0.56, tilt: 0.75, turn: 0.55, pixels: [620, 560] as [number, number] }
/** An easel beside the player: the show's bill before Nam Edition, the morning paper after it. */
export const HERO_EASEL = { at: [-1.08, 1.2, 0.98] as Vec3, width: 0.46, height: 0.69, pixels: [512, 768] as [number, number] }
export const HERO_THEATRE = { z: 3.5, base: 0.98, width: 2.1, height: 1.3 }
export const HERO_BOARD = { at: [0, 2.86, 3.82] as Vec3, width: 2.4, height: 0.5 }

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const clamp = (value: number) => Math.min(1, Math.max(0, value))

/** Shortest distance between two line segments. */
export function segmentDistance(p: Vec3, q: Vec3, a: Vec3, b: Vec3): number {
  const d1 = sub(q, p), d2 = sub(b, a), r = sub(p, a)
  const l1 = dot(d1, d1), l2 = dot(d2, d2), f = dot(d2, r)
  let s = 0, t = 0
  if (l1 < 1e-12) t = l2 < 1e-12 ? 0 : clamp(f / l2)
  else {
    const c = dot(d1, r)
    if (l2 < 1e-12) s = clamp(-c / l1)
    else {
      const k = dot(d1, d2), flat = l1 * l2 - k * k
      s = flat > 1e-12 ? clamp((k * f - c * l2) / flat) : 0
      t = (k * s + f) / l2
      if (t < 0) { t = 0; s = clamp(-c / l1) }
      else if (t > 1) { t = 1; s = clamp((k - c) / l1) }
    }
  }
  const x = r[0] + d1[0] * s - d2[0] * t, y = r[1] + d1[1] * s - d2[1] * t, z = r[2] + d1[2] * s - d2[2] * t
  return Math.hypot(x, y, z)
}

/**
 * The bar a tip rang on its way from one point to the next, or undefined. A
 * fast hand crosses the tube between two frames, so the whole move counts; a
 * tip already resting on a bar does not ring it again.
 */
export function triangleStrike(from: Vec3, to: Vec3): number | undefined {
  const a = sub(from, TRIANGLE_AT), b = sub(to, TRIANGLE_AT)
  let best: number | undefined
  let nearest = TRIANGLE_REACH
  TRIANGLE_BARS.forEach(([start, end], lane) => {
    if (segmentDistance(a, a, start, end) <= TRIANGLE_REACH) return
    const distance = segmentDistance(a, b, start, end)
    if (distance <= nearest) { nearest = distance; best = lane }
  })
  return best
}

const inBell = (at: Vec3) => at.every((value, i) => Math.abs(value) <= COWBELL_SIZE[i]! / 2 + 0.015)
export const cowbellLane = (x: number) => x < -COWBELL_SIZE[0] / 6 ? 0 : x > COWBELL_SIZE[0] / 6 ? 2 : 1
/** The part of the cowbell a tip struck on its way in, or undefined. */
export function cowbellStrike(from: Vec3, to: Vec3): number | undefined {
  const a = sub(from, COWBELL_AT), b = sub(to, COWBELL_AT)
  if (inBell(a)) return undefined
  for (let i = 1; i <= 8; i++) {
    const at = a.map((value, k) => value + (b[k]! - value) * i / 8) as Vec3
    if (inBell(at)) return cowbellLane(at[0])
  }
  return undefined
}

/** The bar nearest a point, for a trigger pulled at the instrument. */
export function nearestBar(point: Vec3): number {
  const at = sub(point, TRIANGLE_AT)
  const away = TRIANGLE_BARS.map(([start, end]) => segmentDistance(at, at, start, end))
  return away.indexOf(Math.min(...away))
}

/** The part nearest a point, for a trigger pulled at the knee or the hand. */
export function nearestSpoonPart(point: Vec3): number {
  const at = sub(point, SPOONS_AT)
  const away = [
    Math.hypot(...sub(at, SPOON_KNEE.at)) - SPOON_KNEE.radius,
    Math.min(...SPOON_FINGERS.map(([a, b]) => segmentDistance(at, at, a, b))),
    Math.hypot(...sub(at, SPOON_PALM.at)) - SPOON_PALM.radius * 0.6,
  ]
  return away.indexOf(Math.min(...away))
}

export type HeroKind = 'triangle' | 'cowbell' | 'spoons'
export const HERO_KINDS: readonly HeroKind[] = ['triangle', 'cowbell', 'spoons']

export type DeskButton = { id: string; label: string; x: number; y: number; w: number; h: number; active?: boolean; go?: boolean; disabled?: boolean }
export type DeskView = {
  instrument: HeroKind
  songs: readonly { id: string; title: string }[]
  song: string
  level: 'easy' | 'medium' | 'hard'
  speed: number
  nudge: number
  playing: boolean
  /** The track open in Music, if there is one, and how reading it goes. */
  copy: { title: string; state: 'none' | 'ready' | 'working' | 'done' | 'failed' }
  /** Nam Edition only: soft fades in place of hard cuts and flashes. */
  gentle?: boolean
  /** Nam Edition: whether an act can stop, how far the effects build, and whether the player's own room counts. */
  falls?: boolean
  build?: Build
  room?: boolean
  /** An act has stopped, and the player may go again. */
  stopped?: boolean
}
/** Triangle Hero: Nam Edition, on the desk among the songs. */
export const NIGHT_SONG = 'nam-edition'

export function deskButtons(view: DeskView): DeskButton[] {
  const [W, H] = HERO_DESK.pixels
  if (view.playing) return [
    { id: 'grandeur', label: view.stopped ? 'Go again, and never stop' : view.song === NIGHT_SONG ? 'Breathe' : 'Unleash Grandeur', x: 20, y: 150, w: W - 40, h: 130 },
    { id: 'stop', label: 'Leave the stage', x: 20, y: 300, w: W - 40, h: 110 },
  ]
  const buttons: DeskButton[] = []
  const row = (y: number, h: number, items: Omit<DeskButton, 'x' | 'y' | 'w' | 'h'>[]) => {
    const w = (W - 20 - items.length * 10) / items.length
    items.forEach((item, i) => buttons.push({ ...item, x: 15 + i * (w + 10), y, w, h }))
  }
  row(12, 62, HERO_KINDS.map(kind => ({ id: 'instrument:' + kind, label: kind[0]!.toUpperCase() + kind.slice(1), active: view.instrument === kind })))
  const list = view.songs.map(song => ({ id: 'song:' + song.id, label: song.title, active: view.song === song.id }))
  if (view.instrument === 'triangle') list.push({ id: 'song:' + NIGHT_SONG, label: 'Nam Edition', active: view.song === NIGHT_SONG })
  const copy = view.copy.state === 'none' ? 'Play a song in Music to use it here'
    : view.copy.state === 'working' ? 'Listening for the beat…'
    : view.copy.state === 'failed' ? 'No beat found: ' + view.copy.title
    : view.copy.title
  list.push({ id: 'song:recording', label: copy, active: view.song === 'recording' })
  const tight = list.length > 8
  list.forEach((item, i) => {
    const row2 = Math.floor(i / 2)
    const w = (W - 40) / 2
    buttons.push({ ...item, x: 15 + (i % 2) * (w + 10), y: 84 + row2 * (tight ? 48 : 59), w, h: tight ? 43 : 52, disabled: item.id === 'song:recording' && (view.copy.state === 'none' || view.copy.state === 'working') })
  })
  row(328, 58, (['easy', 'medium', 'hard'] as const).map(level => ({ id: 'level:' + level, label: level[0]!.toUpperCase() + level.slice(1), active: view.level === level })))
  row(394, 58, view.song === NIGHT_SONG
    // Each says how it is now, and a press moves it on.
    ? [
      { id: view.gentle ? 'gentle:off' : 'gentle:on', label: view.gentle ? 'Gentle flashes' : 'Full flashes', active: !!view.gentle },
      { id: view.falls === false ? 'falls:on' : 'falls:off', label: view.falls === false ? 'He plays on' : 'Acts can stop', active: view.falls !== false },
      { id: 'build:' + BUILDS[(BUILDS.indexOf(view.build ?? 'builds') + 1) % BUILDS.length], label: { calm: 'Calm', builds: 'It builds', blazes: 'It blazes' }[view.build ?? 'builds'], active: view.build !== 'calm' },
      { id: view.room ? 'room:off' : 'room:on', label: view.room ? 'Hears my room' : 'Room: off', active: !!view.room },
    ]
    : view.song === 'recording'
    ? [{ id: 'nudge:-10', label: 'Earlier' }, { id: 'nudge:0', label: (view.nudge > 0 ? '+' : '') + view.nudge + ' ms' }, { id: 'nudge:10', label: 'Later' }]
    : [0.5, 0.75, 1].map(speed => ({ id: 'speed:' + speed, label: speed === 1 ? 'Full speed' : speed === 0.5 ? 'Half speed' : 'Three quarter', active: view.speed === speed })))
  row(462, 86, [{ id: 'start', label: 'Raise the curtain', go: true }])
  return buttons.filter(button => button.y + button.h <= H)
}

export function deskButtonAt(view: DeskView, u: number, v: number): string | undefined {
  const x = u * HERO_DESK.pixels[0], y = v * HERO_DESK.pixels[1]
  const hit = deskButtons(view).find(b => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h)
  return hit && !hit.disabled ? hit.id : undefined
}
