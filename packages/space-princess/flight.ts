// The flight as a captain's chair flies it. Path, shots, targets, boss phases, checkpoints and
// what is saved are Kind Robots' own rules (rules/, copied); here is what a viewport round
// somebody adds to them: aim by pointing, a little pull toward what is pointed at, company for
// each picket, a boss that lasts as long as a boss should, and what the crew has to say.
import { SAYS } from './lines.ts'
import type { Line, LineId } from './lines.ts'
import { guided3dTangent } from './rules/path.ts'
import { guided3dSaveFromState, parseGuided3dSave, GUIDED3D_SAVE_KEY } from './rules/save.ts'
import { createGuided3dRun, guided3dBossTelegraph, restoreGuided3d, snapshotGuided3d, stepGuided3d } from './rules/sim.ts'
import type { Guided3dSave, Guided3dState, Guided3dTarget } from './rules/types.ts'
import type { V3 } from './plan.ts'

export const SAVE_KEY = GUIDED3D_SAVE_KEY
export type Stage = 'ready' | 'flying' | 'freed' | 'downed'
export type Kind = Guided3dTarget['kind']
/** `at` is in the flight's own units. */
export type Event =
  | { kind: 'shot'; big: boolean } | { kind: 'hurt' } | { kind: 'shielded' } | { kind: 'blocked'; at: V3 } | { kind: 'struck'; at: V3; what: Kind }
  | { kind: 'freed'; at: V3; what: Kind } | { kind: 'warning' } | { kind: 'volley' } | { kind: 'phase'; phase: 1 | 2 | 3 } | { kind: 'boss' } | { kind: 'checkpoint' }
  | { kind: 'won' } | { kind: 'downed' } | { kind: 'say'; line: Line }
export type Input = { /** Where somebody points, a unit long, from the ship. */ aim: V3; fire: boolean; charge: boolean; shield: boolean }
export const STILL: Input = { aim: [0, 0, 1], fire: false, charge: false, shield: false }

export const LIVES = 5
/** Strong enough for about a minute of it, with somebody who mostly hits. */
export const TOUGH = { boss: 2600, pod: 340, collar: 540 } as const
/** Ticks after a hit in which nothing else hurts. */
export const BREATH = 110
/** Seconds before the shield is back. */
export const SHIELD_REST = 2.4
/** Radians: how far beside something a pointing hand still means it. */
export const PULL = 0.075
const STEP = 1 / 60, BOSS_ROUND = 4.6

const unit = (v: V3): V3 => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l] }
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

/** A direction as the rules take it: so far to the right and up of the way the ship goes. Null for one that no gun can reach. */
export function aimOf(way: V3, pathTick: number): { aimX: number; aimY: number } | null {
  const t = guided3dTangent(pathTick), flat = Math.hypot(t.x, t.z), h: V3 = [t.x / flat, 0, t.z / flat], r: V3 = [h[2], 0, -h[0]], ahead = dot(way, h)
  if (ahead < 0.25) return null
  const s = flat / ahead, clamp = (v: number) => Math.max(-1, Math.min(1, v))
  return { aimX: clamp(s * dot(way, r)), aimY: clamp(s * way[1] - t.y) }
}

export class Flight {
  state: Guided3dState
  stage: Stage = 'ready'
  /** What happened since somebody last looked; whoever draws and plays it empties it. */
  readonly events: Event[] = []
  /** Where the shots go, once the pull has had its say, and what at. */
  aim: V3 = [0, 0, 1]
  locked: string | null = null
  /** Seconds until the shield can be used again. */
  rest = 0
  calm: boolean
  /** How many of them swim free: pickets, in this flight. */
  freed = 0
  /** Seconds since this stage began. */
  since = 0
  private checkpoint: Guided3dState
  private left = 0
  private lines = new Set<LineId>()
  private readonly homes = new Map<string, V3>()

  constructor(calm = false) { this.calm = calm; this.state = this.fresh(); this.checkpoint = snapshotGuided3d(this.state) }
  private fresh() {
    const state = createGuided3dRun({ seated: true, horizonStabilize: true, speedLimit: true, reducedFlashes: this.calm })
    state.lives = LIVES; state.bossHp = state.bossMaxHp = TOUGH.boss; return state
  }
  /** From the beginning. */
  start() { this.state = this.fresh(); this.checkpoint = snapshotGuided3d(this.state); this.homes.clear(); this.lines.clear(); this.freed = 0; this.rest = 0; this.left = 0; this.to('flying'); this.say('begin') }
  /** From the last checkpoint, with every heart back. */
  retry() {
    this.state = restoreGuided3d(this.checkpoint); this.state.comfort.reducedFlashes = this.calm; this.state.lives = LIVES; this.state.shots = []
    if (this.state.phase === 'boss') this.state.bossNextVolleyAt = this.state.tick + 120
    this.rest = 0; this.left = 0; this.to('flying'); this.lines.delete('again'); this.say('again')
  }
  setCalm(calm: boolean) { this.calm = calm; this.state.comfort.reducedFlashes = calm }
  save(): Guided3dSave { return guided3dSaveFromState(this.state) }
  get warned() { return guided3dBossTelegraph(this.state) }
  private to(stage: Stage) { this.stage = stage; this.since = 0 }
  private say(id: LineId) { if (this.lines.has(id)) return; this.lines.add(id); this.events.push({ kind: 'say', line: SAYS[id] }) }

  /** The nearest thing worth shooting that somebody all but points at. */
  private pull(way: V3): { way: V3; id: string | null } {
    const { ship, targets, shots, phase, bossPhase } = this.state; let best = Infinity, out = way, id: string | null = null
    const look = (at: { x: number; y: number; z: number }, radius: number, name: string) => {
      const d: V3 = [at.x - ship.x, at.y - ship.y, at.z - ship.z], far = Math.hypot(...d); if (far < 1.5 || far > 34) return
      const to = unit(d), off = Math.acos(Math.max(-1, Math.min(1, dot(way, to)))), wide = Math.atan(radius / far), beside = off - wide * 0.55
      if (beside > PULL || beside + far * 0.0008 >= best) return
      best = beside + far * 0.0008; id = name; out = off <= wide * 0.55 ? way : unit([way[0] + (to[0] - way[0]) * beside / off, way[1] + (to[1] - way[1]) * beside / off, way[2] + (to[2] - way[2]) * beside / off])
    }
    for (const t of targets) {
      if (!t.alive || t.kind === 'station') continue
      if (phase === 'boss' && (t.kind === 'pod' && bossPhase < 2 || t.kind === 'boss-collar' && bossPhase < 3 || t.kind === 'boss' && bossPhase >= 3)) continue
      look(t, t.radius, t.id)
    }
    // A shot on its way here counts for more the nearer it is.
    for (const s of shots) if (!s.fromPlayer && s.interceptable) look(s, s.radius + 0.3, 'shot-' + s.id)
    return { way: out, id }
  }

  step(seconds: number, input: Input) {
    this.since += seconds; this.rest = Math.max(0, this.rest - seconds)
    const way = unit(input.aim), pulled = this.pull(way); this.aim = pulled.way; this.locked = this.stage === 'flying' ? pulled.id : null
    if (this.stage !== 'flying') return
    this.left = Math.min(0.1, this.left + seconds)
    while (this.left >= STEP && this.stage === 'flying') { this.left -= STEP; this.tick(this.aim, input) }
  }

  private tick(way: V3, input: Input) {
    const { state } = this, aim = aimOf(way, state.pathTick), guns = aim !== null, before = { lives: state.lives, next: state.nextShotId, phase: state.phase, boss: state.bossPhase, collar: state.collarBroken, check: state.checkpoint.id, charge: state.charge, volley: state.bossNextVolleyAt }
    const alive = new Map(state.targets.filter(t => t.alive).map(t => [t.id, t.hp])), coming = new Map(state.shots.filter(s => !s.fromPlayer && s.interceptable).map(s => [s.id, s] as const))
    const shield = input.shield && this.rest <= 0 && state.shieldTimer <= 0
    if (shield) { this.rest = SHIELD_REST; this.events.push({ kind: 'shielded' }) }
    // The pod lies inside the seahorse's own round of hits: whoever points at it gets a clear way through.
    const boss = state.targets.find(t => t.kind === 'boss'); if (boss) boss.radius = this.locked === 'pearl-pod' ? 0.5 : BOSS_ROUND
    stepGuided3d(state, { aimX: aim?.aimX ?? 0, aimY: aim?.aimY ?? 0, fire: input.fire && guns, charge: input.charge && guns, dodge: false, shield, assist: false })
    // Only the one that leads each three shoots, and a gentle flight has half of everybody's shots.
    const leads = state.targets.filter(t => t.kind === 'picket' && t.id.split('-').length === 2)
    state.shots = state.shots.filter(s => s.fromPlayer || s.id < before.next || (!this.calm || s.id % 2 === 0) && (state.phase === 'boss' || leads.some(t => Math.hypot(t.x + s.vx - s.x, t.y + s.vy - s.y, t.z + s.vz - s.z) < 0.01)))
    // Somebody who was just hit gets a moment to look round.
    if (state.lives < before.lives) state.invuln = BREATH
    this.arrange(alive)
    for (const s of state.shots) if (s.id >= before.next && s.fromPlayer) this.events.push({ kind: 'shot', big: s.cue === 'ring' })
    for (const [id, s] of coming) if (!s.interceptable) this.events.push({ kind: 'blocked', at: [s.x, s.y, s.z] })
    for (const t of state.targets) {
      const hp = alive.get(t.id); if (hp === undefined) continue
      if (t.alive && t.hp < hp) this.events.push({ kind: 'struck', at: [t.x, t.y, t.z], what: t.kind })
      if (!t.alive) { if (t.kind === 'picket') { this.freed++; if (this.freed === 1) this.say('first') } else if (t.kind === 'collar') this.say('station'); else if (t.kind === 'pod') this.say('pod'); this.events.push({ kind: 'freed', at: [t.x, t.y, t.z], what: t.kind }) }
    }
    // The ones that the ship has passed swim on, unharmed.
    for (const t of state.targets) if (t.alive && (t.kind === 'picket' || t.kind === 'collar') && t.z < state.ship.z - 1) { t.alive = false; if (t.kind === 'collar') this.say('missed') }
    if (state.lives < before.lives) { this.events.push({ kind: 'hurt' }); if (state.lives === 1) this.say('low') }
    if (guided3dBossTelegraph(state) && state.bossNextVolleyAt - state.tick === 35) this.events.push({ kind: 'warning' })
    if (state.phase === 'boss' && state.bossNextVolleyAt !== before.volley) this.events.push({ kind: 'volley' })
    if (state.checkpoint.id !== before.check) { this.checkpoint = snapshotGuided3d(state); this.events.push({ kind: 'checkpoint' }) }
    if (state.phase === 'boss' && before.phase === 'flight') { this.events.push({ kind: 'boss' }); this.say('boss') }
    if (state.phase === 'boss' && state.bossPhase !== before.boss) { this.events.push({ kind: 'phase', phase: state.bossPhase }); this.say(state.bossPhase === 2 ? 'second' : 'third') }
    if (state.phase === 'flight' && state.pathTick > 60) this.say('aim')
    if (state.phase === 'flight' && state.pathTick > 400) this.say('charge')
    if (state.phase === 'rescued') { this.to('freed'); this.events.push({ kind: 'won' }); this.say('won') }
    if (state.phase === 'downed') { this.to('downed'); this.events.push({ kind: 'downed' }); this.say('downed') }
  }

  /** What is new gets its company, its strength and its place. */
  private arrange(known: ReadonlyMap<string, number>) {
    const { state } = this
    for (const t of [...state.targets]) {
      if (known.has(t.id) || this.homes.has(t.id)) continue
      if (t.kind === 'picket') {
        // Three together, in a slant: the rules' own one leads.
        const side = Math.sign(t.x - state.ship.x) || 1
        for (const [i, off] of ([[-side * 2.6, 1.7, 3.2], [side * 1.5, 2.9, 6]] as const).entries()) { const mate: Guided3dTarget = { ...t, id: `${t.id}-${i}`, x: t.x + off[0], y: t.y + off[1], z: t.z + off[2], hp: 16, maxHp: 16 }; state.targets.push(mate); this.homes.set(mate.id, [mate.x, mate.y, mate.z]) }
      } else if (t.kind === 'station' || t.kind === 'collar') { t.x -= 5; t.y += 0.8; this.say('help') } // Beside the rail, not on it.
      else if (t.kind === 'pod') t.hp = t.maxHp = TOUGH.pod
      else if (t.kind === 'boss-collar') t.hp = t.maxHp = TOUGH.collar
      this.homes.set(t.id, [t.x, t.y, t.z])
    }
    // They weave, each in its own time.
    for (const t of state.targets) { if (t.kind !== 'picket') continue; const h = this.homes.get(t.id)!, own = h[2] * 1.7 + h[1]; t.x = h[0] + Math.sin(state.tick / 46 + own) * 0.9; t.y = h[1] + Math.sin(state.tick / 33 + own * 2) * 0.45 }
  }
}

/** The best flight of them all, as the game keeps it. */
export function betterSave(old: Guided3dSave, now: Guided3dSave): Guided3dSave {
  return { ...now, rescuedStation: old.rescuedStation || now.rescuedStation, rescuedPod: old.rescuedPod || now.rescuedPod, collarBroken: old.collarBroken || now.collarBroken, cleared: old.cleared || now.cleared, bestTick: old.bestTick === null ? now.bestTick : now.bestTick === null ? old.bestTick : Math.min(old.bestTick, now.bestTick) }
}
export function recallSave(store: Pick<Storage, 'getItem'> | null): Guided3dSave { try { return parseGuided3dSave(JSON.parse(store?.getItem(SAVE_KEY) ?? 'null')) } catch { return parseGuided3dSave(null) } }
export function keepSave(store: Pick<Storage, 'setItem'> | null, save: Guided3dSave) { try { store?.setItem(SAVE_KEY, JSON.stringify(save)) } catch { /* a private window keeps it for the visit */ } }
