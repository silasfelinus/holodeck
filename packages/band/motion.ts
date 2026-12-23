// Playing by motion (owner direction 2026-12-23: "it should be identifying the
// rhythm correctly just on motion (hand or otherwise)"). The headset tracks the
// player's hands, and where a stick in one ends is worked out from the grip, so
// a stroke on a real pad can be told with no cable: the tip comes down fast and
// turns. Which pad it was is the nearest one, with room for tracking that is a
// few centimetres off. The same strokes say where the real kit stands: play
// round it, and the places they land in are matched to the pads ("could we have
// smart mapping"). Pure and deterministic, unit tested.
import { TRACE_ORDER, fitFloor, movePoint, outerRadius, toPart, traceKit } from './rig.ts'
import type { DrumPart, LinedUp, Rig, Touches, Vec3 } from './rig.ts'

/** Where and when (milliseconds) something that was coming down turned, and how fast it came, in metres a second. */
export type Strike = { at: number; point: Vec3; speed: number }
type Sample = { at: number; p: Vec3 }

/** How far and how fast a stick has to come down for it to be a stroke, and the same for a finger on a key. */
export const STICK_STROKE = { fall: 0.045, speed: 0.55 }, FINGER_STROKE = { fall: 0.008, speed: 0.09 }
/** Milliseconds without a position after which the hand was lost from sight, and the least between two strokes. */
const LOST = 110, APART = 60
/** The longest a stroke takes to come down, in milliseconds. */
const STROKE = 260

/** Finds the strokes in one tip's way through the air. */
export class StrokeFinder {
  private readonly fall: number
  private readonly speed: number
  private trail: Sample[] = []
  private fastest = 0
  private last = -Infinity
  constructor(stroke: { fall: number; speed: number }) { this.fall = stroke.fall; this.speed = stroke.speed }
  reset() { this.trail = []; this.fastest = 0 }

  /** The tip's place now, or null while it is out of sight; answers a stroke once it is known, a moment after it landed. */
  feed(at: number, p: Vec3 | null): Strike | undefined {
    const prev = this.trail.at(-1)
    if (!p || (prev && at - prev.at > LOST)) {
      if (!prev || (!p && at - prev.at <= LOST)) return undefined
      // A fast stroke can outrun the tracking: one lost on its way down landed just after.
      const landed = this.falling(prev) && this.trail.length > 2 && prev.at - this.last > APART
      const before = this.trail.at(-2)
      const strike = landed && before ? this.strike({ at: prev.at + 20, p: prev.p.map((v, i) => v + (v - before.p[i]!) / Math.max(1, prev.at - before.at) * 20) as Vec3 }) : undefined
      this.reset()
      if (p) this.trail = [{ at, p }]
      return strike
    }
    if (!prev) { this.trail = [{ at, p }]; return undefined }
    // Hands are tracked less often than pictures are drawn, so the same place again says nothing new.
    if (p[0] === prev.p[0] && p[1] === prev.p[1] && p[2] === prev.p[2]) return undefined
    this.trail.push({ at, p })
    while (at - this.trail[0]!.at > STROKE) this.trail.shift()
    // Over two steps where they are short, so a jitter in the tracking is not a stroke.
    const earlier = at - prev.at < 20 ? this.trail.at(-3) ?? prev : prev
    const speed = (prev.p[1] - p[1]) / Math.max(1, at - prev.at) * 1000, steady = (earlier.p[1] - p[1]) / Math.max(1, at - earlier.at) * 1000
    if (speed > 0) {
      const slowed = this.falling(prev) && speed < this.fastest * 0.12 && at - this.last > APART
      this.fastest = Math.max(this.fastest, Math.min(speed, steady))
      if (!slowed) return undefined
      // Pressed in rather than bounced: it stops without coming back up.
      return this.landed(prev)
    }
    const strike = this.falling(prev) && prev.at - this.last > APART ? this.landed(prev) : undefined
    if (!strike) this.fastest = 0
    return strike
  }
  private falling(low: Sample) {
    // From the highest it has been in this one stroke; a hand sinking slowly has not come down on anything.
    const top = Math.max(...this.trail.filter(s => s.at > this.last && s.at <= low.at).map(s => s.p[1]))
    return top - low.p[1] >= this.fall && this.fastest >= this.speed
  }
  private landed(low: Sample): Strike {
    // Between two positions: where a curve through the last three turns.
    const [a, b, c] = this.trail.slice(-3)
    let at = low.at
    if (a && b && c && b === low) {
      const d1 = (b.p[1] - a.p[1]) / Math.max(1, b.at - a.at), d2 = (c.p[1] - b.p[1]) / Math.max(1, c.at - b.at)
      const turn = d2 - d1 > 1e-9 ? (a.at + b.at) / 2 - d1 * ((c.at - a.at) / 2) / (d2 - d1) : b.at
      at = Math.min(c.at, Math.max(a.at, turn))
    }
    return this.strike({ at, p: low.p })
  }
  private strike(s: Sample): Strike {
    const speed = this.fastest
    this.last = s.at
    this.fastest = 0
    return { at: s.at, point: s.p, speed }
  }
}

/** How hard a stroke was, 0..1. */
export const strikeVelocity = (speed: number) => Math.min(1, 0.25 + speed / 5)

/** Metres past a pad's edge, or off its face, that a stroke may land and still be on it. */
const NEAR = 0.13
/**
 * The pad a stroke landed on, in station metres. A pad in `wanted`, the ones a
 * prompt is asking for now, is taken over a neighbour that is hardly nearer,
 * because the tracking is not good enough to tell those apart.
 */
export function padStruck(rig: Rig, point: Vec3, wanted: readonly DrumPart[] = []): DrumPart | undefined {
  let best: DrumPart | undefined, least = Infinity
  for (const part of TRACE_ORDER) {
    const p = rig.parts[part], [across, out, far] = toPart(p, point), r = Math.hypot(across, far)
    const off = Math.hypot(Math.max(0, r - outerRadius(part, p)), Math.max(0, Math.abs(out) - 0.04))
    if (off > NEAR) continue
    const cost = off + r * 0.2 + Math.abs(out) * 0.2 - (wanted.includes(part) ? 0.09 : 0)
    if (cost < least) { least = cost; best = part }
  }
  return best
}

// ---- Where the real kit stands ----

export type Place = { at: Vec3; hits: number; /** The pad that said its own name, over a cable. */ part?: DrumPart }
/** Strokes nearer than this are on the same pad: real ones are at least 25 cm apart. */
const SAME_PAD = 0.13
/** Strokes a place needs before it counts. */
export const ENOUGH = 3
const gap = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

export class KitFinder {
  private all: Place[] = []
  add(point: Vec3, part?: DrumPart) {
    const same = part ? this.all.find(p => p.part === part) : this.all.filter(p => gap(p.at, point) < SAME_PAD).sort((a, b) => gap(a.at, point) - gap(b.at, point))[0]
    if (!same) { this.all.push({ at: point, hits: 1, ...(part ? { part } : {}) }); return }
    // The newest strokes count most, so one stray does not hold a place off its pad.
    const share = 1 / Math.min(12, same.hits + 1)
    same.at = same.at.map((v, i) => v + (point[i]! - v) * share) as Vec3
    same.hits++
    for (const other of this.all) if (other !== same && !part && gap(other.at, same.at) < SAME_PAD * 0.8) {
      const total = same.hits + other.hits
      same.at = same.at.map((v, i) => (v * same.hits + other.at[i]! * other.hits) / total) as Vec3
      same.hits = total
      this.all = this.all.filter(p => p !== other)
      break
    }
  }
  /** Every place struck so far, the stray ones too. */
  get places(): readonly Place[] { return this.all }
  /** The places struck often enough, at most one for each pad there is. */
  get found(): Place[] { return this.all.filter(p => p.hits >= ENOUGH).sort((a, b) => b.hits - a.hits).slice(0, TRACE_ORDER.length) }
  clear() { this.all = [] }
}

/**
 * Which pad each place is: of all the ways to name them, the one whose shape,
 * heights and side from the player are most like the saved kit's. `seat` is
 * the player's head. `sure` is false when another way fits nearly as well.
 */
export function namePlaces(rig: Rig, places: readonly Place[], seat: Vec3): { touches: Touches; off: number; sure: boolean } | undefined {
  if (places.length < 3) return undefined
  const at = places.map(p => p.at)
  let best: { parts: DrumPart[]; cost: number } | undefined, second = Infinity
  const parts: DrumPart[] = []
  const pad = (part: DrumPart): Vec3 => { const p = rig.parts[part]; return [p.x, p.y, p.z] }
  const tryAll = (i: number) => {
    if (i < places.length) {
      const named = places[i]!.part
      for (const part of TRACE_ORDER) if (!parts.includes(part) && (!named || named === part)) { parts.push(part); tryAll(i + 1); parts.pop() }
      return
    }
    const fit = fitFloor([...at, seat], [...parts.map(pad), [0, seat[1], 0]])
    if (!fit) return
    let cost = 0
    parts.forEach((part, n) => { const p = movePoint(fit.move, at[n]!), q = pad(part); cost += (p[0] - q[0]) ** 2 + (p[2] - q[2]) ** 2 + (p[1] - q[1]) ** 2 })
    const s = movePoint(fit.move, seat)
    cost = (cost + (s[0] ** 2 + s[2] ** 2) * 0.5) / places.length
    if (!best || cost < best.cost) { second = best?.cost ?? Infinity; best = { parts: [...parts], cost } } else second = Math.min(second, cost)
  }
  tryAll(0)
  if (!best) return undefined
  const touches: Touches = Object.fromEntries(best.parts.map((part, i) => [part, at[i]!]))
  const fit = fitFloor(at, best.parts.map(pad))
  return { touches, off: fit?.off ?? Infinity, sure: best.cost < 0.06 && second > best.cost * 1.5 + 0.004 }
}

/** The kit laid over the places: a layout traced before is kept if it still fits, since fingertips measured it better than strokes do. */
export function placeKit(rig: Rig, places: readonly Place[], seat: Vec3, traced: boolean): (LinedUp & { sure: boolean; kept: boolean }) | undefined {
  const named = namePlaces(rig, places, seat)
  const done = named && traceKit(rig, named.touches)
  if (!done) return undefined
  const kept = traced && done.off < 0.1
  return { ...done, rig: kept ? rig : done.rig, sure: named.sure, kept }
}

/** Two fingertips resting on the ends of the keyboard: held still this long, they measure it with nothing to press. */
export class RestingEnds {
  private since = 0
  private from: [Vec3, Vec3] | null = null
  feed(at: number, left: Vec3 | undefined, right: Vec3 | undefined): [Vec3, Vec3] | undefined {
    const wide = left && right ? gap(left, right) : 0
    if (!left || !right || wide < 1 || wide > 1.4 || Math.abs(left[1] - right[1]) > 0.08) { this.from = null; return undefined }
    if (!this.from || gap(this.from[0], left) > 0.012 || gap(this.from[1], right) > 0.012) { this.from = [left, right]; this.since = at; return undefined }
    if (at - this.since < 1200) return undefined
    this.from = null
    return [left, right]
  }
}
