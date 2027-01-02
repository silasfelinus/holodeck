// Which move, when, and how big (Conductor resonance-worlds t-013). A phrase is
// four eights; each eight pairs a lower half with an upper half, and comes back
// mirrored before something new does, as a dancer would build it. A new part of
// the song brings new moves, a rise lifts her, and a drop sets her off. She
// remembers what she has done, so an album goes by without a phrase coming back.
import { FLOURISHES, DROPS, HIP, HIP_ELBOW, LOWERS, UPPERS, Counts, climb } from './moves.ts'
import type { Moment, Move, Slug, Touch } from './moves.ts'
import { B, LEFT, LOWER, POSE_SIZE, RIGHT, S, TRAILING, UPPER, arm, atEase, blend, mirror } from './pose.ts'
import type { Pose } from './pose.ts'

export const TOUCH: Record<Slug, Touch> = {
  // Serendipity snaps into a pose and springs a little past it.
  serendipity: { hold: 0.3, spring: 0.22, bounce: 1.1, hips: 1.2, step: 1.1 },
  // Sabrina flows from one to the next, low and unhurried, and lets her hips do the talking.
  sabrina: { hold: 0.1, spring: 0.05, bounce: 0.45, hips: 1.6, step: 0.9 },
}
/** Anything she can be more or less fond of. */
type Liked = { id: string; likes: Record<Slug, number> }
/** Who a dancer is: how she moves, what she likes, and what a drop does to her. */
export type Style = {
  id: string
  touch: Touch
  /** How fond she is of a move; 0 is never. */
  likes: (move: Liked) => number
  drops: readonly Moment[]
  /** The biggest she dances, 0 to 1; 1 when left out. */
  most?: number
  /** How far behind the count she is, in counts; 0 when left out. */
  late?: number
}
/** A sister's own style. */
export const styleOf = (slug: Slug): Style => ({ id: slug, touch: TOUCH[slug], likes: move => move.likes[slug], drops: DROPS[slug] })
export const EIGHT = 8
/** How far behind the count her head and hands arrive, in counts. */
const LAG = 0.1
/** A pair of moves is not danced again for this many counts if there is any other. */
const FRESH = 3000

/** One eight of dancing. */
export type Eight = {
  lower: Move
  upper: Move
  flipLower: boolean
  flipUpper: boolean
  /** The variation: which hand rests on her hip, how wide her arms go, which way she turns to and leans. */
  rest: 'none' | 'left' | 'right'
  reach: number
  toward: number
  lean: number
}
export type Phrase = Eight[]
/** Where an eight stands in the song, and how fast each half of it goes: settled when it is planned, so it never changes under her. */
type Placed = { eight: Eight; start: number; length: number; rates: [number, number] }

/** A small, repeatable source of chance. */
export function chance(seed: number): () => number {
  let a = seed >>> 0
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
const smooth = (t: number) => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x) }

/** The same phrase for a sister facing her like a mirror. */
export const mirrored = (phrase: Phrase): Phrase => phrase.map(e => ({ ...e, flipLower: !e.flipLower, flipUpper: !e.flipUpper, toward: -e.toward, lean: -e.lean,
  rest: e.rest === 'none' ? 'none' : e.rest === 'left' ? 'right' : 'left' }))

export class Dancer {
  readonly style: Style
  /** How she stands this frame. */
  readonly pose: Pose = atEase()
  private readonly random: () => number
  private readonly counts: Counts
  private readonly used = new Map<string, number>()
  private lowers: Move[] = []
  private uppers: Move[] = []
  private queue: Placed[] = []
  private moment: { moment: Moment; start: number; flip: boolean } | null = null
  private readonly spare = [0, 1, 2, 3, 4].map(() => new Float64Array(POSE_SIZE))
  private readonly late: Pose = atEase()
  /** What a change of plan would have made her jump by, let go over most of a count. */
  private readonly slack = new Float64Array(POSE_SIZE)
  private readonly was: Pose = atEase()
  private changed = false
  private changedAt = -Infinity

  constructor(who: Slug | Style, seed: number) { this.style = typeof who === 'string' ? styleOf(who) : who; this.random = chance(seed); this.counts = new Counts(this.style.touch) }
  /** Whether all of it is hers to dance, so that she can be given someone else's phrase. */
  knows(moves: readonly Liked[]) { return moves.every(move => this.style.likes(move) > 0) }
  private sized(level: number) { return Math.min(level, this.style.most ?? 1) }

  /** What she is dancing now, in words, for tests and for a curious person. */
  get now(): { lower: string; upper: string; moment: string | null } | null {
    const e = this.queue[0]?.eight
    return e ? { lower: e.lower.id, upper: e.upper.id, moment: this.moment?.moment.id ?? null } : null
  }
  /** The moment she is in the middle of, and how far through it she is, 0 to 1. */
  marking(at: number): { moment: Moment; through: number } | null {
    const { moment } = this; if (!moment) return null
    const through = (at - (this.style.late ?? 0) - moment.start) / moment.moment.counts
    return through > 0 && through < 1 ? { moment: moment.moment, through } : null
  }
  /** The count at which what she has planned runs out. */
  get until() { const last = this.queue.at(-1); return last ? last.start + last.length : -Infinity }

  private pick<T extends Liked & { from?: number; to?: number }>(list: readonly T[], count: number, level: number, skip: readonly T[] = []): T {
    let sum = 0
    const weights = list.map(item => {
      const over = Math.max(0, (item.from ?? 0) - level, level - (item.to ?? 1))
      const since = count - (this.used.get(item.id) ?? -Infinity)
      const w = skip.includes(item) ? 0 : this.style.likes(item) * Math.exp(-over * over * 60) * (0.04 + 0.96 * (1 - Math.exp(-since / 70)))
      sum += w; return w
    })
    let at = this.random() * sum
    for (let i = 0; i < list.length; i++) { at -= weights[i]!; if (at < 0 && weights[i]) return list[i]! }
    // Nothing new is left: of what she does at all, the one she likes best.
    return list.reduce((best, item) => this.style.likes(item) > this.style.likes(best) ? item : best)
  }
  /** Another part of the song: other moves to draw from. */
  refresh(count: number, want: number) {
    const level = this.sized(want)
    this.lowers = []; this.uppers = []
    for (let i = 0; i < 4; i++) this.lowers.push(this.pick(LOWERS, count, level, this.lowers))
    for (let i = 0; i < 5; i++) this.uppers.push(this.pick(UPPERS, count, level, this.uppers))
  }
  private eight(count: number, level: number, not: readonly Eight[]): Eight {
    const fits = (m: Move) => level > m.from - 0.12 && level < m.to + 0.12
    let lowers = this.lowers.filter(m => fits(m) && !not.some(e => e.lower === m)), uppers = this.uppers.filter(m => fits(m) && !not.some(e => e.upper === m))
    // The song has outgrown what this part began with.
    if (!lowers.length) { const m = this.pick(LOWERS, count, level, not.map(e => e.lower)); this.lowers.push(m); lowers = [m] }
    if (!uppers.length) { const m = this.pick(UPPERS, count, level, not.map(e => e.upper)); this.uppers.push(m); uppers = [m] }
    const together = (some: readonly Move[], others: readonly Move[]) => some.flatMap(lower => others.map(upper => ({ lower, upper, since: count - (this.used.get(lower.id + '+' + upper.id) ?? -Infinity) })))
    let fresh = together(lowers, uppers).filter(p => p.since > FRESH)
    if (!fresh.length) {
      // This part of the song has used up its pairs: take what she has left alone the longest, out of everything that fits.
      const fair = (m: Move) => this.style.likes(m) >= 0.3 && fits(m), longest = (pairs: typeof fresh) => pairs.sort((a, b) => b.since - a.since).slice(0, 5)
      fresh = longest(together(LOWERS.filter(m => fair(m) && !not.some(e => e.lower === m)), UPPERS.filter(m => fair(m) && !not.some(e => e.upper === m))))
      // Someone in a long gown knows few steps, and the song may leave her one: then a step comes back sooner.
      if (!fresh.length) { const hers = (m: Move) => this.style.likes(m) > 0; fresh = longest(together(LOWERS.filter(hers), UPPERS.filter(hers))) }
    }
    const { lower, upper } = fresh[Math.floor(this.random() * fresh.length)]!, r = this.random
    return { lower, upper, flipLower: r() < 0.5, flipUpper: r() < 0.5, rest: upper.pair || r() > 0.3 ? 'none' : r() < 0.5 ? 'left' : 'right',
      reach: 0.86 + 0.2 * r(), toward: (r() - 0.5) * 0.5, lean: (r() - 0.5) * 0.1 }
  }
  /** Four eights: one that comes back mirrored, and one or two that answer it. */
  compose(count: number, want: number): Phrase {
    const level = this.sized(want)
    if (!this.lowers.length) this.refresh(count, level)
    const [a] = [this.eight(count, level, [])], again = mirrored([a])[0]!
    this.note([a], count)
    const b = this.eight(count, level, [a]); this.note([b], count)
    const shape = this.random()
    if (shape < 0.4) return [a, again, b, mirrored([b])[0]!]
    if (shape < 0.7) return [a, b, again, mirrored([b])[0]!]
    const c = this.eight(count, level, [a, b]); this.note([c], count)
    return shape < 0.85 ? [a, again, b, c] : [a, b, again, c]
  }
  /** Remembers what was danced, her own or her sister's. */
  note(phrase: Phrase, count: number) {
    for (const { lower, upper } of phrase) for (const id of [lower.id, upper.id, lower.id + '+' + upper.id]) this.used.set(id, count)
  }
  /** Puts a phrase to work from `start`; what is under way is left within a count. */
  dance(phrase: Phrase, start: number, extra = 0, pace = 100) {
    const rate = (move: Move) => move.fast && pace > move.fast ? 0.5 : 1
    this.changed ||= this.queue.some(p => p.start >= start)
    this.queue = this.queue.filter(p => p.start < start)
    const last = this.queue.at(-1)
    if (last) { this.changed ||= last.start + last.length !== start; last.length = start - last.start }
    for (const [i, eight] of phrase.entries()) {
      const length = EIGHT + (i === phrase.length - 1 ? extra : 0)
      this.queue.push({ eight, start, length, rates: [rate(eight.lower), rate(eight.upper)] }); start += length
    }
  }
  flourish(start: number, level: number, which?: Moment, flip = this.random() < 0.5): { moment: Moment; flip: boolean } {
    const moment = which ?? this.pick(FLOURISHES, start, level), way = flip && !moment.handed
    this.used.set(moment.id, start); this.moment = { moment, start, flip: way }; this.changed = true
    return { moment, flip: way }
  }
  drop(start: number) { this.flourish(start, 1, this.pick(this.style.drops, start, 1)) }
  /** Forgets the plan, not what she has already danced. */
  rest() { this.queue = []; this.moment = null; this.lowers = []; this.uppers = []; this.changedAt = -Infinity }

  private drawEight({ eight: e, start, rates }: Placed, count: number, level: number, out: Pose) {
    const [, , , raw, flat] = this.spare as [Pose, Pose, Pose, Pose, Pose], c = this.counts
    atEase(out)
    for (const [move, flip, channels] of [[e.lower, e.flipLower, LOWER], [e.upper, e.flipUpper, UPPER]] as const) {
      atEase(raw)
      c.t = (count - start) * rates[channels === LOWER ? 0 : 1]
      move.draw(raw, c)
      if (channels === UPPER && e.rest !== 'none') arm(raw, (e.rest === 'left') !== flip ? LEFT : RIGHT, HIP, HIP_ELBOW)
      if (flip) { mirror(raw, flat); blend(out, flat, 1, channels) } else blend(out, raw, 1, channels)
    }
    // Smaller in a quiet passage. Hands stay nearly where the move puts them, or a hand on her hip would hang in the air.
    const size = 0.62 + 0.42 * level, hands = Math.min(1, 0.88 + 0.16 * level) * (e.reach > 1 ? 1 : 0.92 + 0.08 * e.reach)
    atEase(raw)
    for (let i = 0; i < POSE_SIZE; i++) {
      const isHand = i >= S('hx', LEFT) && i <= S('hz', LEFT) || i >= S('hx', RIGHT) && i <= S('hz', RIGHT)
      out[i] = raw[i]! + (out[i]! - raw[i]!) * (isHand ? hands : size)
    }
    out[B.cYaw]! += e.toward * 0.6; out[B.hYaw]! += e.toward * 0.35; out[B.pYaw]! += e.toward * 0.35
    out[B.cRoll]! += e.lean; out[B.hRoll]! += e.lean
  }
  private sample(count: number, level: number, build: number, out: Pose) {
    const [next, extra, flat] = this.spare as [Pose, Pose, Pose, Pose, Pose], c = this.counts
    const now = this.queue[0]
    if (!now) { atEase(out); return }
    this.drawEight(now, count, level, out)
    const after = this.queue[1], left = after ? after.start - count : Infinity
    // The last count of a move goes into the first pose of the next, and lands on it.
    if (after && left < 1) { this.drawEight(after, count, level, next); blend(out, next, smooth(1 - left)) }
    if (build > 0) { atEase(extra); c.t = count; climb(extra, build, c); blend(out, extra, smooth(build * 1.6)) }
    if (this.moment) {
      const { moment, start, flip } = this.moment, at = (count - start) / moment.counts
      if (at > 0 && at < 1) {
        atEase(extra); c.t = count - start
        const much = moment.draw(extra, at, c)
        if (flip) { mirror(extra, flat); blend(out, flat, much) } else blend(out, extra, much)
      }
    }
  }
  /** Moves her to this count. `strike` is a snare or a chord just now, 0 to 1. */
  update(at: number, want: number, build: number, strike: number) {
    const level = this.sized(want), count = at - (this.style.late ?? 0)
    while (this.queue.length > 1 && count >= this.queue[1]!.start) this.queue.shift()
    if (this.moment && count > this.moment.start + this.moment.moment.counts + LAG) this.moment = null
    const { pose, late, was, slack } = this
    was.set(pose)
    this.sample(count, level, build, pose)
    this.sample(count - LAG, level, build, late)
    // A foot that moves over the floor is lifted off it, however it came to move.
    for (const side of [LEFT, RIGHT] as const) {
      const out = S('fx', side), ahead = S('fz', side), up = S('fy', side)
      const far = Math.hypot(pose[out]! - late[out]!, pose[ahead]! - late[ahead]!)
      pose[up]! += 0.05 * smooth(far / 0.035) * Math.max(0, 1 - pose[up]! * 12)
    }
    for (const i of TRAILING) pose[i] = late[i]!
    pose[B.hPitch]! += 0.05 * level * (0.5 + 0.5 * Math.cos(2 * Math.PI * (count - LAG)))
    pose[B.cPitch]! -= 0.035 * strike * level
    if (this.changed) {
      this.changed = false; this.changedAt = count
      for (let i = 0; i < POSE_SIZE; i++) slack[i] = was[i]! - pose[i]!
      // The short way back from a turn that was cut off.
      slack[B.turn] = Math.atan2(Math.sin(slack[B.turn]!), Math.cos(slack[B.turn]!))
    }
    const left = 1 - smooth((count - this.changedAt) / 0.8)
    if (left > 0) for (let i = 0; i < POSE_SIZE; i++) pose[i]! += slack[i]! * left
  }
}
