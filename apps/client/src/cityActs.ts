// What a trigger does beside throwing fire: spells drawn in the air, moving things
// from afar, slowing time and shouting, and the four games that go with them. The
// rules are pure (packages/superfamous: runes, loose, bouts, shout); this draws
// them and listens to the microphone, which is open only while a shout's trigger
// is held and whose sound is measured, never kept or sent.
import { DynamicTexture, Mesh, Quaternion, Vector3, VertexData } from '@babylonjs/core'
import type { AbstractMesh, Scene, ShaderMaterial, TransformNode } from '@babylonjs/core'
import type { CityPlan, Part, Vec3 } from '../../../packages/superfamous/plan.ts'
import type { Solids } from '../../../packages/superfamous/solids.ts'
import type { FireField } from '../../../packages/superfamous/fire.ts'
import type { Game } from '../../../packages/superfamous/moves.ts'
import { BEATEN_BY, RUNES, Stroke } from '../../../packages/superfamous/runes.ts'
import type { Spell } from '../../../packages/superfamous/runes.ts'
import { Duel, Pluck, Returns, Slow } from '../../../packages/superfamous/bouts.ts'
import { BLINK, CATS, CLAW, Clowder, Herd, Press, Prowl } from '../../../packages/superfamous/wild.ts'
import type { Parcel } from '../../../packages/superfamous/bouts.ts'
import { GRIP, Grip } from '../../../packages/superfamous/loose.ts'
import type { Candidate, Loose } from '../../../packages/superfamous/loose.ts'
import { PADS, Pads } from '../../../packages/superfamous/leap.ts'
import { Fame, SLOT_OF } from '../../../packages/superfamous/slots.ts'
import type { Act, Loadout } from '../../../packages/superfamous/slots.ts'
import { Panes, SHOUT, Voice } from '../../../packages/superfamous/shout.ts'
import { paintTally } from './cityArt'
import type { Ctx } from './streetArt'
import type { CityAudio } from './cityAudio'
import { CityFights } from './cityFights'
import type { Fight } from '../../../packages/superfamous/fight.ts'
import type { Place } from '../../../packages/superfamous/places.ts'
import { paperMaterial } from './cityShaders'

/** `word` is what the meter on the wrist calls a big power, in the space it has. */
export const ACTS: Record<Act, { name: string; word: string; color: string; how: string; keys: string; brief: readonly [hands: string, page: string] }> = {
  magic: { name: 'MAGIC', word: 'MAGIC', color: '#ff7a2b', how: 'Throw fire, lift stone, breathe ice, or draw a shape.', keys: 'Click. Z fire, X stone, V ice.', brief: ['Throw it, lift it, breathe it, draw it.', 'Click. Z, X and V change spell.'] },
  grip: { name: 'TELEKINESIS', word: 'GRAB', color: '#b8ff6a', how: 'Hold the trigger on a taxi, a drone or a foe, then fling it.', keys: 'Hold the button on a taxi or a drone, then let go.', brief: ['Hold it on a taxi, then fling.', 'Hold it on a taxi, let go.'] },
  slow: { name: 'SLOW TIME', word: 'SLOW', color: '#7ab8ff', how: 'Hold a trigger. You stay quick.', keys: 'Hold the button.', brief: ['Hold it. You stay quick.', 'Hold it. You stay quick.'] },
  shout: { name: 'SUPER SHOUT', word: 'SHOUT', color: '#ff4f9a', how: 'Hold the trigger and yell.', keys: 'Hold the button and yell.', brief: ['Hold it and yell.', 'Hold it and yell.'] },
  size: { name: 'CHANGE SIZE', word: 'GROW', color: '#ffd23f', how: 'Hold both triggers: hands apart for more, together for tiny.', keys: 'Hold the button to grow more, with Shift to shrink.', brief: ['Up you go. Hold both, hands apart or together.', 'Up you go. Hold it for more, Shift for less.'] },
  claws: { name: 'BEAST MODE', word: 'BEAST', color: '#b06cff', how: 'Hold the trigger and slash. Your grip blinks.', keys: 'Click to slash. Hold F to blink.', brief: ['Hold it and slash. The grip blinks.', 'Click to slash, F blinks.'] },
  cats: { name: 'CALL THE CATS', word: 'CATS', color: '#ff9fd0', how: 'Hold the trigger, then throw the yarn.', keys: 'Click to throw the yarn.', brief: ['Hold it, then throw the yarn.', 'Click to throw the yarn.'] },
}
export const BOUTS = ['duel', 'returns', 'pluck', 'glass', 'press', 'prowl', 'herd', 'pads', 'graves', 'lab', 'zoo'] as const
export type BoutName = typeof BOUTS[number]
/** What every hand does while a game goes on, whatever it carries. */
const BOUT_ACT: Record<BoutName, Act | null> = { duel: 'magic', returns: 'grip', pluck: 'slow', glass: 'shout', press: 'size', prowl: null, herd: 'cats', pads: null, graves: null, lab: null, zoo: null }
export type Side = 'left' | 'right' | 'page'
type Bout = { game: 'duel'; run: Duel; at: Vec3[] } | { game: 'returns'; run: Returns; at: Vec3[] } | { game: 'pluck'; run: Pluck; at: Vec3[] } | { game: 'glass'; run: null; at: Vec3[]; until: number; broken: number }
  | { game: 'press'; run: Press; at: Vec3[] } | { game: 'prowl'; run: Prowl; at: Vec3[] } | { game: 'herd'; run: Herd; at: Vec3[] } | { game: 'pads'; run: Pads; at: Vec3[] } | { game: 'graves' | 'lab' | 'zoo'; run: Fight; at: Vec3[] }
export type ActHost = {
  scene: Scene; root: TransformNode; plan: CityPlan; solids: Solids; field: FireField; audio: CityAudio
  thing(name: string, parts: readonly Part[], count: number): AbstractMesh[]
  spark(at: Vec3, way: Vec3, tone: Vec3, size: number, life: number, drag?: number): void
  say(text: string, seconds?: number): void
  haptic(side: 'left' | 'right', strength: number): void
  crash(at: Vec3, normal: Vec3): void
  finish(game: Game, score: number): void
  taxis(): readonly AbstractMesh[]
  recoil(way: Vec3, power: number): void
  /** Claws tear paper. */
  tear(at: Vec3): void
  /** Something worth filming. */
  famous(much: number): void
  /** Pushed back a few steps, away from there. */
  shove(from: Vec3): void
  places: readonly Place[]
}
export const SPELL_TONES: Record<Spell, Vec3> = { fire: [1, 0.45, 0.14], stone: [0.95, 0.75, 0.45], ice: [0.5, 0.8, 1] }
const part = (shape: Part['shape'], at: Vec3, size: Vec3, color: string, look: Part['look'] = 'plain', more: Partial<Part> = {}): Part => ({ shape, at, size, color, look, seed: 5, ...more })
const eyesOf = (y: number, z: number, color = '#ffffff') => [-1, 1].map(s => part('ball', [s * 0.2, y, z], [0.22, 0.26, 0.12], color, 'glow'))
/** Whoever is on the other side faces the visitor: their front is toward minus z. */
const CAST: Record<'duel' | 'returns' | 'pluck', Part[]> = {
  // The Understudy, who has been waiting in the wings for years.
  duel: [
    part('cone', [0, -1.5, 0], [1.9, 2.1, 1.6], '#5a1f8a', 'plain', { top: 0.3 }), part('cone', [0, -1.45, 0.22], [2.6, 2.2, 1.6], '#ff3b7c', 'plain', { top: 0.34 }), part('ball', [0, 0.55, 0], [0.95, 1.05, 0.9], '#ffe0c4'),
    part('box', [0, 1.12, -0.4], [0.9, 0.24, 0.14], '#120626'), ...eyesOf(1.12, -0.46), part('tube', [0, 1.5, 0], [1.5, 0.1, 1.5], '#1c0d38'), part('tube', [0, 1.55, 0], [0.92, 1.05, 0.92], '#1c0d38', 'plain', { top: 1.15 }), part('tube', [0, 1.62, 0], [0.96, 0.2, 0.96], '#ffd23f', 'glow'),
    part('ring', [0, 0.42, 0], [1.2, 0.3, 0], '#ffd23f'), ...[-1, 1].map(s => part('ball', [s * 1.05, -0.3, -0.5], [0.4, 0.4, 0.4], '#ffffff')), part('tube', [1.05, -0.2, -0.9], [0.09, 0.09, 1.1], '#ffd23f', 'glow'), part('tube', [0, -1.75, 0], [2.3, 0.16, 2.3], '#7a2bd0', 'glow'),
  ],
  // Dr. Overnight, who has never once left a card.
  returns: [
    part('box', [0, -1.2, 0], [1.7, 1.9, 1.1], '#ff8a2b'), part('box', [0, -0.5, -0.57], [1, 0.26, 0.06], '#fff0c0', 'glow'), part('ball', [0, 0.6, 0], [1.05, 1.1, 1], '#c98a5a'), part('box', [0, 1.1, -0.44], [1, 0.34, 0.2], '#2a1650'), ...eyesOf(1.13, -0.55, '#b8ff6a'),
    part('tube', [0, 1.5, 0], [1.1, 0.34, 1.1], '#ff8a2b'), part('box', [0, 1.5, -0.66], [0.9, 0.08, 0.5], '#2a1650'), ...[-1, 1].flatMap(s => [part('box', [s * 1.15, -0.6, -0.1], [0.44, 1.2, 0.5], '#e06a1a', 'plain', { roll: s * 0.5 }), part('ball', [s * 1.45, 0.4, -0.2], [0.44, 0.44, 0.44], '#2a1650')]),
    part('box', [0, -1.75, 0], [2.7, 0.5, 2], '#b9813f'), part('box', [0, -1.72, 0], [0.4, 0.52, 2.04], '#fff0c0'), part('box', [0, -1.95, 0], [2, 0.14, 1.5], '#5fe0e6', 'glow'),
  ],
  pluck: [
    part('box', [0, -1.1, 0], [1.2, 1.5, 0.8], '#3a3358'), part('box', [0, -0.9, -0.42], [0.22, 1.1, 0.06], '#ff3b5c'), part('ball', [0, 0.36, 0], [0.8, 0.86, 0.78], '#ffd0b0'), part('box', [0, 0.78, -0.34], [0.8, 0.16, 0.14], '#120626'), ...eyesOf(0.76, -0.42).map(p => ({ ...p, size: [0.14, 0.16, 0.1] as Vec3 })),
    part('tube', [0, 1.06, 0], [1.05, 0.07, 1.05], '#120626'), part('ball', [0, 0.92, 0], [0.74, 0.62, 0.74], '#120626'), part('tube', [0.5, -0.3, -0.7], [0.3, 0.3, 0.3], '#8d8aa8'), part('tube', [0.5, -0.5, -0.9], [0.34, 1.1, 0.34], '#8d8aa8', 'plain', { tip: Math.PI / 2, top: 1.5 }), part('tube', [0, -1.3, 0], [1.5, 0.14, 1.5], '#ff3b5c', 'glow'),
  ],
}
const NAMES: Partial<Record<BoutName, string>> = { duel: 'The Understudy wants your part.', returns: 'Dr. Overnight has a delivery for you.', pluck: 'The hired help is aiming at you.', glass: 'Everyone who lives in a glass house: good evening.', press: 'The press has found you. Swat them!', prowl: 'They are all around you. Zip into them!', herd: 'Rats! Throw them a cat.', pads: 'Leap from pad to pad. They sink.' }

export class CityActs {
  readonly fame = new Fame()
  /** What this hand's trigger does now: the game's own act, the big power, or what is in its slot. */
  on(side: Side): Act { return (this.bout && BOUT_ACT[this.bout.game]) ?? (this.fame.on ? this.loadout.picks.big : this.loadout.of(side)) }
  /** The big power at work, if one is. */
  get big(): Act | null { const act = this.on('right'); return SLOT_OF[act] === 'big' ? act : null }
  /** Where somebody came down from a leap this frame. */
  landed: Vec3 | null = null
  bout: Bout | null = null
  readonly slow = new Slow()
  readonly grip = new Grip()
  /** Made at the first shout: every window is a lot of windows. */
  private panes?: Panes
  private readonly voice = new Voice()
  private readonly ears = new Ears()
  private readonly strokes: Record<Side, Stroke> = { left: new Stroke(), right: new Stroke(), page: new Stroke() }
  private readonly down: Record<Side, boolean> = { left: false, right: false, page: false }
  private readonly holds: Record<Side, Parcel | Loose | null> = { left: null, right: null, page: null }
  private readonly tracks: Record<Side, { at: number; hand: Vec3 }[]> = { left: [], right: [], page: [] }
  private readonly palms: Record<Side, Vec3 | null> = { left: null, right: null, page: null }
  private slowed = false
  readonly clowder = new Clowder()
  private yarn: { at: Vec3; way: Vec3; born: number }[] = []
  /** How many times their own size the visitor is. */
  size = 1
  private readonly fists: Record<Side, number> = { left: 0, right: 0, page: 0 }
  private readonly points: Record<Side, Vec3> = { left: [0, 0, 1], right: [0, 0, 1], page: [0, 0, 1] }
  private swipes = 0
  private readonly rested: Record<Side, number> = { left: -9, right: -9, page: -9 }
  private tall = 1.65
  private purred = -9
  private loud: { since: number; power: number } | null = null
  private meshes?: { cast: Record<'duel' | 'returns' | 'pluck', AbstractMesh[]>; runes: Record<Spell, AbstractMesh[]>; parcels: AbstractMesh[]; shots: AbstractMesh[]; gnats: AbstractMesh[]; lily: AbstractMesh[]; claws: AbstractMesh[]; aims: AbstractMesh[]; cats: AbstractMesh[][]; yarn: AbstractMesh[]; rats: AbstractMesh[]; cheese: AbstractMesh; sign: Mesh; texture: DynamicTexture; bolt: AbstractMesh[] }
  private bolts: { spell: Spell; from: Vec3; to: Vec3; born: number; lasts: number }[] = []
  private drawn = ''
  private shaken = -9
  private work?: Generator<void>
  /** The cemetery, the laboratory and the zoo. */
  readonly fights: CityFights
  /** Whether a game has given every hand its own act. */
  get lent() { return !!this.bout && !!BOUT_ACT[this.bout.game] }
  constructor(private readonly host: ActHost, private readonly loadout: Loadout, private readonly wall: () => ShaderMaterial) { this.fights = new CityFights(host, host.places) }

  // --- hands ---------------------------------------------------------------
  /** A drawing begins with the trigger and is read when it is let go. */
  draw(side: Side, held: boolean, hand: Vec3, eyes: Vec3, look: Vec3): Spell | null {
    const from: Vec3 = [hand[0] - eyes[0], hand[1] - eyes[1], hand[2] - eyes[2]], stroke = this.strokes[side], was = this.down[side]
    this.down[side] = held
    if (held && !was) stroke.begin(look)
    if (held) {
      const before = stroke.points.length
      stroke.add(from)
      // A line of light that stays a moment, thin enough to see the shape by.
      if (stroke.points.length > 8 && stroke.points.length !== before) this.host.spark(hand, [0, 0, 0], [0.5, 0.32, 0.66], 0.022, 1.3)
    }
    return !held && was ? stroke.read() : null
  }
  /** Every other act's trigger, every frame. `way` is where the hand points. */
  hand(side: Side, held: boolean, at: Vec3, way: Vec3, eyes: Vec3, look: Vec3, now: number, dt: number) {
    const was = this.down[side], track = this.tracks[side]
    this.down[side] = held; this.palms[side] = at
    track.push({ at: now, hand: [at[0] - eyes[0], at[1] - eyes[1], at[2] - eyes[2]] })
    while (track.length > 2 && now - track[0]!.at > 0.1) track.shift()
    const first = track[0]!, last = track[track.length - 1]!, took = last.at - first.at
    this.points[side] = way
    this.fists[side] = took > 0.01 ? Math.hypot(last.hand[0] - first.hand[0], last.hand[1] - first.hand[1], last.hand[2] - first.hand[2]) / took / this.size : 0
    const act = this.on(side)
    if (act === 'claws' && this.bout?.game !== 'prowl' && now - this.rested[side] > 0.3 && (side === 'page' ? held && !was : held && this.fists[side] > CLAW.swipe)) { this.rested[side] = now; this.slash(side, at, way, eyes) }
    if (act === 'cats') this.throwYarn(side, held, was, at, way, now)
    if (act === 'grip') this.reach(side, held, was, at, way, now, dt)
    else if (this.holds[side]) this.drop(side, way, now)
    if (act !== 'shout') return
    if (held && !was) { this.loud = { since: now, power: 0 }; void this.ears.open() }
    if (held && this.loud) {
      const level = this.ears.level(), size = level === null ? Math.min(1, (now - this.loud.since) / 1.2) : level
      for (let i = 0; i < 2; i++) { const a = Math.random() * 6.28, r = 0.1 + size * 0.3; this.host.spark([eyes[0] + look[0] * 0.7 + Math.cos(a) * r * look[2], eyes[1] - 0.12 + look[1] * 0.7 + Math.sin(a) * r, eyes[2] + look[2] * 0.7 - Math.cos(a) * r * look[0]], [look[0] * 2, look[1] * 2, look[2] * 2], [1, 0.4, 0.75], 0.03 + size * 0.04, 0.2) }
      const shout = level === null ? null : this.voice.hear(level, dt)
      if (shout !== null) { this.loud.power = 1; this.shout(eyes, look, shout, now) }
    }
    if (!held && was && this.loud) {
      // Nobody listening: how long it was held says how loud it was.
      if (!this.ears.live && !this.loud.power) this.shout(eyes, look, Math.min(1, 0.25 + (now - this.loud.since) * 0.65), now)
      this.loud = null; this.ears.close()
    }
  }
  private windows() { return this.panes ??= new Panes(this.host.plan) }
  /** Whatever is within arm's reach of a beast has had a bad day. */
  private slash(side: Side, at: Vec3, way: Vec3, eyes: Vec3) {
    const { host, now } = this, ahead: Vec3 = side === 'page' ? way : [0, 1, 2].map(i => at[i]! + way[i]! * 0.6 - eyes[i]!) as Vec3, long = Math.hypot(...ahead) || 1, out = ahead.map(v => v / long) as Vec3, middle = eyes.map((v, i) => v + out[i]! * 1.2) as Vec3
    this.swipes++
    host.audio.slash(); if (side !== 'page') host.haptic(side, 1)
    for (const row of [-0.16, 0, 0.16]) for (let i = 0; i < 6; i++) { const k = (i / 5 - 0.5) * 1.3; host.spark([middle[0] + out[2] * k, middle[1] + row + k * 0.5, middle[2] - out[0] * k], [out[0] * 3, 0, out[2] * 3], [0.75, 0.45, 1], 0.05, 0.28) }
    host.tear(middle)
    for (const near of this.near()) {
      if (Math.hypot(near.at[0] - middle[0], near.at[1] - middle[1], near.at[2] - middle[2]) > CLAW.reach * 0.8 + near.size) continue
      this.wreck(near, out)
    }
    const wall = host.solids.trace(eyes, eyes.map((v, i) => v + out[i]! * 2.6) as Vec3)
    if (wall?.solid) { this.windows().smash(wall.point, 3, now); host.crash(wall.point, wall.normal) }
  }
  /** Something of the city's is knocked flying. */
  private wreck(what: Candidate, way: Vec3) {
    const { host, now } = this
    if (what.kind === 'foe' || what.kind === 'animal') { this.fights.hit(what, this.size > 1.8 ? 6 : 1.6, way, this.size > 1.8 ? 'stomp' : 'claw'); return }
    if (what.kind === 'drone') { const drone = host.field.drones[what.index]!; drone.downUntil = now + 9; host.field.hits++; host.audio.pop() }
    else { this.grip.things.push({ kind: what.kind, index: what.index, at: [...what.at], way: [way[0] * 20, 7, way[2] * 20], held: false, gone: null, spin: 0 }); host.audio.thump(1.6, 3) }
    for (let i = 0; i < 16; i++) host.spark(what.at, [(Math.random() - 0.5) * 8, Math.random() * 6, (Math.random() - 0.5) * 8], [1, 0.8, 0.35], 0.24, 0.8, 1)
  }
  /** Fists the size of vans. */
  private loom() {
    const { host, now, size } = this
    for (const side of ['left', 'right', 'page'] as const) {
      const at = this.palms[side]
      if (!at || (side === 'page' ? !this.down.page : this.fists[side] < 1.5) || now - this.rested[side] < 0.35) continue
      let hit = false
      for (const near of this.near()) if (Math.hypot(near.at[0] - at[0], near.at[1] - at[1], near.at[2] - at[2]) < 0.22 * size + near.size) { this.wreck(near, this.points[side]); hit = true }
      if (!host.solids.free(at, 0.16 * size)) { const broken = this.windows().smash(at, 0.75 * size, now); host.crash(at, [0, 0, 0]); hit = true; if (broken > 5) host.say(`${broken} windows. Sorry.`, 1.4) }
      if (hit) { this.rested[side] = now; host.audio.thump(1.8, 2); if (side !== 'page') host.haptic(side, 1) }
    }
  }
  /** One of a giant's feet comes down here. */
  stomp(feet: Vec3) {
    const { host, size } = this
    host.audio.stomp(size); host.haptic('left', 0.35); host.haptic('right', 0.35)
    for (let i = 0; i < 18; i++) { const a = i * 0.349; host.spark([feet[0] + Math.sin(a) * 0.14 * size, feet[1] + 0.12, feet[2] + Math.cos(a) * 0.2 * size], [Math.sin(a) * size * 1.3, size * 0.2, Math.cos(a) * size * 1.3], [0.55, 0.45, 0.38], 0.05 * size, 0.7, 2) }
    for (const near of this.near()) if (near.kind !== 'drone' && Math.hypot(near.at[0] - feet[0], near.at[2] - feet[2]) < 0.3 * size + (near.kind === 'taxi' ? 1.4 : 0.5)) this.wreck(near, [(near.at[0] - feet[0]) / size, 0, (near.at[2] - feet[2]) / size])
  }
  private throwYarn(side: Side, held: boolean, was: boolean, at: Vec3, way: Vec3, now: number) {
    if (held) this.host.spark([at[0] + way[0] * 0.14, at[1] + way[1] * 0.14, at[2] + way[2] * 0.14], [0, 0, 0], [0.8, 0.3, 0.55], 0.06, 0.05)
    if (held || !was) return
    const track = this.tracks[side], first = track[0]!, last = track[track.length - 1]!, dt = last.at - first.at, push: Vec3 = side === 'page' || dt < 0.01 ? [0, 0, 0] : last.hand.map((v, i) => (v - first.hand[i]!) / dt) as Vec3, hard = Math.hypot(...push)
    const goes = hard > 1 ? way.map((v, i) => v * 0.4 + push[i]! / hard * 0.6) as Vec3 : way, speed = 9 + Math.min(9, hard * 2.2)
    this.yarn.push({ at: [at[0] + way[0] * 0.2, at[1] + way[1] * 0.2, at[2] + way[2] * 0.2], way: [goes[0] * speed, goes[1] * speed + 2, goes[2] * speed], born: now })
    if (this.yarn.length > 4) this.yarn.shift()
    this.host.audio.cast(0.5); if (side !== 'page') this.host.haptic(side, 0.7)
  }
  /** Yarn in the air, and the cats that came out of it. */
  private runCats(seconds: number, eyes: Vec3) {
    const { host, now } = this
    for (let i = this.yarn.length - 1; i >= 0; i--) {
      const ball = this.yarn[i]!, dt = Math.min(0.05, seconds)
      ball.way[1] -= 15 * dt
      const to = ball.at.map((v, k) => v + ball.way[k]! * dt) as Vec3, hit = host.solids.trace(ball.at, to, 0.2)
      ball.at = to
      if (!hit && to[1] > 0.1) { if (now - ball.born > 6) this.yarn.splice(i, 1); continue }
      const land = hit?.point ?? to
      if (hit && hit.normal[1] < 0.5 && land[1] > 0.4) { ball.at = [land[0] + hit.normal[0] * 0.4, land[1], land[2] + hit.normal[2] * 0.4]; ball.way = [hit.normal[0] * 1.5, 0, hit.normal[2] * 1.5]; continue }
      this.yarn.splice(i, 1)
      const cat = this.clowder.summon([land[0], Math.max(0, land[1]), land[2]], now, this.bout?.game === 'herd' ? CATS.herd : Infinity)
      host.audio.puff(); host.audio.meow(cat.coat)
      for (let k = 0; k < 30; k++) host.spark([land[0], land[1] + 0.8, land[2]], [(Math.random() - 0.5) * 6, Math.random() * 4, (Math.random() - 0.5) * 6], k % 2 ? [1, 0.6, 0.85] : [0.8, 0.75, 1], 0.3, 0.8, 1)
      host.scene.getEngine().getRenderingCanvas()?.setAttribute('data-superfamous-cats', String(this.clowder.cats.length))
    }
    if (!this.clowder.cats.length) return
    const herd = this.bout?.game === 'herd' ? this.bout.run : null, foes = herd ? [] : this.fights.foes(), drones = herd ? [] : host.field.drones.filter(d => now >= d.downUntil && d.at[1] < 13)
    for (const { cat, prey } of this.clowder.step(now, seconds, eyes, herd ? herd.rats.map(rat => rat.at) : [...foes, ...drones].map(d => d.at), host.solids)) {
      if (herd) { herd.catch(prey); host.audio.squeak(); host.audio.pop(); for (let i = 0; i < 8; i++) host.spark([cat.at[0], cat.at[1] + 0.6, cat.at[2]], [(Math.random() - 0.5) * 4, Math.random() * 3, (Math.random() - 0.5) * 4], [1, 0.9, 0.5], 0.14, 0.5) }
      else if (prey < foes.length) { const foe = foes[prey]!; this.fights.hit({ kind: 'foe', index: foe.id }, 1.6, [foe.at[0] - cat.at[0], 0, foe.at[2] - cat.at[2]], 'cat'); host.audio.meow(cat.coat) }
      else { const drone = drones[prey - foes.length]!; drone.downUntil = now + 9; host.field.hits++; host.audio.pop(); host.audio.meow(cat.coat); for (let i = 0; i < 20; i++) host.spark(drone.at, [(Math.random() - 0.5) * 7, Math.random() * 5, (Math.random() - 0.5) * 7], [1, 0.8, 0.4], 0.22, 0.9, 1) }
    }
    // A hand on the head is all they ever wanted.
    for (const cat of this.clowder.cats) for (const side of ['left', 'right'] as const) {
      const hand = this.palms[side]
      if (!hand || now - this.purred < 0.7 || Math.hypot(hand[0] - cat.at[0], hand[1] - cat.at[1] - 1.25, hand[2] - cat.at[2]) > 0.75) continue
      this.purred = now; host.audio.purr(); host.haptic(side, 0.4)
      for (let i = 0; i < 6; i++) host.spark([cat.at[0] + (Math.random() - 0.5) * 0.6, cat.at[1] + 1.7, cat.at[2] + (Math.random() - 0.5) * 0.6], [0, 0.7, 0], [1, 0.35, 0.6], 0.09, 1.1)
    }
  }
  private reach(side: Side, held: boolean, was: boolean, at: Vec3, way: Vec3, now: number, dt: number) {
    const { host } = this, hold = this.holds[side]
    if (held && !was) {
      const parcel = this.bout?.game === 'returns' ? this.bout.run.aim(at, way) : null
      if (parcel && this.bout?.game === 'returns') { this.bout.run.hold(parcel); this.holds[side] = parcel }
      else { const found = this.grip.aim(at, way, this.near().filter(c => c.kind !== 'animal'), host.solids); if (found) this.holds[side] = this.grip.take(found) }
      if (this.holds[side]) { host.audio.ping(); if (side !== 'page') host.haptic(side, 0.7) }
      return
    }
    if (!hold) return
    if (!held) { this.drop(side, way, now); return }
    if ('state' in hold) { const k = 1 - Math.exp(-dt * 12); hold.at = hold.at.map((v, i) => v + (at[i]! + way[i]! * 1.7 - v) * k) as Vec3 }
    else this.grip.carry(hold, at, way, dt, hold.kind === 'taxi' ? GRIP.near + 1.6 : GRIP.near - 1)
    for (let i = 0; i < 2; i++) { const t = Math.random(); host.spark([0, 1, 2].map(k => at[k]! + (hold.at[k]! - at[k]!) * t) as Vec3, [0, 0.3, 0], [0.6, 1, 0.45], 0.05, 0.25) }
    if (side !== 'page' && Math.random() < 0.2) host.haptic(side, 0.15)
  }
  private drop(side: Side, way: Vec3, now: number) {
    const hold = this.holds[side]!, track = this.tracks[side], first = track[0], last = track[track.length - 1], dt = first && last ? last.at - first.at : 0
    this.holds[side] = null
    const push: Vec3 = side === 'page' ? way.map(v => v * 2.2) as Vec3 : dt > 0.01 ? last!.hand.map((v, i) => (v - first!.hand[i]!) / dt) as Vec3 : [0, 0, 0], hard = Math.hypot(...push)
    // The throw goes where the hand went, helped toward where it points.
    const goes = hard > 0.9 ? way.map((v, i) => v * 0.5 + push[i]! / hard * 0.5) as Vec3 : way, long = Math.hypot(...goes) || 1, aim = goes.map(v => v / long) as Vec3
    if ('state' in hold) { if (this.bout?.game === 'returns' && this.bout.run === this.ownerOf(hold)) this.bout.run.send(hold, aim) } else this.grip.release(hold, aim, push)
    this.host.audio.cast(1); if (side !== 'page') this.host.haptic(side, 0.9)
    void now
  }
  private ownerOf(parcel: Parcel) { return this.bout?.game === 'returns' && this.bout.run.parcels.includes(parcel) ? this.bout.run : null }
  /** Out of a zip and into whatever is there: a drone, a foe, or whoever was aiming. Never an animal. True when it hit. */
  bump(at: Vec3): boolean {
    if (this.bout?.game === 'prowl') { this.swipes++; return this.bout.run.marks.some(m => Math.hypot(m.at[0] - at[0], m.at[1] - at[1], m.at[2] - at[2]) < BLINK.bumps) }
    let hit = false
    for (const near of this.near()) {
      if (near.kind === 'taxi' || near.kind === 'animal') continue
      const d = near.at.map((v, i) => v - at[i]!) as Vec3, far = Math.hypot(...d)
      if (far < BLINK.bumps + near.size * 0.5) { this.wreck(near, d.map(v => v / (far || 1)) as Vec3); hit = true }
    }
    if (hit) this.host.audio.thump(1.2, 1)
    return hit
  }
  /** What a leap goes to by itself. */
  pads(): Vec3[] { return this.bout?.game === 'pads' ? this.bout.run.pads.filter(p => !p.mine).map(p => p.at) : [] }
  /** What a zip goes to by itself: those who aim at you, and otherwise foes and drones. */
  lures(): Vec3[] { return this.bout?.game === 'prowl' ? this.bout.run.marks.map(m => m.at) : [...this.fights.foes().map(f => f.at), ...this.host.field.drones.filter(d => this.now >= d.downUntil).map(d => d.at)] }
  private near(): Candidate[] {
    const { field } = this.host, list: Candidate[] = this.host.taxis().map((mesh, index) => ({ kind: 'taxi', index, at: [mesh.position.x, mesh.position.y + 0.7, mesh.position.z], size: 1.8 }))
    for (const drone of field.drones) if (this.now >= drone.downUntil) list.push({ kind: 'drone', index: drone.id, at: drone.at, size: 0.8 })
    list.push(...this.fights.near())
    return list
  }
  private now = 0

  // --- spells and shouts ----------------------------------------------------
  /** A spell in a duel. False when there is no duel to answer in. */
  answer(spell: Spell, from: Vec3): boolean {
    if (this.bout?.game !== 'duel') return false
    const { host, bout } = this, event = bout.run.cast(spell)
    if (!event) { host.say('Wait for his spell.', 1.4); return true }
    host.audio.zap(spell)
    this.bolts.push({ spell, from: [...from], to: bout.at[0]!, born: this.now, lasts: 0.45 })
    if (event.kind === 'won') { this.shaken = this.now + 0.4; host.audio.chime(Math.min(12, bout.run.score)) } else host.say(`${RUNES[spell].shape[0]!.toUpperCase()}${RUNES[spell].shape.slice(1)} does nothing to that.`, 1.6)
    return true
  }
  private shout(eyes: Vec3, look: Vec3, power: number, now: number) {
    const { host } = this, panes = this.panes ??= new Panes(host.plan), { broken, some, zone } = panes.shout(eyes, look, power, now, host.solids)
    host.audio.shout(power, broken); host.haptic('left', 1); host.haptic('right', 1); host.recoil(look, power)
    for (let ring = 1; ring < 5; ring++) for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28, r = ring * 0.5, up = Math.sin(a) * r, side = Math.cos(a) * r; host.spark([eyes[0] + look[0] * ring * 1.6 + look[2] * side, eyes[1] + look[1] * ring * 1.6 + up, eyes[2] + look[2] * ring * 1.6 - look[0] * side], [look[0] * 26, look[1] * 26, look[2] * 26], [1, 0.55, 0.85], 0.12, 0.45) }
    for (const [x, y, z] of some) host.spark([x, y, z], [(eyes[0] - x) * 0.05 + (Math.random() - 0.5) * 3, Math.random() * 2, (eyes[2] - z) * 0.05 + (Math.random() - 0.5) * 3], [0.75, 0.95, 1], 0.24, 1.3, 1)
    for (const drone of host.field.drones) if (now >= drone.downUntil && Math.hypot(drone.at[0] - zone.at[0], drone.at[1] - zone.at[1], drone.at[2] - zone.at[2]) < zone.radius) { drone.downUntil = now + 9; host.field.hits++; host.audio.pop() }
    this.fights.shouted(eyes, look, power)
    if (this.bout?.game === 'glass') this.bout.broken += broken
    else if (!this.fights.run) host.say(broken ? `${broken} windows. Somebody will get a bill.` : 'Nothing left to break here.', 2.4)
    host.scene.getEngine().getRenderingCanvas()?.setAttribute('data-superfamous-windows', String(broken))
  }

  // --- games ----------------------------------------------------------------
  start(game: BoutName, eyes: Vec3, look: Vec3, feet: number) {
    this.stop()
    while (!this.meshes) this.prepare()
    const seed = Math.floor(Math.random() * 1e9)
    if (this.fights.has(game)) { this.bout = { game, run: this.fights.begin(game, seed), at: [] }; this.host.audio.fanfare(); return }
    if (game === 'glass') { this.bout = { game, run: null, at: [], until: this.now + 40, broken: 0 } }
    else if (game === 'press') { this.bout = { game, run: new Press(seed), at: [] } }
    else if (game === 'prowl') { this.bout = { game, run: new Prowl(this.host.solids, seed), at: [] }; this.host.audio.zip() }
    else if (game === 'pads') this.bout = { game, run: new Pads(this.host.solids, seed), at: [] }
    else if (game === 'herd') { this.clowder.cats.length = 0; this.bout = { game, run: new Herd([eyes[0], feet, eyes[2]], this.host.solids, seed), at: [] } }
    else {
      const places = this.places(eyes, look, game === 'pluck' ? 3 : 1, game === 'returns' ? 3.2 : 1.4, game === 'pluck' ? [13, 10, 8] : game === 'duel' ? [8.5, 7] : [13, 10.5, 8.5])
      if (!places.length) { this.host.say('No room for a villain here. Try a street.'); return }
      this.bout = game === 'duel' ? { game, run: new Duel(seed), at: places } : game === 'returns' ? { game, run: new Returns(places[0]!, seed), at: places } : { game, run: new Pluck(places.map(([x, y, z]) => [x, y - 0.4, z] as Vec3), seed), at: places }
    }
    this.host.audio.fanfare(); this.host.say(NAMES[game]!, 4)
  }
  /** Free air in front of the visitor, with nothing in between. */
  private places(eyes: Vec3, look: Vec3, count: number, up: number, ranges: readonly number[]): Vec3[] {
    const yaw = Math.atan2(look[0], look[2]), found: Vec3[] = [], { solids } = this.host
    for (const turn of [0, 0.38, -0.38, 0.76, -0.76, 1.15, -1.15, 1.6, -1.6, 2.2, -2.2, 3.1]) for (const far of ranges) {
      if (found.length === count) return found
      const at: Vec3 = [eyes[0] + Math.sin(yaw + turn) * far, eyes[1] + up + (found.length % 2) * 1.2, eyes[2] + Math.cos(yaw + turn) * far]
      if (found.some(o => Math.hypot(o[0] - at[0], o[2] - at[2]) < 4) || !solids.free(at, 1.9) || solids.trace(eyes, at, 0.3)?.solid) continue
      found.push(at)
      break
    }
    return found
  }
  stop() { if (this.fights.run) { for (const side of ['left', 'right', 'page'] as const) if ((this.holds[side] as Loose | null)?.kind === 'foe') this.holds[side] = null; this.grip.things.splice(0, this.grip.things.length, ...this.grip.things.filter(t => t.kind !== 'foe')); this.fights.end() } this.bout = null; this.bolts.length = 0; for (const side of ['left', 'right', 'page'] as const) if (this.holds[side] && 'state' in this.holds[side]!) this.holds[side] = null; this.show() }
  /** Every hand empty, whatever it was doing. */
  rest() { this.yarn.length = 0; this.ears.close(); this.loud = null; for (const side of ['left', 'right', 'page'] as const) { this.down[side] = false; this.palms[side] = null; const hold = this.holds[side]; if (hold && !('state' in hold)) hold.held = false; this.holds[side] = null } }
  /** Someone has left the city, or put the act away. */
  quiet() { this.stop(); this.rest() }

  /** How fast the city goes this frame. */
  pace(dt: number) {
    const share = this.slow.step(dt, (['left', 'right', 'page'] as const).some(side => this.down[side] && this.on(side) === 'slow'))
    if (this.slow.on !== this.slowed) { this.slowed = this.slow.on; this.host.audio.bend(this.slowed); if (!this.slowed && this.slow.left < 0.02) this.host.say('Out of time. It comes back.', 1.6) }
    return share
  }
  /** One frame. `now` is the city's own time, which may be slow; `real` is the visitor's. */
  update(now: number, seconds: number, real: number, eyes: Vec3, look: Vec3, ray: { from: Vec3; way: Vec3 } | null, tall: number) {
    this.now = now; this.tall = tall
    if (!this.meshes) { this.prepare(); return }
    if (this.size > 1.8) this.loom()
    this.runCats(seconds, eyes)
    const { host, bout } = this
    for (const event of this.grip.step(now, seconds, host.solids, this.near())) {
      const at = event.at
      for (let i = 0; i < 30; i++) host.spark(at, [(Math.random() - 0.5) * 10, Math.random() * 7, (Math.random() - 0.5) * 10], i % 2 ? [1, 0.75, 0.2] : [0.4, 0.9, 1], 0.3, 1, 1)
      host.crash(at, event.kind === 'broke' ? event.normal : [0, 1, 0])
      if (event.what.kind === 'foe') { this.fights.hit(event.what, 9, event.what.way, 'throw'); event.what.gone = now }
      if (event.kind !== 'hit') continue
      const { kind, index } = event.other
      if (kind === 'foe' || kind === 'animal') { this.fights.hit(event.other, 9, event.what.way, 'throw'); if (kind === 'foe') host.say('Special delivery.', 1.4); continue }
      if (kind === 'drone') { const drone = host.field.drones[index]!; drone.downUntil = now + 9; host.field.hits++ } else this.grip.things.push({ kind, index, at, way: [0, 0, 0], held: false, gone: now + GRIP.away, spin: 0 })
      host.say(kind === 'drone' ? 'No photos, please.' : 'Two for one.', 1.8)
    }
    for (const thing of this.grip.things) if (thing.kind === 'drone' && thing.gone === null) host.field.drones[thing.index]!.downUntil = now + 0.3
    for (const thing of this.grip.things) if (thing.kind === 'foe' && thing.gone === null) this.fights.run?.carry(thing.index, thing.at)
    // Thrown clean out of the city.
    for (const foe of this.fights.run?.foes ?? []) if (foe.mood === 'held' && !this.grip.things.some(t => t.kind === 'foe' && t.index === foe.id && t.gone === null)) { this.fights.hit({ kind: 'foe', index: foe.id }, 9, [0, 0, 1], 'throw'); break }
    if (bout) this.play(bout, seconds, eyes, look, ray)
    this.swipes = 0
    this.show(eyes, look)
    const m = this.wall()
    m.setFloat('warmth', this.slow.on ? 0.3 : 1)
    if (this.panes) { this.panes.tidy(now); const zones = this.panes.zones, list: number[] = [], origin = host.root.position; for (let i = 0; i < SHOUT.zones; i++) { const z = zones[i]; if (z) list.push(z.at[0] + origin.x, z.at[1] + origin.y, z.at[2] + origin.z, this.panes.width(z, now)); else list.push(0, -999, 0, 0) } m.setArray4('broken', list) }
    void real
  }
  private play(bout: Bout, seconds: number, eyes: Vec3, look: Vec3, ray: { from: Vec3; way: Vec3 } | null) {
    const { host } = this, chest: Vec3 = [eyes[0], eyes[1] - 0.3, eyes[2]]
    const over = (score: number) => { this.stop(); host.finish(bout.game, score) }, ouch = () => { host.audio.thump(1.4, 1); host.haptic('left', 1); host.haptic('right', 1) }
    if (bout.game === 'glass') { if (this.now > bout.until) over(bout.broken); return }
    if (bout.game === 'press') {
      const hands = (['left', 'right'] as const).flatMap(side => { const at = this.palms[side]; return at ? [{ at: [0, 1, 2].map(i => (at[i]! - eyes[i]!) / this.size) as Vec3, speed: this.fists[side] }] : [] })
      // On the page a click swats what it points at.
      if (ray && this.down.page && this.now - this.rested.page > 0.2) { this.rested.page = this.now; const g = bout.run.gnats.find(g => { const far = Math.hypot(...g.at) || 1; return (g.at[0] * ray.way[0] + g.at[1] * ray.way[1] + g.at[2] * ray.way[2]) / far > 0.985 }); if (g) hands.push({ at: g.at, speed: 9 }) }
      for (const at of bout.run.step(seconds, look, hands)) { host.audio.pop(); host.haptic('left', 0.6); host.haptic('right', 0.6); for (let i = 0; i < 14; i++) host.spark(at.map((v, k) => eyes[k]! + v * this.size) as Vec3, [(Math.random() - 0.5) * 3 * this.size, (Math.random() - 0.3) * 2 * this.size, (Math.random() - 0.5) * 3 * this.size], [1, 0.8, 0.4], 0.03 * this.size, 0.5) }
      if (bout.run.over) over(bout.run.score)
      return
    }
    if (bout.game === 'graves' || bout.game === 'lab' || bout.game === 'zoo') {
      const score = this.fights.step(seconds, this.now, eyes, this.tall, ouch, from => host.shove(from))
      if (score !== null) over(score)
      return
    }
    if (bout.game === 'pads') {
      for (const event of bout.run.step(seconds, [eyes[0], eyes[1] - this.tall, eyes[2]], !!this.landed)) {
        if (event.kind === 'landed') { host.audio.chime(Math.min(12, bout.run.score)); for (let i = 0; i < 18; i++) { const a = i * 0.35; host.spark([event.at[0] + Math.sin(a), event.at[1] + 0.2, event.at[2] + Math.cos(a)], [Math.sin(a) * 4, 2, Math.cos(a) * 4], [0.4, 1, 0.55], 0.12, 0.6, 1) } }
        else if (event.kind === 'over') { over(event.score); return }
        else { host.audio.splat(); host.say(event.kind === 'sunk' ? 'Glub.' : 'Missed!', 1.2); ouch() }
      }
      return
    }
    if (bout.game === 'prowl') {
      for (const event of bout.run.step(seconds, eyes, this.swipes)) {
        if (event.kind === 'appears') host.audio.line()
        else if (event.kind === 'caught') { host.audio.chime(Math.min(12, bout.run.score)); for (let i = 0; i < 22; i++) { const a = i * 2.4, up = 1 - i / 11, r = Math.sqrt(1 - up * up); host.spark([event.at[0] + Math.cos(a) * r * 0.5, event.at[1] + up * 0.7, event.at[2] + Math.sin(a) * r * 0.5], [Math.cos(a) * r * 5, up * 4 + 1, Math.sin(a) * r * 5], i % 2 ? [0.6, 0.3, 0.9] : [0.9, 0.7, 0.3], 0.07, 0.8, 1) } }
        else if (event.kind === 'hit') { host.audio.zap('fire'); ouch() }
        else { over(event.score); return }
      }
      return
    }
    if (bout.game === 'herd') {
      for (const event of bout.run.step(seconds)) { if (event.kind === 'stolen') { host.audio.squeak(); ouch() } else { this.clowder.cats.length = 0; over(event.score); return } }
      return
    }
    if (bout.at[0] && Math.hypot(bout.at[0][0] - eyes[0], bout.at[0][1] - eyes[1], bout.at[0][2] - eyes[2]) > 42) { this.stop(); host.say('You walked out. The reviews are mixed.'); return }
    if (bout.game === 'duel') for (const event of bout.run.step(seconds)) {
      if (event.kind === 'begins') host.audio.line()
      else if (event.kind === 'hit') { this.bolts.push({ spell: event.spell, from: bout.at[0]!, to: chest, born: this.now, lasts: 0.3 }); host.audio.zap(event.spell); ouch() }
      else if (event.kind === 'over') { over(event.score); return }
    }
    else if (bout.game === 'returns') for (const event of bout.run.step(seconds, chest)) {
      if (event.kind === 'thrown') host.audio.line()
      else if (event.kind === 'returned') { this.shaken = this.now + 0.4; host.audio.chime(Math.min(12, bout.run.score)); for (let i = 0; i < 26; i++) host.spark(event.at, [(Math.random() - 0.5) * 9, Math.random() * 6, (Math.random() - 0.5) * 9], [1, 0.8, 0.45], 0.3, 0.9, 1) }
      else if (event.kind === 'hit') ouch()
      else { over(event.score); return }
    }
    else if (bout.game === 'pluck') {
      const hands = [this.palms.left, this.palms.right].filter((h): h is Vec3 => !!h), done = (at: Vec3) => { host.audio.ping(); host.haptic('left', 0.5); host.haptic('right', 0.5); for (let i = 0; i < 12; i++) host.spark(at, [(Math.random() - 0.5) * 3, Math.random() * 2, (Math.random() - 0.5) * 3], [1, 0.85, 0.35], 0.1, 0.5) }
      // On the page a slowed shot is taken by pointing at it.
      if (ray && this.slow.on) { const shot = bout.run.point(ray.from, ray.way); if (shot) done(shot.at) }
      for (const event of bout.run.step(seconds, eyes, hands)) {
        if (event.kind === 'plucked') done(event.at)
        else if (event.kind === 'shot') { host.audio.cast(0.6); host.spark(event.from, [0, 0, 0], [1, 0.9, 0.5], 1, 0.12) }
        else if (event.kind === 'hit') ouch()
        else { over(event.score); return }
      }
    }
  }

  // --- drawing ----------------------------------------------------------------
  prepare() { this.work ??= this.build(); this.work.next() }
  private *build(): Generator<void> {
    const { host } = this, off = (list: AbstractMesh[]) => { for (const mesh of list) mesh.setEnabled(false); return list }
    const cast = {} as Record<'duel' | 'returns' | 'pluck', AbstractMesh[]>
    for (const game of ['duel', 'returns', 'pluck'] as const) { cast[game] = off(host.thing('villain-' + game, CAST[game], game === 'pluck' ? 4 : 1)); yield }
    const runes = {} as Record<Spell, AbstractMesh[]>
    for (const [spell, color] of [['fire', '#ff7a2b'], ['stone', '#efc07a'], ['ice', '#7ab8ff']] as const) runes[spell] = off(host.thing('rune-' + spell, [part('tube', [0, 0, 0], [0.15, 1, 0.15], color, 'glow')], 24))
    yield
    const parcels = off(host.thing('parcel', [part('box', [0, -0.4, 0], [0.9, 0.75, 0.75], '#c98f4e'), part('box', [0, -0.41, 0], [0.16, 0.77, 0.77], '#fff0c0'), part('box', [0.2, -0.1, -0.39], [0.3, 0.22, 0.03], '#ff3b5c', 'glow')], 8))
    const shots = off(host.thing('shot', [part('ball', [0, -0.06, 0], [0.12, 0.12, 0.34], '#ffd23f', 'glow'), part('cone', [0, -0.5, 0.42], [0.09, 0.9, 0.09], '#fff0a0', 'glow', { tip: Math.PI / 2, top: 0 })], 14))
    const bolt = off((['fire', 'stone', 'ice'] as const).flatMap(spell => host.thing('bolt-' + spell, spell === 'stone' ? [part('box', [0, -0.4, 0], [0.8, 0.8, 0.8], '#d9b27a', 'plain', { yaw: 0.5, tip: 0.5 })] : spell === 'ice' ? [part('cone', [0, -0.7, 0], [0.4, 1.4, 0.4], '#9fd4ff', 'glow', { top: 0, tip: Math.PI / 2 })] : [part('ball', [0, -0.45, 0], [0.9, 0.9, 0.9], '#ffb03b', 'glow')], 2)))
    yield
    const gnats = off(host.thing('gnat', [part('ball', [0, -0.25, 0], [0.5, 0.42, 0.5], '#2a2140'), part('ball', [0, -0.16, -0.22], [0.26, 0.26, 0.2], '#ff3b5c', 'glow'), part('box', [0.16, 0.2, -0.1], [0.14, 0.1, 0.14], '#ffffff', 'glow'), ...[-1, 1].map(s => part('tube', [s * 0.34, 0.1, 0], [0.42, 0.03, 0.42], '#5fe0e6', 'glow'))], 9))
    const lily = off(host.thing('lily', [part('tube', [0, 0, 0], [PADS.wide * 2, 0.1, PADS.wide * 2], '#3fae6a'), part('ring', [0, 0.02, 0], [PADS.wide * 2, 0.12, 0], '#7dff9a', 'glow'), part('wedge', [0, 0.08, 0.9], [0.5, 0.06, 1.3], '#1f6a4a'), ...[0, 1, 2, 3, 4].map(i => part('ball', [Math.sin(i * 1.257) * 0.2 - 0.8, 0.12, Math.cos(i * 1.257) * 0.2 - 0.5], [0.3, 0.22, 0.3], '#ff9fd0', 'glow')), part('ball', [-0.8, 0.24, -0.5], [0.2, 0.2, 0.2], '#ffd23f', 'glow')], PADS.most + 2))
    const claws = off(host.thing('claw', [...[-1, 0, 1].map(k => part('cone', [k * 0.036, -0.01, 0.07], [0.02, 0.17, 0.02], '#e6d4ff', 'glow', { tip: Math.PI / 2, top: 0 })), part('ball', [0, -0.06, -0.02], [0.13, 0.1, 0.15], '#4a2478'), ...[-1, 0, 1].map(k => part('ball', [k * 0.036, -0.03, 0.05], [0.04, 0.04, 0.05], '#7a45b8'))], 2))
    const aims = off(host.thing('aim', [part('tube', [0, 0, 0], [0.05, 1, 0.05], '#ff2b3d', 'glow')], 4))
    yield
    const coat = (fur: string, light: string, eye: string) => [
      part('ball', [0, 0.42, -0.1], [0.78, 0.72, 1.25], fur), part('ball', [0, 0.78, 0.5], [0.72, 0.64, 0.62], fur), part('ball', [0, 0.84, 0.76], [0.36, 0.24, 0.2], light), part('ball', [0, 0.98, 0.86], [0.1, 0.07, 0.06], '#ff5f8a'),
      ...[-1, 1].flatMap(s => [part('cone', [s * 0.23, 1.3, 0.48], [0.28, 0.36, 0.16], fur, 'plain', { top: 0 }), part('ball', [s * 0.17, 1.02, 0.74], [0.17, 0.2, 0.1], eye, 'glow'), part('ball', [s * 0.17, 1.05, 0.79], [0.06, 0.15, 0.05], '#120626'), part('tube', [s * 0.24, 0, 0.3], [0.2, 0.55, 0.2], fur), part('tube', [s * 0.24, 0, -0.45], [0.2, 0.5, 0.2], fur), part('ball', [s * 0.24, 0, 0.36], [0.24, 0.14, 0.3], light)]),
      part('tube', [0, 0.78, -0.72], [0.15, 0.85, 0.15], fur, 'plain', { tip: -0.45 }), part('ball', [0, 1.45, -0.98], [0.22, 0.26, 0.22], light), part('tube', [0, 0.66, 0.44], [0.56, 0.12, 0.52], '#ff3b5c', 'plain', { tip: 0.4 }), part('ball', [0, 0.56, 0.74], [0.14, 0.14, 0.12], '#ffd23f', 'glow'),
    ]
    const cats = [coat('#ff9a3b', '#fff0dc', '#b8ff6a'), coat('#3a2c58', '#d9c8ff', '#ffd23f'), coat('#fff0e0', '#ffb0c8', '#5fe0e6')].map((parts, i) => off(host.thing('cat-' + i, parts, CATS.most)))
    yield
    const yarn = off(host.thing('yarn', [part('ball', [0, -0.14, 0], [0.28, 0.28, 0.28], '#ff5fa2'), ...[0, 1, 2].map(i => part('ring', [0, -0.01, 0], [0.3, 0.025, 0], '#ffb0d4', 'plain', { tip: i * 0.9, yaw: i * 1.3 }))], 4))
    const rats = off(host.thing('rat', [part('ball', [0, 0.04, 0], [0.34, 0.3, 0.62], '#8d86a8'), part('ball', [0, 0.12, 0.32], [0.26, 0.24, 0.3], '#8d86a8'), part('ball', [0, 0.2, 0.47], [0.07, 0.07, 0.07], '#ff5f8a'), ...[-1, 1].flatMap(s => [part('ball', [s * 0.12, 0.3, 0.26], [0.16, 0.16, 0.06], '#ffb0c8'), part('ball', [s * 0.07, 0.25, 0.43], [0.06, 0.06, 0.05], '#ff2b3d', 'glow')]), part('tube', [0, 0.12, -0.55], [0.04, 0.5, 0.04], '#ffb0c8', 'plain', { tip: Math.PI / 2 }), part('box', [0, 0.3, 0.1], [0.24, 0.05, 0.12], '#120626')], 22))
    const cheese = off(host.thing('cheese', [part('wedge', [0, 0, 0], [0.7, 0.5, 0.8], '#ffd23f'), part('ball', [0.1, 0.18, 0.28], [0.16, 0.16, 0.16], '#e0a020'), part('ball', [-0.12, 0.1, -0.3], [0.2, 0.2, 0.2], '#e0a020')], 1))[0]!
    yield
    const texture = new DynamicTexture('city-tally', { width: 1024, height: 256 }, host.scene, true), sign = new Mesh('city-tally', host.scene), data = new VertexData()
    data.positions = [-2.4, -0.6, 0, 2.4, -0.6, 0, 2.4, 0.6, 0, -2.4, 0.6, 0]; data.uvs = [0, 0, 1, 0, 1, 1, 0, 1]; data.indices = [0, 1, 2, 0, 2, 3]; data.applyToMesh(sign)
    const material = paperMaterial(host.scene, 'tally')
    material.setTexture('picture', texture); material.setVector2('shift', { x: 0, y: 0 } as never)
    sign.material = material; sign.parent = host.root; sign.isPickable = false; sign.setEnabled(false)
    yield* this.fights.build()
    this.meshes = { cast, runes, parcels, shots, gnats, lily, claws, aims, cats, yarn, rats, cheese, sign, texture, bolt }
  }
  private show(eyes: Vec3 = [0, 0, 0], look: Vec3 = [0, 0, 1]) {
    const m = this.meshes, { bout, now } = this
    if (!m) return
    const set = (mesh: AbstractMesh, on: boolean) => { if (mesh.isEnabled(false) !== on) mesh.setEnabled(on) }
    for (const game of ['duel', 'returns', 'pluck'] as const) m.cast[game].forEach((mesh, i) => {
      const at = bout?.game === game ? bout.at[i] : undefined
      if (bout?.game === 'prowl' && game === 'pluck') return
      set(mesh, !!at)
      if (!at) return
      const shake = now < this.shaken ? Math.sin(now * 60) * 0.25 : 0
      mesh.position.set(at[0] + shake, at[1] + Math.sin(now * 1.8 + i * 2) * 0.16, at[2]); mesh.rotation.y = Math.atan2(at[0] - eyes[0], at[2] - eyes[2]); mesh.rotation.z = shake
    })
    // His shape, as far as he has got with it, between him and the visitor.
    const his = bout?.game === 'duel' ? bout.run.spell : null
    for (const spell of ['fire', 'stone', 'ice'] as const) {
      const list = m.runes[spell], on = his === spell && bout?.game === 'duel'
      if (!on) { for (const mesh of list) set(mesh, false); continue }
      const at = bout.at[0]!, dx = eyes[0] - at[0], dz = eyes[2] - at[2], flat = Math.hypot(dx, dz) || 1, x = dx / flat, z = dz / flat, points = RUNES[spell].points, legs = points.length - 1, each = Math.floor(list.length / legs), size = 2.6
      const place = (p: readonly [number, number]): Vec3 => [at[0] + x * 1.6 - z * p[0] * size, at[1] + p[1] * size, at[2] + z * 1.6 + x * p[0] * size]
      list.forEach((mesh, i) => {
        const leg = Math.floor(i / each), t = (i % each) / each, shown = leg < legs && i / (legs * each) < bout.run.drawn
        set(mesh, shown)
        if (!shown) return
        const a = points[leg]!, b = points[leg + 1]!, mix = (k: number) => place([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k])
        stretch(mesh, mix(t), mix(t + 1.02 / each))
      })
    }
    const bolts = (['fire', 'stone', 'ice'] as const).flatMap((spell, s) => [0, 1].map(n => ({ mesh: m.bolt[s * 2 + n]!, one: this.bolts.filter(b => b.spell === spell)[n] })))
    for (const { mesh, one } of bolts) {
      set(mesh, !!one)
      if (!one) continue
      const t = Math.min(1, (now - one.born) / one.lasts), at = one.from.map((v, i) => v + (one.to[i]! - v) * t) as Vec3
      mesh.position.set(...at); mesh.rotation.y = Math.atan2(one.to[0] - one.from[0], one.to[2] - one.from[2]); if (one.spell === 'stone') mesh.rotation.x = now * 6
      this.host.spark(at, [0, 0, 0], SPELL_TONES[one.spell], 0.5, 0.35)
      if (t >= 1) { this.bolts.splice(this.bolts.indexOf(one), 1); for (let i = 0; i < 24; i++) this.host.spark(at, [(Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9], SPELL_TONES[one.spell], 0.34, 0.7, 1) }
    }
    const marks = bout?.game === 'prowl' ? bout.run.marks : []
    if (bout?.game === 'prowl') m.cast.pluck.forEach((mesh, i) => { const mark = marks[i]; set(mesh, !!mark); if (mark) { mesh.position.set(...mark.at); mesh.rotation.set(0, Math.atan2(mark.at[0] - eyes[0], mark.at[2] - eyes[2]), 0) } })
    // Where each of them is aiming, and how nearly they have finished.
    m.aims.forEach((mesh, i) => { const mark = marks[i]; set(mesh, !!mark); if (!mark) return; const [x, y, z] = mark.at, t = 1 - mark.fuse / mark.long; stretch(mesh, [x, y, z], [x + (eyes[0] - x) * t, y + (eyes[1] - 0.35 - y) * t, z + (eyes[2] - z) * t]); mesh.scaling.x = mesh.scaling.z = 0.5 + t })
    m.gnats.forEach((mesh, i) => { const g = bout?.game === 'press' ? bout.run.gnats[i] : undefined, on = !!g && g.at[1] > -5; set(mesh, on); if (on) { mesh.position.set(eyes[0] + g!.at[0] * this.size, eyes[1] + g!.at[1] * this.size, eyes[2] + g!.at[2] * this.size); mesh.scaling.setAll(0.2 * this.size); mesh.rotation.y = Math.atan2(g!.at[0], g!.at[2]) } })
    m.claws.forEach((mesh, i) => {
      const side = (['right', 'left'] as const)[i]!, at = this.palms[side], on = this.big === 'claws' && !!at
      set(mesh, on)
      if (!on) return
      const [x, y, z] = this.points[side]
      mesh.position.set(...at!); mesh.rotation.set(-Math.asin(Math.max(-1, Math.min(1, y))), Math.atan2(x, z), 0); mesh.scaling.set(1, 1, this.down[side] ? 1.15 : 0.7)
    })
    m.lily.forEach((mesh, i) => { const pad = bout?.game === 'pads' ? bout.run.pads[i] : undefined; set(mesh, !!pad); if (pad) { const left = pad.fuse / pad.long, shake = pad.fuse < 1.2 ? Math.sin(now * 40) * 0.04 : 0; mesh.position.set(pad.at[0], pad.at[1] + 0.04 + shake, pad.at[2]); mesh.rotation.y = pad.id; mesh.scaling.setAll(0.55 + 0.45 * Math.min(1, left * 2)); if (!pad.mine) for (let k = 0; k < 2; k++) this.host.spark([pad.at[0], pad.at[1] + 0.6 + (now * 3 + k * 2) % 4, pad.at[2]], [0, 0, 0], [0.3, 0.9, 0.45], 0.16, 0.02) } })
    const kept = [0, 0, 0]
    for (const cat of this.clowder.cats) { const mesh = m.cats[cat.coat]![kept[cat.coat]!++]; if (!mesh) continue; set(mesh, true); const run = cat.mood === 'chase' || cat.mood === 'follow'; mesh.position.set(cat.at[0], cat.at[1] + (run ? Math.abs(Math.sin(now * 13 + cat.id)) * 0.18 : 0), cat.at[2]); mesh.rotation.set(cat.mood === 'leap' ? -0.7 : run ? Math.sin(now * 13 + cat.id) * 0.1 : 0, cat.yaw, 0); mesh.scaling.setAll(Math.min(1, (now - cat.born) * 4) * 1.15) }
    m.cats.forEach((list, i) => { for (let k = kept[i]!; k < list.length; k++) set(list[k]!, false) })
    m.yarn.forEach((mesh, i) => { const ball = this.yarn[i]; set(mesh, !!ball); if (ball) { mesh.position.set(...ball.at); mesh.rotation.set(now * 9, now * 5, 0) } })
    const herd = bout?.game === 'herd' ? bout.run : null
    m.rats.forEach((mesh, i) => { const rat = herd?.rats[i]; set(mesh, !!rat); if (rat) { mesh.position.set(rat.at[0], rat.at[1] + Math.abs(Math.sin(now * 16 + rat.id)) * 0.05, rat.at[2]); mesh.rotation.y = rat.way } })
    set(m.cheese, !!herd); if (herd) m.cheese.position.set(...herd.cheese)
    m.parcels.forEach((mesh, i) => { const p = bout?.game === 'returns' ? bout.run.parcels[i] : undefined; set(mesh, !!p); if (p) { mesh.position.set(...p.at); mesh.rotation.set(p.state === 'held' ? 0.2 : now * 2 + p.id, now + p.id, 0) } })
    m.shots.forEach((mesh, i) => { const s = bout?.game === 'pluck' ? bout.run.shots[i] : undefined; set(mesh, !!s); if (s) { mesh.position.set(...s.at); mesh.rotation.set(-Math.asin(s.way[1] / Math.hypot(...s.way)), Math.atan2(s.way[0], s.way[2]) + Math.PI, 0); if (this.slow.on) this.host.spark(s.at, [0, 0, 0], [1, 0.8, 0.3], 0.09, 0.3) } })
    set(m.sign, !!bout)
    if (!bout) return
    const { size } = this, at: Vec3 = bout.at[0] ? [bout.at[0][0], bout.at[0][1] + (bout.game === 'duel' ? 3.4 : 2.9), bout.at[0][2]] : [eyes[0] + look[0] * 7 * size, eyes[1] + 2.3 * size, eyes[2] + look[2] * 7 * size]
    m.sign.position.set(...at); m.sign.rotation.y = Math.atan2(at[0] - eyes[0], at[2] - eyes[2]); m.sign.scaling.setAll(bout.at[0] ? 1 : size)
    const text = bout.game === 'glass' ? `${bout.broken} panes, ${Math.max(0, Math.ceil(bout.until - now))} s` : bout.game === 'press' ? `${bout.run.score}, ${Math.ceil(bout.run.left)} s` : 'wave' in bout.run ? `${bout.run.score}, wave ${Math.max(1, bout.run.wave)}` : his && bout.run.score < 4 ? `Draw a ${RUNES[BEATEN_BY[his]].shape}!` : String(bout.run.score), lives = bout.game === 'glass' || bout.game === 'press' ? 0 : bout.run.lives, key = text + '|' + lives + bout.game
    if (key === this.drawn) return
    this.drawn = key
    paintTally(m.texture.getContext() as Ctx, text, lives, his ? '#ff4f9a' : '#5fe0e6'); m.texture.update(true)
  }
  dispose() { this.ears.close(); this.meshes?.texture.dispose() }
}
/** Lays a one-metre tube from here to there. */
export function stretch(mesh: AbstractMesh, [x, y, z]: Vec3, to: Vec3) {
  const dx = to[0] - x, dy = to[1] - y, dz = to[2] - z, long = Math.hypot(dx, dy, dz) || 1e-3
  mesh.position.set(x, y, z); mesh.scaling.y = long
  mesh.rotationQuaternion = Quaternion.FromUnitVectorsToRef(Vector3.UpReadOnly, new Vector3(dx / long, dy / long, dz / long), mesh.rotationQuaternion ?? new Quaternion())
}

/** The microphone, for as long as a shout takes: how loud it is, and nothing else. */
class Ears {
  private stream: MediaStream | null = null
  private context: AudioContext | null = null
  private meter: AnalyserNode | null = null
  private readonly wave = new Float32Array(512)
  private wanted = false
  get live() { return !!this.meter }
  async open() {
    this.wanted = true
    if (this.stream || !navigator.mediaDevices?.getUserMedia) return
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: false } })
      if (!this.wanted) { for (const track of stream.getTracks()) track.stop(); return }
      this.stream = stream; this.context = new AudioContext(); this.meter = this.context.createAnalyser(); this.meter.fftSize = 512
      this.context.createMediaStreamSource(stream).connect(this.meter)
    } catch { /* no microphone, or no leave to use it: holding the trigger does instead */ }
  }
  /** 0 to 1, or null when nobody is listening. */
  level(): number | null {
    if (!this.meter) return null
    this.meter.getFloatTimeDomainData(this.wave)
    let sum = 0
    for (const v of this.wave) sum += v * v
    return Math.min(1, Math.sqrt(sum / this.wave.length) * 2.4)
  }
  close() {
    this.wanted = false
    for (const track of this.stream?.getTracks() ?? []) track.stop()
    void this.context?.close().catch(() => {})
    this.stream = null; this.context = null; this.meter = null
  }
}
