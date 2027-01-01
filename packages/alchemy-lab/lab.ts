// The laboratory at work: the record, the globes and the cauldron put together, and everything
// that somebody can point at. It says what happened as a short list, for whoever draws it, plays
// it or says it aloud.
import { Cauldron } from './brew.ts'
import { Globes, MOST, REACH, far } from './globes.ts'
import type { Hand, Loose, Side } from './globes.ts'
import type { Keeper } from './keep.ts'
import { BENCH, BOOK, CAULDRON, DOOR, LAB, PLAN, SHELVES, along, alcoveSide, boardTop, sideYaw } from './plan.ts'
import type { Vec3 } from './plan.ts'
import { ELEMENTS } from './rules/catalog/index.ts'
import { elementOf } from './rules/engine.ts'
import type { Curio } from './wonders.ts'
import type { MixResult } from './rules/engine.ts'

/** What a ray or a hand is at. A place is one of the shelves' three hundred or, after those, the workbench's. */
export type Target = { kind: 'place'; place: number } | { kind: 'loose'; globe: Loose } | { kind: 'pot' } | { kind: 'book'; u: number; v: number } | { kind: 'sign'; alcove: number } | { kind: 'door' } | Curio
export type Hap =
  | { kind: 'take' | 'drop' | 'rest' | 'home' | 'break' | 'splash'; element: string; at: Vec3; side?: Side | null }
  | { kind: 'full'; element: string }
  | { kind: 'answer'; result: MixResult; fresh: boolean }
  | { kind: 'filled'; alcove: number }

const AT = ELEMENTS.length
const MIDDLE = PLAN.globe.middle
/** A ray's distance to a ball, or nothing. */
export function ballAt(from: Vec3, way: Vec3, middle: Vec3, radius: number): number | null {
  const x = middle[0] - from[0], y = middle[1] - from[1], z = middle[2] - from[2], along = x * way[0] + y * way[1] + z * way[2], off = x * x + y * y + z * z - along * along
  if (along < 0 || off > radius * radius) return null
  return along - Math.sqrt(radius * radius - off)
}
/** A ray on an upright or leaning board: how far, and where on it, from its middle. */
export function boardAt(from: Vec3, way: Vec3, middle: Vec3, right: Vec3, up: Vec3): { far: number; x: number; y: number } | null {
  const out: Vec3 = [right[1] * up[2] - right[2] * up[1], right[2] * up[0] - right[0] * up[2], right[0] * up[1] - right[1] * up[0]], d = way[0] * out[0] + way[1] * out[1] + way[2] * out[2]
  if (Math.abs(d) < 1e-5) return null
  const o: Vec3 = [middle[0] - from[0], middle[1] - from[1], middle[2] - from[2]], t = (o[0] * out[0] + o[1] * out[1] + o[2] * out[2]) / d
  if (t < 0) return null
  const p: Vec3 = [way[0] * t - o[0], way[1] * t - o[1], way[2] * t - o[2]]
  return { far: t, x: p[0] * right[0] + p[1] * right[1] + p[2] * right[2], y: p[0] * up[0] + p[1] * up[1] + p[2] * up[2] }
}
/** The page that lies open on the lectern. */
export const PAGE = (() => {
  const s = Math.sin(BOOK.yaw), c = Math.cos(BOOK.yaw), l = BOOK.lean, off = 0.004
  return { at: [BOOK.at[0] - s * Math.sin(l) * off, BOOK.at[1] + Math.cos(l) * off, BOOK.at[2] - c * Math.sin(l) * off] as Vec3, right: [c, 0, -s] as Vec3, up: [s * Math.cos(l), Math.sin(l), c * Math.cos(l)] as Vec3 }
})()

export class Laboratory {
  readonly keeper: Keeper
  readonly globes = new Globes([...SHELVES, ...BENCH])
  readonly pot = new Cauldron()
  readonly haps: Hap[] = []
  /** What the cauldron said last, for the words over it. */
  said: MixResult | null = null
  /** What else a room has that can be pointed at or touched. */
  extra: { aim(from: Vec3, way: Vec3): { target: Curio; far: number } | null; near(at: Vec3): Curio | null } | null = null
  private shown = -1; private hid: string | null = null; private risen: Loose | null = null

  constructor(keeper: Keeper) { this.keeper = keeper; this.fill(true) }
  /** Written down already, but the cauldron has not shown it yet: nobody gives it away. */
  get secret(): string | null { const { now } = this.pot; return now.stage === 'brewing' && now.result.kind === 'discovery' ? now.result.element : null }
  known(element: string) { return this.keeper.found.has(element) && this.secret !== element }
  count() { return this.keeper.found.size - (this.secret ? 1 : 0) }
  /** Puts what has been found where it belongs. */
  private fill(grown = false) {
    const { secret } = this
    if (this.shown === this.keeper.version && this.hid === secret) return
    this.shown = this.keeper.version; this.hid = secret
    const found = { has: (id: string) => this.known(id) }
    for (const e of ELEMENTS) this.globes.stand(e.slot, found.has(e.id) ? e.id : null, grown)
    // Whatever is out of its place on the bench keeps that place until it has come back.
    const hand = this.keeper.atHand(BENCH.length + 1).filter(id => id !== secret).slice(0, BENCH.length), free = BENCH.map((_, i) => AT + i), kept = new Set<string>()
    for (const place of [...free]) { const now = this.globes.standing[place]; if (now && found.has(now) && (hand.includes(now) || this.globes.isOut(place))) { kept.add(now); free.splice(free.indexOf(place), 1) } }
    const coming = hand.filter(id => !kept.has(id))
    for (const place of free) this.globes.stand(place, coming.shift() ?? null, grown)
  }
  /** The element that lives in a place, found or not. The workbench has only what is found. */
  elementAt(place: number) { return place < AT ? ELEMENTS[place]! : elementOf(this.globes.standing[place] ?? '') }

  // ---- What somebody points at
  aim(from: Vec3, way: Vec3, reach = 12): { target: Target; far: number } | null {
    let best: { target: Target; far: number } | null = null
    const see = (at: number | null, target: () => Target) => { if (at !== null && at < (best?.far ?? reach)) best = { target: target(), far: at } }
    for (const globe of this.globes.loose) if (globe.going !== 'fly') see(ballAt(from, way, [globe.at[0], globe.at[1] + MIDDLE, globe.at[2]], 0.1), () => ({ kind: 'loose', globe }))
    for (let place = AT; place < this.globes.places.length; place++) { const { at } = this.globes.places[place]!; if (this.globes.standing[place]) see(ballAt(from, way, [at[0], at[1] + 0.1, at[2]], 0.1), () => ({ kind: 'place', place })) }
    // A shelf has no gaps between its places: whoever points at a board means the nearest of them.
    const { shelf } = PLAN, half = 3 * shelf.across, low = boardTop(4) - shelf.thick, high = boardTop(0) + shelf.pitch - shelf.thick
    for (let alcove = 0; alcove < 10; alcove++) { const yaw = sideYaw(alcoveSide(alcove)), wall = boardAt(from, way, along(alcoveSide(alcove), LAB.apothem - shelf.back, 0, 0), [Math.cos(yaw), 0, -Math.sin(yaw)], [0, 1, 0]); if (!wall || Math.abs(wall.x) >= half || wall.y < low || wall.y >= high || way[0] * Math.sin(yaw) + way[2] * Math.cos(yaw) < 0) continue; const row = 4 - Math.floor((wall.y - low) / shelf.pitch), column = Math.floor(wall.x / shelf.across + 3); see(wall.far, () => ({ kind: 'place', place: alcove * 30 + Math.max(0, Math.min(4, row)) * 6 + column })) }
    see(ballAt(from, way, [0, 0.62, 0], 0.5), () => ({ kind: 'pot' }))
    const page = boardAt(from, way, PAGE.at, PAGE.right, PAGE.up)
    if (page && Math.abs(page.x) < BOOK.width / 2 && Math.abs(page.y) < BOOK.height / 2) see(page.far - 0.05, () => ({ kind: 'book', u: page.x / BOOK.width + 0.5, v: 0.5 - page.y / BOOK.height }))
    for (let alcove = 0; alcove < 10; alcove++) { const yaw = sideYaw(alcoveSide(alcove)), sign = boardAt(from, way, along(alcoveSide(alcove), LAB.apothem - PLAN.shelf.depth, 0, 1.925), [Math.cos(yaw), 0, -Math.sin(yaw)], [0, 1, 0]); if (sign && Math.abs(sign.x) < 0.45 && Math.abs(sign.y) < 0.055) see(sign.far - 0.1, () => ({ kind: 'sign', alcove })) }
    const door = boardAt(from, way, [DOOR[0], 1, DOOR[2]], [-1, 0, 0], [0, 1, 0]); if (door && Math.abs(door.x) < 0.48 && Math.abs(door.y) < 1) see(door.far, () => ({ kind: 'door' }))
    const more = this.extra?.aim(from, way); if (more) see(more.far, () => more.target)
    return best
  }
  /** What an open hand would close on. */
  near(at: Vec3, reach = REACH): Target | null {
    let best: { target: Target; far: number } | null = null
    const see = (to: Vec3, target: Target) => { const d = far(at, [to[0], to[1] + MIDDLE * 0.8, to[2]]); if (d < (best?.far ?? reach)) best = { target, far: d } }
    for (const globe of this.globes.loose) if (globe.going !== 'fly') see(globe.at, { kind: 'loose', globe })
    this.globes.places.forEach((p, place) => { if (this.globes.has(place)) see(p.at, { kind: 'place', place }) })
    return (best as { target: Target } | null)?.target ?? this.extra?.near(at) ?? null
  }

  // ---- What somebody does
  /** Closes a hand on it, wherever it is. */
  grab(target: Target | null, side: Side): boolean {
    if (target?.kind === 'place') return !!this.globes.take(target.place, side)
    if (target?.kind === 'loose') { if (target.globe === this.risen) this.risen = null; return this.globes.catch(target.globe, side) }
    return false
  }
  letGo(side: Side) { this.globes.letGo(side) }
  /** Into the cauldron without carrying it there. */
  toPot(target: Target): boolean {
    if (!this.pot.open) return false
    if (target.kind === 'place') return !!this.globes.toPot(target.place)
    if (target.kind === 'loose') { if (target.globe === this.risen) this.risen = null; this.globes.send(target.globe, 'fly'); return true }
    return false
  }
  /** By name, for the book, the page and the keyboard. */
  brewByName(element: string): boolean { const e = elementOf(element); if (!e || !this.known(element) || !this.pot.open) return false; return this.globes.has(e.slot) ? this.toPot({ kind: 'place', place: e.slot }) : !!this.globes.sendNew(element, SHELVES[e.slot]!.at) }
  summon(element: string, side: Side): boolean { const e = elementOf(element); if (!e || !this.known(element)) return false; return !!(this.globes.has(e.slot) ? this.globes.take(e.slot, side) : this.globes.summon(element, side, SHELVES[e.slot]!.at)) }
  /** For whoever would rather not throw things. */
  smashByName(element: string): boolean { const e = elementOf(element), globe = e && (this.globes.has(e.slot) ? this.globes.toPot(e.slot) : null); if (!globe) return false; this.globes.smash(globe); return true }
  takeBack(): string | null { return this.pot.takeBack() }
  leave() { this.pot.now = { stage: 'empty' }; this.risen = null; this.said = null; this.globes.settle(); this.haps.length = 0 }

  update(seconds: number, hands: readonly Hand[]) {
    this.globes.update(seconds, hands)
    for (const news of this.globes.news.splice(0)) {
      if (news.kind === 'break') { this.keeper.smash(); this.haps.push({ kind: 'break', element: news.element, at: news.at }) }
      else if (news.kind === 'splash') {
        const early = this.pot.now.stage === 'showing' ? this.risen : null
        if (this.pot.add(news.element, (a, b) => this.keeper.brew(a, b))) { if (early) { this.globes.send(early, 'home'); this.risen = null } this.haps.push({ kind: 'splash', element: news.element, at: news.at }) }
        // Two are boiling already: it comes back out the way it went in.
        else { const e = elementOf(news.element)!, back = this.globes.rise(news.element, this.globes.isOut(e.slot) ? null : e.slot); this.globes.send(back, 'home'); this.haps.push({ kind: 'full', element: news.element }) }
      } else this.haps.push(news)
    }
    const brew = this.pot.update(seconds)
    if (brew === 'answer' && this.pot.now.stage === 'showing') {
      const { result } = this.pot.now; this.said = result
      if ('element' in result) {
        const e = elementOf(result.element)!, fresh = result.kind === 'discovery'
        this.risen = this.globes.rise(e.id, fresh ? e.slot : null)
        if (fresh && ELEMENTS.filter(o => o.collection === e.collection).every(o => this.keeper.found.has(o.id))) this.haps.push({ kind: 'filled', alcove: e.alcove })
      }
      this.haps.push({ kind: 'answer', result, fresh: result.kind === 'discovery' })
    }
    if (brew === 'done') { this.said = null; if (this.risen && this.globes.loose.includes(this.risen)) this.globes.send(this.risen, 'home'); this.risen = null }
    this.fill()
  }
  /** Never more than this many globes about at once. */
  static readonly most = MOST
  static readonly pot = CAULDRON
}
