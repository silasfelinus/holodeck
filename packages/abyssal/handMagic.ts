import type { Vec3 } from './plan.ts'

export type HandMagicKind = 'trail' | 'gather' | 'ring' | 'vortex' | 'fish' | 'still'
export type HandMagicEvent = { kind: HandMagicKind; at: Vec3; direction?: Vec3 }
type Side = 'left' | 'right'
type Tip = { side: Side; at: Vec3; closed?: boolean }
type PathPoint = { at: Vec3; time: number }
type Hand = {
  last: PathPoint
  path: PathPoint[]
  trailAt: number
  ringAt: number
  vortexAt: number
  fist: PathPoint | null
  gathered: boolean
  push: { direction: Vec3; distance: number; time: number } | null
}

const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const scale = (a: Vec3, t: number): Vec3 => [a[0] * t, a[1] * t, a[2] * t]
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const size = (a: Vec3) => Math.hypot(...a)
const unit = (a: Vec3) => scale(a, 1 / (size(a) || 1))
const valid = (a: Vec3) => a.every(Number.isFinite)
const copy = (at: Vec3): Vec3 => [...at]

/** A loop has to come home and enclose some water, rather than retrace a line. */
function loopOf(path: readonly PathPoint[]): { at: Vec3; direction: Vec3 } | null {
  if (path.length < 9) return null
  const end = path.at(-1)!
  for (let start = 0; start <= path.length - 9; start++) {
    const origin = path[start]!
    if (end.time - origin.time < 0.38 || size(sub(end.at, origin.at)) > 0.15) continue
    let sum: Vec3 = [0, 0, 0], centre: Vec3 = [0, 0, 0], length = 0
    for (let i = start; i < path.length - 1; i++) {
      const a = sub(path[i]!.at, origin.at), b = sub(path[i + 1]!.at, origin.at)
      sum = add(sum, cross(a, b)); length += size(sub(b, a)); centre = add(centre, path[i]!.at)
    }
    if (length >= 0.62 && length <= 3 && size(sum) >= 0.075 && size(sum) / (length * length) >= 0.075)
      return { at: scale(centre, 1 / (path.length - start - 1)), direction: unit(sum) }
  }
  return null
}

/** Only local, bounded gesture history; the renderer decides what these gestures look like. */
export class HandMagic {
  private readonly held = new Map<Side, Hand>()
  private still: { at: Vec3; look: Vec3; since: number; last: number; fired: boolean } | null = null
  private fishAt = -Infinity

  hands(tips: readonly Tip[], now: number): HandMagicEvent[] {
    if (!Number.isFinite(now)) return []
    const events: HandMagicEvent[] = []
    for (const side of ['left', 'right'] as const) {
      const tip = tips.find(t => t.side === side)
      if (!tip || !valid(tip.at)) { this.held.delete(side); continue }
      let hand = this.held.get(side)
      const delta = hand ? sub(tip.at, hand.last.at) : [0, 0, 0] as Vec3
      const distance = size(delta), dt = hand ? now - hand.last.time : Infinity
      if (!hand || dt > 0.22 || dt < 0 || distance > 0.45) {
        hand = { last: { at: copy(tip.at), time: now }, path: [], trailAt: -Infinity,
          ringAt: hand?.ringAt ?? -Infinity, vortexAt: hand?.vortexAt ?? -Infinity,
          fist: null, gathered: false, push: null }
        this.held.set(side, hand)
        continue
      }
      if (dt < 0.024) continue
      const point = { at: copy(tip.at), time: now }
      const previous = hand.last
      hand.last = point
      if (tip.closed) {
        hand.path = []; hand.push = null
        if (!hand.fist || size(sub(point.at, hand.fist.at)) > 0.17) hand.fist = point
        if (!hand.gathered && now - hand.fist.time >= 0.28) {
          events.push({ kind: 'gather', at: point.at }); hand.gathered = true
        }
        continue
      }
      hand.fist = null; hand.gathered = false
      const speed = distance / dt
      if (speed >= 0.24 && now - hand.trailAt >= 0.07) {
        events.push({ kind: 'trail', at: point.at, direction: unit(delta) }); hand.trailAt = now
      }
      if (speed >= 1.65) {
        const direction = unit(delta), push = hand.push
        hand.push = push && now - push.time < 0.22 && dot(push.direction, direction) > 0.92
          ? { ...push, distance: push.distance + distance }
          : { direction, distance, time: previous.time }
        if (hand.push.distance >= 0.24 && now - hand.ringAt >= 1.2) {
          events.push({ kind: 'ring', at: point.at, direction }); hand.ringAt = now; hand.push = null
          hand.path = []
          continue
        }
      } else hand.push = null
      if (distance >= 0.018) {
        hand.path.push(point)
        hand.path = hand.path.filter(p => now - p.time <= 1.65).slice(-42)
        if (now - hand.vortexAt >= 1.75) {
          const loop = loopOf(hand.path)
          if (loop) { events.push({ kind: 'vortex', ...loop }); hand.vortexAt = now; hand.path = [] }
        }
      }
    }
    return events
  }

  watch(eyes: Vec3, look: Vec3, now: number): HandMagicEvent[] {
    if (!Number.isFinite(now) || !valid(eyes) || !valid(look) || size(look) < 0.01) { this.still = null; return [] }
    const direction = unit(look)
    let still = this.still
    if (!still || now < still.last || now - still.last > 0.32 ||
        size(sub(eyes, still.at)) > 0.16 || dot(direction, still.look) < 0.94) {
      this.still = { at: copy(eyes), look: direction, since: now, last: now, fired: false }
      return []
    }
    still.last = now
    if (now - still.since < 3 || still.fired) return []
    still.fired = true
    return [{ kind: 'still', at: add(eyes, scale(direction, 1.4)), direction }]
  }

  point(at: Vec3, direction: Vec3, now: number): HandMagicEvent | null {
    if (!Number.isFinite(now) || !valid(at) || !valid(direction) || size(direction) < 0.01 || now - this.fishAt < 1) return null
    this.fishAt = now
    return { kind: 'fish', at: copy(at), direction: unit(direction) }
  }

  reset() { this.held.clear(); this.still = null; this.fishAt = -Infinity }
}
