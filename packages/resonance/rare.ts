// Rare events (Conductor resonance-worlds t-012, t-023): something large that happens in a world
// now and then, when the music gives it a reason, and never on order. An event says in data
// which moment in the music it waits for, how likely it is then, how long it lasts and how
// long nothing like it comes again; the director listens, draws lots and keeps the time.
// Every world has a director for its own events, and all of them share one calendar
// (rareCalendar.ts) and one person's choice of how often (rarity.ts).
// Pure, like the rest of the engine: a world draws what the director says is going on.
import type { Resonance, ResonanceEvent } from './engine.ts'
import { SIGNALS } from './effects.ts'
import type { EffectProfile, Signal } from './effects.ts'
import { RareCalendar } from './rareCalendar.ts'
import { RARITY } from './rarity.ts'
import type { Rarity } from './rarity.ts'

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

/** What somebody wants of rare events just now. `rarity` null: none at all, not even called, because effects are off. `gentle`: in their calmer version. */
export type RareWish = { rarity: Rarity | null; gentle: boolean }
const USUAL: RareWish = { rarity: 'sometimes', gentle: false }
/** Reduced effects stop everything else in a world; rare events still come then, gently, as they do with reduced flashing. */
export const rareWish = ({ reacting, reduced, strength, settings }: EffectProfile): RareWish => ({ rarity: reacting || (reduced && strength > 0) ? settings.rare : null, gentle: settings.soft || !!reduced })

type Place = [number, number, number]
/**
 * Others in the same world who hear the same song (resonance-worlds t-024). One of them draws the lots for all, with a rarity
 * of their own. What begins is told to everybody, that one too, and begins here only once it is.
 */
export type RareCompany = {
  /** Without anybody else here, everything is as it is alone. */
  readonly on: boolean
  /** This page draws the lots. */
  readonly keeps: boolean
  /** The last one told, with how many seconds ago it began; `key` tells it from another of its kind. */
  now(): { key: string; id: string; seed: number; age: number; place: Place } | null
  begin(one: { id: string; seed: number; lasts: number; place: Place; called: boolean }): void
  /** Somebody here called: whoever draws the lots is to hear of it. */
  call(): void
}
/** How long to wait for word of one that was asked for, in seconds. */
const TOLD = 4
export type Running = { readonly id: string; /** Seconds since it began. */ age: number; readonly lasts: number; /** 0 to 1, its own for this once: which side it comes from and the like. */ readonly seed: number
  /** Somebody asked for this one. */ readonly called: boolean; /** It came in its calmer version, and stays so. */ readonly gentle: boolean
  /** With company: where it was called up, in the world's own metres, so that it goes the same way for everybody. */ readonly place?: Place }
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
type Seat = { spec: RareSpec; watches: Watch[]; /** On the calendar's clock. */ drawn: number; missed: number }

export class RareDirector {
  /** What is going on, if anything: only ever one at a time. */
  running: Running | null = null
  /** How often each has come. */
  readonly came: Record<string, number> = {}
  private readonly seats: Seat[]
  private readonly random: () => number
  readonly calendar: RareCalendar
  private wish: RareWish = USUAL
  /** Seconds of music heard here. */
  private music = 0
  private invited = -Infinity
  company: RareCompany | null = null
  /** Where somebody who draws the lots has their eyes. */
  where: () => Place = () => [0, 0, 0]
  private met: string | null = null
  private asking = -Infinity
  /** What this page itself has called for. */
  private mine: string | null = null
  /** The speed test tries a place out with a song of its own, which is nobody else's business. */
  private get along() { return this.company?.on && !this.calendar.testing ? this.company : null }
  constructor(specs: readonly RareSpec[], random: () => number = Math.random, calendar = new RareCalendar()) { this.seats = specs.map(spec => ({ spec: defineRare(spec), watches: spec.moments.map(m => new Watch(m)), drawn: -Infinity, missed: 0 })); this.random = random; this.calendar = calendar }

  /**
   * Once a frame, with the sound as the engine hears it: reduced flashing takes drops out of what an
   * effect may show, and not out of what an event may wait for. `can`: whether that one may come at all just now.
   * Answers the event that begins on this frame, if one does.
   */
  update(sound: Resonance, deltaMs: number, wish: RareWish = USUAL, can: (id: string) => boolean = () => true): Running | null {
    const dt = Math.max(0, Math.min(0.25, deltaMs / 1000))
    this.wish = wish
    this.calendar.tick(sound, dt); if (sound.active > 0.5) this.music += dt
    const { running, along } = this
    if (running) { running.age += dt; if (running.age >= running.lasts) this.end() }
    const word = along?.now()
    if (word && word.key !== this.met) { const joined = this.join(word, can); if (joined) return joined }
    // A page that stood still for a while has missed nothing but that while.
    else if (word && this.running?.place && this.running.id === word.id && word.age - this.running.age > 1) this.running.age = Math.min(word.age, this.running.lasts)
    let begins: Seat | null = null
    // Everything goes on listening, whatever is going on, or what went before a moment would be missed.
    for (const seat of this.seats) { let now = false; for (const watch of seat.watches) if (watch.hear(sound, dt)) now = true; if (now && !begins && this.draws(seat, can)) begins = seat }
    return begins ? this.start(begins.spec.id, this.asked) : null
  }
  private get asked() { return this.calendar.clock - this.invited < INVITED }
  private draws(seat: Seat, can: (id: string) => boolean): boolean {
    const { spec } = seat, { calendar, asked, wish: { rarity } } = this
    if (this.running || !rarity || !can(spec.id) || (this.along && (!this.along.keeps || calendar.clock - this.asking < TOLD))) return false
    const { luck, wait } = RARITY[rarity]
    // Never means never by itself: whoever calls still gets an answer.
    if ((!luck && !asked) || calendar.sinceAny < REST * wait || calendar.since(spec.id) < spec.cooldown * wait || calendar.taken) return false
    if (!asked && (this.music < SETTLE || calendar.clock - seat.drawn < DRAW_EVERY)) return false
    seat.drawn = calendar.clock
    if (asked || this.random() < Math.min(MOST, (spec.chance + seat.missed * LUCK) * luck)) return true
    seat.missed++
    return false
  }
  /** Whether what is going on is still wanted: 1, or 0 for somebody who has turned effects off, chosen never, or asked for less since it began. Worlds let it fade. */
  get wanted(): 0 | 1 {
    const { running, wish: { rarity, gentle } } = this
    return running && rarity && (rarity !== 'never' || running.called) && (running.gentle || !gentle) ? 1 : 0
  }
  /** Whether one that began now would be the calmer version. */
  get gentle() { return this.running?.gentle ?? this.wish.gentle }
  /** Somebody called: the next moment that would do is the one, unless nothing may come yet. */
  invite() { if (this.along && !this.along.keeps) this.along.call(); else this.invited = this.calendar.clock }
  /** One is to begin now: here at once, or with company for everybody as soon as they are told. */
  start(id: string, called: boolean, seed = this.random()): Running | null {
    const { along } = this, seat = this.seats.find(s => s.spec.id === id)
    if (!along) return this.begin(id, seed, 0, called)
    if (!seat || this.calendar.clock - this.asking < TOLD) return null
    this.asking = this.calendar.clock; this.mine = called ? id : null
    along.begin({ id, seed, lasts: seat.spec.lasts, place: this.where(), called })
    return null
  }
  /** One that has begun for everybody, a moment ago or a while. Whoever wants none of its kind is spared it. */
  private join({ key, id, seed, age, place }: NonNullable<ReturnType<RareCompany['now']>>, can: (id: string) => boolean): Running | null {
    const seat = this.seats.find(s => s.spec.id === id), called = this.mine === id
    this.met = key; this.asking = -Infinity; this.mine = null
    return seat && age < seat.spec.lasts - 1 && can(id) ? this.begin(id, seed, Math.max(0, age), called, this.wish.gentle, place) : null
  }
  /** Begins one now, whatever the music does: for somebody who asked, for a visit that joins one under way, and for tests. */
  begin(id: string, seed = this.random(), age = 0, called = true, gentle = this.wish.gentle, place?: Place): Running | null {
    const seat = this.seats.find(s => s.spec.id === id)
    if (!seat) return null
    if (this.running) this.end()
    seat.missed = 0; this.invited = -Infinity; this.came[id] = (this.came[id] ?? 0) + 1
    this.calendar.begins(id, seat.spec.lasts - age)
    return this.running = { id, age, lasts: seat.spec.lasts, seed, called, gentle, ...place && { place } }
  }
  /** Whoever watched has left the world; back while it still goes on for the others, they find it again. */
  leave() { this.end(); this.met = null; this.asking = -Infinity; this.mine = null }
  /** It is over. */
  end() {
    if (this.running) this.calendar.ends(this.running.id)
    this.running = null
  }
}
