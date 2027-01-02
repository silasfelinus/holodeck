// What has come out of the magic top hat (Conductor holodeck/t-245), for as long as it is
// out: in a hand, on the floor, up in the air or on its way. What each of them does is in
// packages/toys/hatLives.ts; here they are kept, drawn and heard, and here they meet the
// other toys (docs/toy-contact.md). Six at most; then the oldest goes back.
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core'
import type { Scene, TransformNode } from '@babylonjs/core'
import { round } from '../../../packages/toys/contact.ts'
import type { Solid } from '../../../packages/toys/contact.ts'
import { HOLE, LEAD, carry, cascade, freed, gift as make, homeward, live, radiusOf, taken, trick } from '../../../packages/toys/hatLives.ts'
import type { Gift, Hand, Say, Sense } from '../../../packages/toys/hatLives.ts'
import { HatDeck, MOST_OUT, SURPRISES } from '../../../packages/toys/hatSurprises.ts'
import type { SurpriseId } from '../../../packages/toys/hatSurprises.ts'
import { thrown } from '../../../packages/toys/hold.ts'
import type { Body } from '../../../packages/toys/hold.ts'
import type { Side } from '../../../packages/toys/items.ts'
import type { Shape } from '../../../packages/toys/shapes.ts'
import { add, long, sub } from '../../../packages/toys/world.ts'
import type { Vec3 } from '../../../packages/toys/world.ts'
import { Crowd } from './toyClay'
import type { ToyPaint } from './toyClay'
import { rgb } from './toyFx'
import type { Rgb } from './toyFx'
import { ToyModels } from './toyModels'
import { out } from './toyStage'
import type { Grip, Play, Stage } from './toyStage'

/** What is round whoever plays, this frame. */
export type Round = { eyes: Vec3; way: Vec3; floor: number; hands: readonly Hand[]; friends: readonly { at: Vec3; reach: number }[]; hats: readonly { at: Vec3; up: Vec3 }[] }
type Out = { gift: Gift; body: Body; turn: Quaternion; axis: Vector3; solid: Solid; was: Vec3 }
type InHand = { gift: Gift; at: Vec3; frame: Matrix }
/** A scrap in the air that is a shape and no spark. */
type Bit = { shape: Shape; at: Vec3; v: Vec3; born: number; life: number; size: number; tone: Rgb; turn: number; falls: number }

/** These look at whoever holds them. */
const FACES: readonly SurpriseId[] = ['rabbit', 'flowers', 'duck', 'chicken', 'teeth', 'gloves', 'card', 'bear', 'star', 'pumpkin', 'owl', 'chest', 'robot']
/** These turn over and over in the air, and come down the right way up. */
const TUMBLES: readonly SurpriseId[] = ['rabbit', 'flowers', 'chicken', 'teeth', 'pointed-hat', 'pumpkin', 'owl', 'chest', 'robot']
/** These come apart as they move, so one whole model will not do (Conductor holodeck/t-247). */
const PARTS: readonly SurpriseId[] = ['teeth', 'umbrella', 'pumpkin', 'owl']
/** There is nothing there to run into. */
const NOTHING: readonly SurpriseId[] = ['silks', 'cloud', 'dog', 'hole', 'fireflies', 'card']
const SUITS = ['hat-card-heart', 'hat-card-spade', 'hat-card-club', 'hat-card-diamond', 'hat-card-joker'] as const
const RAINBOW = ['#ff4d6d', '#ff8c42', '#ffd23f', '#3ddc84', '#35b6e8', '#5a5cff', '#c04cf0'].map(rgb)
const PETALS = ['#ef5d8f', '#fff3e0', '#9a6bff', '#ff8a4c', '#58c9d6'].map(rgb)
const turned = new Quaternion(), about = new Quaternion(), size = Vector3.One(), place = Vector3.Zero(), part = new Matrix(), base = new Matrix(), nod = new Quaternion(), hinge = new Matrix(), ahead = Vector3.Zero(), BACK = Quaternion.RotationYawPitchRoll(Math.PI, 0, 0)

export class ToySurprises implements Play {
  readonly deck: HatDeck
  readonly out: Out[] = []
  private readonly inHands = new Map<Side, InHand>()
  private readonly bits: Bit[] = []
  private readonly skins = new Map<SurpriseId, Crowd>()
  private readonly models: ToyModels
  /** Something was caught out of the air, or a juggler dropped one: since the last frame. */
  caught = false
  missed = false
  /** From out of the hat, all told. */
  pulls = 0
  constructor(private readonly stage: Stage, private readonly scene: Scene, private readonly root: TransformNode, private readonly paint: ToyPaint, store: Pick<Storage, 'getItem' | 'setItem'> | undefined, private readonly round: () => Round | null, private readonly motion: () => number, private readonly kept: () => readonly Gift[], private readonly toss: (side: Side, v: Vec3) => void) {
    this.deck = new HatDeck(Math.random, () => new Date(), store)
    this.models = new ToyModels(scene, paint)
  }
  get busy() { return this.out.length + this.bits.length + this.inHands.size > 0 }
  /** Everything that is out. */
  get ids(): SurpriseId[] { return [...this.kept().map(gift => gift.id), ...this.out.map(one => one.gift.id)] }

  // ----- out of the hat, and about -----
  /** The next one. What is in a hand is nobody's to take away. */
  next(): Gift {
    const gift = make(this.deck.draw(new Set(this.ids)))
    this.pulls++
    while (this.out.length + this.kept().length >= MOST_OUT) {
      const old = this.out.reduce((a, b) => a.gift.key < b.gift.key ? a : b, this.out[0]!)
      if (!old) break
      this.stage.fx.poof(old.body.at, rgb(SURPRISES[old.gift.id].color)); this.stage.sound.away(old.body.at); this.out.splice(this.out.indexOf(old), 1)
    }
    if (this.out.length + this.kept().length + 1 >= MOST_OUT) this.deck.did('crowded')
    return gift
  }
  /** Let go of, in a hand's own turn or none. Back into a hat, if that is where it was held. */
  drop(gift: Gift, at: Vec3, v: Vec3, turn: Quaternion | null) {
    const sense = this.sense(0), hat = sense?.hats.find(hat => long(sub(hat.at, at)) < 0.16)
    if (hat && gift.age > 0.5) { this.home(gift, hat.at); return }
    const body: Body = thrown(at, v), { weight, springs = 0.4, voice = 'plastic' } = SURPRISES[gift.id]
    const one: Out = { gift, body, turn: turn?.clone() ?? Quaternion.RotationYawPitchRoll(gift.yaw, 0, 0), axis: new Vector3(v[2], 0.2, -v[0]).normalize(), was: [...at], solid: round(at, v, radiusOf(gift), weight, { springs, voice, met: (_other, { hard }) => {
      const [end] = one.solid.ends
      // Somebody on their feet does not mind being leaned on.
      if (one.solid.asleep || (body.rest >= 1 && hard < 0.5)) { body.at = [...end.at]; end.v = [0, 0, 0]; return }
      body.at = [...end.at]; body.v = [...end.v]; body.rest = 0; if (hard > 1) { body.spin = Math.min(2, long(body.v) * 0.35); one.axis.copyFromFloats(body.v[2], 0.2, -body.v[0]).normalize() }
    } }) }
    this.out.push(one)
    if (sense) freed(gift, body, sense)
  }
  private home(gift: Gift, at: Vec3) {
    this.stage.sound.plop(at); this.stage.fx.poof(at, rgb(SURPRISES[gift.id].color), 0.09)
    if (gift.id === 'rabbit') this.deck.did('rabbit-home')
  }
  /** What a hand here would take, and how far off it is: nearer things count for more, as with any toy. */
  nearest(worth: (at: Vec3) => number): { one: Out; far: number } | null {
    let best: Out | null = null, least = Infinity
    for (const one of this.out) { if (one.gift.hid) continue; const far = Math.min(worth(one.body.at), one.gift.id === 'silks' ? Math.min(...one.gift.line.filter((_, i) => i % 3 === 0).map(worth)) : Infinity); if (far < least) { least = far; best = one } }
    return best && { one: best, far: least }
  }
  take(one: Out, at: Vec3): Gift {
    this.out.splice(this.out.indexOf(one), 1)
    const sense = this.sense(0)
    if (sense) taken(one.gift, at, sense)
    return one.gift
  }
  /** Lying or floating there, and wanted: it lights up. */
  private lit: Out | null = null
  light(one: Out | null) { this.lit = one }
  /** Before the hands are looked at: whatever they still hold is shown again. */
  again() { this.inHands.clear() }
  /** In a hand, this frame. */
  show(side: Side, gift: Gift, frame: Matrix) {
    const { grip } = SURPRISES[gift.id]; this.inHands.set(side, { gift, at: out([...grip], frame), frame: frame.clone() })
  }
  rest(side: Side) { this.inHands.delete(side) }

  // ----- each frame -----
  private sense(dt: number): Sense | null {
    const about = this.round()
    if (!about) return null
    const { stage } = this, things: { body: Body; gift: Gift | null }[] = this.out.map(({ body, gift }) => ({ body, gift }))
    for (const body of this.others) things.push({ body, gift: null })
    return { dt, now: stage.now, world: stage.world, ...about, things, held: [...this.inHands.values()].map(({ gift, at }) => ({ gift, at })), caught: this.caught, missed: this.missed, chance: Math.random, say: (what, at, k) => this.say(what, at, k ?? 0), did: deed => this.deck.did(deed), wish: () => this.deck.wish() }
  }
  /** The toys that lie about and came out of no hat. */
  others: readonly Body[] = []
  step(seconds: number) {
    const sense = this.busy ? this.sense(seconds) : null
    this.caught = this.missed = false
    if (!sense) return
    for (const one of this.inHands.values()) {
      if (FACES.includes(one.gift.id) && one.gift.id !== 'gloves') { ahead.copyFromFloats(-one.frame.m[8]!, 0, -one.frame.m[10]!); one.gift.yaw = Math.atan2(ahead.x, ahead.z) } else if (one.gift.id !== 'moon' && one.gift.id !== 'gloves' && one.gift.id !== 'dog') one.gift.yaw = Math.atan2(one.frame.m[8]!, one.frame.m[10]!)
      carry(one.gift, one.at, sense)
    }
    for (const one of [...this.out]) {
      const { gift, body } = one
      one.was = [...body.at]
      live(gift, body, sense)
      const hat = homeward(gift, body, sense)
      if (hat || body.at[1] < sense.floor - 60 || !body.at.every(Number.isFinite)) { const i = this.out.indexOf(one); if (i >= 0) this.out.splice(i, 1); if (hat) this.home(gift, hat.at); continue }
      this.pose(one, seconds)
    }
  }
  /** As the others meet them. */
  solids(): readonly Solid[] {
    const all: Solid[] = []
    for (const { gift, body, solid, was } of this.out) {
      if (gift.hid || gift.given !== null || NOTHING.includes(gift.id)) continue
      const [end] = solid.ends, k = 1 / Math.max(0.008, this.passed)
      end.at = [...body.at]; end.radius = radiusOf(gift)
      // One on its own feet has no speed but what it has just done.
      end.v = body.rest >= 1 ? [(body.at[0] - was[0]) * k, 0, (body.at[2] - was[2]) * k] : [...body.v]
      solid.asleep = body.rest >= 1 && long(end.v) < 0.02
      all.push(solid)
    }
    return all
  }
  private passed = 1 / 72
  /** Which way up it is. */
  private pose(one: Out, seconds: number) {
    this.passed = seconds
    const { gift, body, turn, axis } = one, fast = Math.hypot(body.v[0], body.v[2])
    if (gift.id === 'snowball' || gift.id === 'beachball') {
      if (fast > 0.02) { Quaternion.RotationAxisToRef(ahead.copyFromFloats(body.v[2] / fast, 0, -body.v[0] / fast), fast * seconds / radiusOf(gift), about); about.multiplyToRef(turn, turn).normalize() }
      return
    }
    if (body.rest < 1 && body.spin && (TUMBLES.includes(gift.id) || (gift.id === 'umbrella' && gift.mode !== 'open'))) { Quaternion.RotationAxisToRef(axis, body.spin * seconds * (gift.mode === 'flip' ? 8 : 5), about); about.multiplyToRef(turn, turn).normalize(); return }
    const lies = gift.id === 'chicken' ? Math.PI * 0.46 : gift.id === 'umbrella' && gift.mode !== 'open' ? Math.PI * 0.44 : 0
    if (gift.id === 'card' && gift.mode === 'stuck' && gift.to) Quaternion.RotationYawPitchRollToRef(Math.atan2(gift.to[0], gift.to[2]), 0, gift.seed * 1.2 - 0.6, turned)
    else Quaternion.RotationYawPitchRollToRef(gift.yaw + (gift.id === 'moon' ? gift.n * Math.PI / 4 : 0), gift.pitch, gift.roll + lies, turned)
    // Those that only lie there settle; those that are up to something are where they are.
    if (TUMBLES.includes(gift.id) || lies) Quaternion.SlerpToRef(turn, turned, Math.min(1, seconds * 14), turn); else turn.copyFrom(turned)
  }
  drawAll() {
    for (const one of this.out) {
      const { gift, body, turn } = one
      if (gift.hid) continue
      const grow = Math.min(1, 0.3 + gift.age * 4), s = gift.squash + body.squash * 0.5, lit = one === this.lit ? 0.22 + 0.12 * Math.sin(this.stage.now * 8) : 0
      size.copyFromFloats(grow * (1 + 0.22 * s), grow * (1 - 0.34 * s), grow * (1 + 0.22 * s)); place.copyFromFloats(body.at[0], body.at[1] + gift.lift, body.at[2])
      Matrix.ComposeToRef(size, turn, place, base)
      this.paintOne(gift, base, lit)
      if (lit) this.stage.fx.air.draw('ring', this.stage.fx.local(body.at), radiusOf(gift) * 2 + 0.1, [1, 0.85, 0.35], 1, null, false, this.stage.now, 0.3)
    }
    for (const { gift, at, frame } of this.inHands.values()) {
      const s = gift.squash, grow = Math.hypot(frame.m[0]!, frame.m[1]!, frame.m[2]!)
      frame.decompose(undefined, turned)
      if (gift.id === 'moon' || gift.id === 'gloves') Quaternion.RotationYawPitchRollToRef(gift.yaw + (gift.id === 'moon' ? gift.n * Math.PI / 4 : 0), 0, 0, turned)
      else { if (FACES.includes(gift.id)) turned.multiplyInPlace(BACK); turned.multiplyInPlace(Quaternion.RotationYawPitchRollToRef(0, gift.id === 'hole' ? -0.9 : gift.id === 'dog' ? 0 : gift.pitch, gift.id === 'owl' || gift.id === 'dog' ? 0 : gift.roll, nod)) }
      size.copyFromFloats(grow * (1 + 0.22 * s), grow * (1 - 0.34 * s), grow * (1 + 0.22 * s)); place.copyFromFloats(at[0], at[1] + gift.lift, at[2])
      Matrix.ComposeToRef(size, turned, place, base)
      this.paintOne(gift, base, 0)
    }
    this.scraps()
  }
  /** One part, in the thing's own metres: where, how far round each way, how big. */
  private put(name: Shape, on: Matrix, lit: number, at: Vec3 = [0, 0, 0], [yaw, pitch, roll]: Vec3 = [0, 0, 0], big: number | Vec3 = 1, tone: Rgb = [1, 1, 1]) {
    const k = typeof big === 'number' ? [big, big, big] as Vec3 : big
    Matrix.ComposeToRef(ahead.copyFromFloats(...k), Quaternion.RotationYawPitchRollToRef(yaw, pitch, roll, nod), place.copyFromFloats(...at), part); part.multiplyToRef(on, part)
    this.stage.crowd(name).add(part, ...tone, lit)
  }
  /** Its model, if that has come. */
  private worn(id: SurpriseId): Crowd | null {
    const had = this.skins.get(id)
    if (had) return had
    const worn = this.models.of(id)
    if (!worn) return null
    const crowd = new Crowd(this.scene, this.root, this.paint, 'hat-duck', 2, true, worn); crowd.begin(); this.skins.set(id, crowd)
    return crowd
  }
  begin() { for (const crowd of this.skins.values()) crowd.begin() }
  end() { for (const crowd of this.skins.values()) crowd.end() }
  private paintOne(gift: Gift, on: Matrix, lit: number) {
    const { id } = gift, { stage } = this, { air } = stage.fx, now = stage.now, middle: Vec3 = [on.m[12]!, on.m[13]!, on.m[14]!], skin = SURPRISES[id].body === 'plain' || PARTS.includes(id) ? null : this.worn(id)
    const glow = (at: Vec3, big: number, tone: Rgb, alpha: number) => air.draw('glow', stage.fx.local(at), big, tone, alpha, null, false, 0, 0.5)
    if (id === 'bear') {
      for (let i = 0; i < gift.n; i++) { const { x, y } = cascade(gift.n, i, gift.age); this.put('rubber', on, lit, [x * 1.15, 0.1 + y, 0.13], [0, now * 3 + i, 0], 0.025, RAINBOW[i % 7]!) }
      if (!skin) this.put('hat-bear', on, lit)
    }
    if (skin && id !== 'gloves') { skin.add(on, 1, 1, 1, lit); return }
    switch (id) {
      case 'moon': { this.put('hat-moon', on, lit); const full = (1 + Math.cos(gift.n * Math.PI / 4)) / 2; glow(middle, 0.16 + 0.08 * full, [1, 0.9, 0.6], 0.1 + 0.3 * full); return }
      case 'flowers': this.put('hat-flowers', on, lit, [0, 0, 0], [0, 0, 0], 1 + 0.22 * gift.k); return
      case 'silks': {
        for (let i = 0; i < gift.line.length - 1; i++) {
          const a = gift.line[i]!, b = gift.line[i + 1]!, d = sub(b, a), far = long(d) || 1e-4
          Matrix.ComposeToRef(size.copyFromFloats(1, 1, far), Quaternion.RotationYawPitchRollToRef(Math.atan2(d[0], d[2]), -Math.asin(Math.max(-1, Math.min(1, d[1] / far))), i * 1.1 + Math.sin(now * 2 + i) * 0.12, nod), place.copyFromFloats(...a), part)
          stage.crowd('hat-silk').add(part, ...RAINBOW[i % 7]!, lit)
        }
        return
      }
      // The lid flies up about its hinge; the shoes stay where they are.
      case 'teeth': { const open = gift.k * 0.85, back = 0.045; this.put('lower', on, lit, [0, 0.03, 0], [0, 0, 0], 0.135); this.put('upper', on, lit, [0, 0.03 + back * Math.sin(open), back * (Math.cos(open) - 1)], [0, -open, 0], 0.135); return }
      case 'cloud': { const flash = Math.max(0, gift.squash - 0.1); this.put('hat-cloud', on, lit, [0, 0, 0], [0, 0, 0], 1, gift.squash > 0 ? [0.72, 0.74, 0.9] : [1, 1, 1]); if (flash) glow(middle, 0.3, [1, 0.95, 0.7], flash * 0.5); return }
      case 'dog': this.lead(gift, on, lit); return
      case 'gloves': for (const [name, s] of [['hat-glove', 1], ['hat-glove-left', -1]] as const) {
        // Apart they wave; together, palm to palm, they clap.
        const claps = gift.mode === 'clap' || gift.mode === 'slow', x = s * (0.03 + 0.075 * gift.k), yaw = s * (claps ? -1.25 : -0.25 + 0.1 * Math.sin(now * 2.1)), wave = claps ? 0 : Math.sin(now * 1.7 + s) * 0.08
        if (skin) { this.at(on, [x, 0, 0], [yaw, 0, s * -0.16 + wave], [s, 1, 1]); skin.add(part, 1, 1, 1, lit) } else this.put(name, on, lit, [x, 0, 0], [yaw, 0, s * -0.16 + wave])
      } return
      case 'card': this.put(SUITS[gift.n]!, on, lit, [0, 0, 0], [gift.k * Math.PI * 2, 0, 0]); return
      case 'hole': { const open = gift.k; this.put('hat-hole', on, lit, [0, 0, 0], [0, 0, 0], HOLE * 2 * (0.42 + 0.58 * open)); return }
      case 'star': this.put('hat-star', on, lit, [0, 0, 0], [0, 0, 0], 1 + 0.05 * Math.sin(now * 6)); glow(middle, 0.2 + 0.03 * Math.sin(now * 5), [1, 0.85, 0.35], 0.5); return
      case 'snowball': this.put('hat-snowball', on, lit, [0, 0, 0], [0, 0, 0], gift.k); return
      case 'umbrella': { const k = gift.k; if (k < 0.3) this.put('hat-umbrella', on, lit); else this.put('hat-umbrella-open', on, lit, [0, 0, 0], [0, 0, 0], [k, 1, k]); return }
      case 'pumpkin': this.put('hat-pumpkin-foot', on, lit); this.at(on, [0, 0.004, -0.085], [0, -gift.k * 0.75, 0]); hinge.copyFrom(part); this.put('hat-pumpkin', hinge, lit, [0, 0, 0.085]); glow(middle, 0.12, [1, 0.6, 0.15], 0.25 + 0.2 * gift.k + 0.05 * Math.sin(now * 13)); return
      case 'fireflies': {
        const beat = gift.mode === 'pulse' && gift.t < 3.2 ? 0.5 + 0.5 * Math.sin(gift.t * 7.8) : -1
        for (let i = 0; i < 14; i++) {
          const a = now * (0.5 + 0.09 * i) + i * 2.4, b = now * (0.37 + 0.05 * i) + i * 1.3, r = gift.k * (0.55 + 0.45 * Math.sin(i * 7.1)), at: Vec3 = [middle[0] + Math.sin(a) * r, middle[1] + Math.sin(b) * r * 0.7, middle[2] + Math.cos(a) * r], on = beat < 0 ? Math.max(0, Math.sin(now * 1.9 + i * 1.7)) : beat
          glow(at, 0.035 + 0.02 * on, [0.75, 1, 0.3], 0.2 + 0.8 * on); air.draw('ball', stage.fx.local(at), 0.006, [0.95, 1, 0.6], 1, null, false, 0, 0.1)
        }
        return
      }
      case 'owl': this.put('hat-owl', on, lit); this.put('hat-owl-head', on, lit, [0, 0.068, 0.004], [gift.look, 0, gift.roll]); return
      default: if (id !== 'bear') this.put('hat-' + id as Shape, on, lit)
    }
  }
  private at(on: Matrix, at: Vec3, [yaw, pitch, roll]: Vec3, big: Vec3 = [1, 1, 1]) { Matrix.ComposeToRef(ahead.copyFromFloats(...big), Quaternion.RotationYawPitchRollToRef(yaw, pitch, roll, nod), place.copyFromFloats(...at), part); part.multiplyToRef(on, part) }
  /** From the hand to a collar with nobody in it. It is a stiff lead: it holds itself up. */
  private lead(gift: Gift, on: Matrix, lit: number) {
    this.put('hat-loop', on, lit)
    const { to } = gift
    if (!to) return
    const a: Vec3 = [on.m[12]!, on.m[13]!, on.m[14]!], jump = gift.squash * 0.07, end: Vec3 = [to[0], to[1] + LEAD.high + gift.lift + jump, to[2]], far = long(sub(end, a)), mid: Vec3 = [(a[0] + end[0]) / 2, (a[1] + end[1]) / 2 + Math.max(0, LEAD.length - far) * 0.3 + 0.05, (a[2] + end[2]) / 2]
    const on2 = (k: number): Vec3 => [0, 1, 2].map(i => a[i]! * (1 - k) ** 2 + mid[i]! * 2 * k * (1 - k) + end[i]! * k * k) as Vec3, tip: Vec3 = [end[0] - Math.sin(gift.yaw) * 0.055, end[1] + 0.012, end[2] - Math.cos(gift.yaw) * 0.055]
    for (let i = 0; i < LEAD.nodes; i++) {
      const p = on2(i / LEAD.nodes), q = i === LEAD.nodes - 1 ? tip : on2((i + 1) / LEAD.nodes), d = sub(q, p), l = long(d) || 1e-4
      Matrix.ComposeToRef(size.copyFromFloats(1, 1, l), Quaternion.RotationYawPitchRollToRef(Math.atan2(d[0], d[2]), -Math.asin(Math.max(-1, Math.min(1, d[1] / l))), 0, nod), place.copyFromFloats(...p), part); this.stage.crowd('hat-line').add(part, 1, 1, 1, lit)
    }
    // A neck that leans ahead, and wags from the other end.
    Matrix.ComposeToRef(Vector3.OneReadOnly, Quaternion.RotationYawPitchRollToRef(gift.yaw + gift.roll * 0.5, 0.45 - jump * 6, gift.roll, nod), place.copyFromFloats(...end), part); this.stage.crowd('hat-collar').add(part, 1, 1, 1, lit)
  }
  private bit(shape: Shape, at: Vec3, v: Vec3, size: number, life: number, tone: Rgb = [1, 1, 1], falls = 0) { this.bits.push({ shape, at: [...at], v, born: this.stage.now, life, size, tone, turn: Math.random() * 6, falls }); if (this.bits.length > 40) this.bits.shift() }
  private scraps() {
    const { now } = this.stage, dt = this.passed * this.motion(), eyes = this.round()?.eyes
    for (let i = this.bits.length - 1; i >= 0; i--) {
      const one = this.bits[i]!, age = (now - one.born) / one.life
      if (age >= 1) { this.bits.splice(i, 1); continue }
      one.v[1] -= one.falls * dt; one.at = add(one.at, one.v, dt)
      const big = one.size * Math.min(1, age * 7) * (age > 0.7 ? (1 - age) / 0.3 : 1), yaw = eyes ? Math.atan2(eyes[0] - one.at[0], eyes[2] - one.at[2]) : 0
      Matrix.ComposeToRef(size.setAll(Math.max(1e-3, big)), Quaternion.RotationYawPitchRollToRef(yaw, one.falls ? one.turn + now * 4 : 0, Math.sin(now * 3 + one.turn) * 0.3, nod), place.copyFromFloats(...one.at), part)
      this.stage.crowd(one.shape).add(part, ...one.tone)
    }
  }

  // ----- said, as sparks and sounds -----
  private say(what: Say, at: Vec3, k: number) {
    const { fx, sound } = this.stage, { air } = fx, p = fx.local(at), some = (n: number) => Math.random() * n - n / 2, up = (n: number): Vec3 => [at[0] + some(0.1), at[1] + n, at[2] + some(0.1)]
    switch (what) {
      case 'thud': sound.thud(at, k * 0.7); air.puff(p, [0.85, 0.8, 0.75], 0.05, 0.3); return
      case 'hop': sound.paws(at); air.puff([p[0], p[1] - 0.09, p[2]], [0.9, 0.87, 0.82], 0.035, 0.25); return
      case 'hearts': for (let i = 0; i < 2 + k * 2; i++) this.bit('hat-heart', up(0.12 + i * 0.03), [some(0.25), 0.28 + Math.random() * 0.15, some(0.25)], 0.022 + Math.random() * 0.012, 1.3); sound.ring(at, 880, 0.35); sound.ring(at, 1175, 0.3); return
      case 'chime': sound.ring(at, 392 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16][k]! / 12), 0.8); air.ring(p, [1, 0.92, 0.65], 0.3, 0.4, null, 0.6); return
      case 'full': for (const [i, f] of [523, 659, 784, 1046].entries()) sound.note(at, f, 1.3, 0.13, 'sine', 1, i * 0.09); air.ring(p, [1, 0.95, 0.7], 1.3, 0.9, null, 0.7); air.spray('star', p, 8, [1, 0.93, 0.6], 1.2, 0.02, 0.9, null, { falls: 0, spin: 2 }); return
      case 'sneeze': sound.hiss(at, 0.12, 900, 3000, 0.12); sound.hiss(at, 0.22, 5200, 700, 0.34, 0.16); sound.note(at, 620, 0.12, 0.2, 'triangle', 0.5, 0.16); for (let i = 0; i < 12; i++) this.bit('hat-heart', up(0.09), [some(1.6), 0.5 + Math.random() * 0.8, some(1.6)], 0.011, 1.3, PETALS[i % 5]!, 1.5); return
      case 'silk': sound.hiss(at, 0.13, 1500, 4200, 0.12); sound.note(at, 330 * 2 ** ([0, 2, 4, 7, 9][Math.round(k) % 5]! / 12 + Math.floor(k / 5) * 0.34), 0.16, 0.1, 'sine', 1.06); return
      case 'silk-end': sound.pop(at, 0.3); for (const [i, f] of [523, 659, 784].entries()) sound.note(at, f, 0.25, 0.14, 'triangle', 1, i * 0.08); air.spray('star', p, 8, [1, 0.8, 0.4], 1.6, 0.03, 0.6, [0, 0.8, 0], { spin: 4 }); return
      case 'pfft': sound.hiss(at, 0.5, 2200, 200, 0.3); sound.note(at, 420, 0.45, 0.12, 'sawtooth', 0.3); fx.word('PFFFT!', up(0.18), 0.12); return
      case 'ripple': air.ring(p, [0.55, 0.85, 1], 0.22 + k * 0.2, 1.1, [0, 1, 0], 0.55); return
      case 'quack': for (const [d, f] of [[0, 1], [0.11, 0.9]] as const) { sound.note(at, 410 * f, 0.1, 0.13 + 0.1 * k, 'sawtooth', 0.78, d); sound.note(at, 1180 * f, 0.08, 0.05 + 0.05 * k, 'square', 0.8, d) } return
      case 'squawk': sound.note(at, 520 + k * 420, 0.24 + k * 0.2, 0.2 + k * 0.18, 'sawtooth', 0.42); sound.note(at, 1250 + k * 600, 0.2, 0.09, 'square', 0.5); if (k > 0.55) fx.word('BONK!', up(0.2), 0.13); return
      case 'scream': sound.note(at, 980, 0.9, 0.16, 'sawtooth', 0.42); sound.note(at, 1960, 0.8, 0.05, 'triangle', 0.42); return
      case 'bawk': { const f = 560 + k * 260; sound.note(at, f, 0.09, 0.22, 'sawtooth', 1.25); sound.note(at, f * 1.5, 0.26, 0.2, 'sawtooth', 0.55, 0.1); return }
      case 'clack': sound.note(at, 1700 + Math.random() * 300, 0.025, 0.1, 'square', 0.7); return
      case 'chomp': sound.chomp(at); fx.word('CHOMP!', up(0.16), 0.13); return
      case 'wind': for (let i = 0; i < 4; i++) sound.note(at, 900 + k * 60 + i * 40, 0.03, 0.14, 'square', 0.8, i * 0.055); return
      // Down to whatever is under it, and a small splash there.
      case 'drop': { const fall = Math.max(0.05, at[1] - k); air.spray('streak', p, 1, [0.55, 0.8, 1], 0.01, 0.006, Math.min(0.9, fall / 2.6), [0, -260, 0], { drag: 0, falls: 1, long: 0.02 }); if (Math.random() < 0.3) { air.ring(fx.local([at[0], k + 0.006, at[2]]), [0.7, 0.9, 1], 0.045, 0.3, [0, 1, 0], 0.6); if (Math.random() < 0.25) sound.note([at[0], k, at[2]], 1400 + Math.random() * 1300, 0.03, 0.035, 'sine', 1.5) } return }
      case 'thunder': sound.hiss(at, 1.1, 420, 60, 0.5); sound.note(at, 62, 0.9, 0.34, 'sine', 0.6); sound.hiss(at, 0.5, 300, 70, 0.3, 0.35); return
      case 'woof': for (const d of [0, 0.17]) { sound.note(at, 300, 0.1, 0.3, 'sawtooth', 0.5, d); sound.hiss(at, 0.08, 1500, 300, 0.24, d) } return
      case 'howl': sound.note(at, 330, 0.5, 0.2, 'triangle', 1.7); sound.note(at, 560, 1.1, 0.2, 'triangle', 0.72, 0.45); return
      case 'paw': sound.note(at, 1500, 0.02, 0.03, 'square', 0.6); air.puff([p[0], p[1] + 0.01, p[2]], [0.85, 0.82, 0.78], 0.018, 0.22); return
      case 'tug': for (const [side, one] of this.inHands) if (one.gift.id === 'dog') this.stage.haptic(side, k); return
      case 'pant': for (let i = 0; i < 4; i++) sound.hiss(at, 0.09, i % 2 ? 900 : 1500, 500, 0.06, i * 0.15); return
      case 'scuttle': case 'patter': sound.note(at, 1100 + Math.random() * 500, 0.02, 0.06, 'triangle', 0.7); return
      case 'eek': sound.note(at, 1500, 0.16, 0.16, 'triangle', 1.5); { const a = Math.random() * 6.28; for (let i = 0; i < 5; i++) air.puff([p[0] + Math.sin(a) * i * 0.09, p[1] - 0.05, p[2] + Math.cos(a) * i * 0.09], [0.9, 0.86, 0.8], 0.03, 0.25 + i * 0.07) } return
      case 'peep': sound.note(at, 1900, 0.06, 0.12, 'sine', 1.3); sound.note(at, 2200, 0.08, 0.12, 'sine', 1.2, 0.12); for (const s of [-1, 1]) air.glow([p[0] + s * 0.018, p[1] - 0.03, p[2]], [0.9, 1, 0.5], 0.03, 0.9); return
      case 'nothing': sound.empty(at); return
      case 'clap': sound.hiss(at, 0.05, 3800 + k * 1400, 900, 0.3); return
      case 'slow-clap': sound.hiss(at, 0.07, 2600, 700, 0.34); return
      case 'cheer': for (let i = 0; i < 9; i++) sound.hiss(at, 0.3, 1400 + Math.random() * 1600, 800, 0.09, i * 0.12); sound.note(at, 880, 0.3, 0.1, 'sine', 1.9, 0.15); return
      case 'five': sound.hiss(at, 0.07, 5200, 1100, 0.5); air.ring(p, [1, 0.95, 0.6], 0.5, 0.3, null); air.spray('star', p, 7, [1, 0.9, 0.4], 2, 0.035, 0.5, null, { spin: 5 }); for (const side of ['left', 'right'] as const) this.stage.haptic(side, 0.5); return
      case 'flick': sound.hiss(at, 0.07, 6000, 2400, 0.2); return
      case 'thunk': sound.note(at, 210, 0.1, 0.3, 'triangle', 0.6); for (let i = 0; i < 4; i++) sound.note(at, 260, 0.04, 0.1 - i * 0.02, 'square', 0.9, 0.05 + i * 0.045); return
      case 'tada': for (const [i, f] of [523, 523, 784].entries()) sound.note(at, f, i === 2 ? 0.5 : 0.09, 0.17, 'triangle', 1, i * 0.11); air.spray('star', p, 9, [1, 0.8, 0.35], 1.7, 0.035, 0.7, [0, 0.8, 0], { spin: 4 }); return
      case 'song': sound.note(at, 150, 1.5, 0.2, 'sine', 1.7); sound.note(at, 255, 1.6, 0.18, 'sine', 0.6, 1.4); this.bit('hat-note', up(0.1), [0.05, 0.16, 0], 0.03, 2); return
      case 'spout': sound.hiss(at, 0.5, 900, 4200, 0.3); for (let i = 0; i < 3; i++) air.spray('ball', [p[0], p[1] + 0.07, p[2]], 5, k === 0 ? [0.6, 0.88, 1] : [0.8, 0.95, 1], 1.1 + i * 0.4, 0.011, 0.9, [0, 2.2, 0], { falls: 6, drag: 0.4 }); return
      case 'catch': sound.ring(at, 440 * 2 ** ([0, 2, 4, 5, 7, 9, 11, 12][k] ?? 0) ** (1 / 12), 0.7); return
      case 'fumble': for (let i = 0; i < 7; i++) { sound.note(at, 500 - i * 45, 0.06, 0.16, 'square', 0.6, i * 0.07); this.bit('rubber', up(0.1), [some(1.8), 0.9 + Math.random(), some(1.8)], 0.025, 1.5, RAINBOW[i % 7]!, 5) } return
      case 'gulp': sound.note(at, 420, 0.16, 0.24, 'sine', 0.3); sound.note(at, 130, 0.14, 0.24 * k, 'sine', 1.6, 0.16); return
      case 'pop': sound.pop(at, 0.35); fx.poof(at, [0.75, 0.55, 1], 0.1); return
      case 'trail': air.glow([p[0] + some(0.03), p[1] + some(0.03), p[2] + some(0.03)], [1, 0.8, 0.35], 0.06, 0.55); return
      case 'twinkle': for (const [i, f] of [1046, 1318, 1568, 2093].entries()) sound.note(at, f, 0.5, 0.08, 'sine', 1, i * 0.06); air.spray('star', p, 7, [1, 0.92, 0.5], 1, 0.022, 0.8, null, { falls: 0, spin: 3 }); return
      case 'wish': for (const [i, f] of [523, 659, 784, 1046, 1318, 1568].entries()) sound.ring(at, f, 0.7 - i * 0.05 + 0.001 * f * 0); air.ring(p, [1, 0.9, 0.5], 1.4, 0.8, null); air.spray('star', p, 18, [1, 0.9, 0.45], 2.2, 0.035, 1.3, [0, 0.6, 0], { falls: 1.5, spin: 4 }); return
      case 'burst': sound.hiss(at, 0.2, 2400, 300, 0.5); air.spray('ball', p, 10 + k * 4, [0.95, 0.98, 1], 2.2, 0.02 * k, 0.9, [0, 0.5, 0], { falls: 7 }); air.puff(p, [0.95, 0.98, 1], 0.1 * k, 0.45); return
      case 'snow': air.spray('ball', p, 1, [1, 1, 1], 0.12, 0.0075, 2.6, [0, -0.4, 0], { falls: 0.12, drag: 0.6 }); return
      case 'pat': sound.hiss(at, 0.05, 1500, 400, 0.14 + 0.1 * k); return
      case 'fwip': sound.hiss(at, 0.14, k ? 700 : 2600, k ? 3600 : 600, 0.4); sound.note(at, k ? 180 : 320, 0.1, 0.24, 'triangle', k ? 1.8 : 0.6); return
      case 'bump': sound.note(at, 170 + 60 * k, 0.16, 0.2 + 0.2 * k, 'sine', 0.7); sound.note(at, 510, 0.05, 0.08, 'triangle', 0.8); return
      case 'munch': sound.chomp(at); air.spray('ball', p, 3, [1, 0.6, 0.2], 1, 0.008, 0.5, [0, 0.6, 0]); return
      case 'burp': sound.note(at, 95, 0.5, 0.4, 'sawtooth', 0.75); sound.hiss(at, 0.4, 500, 160, 0.2); air.puff([p[0], p[1] + 0.05, p[2]], [0.7, 0.9, 0.4], 0.06, 0.7); return
      case 'blink': for (const [i, f] of [784, 988, 784, 1175].entries()) sound.note(at, f, 0.3, 0.07, 'sine', 1, i * 0.4); return
      case 'hoo': for (let i = 0; i < (k || 1); i++) { sound.note(at, 430, 0.15, 0.22, 'sine', 0.94, i * 0.34); sound.note(at, 390, 0.26, 0.2, 'sine', 0.86, i * 0.34 + 0.13) } return
      case 'knock': sound.note(at, 260, 0.07, 0.36, 'triangle', 0.6); sound.note(at, 900, 0.03, 0.14, 'square', 0.7); return
      case 'answer': sound.note(at, 150, 0.09, 0.42, 'triangle', 0.6); sound.hiss(at, 0.05, 500, 150, 0.3); return
      case 'beep': { const f = 900 + k * 700; sound.note(at, f, 0.07, 0.13, 'square', 1.1); sound.note(at, f * (k > 0.4 ? 1.5 : 0.75), 0.09, 0.12, 'square', 1, 0.09); return }
      case 'step': sound.note(at, 340 + Math.random() * 60, 0.03, 0.07, 'square', 0.8); return
      case 'proud': for (const [i, f] of [784, 988, 1175, 1568].entries()) sound.note(at, f, 0.1, 0.13, 'square', 1, i * 0.09); this.bit('hat-heart', up(0.2), [0, 0.25, 0], 0.03, 1.6); return
    }
  }

  // ----- as an item in a hand -----
  fire(grip: Grip) {
    const one = this.inHands.get(grip.side), sense = this.sense(0)
    if (!one || !sense) return
    const v = trick(one.gift, one.at, sense)
    this.stage.haptic(grip.side, 0.25)
    if (v) this.toss(grip.side, v)
  }
  special() { return false }
  draw() { /* with the others, in drawAll */ }
  clear() {
    for (const { body, gift } of this.out) this.stage.fx.poof(body.at, rgb(SURPRISES[gift.id].color), 0.1)
    this.out.length = this.bits.length = 0; this.inHands.clear()
  }
  state() { return { pulls: this.pulls, out: this.out.map(({ gift, body }) => ({ id: gift.id, mode: gift.hid ? 'hid' : gift.mode, at: body.at.map(v => Math.round(v * 100) / 100), rest: body.rest >= 1 })), held: [...this.inHands.values()].map(one => one.gift.id) } }
  dispose() { for (const crowd of this.skins.values()) crowd.dispose() }
}
