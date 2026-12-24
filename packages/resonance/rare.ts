// Rare events (Conductor resonance-worlds t-012): something large that happens in a world
// now and then, when the music gives it a reason, and never on order. An event says in data
// which moment in the music it waits for, how likely it is then, how long it lasts and how
// long nothing like it comes again; the director listens, draws lots and keeps the time.
// Pure, like the rest of the engine: a world draws what the director says is going on.
import type { Resonance, ResonanceEvent } from './engine.ts'
import { SIGNALS } from './effects.ts'
import type { Signal } from './effects.ts'

/** Signals between two bounds, held for so many seconds in one go. */
export type Held = { least?: Partial<Record<Signal, number>>; most?: Partial<Record<Signal, number>>; seconds: number }
/** One kind of moment that would do. */
export type Moment = {
  /** What has to hold now. With `on` it has to hold as that is heard; without, the moment comes once each time it has held long enough. */
  now: Held
  on?: readonly ResonanceEvent[]
  /** What has to have held before, and how many seconds ago at most. */
  after?: Held & { within: number }
}
export type RareSpec = {
  id: string
  /** What somebody sees, and what in the music it waits for. */
  label: string
  follows: string
  moments: readonly Moment[]
  /** How likely it is at the first moment that would do, 0 to 1; every one that passes without it makes the next likelier. */
  chance: number
  /** Seconds it lasts, and seconds after its end before it can come again. */
  lasts: number
  cooldown: number
}
export function defineRare<const T extends RareSpec>(spec: T): T {
  const wrong = (why: string) => new Error('Rare event ' + spec.id + ': ' + why)
  if (!/^[a-z][a-z0-9-]{2,39}$/.test(spec.id)) throw wrong('needs a short lower-case id')
  if (!spec.label.trim() || !spec.follows.trim()) throw wrong('needs a label and what it follows')
  if (!spec.moments.length) throw wrong('waits for nothing')
  if (!(spec.chance > 0 && spec.chance <= 1)) throw wrong('needs a chance over 0 and up to 1')
  if (!(spec.lasts > 0) || !(spec.cooldown >= spec.lasts)) throw wrong('has to stay away for longer than it lasts')
  for (const moment of spec.moments) for (const held of [moment.now, moment.after]) {
    if (!held) continue
    const bounds = Object.entries({ ...held.least, ...held.most })
    if (!bounds.length || !(held.seconds >= 0)) throw wrong('has a moment that is always there')
    for (const [signal, value] of bounds) if (!(SIGNALS as readonly string[]).includes(signal) || !Number.isFinite(value)) throw wrong('waits for an unknown signal: ' + signal)
  }
  return spec
}

/** Seconds of music somebody has heard here before anything rare comes, and the rest between two events of any kind. */
export const SETTLE = 60, REST = 300
/** One draw for each event in so many seconds, so that a song full of drops is not a row of draws. */
const DRAW_EVERY = 60
/** What a moment that passed without it adds to the next one's chance, and the most a chance ever is. */
const LUCK = 0.08, MOST = 0.9
/** How long an invitation stands. */
const INVITED = 300

export type Running = { readonly id: string; /** Seconds since it began. */ age: number; readonly lasts: number; /** 0 to 1, its own for this once: which side it comes from and the like. */ readonly seed: number }
class Watch {
  held = 0
  /** Seconds since `after` was last fulfilled. */
  ago = Infinity
  private before = 0
  private taken = false
  private readonly moment: Moment
  constructor(moment: Moment) { this.moment = moment }
  private static holds({ least, most }: Held, sound: Resonance) {
    for (const key in least) if (sound[key as Signal] < least[key as Signal]!) return false
    for (const key in most) if (sound[key as Signal] > most[key as Signal]!) return false
    return true
  }
  /** True on the one frame that is the moment. */
  hear(sound: Resonance, dt: number): boolean {
    const { now, on, after } = this.moment
    this.held = Watch.holds(now, sound) ? this.held + dt : 0
    if (after) { this.before = Watch.holds(after, sound) ? this.before + dt : 0; this.ago = this.before > 0 && this.before >= after.seconds ? 0 : this.ago + dt }
    if (!this.held) this.taken = false
    if (this.held < now.seconds || !this.held || (after && this.ago > after.within)) return false
    if (on) return sound.events.some(e => on.includes(e))
    if (this.taken) return false
    return this.taken = true
  }
}
type Seat = { spec: RareSpec; watches: Watch[]; /** On the director's clock. */ ended: number; drawn: number; missed: number }

export class RareDirector {
  /** What is going on, if anything: only ever one at a time. */
  running: Running | null = null
  /** How often each has come. */
  readonly came: Record<string, number> = {}
  private readonly seats: Seat[]
  private readonly random: () => number
  /** Seconds that somebody was here, and that there was music. It stands still while they are away, so a cooldown outlasts a short visit elsewhere. */
  private clock = 0
  private music = 0
  private free = 0
  private invited = -Infinity
  constructor(specs: readonly RareSpec[], random: () => number = Math.random) { this.seats = specs.map(spec => ({ spec: defineRare(spec), watches: spec.moments.map(m => new Watch(m)), ended: -Infinity, drawn: -Infinity, missed: 0 })); this.random = random }

  /**
   * Once a frame. `often`: 0 never, 0.5 as declared, 1 twice as likely. `can`: whether that one may come at all just now.
   * Answers the event that begins on this frame, if one does.
   */
  update(sound: Resonance, deltaMs: number, often = 0.5, can: (id: string) => boolean = () => true): Running | null {
    const dt = Math.max(0, Math.min(0.25, deltaMs / 1000))
    this.clock += dt; if (sound.active > 0.5) this.music += dt
    const { running } = this
    if (running) { running.age += dt; if (running.age >= running.lasts) this.end() }
    let begins: Seat | null = null
    // Everything goes on listening, whatever is going on, or what went before a moment would be missed.
    for (const seat of this.seats) { let now = false; for (const watch of seat.watches) if (watch.hear(sound, dt)) now = true; if (now && !begins && this.draws(seat, often, can)) begins = seat }
    return begins ? this.begin(begins.spec.id) : null
  }
  private draws(seat: Seat, often: number, can: (id: string) => boolean): boolean {
    const { spec } = seat, asked = this.clock - this.invited < INVITED
    if (this.running || often <= 0 || !can(spec.id) || this.clock < this.free || this.clock - seat.ended < spec.cooldown) return false
    if (!asked && (this.music < SETTLE || this.clock - seat.drawn < DRAW_EVERY)) return false
    seat.drawn = this.clock
    if (asked || this.random() < Math.min(MOST, (spec.chance + seat.missed * LUCK) * Math.min(2, often * 2))) return true
    seat.missed++
    return false
  }
  /** Somebody called: the next moment that would do is the one, unless nothing may come yet. */
  invite() { this.invited = this.clock }
  /** Begins one now, whatever the music does: for a visit that joins one under way, and for tests. */
  begin(id: string, seed = this.random(), age = 0): Running | null {
    const seat = this.seats.find(s => s.spec.id === id)
    if (!seat) return null
    if (this.running) this.end()
    seat.missed = 0; this.invited = -Infinity; this.came[id] = (this.came[id] ?? 0) + 1
    return this.running = { id, age, lasts: seat.spec.lasts, seed }
  }
  /** It is over, or whoever watched it has left. */
  end() {
    const seat = this.seats.find(s => s.spec.id === this.running?.id)
    if (seat) seat.ended = this.clock
    if (this.running) this.free = this.clock + REST
    this.running = null
  }
}
