// A sky for a hunt in which stars are joined up: where every star is, which of them
// make a constellation, and which two of it a chart has colored in. Directions are
// from the player's eyes, x to the right, y up, z ahead, and one unit long. The same
// seed is the same sky everywhere. `skyProblems` proves that every chart has its pair
// up there and that no other stars, by chance or by forgery, could pass for it.
import { PROFILES } from './contract.ts'
import type { Challenge, Vec3 } from './contract.ts'
import { FIGURES, figureOf } from './figures.ts'
import type { Figure } from './figures.ts'
import { answerOf } from './run.ts'
import { dice } from './seed.ts'
import type { Dice, Seed } from './seed.ts'
import { unit } from './turn.ts'

/** How a job's sky is made. */
export type SkyRules = {
  /** `open`: over a field, all of it ahead and at a height nobody gets a stiff neck from. `earth`: that is in the way until it has been seen to, and then there are stars in every direction. */
  view: 'open' | 'earth'
  /** Whether the lines between a constellation's stars are drawn in the sky too. */
  lines: boolean
  /** Degrees either way that a constellation may be turned from how its chart shows it. */
  tilt: number
  /** Constellations nobody asks for, and copies of asked ones in which two stars are where they should not be. */
  others: readonly [number, number]; forged: readonly [number, number]
  /** Degrees from a constellation's middle to the edge of its drawing. */
  size: readonly [number, number]
}
export type Star = { id: number; at: Vec3; /** 1 for one of a constellation; those nobody drew a line to are smaller. */ size: number; /** The constellation it is in, or -1. */ of: number }
export type Placed = { figure: string; /** Its middle, and which way its right and its up are. */ at: Vec3; right: Vec3; up: Vec3; size: number; stars: number[]; forged: boolean; /** The chart that asks for it, or -1. */ chart: number }
/** `marks`: the two stars colored in, by their place in the figure; `pair`: the same two in the sky. */
export type Chart = { figure: string; marks: readonly [number, number]; pair: readonly [number, number]; answer: string }
export type Sky = { stars: Star[]; placed: Placed[]; charts: Chart[] }

const RAD = Math.PI / 180
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const near = (n: number) => Math.round(n * 1e6) / 1e6, round = (v: Vec3): Vec3 => [near(v[0]), near(v[1]), near(v[2])]
/** Degrees between two directions. */
export const apart = (a: Vec3, b: Vec3) => Math.acos(Math.max(-1, Math.min(1, dot(a, b)))) / RAD
export const toward = (bearing: number, high: number): Vec3 => [Math.sin(bearing * RAD) * Math.cos(high * RAD), Math.sin(high * RAD), Math.cos(bearing * RAD) * Math.cos(high * RAD)]
/** Where a point of a figure's drawing is in the sky. */
export function onSky({ at, right, up, size }: Pick<Placed, 'at' | 'right' | 'up' | 'size'>, x: number, y: number): Vec3 {
  const k = Math.tan(size * RAD) / 100
  return unit([0, 1, 2].map(i => at[i]! + (right[i]! * x - up[i]! * y) * k) as Vec3)
}
export const reachOf = (figure: Figure) => Math.max(...figure.stars.map(([x, y]) => Math.hypot(x, y))) / 100

/** Where nothing is put to begin with, because something stands there: CHOMP, the clerk's desk and the lawn. Bearing, height and how wide. */
export const KEPT_CLEAR = [[-112, -24, 24], [0, -44, 26], [0, -90, 30]] as const
export const SKY = {
  /** The part of an open sky that charts ask about: this far to either side, and between these heights. */
  side: 66, low: 13, high: 64,
  /** The least that two stars are apart: any two, and with one of a constellation. */
  apart: 2.7, own: 3.5,
  /** Between the edges of two constellations. */
  gap: 2.5,
  /** How far a star may be from where it should be and still seem right, and how far out of place a forged one is, in drawing units. */
  slack: 13, forged: 36, farthest: 1.3,
} as const
/** A line between two stars as one whole number, for a receipt. */
export const lineCode = (a: number, b: number) => Math.min(a, b) * 1000 + Math.max(a, b)
export const lineOf = (code: number): [number, number] => [Math.floor(code / 1000), code % 1000]

/** A copy with two of its stars somewhere else, and where those should have been. */
function forge(figure: Figure, roll: Dice): { stars: [number, number][]; should: number[] } {
  for (let i = 0; i < 80; i++) {
    const stars = figure.stars.map(([x, y]) => [x, y] as [number, number]), should = roll.shuffle(stars.map((_, k) => k)).slice(0, 2)
    for (const k of should) { const a = roll.between(0, Math.PI * 2), far = roll.between(SKY.forged, SKY.forged + 14); stars[k] = [stars[k]![0] + Math.cos(a) * far, stars[k]![1] + Math.sin(a) * far] }
    if (stars.every((a, m) => Math.hypot(...a) < SKY.farthest * 100 && stars.every((b, n) => m >= n || Math.hypot(a[0] - b[0], a[1] - b[1]) > 38))) return { stars, should }
  }
  throw new Error(figure.id + ' cannot be forged')
}
function attempt(room: string, challenge: Challenge, rules: SkyRules, seed: Seed, round_: number): Sky | null {
  const roll = dice(room, challenge.id, seed, 'sky', round_), stars: Star[] = [], placed: Placed[] = [], charts: Chart[] = [], open = rules.view === 'open'
  const count = roll.whole(...challenge.targets), extra = roll.whole(...rules.others), fakes = roll.whole(...rules.forged), about = roll.whole(...challenge.distractors)
  const deck = roll.shuffle(FIGURES), asked = deck.slice(0, count), wholes = [...asked, ...deck.slice(count, count + extra)], copied = roll.shuffle(asked).slice(0, fakes)
  /** Where something is that could be taken for the star missing from a forgery. */
  const holes: { at: Vec3; size: number }[] = [], edges: number[] = []
  for (const [i, { figure, forged }] of [...wholes.map(figure => ({ figure, forged: false })), ...copied.map(figure => ({ figure, forged: true }))].entries()) {
    const size = roll.between(...rules.size), wide = size * (forged ? SKY.farthest : reachOf(figure))
    let spot: Vec3 | null = null
    for (let k = 0; k < 500 && !spot; k++) {
      const high = open ? roll.between(SKY.low + wide, SKY.high - wide) : Math.asin(roll.between(-0.94, 1)) / RAD, at = toward(open ? roll.between(-SKY.side + wide, SKY.side - wide) : roll.between(-180, 180), high)
      if (placed.every((p, j) => apart(p.at, at) > wide + edges[j]! + SKY.gap + (j < wholes.length && forged && p.figure === figure.id ? 24 : 0)) && (open || KEPT_CLEAR.every(([b, h, r]) => apart(toward(b, h), at) > r + wide * 0.55))) spot = at
    }
    if (!spot) return null
    const side = unit(Math.abs(spot[1]) > 0.999 ? [1, 0, 0] : cross([0, 1, 0], spot)), top = cross(spot, side), turn = roll.between(-1, 1) * rules.tilt * RAD, c = Math.cos(turn), s = Math.sin(turn)
    const right = side.map((v, j) => v * c + top[j]! * s) as Vec3, up = top.map((v, j) => v * c - side[j]! * s) as Vec3, one: Placed = { figure: figure.id, at: round(spot), right: round(right), up: round(up), size: near(size), stars: [], forged, chart: i < count ? i : -1 }
    const made = forged ? forge(figure, roll) : null
    for (const [x, y] of made?.stars ?? figure.stars) { one.stars.push(stars.length); stars.push({ id: stars.length, at: round(onSky(one, x, y)), size: 1, of: i }) }
    for (const k of made?.should ?? []) holes.push({ at: onSky(one, ...figure.stars[k]!), size })
    placed.push(one); edges.push(wide)
    if (i < count) { const marks = roll.shuffle(figure.stars.map((_, k) => k)).slice(0, 2) as [number, number], pair = marks.map(k => one.stars[k]!) as [number, number]; charts.push({ figure: figure.id, marks, pair, answer: answerOf(...pair) }) }
  }
  // And those that nobody has drawn anything through yet.
  const others = stars.filter(s => placed[s.of]!.chart < 0).length, loose = about - others, own = stars.length
  for (let k = 0; k < loose; k++) {
    let at: Vec3 | null = null
    for (let i = 0; i < 300 && !at; i++) {
      const to = open ? toward(k % 3 ? roll.between(-SKY.side - 14, SKY.side + 14) : roll.between(-180, 180), Math.asin(roll.between(Math.sin(9 * RAD), Math.sin(82 * RAD))) / RAD) : toward(roll.between(-180, 180), Math.asin(roll.between(-1, 1)) / RAD)
      if (stars.every(s => dot(s.at, to) < (s.id < own ? OWN : ANY)) && holes.every(h => apart(h.at, to) > h.size * 0.3)) at = to
    }
    if (!at) return null
    stars.push({ id: stars.length, at: round(at), size: near(roll.between(0.44, 0.72)), of: -1 })
  }
  return { stars, placed, charts }
}
const OWN = Math.cos(SKY.own * RAD), ANY = Math.cos(SKY.apart * RAD)
export function chartSky(room: string, challenge: Challenge, seed: Seed): Sky {
  const rules = challenge.sky!
  for (let i = 0; i < 40; i++) { const sky = attempt(room, challenge, rules, seed, i); if (sky && !sky.charts.some((_, c) => lookalike(sky, c))) return sky }
  throw new Error(`${room}/${challenge.id}: seed ${seed} has no sky`)
}

/**
 * Stars that could be taken for what a chart shows, other than those meant: any that
 * lie the same way to each other, however the whole is turned, from two thirds as
 * large to half as large again. Never in a mirror, since nobody can turn a sky inside out.
 */
export function lookalike({ stars, placed }: Sky, chart: number): number[] | null {
  const own = placed.find(p => p.chart === chart && !p.forged)!, figure = figureOf(own.figure), at = figure.stars.map(([x, y]) => [x, -y] as const)
  let p = 0, q = 1, most = 0
  at.forEach((a, i) => at.forEach((b, j) => { const d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (i < j && d > most) { most = d; p = i; q = j } }))
  // Where the others are, with p at 0 and q at 1.
  const [px, py] = at[p]!, dx = at[q]![0] - px, dy = at[q]![1] - py, rest = at.flatMap(([x, y], i) => i === p || i === q ? [] : [{ i, x: ((x - px) * dx + (y - py) * dy) / most ** 2, y: ((y - py) * dx - (x - px) * dy) / most ** 2 }]).sort((a, b) => Math.abs(b.y) - Math.abs(a.y))
  const wide = 2 * Math.atan(Math.tan(own.size * RAD) * most / 200), least = Math.cos(Math.min(Math.PI * 0.9, wide * 1.5)), nearest = Math.cos(wide / 1.5), slack = (SKY.slack / most) ** 2, n = stars.length, X = Float64Array.from(stars, s => s.at[0]), Y = Float64Array.from(stars, s => s.at[1]), Z = Float64Array.from(stars, s => s.at[2])
  // The stars by cells, each wider than anything that is let pass below: whoever is near a direction is in its cell or one beside it.
  const CELL = 0.09, SIDE = Math.ceil(2 / CELL) + 3, first = new Int16Array(SIDE ** 3).fill(-1), next = new Int16Array(n), cell = (v: number) => Math.floor((v + 1) / CELL) + 1
  for (let i = 0; i < n; i++) { const k = (cell(X[i]!) * SIDE + cell(Y[i]!)) * SIDE + cell(Z[i]!); next[i] = first[k]!; first[k] = i }
  const used = new Int16Array(at.length)
  for (let s = 0; s < n; s++) for (let t = 0; t < n; t++) {
    const sx = X[s]!, sy = Y[s]!, sz = Z[s]!, tx = X[t]!, ty = Y[t]!, tz = Z[t]!, d = sx * tx + sy * ty + sz * tz
    if (s === t || d < least || d > nearest) continue
    // A plane that touches the sky between the two, in the drawing's own measure: `f` is where s is on it, `a` leads to t, and `b` is a quarter turn from that.
    const half = Math.sqrt((1 + d) / 2), mx = (sx + tx) / 2 / half, my = (sy + ty) / 2 / half, mz = (sz + tz) / 2 / half, fx = sx / half, fy = sy / half, fz = sz / half
    const ax = tx / half - fx, ay = ty / half - fy, az = tz / half - fz, long = ax * ax + ay * ay + az * az, bx = my * az - mz * ay, by = mz * ax - mx * az, bz = mx * ay - my * ax
    used.fill(-1); used[p] = s; used[q] = t
    let fits = true
    for (const { i, x, y } of rest) {
      const wx = fx + ax * x + bx * y, wy = fy + ay * x + by * y, wz = fz + az * x + bz * y, w = Math.hypot(wx, wy, wz), ca = cell(wx / w), cb = cell(wy / w), cc = cell(wz / w)
      let found = -1
      for (let a = ca - 1; a <= ca + 1 && found < 0; a++) for (let b = cb - 1; b <= cb + 1 && found < 0; b++) for (let c = cc - 1; c <= cc + 1 && found < 0; c++) for (let k = first[(a * SIDE + b) * SIDE + c]!; k >= 0; k = next[k]!) {
        const h = X[k]! * mx + Y[k]! * my + Z[k]! * mz
        if (h < 0.4 || used.includes(k)) continue
        const vx = X[k]! / h - fx, vy = Y[k]! / h - fy, vz = Z[k]! / h - fz
        if (((vx * ax + vy * ay + vz * az) / long - x) ** 2 + ((vx * bx + vy * by + vz * bz) / long - y) ** 2 < slack) { found = k; break }
      }
      if (found < 0) { fits = false; break }
      used[i] = found
    }
    if (fits && !own.stars.every((id, i) => used[i] === id)) return [...used]
  }
  return null
}

/** Every reason this sky would be unfair. Empty is good. */
export function skyProblems(sky: Sky, challenge: Challenge): string[] {
  const { stars, placed, charts } = sky, wrong: string[] = [], rules = challenge.sky!, profile = PROFILES[challenge.classification], wanted = new Set(charts.flatMap(c => placed.find(p => p.figure === c.figure && !p.forged)!.stars)), rest = stars.length - wanted.size
  if (charts.length < challenge.targets[0] || charts.length > challenge.targets[1]) wrong.push(`${charts.length} charts`)
  if (rest < profile.distractors[0] || rest > profile.distractors[1]) wrong.push(`${rest} other stars`)
  if (new Set(charts.map(c => c.answer)).size !== charts.length || new Set(charts.map(c => c.figure)).size !== charts.length) wrong.push('two charts are one')
  stars.forEach((s, i) => { if (s.id !== i || Math.abs(Math.hypot(...s.at) - 1) > 1e-4) wrong.push(`star ${i} is nowhere`); for (const t of stars.slice(i + 1)) if (apart(s.at, t.at) < (s.of >= 0 && s.of === t.of ? 3.1 : SKY.apart - 0.01)) wrong.push(`stars ${i} and ${t.id} are ${apart(s.at, t.at).toFixed(1)} apart`) })
  for (const [i, chart] of charts.entries()) {
    const own = placed.find(p => p.chart === i && !p.forged)
    if (!own || own.figure !== chart.figure || chart.marks[0] === chart.marks[1] || chart.marks.some((m, k) => own.stars[m] !== chart.pair[k]) || chart.answer !== answerOf(...chart.pair)) { wrong.push(`${chart.figure} is not in the sky`); continue }
    const twin = lookalike(sky, i); if (twin) wrong.push(`${chart.figure} could also be ${twin}`)
    for (const id of own.stars) { const [x, y, z] = stars[id]!.at, high = Math.asin(y) / RAD, side = Math.abs(Math.atan2(x, z)) / RAD; if (rules.view === 'open' && (high < SKY.low - 1 || high > SKY.high + 2 || side > 100 || (side > SKY.side + 9 && high < 45))) wrong.push(`${chart.figure} is out of comfortable sight`) }
  }
  return wrong
}
