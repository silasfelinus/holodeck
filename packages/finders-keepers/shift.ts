// A hunt as it goes on: who holds what, what is in the air, what CHOMP makes of
// what it is given, and the clock. One person's hunt runs here on their own device.
// One that two people share runs in the room service, and each of their pages keeps
// a `mirror` of it: a mirror does at once what its own person does, and for the
// rest believes what it is told. Everything that happens is a `Happening`, the same
// for one person as for two, so that is all the stage has to know about.
import type { HuntItem, Outcome, Vec3 } from './contract.ts'
import { Loose } from './loose.ts'
import type { Flight, FlightEvent, Flying } from './loose.ts'
import { over, takeOut } from './place.ts'
import type { Population, Thing } from './place.ts'
import { Run, answerOf } from './run.ts'
import type { Verdict } from './run.ts'
import type { Turn } from './turn.ts'

/** What became of something CHOMP was given. `lesson`: wrong, but this was how to learn it. `full`: it is all over or on hold, and it takes nothing. */
export type Fed = 'right' | 'wrong' | 'cover' | 'lesson' | 'full'
export type Happening =
  | { kind: 'start' }
  /** Something has to be seen to before the clock can start: the Earth is in the way. */
  | { kind: 'show' }
  /** A line drawn between two stars. */
  | { kind: 'lined'; who: number; a: number; b: number; verdict: Exclude<Verdict, 'closed'> }
  /** `first`: nobody had touched it. */
  | { kind: 'took'; who: number; id: number; first: boolean }
  /** `why`: thrown or dropped, hay that came along or was flung aside, blown up by a sneeze, or spat out. */
  | { kind: 'flew'; who: number | null; id: number; why: 'let' | 'hay' | 'sneeze' | 'spat'; flight: Flight }
  | { kind: 'fed'; who: number | null; id: number; verdict: Fed; sneeze: boolean }
  | { kind: 'rested'; id: number; on: string; at: Vec3; turn: Turn }
  /** A wisp of hay that has lain long enough. */
  | { kind: 'poof'; id: number }
  | { kind: 'splash'; id: number; at: Vec3; gone: boolean }
  | { kind: 'returned'; id: number }
  /** A drawer, lid or curtain, by its ID. `who` null: it went to because of another one. */
  | { kind: 'pulled'; who: number | null; nook: number; on: boolean }
  | { kind: 'hold'; on: boolean }
  | { kind: 'over'; outcome: Outcome }
/** What only whoever watches wants to know, and works out for themselves. */
export type Bump = Extract<FlightEvent, { kind: 'hit' }>
/** The run in five figures: seconds, wrong, cleared, streak, longest. */
export type Tally = [number, number, number, number, number]
/** Everything that can be different from how the seed laid it out. */
export type Lie = { id: number; at: Vec3; turn: Turn; zone: string; cell: number; layer: number; nook: number }
export type ShiftState = {
  phase: Run['phase']; paused: boolean; outcome: Outcome | null; tally: Tally; /** Seconds until the clock starts, while there is something to see first. */ show: number
  things: Lie[]; /** What stands open. */ open: number[]; out: number[]; chewing: number[]; held: [number, number][]; /** Thing, or chart, and finder. */ found: [number, number][]
  flying: { id: number; age: number; flight: Flight }[]
}

/** How long it takes to have the Earth removed. */
export const SHOW = 17.5
const CHEW = 0.45, SNIFF = 1.05, LIES = 1.6
const near = (n: number) => Math.round(n * 1e4) / 1e4
const flightOf = ({ at, way, turn, spin, goes, long }: Flying): Flight => ({ at: [...at], way: [...way], turn: [...turn], spin: [...spin], goes, ...(long === undefined ? {} : { long }) })

/** Everything that is right: the things that are asked for, or the lines. */
export const answersOf = ({ sky, things }: Population) => sky ? sky.charts.map(c => c.answer) : things.filter(t => t.wanted).map(t => String(t.id))

export class Shift {
  readonly pop: Population
  readonly loose: Loose
  readonly run: Run
  readonly mirror: boolean
  /** Eaten, blown away or sunk. */
  readonly out = new Set<number>()
  /** In CHOMP's mouth, and not yet decided about. */
  readonly chewing = new Set<number>()
  /** Drawers, lids and curtains that stand open. */
  readonly open = new Set<number>()
  /** Which thing is in whose hand. */
  readonly held = new Map<number, number>()
  /** Who gave what was right: a thing, or a chart of the sky. */
  readonly found = new Map<number, number>()
  /** Called just before something is taken out of its column, and what lies on it comes down one. */
  onLift: (thing: Thing) => void = () => {}
  private readonly thrown = new Map<number, number>()
  private readonly wisps = new Map<number, number>()
  private readonly items: ReadonlyMap<string, HuntItem>
  private later: { at: number; do: () => void }[] = []
  private happened: Happening[] = []
  /** Seconds until the clock starts, while something is being seen to; 0 otherwise. */
  show = 0
  private now = 0
  private eaten = 0
  private readonly random: () => number

  constructor(pop: Population, { mirror = false, random = Math.random }: { mirror?: boolean; random?: () => number } = {}) {
    this.pop = pop; this.mirror = mirror; this.random = random
    this.items = new Map(pop.room.items.map(item => [item.id, item]))
    this.loose = new Loose(pop)
    this.loose.absent = ({ id }) => this.out.has(id) || this.chewing.has(id) || this.held.has(id)
    this.run = new Run({ answers: answersOf(pop), window: pop.challenge.window, mistakes: pop.challenge.mistakes })
  }
  item(thing: Thing) { return this.items.get(thing.item)! }
  /** What has happened since this was last asked. */
  drain(): Happening[] { const all = this.happened; this.happened = []; return all }
  /** Whether anything is still going on that nobody has to do anything for. */
  get busy() { return this.run.live || this.show > 0 || this.loose.flying.length > 0 || this.later.length > 0 || this.wisps.size > 0 }
  private say(happening: Happening) { if (!this.mirror) this.happened.push(happening) }
  /** Whether a hand can close on it. */
  free(thing: Thing, but?: number) {
    if (this.out.has(thing.id) || this.chewing.has(thing.id) || (thing.nook >= 0 && !this.open.has(thing.nook))) return false
    const holder = this.held.get(thing.id)
    return (holder === undefined || holder === but) && !this.loose.flying.some(f => f.thing === thing && f.goes === 'in')
  }
  get tally(): Tally { const { run } = this; return [near(run.seconds), run.wrong, run.cleared, run.streak, run.longest] }

  // ---- What people do. Each answers whether it could be done.

  start(): boolean {
    const { run } = this
    if (run.phase !== 'ready' || this.show > 0) return false
    // A mirror waits to be told.
    if (this.mirror) return true
    if (this.pop.challenge.sky?.view === 'earth') { this.show = SHOW; this.say({ kind: 'show' }) } else this.begin()
    return true
  }
  private begin() { const { run } = this; this.show = 0; run.start(); run.paused = false; this.say({ kind: 'start' }) }
  /** Enough seen. */
  skip(): boolean { if (!(this.show > 0)) return false; if (!this.mirror) this.begin(); return true }
  /** Joins two stars up. */
  line(who: number, a: number, b: number): boolean {
    const { run, pop: { sky } } = this
    if (!sky || a === b || !sky.stars[a] || !sky.stars[b] || !run.live) return false
    if (this.mirror) return true
    const answer = answerOf(a, b), verdict = run.answer(answer)
    if (verdict === 'closed') return false
    if (verdict === 'right') this.found.set(sky.charts.findIndex(c => c.answer === answer), who)
    this.say({ kind: 'lined', who, a, b, verdict })
    if (run.outcome) this.say({ kind: 'over', outcome: run.outcome })
    return true
  }
  hold(on: boolean) {
    if (this.run.phase !== 'running' || this.run.paused === on) return
    if (on) for (const [id] of [...this.held]) this.drop(id)
    this.run.paused = on; this.say({ kind: 'hold', on })
  }
  end(outcome: Outcome) { if (this.run.phase === 'over') return; this.show = 0; this.run.end(outcome); this.say({ kind: 'over', outcome }) }
  /** `reach`: by hand, which can also take it out of somebody else's. */
  take(who: number, id: number, how: 'reach' | 'point'): boolean {
    const thing = this.pop.things[id], { run } = this, holder = this.held.get(id)
    if (!thing || run.phase === 'over' || run.phase === 'running' && run.paused || holder === who || !this.free(thing, how === 'reach' ? holder : undefined)) return false
    this.start()
    const first = thing.cell >= 0, { at } = thing
    this.lift(who, thing); this.say({ kind: 'took', who, id, first })
    if (this.item(thing).cover) { if (first && !this.mirror) { run.clear(); if (how === 'reach') this.armful(at, thing) } } else run.stirred()
    return true
  }
  /** With a mouse hay is only ever in the way: it is flung aside at once. */
  fling(id: number): boolean {
    const thing = this.pop.things[id], { run } = this
    if (!thing || !this.item(thing).cover || run.phase === 'over' || run.phase === 'running' && run.paused || !this.free(thing) || this.loose.flying.some(f => f.thing === thing)) return false
    if (this.mirror) return true
    this.start()
    const [x, , z] = thing.at, side = thing.id % 2 ? 1 : -1, at: Vec3 = [...thing.at]
    this.settle(thing); run.clear()
    this.off(null, 'hay', this.loose.let(thing, thing.at, thing.turn, [-x * 0.8 + side * 1.3, 2.3, -z * 0.9], [5, 2, side * 5], 0))
    this.armful(at, thing)
    return true
  }
  /** A hand opens. */
  let(who: number, id: number, at: Vec3, turn: Turn, push: Vec3, spin: Vec3, help: number): boolean {
    const thing = this.pop.things[id]
    if (!thing || this.held.get(id) !== who) return false
    this.held.delete(id); this.thrown.set(id, who)
    thing.at = [...at]; thing.turn = [...turn]
    this.off(who, 'let', this.loose.let(thing, at, turn, push, spin, help))
    return true
  }
  /** Opens a drawer, a lid or a curtain, or shuts it. One drawer at a time in a chest: the one above would hide the one below. */
  pull(who: number, id: number): boolean {
    const { run, open, pop: { nooks } } = this, nook = nooks[id]
    if (!nook || run.phase === 'over' || run.phase === 'running' && run.paused) return false
    this.start(); run.stirred()
    const on = !open.has(id), set = (n: number, to: boolean, by: number | null) => { if (to) open.add(n); else open.delete(n); this.say({ kind: 'pulled', who: by, nook: n, on: to }) }
    if (on && nook.form === 'drawer') for (const n of [...open]) if (nooks[n]!.form === 'drawer' && nooks[n]!.zone === nook.zone && nooks[n]!.bay === nook.bay) set(n, false, null)
    set(id, on, who)
    return true
  }
  /** Out of a hand and back to where it has always stood; to the floor, when that is behind something or taken. */
  home(who: number, id: number, at: Vec3, turn: Turn): boolean {
    const thing = this.pop.things[id]
    if (!thing || this.held.get(id) !== who) return false
    this.held.delete(id); this.thrown.delete(id)
    thing.at = [...at]; thing.turn = [...turn]
    this.off(who, 'let', this.loose.home(thing, at, turn, 0.55) ?? this.loose.let(thing, at, turn, [-at[0] * 0.4, 0.5, -at[2] * 0.4], [0, 0, 0], 0))
    return true
  }
  /** Over the side with it. */
  overboard(who: number, id: number, at: Vec3, turn: Turn): boolean {
    const thing = this.pop.things[id]
    if (!thing || this.held.get(id) !== who || !this.item(thing).floats) return false
    this.held.delete(id); this.thrown.set(id, who); this.off(who, 'let', this.loose.overboard(thing, at, turn, (id * 0.618) % 1))
    return true
  }
  /** Held to its teeth. */
  feed(who: number, id: number): boolean {
    const thing = this.pop.things[id]
    if (!thing || this.held.get(id) !== who) return false
    this.held.delete(id); this.chew(who, thing)
    return true
  }
  /** Somebody is gone, and what they held falls where it was. */
  drop(id: number) { const who = this.held.get(id), thing = this.pop.things[id]; if (who !== undefined && thing) this.let(who, id, thing.at, thing.turn, [0, 0, 0], [0, 0, 0], 0) }
  leave(who: number) { for (const [id, holder] of [...this.held]) if (holder === who) this.drop(id) }

  // ---- What comes of it.

  private lift(who: number, thing: Thing) {
    const flying = this.loose.stop(thing)
    if (flying) { thing.at = [...flying.at]; thing.turn = flying.turn }
    this.settle(thing); this.wisps.delete(thing.id); this.thrown.delete(thing.id); this.held.set(thing.id, who)
  }
  /** Out of its column: what lay on it comes down one. */
  private settle(thing: Thing) {
    if (thing.cell < 0) { thing.zone = ''; thing.nook = -1; return }
    this.onLift(thing); takeOut(this.pop, thing)
  }
  /** Something has set off, and everybody is told how. */
  private off(who: number | null, why: Extract<Happening, { kind: 'flew' }>['why'], one: Flying) { this.say({ kind: 'flew', who, id: one.thing.id, why, flight: flightOf(one) }) }
  /** A hand never takes just one handful of hay. */
  private armful(at: Vec3, but: Thing) {
    const { things } = this.pop, more = things.find(t => this.item(t).cover && t !== but && t.cell >= 0 && this.free(t) && Math.hypot(t.at[0] - at[0], t.at[1] - at[1], t.at[2] - at[2]) < 0.2 && !over(things, t).length)
    if (!more) return
    this.settle(more); this.run.clear()
    this.off(null, 'hay', this.loose.let(more, more.at, more.turn, [-more.at[0] * 0.9, 1.5, -more.at[2] * 0.9], [4, 2, -3], 0))
  }
  private chew(who: number | null, thing: Thing) {
    const { run } = this, { id } = thing, item = this.item(thing)
    this.loose.stop(thing); this.chewing.add(id)
    if (this.mirror) return
    const tell = (verdict: Fed, sneeze = false) => this.say({ kind: 'fed', who, id, verdict, sneeze })
    if (item.cover && !run.outcome) {
      this.eat(id); this.eaten++
      const sneeze = this.eaten % 5 === 0
      tell('cover', sneeze); if (sneeze) this.wait(SNIFF, () => this.sneeze())
      return
    }
    if (this.pop.challenge.lessons && !thing.wanted) { tell('lesson'); this.back(thing, CHEW); return }
    const answer = run.answer(String(id))
    if (answer === 'closed') { tell('full'); this.back(thing, 0); return }
    if (answer === 'right') { this.eat(id); if (who !== null) this.found.set(id, who); tell('right') } else { tell('wrong'); this.back(thing, CHEW) }
    if (run.outcome) this.say({ kind: 'over', outcome: run.outcome })
  }
  private eat(id: number) { this.chewing.delete(id); this.out.add(id) }
  /** Tasted, thought about, and sent back. */
  private back(thing: Thing, after: number) {
    const spit = () => { this.chewing.delete(thing.id); this.off(null, 'spat', this.loose.spit(thing, this.random())) }
    if (after) this.wait(after, spit); else spit()
  }
  /** Whatever hay lies loosest goes up in the air. */
  private sneeze() {
    const { things } = this.pop, tops = things.filter(t => this.item(t).cover && t.cell >= 0 && this.free(t) && !over(things, t).length).sort((a, b) => a.id * 7919 % 97 - b.id * 7919 % 97).slice(0, 14)
    for (const thing of tops) { const [x, , z] = thing.at; this.settle(thing); this.off(null, 'sneeze', this.loose.let(thing, thing.at, thing.turn, [-x * 1.4 - 1.2, 2.2 + (thing.id % 5) * 0.3, -z * 1.3 + (thing.id % 3 - 1)], [5, 3, -4], 0)) }
  }
  private wait(seconds: number, act: () => void) { this.later.push({ at: this.now + seconds, do: act }) }

  /** Time goes by. Answers with what bumped into what; the rest is in `drain`. */
  advance(seconds: number): Bump[] {
    const { run } = this, bumps: Bump[] = []
    this.now += seconds
    if (this.show > 0) { this.show = Math.max(this.mirror ? 0.01 : 0, this.show - seconds); if (!this.show) this.begin() }
    if (this.mirror) run.follow(seconds)
    else { const before = run.phase; run.tick(seconds); if (before === 'running' && run.phase === 'over') this.say({ kind: 'over', outcome: run.outcome! }) }
    for (const event of this.loose.step(seconds)) {
      const { thing } = event, { id } = thing
      if (event.kind === 'hit') { bumps.push(event); continue }
      if (event.kind === 'fed') { this.chew(this.thrown.get(id) ?? null, thing); continue }
      if (this.mirror) continue
      if (event.kind === 'settled') { if (this.item(thing).cover) this.wisps.set(id, LIES); this.say({ kind: 'rested', id, on: event.on, at: thing.at.map(near) as Vec3, turn: thing.turn }) }
      if (event.kind === 'returned') this.say({ kind: 'returned', id })
      if (event.kind === 'splash') { if (event.gone) { this.out.add(id); run.clear() } this.say({ kind: 'splash', id, at: event.at, gone: event.gone }) }
    }
    if (this.mirror) return bumps
    const due = this.later.filter(l => l.at <= this.now)
    if (due.length) { this.later = this.later.filter(l => l.at > this.now); for (const l of due) l.do() }
    for (const [id, left] of this.wisps) { if (left > seconds) this.wisps.set(id, left - seconds); else { this.wisps.delete(id); this.out.add(id); this.say({ kind: 'poof', id }) } }
    return bumps
  }

  // ---- A mirror, and what it is shown.

  /** Something that happened where the hunt is really run. False when it was about nothing here. */
  told(h: Happening): boolean {
    const { run } = this
    if (h.kind === 'show') { this.show = SHOW; return true }
    if (h.kind === 'start') { this.show = 0; run.start(); run.paused = false; return true }
    if (h.kind === 'lined') { run.idle = 0; if (h.verdict === 'right') { const answer = answerOf(h.a, h.b); run.found.add(answer); this.found.set(this.pop.sky!.charts.findIndex(c => c.answer === answer), h.who) } return true }
    if (h.kind === 'hold') { run.paused = h.on; return true }
    if (h.kind === 'over') { this.show = 0; run.end(h.outcome); return true }
    if (h.kind === 'pulled') { if (h.on) this.open.add(h.nook); else this.open.delete(h.nook); run.idle = 0; return true }
    const thing = this.pop.things[h.id]
    if (!thing) return false
    const { id } = thing
    if (h.kind === 'took') { this.chewing.delete(id); this.lift(h.who, thing); run.idle = 0 }
    if (h.kind === 'flew') { this.held.delete(id); this.chewing.delete(id); this.loose.stop(thing); this.settle(thing); this.loose.launch(thing, h.flight); thing.at = [...h.flight.at]; thing.turn = [...h.flight.turn] }
    if (h.kind === 'fed') {
      this.held.delete(id); this.loose.stop(thing); run.idle = 0
      if (h.verdict === 'right') { run.found.add(String(id)); if (h.who !== null) this.found.set(id, h.who) }
      if (h.verdict === 'right' || h.verdict === 'cover') this.eat(id); else this.chewing.add(id)
    }
    if (h.kind === 'rested') { this.held.delete(id); this.chewing.delete(id); this.loose.stop(thing); this.settle(thing); thing.at = [...h.at]; thing.turn = [...h.turn]; thing.zone = h.on; thing.nook = -1 }
    if (h.kind === 'poof' || h.kind === 'splash' && h.gone) { this.loose.stop(thing); this.out.add(id) }
    return true
  }
  reckon([seconds, wrong, cleared, streak, longest]: Tally) {
    const { run } = this
    // A clock that is only a blink out is left alone, or it would jump about.
    if (Math.abs(run.seconds - seconds) > 0.25 || run.phase === 'over') run.seconds = seconds
    run.wrong = wrong; run.cleared = cleared; run.streak = streak; run.longest = longest
  }
  /** The whole of it, for somebody who comes in the middle or has lost the thread. */
  state(): ShiftState {
    const { run, pop } = this
    return {
      phase: run.phase, paused: run.paused, outcome: run.outcome, tally: this.tally, show: this.show,
      things: pop.things.filter(t => !this.out.has(t.id)).map(({ id, at, turn, zone, cell, layer, nook }) => ({ id, at: at.map(near) as Vec3, turn: turn.map(near) as Turn, zone, cell, layer, nook })), open: [...this.open],
      out: [...this.out], chewing: [...this.chewing], held: [...this.held], found: [...this.found], flying: this.loose.flying.map(f => ({ id: f.thing.id, age: f.age, flight: flightOf(f) })),
    }
  }
  /** Only for a mirror, right after it was made or when it has gone astray. */
  become(state: ShiftState) {
    const { run, pop } = this
    for (const set of [this.out, this.chewing, this.held, this.found, this.open]) set.clear()
    for (const id of state.open) this.open.add(id)
    this.loose.flying.length = 0
    for (const { id, ...lie } of state.things) Object.assign(pop.things[id]!, lie)
    for (const id of state.out) this.out.add(id); for (const id of state.chewing) this.chewing.add(id)
    for (const [id, who] of state.held) this.held.set(id, who); for (const [id, who] of state.found) { this.found.set(id, who); run.found.add(pop.sky ? pop.sky.charts[id]!.answer : String(id)) }
    for (const { id, age, flight } of state.flying) this.loose.launch(pop.things[id]!, flight).age = age
    this.show = state.show; run.phase = state.phase; run.outcome = state.outcome; run.paused = state.paused; run.seconds = state.tally[0]; this.reckon(state.tally)
  }
}
