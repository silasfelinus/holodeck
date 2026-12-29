// The sisters as resident DJs (Conductor resonance-worlds t-014): who has the
// desk, who keeps her company, who is down on the floor, and what each does
// about whoever comes in. The dancing is the troupe's; this takes it to a
// booth, gives their hands something to do there, and walks them between the
// desk and the floor. Pure: time, music and one visitor in, bodies and a desk out.
import type { Resonance } from '../resonance/engine.ts'
import { AT_DESK, FLOOR, SIDE, backstage, height, way } from './booth.ts'
import type { DeskState, Spot } from './booth.ts'
import { DESK_MOVES, GREETINGS, Hands, IDLES, SIDE_MOVES, WIND_UP } from './console.ts'
import type { DeskMove, Greeting } from './console.ts'
import { TOUCH, chance } from './dancer.ts'
import { Counts, UPPERS } from './moves.ts'
import type { Moment, Slug } from './moves.ts'
import { B, LEFT, POSE_SIZE, RIGHT, S, UPPER, atEase, blend, mirror } from './pose.ts'
import type { Pose } from './pose.ts'
import type { Held } from './rig.ts'
import type { Troupe } from './troupe.ts'
import { Walker } from './walk.ts'

const smooth = (t: number) => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x) }
const near01 = (v: number) => Math.max(0, Math.min(1, v))
/** Dances that go well behind a desk: whatever keeps the hands over it. */
const OVER_THE_DESK = new Set(['overhead-sway', 'raise-the-roof', 'point-it-out', 'clap-along', 'one-arm-high', 'frame-the-face', 'velvet-arms', 'through-her-hair', 'grand-reveal', 'hands-on-hips'])
const DANCES: readonly DeskMove[] = UPPERS.filter(m => OVER_THE_DESK.has(m.id)).map(m => ({ ...m, draw: (p: Pose, c: Counts) => m.draw(p, c) }))
/** Counts that an arrangement lasts, at least and at most: both at the desk, and one of them down on the floor. */
const SET = { together: [96, 192], apart: [56, 96] } as const
/** How near a visitor is noticed, and how far off they have gone, in metres from the booth. */
const HELLO = 6.5, GONE = 9.5
/** They come out when somebody is this near, and are put away when nobody is. */
export const COMES = 25, LEAVES = 44

export type Visitor = { x: number; z: number; /** How far off the ground their eyes are, in metres. */ y: number }
export type Place = 'away' | 'desk' | 'floor'
type Plan = { move: DeskMove; start: number }

/** One sister at work. */
export class Resident {
  readonly slug: Slug
  readonly walker: Walker
  /** Where she is, or is on her way to. */
  place: Place = 'away'
  /** Leaving for good, by the back. */
  leaving = false
  /** How she stands, and both hands on what they hold: her own left, up and ahead, in metres. */
  readonly pose: Pose = atEase()
  readonly held: [Held, Held] = [0, 1].map(() => ({ at: [0, 1, 0.3], along: [0, 0, 1], much: 0 })) as unknown as [Held, Held]
  /** How much of her this decides, 0 to 1; the rest is her own idling. */
  much = 0
  /** Height of her hips and how large she is drawn, from her own model. */
  leg = 1
  size = 1
  readonly hands = new Hands()
  private readonly spare = new Hands()
  private readonly climbing = new Hands()
  private readonly counts: Counts
  private readonly used = new Map<string, number>()
  private readonly random: () => number
  private plan: Plan | null = null
  private idle: Plan | null = null
  private greeting: { moment: Moment; start: number; flip: boolean } | null = null
  private readonly poses = [0, 1, 2, 3].map(() => new Float64Array(POSE_SIZE)) as [Pose, Pose, Pose, Pose]
  private loose = 0
  /** A spin that began while she was walking is not finished on the spot. */
  private noSpin = false
  private wound = 0
  /** What a change of plan would have made her jump by, let go over half a second. */
  private readonly slack = new Float64Array(POSE_SIZE)
  private readonly slackHands = [0, 1].map(() => new Float64Array(7)) as [Float64Array, Float64Array]
  private readonly was: Pose = atEase()
  private readonly wasHands = [0, 1].map(() => new Float64Array(7)) as [Float64Array, Float64Array]
  private doingWas = ''
  private changedAt = -Infinity

  constructor(slug: Slug, seed: number) { this.slug = slug; this.walker = new Walker(slug); this.random = chance(seed); this.counts = new Counts(TOUCH[slug]) }
  /** On which side of the desk she is. */
  get side(): 1 | -1 { const { x } = this.walker.goal; return this.place !== 'desk' || Math.abs(x) < 0.05 ? SIDE[this.slug] : x > 0 ? 1 : -1 }
  /** At her place behind the desk, with both feet there. */
  get working() { return this.place === 'desk' && this.walker.moving < 0.5 && this.walker.left < 0.3 }
  get doing(): string | null { return this.greeting ? this.greeting.moment.id : this.place !== 'desk' ? null : this.plan?.move.id ?? this.idle?.move.id ?? null }
  greet(what: Greeting | Moment, clock: number) { this.greeting = { moment: typeof what === 'string' ? GREETINGS[what][this.slug] : what, start: clock, flip: this.random() < 0.5 } }

  private pick(list: readonly DeskMove[], count: number, level: number): DeskMove {
    let sum = 0
    const weights = list.map(m => {
      const over = Math.max(0, m.from - level, level - m.to), since = count - (this.used.get(m.id) ?? -Infinity)
      const w = m === this.plan?.move || m === this.idle?.move ? 0 : m.likes[this.slug] * Math.exp(-over * over * 60) * (0.03 + 0.97 * (1 - Math.exp(-since / 60)))
      sum += w; return w
    })
    let at = this.random() * sum
    for (let i = 0; i < list.length; i++) { at -= weights[i]!; if (at < 0 && weights[i]) return list[i]! }
    return list[0]!
  }
  /** Chooses what the next eights at the desk are. `lead` has the set. */
  next(count: number, level: number, lead: boolean) {
    const list = lead ? this.random() < 0.72 ? DESK_MOVES : DANCES : this.random() < 0.4 ? SIDE_MOVES : DANCES, move = this.pick(list, count, level)
    this.used.set(move.id, count); this.plan = { move, start: Math.floor(count) }
  }
  get planned() { return this.plan ? this.plan.start : -Infinity }
  forget() { this.plan = null }

  private lay({ move, start }: Plan, count: number, pace: number, pose: Pose, hands: Hands, x: number, side: 1 | -1) {
    const c = this.counts, [, , flat] = this.poses
    atEase(flat); hands.clear(); c.t = (count - start) * (move.fast && pace > move.fast ? 0.5 : 1)
    // Moves are written for a deck on her left, which is where it is on the side below zero.
    move.draw(flat, c, hands, side < 0 ? x : -x)
    if (side < 0) pose.set(flat); else { mirror(flat, pose); hands.mirror() }
  }
  /** After a change of plan she goes on from where she was. */
  private settle(clock: number, key: string) {
    const { pose, hands, slack, was, slackHands, wasHands } = this
    if (key !== this.doingWas) {
      this.doingWas = key; this.changedAt = clock
      for (let i = 0; i < POSE_SIZE; i++) slack[i] = i === B.turn ? 0 : was[i]! - pose[i]!
      hands.on.forEach((hand, side) => { const now = [...hand.at, ...hand.along, hand.much], old = wasHands[side]!; for (let i = 0; i < 7; i++) slackHands[side]![i] = i < 6 && !(hand.much && old[6]) ? 0 : old[i]! - now[i]!; if (!hand.much && old[6]) this.stay[side] = [...old.slice(0, 6)]; else this.stay[side] = null })
    }
    const left = 1 - smooth((clock - this.changedAt) / 0.5)
    if (left > 0) {
      for (let i = 0; i < POSE_SIZE; i++) pose[i]! += slack[i]! * left
      hands.on.forEach((hand, side) => {
        const by = slackHands[side]!, stay = this.stay[side]
        // A hand on its way off something leaves from there.
        if (stay && !hand.much) for (let i = 0; i < 3; i++) { hand.at[i] = stay[i]!; hand.along[i] = stay[i + 3]! }
        else if (hand.much) for (let i = 0; i < 3; i++) { hand.at[i]! += by[i]! * left; hand.along[i]! += by[i + 3]! * left }
        hand.much = near01(hand.much + by[6]! * left)
      })
    }
    was.set(pose); hands.on.forEach((hand, side) => wasHands[side]!.set([...hand.at, ...hand.along, hand.much]))
  }
  private readonly stay: [number[] | null, number[] | null] = [null, null]

  /** Moves her to now. `clock` is seconds; `dance` is what the troupe has her doing. */
  update(clock: number, seconds: number, dance: Pose, dancing: number, inMoment: boolean, count: number, pace: number, level: number, build: number) {
    const { walker, pose, hands, poses: [upper] } = this, side = this.side, x = walker.x
    walker.update(seconds, dancing > 0.3 && pace ? 60 / pace : null)
    if (this.place === 'away') { this.much = 0; return }
    const atDesk = this.place === 'desk' && !this.leaving, { spare, plan } = this
    hands.clear()
    pose.set(dance)
    if (atDesk) {
      const slow = clock * 1.05
      if (!this.idle || slow - this.idle.start >= 16) { const move = this.pick(IDLES, 1e6 + slow, 0.5); this.used.set(move.id, 1e6 + slow); this.idle = { move, start: Math.floor(slow) } }
      this.lay(this.idle, slow, 0, pose, hands, x, side)
      if (dancing > 0) {
        // Room behind a desk is short: the same steps, smaller.
        const step = this.poses[1]; step.set(dance)
        for (const s of [LEFT, RIGHT] as const) { step[S('fx', s)]! *= 0.45; step[S('fz', s)]! *= 0.35 }
        step[B.px]! *= 0.7; step[B.pz]! *= 0.35
        if (plan) {
          this.lay(plan, count, pace, upper, spare, x, side); blend(step, upper, 1, UPPER)
          // Climbing, she winds it up; at the very top, and in every flourish, the hands let go.
          this.wound += ((build > 0.25 && !inMoment ? 1 : 0) - this.wound) * Math.min(1, seconds / 0.25)
          if (this.wound > 0.01) { const { climbing } = this; this.lay({ move: WIND_UP, start: 0 }, build * 7.9, 0, upper, climbing, x, side); blend(step, upper, this.wound, UPPER); spare.toward(climbing, this.wound) }
          const { loose } = this
          if (loose > 0) { blend(step, dance, loose, UPPER); for (const h of spare.on) h.much *= 1 - loose }
          hands.toward(spare, dancing)
        } else blend(step, pose, 1, UPPER)
        blend(pose, step, dancing)
      }
      const free = inMoment ? 1 : smooth((build - 0.72) / 0.2)
      this.loose += (free - this.loose) * Math.min(1, seconds / (free > this.loose ? 0.12 : 0.25))
    }
    this.settle(clock, atDesk ? `${side} ${this.idle!.start} ${plan?.start}` : 'off')
    // --- a word to whoever is there
    if (this.greeting) {
      const { moment, start, flip } = this.greeting, t = (clock - start) * 1.9, at = t / moment.counts
      if (at >= 1) this.greeting = null
      else if (at > 0) {
        const [, , flat, turned] = this.poses; atEase(flat); this.counts.t = t
        const much = moment.draw(flat, at, this.counts)
        if (flip) { mirror(flat, turned); blend(pose, turned, much, UPPER) } else blend(pose, flat, much, UPPER)
        for (const h of hands.on) h.much *= 1 - much
      }
    }
    this.noSpin = inMoment && (this.noSpin || walker.moving > 0)
    if (this.noSpin) pose[B.turn] = 0
    walker.draw(pose, this.leg * this.size)
    for (const h of hands.on) h.much *= 1 - smooth(walker.moving * 1.6)
    if (hands.on[side < 0 ? LEFT : RIGHT].much < 0.6) hands.scratch = null
    if (hands.on[side < 0 ? RIGHT : LEFT].much < 0.6) hands.channel = hands.knob = hands.cross = null
    this.reach()
    const want = atDesk ? 1 : Math.max(dancing, smooth(walker.moving), this.greeting ? 1 : 0)
    this.much += Math.sign(want - this.much) * Math.min(Math.abs(want - this.much), seconds / 0.35)
  }
  /** Where the desk is from where she stands. */
  private reach() {
    const { walker: { x, z, yaw }, size } = this, sin = Math.sin(yaw), cos = Math.cos(yaw), low = height(x, z)
    this.hands.on.forEach((hand, i) => {
      const held = this.held[i]!, dx = hand.at[0] - x, dz = hand.at[2] - z, [ax, ay, az] = hand.along
      held.much = hand.much
      held.at = [-(dx * cos - dz * sin) / size, (hand.at[1] + height(0, 0) - low) / size, (dx * sin + dz * cos) / size]
      held.along = [-(ax * cos - az * sin), ay, ax * sin + az * cos]
    })
  }
}
/** Everything about the booth, frame by frame. */
export class Residency {
  readonly residents: Record<Slug, Resident>
  readonly desk: DeskState = { platters: [0, 0], channels: [0.7, 0.7], knobs: [0.5, 0.5], cross: 0.5 }
  /** Who has the set now; null when nobody is at the desk. */
  lead: Slug | null = null
  private readonly troupe: Troupe
  private readonly random: () => number
  private cast: readonly Slug[] = []
  private clock = 0
  private count = 0
  /** Count at which the present arrangement began, and who is meant to be on the floor in it. */
  private since = -Infinity
  private down = new Set<Slug>()
  private asked = new Map<Slug, { place: Place; until: number }>()
  private quiet = 0
  private open = false
  private met = false
  private readonly metAt: Record<Greeting, number> = { hello: -Infinity, cheer: -Infinity, bye: -Infinity }
  private queue: { slug: Slug; at: number; what: Greeting | Moment }[] = []
  private entering = new Map<Slug, number>()
  private onFloor = 0
  private build = 0
  /** How much a visitor's head is going, in metres a second, over and above getting somewhere. */
  private sway = 0
  private seen: { x: number; y: number; z: number; vx: number; vy: number; vz: number } | null = null
  private readonly offsets: [number, number] = [0, 0]

  /** A booth that is seen from further off than most has them out sooner. */
  comes = COMES
  constructor(troupe: Troupe, seed = Math.floor(Math.random() * 2 ** 31)) {
    this.troupe = troupe; this.random = chance(seed)
    this.residents = { serendipity: new Resident('serendipity', seed ^ 0x1d5e), sabrina: new Resident('sabrina', seed ^ 0x2ca5) }
  }
  private all() { return Object.values(this.residents) }
  /** Whoever is asked for by this visitor and allowed here. */
  book(cast: readonly Slug[]) { if (cast.join() !== this.cast.join()) { this.cast = [...cast]; this.down.clear(); this.asked.clear(); this.since = this.count } }
  /** Nobody is here to see it. */
  close() { this.open = false; this.met = false; this.entering.clear(); this.queue = []; this.asked.clear(); this.down.clear(); this.lead = null; for (const r of this.all()) { r.place = 'away'; r.leaving = false; r.much = 0; r.forget() } }

  /** Somebody pointed at her and pressed: down to the floor with them, or back to work. */
  press(slug: Slug): Place | null {
    const r = this.residents[slug]
    if (r.place === 'away' || r.leaving || !this.cast.includes(slug)) return null
    const place: Place = r.place === 'desk' ? 'floor' : 'desk'
    this.asked.set(slug, { place, until: this.clock + (place === 'floor' ? 75 : 20) })
    r.greet(place === 'floor' ? 'hello' : 'bye', this.clock)
    return place
  }

  private spot(r: Resident, place: Place, visitor: Visitor | null = null): Spot {
    const s = SIDE[r.slug]
    if (place === 'away') return backstage(r.slug)
    if (place === 'desk') {
      const alone = !this.all().some(o => o !== r && o.place === 'desk' && !o.leaving)
      // By herself she goes from one deck to the other.
      const at = alone ? AT_DESK.alone * (Math.floor(this.count / 32) % 2 ? -s : s) : AT_DESK.shared * s
      return { x: at, z: AT_DESK.z, yaw: 0 }
    }
    const [fx, fz] = FLOOR.at, together = this.all().some(o => o !== r && o.place === 'floor')
    if (!visitor || Math.hypot(visitor.x - fx, visitor.z - fz) > FLOOR.radius + 2.2) return { x: fx + s * (together ? 0.85 : 0.35), z: fz + 0.2, yaw: -s * 0.3 }
    // An arm's length and a bit from them, on her own side and toward the desk, on the floor.
    const away = 1.5, a = Math.atan2(s * (together ? 1 : 0.55), -0.8), x = visitor.x + Math.sin(a) * away, z = visitor.z + Math.cos(a) * away, dx = x - fx, dz = z - fz, far = Math.hypot(dx, dz), k = far > FLOOR.radius ? FLOOR.radius / far : 1
    let px = fx + dx * k, pz = Math.max(1.75, fz + dz * k)
    // Never on top of anybody.
    const gap = Math.hypot(px - visitor.x, pz - visitor.z)
    if (gap < 1.05) { const w = gap || 1; px = visitor.x + (px - visitor.x) / w * 1.05 + (gap ? 0 : s); pz = visitor.z + (pz - visitor.z) / w * 1.05 }
    return { x: px, z: pz, yaw: Math.atan2(visitor.x - px, visitor.z - pz) }
  }
  private send(r: Resident, place: Place, visitor: Visitor | null = null) {
    const from = r.place, name = (p: Place) => p === 'away' ? 'backstage' as const : p
    if (place === 'away') { r.leaving = true; r.walker.go(way(r.slug, name(from), 'backstage'), this.spot(r, 'away')); return }
    // Half way up the ramp and called back, she turns round there.
    const back = r.leaving; r.leaving = false; r.place = place
    r.walker.go(back ? way(r.slug, 'backstage', name(place)) : way(r.slug, name(from), name(place)), this.spot(r, place, visitor)); r.forget()
  }
  /** Who should be where in the next part of the evening. */
  private arrange() {
    const { cast } = this
    this.since = this.count
    if (cast.length < 2) { const only = cast[0]; const was = this.down.size > 0; this.down.clear(); if (only && !was && this.random() < 0.6) this.down.add(only); return }
    const was = [...this.down][0]; this.down.clear()
    // Together at the desk, then one of them plays to the other's dancing, and round again.
    if (was) { if (this.random() < 0.3) this.down.add(was === 'sabrina' ? 'serendipity' : 'sabrina') }
    else this.down.add(this.lead === 'serendipity' ? 'sabrina' : this.lead === 'sabrina' ? 'serendipity' : cast[Math.floor(this.random() * 2)]!)
  }

  /** Once a frame, after the troupe has moved. `visitor` is in booth space; null while nobody is here. */
  update(sound: Resonance, visitor: Visitor | null, seconds: number) {
    const dt = Math.min(0.1, Math.max(0, seconds)), { troupe, cast } = this, dancing = troupe.dancing, { count, pace } = troupe.clock, all = this.all()
    this.clock += dt; this.count = count
    const { clock } = this, far = visitor ? Math.hypot(visitor.x, visitor.z) : Infinity
    if (!visitor || far > LEAVES) { if (this.open) this.close(); return }
    if (!this.open && far < this.comes) this.open = true
    if (!this.open) return

    // --- who is here at all
    for (const slug of ['serendipity', 'sabrina'] as const) {
      const r = this.residents[slug], wanted = cast.includes(slug)
      if (wanted && r.place === 'away' && !this.entering.has(slug)) this.entering.set(slug, clock + (slug === 'sabrina' && cast.length > 1 ? 3.2 : 0.4))
      if (!wanted) { this.entering.delete(slug); if (r.place !== 'away' && !r.leaving) this.send(r, 'away') }
      if (r.leaving && r.walker.arrived) { r.place = 'away'; r.leaving = false }
      const when = this.entering.get(slug)
      if (when !== undefined && clock >= when) {
        this.entering.delete(slug); r.walker.place(backstage(slug)); this.send(r, 'desk')
        // Each in her own way: one waves all the way up, the other stops at the top and lets them look.
        this.queue.push({ slug, at: slug === 'serendipity' ? clock + 1.6 : Infinity, what: 'hello' })
      }
    }
    for (const q of this.queue) if (q.at === Infinity && this.residents[q.slug].working) q.at = clock + 0.2
    this.queue = this.queue.filter(q => { if (clock < q.at) return true; const r = this.residents[q.slug]; if (r.place !== 'away' && !r.leaving) r.greet(q.what, clock); return false })

    // --- the evening
    const playing = dancing > 0.5
    this.quiet = playing ? 0 : this.quiet + dt
    if (this.since > count) this.since = count
    if (playing) {
      const run = count - this.since, moved = sound.events.includes('section') || sound.events.includes('drop')
      const [least, most] = this.down.size ? SET.apart : SET.together
      if (run >= most || run >= least && moved) this.arrange()
    } else if (this.quiet > 7 && this.down.size) { this.down.clear(); this.since = count }
    const here = cast.filter(slug => { const r = this.residents[slug]; return r.place !== 'away' && !r.leaving }), floorDistance = Math.hypot(visitor.x - FLOOR.at[0], visitor.z - FLOOR.at[1]), dancingWith = floorDistance < FLOOR.radius + 0.5 && visitor.y < 2.6
    this.onFloor = dancingWith ? this.onFloor + dt : 0
    if (!dancingWith) { this.sway = 0; this.seen = null }
    // Somebody alone on the floor with music on does not stay alone.
    if (playing && this.onFloor > 6 && !here.some(s => this.residents[s].place === 'floor') && here.length) { const who = here.length > 1 ? here.find(s => s !== this.lead) ?? here[0]! : here[0]!; if (this.residents[who].working) { this.down.clear(); this.down.add(who); this.since = count } }
    for (const [slug, ask] of this.asked) if (clock > ask.until) { this.asked.delete(slug); if (ask.place === 'floor') this.down.delete(slug) }
    for (const slug of here) {
      const r = this.residents[slug], want = this.asked.get(slug)?.place ?? (this.down.has(slug) ? 'floor' : 'desk')
      // One thing at a time: a walk is walked to its end, and a flourish finished first.
      if (troupe.dancers[slug].now?.moment != null && playing) continue
      if (want !== r.place && r.walker.arrived) this.send(r, want, dancingWith ? visitor : null)
      else if (r.place === 'desk' && r.walker.arrived) { const s = this.spot(r, 'desk'); if (Math.abs(s.x - r.walker.goal.x) > 0.02) r.walker.go([], s) }
      else if (r.place === 'floor' && r.walker.arrived) {
        const s = this.spot(r, 'floor', visitor), gap = Math.hypot(visitor.x - r.walker.x, visitor.z - r.walker.z), off = Math.hypot(s.x - r.walker.x, s.z - r.walker.z), turn = Math.atan2(Math.sin(s.yaw - r.walker.yaw), Math.cos(s.yaw - r.walker.yaw))
        if (off > 0.25 && (gap < 0.85 || off > 1.1)) r.walker.go([], s); else if (Math.abs(turn) > 0.5) r.walker.face(gap < 5 ? Math.atan2(visitor.x - r.walker.x, visitor.z - r.walker.z) : s.yaw)
      }
    }
    // Whoever is at the desk by herself has the set; together they take it in turns.
    const working = here.filter(s => this.residents[s].working), led = this.lead
    this.lead = working.length < 2 ? working[0] ?? null : working[Math.floor(count / 32) % 2]!
    for (const slug of working) { const r = this.residents[slug]; if (playing && (count - r.planned >= 16 || this.lead !== led)) r.next(count, troupe.size, slug === this.lead) }

    // --- whoever has come
    const say = (what: Greeting, gap: number, who = here) => { if (clock - this.metAt[what] < gap) return; this.metAt[what] = clock; who.forEach((slug, i) => this.queue.push({ slug, at: clock + 0.3 + i * 1.5, what })) }
    if (!this.met && far < HELLO && working.length) { this.met = true; say('hello', 45, working) }
    if (this.met && far > GONE) { this.met = false; say('bye', 45) }
    if (dancingWith && playing && this.swaying(visitor, dt) > 0.16) say('cheer', 24, [here.find(s => this.residents[s].place === 'desk') ?? here[0]!].filter(Boolean))

    // --- bodies
    this.build += (near01((sound.build - 0.2) / 0.7) - this.build) * (1 - Math.exp(-dt / 0.26))
    for (const r of all) r.update(clock, dt, troupe.pose(r.slug), dancing, troupe.dancers[r.slug].now?.moment != null, count, pace, troupe.size, this.build)
    this.work(sound, dt)
  }
  /** Dancing is a head that keeps changing its mind; walking is one that does not. */
  private swaying({ x, y, z }: Visitor, dt: number): number {
    const was = this.seen, k = 1 - Math.exp(-dt / 0.6)
    if (!was || !dt || Math.hypot(x - was.x, z - was.z) > 1) { this.seen = { x, y, z, vx: 0, vy: 0, vz: 0 }; return this.sway }
    const vx = (x - was.x) / dt, vy = (y - was.y) / dt, vz = (z - was.z) / dt
    this.sway += (Math.min(1, Math.hypot(vx - was.vx, vy - was.vy, vz - was.vz)) - this.sway) * (1 - Math.exp(-dt / 3))
    this.seen = { x, y, z, vx: was.vx + (vx - was.vx) * k, vy: was.vy + (vy - was.vy) * k, vz: was.vz + (vz - was.vz) * k }
    return this.sway
  }
  /** The desk, by itself and under their hands. */
  private work(sound: Resonance, dt: number) {
    const { desk } = this, touched = [false, false]
    const ease = (now: number, goal: number, s: number) => now + (goal - now) * (1 - Math.exp(-dt / s))
    for (const r of this.all()) {
      if (!r.working) continue
      const { hands } = r, i = r.side < 0 ? 0 : 1
      if (hands.channel !== null) desk.channels[i] = ease(desk.channels[i], hands.channel, 0.03)
      if (hands.knob !== null) desk.knobs[i] = ease(desk.knobs[i], hands.knob, 0.05)
      if (hands.cross !== null) desk.cross = ease(desk.cross, hands.cross, 0.03)
      if (hands.scratch !== null) { touched[i] = true; const step = hands.scratch - this.offsets[i]!; if (Math.abs(step) < 0.5) desk.platters[i]! += step; this.offsets[i] = hands.scratch }
    }
    // Thirty-three and a third.
    for (const i of [0, 1] as const) if (!touched[i]) { desk.platters[i] = (desk.platters[i] + dt * 3.49 * sound.active) % (Math.PI * 2); this.offsets[i] = 0 }
  }
}
