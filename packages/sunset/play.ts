// What hands, feet and clicks do on this beach (Conductor resonance-worlds t-033), beside the
// ribbons, sparks and spirals that they make in every world. Pure: it hears where hands are from
// the shared recogniser (packages/resonance/motion.ts), so a headset, bare hands and the page's
// pointer are all the same to it, and it says what answered. Nothing here needs music, a quick
// hand or a high reach, and one hand is enough for all of it.
import { smooth } from '../space-couch/sculpt.ts'
import { inTune } from '../resonance/skyShow.ts'
import { Bingo } from './bingo.ts'
import type { BingoEvent } from './bingo.ts'
import { PERFORMERS, PLACES } from './dance.ts'
import type { Asked, Performer } from './dance.ts'
import { ANEMONES, BINGO, BOARDS, CABANA, CABANAS, CASTLE, DRUM, DRUMS, FIRE, GRILL, MONSTERS, TELEVISIONS, TOWER, WAGON } from './plan.ts'
import type { MonsterId, Vec3 } from './plan.ts'
import { CRAB_SPOTS } from './puppets.ts'
import { TUBE, tvPlace } from './shapes.ts'
import { GARDEN } from './waterfront.ts'

export type Kind = 'board' | 'pan' | 'tube' | 'cabana' | 'guard' | 'monster' | 'player' | 'fire' | 'anemone' | 'isotope-bloom' | 'crab' | 'tower' | 'wagon' | 'draw' | 'square' | 'clam'
export type Target = { kind: Kind; index: number; at: Vec3; /** How near a hand has to come, and how wide a ray may miss it. */ hand: number; aim: number }
export type BeachEvent = { kind: Exclude<Kind, 'square' | 'draw'>; index: number; note: number; at: Vec3; hard: number } | { kind: 'splash' | 'wave-back'; index: number; note: number; at: Vec3; hard: number } | (BingoEvent & { at: Vec3 })
export type BeachHand = { side: 'left' | 'right'; at: Vec3; speed: number }
export type BeachBody = { eyes: Vec3; hands: readonly BeachHand[]; /** Thrown apart just now. */ apart: boolean }

export const SEA_MONSTERS = Object.keys(MONSTERS) as MonsterId[]
export const PLAYERS = ['drummer', 'guitarist', 'bassist', 'saxophonist'] as const
const face = (id: Performer, up: number): Vec3 => { const { at, size } = PLACES[id]; return [at[0], at[1] + up * size, at[2]] }
/** Everything that answers. A ray takes the nearest it comes past; a hand, what it touches. */
export const TARGETS: readonly Target[] = [
  ...BOARDS.map((b): Target => ({ kind: 'board', index: b.note, at: [b.at[0], 1.25, b.at[2]], hand: 0.42, aim: 0.36 })), ...BOARDS.map((b): Target => ({ kind: 'board', index: b.note, at: [b.at[0], 0.6, b.at[2]], hand: 0.3, aim: 0.3 })),
  // The twelve reachable flower heads are a chromatic instrument, not a floor trigger.
  ...GARDEN.map(({ at: [x, y, z], note, size }): Target => ({ kind: 'isotope-bloom', index: note, at: [x, y + 1.20 * size, z], hand: 0.38, aim: 0.40 })),
  ...DRUMS.map((d, i): Target => ({ kind: 'pan', index: i, at: [d.at[0], DRUM.high, d.at[2]], hand: 0.38, aim: 0.42 })),
  ...TELEVISIONS.map((t, i): Target => ({ kind: 'tube', index: i, at: tvPlace(t)(TUBE.at), hand: 0.40 * t.size, aim: 0.46 * t.size })),
  ...CABANAS.map((c, i): Target => ({ kind: 'cabana', index: i, at: [c.at[0], CABANA.high * 0.55, c.at[2]], hand: 0.75, aim: 0.85 })),
  { kind: 'guard', index: 0, at: [PLACES.lifeguard.at[0], TOWER.high + 1.0, PLACES.lifeguard.at[2]], hand: 0.6, aim: 0.6 },
  ...SEA_MONSTERS.map((id, i): Target => ({ kind: 'monster', index: i, at: face(id, MONSTERS[id].high * 0.45), hand: 0, aim: MONSTERS[id].high * 0.48 * MONSTERS[id].size })),
  ...PLAYERS.map((id, i): Target => ({ kind: 'player', index: i, at: face(id, 1.0), hand: 0.5, aim: 0.55 })),
  { kind: 'fire', index: 0, at: [FIRE[0], 0.5, FIRE[2]], hand: 0.6, aim: 0.6 }, ...ANEMONES.map((a): Target => ({ kind: 'anemone', index: a.note, at: a.at, hand: 0.24, aim: 0.2 })), ...CRAB_SPOTS.map(([x, y, z], i): Target => ({ kind: 'crab', index: i, at: [x, y + 0.15, z], hand: 0.3, aim: 0.3 })),
  ...CASTLE.towers.map((t): Target => ({ kind: 'tower', index: t.note, at: [CASTLE.at[0] + t.at[0], 0.6, CASTLE.at[2] + t.at[2]], hand: 0.24, aim: 0.24 })), { kind: 'wagon', index: 0, at: [WAGON.at[0], 0.9, WAGON.at[2]], hand: 1.1, aim: 1.2 },
  { kind: 'draw', index: 0, at: [BINGO.caller[0], 0.95, BINGO.caller[2]], hand: 0.75, aim: 0.75 }, ...Array.from({ length: 25 }, (_, i): Target => ({ kind: 'square', index: i, at: Bingo.square(i), hand: 0.42, aim: 0.36 })), { kind: 'clam', index: 0, at: [GRILL.at[0] + 4.6, GRILL.at[1] + 7.4, GRILL.at[2] + 1], hand: 0, aim: 2.4 },
]
/** Seconds a curtain stays open, and a small crab stays away. */
export const PEEP = 2.8, SHY = 5
const HELLO = 2.6
export class BeachPlay {
  readonly bingo: Bingo
  readonly asked: Asked & { curtains: number[]; fled: [number, number][] } = { hello: Object.fromEntries(PERFORMERS.map(id => [id, 0])) as Record<Performer, number>, whistle: 0, cage: 0, calls: 0, curtains: CABANAS.map(() => 0), fled: CRAB_SPOTS.map(() => [0, 0]), gig: 0 }
  /** What plays now: whatever is struck is in tune with it. */
  harmony: ArrayLike<number> | null = null
  /** How often each has answered. */
  readonly did: Partial<Record<BeachEvent['kind'], number>> = {}
  /** Snow on each television, 1 just after its channel was changed, and how often it has been. */
  readonly snow = TELEVISIONS.map(() => 0); readonly turned = TELEVISIONS.map(() => 0)
  /** The wagon's lamps, the fire's flare and the clam, 1 just after somebody asked. */
  readonly flare = { wagon: 0, fire: 0, clam: 0 }
  private readonly waves: { id: Performer; left: number }[] = []
  private readonly open = CABANAS.map(() => 0); private readonly shy = CRAB_SPOTS.map(() => ({ left: 0, x: 0, z: 0 }))
  private readonly held: Record<'left' | 'right', string> = { left: '', right: '' }
  private step_ = 0; private wade: Vec3 | null = null; private all = 0
  constructor(random?: () => number) { this.bingo = new Bingo(random) }
  private say(events: BeachEvent[], event: BeachEvent) { this.did[event.kind] = (this.did[event.kind] ?? 0) + 1; events.push(event) }
  private greet(id: Performer, seconds = HELLO) { const w = this.waves.find(v => v.id === id); if (w) w.left = seconds; else this.waves.push({ id, left: seconds }) }
  /** One thing is touched or pressed. */
  press({ kind, index, at }: Pick<Target, 'kind' | 'index' | 'at'>, hard = 0.7): BeachEvent[] {
    const events: BeachEvent[] = [], tuned = (i: number) => inTune(this.harmony, i), say = (note: number, where: Vec3 = at) => this.say(events, { kind: kind as 'board', index, note, at: where, hard })
    if (kind === 'board' || kind === 'anemone' || kind === 'tower' || kind === 'isotope-bloom') say(index)
    else if (kind === 'pan') say(tuned(index))
    else if (kind === 'tube') { this.snow[index] = 1; this.turned[index]!++; say(tuned(this.step_++)) }
    else if (kind === 'cabana') { if (this.open[index]! <= PEEP - 0.8) { this.open[index] = PEEP; say(tuned(index)) } }
    else if (kind === 'guard') { this.asked.whistle = 1; this.greet('lifeguard'); this.all = 1; say(tuned(2)) }
    else if (kind === 'monster') { this.greet(SEA_MONSTERS[index]!, 3.4); say(tuned(index)) }
    else if (kind === 'player') { this.greet(PLAYERS[index]!, 2); say(tuned(index)) }
    else if (kind === 'fire') { this.flare.fire = 1; say(tuned(0)) } else if (kind === 'wagon') { this.flare.wagon = 1; say(tuned(4)) } else if (kind === 'clam') { this.flare.clam = 1; say(tuned(3)) }
    else if (kind === 'crab') { const s = this.shy[index]!; if (s.left <= SHY - 1) { s.left = SHY; s.x = (index % 2 ? -1 : 1) * 1.7; s.z = 0.9; say(tuned(index)) } }
    else if (kind === 'draw') { this.greet('caller', 1.6); this.game(this.bingo.draw(), events) } else this.game(this.bingo.stamp(index), events)
    return events
  }
  private game(from: readonly BingoEvent[], events: BeachEvent[]) {
    for (const e of from) {
      this.say(events, { ...e, at: e.kind === 'stamp' || e.kind === 'not-yet' ? Bingo.square(e.square) : e.kind === 'bingo' ? [BINGO.at[0], 1.2, BINGO.at[2]] : [BINGO.caller[0], 1.1, BINGO.caller[2]] })
      if (e.kind === 'ball') { this.asked.cage = 1; this.asked.calls = 1 }
      if (e.kind === 'bingo') { this.asked.calls = 1; this.all = 1; for (const id of PLAYERS) this.greet(id, 5); this.greet('caller', 6); this.greet('lifeguard', 4) }
    }
  }
  /** Once a frame. `body` is null while nobody's motion counts here; `eyes` always. */
  step(eyes: Vec3, body: BeachBody | null, dt: number, there = true): BeachEvent[] {
    const events: BeachEvent[] = [], { asked } = this
    for (const side of ['left', 'right'] as const) {
      const hand = body?.hands.find(b => b.side === side); let on: Target | null = null, least = 1
      if (hand) for (const t of TARGETS) if (t.hand && t.kind !== 'square') { const d = Math.hypot(hand.at[0] - t.at[0], hand.at[1] - t.at[1], hand.at[2] - t.at[2]) / t.hand; if (d < least) { least = d; on = t } }
      const name = on ? on.kind + on.index : ''; if (on && name !== this.held[side]) events.push(...this.press(on, Math.min(1, 0.3 + hand!.speed * 0.4))); this.held[side] = name
    }
    if (body?.apart && this.all <= 0) { this.all = 1; this.say(events, { kind: 'wave-back', index: 0, note: inTune(this.harmony, 0), at: [0, 6, 45], hard: 1 }) }
    // Whoever is greeted greets back; asked all together, they do it one after another.
    if (this.all > 0) { const was = this.all; this.all = Math.max(0, this.all - dt / 1.6); SEA_MONSTERS.forEach((id, i) => { const at = 1 - (i + 0.3) / 5; if (was > at && this.all <= at) this.greet(id, 3.2) }) }
    for (const w of this.waves) w.left -= dt; for (let i = this.waves.length - 1; i >= 0; i--) if (this.waves[i]!.left <= 0) this.waves.splice(i, 1)
    for (const id of PERFORMERS) { const on = there && this.waves.some(w => w.id === id); asked.hello[id] += ((on ? 1 : 0) - asked.hello[id]) * (1 - Math.exp(-dt / (on ? 0.22 : 0.5))); if (asked.hello[id] < 0.003) asked.hello[id] = 0 }
    asked.whistle = Math.max(0, asked.whistle - dt / 1.4); asked.cage *= Math.exp(-dt / 1.1); asked.calls = Math.max(0, asked.calls - dt / 1.6)
    this.open.forEach((v, i) => { this.open[i] = Math.max(0, v - dt); asked.curtains[i] = smooth(0, 0.35, PEEP - v) * smooth(0, 0.45, v) })
    this.shy.forEach((s, i) => { s.left = Math.max(0, s.left - dt); const k = 1 - Math.exp(-dt / (s.left ? 0.18 : 1.2)), f = asked.fled[i]!; f[0] += ((s.left ? s.x : 0) - f[0]) * k; f[1] += ((s.left ? s.z : 0) - f[1]) * k; const [x, , z] = CRAB_SPOTS[i]!; if (!s.left && Math.hypot(eyes[0] - x, eyes[2] - z) < 0.9) events.push(...this.press({ kind: 'crab', index: i, at: [x, 0.1, z] }, 0.4)) })
    this.snow.forEach((v, i) => { this.snow[i] = Math.max(0, v - dt / 0.7) }); for (const k of ['wagon', 'fire', 'clam'] as const) this.flare[k] *= Math.exp(-dt / (k === 'fire' ? 1.6 : 0.9))
    if (eyes[2] > 18.2) { if (!this.wade || Math.hypot(eyes[0] - this.wade[0], eyes[2] - this.wade[2]) > 0.65) { this.wade = [...eyes]; this.say(events, { kind: 'splash', index: 0, note: 0, at: [eyes[0], -0.1, eyes[2]], hard: 0.5 }) } } else this.wade = null
    this.game(this.bingo.step(eyes, dt), events)
    return events
  }
  reset() { this.held.left = this.held.right = ''; this.waves.length = 0; this.open.fill(0); this.all = 0; this.wade = null; Object.assign(this.asked, { whistle: 0, cage: 0, calls: 0, gig: 0 }); for (const id of PERFORMERS) this.asked.hello[id] = 0; this.asked.curtains.fill(0); for (const s of this.shy) s.left = 0; this.bingo.deal(); this.bingo.wins = 0 }
}
/** What a ray from `from` along `way` (a unit) would press, and how far off that is. Far things only when nothing near is there. */
export function aimAt(from: Vec3, way: Vec3, reach = 24): { what: Target; far: number } | null {
  let best: { what: Target; far: number } | null = null
  for (const t of TARGETS) {
    if (t.kind === 'square') continue
    const o = [t.at[0] - from[0], t.at[1] - from[1], t.at[2] - from[2]] as const, along = o[0] * way[0] + o[1] * way[1] + o[2] * way[2], far = t.kind === 'monster' || t.kind === 'clam'
    if (along <= 0.1 || along > (far ? 110 : t.kind === 'isotope-bloom' ? Math.min(8, reach) : reach) || along >= (best?.far ?? Infinity)) continue
    if (Math.hypot(o[0] - way[0] * along, o[1] - way[1] * along, o[2] - way[2] * along) < t.aim) best = { what: t, far: along }
  }
  // A square of the card, where the ray comes down on the blanket.
  if (way[1] < -0.02) { const k = -from[1] / way[1], square = k > 0 && k < reach && k < (best?.far ?? Infinity) ? Bingo.at(from[0] + way[0] * k, from[2] + way[2] * k) : -1; if (square >= 0) best = { what: TARGETS.find(t => t.kind === 'square' && t.index === square)!, far: k } }
  return best
}
