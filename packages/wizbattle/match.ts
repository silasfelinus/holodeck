// One match of WizBattle, start to finish: rounds until somebody has won enough of
// them. A round goes on until one is left standing. Whoever wins it grows nothing;
// everybody else must take one of three mutations before the next one starts. Sixty fixed steps a second, no clock, no
// screen and no dice but its own, so a page, a test or the room service can run
// the same match from the same seed and inputs and get the same end. Everything
// that matters is in `state`, which is plain data: it can be saved, sent and
// taken up again in the middle of a jump. Nobody hands in a hit or a score.
import { CEILING, DRAIN, arenaOf } from './arena.ts'
import type { Arena, Vec3 } from './arena.ts'
import { think, newBrain } from './bots.ts'
import type { Brain } from './bots.ts'
import { WEAPONS, buildOf, mutationOf, offerFor } from './mutations.ts'
import type { Build, ComboId, WeaponId } from './mutations.ts'
import { between, dice, roll } from './random.ts'
import type { Dice } from './random.ts'

export const WIZ_VERSION = 3
export const HZ = 60
export const DT = 1 / HZ
/** Rounds that win a match; 0 goes on until somebody leaves. */
export const TARGETS = [5, 10, 20, 0] as const
export type Target = typeof TARGETS[number]
export const SKILLS = ['easy', 'normal', 'hard'] as const
export type Skill = typeof SKILLS[number]
export const MOST_FIGHTERS = 8
/** Everything that is counted, so that no pile of mutations can bury a headset. */
export const LIMITS = { shots: 200, each: 34, puddles: 16, turrets: 12 } as const

export const BODY = { radius: 0.42, height: 1.75, eyes: 1.6 } as const
export const PACE = { run: 8.6, ground: 80, air: 28, jump: 7.4, second: 6.8, gravity: 20, spring: 13.6, dash: 25, dashFor: 0.16, dashEvery: 2.2 } as const
/** Seconds between one left standing and the next round at the earliest, of standing ready before it, and of grace after that. */
export const ROUND = { rest: 2.4, ready: 1.6, safe: 0.6 } as const
/** Nobody waits a round out: after this many seconds the drains back up, and it hurts more every second. */
export const FLOOD = { after: 50, hurts: 2, more: 1.2 } as const
const MINE = { every: 1.5, arm: 0.7, reach: 1.7, fuse: 0.28, blast: 2.6, damage: 60 } as const
const TURRET = { every: 7, health: 45, lasts: 18, reach: 18, rate: 2.6, damage: 7, notices: 0.45 } as const
const BUD = { rate: 1.5, damage: 6, reach: 16 } as const
const JAR = { heals: 35, every: 14, reach: 1 } as const

/** What somebody asks for in one step. Directions are the arena's; `muzzle` is from their feet. */
export type Input = {
  move: [number, number]; yaw: number; pitch: number
  aim: Vec3; muzzle: Vec3
  fire: boolean; jump: boolean; dash: boolean; deploy: boolean
  weapon: WeaponId | null
  /** Which of the three offered mutations, once they are out. */
  pick: number | null
  /** Metres that somebody in a headset really walked. */
  nudge: [number, number]
  /** How many steps ago the others stood where this person saw them when they pulled the trigger. The room service works it out; a page cannot say. */
  late?: number
  /** Which of this person's steps it is, so that their page knows a shot of theirs again when it comes back. */
  n?: number
}
export const still = (yaw = 0): Input => ({ move: [0, 0], yaw, pitch: 0, aim: [Math.sin(yaw), 0, Math.cos(yaw)], muzzle: [0, 1.4, 0], fire: false, jump: false, dash: false, deploy: false, weapon: null, pick: null, nudge: [0, 0] })

export type Fighter = {
  id: number; name: string; kind: 'human' | 'bot'; skill: Skill; coat: number; here: boolean
  taken: string[]; offer: string[]; weapon: WeaponId
  at: Vec3; velocity: Vec3; yaw: number; pitch: number; aim: Vec3; grounded: boolean; jumps: number
  alive: boolean; health: number; plates: number
  hurtAt: number; hurtBy: number; nemesis: number
  shotAt: number; shots: number; heldFor: number
  dashAt: number; dashUntil: number; dashWay: [number, number]
  mineAt: number; turretAt: number; budAt: number[]; guardAt: number
  burnUntil: number; burnBy: number; burnRate: number; chillUntil: number; safeUntil: number
  fellAt: number
  /** Rounds won; then everybody they ever splattered, how many of those this round, and their best round. */
  score: number; splats: number; falls: number; streak: number; best: number
  held: { jump: boolean; dash: boolean }
}
export type ShotKind = WeaponId | 'spore' | 'bud' | 'bit'
export type Shot = {
  id: number; owner: number; kind: ShotKind; at: Vec3; velocity: Vec3
  size: number; damage: number; gravity: number; until: number; born: number
  bounces: number; bounced: number; bounceDamage: number; bounceSpeed: number; split: number; bank: number; homing: number; pierce: number
  fire: number; blast: number; puddle: number; chain: number; far: boolean; freeze: boolean; chill: number; molten: boolean; cluster: boolean
  back: boolean; struck: number[]
  /** The step of its owner's that let it go, for whoever plays from a distance; 0 for anybody and anything else. */
  n: number
}
export type Mine = { id: number; owner: number; at: Vec3; armsAt: number; goesAt: number }
export type Turret = { id: number; owner: number; at: Vec3; yaw: number; health: number; until: number; shotAt: number; prey: number; sawAt: number }
export type Puddle = { id: number; owner: number; at: Vec3; size: number; until: number }

export type Cause = 'shot' | 'blast' | 'mine' | 'fire' | 'chain' | 'finale' | 'turret' | 'bud' | 'flood'
/** What happened in a step, for eyes and ears. The rules never read these. */
export type WizEvent =
  | { type: 'shot'; by: number; kind: ShotKind; at: Vec3; way: Vec3; fire: boolean; n?: number }
  | { type: 'bounce'; at: Vec3; normal: Vec3; kind: ShotKind; by: number; fire: boolean; bounced: number }
  | { type: 'splat'; at: Vec3; normal: Vec3; kind: ShotKind; by: number; size: number }
  | { type: 'boom'; at: Vec3; size: number; by: number; cause: Cause }
  | { type: 'hit'; who: number; by: number; at: Vec3; amount: number; cause: Cause }
  | { type: 'plates'; who: number; at: Vec3 }
  | { type: 'guard'; who: number; at: Vec3 }
  | { type: 'chain'; from: Vec3; to: Vec3; by: number }
  | { type: 'fall'; who: number; by: number | null; cause: Cause; at: Vec3 }
  | { type: 'offer'; who: number; offer: string[] }
  | { type: 'grow'; who: number; id: string; rank: number }
  | { type: 'combo'; who: number; id: ComboId }
  | { type: 'back'; who: number; at: Vec3 }
  | { type: 'mine'; by: number; at: Vec3 } | { type: 'armed'; at: Vec3 } | { type: 'turret'; by: number; at: Vec3 } | { type: 'wilt'; at: Vec3 }
  | { type: 'jump'; who: number; at: Vec3; again: boolean } | { type: 'spring'; who: number; at: Vec3 } | { type: 'dash'; who: number; at: Vec3; way: [number, number] } | { type: 'drain'; who: number; from: Vec3; to: Vec3 }
  | { type: 'jar'; who: number; at: Vec3 }
  | { type: 'round'; n: number; winner: number } | { type: 'flood' }
  | { type: 'go' } | { type: 'over'; winner: number | null }

export type MatchSetup = { seed: number; arena: string; target: Target; fighters: readonly { name: string; kind: 'human' | 'bot'; skill?: Skill; coat?: number }[]; countdown?: number
  /** Seconds a finished round waits for whoever has not chosen before the first is taken for them; without it, it waits for them. */
  patience?: number
  /** People play from a distance: keep where everybody was for the last few steps, so that a shot meets what its owner saw. */
  distant?: boolean }
export type MatchState = {
  version: number; seed: number; arena: string; target: Target
  /** `won` is between rounds: one is left, and the others choose. */
  phase: 'count' | 'live' | 'won' | 'over'; tick: number; startsAt: number; winner: number | null
  round: number; restUntil: number; patience: number
  /** Where everybody up stood after each of the last steps (id, x, y, z), oldest first; null when nobody plays from a distance. */
  trail: [number, number, number, number][][] | null
  dice: Dice; nextId: number
  fighters: Fighter[]; shots: Shot[]; mines: Mine[]; turrets: Turret[]; puddles: Puddle[]
  jars: number[]; brains: Record<number, Brain>
}

const secs = (seconds: number) => Math.round(seconds * HZ)
const length = (v: Vec3) => Math.hypot(v[0], v[1], v[2])
const plus = (a: Vec3, b: Vec3, k = 1): Vec3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const minus = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const unit = (v: Vec3): Vec3 => { const l = length(v) || 1; return [v[0] / l, v[1] / l, v[2] / l] }
const clamp = (v: number, low: number, high: number) => v < low ? low : v > high ? high : v
const number = (v: unknown, low: number, high: number) => typeof v === 'number' && Number.isFinite(v) ? clamp(v, low, high) : 0

/** The furthest back, in steps, that anybody's shot is tried against where the others were. */
export const REWIND = 12
/** Whatever was sent, as something the rules can trust: nobody runs, reaches or walks further than a body can. */
export function cleanInput(raw: Input): Input {
  let mx = number(raw.move?.[0], -1, 1), mz = number(raw.move?.[1], -1, 1)
  const push = Math.hypot(mx, mz)
  if (push > 1) { mx /= push; mz /= push }
  let aim: Vec3 = [number(raw.aim?.[0], -1, 1), number(raw.aim?.[1], -1, 1), number(raw.aim?.[2], -1, 1)]
  const yaw = number(raw.yaw, -1e4, 1e4)
  aim = length(aim) < 0.2 ? [Math.sin(yaw), 0, Math.cos(yaw)] : unit(aim)
  const muzzle: Vec3 = [number(raw.muzzle?.[0], -1, 1), number(raw.muzzle?.[1], 0.2, 2.3), number(raw.muzzle?.[2], -1, 1)]
  return {
    move: [mx, mz], yaw, pitch: number(raw.pitch, -1.55, 1.55), aim, muzzle,
    fire: raw.fire === true, jump: raw.jump === true, dash: raw.dash === true, deploy: raw.deploy === true,
    weapon: typeof raw.weapon === 'string' && raw.weapon in WEAPONS ? raw.weapon : null,
    pick: raw.pick === 0 || raw.pick === 1 || raw.pick === 2 ? raw.pick : null,
    nudge: [number(raw.nudge?.[0], -0.1, 0.1), number(raw.nudge?.[1], -0.1, 0.1)],
    late: Math.round(number(raw.late, 0, REWIND)),
    n: Math.round(number(raw.n, 0, 1e9)),
  }
}

export class Match {
  state: MatchState
  readonly arena: Arena
  /** What the last step did. */
  events: WizEvent[] = []
  /** What happened between steps (somebody ended it, or left): told with the next one. */
  private readonly between: WizEvent[] = []
  private readonly builds = new Map<number, { key: number; build: Build }>()
  /** How far behind whoever is acting sees the others, and the shots that left like that in this step. */
  private behind = 0
  private stepOf = 0
  private readonly delayed: { shot: Shot; late: number }[] = []
  /** Working out what will come of somebody's own buttons, before the room service has said so: nothing is hurt, lit or split. */
  private guessing = false

  constructor(from: MatchSetup | MatchState) {
    if ('version' in from) {
      if (from.version !== WIZ_VERSION) throw Error('A match of other rules')
      this.state = from
      this.arena = arenaOf(from.arena)
      return
    }
    if (!Number.isSafeInteger(from.seed) || !(TARGETS as readonly number[]).includes(from.target)) throw Error('Invalid match')
    if (from.fighters.length < 1 || from.fighters.length > MOST_FIGHTERS) throw Error('One to eight fighters')
    this.arena = arenaOf(from.arena)
    this.state = {
      version: WIZ_VERSION, seed: from.seed, arena: from.arena, target: from.target,
      phase: 'count', tick: 0, startsAt: secs(from.countdown ?? 3), winner: null, round: 1, restUntil: 0, patience: from.patience ?? 0, trail: from.distant ? [] : null, dice: dice(from.seed), nextId: 1,
      fighters: [], shots: [], mines: [], turrets: [], puddles: [], jars: this.arena.jars.map(() => 0), brains: {},
    }
    for (const f of from.fighters) this.join(f.name, f.kind, f.skill, f.coat)
  }
  /** A copy that shares nothing with this one. */
  save(): MatchState { return JSON.parse(JSON.stringify(this.state)) as MatchState }

  /** Somebody comes in with nothing, like everybody else began. Halfway through a round they wait for the next. `level` is for whoever comes to a match under way: they have grown as much as whoever is in the middle of the others. */
  join(name: string, kind: 'human' | 'bot', skill: Skill = 'normal', coat?: number, level = false): Fighter {
    const { state } = this
    if (state.fighters.filter(f => f.here).length >= MOST_FIGHTERS) throw Error('This match is full')
    const id = state.nextId++
    const fighter: Fighter = {
      id, name: String(name).slice(0, 24), kind, skill, coat: coat ?? state.fighters.length, here: true, taken: [], offer: [], weapon: 'gel',
      at: [0, 0, 0], velocity: [0, 0, 0], yaw: 0, pitch: 0, aim: [0, 0, 1], grounded: true, jumps: 0, alive: false, health: 0, plates: 0,
      hurtAt: -9999, hurtBy: -1, nemesis: -1, shotAt: 0, shots: 0, heldFor: 0, dashAt: 0, dashUntil: 0, dashWay: [0, 1], mineAt: 0, turretAt: 0, budAt: [0, 0, 0], guardAt: 0,
      burnUntil: 0, burnBy: -1, burnRate: 0, chillUntil: 0, safeUntil: 0, fellAt: 0, score: 0, splats: 0, falls: 0, streak: 0, best: 0, held: { jump: false, dash: false },
    }
    if (level) {
      const grown = state.fighters.filter(f => f.here).map(f => f.taken.length).sort((a, b) => a - b), many = grown[Math.floor((grown.length - 1) / 2)] ?? 0
      for (let i = 0; i < many; i++) { const got = offerFor(fighter.taken, state.dice)[0]!; fighter.taken.push(got); fighter.weapon = mutationOf(got).weapon ?? fighter.weapon }
    }
    state.fighters.push(fighter)
    if (kind === 'bot') state.brains[id] = newBrain(state.seed, id)
    if (state.phase === 'count') this.bringBack(fighter)
    return fighter
  }
  /** Somebody goes: their score stands, and nothing of theirs is left in the arena. */
  leave(id: number) {
    const f = this.fighter(id), { state } = this
    if (!f?.here) return
    f.here = f.alive = false
    f.offer = []
    delete state.brains[id]
    state.shots = state.shots.filter(s => s.owner !== id)
    state.mines = state.mines.filter(m => m.owner !== id)
    state.turrets = state.turrets.filter(t => t.owner !== id)
    state.puddles = state.puddles.filter(p => p.owner !== id)
    if (state.phase !== 'over' && state.fighters.filter(o => o.here).length < 2) this.finish()
    this.judge(this.between)
  }
  /** Somebody who left is back, as they were, from the next round on. */
  comeBack(id: number) {
    const f = this.fighter(id), { state } = this
    if (!f || f.here || state.phase === 'over' || state.fighters.filter(o => o.here).length >= MOST_FIGHTERS) return false
    f.here = true
    if (f.kind === 'bot') state.brains[id] = newBrain(state.seed, id)
    if (state.phase === 'count') this.bringBack(f)
    return true
  }
  /** A bot carries on for somebody whose line dropped, or hands them their body back. */
  handOver(id: number, kind: 'human' | 'bot') {
    const f = this.fighter(id)
    if (!f?.here || f.kind === kind) return
    f.kind = kind
    if (kind === 'bot') this.state.brains[id] = newBrain(this.state.seed, id); else delete this.state.brains[id]
  }
  /** Ends an endless match, or one everybody gave up on: whoever leads has it, and nobody if two do. */
  finish() {
    const { state } = this
    if (state.phase === 'over') return
    const [first, second] = this.standings().filter(f => f.here)
    state.phase = 'over'
    for (const f of state.fighters) f.offer = []
    state.winner = first && first.score > 0 && first.score !== second?.score ? first.id : null
    this.between.push({ type: 'over', winner: state.winner })
  }
  fighter(id: number) { return this.state.fighters.find(f => f.id === id) }
  build(f: Fighter): Build {
    const known = this.builds.get(f.id)
    if (known?.key === f.taken.length) return known.build
    const build = buildOf(f.taken)
    this.builds.set(f.id, { key: f.taken.length, build })
    return build
  }
  standings(): Fighter[] { return [...this.state.fighters].sort((a, b) => b.score - a.score || b.splats - a.splats || a.falls - b.falls || a.id - b.id) }
  get seconds() { return this.state.tick * DT }

  /**
   * One sixtieth of a second. People's inputs come in by id; bots make their own.
   * Somebody far away may have none this time, and two the next: a list is acted
   * on in order, and with an empty one their body waits where it is.
   */
  step(inputs: ReadonlyMap<number, Input | readonly Input[]>): WizEvent[] {
    const { state } = this
    this.events = this.between.splice(0)
    if (state.phase === 'over') return this.events
    state.tick++
    if (state.phase === 'count' && state.tick >= state.startsAt) { state.phase = 'live'; this.events.push({ type: 'go' }) }
    const live = state.phase === 'live'
    for (const f of state.fighters) {
      if (!f.here) continue
      const given = f.kind === 'bot' ? think(this, f, state.brains[f.id]!) : inputs.get(f.id) ?? still(f.yaw), all = Array.isArray(given) ? given as readonly Input[] : [given as Input]
      if (!f.alive) { this.choosing(f, cleanInput(all[all.length - 1] ?? still(f.yaw))); continue }
      // What somebody's body has begun is counted in steps of their own, so that it comes out as their page had it.
      if (!all.length) shift(f, 1)
      all.forEach((raw, i) => { if (i) shift(f, -1); this.act(f, cleanInput(raw), live) })
      this.mend(f)
    }
    this.catchUp()
    for (const shot of [...state.shots]) this.fly(shot)
    state.shots = state.shots.filter(s => s.until > state.tick)
    this.runMines(); this.runTurrets(); this.runBuds(); this.runFires()
    if (state.phase === 'live') this.flood()
    if (state.phase === 'won' && state.tick >= state.restUntil && !state.fighters.some(f => f.here && f.offer.length)) this.nextRound()
    if (state.trail) {
      state.trail.push(state.fighters.filter(f => f.alive).map(f => [f.id, ...f.at]))
      if (state.trail.length > REWIND) state.trail.shift()
    }
    return this.events
  }
  /** What somebody who is up does with one input. */
  private act(f: Fighter, input: Input, live: boolean) {
    const { state } = this
    f.yaw = input.yaw; f.pitch = input.pitch; f.aim = input.aim
    if (input.weapon && this.build(f).weapons.includes(input.weapon) && input.weapon !== f.weapon) { f.weapon = input.weapon; f.shotAt = Math.max(f.shotAt, state.tick + secs(0.18)) }
    this.move(f, input, state.phase !== 'count' || live)
    if (!live) return
    this.behind = state.trail ? input.late ?? 0 : 0
    this.stepOf = input.n ?? 0
    this.shoot(f, input)
    this.behind = this.stepOf = 0
    if (input.deploy && !this.guessing) this.deploy(f)
  }
  /** Shots of people who play from a distance fly their first steps among the others as their owner saw them, and are then where everybody else's are. */
  private catchUp() {
    const { state } = this
    for (const { shot, late } of this.delayed.splice(0)) for (let back = late - 1; back > 0; back--) {
      const then = state.trail?.[state.trail.length - back]
      if (!then) continue
      const moved: { f: Fighter; now: Vec3; was: Vec3 }[] = []
      for (const [id, x, y, z] of then) { const f = this.fighter(id); if (f?.alive && id !== shot.owner) { const was: Vec3 = [x, y, z]; moved.push({ f, now: f.at, was }); f.at = was } }
      shot.born--; shot.until--
      this.fly(shot)
      // Whoever was set down somewhere else meanwhile stays there.
      for (const { f, now, was } of moved) if (f.at === was) f.at = now
    }
  }
  /**
   * What one input will do for somebody's own body and hand, worked out on their
   * own page before the room service has answered: `f` moves, and the events and
   * the shots that leave come back. The match itself is as it was.
   */
  foresee(f: Fighter, input: Input, tick: number): { events: WizEvent[]; shots: Shot[] } {
    const { state, events } = this, { tick: now, shots, nextId, dice: kept } = state
    state.tick = tick; state.shots = []; state.dice = dice(tick); this.events = []; this.guessing = true
    try {
      this.act(f, cleanInput(input), state.phase === 'live' || (state.phase === 'count' && tick >= state.startsAt))
      return { events: this.events, shots: state.shots }
    } finally { state.tick = now; state.shots = shots; state.nextId = nextId; state.dice = kept; this.events = events; this.guessing = false }
  }
  /** One step of a shot from `foresee`: it flies and bounces, and touches nobody. */
  glide(shot: Shot) {
    const { events } = this
    this.events = []; this.guessing = true
    try { this.fly(shot) } finally { this.events = events; this.guessing = false }
  }

  /** The last two of a round, and everybody once the drains back up, stand in a spotlight that shows over the walls. */
  get lit() { const { state } = this; return state.phase === 'live' && (this.fought > FLOOD.after || (state.fighters.filter(f => f.here).length > 2 && state.fighters.filter(f => f.alive).length === 2)) }
  /** How long this round has been fought, in seconds. */
  get fought() { return Math.max(0, this.state.tick - this.state.startsAt) * DT }
  private flood() {
    const ticks = this.state.tick - this.state.startsAt - secs(FLOOD.after), over = ticks * DT
    if (ticks < 0) return
    if (!ticks) this.events.push({ type: 'flood' })
    for (const f of this.state.fighters) if (f.alive) this.hurt(f, (FLOOD.hurts + FLOOD.more * over) * DT, f.id, 'flood', plus(f.at, [0, 0.3, 0]))
  }
  /** One left standing has the round; it is over there and then, so nobody ever goes down with the last of the others. */
  private judge(told: WizEvent[]) {
    const { state } = this, up = state.fighters.filter(f => f.alive)
    if (state.phase !== 'live' || up.length > 1) return
    const last = up[0]
    if (!last) { this.nextRound(); return }
    last.score++
    told.push({ type: 'round', n: state.round, winner: last.id })
    if (state.target && last.score >= state.target) {
      state.phase = 'over'; state.winner = last.id
      for (const f of state.fighters) f.offer = []
      told.push({ type: 'over', winner: last.id })
      return
    }
    state.phase = 'won'; state.restUntil = state.tick + secs(ROUND.rest)
  }
  private nextRound() {
    const { state } = this
    state.round++; state.phase = 'count'; state.startsAt = state.tick + secs(ROUND.ready)
    state.shots = []; state.mines = []; state.turrets = []; state.puddles = []; state.jars = state.jars.map(() => 0)
    for (const f of state.fighters) { f.alive = false; f.streak = 0 }
    for (const f of state.fighters) if (f.here) this.bringBack(f)
  }

  private choosing(f: Fighter, input: Input) {
    const { tick } = this.state
    if (f.offer.length && tick - f.fellAt > 12) {
      const choice = input.pick !== null && input.pick < f.offer.length ? input.pick : this.hurry <= 0 ? 0 : null
      if (choice !== null) this.grow(f, f.offer[choice]!)
    }
  }
  /** Seconds until a round that is over chooses for whoever has not; endless while one is being fought, and in a match with no patience set. */
  get hurry() { const { phase, patience, restUntil, tick } = this.state; return phase === 'won' && patience ? patience - ROUND.rest + (restUntil - tick) * DT : Infinity }
  private grow(f: Fighter, id: string) {
    const had = this.build(f).combos
    f.taken.push(id)
    f.offer = []
    const build = this.build(f)
    this.events.push({ type: 'grow', who: f.id, id, rank: f.taken.filter(t => t === id).length })
    for (const combo of build.combos) if (!had.includes(combo)) this.events.push({ type: 'combo', who: f.id, id: combo })
    // A new weapon is what they wanted it for.
    const { weapon } = mutationOf(id)
    if (weapon) f.weapon = weapon
  }
  /** The way in that is furthest from everybody who is up, near enough. */
  private bringBack(f: Fighter) {
    const { state, arena } = this
    let best = arena.spawns[0]!, view = 0, most = -1
    for (const [i, spawn] of arena.spawns.entries()) {
      let near = 60
      for (const o of state.fighters) if (o.alive && o !== f) { const way = arena.apart(spawn, o.at); near = Math.min(near, Math.hypot(way[0], way[2])) }
      const worth = Math.min(near, 24) + roll(state.dice) * 8
      if (worth > most) { most = worth; best = spawn; view = arena.views[i]! }
    }
    const build = this.build(f)
    f.at = [...best]; f.velocity = [0, 0, 0]; f.grounded = true; f.jumps = 0
    f.yaw = view
    f.alive = true; f.health = build.health; f.plates = build.plates
    f.burnUntil = f.chillUntil = 0; f.dashAt = f.dashUntil = f.shotAt = f.mineAt = f.turretAt = f.guardAt = state.tick
    f.hurtBy = -1; f.hurtAt = -9999; f.heldFor = 0
    f.safeUntil = Math.max(state.tick, state.startsAt) + secs(ROUND.safe)
    this.events.push({ type: 'back', who: f.id, at: [...best] })
  }

  private move(f: Fighter, input: Input, live: boolean) {
    const { arena, state: { tick } } = this, build = this.build(f), v = f.velocity
    const jump = input.jump && !f.held.jump, dash = input.dash && !f.held.dash
    f.held.jump = input.jump; f.held.dash = input.dash
    if (live && dash && tick >= f.dashAt) {
      const push = Math.hypot(input.move[0], input.move[1])
      f.dashWay = push > 0.2 ? [input.move[0] / push, input.move[1] / push] : [Math.sin(f.yaw), Math.cos(f.yaw)]
      f.dashUntil = tick + secs(PACE.dashFor)
      f.dashAt = tick + secs(PACE.dashEvery * build.dash)
      this.events.push({ type: 'dash', who: f.id, at: [...f.at], way: [...f.dashWay] })
    }
    if (tick < f.dashUntil) {
      v[0] = f.dashWay[0] * PACE.dash; v[2] = f.dashWay[1] * PACE.dash; v[1] = Math.max(v[1], 0)
      if (build.trail && tick % 3 === 0) this.burnFloor(f, f.at, 0.9, 1.6 + build.trail)
    } else {
      const run = PACE.run * build.pace * (tick < f.chillUntil ? 0.58 : 1), want: [number, number] = live ? [input.move[0] * run, input.move[1] * run] : [0, 0]
      const dx = want[0] - v[0], dz = want[1] - v[2], gap = Math.hypot(dx, dz), most = (f.grounded ? PACE.ground : PACE.air) * DT
      const k = gap > most ? most / gap : 1
      v[0] += dx * k; v[2] += dz * k
    }
    if (live && jump && (f.grounded || f.jumps < build.jumps)) {
      this.events.push({ type: 'jump', who: f.id, at: [...f.at], again: !f.grounded })
      // Off a ledge without a jump, the first one is spent.
      if (!f.grounded && f.jumps === 0) f.jumps = 1
      if (f.grounded || f.jumps < build.jumps) { v[1] = f.grounded ? PACE.jump : PACE.second; f.jumps++; f.grounded = false }
    }
    for (const [dx, dz] of [[v[0] * DT, v[2] * DT], input.nudge] as const) {
      if (dx && !arena.blocked(f.at[0] + dx, f.at[2], BODY.radius, f.at[1])) f.at[0] += dx; else if (dx) v[0] = 0
      if (dz && !arena.blocked(f.at[0], f.at[2] + dz, BODY.radius, f.at[1])) f.at[2] += dz; else if (dz) v[2] = 0
    }
    const from: Vec3 = [...f.at]
    if (arena.wrap(f.at)) this.events.push({ type: 'drain', who: f.id, from, to: [...f.at] })
    if (!f.grounded) v[1] -= PACE.gravity * DT
    f.at[1] += v[1] * DT
    // The vault is high; the mouth of a drain is not.
    const top = (arena.isDrain(arena.column(f.at[0]), arena.row(f.at[2])) ? DRAIN + 0.1 : CEILING) - BODY.height
    if (f.at[1] > top) { f.at[1] = top; v[1] = Math.min(v[1], 0) }
    const floor = arena.floor(f.at[0], f.at[2], BODY.radius, f.at[1])
    if (f.at[1] <= floor || (f.grounded && f.at[1] - floor < 0.05)) {
      f.at[1] = floor
      if (v[1] <= 0) { v[1] = 0; f.grounded = true; f.jumps = 0 }
      if (live && arena.mark(arena.column(f.at[0]), arena.row(f.at[2])) === 'o') {
        v[1] = PACE.spring; f.grounded = false; f.jumps = 1
        this.events.push({ type: 'spring', who: f.id, at: [...f.at] })
      }
    } else f.grounded = false
  }
  /** What grows back, and what is lying about to help. */
  private mend(f: Fighter) {
    const { state, arena } = this, build = this.build(f), rested = (state.tick - f.hurtAt) * DT
    if (tickBurns(f, state.tick)) this.hurt(f, f.burnRate * DT, f.burnBy, 'fire', plus(f.at, [0, 1, 0]))
    if (!f.alive) return
    if (rested > 6) f.health = Math.min(build.health, f.health + 4 * DT)
    if (rested > 2 && build.nurse && build.buds) f.health = Math.min(build.health, f.health + build.nurse * build.buds * DT)
    if (rested > 4) f.plates = Math.min(build.plates, f.plates + 24 * DT)
    arena.jars.forEach((jar, i) => {
      if (state.tick < state.jars[i]! || f.health >= build.health || Math.hypot(f.at[0] - jar[0], f.at[2] - jar[2]) > JAR.reach || Math.abs(f.at[1] - jar[1]) > 1.5) return
      state.jars[i] = state.tick + secs(JAR.every)
      f.health = Math.min(build.health, f.health + JAR.heals)
      this.events.push({ type: 'jar', who: f.id, at: [...jar] })
    })
  }

  private shoot(f: Fighter, input: Input) {
    const { state } = this
    if (!input.fire) { f.heldFor = Math.max(0, f.heldFor - 2); return }
    f.heldFor = Math.min(secs(2.5), f.heldFor + 1)
    if (state.tick < f.shotAt) return
    const build = this.build(f), weapon = WEAPONS[f.weapon], brass = build.combos.includes('brass-section') ? 1 + 0.45 * f.heldFor / secs(2.5) : 1
    f.shotAt = state.tick + Math.max(2, Math.round(HZ / (weapon.rate * build.rate * brass)))
    f.safeUntil = Math.min(f.safeUntil, state.tick)
    f.shots++
    const fire = build.fireEvery > 0 && f.shots % build.fireEvery === 0
    // Out of the hand, unless the hand is through a wall.
    const chest = plus(f.at, [0, 1.3, 0]), hand = plus(f.at, input.muzzle), gap = minus(hand, chest), far = length(gap)
    const from = far > 0.01 && this.arena.trace(chest, unit(gap), far).hit ? chest : hand
    const scatter = f.weapon === 'scatter', count = weapon.pellets + build.pellets * (scatter ? 2 : 1), aim = input.aim, yaw = Math.atan2(aim[0], aim[2]), flat = Math.hypot(aim[0], aim[2])
    for (let i = 0; i < count; i++) {
      const fan = scatter ? 0 : (i - (count - 1) / 2) * (f.weapon === 'needle' ? 0.05 : 0.075), loose = weapon.spread
      const turn = yaw + fan + between(state.dice, -loose, loose), up = aim[1] + between(state.dice, -loose, loose)
      const way = unit([Math.sin(turn) * flat, up, Math.cos(turn) * flat])
      this.launch(f, f.weapon, from, way, weapon.speed * build.speed, {
        size: weapon.size * build.size, damage: weapon.damage * build.damage, gravity: weapon.gravity, life: weapon.life + build.bounces * 0.35,
        bounces: weapon.bounces + build.bounces, pierce: weapon.pierce + build.pierce, blast: weapon.blast * build.blast, fire, quiet: i > 0,
      })
    }
    // A heavy shot is felt.
    if (f.weapon === 'glob' || f.weapon === 'rail' || scatter) { f.velocity[0] -= aim[0] * 2.4; f.velocity[2] -= aim[2] * 2.4 }
  }
  private launch(f: Fighter, kind: ShotKind, at: Vec3, way: Vec3, speed: number, shot: { size: number; damage: number; gravity: number; life: number; bounces: number; pierce: number; blast: number; fire: boolean; quiet?: boolean }) {
    const { state } = this, build = this.build(f), rubber = build.bounces > 0
    if (shot.fire) speed *= 0.86
    const mine = state.shots.filter(s => s.owner === f.id)
    if (mine.length >= LIMITS.each) mine[0]!.until = 0
    if (state.shots.length >= LIMITS.shots) state.shots.shift()
    state.shots.push({
      id: state.nextId++, owner: f.id, kind, at: [...at], velocity: [way[0] * speed, way[1] * speed, way[2] * speed],
      size: shot.fire ? Math.max(shot.size, 0.2) : shot.size, damage: shot.fire ? shot.damage * 1.15 : shot.damage, gravity: shot.gravity, until: state.tick + secs(shot.life), born: state.tick,
      bounces: shot.bounces, bounced: 0, bounceDamage: build.bounceDamage, bounceSpeed: build.bounceSpeed, split: rubber ? build.split : 0, bank: rubber ? build.bank : 0, homing: build.homing, pierce: shot.pierce,
      fire: shot.fire ? build.burn : 0, blast: shot.fire ? Math.max(shot.blast, 1.7 * build.blast) : shot.blast, puddle: shot.fire || kind === 'glob' ? build.puddle : 0,
      chain: build.chain, far: kind === 'bud' && build.combos.includes('tesla-choir'), freeze: build.combos.includes('slush-fund'), chill: build.chill,
      molten: shot.fire && build.combos.includes('molten-superballs'), cluster: build.combos.includes('cluster-headache'), back: false, struck: [], n: this.stepOf,
    })
    if (this.behind > 1) this.delayed.push({ shot: state.shots[state.shots.length - 1]!, late: this.behind })
    if (!shot.quiet) this.events.push({ type: 'shot', by: f.id, kind, at: [...at], way: [...way], fire: shot.fire, ...(this.stepOf ? { n: this.stepOf } : {}) })
  }

  /** Whoever is nearest to a point, not its owner, and in sight. */
  nearest(at: Vec3, owner: number, reach: number, not: readonly number[] = []): Fighter | null {
    let best: Fighter | null = null, least = reach
    for (const o of this.state.fighters) {
      if (!o.alive || o.id === owner || not.includes(o.id) || this.state.tick < o.safeUntil) continue
      const chest = plus(o.at, [0, 1.1, 0]), far = length(minus(chest, at))
      if (far < least && this.arena.sees(at, chest)) { least = far; best = o }
    }
    return best
  }
  private fly(s: Shot) {
    const { state, arena } = this
    if (s.until <= state.tick) return
    const owner = this.fighter(s.owner)
    if (!owner) { s.until = 0; return }
    if (s.kind === 'boomer' && !s.back && state.tick - s.born > secs(0.55)) { s.back = true; s.struck = [] }
    let speed = length(s.velocity)
    if (s.back) {
      const home = minus(plus(owner.at, [0, 1.2, 0]), s.at), far = length(home)
      if (far < 0.9 || !owner.alive) { s.until = 0; return }
      s.velocity = plus([0, 0, 0], unit(home), 30)
    } else if (s.homing && state.tick % 2 === 0) {
      const prey = this.nearest(s.at, s.owner, 13, s.struck)
      if (prey) this.lean(s, prey, s.homing * 0.055)
    }
    s.velocity[1] -= s.gravity * DT
    speed = length(s.velocity)
    const steps = Math.max(1, Math.ceil(speed * DT / 0.3)), k = DT / steps
    for (let n = 0; n < steps && s.until > state.tick; n++) {
      for (const axis of [0, 1, 2] as const) {
        const before = s.at[axis]
        s.at[axis] += s.velocity[axis]! * k
        arena.wrap(s.at)
        if (s.back || !arena.solid(...s.at)) continue
        s.at[axis] = before
        const normal: Vec3 = [0, 0, 0]
        normal[axis] = s.velocity[axis]! > 0 ? -1 : 1
        if (this.meets(s, axis, normal)) return
      }
      if (this.strikes(s, owner)) return
    }
  }
  /** Turns a shot some of the way toward somebody, at the speed it has. */
  private lean(s: Shot, prey: Fighter, share: number) {
    const speed = length(s.velocity), want = unit(minus(plus(prey.at, [0, 1.1, 0]), s.at)), now = unit(s.velocity)
    if (now[0] * want[0] + now[1] * want[1] + now[2] * want[2] < 0.2 && share < 0.3) return
    s.velocity = plus([0, 0, 0], unit(plus(now, minus(want, now), Math.min(1, share))), speed)
  }
  /** A shot meets the maze. True when that is the end of it. */
  private meets(s: Shot, axis: 0 | 1 | 2, normal: Vec3): boolean {
    const { state } = this
    if (s.kind === 'boomer') { s.back = true; s.struck = []; this.events.push({ type: 'bounce', at: [...s.at], normal, kind: s.kind, by: s.owner, fire: false, bounced: 1 }); return false }
    if (s.bounces <= 0) {
      s.until = 0
      if (s.blast > 0) this.explode(s.at, s.blast, s.damage, s.owner, s.kind === 'glob' || s.fire ? 'blast' : 'shot', [], s.fire, s.puddle)
      else this.events.push({ type: 'splat', at: [...s.at], normal, kind: s.kind, by: s.owner, size: s.size })
      return true
    }
    s.velocity[axis] *= s.gravity > 6 ? -0.72 : -1
    s.bounces--; s.bounced++
    s.damage *= 1 + s.bounceDamage
    const faster = Math.min(1 + s.bounceSpeed, 78 / (length(s.velocity) || 1))
    if (s.bounceSpeed && faster > 1) s.velocity = plus([0, 0, 0], s.velocity, faster)
    this.events.push({ type: 'bounce', at: [...s.at], normal, kind: s.kind, by: s.owner, fire: s.fire > 0, bounced: s.bounced })
    if (s.molten) this.explode(s.at, s.blast * 0.8, s.damage * 0.6, s.owner, 'blast', [], s.fire, 0)
    if (s.split > 0 && !this.guessing) {
      s.split--
      const mine = state.shots.filter(o => o.owner === s.owner && o.until > state.tick).length
      if (mine < LIMITS.each && state.shots.length < LIMITS.shots) {
        const turn = between(state.dice, 0.25, 0.6) * (roll(state.dice) < 0.5 ? -1 : 1), [x, y, z] = s.velocity, c = Math.cos(turn), q = Math.sin(turn)
        const twin: Shot = { ...s, id: state.nextId++, at: [...s.at], velocity: [x * c + z * q, y, z * c - x * q], damage: s.damage * 0.75, struck: [...s.struck] }
        if (s.fire && !s.cluster) { twin.fire = 0; twin.molten = false; twin.puddle = 0; if (s.kind !== 'glob') twin.blast = 0 }
        // The twin must not set out into the wall it came from.
        if (Math.sign(twin.velocity[axis]) !== normal[axis] && twin.velocity[axis] !== 0) twin.velocity[axis] *= -1
        state.shots.push(twin)
      }
    }
    if (s.bank) { const prey = this.nearest(s.at, s.owner, 18, s.struck); if (prey) this.lean(s, prey, 0.3 + 0.3 * s.bank) }
    return false
  }
  /** A shot meets somebody, or something they planted. True when that is the end of it. */
  private strikes(s: Shot, owner: Fighter): boolean {
    const { state } = this
    if (this.guessing) return false
    for (const o of state.fighters) {
      if (!o.alive || o.id === s.owner || s.struck.includes(o.id) || state.tick < o.safeUntil) continue
      const scale = this.build(o).scale, y = clamp(s.at[1], o.at[1] + 0.35 * scale, o.at[1] + 1.4 * scale), reach = BODY.radius * scale + s.size / 2 + 0.05
      if ((s.at[0] - o.at[0]) ** 2 + (s.at[1] - y) ** 2 + (s.at[2] - o.at[2]) ** 2 > reach * reach) continue
      s.struck.push(o.id)
      const cause: Cause = s.kind === 'spore' ? 'turret' : s.kind === 'bud' ? 'bud' : 'shot', dealt = this.hurt(o, s.damage, s.owner, cause, s.at)
      const push = unit(s.velocity)
      o.velocity[0] += push[0] * Math.min(6, s.damage * 0.1); o.velocity[2] += push[2] * Math.min(6, s.damage * 0.1)
      if (dealt > 0) {
        if (s.chill) o.chillUntil = Math.max(o.chillUntil, state.tick + secs(s.chill))
        if (s.fire) this.ignite(o, s)
        if (s.chain) this.jumpOn(s, o)
        const { leech } = this.build(owner)
        if (leech && owner.alive) owner.health = Math.min(this.build(owner).health, owner.health + dealt * leech)
      }
      if (s.blast > 0) { this.explode(s.at, s.blast, s.damage * 0.7, s.owner, 'blast', [o.id], s.fire, s.puddle); s.until = 0; return true }
      if (s.pierce-- <= 0) { s.until = 0; return true }
    }
    for (const t of state.turrets) {
      if (t.owner === s.owner || s.struck.includes(t.id) || length(minus(s.at, plus(t.at, [0, 0.55, 0]))) > 0.5 + s.size / 2) continue
      s.struck.push(t.id)
      t.health -= s.damage
      this.events.push({ type: 'splat', at: [...s.at], normal: [0, 1, 0], kind: s.kind, by: s.owner, size: s.size })
      if (s.blast > 0) this.explode(s.at, s.blast, s.damage * 0.7, s.owner, 'blast', [], s.fire, s.puddle)
      if (s.blast > 0 || s.pierce-- <= 0) { s.until = 0; return true }
    }
    // A mine that is shot goes off, whoever is by.
    for (const m of state.mines) if (m.owner !== s.owner && !m.goesAt && length(minus(s.at, plus(m.at, [0, 0.1, 0]))) < 0.32 + s.size / 2) { m.goesAt = state.tick + 2; s.until = 0; return true }
    return false
  }
  private ignite(o: Fighter, s: { fire: number; owner: number }) {
    const { tick } = this.state
    o.burnUntil = tick + secs(1.6); o.burnBy = s.owner; o.burnRate = 4 + 3 * s.fire
  }
  private jumpOn(s: Shot, from: Fighter) {
    const hit = [from.id]
    let at: Vec3 = plus(from.at, [0, 1.1, 0]), damage = s.damage * 0.55
    for (let i = 0; i < s.chain; i++) {
      const next = this.nearest(at, s.owner, s.far ? 13 : 7.5, hit)
      if (!next) return
      const to = plus(next.at, [0, 1.1, 0])
      this.events.push({ type: 'chain', from: at, to, by: s.owner })
      if (this.hurt(next, damage, s.owner, 'chain', to) && s.freeze) next.chillUntil = Math.max(next.chillUntil, this.state.tick + secs(1.2))
      hit.push(next.id); at = to; damage *= 0.8
    }
  }

  private explode(at: Vec3, size: number, damage: number, by: number, cause: Cause, not: readonly number[], fire: number, puddle: number) {
    const { state, arena } = this, middle: Vec3 = [...at]
    if (this.guessing) return
    this.events.push({ type: 'boom', at: middle, size, by, cause })
    for (const o of state.fighters) {
      if (!o.alive || not.includes(o.id)) continue
      const chest = plus(o.at, [0, 0.95, 0]), way = minus(chest, middle), far = Math.max(0, length(way) - BODY.radius)
      if (far > size || !arena.sees(plus(middle, unit(way), 0.05), chest)) continue
      const share = 1 - 0.55 * far / size, own = o.id === by, push = unit(way)
      if (this.hurt(o, damage * share * (own ? 0.3 : 1), by, cause, middle) && fire && !own && o.alive) this.ignite(o, { fire, owner: by })
      if (state.tick < o.safeUntil && !own) continue
      o.velocity[0] += push[0] * 7 * share; o.velocity[2] += push[2] * 7 * share; o.velocity[1] = Math.max(o.velocity[1], (own ? 6.5 : 3.5) * share); o.grounded = false
    }
    for (const t of state.turrets) if (t.owner !== by && length(minus(t.at, middle)) < size + 0.4) t.health -= damage * 0.8
    for (const m of state.mines) if (!m.goesAt && m.owner !== by && length(minus(m.at, middle)) < size) m.goesAt = state.tick + 6
    if (puddle > 0) this.burnFloor(this.fighter(by), middle, 1.4, puddle)
  }
  private burnFloor(f: Fighter | undefined, at: Vec3, size: number, seconds: number) {
    const { state, arena } = this
    if (!f || this.guessing) return
    const floor = arena.floor(at[0], at[2], 0.1, at[1])
    if (at[1] - floor > 1.3) return
    const near = state.puddles.find(p => p.owner === f.id && Math.hypot(p.at[0] - at[0], p.at[2] - at[2]) < size * 0.5 && Math.abs(p.at[1] - floor) < 0.3)
    if (near) { near.until = Math.max(near.until, state.tick + secs(seconds)); return }
    if (state.puddles.length >= LIMITS.puddles) state.puddles.shift()
    state.puddles.push({ id: state.nextId++, owner: f.id, at: [at[0], floor, at[2]], size, until: state.tick + secs(seconds) })
  }

  /** What really got through, after everything they have to say about it. */
  private hurt(o: Fighter, amount: number, by: number, cause: Cause, at: Vec3): number {
    const { state } = this, build = this.build(o), from = this.fighter(by)
    if (!o.alive || amount <= 0 || state.phase !== 'live' || state.tick < o.safeUntil || (build.phase && state.tick < o.dashUntil)) return 0
    if (from && from !== o) {
      if (from.nemesis === o.id) amount *= 1 + this.build(from).grudge
      if (build.guard && build.buds && cause !== 'fire' && state.tick >= o.guardAt) {
        o.guardAt = state.tick + secs(6 / build.guard)
        this.events.push({ type: 'guard', who: o.id, at: [...at] })
        return 0
      }
      o.hurtBy = by
    }
    o.hurtAt = state.tick
    const soaked = Math.min(o.plates, amount), slow = cause === 'fire' || cause === 'flood'
    if (soaked > 0) { o.plates -= soaked; if (!slow) this.events.push({ type: 'plates', who: o.id, at: [...at] }) }
    o.health -= amount - soaked
    if (!slow || state.tick % 20 === 0) this.events.push({ type: 'hit', who: o.id, by, at: [...at], amount: slow ? amount * 20 : amount, cause })
    if (o.health <= 0) this.fall(o, cause)
    return amount
  }
  private fall(o: Fighter, cause: Cause) {
    const { state } = this, build = this.build(o), by = o.hurtBy !== o.id ? this.fighter(o.hurtBy) : undefined
    o.alive = false; o.health = 0; o.falls++
    o.fellAt = state.tick
    if (by?.here) {
      by.splats++; by.streak++; by.best = Math.max(by.best, by.streak)
      o.nemesis = by.id
      if (this.build(by).combos.includes('flea-circus')) by.dashAt = state.tick
    }
    this.events.push({ type: 'fall', who: o.id, by: by?.here ? by.id : null, cause, at: plus(o.at, [0, 0.9, 0]) })
    o.offer = offerFor(o.taken, state.dice)
    this.events.push({ type: 'offer', who: o.id, offer: [...o.offer] })
    // Judged before they go off: the last of the others cannot take the winner along.
    this.judge(this.events)
    if (build.volatile) this.explode(plus(o.at, [0, 0.9, 0]), (2.6 + build.volatile) * (build.combos.includes('kaiju-finale') ? 1.8 : 1), 30 + 25 * build.volatile, o.id, 'finale', [o.id], 1, 0)
  }

  /** The one button that plants whatever somebody grows. */
  private deploy(f: Fighter) {
    const { state, arena } = this, build = this.build(f)
    if (build.turrets && state.tick >= f.turretAt) {
      const ahead = plus(f.at, [Math.sin(f.yaw) * 1.1, 0, Math.cos(f.yaw) * 1.1]), free = !arena.blocked(ahead[0], ahead[2], 0.35, f.at[1]) && Math.abs(ahead[0]) < arena.width / 2 && Math.abs(ahead[2]) < arena.depth / 2
      const at: Vec3 = free ? ahead : [...f.at]
      at[1] = arena.floor(at[0], at[2], 0.2, f.at[1])
      const own = state.turrets.filter(t => t.owner === f.id)
      if (own.length >= build.turrets) state.turrets.splice(state.turrets.indexOf(own[0]!), 1)
      if (state.turrets.length < LIMITS.turrets) {
        state.turrets.push({ id: state.nextId++, owner: f.id, at, yaw: f.yaw, health: TURRET.health, until: state.tick + secs(TURRET.lasts + 9 * build.overtime), shotAt: state.tick + secs(0.7), prey: -1, sawAt: 0 })
        f.turretAt = state.tick + secs(TURRET.every)
        f.mineAt = Math.max(f.mineAt, state.tick + secs(0.3))
        this.events.push({ type: 'turret', by: f.id, at: [...at] })
      }
    }
    if (build.mines && state.tick >= f.mineAt && f.grounded) {
      const own = state.mines.filter(m => m.owner === f.id)
      if (own.length >= build.mines) state.mines.splice(state.mines.indexOf(own[0]!), 1)
      state.mines.push({ id: state.nextId++, owner: f.id, at: [...f.at], armsAt: state.tick + secs(MINE.arm), goesAt: 0 })
      f.mineAt = state.tick + secs(MINE.every)
      this.events.push({ type: 'mine', by: f.id, at: [...f.at] })
    }
  }
  private runMines() {
    const { state } = this
    for (const m of [...state.mines]) {
      if (!m.goesAt) {
        if (state.tick < m.armsAt) continue
        const near = state.fighters.some(o => o.alive && o.id !== m.owner && state.tick >= o.safeUntil && length(minus(plus(o.at, [0, 0.3, 0]), m.at)) < MINE.reach && this.arena.sees(plus(m.at, [0, 0.3, 0]), plus(o.at, [0, 0.9, 0])))
        if (near) { m.goesAt = state.tick + secs(MINE.fuse); this.events.push({ type: 'armed', at: [...m.at] }) }
        continue
      }
      if (state.tick < m.goesAt) continue
      state.mines.splice(state.mines.indexOf(m), 1)
      const owner = this.fighter(m.owner)
      if (!owner) continue
      const build = this.build(owner), at = plus(m.at, [0, 0.35, 0]), hot = build.combos.includes('hot-feet')
      this.explode(at, MINE.blast * build.blast, MINE.damage, m.owner, 'mine', [], hot ? 1 : 0, hot ? 2.5 + build.puddle : 0)
      for (let i = 0; i < build.cluster; i++) {
        const turn = (i + roll(state.dice)) / build.cluster * Math.PI * 2
        this.launch(owner, 'bit', at, unit([Math.sin(turn) * 0.8, 1, Math.cos(turn) * 0.8]), 7, { size: 0.18, damage: 22, gravity: 14, life: 2.4, bounces: 1, pierce: 0, blast: 1.6 * build.blast, fire: false, quiet: true })
      }
    }
  }
  private runTurrets() {
    const { state } = this
    state.turrets = state.turrets.filter(t => { const gone = t.health <= 0 || state.tick >= t.until; if (gone) this.events.push({ type: 'wilt', at: [...t.at] }); return !gone })
    if (state.phase !== 'live') return
    for (const t of state.turrets) {
      const owner = this.fighter(t.owner)!, eye = plus(t.at, [0, 0.85, 0]), prey = (state.tick + t.id) % 6 === 0 || t.prey >= 0 ? this.nearest(eye, t.owner, TURRET.reach) : null
      if (!prey) { t.prey = -1; continue }
      // It has to notice somebody first.
      if (t.prey !== prey.id) { t.prey = prey.id; t.sawAt = state.tick }
      const build = this.build(owner), speed = 34, way = minus(plus(prey.at, [0, 1.05, 0]), eye), soon = length(way) / speed
      const aim = unit(plus(way, [prey.velocity[0], 0, prey.velocity[2]], soon * 0.6))
      t.yaw = Math.atan2(aim[0], aim[2])
      if (state.tick < t.shotAt || state.tick - t.sawAt < secs(TURRET.notices)) continue
      t.shotAt = state.tick + Math.round(HZ / (TURRET.rate * (1 + 0.3 * build.overtime)))
      const loose = 0.035, aimed = unit([aim[0] + between(state.dice, -loose, loose), aim[1] + between(state.dice, -loose, loose), aim[2] + between(state.dice, -loose, loose)])
      const fire = build.fireEvery > 0 && roll(state.dice) < 1 / build.fireEvery
      this.launch(owner, 'spore', plus(eye, aimed, 0.45), aimed, speed, { size: 0.14, damage: TURRET.damage * build.damage, gravity: 0, life: 1.4, bounces: build.bounces + (build.combos.includes('pinball-garden') ? 2 : 0), pierce: 0, blast: 0, fire })
    }
  }
  private runBuds() {
    const { state } = this
    if (state.phase !== 'live') return
    for (const f of state.fighters) {
      const build = this.build(f)
      if (!f.alive || !build.buds) continue
      for (let i = 0; i < build.buds; i++) {
        if (state.tick < f.budAt[i]!) continue
        const at = budAt(f, i, build.buds, state.tick), prey = this.arena.solid(...at) ? null : this.nearest(at, f.id, BUD.reach)
        f.budAt[i] = state.tick + (prey ? Math.round(HZ / (BUD.rate * (1 + 0.35 * build.overtime))) : 8)
        if (!prey) continue
        const way = unit(minus(plus(prey.at, [0, 1.05, 0]), at))
        this.launch(f, 'bud', at, way, 30, { size: 0.1, damage: BUD.damage * build.damage, gravity: 0, life: 1.2, bounces: build.bounces, pierce: 0, blast: 0, fire: false })
      }
    }
  }
  private runFires() {
    const { state } = this
    state.puddles = state.puddles.filter(p => p.until > state.tick)
    for (const p of state.puddles) for (const o of state.fighters) {
      if (o.alive && o.id !== p.owner && Math.hypot(o.at[0] - p.at[0], o.at[2] - p.at[2]) < p.size + 0.2 && Math.abs(o.at[1] - p.at[1]) < 0.6 && state.tick >= o.safeUntil) { o.burnUntil = Math.max(o.burnUntil, state.tick + 12); o.burnBy = p.owner; o.burnRate = Math.max(o.burnRate, 13) }
    }
  }
}
const shift = (f: Fighter, by: number) => { f.dashAt += by; f.dashUntil += by; f.shotAt += by }
const tickBurns = (f: Fighter, tick: number) => { if (tick >= f.burnUntil) { f.burnRate = 0; return false } return true }
/** Where a buddy hangs about: round its owner, a little above the shoulder. */
export function budAt(f: Pick<Fighter, 'at' | 'id'>, index: number, count: number, tick: number): Vec3 {
  const turn = tick * 0.035 + index / Math.max(1, count) * Math.PI * 2
  return [f.at[0] + Math.sin(turn) * 0.95, f.at[1] + 1.75 + 0.14 * Math.sin(tick * 0.07 + index * 2), f.at[2] + Math.cos(turn) * 0.95]
}
