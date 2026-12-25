// What hands do in the sea and nowhere else (Conductor resonance-worlds t-011): a straight push
// away from oneself sends a ring through the water, a click or a trigger calls a school, and
// small jellyfish come to whoever keeps still. Ribbons, sparks, spirals and the rest are
// everywhere's (packages/resonance/motion.ts); seaHands.ts says what the plankton makes of them.
import type { Vec3 } from './plan.ts'

export type HandMagicKind = 'ring' | 'fish' | 'still'
export type HandMagicEvent = { kind: HandMagicKind; at: Vec3; direction: Vec3 }
type Side = 'left' | 'right'
type Tip = { side: Side; at: Vec3 }
type Hand = { at: Vec3; time: number; ringAt: number; push: { direction: Vec3; distance: number; time: number } | null }

const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const scale = (a: Vec3, t: number): Vec3 => [a[0] * t, a[1] * t, a[2] * t]
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const size = (a: Vec3) => Math.hypot(...a)
const unit = (a: Vec3) => scale(a, 1 / (size(a) || 1))
const valid = (a: Vec3) => a.every(Number.isFinite)
const copy = (at: Vec3): Vec3 => [...at]
/** How fast a push is, how far, and how nearly straight away from the chest; a sweep to the side is a ribbon and no push. */
const PUSH = { speed: 1.5, metres: 0.22, away: 0.62, gap: 1.1 }

/** Only local, bounded gesture history. */
export class HandMagic {
  private readonly held = new Map<Side, Hand>()
  private still: { at: Vec3; look: Vec3; since: number; last: number; fired: boolean } | null = null
  private fishAt = -Infinity

  hands(tips: readonly Tip[], eyes: Vec3, now: number): HandMagicEvent[] {
    if (!Number.isFinite(now) || !valid(eyes)) return []
    const events: HandMagicEvent[] = [], chest: Vec3 = [0, -0.32, 0]
    for (const side of ['left', 'right'] as const) {
      const tip = tips.find(t => t.side === side)
      if (!tip || !valid(tip.at)) { this.held.delete(side); continue }
      // Seen from their own eyes, so that swimming by the stick is no push.
      const at = sub(tip.at, eyes), hand = this.held.get(side), delta = hand ? sub(at, hand.at) : [0, 0, 0] as Vec3, distance = size(delta), dt = hand ? now - hand.time : Infinity
      if (!hand || dt > 0.22 || dt < 0 || distance > 0.45) { this.held.set(side, { at, time: now, ringAt: hand?.ringAt ?? -Infinity, push: null }); continue }
      if (dt < 0.024) continue
      const from = hand.time
      hand.at = at; hand.time = now
      const direction = unit(delta)
      if (distance / dt < PUSH.speed || dot(direction, unit(sub(at, chest))) < PUSH.away) { hand.push = null; continue }
      const push = hand.push
      hand.push = push && now - push.time < 0.22 && dot(push.direction, direction) > 0.9 ? { ...push, distance: push.distance + distance } : { direction, distance, time: from }
      if (hand.push.distance >= PUSH.metres && now - hand.ringAt >= PUSH.gap) { events.push({ kind: 'ring', at: copy(tip.at), direction }); hand.ringAt = now; hand.push = null }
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
