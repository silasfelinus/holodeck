// The deck of cards to hold (Conductor holodeck/t-205; Silas on 2027-01-01: "I expect to be able
// to hold virtual deck that can be set to pull tarot cards, kind robots resource objects like
// characters, or standard cards"). One hand has the deck and the other draws from it, fans what
// it has, turns it over, and lays it on a table or the floor or throws it. Which card is where is
// one DeckTable, which the tablet's Card decks page works on as well, so that whatever is pressed
// there happens out here too. On the page the cards lie on a felt before the picture.
// Nobody else in the room sees them yet, and no card does anything: it is only ever a card.
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core'
import type { Camera, Scene } from '@babylonjs/core'
import { CARD, GENTLE, Hand, REACH, Shake, Tops, below, dealt, fan, fling, rest, sail, spread } from '../../../packages/toys/cards.ts'
import type { Flying, Lying } from '../../../packages/toys/cards.ts'
import { DeckTable } from '../../../packages/toys/decks.ts'
import type { Deck, Slot } from '../../../packages/toys/decks.ts'
import { SIDES } from '../../../packages/toys/items.ts'
import type { Side } from '../../../packages/toys/items.ts'
import type { Pad } from '../../../packages/toys/springs.ts'
import type { Vec3, World } from '../../../packages/toys/world.ts'
import { cardTableWorld, tablePoint, CARD_TABLE, CARD_TABLE_NINE, CARD_TABLE_PARK } from '../../../packages/toys/card-table.ts'
import type { CardTablePose } from '../../../packages/toys/card-table.ts'
import { CardMesh } from './cardMesh'
import type { Grip, Play, Stage } from './toyStage'

/** A flat place: x right, y up from it, z ahead. A table, the felt of the page, the deck's own bottom. */
type Flat = { at: Vector3; turn: Quaternion }
type Body = {
  slot: Slot; face: number
  goal: 'fan' | 'lie' | 'move' | 'sail' | 'home'
  side: Side
  /** Where it is now, as if its face were up; `over` is how far it is turned over: 0 its face, 1 its back. */
  at: Vector3; turn: Quaternion; over: number; from: number; to: number; turned: number
  /** In a fan: on its way to its own place in the hand. */
  local: Vector3; spin: Quaternion
  /** Lying, or about to. `felt`: on the page's own. */
  lies: Lying | null; felt: boolean
  start: Vector3; startTurn: Quaternion; began: number; lasts: number; high: number
  flies: Flying | null
}
export type CardHand = { side: Side; at: Vector3; turn: Quaternion; way: Vector3; closed: boolean; trigger: boolean; face: boolean; tablet: boolean }
/** What the toy box knows and the cards need. */
export type CardHost = {
  readonly headset: boolean; readonly ar: boolean
  readonly view: { eyes: Vector3; way: Vector3; tall: number; camera: Camera | null } | null
  readonly pointer: { from: Vector3; way: Vector3 } | null
  /** How often the page's button has gone down. */
  readonly clicks: number
  /** The hand that the deck is in, and the one that it would be called to. */
  readonly holder: Side | null; readonly side: Side
}
/** What the tablet's Card decks page can ask of it. */
export type CardControls = {
  readonly table: DeckTable
  /** In which hand it is, or that it lies somewhere, or that it is put away. */
  readonly where: Side | 'lying' | 'away'
  faceUp: boolean
  readonly hasRoomTable?: boolean
  layNine?(): void
  deal(deck: Deck): void; hold(): void; shuffle(): void
}

const TURN = 0.3, UP = Vector3.Up(), ONE = Vector3.One()
const p = Vector3.Zero(), q = Quaternion.Identity(), r = Quaternion.Identity(), size = Vector3.One(), m = new Matrix()
const flatOn = Quaternion.RotationAxis(Vector3.Right(), Math.PI / 2)
const vec = (v: Vector3): Vec3 => [v.x, v.y, v.z]
const ease = (t: number) => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t)
const other = (side: Side): Side => side === 'left' ? 'right' : 'left'
const flat = (): Flat => ({ at: Vector3.Zero(), turn: Quaternion.Identity() })
/** Which way round a flat thing lies, by where its right side points. */
const yawOf = (turn: Quaternion) => { const x = Vector3.Right().applyRotationQuaternionInPlace(turn); return Math.atan2(-x.z, x.x) }

export class ToyDeck implements Play {
  readonly table = new DeckTable()
  faceUp = false
  tablePose: CardTablePose | null = null
  private mesh: CardMesh | null = null
  private bodies: Body[] = []
  private deals = -1
  private readonly tops = new Tops()
  /** The deck itself: where its bottom is, or null while it is nowhere. */
  private pile: Flat | null = null
  private pileSeen = -9
  private lying = false
  private glow = 0
  private readonly pileAt = flat()
  private riffled = -9
  private ticks = 0
  private readonly fans: Record<Side, Flat & { shown: boolean }> = { left: { ...flat(), shown: false }, right: { ...flat(), shown: false } }
  private readonly hands = { left: new Hand(), right: new Hand() }
  private readonly pinched = { left: false, right: false }
  private readonly faced = { left: false, right: false }
  /** What this closed hand has just done, which opening it does not undo. */
  private readonly took: Record<Side, Vector3 | null> = { left: null, right: null }
  private readonly mine = { left: false, right: false }
  private readonly shaken = { left: new Shake(), right: new Shake() }
  private readonly seen: Partial<Record<Side, CardHand>> = {}
  private readonly felt: Flat & { wide: number; long: number; shown: boolean } = { ...flat(), wide: 0.5, long: 0.36, shown: false }
  private chosen: Body | null = null
  private clicked = 0
  private headset = false
  private idle = 0
  drawn = 0; dealtOut = 0; flips = 0; shuffles = 0

  constructor(private readonly stage: Stage, private readonly scene: Scene, private readonly host: CardHost, private readonly still: boolean) { this.table.shuffle() }

  // ----- what others ask -----
  get busy() { return this.bodies.length > 0 }
  get world(): World { const base=this.tops.over(this.stage.world); return this.tablePose ? cardTableWorld(base,this.tablePose) : base }
  get out() { return this.pile !== null || this.bodies.length > 0 }
  get liesAbout() { return this.pile !== null && this.lying }
  private inFan(side: Side) { return this.bodies.filter(body => body.goal === 'fan' && body.side === side) }
  /** Whether this hand has cards in it. */
  holds(side: Side) { return this.bodies.some(body => body.goal === 'fan' && body.side === side) }
  /** Whether closing this hand, or pulling its trigger, would be for the cards. */
  reaches(hand: CardHand) { return !hand.tablet && (this.atPile(hand) || !!this.near(hand) || !!this.aimed(hand)) }
  pinches(hand: CardHand) { return !hand.tablet && (this.atPile(hand) || !!this.near(hand)) }
  /** On the page: whether the pointer is on something of theirs. */
  get pointed() { const { pointer } = this.host; return !this.headset && !!pointer && this.out && (this.holds('left') || this.holds('right') || !!this.under(pointer.from, pointer.way)) }
  get where(): Side | 'lying' | 'away' { return this.host.holder ?? (this.liesAbout ? 'lying' : 'away') }

  deal(deck: Deck) { this.table.deal(deck); this.table.shuffle(); if (this.pile) this.riffle() }
  shuffle() { this.table.shuffle(); this.shuffles++; if (this.pile) this.riffle() }
  /** Every card comes home. */
  gather() {
    const away = this.bodies.filter(body => body.goal !== 'home')
    if (!away.length) return
    this.table.gather(); this.chosen = null
    away.forEach((body, i) => this.goHome(body, i * 0.014))
    this.stage.sound.whoosh(this.pile && vec(this.pile.at), 0.5)
    for (let i = 0; i < Math.min(12, away.length); i++) this.slide(this.pile?.at ?? null, 0.5, 0.16 + i * 0.03)
  }
  /** The hand is needed for something else: what it has goes back. */
  free(side: Side) { for (const body of this.inFan(side)) { this.table.move(body.slot, 'pile'); this.goHome(body) } }

  // ----- sounds -----
  private slide(at: Vector3 | null, loud = 1, after = 0) { this.stage.sound.hiss(at && vec(at), 0.07, 5200, 1500, 0.17 * loud, after) }
  private snap(at: Vector3 | null, loud = 1, after = 0) { this.stage.sound.hiss(at && vec(at), 0.022, 8200, 3600, 0.3 * loud, after); this.stage.sound.note(at && vec(at), 620, 0.03, 0.09 * loud, 'triangle', 0.5, after) }
  private tap(at: Vector3, loud = 1) { this.stage.sound.hiss(vec(at), 0.04, 2600, 500, 0.2 * loud); this.stage.sound.note(vec(at), 170, 0.05, 0.12 * loud, 'sine', 0.6) }
  private riffle() {
    this.riffled = this.stage.now; this.ticks = 0
    const at = this.pile?.at ?? null
    for (let i = 0; i < 18; i++) this.stage.sound.hiss(at && vec(at), 0.018, 6500 - i * 90, 2400, 0.13 + 0.05 * Math.sin(i / 17 * Math.PI), (0.2 + i * 0.026) * (this.still ? 0.4 : 1))
    this.slide(at, 1.2, this.still ? 0.3 : 0.8)
  }

  // ----- the cards themselves -----
  private body(slot: Slot, over = 1): Body {
    const pile = this.pile ?? this.pileAt, top = this.onPile(pile, 0, this.table.left * CARD.thick, 0, 0)
    return { slot, face: this.mesh?.sheet.cell.get(slot.card) ?? 0, goal: 'lie', side: 'left', at: top.at, turn: top.turn, over, from: over, to: over, turned: -9, local: Vector3.Zero(), spin: Quaternion.Identity(), lies: null, felt: false, start: Vector3.Zero(), startTurn: Quaternion.Identity(), began: 0, lasts: 0, high: 0, flies: null }
  }
  /** A card on something flat, this far along it. */
  private onPile({ at, turn }: Flat, x: number, y: number, z: number, yaw: number) {
    const place = new Vector3(x, y, z).applyRotationQuaternionInPlace(turn).addInPlace(at)
    return { at: place, turn: turn.multiply(Quaternion.RotationAxis(UP, yaw)).multiplyInPlace(flatOn) }
  }
  private flip(body: Body, over: number, after = 0) { if (body.to === over) return; body.from = body.over; body.to = over; body.turned = this.stage.now + after }
  private intoFan(body: Body, side: Side, over = 0) {
    const hand = this.fans[side], back = Quaternion.Inverse(hand.turn)
    body.goal = 'fan'; body.side = side; body.lies = body.flies = null; body.felt = false
    body.local = body.at.subtract(hand.at).applyRotationQuaternionInPlace(back); body.spin = back.multiply(body.turn)
    this.flip(body, over, 0.04)
    // To the front of the hand.
    this.bodies.splice(this.bodies.indexOf(body), 1); this.bodies.push(body)
  }
  private goHome(body: Body, after = 0) {
    body.goal = 'home'; body.lies = body.flies = null
    body.start.copyFrom(body.at); body.startTurn.copyFrom(body.turn); body.began = this.stage.now + after; body.lasts = this.still ? 0.12 : 0.34; body.high = 0.12
    this.flip(body, 1, after)
    if (this.chosen === body) this.chosen = null
  }
  private group(felt: boolean, but?: Body): Lying[] { return this.bodies.flatMap(body => body.lies && body.felt === felt && body !== but ? [body.lies] : []) }
  /** Onto a table, the floor or the felt, in a low arc. `over`: 1 with its back up. */
  private moveTo(body: Body, at: Vec3, yaw: number, { over = body.to, felt = false, after = 0, high = -1, spins = false }: { over?: number; felt?: boolean; after?: number; high?: number; spins?: boolean } = {}) {
    const way = Vector3.Distance(body.at, felt ? this.fromFelt(at) : new Vector3(...at))
    body.goal = 'move'; body.flies = null; body.felt = felt; body.lies = null; body.lies = rest(at, yaw, this.group(felt, body))
    body.start.copyFrom(body.at); body.startTurn.copyFrom(body.turn); body.began = this.stage.now + after
    body.lasts = this.still ? 0.12 : Math.min(0.75, 0.2 + way * 0.16); body.high = high >= 0 ? high : Math.min(0.3, 0.02 + way * 0.07)
    body.startTurn.normalize(); body.local.x = spins && !this.still ? 1 : 0
    this.flip(body, over, after)
    if (this.chosen === body) this.chosen = null
  }
  private fromFelt([x, y, z]: Vec3) { return new Vector3(x, y, z).applyRotationQuaternionInPlace(this.felt.turn).addInPlace(this.felt.at) }
  /** Where a card that lies has its place in the world now. */
  private lieAt(body: Body) {
    const { at, yaw } = body.lies!
    return body.felt ? this.onPile(this.felt, at[0], at[1], at[2], yaw) : { at: new Vector3(...at), turn: Quaternion.RotationAxis(UP, yaw).multiplyInPlace(flatOn) }
  }

  /** The top card into this hand. */
  private draw1(side: Side): boolean {
    const slot = this.table.top('hand')
    if (!slot) { this.stage.sound.empty(this.pile && vec(this.pile.at)); return false }
    const body = this.body(slot)
    this.bodies.push(body); this.intoFan(body, side); this.drawn++
    this.slide(body.at); this.snap(body.at, 0.6, 0.12); this.stage.haptic(side, 0.3)
    return true
  }
  /** The top card out to where somebody points. */
  private dealTo(at: Vec3, yaw: number, felt: boolean, up: boolean) {
    const slot = this.table.top('table')
    if (!slot) { this.stage.sound.empty(this.pile && vec(this.pile.at)); return }
    const body = this.body(slot)
    this.bodies.push(body); this.moveTo(body, at, yaw, { over: up ? 0 : 1, felt, spins: true }); this.dealtOut++
    this.slide(body.at, 1.1)
  }
  private play(body: Body, at: Vec3, yaw: number, felt: boolean) { this.table.move(body.slot, 'table'); this.moveTo(body, at, yaw, { felt }); this.slide(body.at); this.dealtOut++ }

  // ----- a trigger, and a shuffle -----
  fire(grip: Grip) {
    // On the page a click is for whatever it is on: step().
    if (!this.headset || !this.pile) return
    const { view } = this.host, up = this.upsideDown !== this.faceUp
    if (!view || this.stage.now - this.riffled < 0.3) return
    this.dealTo(dealt(this.world, vec(this.pile.at), grip.way, view.eyes.y - view.tall), yawOf(this.pile.turn), false, up)
    this.stage.haptic(grip.side, 0.22)
  }
  /** Held with its faces to the sky, it deals them that way. */
  private get upsideDown() { return !!this.pile && Vector3.Up().applyRotationQuaternionInPlace(this.pile.turn).y < -0.25 }
  special() { this.shuffle(); return true }

  // ----- the hands of a headset, before any other toy has them -----
  private tip(hand: CardHand) { return hand.way.scaleToRef(0.05, new Vector3()).addInPlace(hand.at) }
  private atPile(hand: CardHand): boolean {
    const { pile } = this
    if (!pile || this.stage.now - this.pileSeen > 0.25 || this.host.holder === hand.side || !this.table.left) return false
    const at = new Vector3(0, this.table.left * CARD.thick / 2, 0).applyRotationQuaternionInPlace(pile.turn).addInPlace(pile.at)
    return Math.min(Vector3.Distance(at, hand.at), Vector3.Distance(at, this.tip(hand))) < REACH.deck
  }
  /** The card that this hand is at: one that lies there, or one in the other hand's fan. */
  private near(hand: CardHand): Body | null {
    const tip = this.tip(hand)
    let best: Body | null = null, least = REACH.card
    for (const body of this.bodies) {
      if (body.goal === 'home' || (body.goal === 'fan' && (body.side === hand.side || !this.fans[body.side].shown))) continue
      const far = Math.min(Vector3.Distance(body.at, tip), Vector3.Distance(body.at, hand.at)) - (body.lies?.level ?? 0) * 0.001
      if (far < least) { least = far; best = body }
    }
    return best
  }
  /** From a chair: a card that is pointed at. */
  private aimed(hand: CardHand): Body | null {
    if (this.holds(hand.side)) return null
    let best: Body | null = null, least = 0.05
    for (const body of this.bodies) {
      if (body.goal !== 'lie' || body.felt) continue
      const x = body.at.x - hand.at.x, y = body.at.y - hand.at.y, z = body.at.z - hand.at.z, far = Math.hypot(x, y, z), along = x * hand.way.x + y * hand.way.y + z * hand.way.z
      if (far > REACH.far || along <= 0) continue
      const off = Math.sqrt(Math.max(0, far * far - along * along)) / (1 + far * 0.6) - (body.lies?.level ?? 0) * 0.0005
      if (off < least) { least = off; best = body }
    }
    return best
  }
  /** True when this hand's grip and trigger are the cards' now, and no other toy's. `has`: what else is in it. */
  hand(hand: CardHand, v: Vec3, has: string | null): boolean {
    const { side } = hand, { now } = this.stage
    this.seen[side] = hand
    if (hand.tablet) { this.hands[side].forget(hand.closed); this.pinched[side] = hand.trigger; this.mine[side] = false; return this.holds(side) }
    if (has === 'deck' && this.shaken[side].step(v, now) && this.bodies.length) { this.gather(); this.stage.haptic(side, 0.8) }
    const pinch = hand.trigger && !this.pinched[side], face = hand.face && !this.faced[side]
    this.pinched[side] = hand.trigger; this.faced[side] = hand.face
    const { edge, tap } = this.hands[side].step(hand.closed, now)
    if (has) { this.mine[side] = false; return false }
    const full = this.holds(side)
    if (edge === 'close') {
      // A deck that lies there is picked up like any other toy by a hand with nothing in it.
      const pile = this.atPile(hand), near = this.near(hand), whole = pile && this.lying && !full && (!near || Vector3.Distance(near.at, hand.at) > Vector3.Distance(this.pile!.at, hand.at))
      if (whole) { /* the toy box's own grip */ }
      else if (pile && !(this.lying && !full)) { this.draw1(side); this.took[side] = hand.at.clone(); this.mine[side] = true }
      else if (near ?? this.aimed(hand)) { this.pick(near ?? this.aimed(hand)!, side); this.took[side] = hand.at.clone(); this.mine[side] = true }
      else if (full) { this.took[side] = null; this.mine[side] = true }
    } else if (edge === 'open' && this.mine[side]) {
      this.mine[side] = false
      const took = this.took[side]
      if (full && !(took && (tap || Vector3.Distance(took, hand.at) < 0.07))) this.letGo(hand, v)
      return true
    }
    if (pinch) {
      if (this.atPile(hand)) this.draw1(side)
      else {
        const near = this.near(hand)
        if (near) this.turnOver([near], side)
        else if (full) this.turnOver(this.inFan(side), side)
      }
    }
    if (face && full) this.lead(hand)
    return full || this.mine[side]
  }
  private pick(body: Body, side: Side) {
    this.table.move(body.slot, 'hand'); this.intoFan(body, side, 0)
    this.slide(body.at); this.stage.haptic(side, 0.25)
  }
  private turnOver(cards: Body[], side: Side | null) {
    if (!cards.length) return
    const over = cards.at(-1)!.to ? 0 : 1
    cards.forEach((body, i) => { this.flip(body, over, i * 0.02); if (i < 10) this.snap(body.at, cards.length > 1 ? 0.5 : 1, 0.1 + i * 0.02) })
    this.flips++
    if (side) this.stage.haptic(side, 0.35)
  }
  /** The front card goes to where the hand points. */
  private lead(hand: CardHand) {
    const body = this.inFan(hand.side).at(-1), { view } = this.host
    if (!body || !view) return
    this.play(body, dealt(this.world, vec(body.at), vec(hand.way), view.eyes.y - view.tall), yawOf(hand.turn), false)
    this.stage.haptic(hand.side, 0.22)
  }
  /** Out of a hand that opens: back onto the deck, down on a table, or off through the air. */
  private letGo(hand: CardHand, v: Vec3) {
    const cards = this.inFan(hand.side), { view, ar } = this.host
    this.stage.haptic(hand.side, 0.25)
    if (this.atPile(hand)) { for (const body of cards) { this.table.move(body.slot, 'pile'); this.goHome(body) } this.slide(hand.at); return }
    for (const body of cards) this.table.move(body.slot, 'table')
    const fast = Math.hypot(...v), yaw = yawOf(hand.turn)
    if (fast > GENTLE) {
      cards.forEach((body, i) => { const k = 1 - i * 0.05; body.goal = 'sail'; body.flies = fling(vec(body.at), [v[0] * k + i * 0.05, v[1] * k, v[2] * k], yaw); body.lies = null; body.felt = false })
      this.stage.sound.whoosh(vec(hand.at), Math.min(1, fast / 6)); return
    }
    const world = this.world, middle = this.fans[hand.side].at, spots = fan(cards.length), ground = view ? view.eyes.y - view.tall : 0
    let table = below(world, vec(middle))
    // A real table that AR does not know: where a card is laid, there is one.
    if (table === null && ar && middle.y - ground > 0.3) table = this.tops.teach([middle.x, hand.at.y - 0.03, middle.z])
    if (table === null) { cards.forEach(body => { body.goal = 'sail'; body.flies = fling(vec(body.at), [v[0] * 0.5, 0, v[2] * 0.5], yaw); body.flies.spin = 0.6; body.lies = null; body.felt = false }); return }
    // Laid down as they were held.
    cards.forEach((body, i) => { const spot = spots[i]!, c = Math.cos(yaw), s = Math.sin(yaw); this.moveTo(body, [middle.x + spot.x * c + spot.y * s, table!, middle.z - spot.x * s + spot.y * c], yaw + spot.turn, { high: 0.006 }) })
    this.slide(hand.at)
  }

  /** The deck is put down. On a table that AR does not know, there is one from now on. */
  setDown(at: Vec3, v: Vec3) {
    const { view, ar } = this.host
    if (ar && view && Math.hypot(...v) < GENTLE && at[1] - (view.eyes.y - view.tall) > 0.3 && below(this.world, at) === null) this.tops.teach([at[0], at[1] - 0.03, at[2]])
  }
  /** Thrown hard enough, a deck is fifty-two cards. */
  burst(at: Vec3, v: Vec3) {
    const random = (k: number) => (Math.random() - 0.5) * 2 * k
    this.pile ??= this.pileAt
    for (let slot = this.table.top('table'), i = 0; slot; slot = this.table.top('table'), i++) {
      const body = this.body(slot, Math.random() < 0.5 ? 0 : 1)
      body.goal = 'sail'; body.at.copyFromFloats(...at); body.flies = fling([at[0] + random(0.03), at[1] + 0.03 + Math.random() * 0.05, at[2] + random(0.03)], [v[0] * 0.4 + random(1.9), 1.2 + Math.random() * 2.6, v[2] * 0.4 + random(1.9)], Math.random() * 6.3)
      this.bodies.push(body)
      if (i < 14) this.slide(body.at, 1.2, i * 0.018)
    }
    this.pile = null; this.stage.sound.pomf(at)
  }

  // ----- the page -----
  private place(camera: Camera) {
    const down = Math.tan(camera.fov / 2), wide = down * this.scene.getEngine().getAspectRatio(camera), look = camera.absoluteRotation, eye = camera.globalPosition
    const put = (into: Flat, x: number, y: number, z: number, tilt: number) => { into.at.copyFromFloats(x * wide * z, y * down * z, z).applyRotationQuaternionInPlace(look).addInPlace(eye); look.multiplyToRef(Quaternion.RotationYawPitchRollToRef(0, tilt, 0, q), into.turn) }
    const s = this.host.side === 'left' ? -1 : 1, tall = wide < down
    const felt = this.felt; felt.shown = true
    const far = 0.8; felt.wide = Math.min(0.62, 2 * wide * far * (tall ? 0.94 : 0.66)); felt.long = Math.min(0.34, felt.wide * 0.72)
    put(felt, tall ? 0 : -0.06 * s, tall ? -0.1 : -0.2, far, -0.95)
    for (const side of SIDES) { put(this.fans[side], tall ? -0.16 * s : -0.06 * s, tall ? -0.74 : -0.86, 0.52, 0); this.fans[side].shown = true }
    return { put, s, tall }
  }
  /** What is under the pointer: the front card of what lies on top of each other. */
  private under(from: Vector3, way: Vector3): { body?: Body; pile?: true; felt?: Vec3 } | null {
    const hits = (at: Vector3, turn: Quaternion, w: number, h: number) => {
      const back = Quaternion.Inverse(turn), a = from.subtract(at).applyRotationQuaternionInPlace(back), b = way.applyRotationQuaternionToRef(back, new Vector3())
      if (Math.abs(b.z) < 1e-5) return null
      const t = -a.z / b.z, x = a.x + b.x * t, y = a.y + b.y * t
      return t > 0 && Math.abs(x) < w / 2 && Math.abs(y) < h / 2 ? { t, x, y } : null
    }
    const held = this.bodies.filter(body => body.goal === 'fan').reverse().find(body => hits(body.at, body.turn, CARD.w, CARD.h))
    if (held) return { body: held }
    if (this.pile) { const top = this.onPile(this.pile, 0, this.table.left * CARD.thick, 0, 0); if (hits(top.at, top.turn, CARD.w * 1.25, CARD.h * 1.25)) return { pile: true } }
    const lying = this.bodies.filter(body => body.lies && body.goal !== 'fan').sort((a, b) => Number(b.felt) - Number(a.felt) || b.lies!.level - a.lies!.level).find(body => hits(body.at, body.turn, CARD.w, CARD.h))
    if (lying) return { body: lying }
    if (this.felt.shown) { const on = this.onPile(this.felt, 0, 0, 0, 0), hit = hits(on.at, on.turn, this.felt.wide, this.felt.long); if (hit) return { felt: [hit.x, 0, hit.y] } }
    return null
  }
  private click() {
    const { pointer, view, holder } = this.host
    if (!pointer || !view) return
    const hit = this.under(pointer.from, pointer.way), { chosen } = this
    if (hit?.body?.goal === 'fan') {
      if (chosen === hit.body) this.turnOver([hit.body], null)
      else { this.chosen = hit.body; this.snap(null, 0.5) }
      return
    }
    if (hit?.pile) { this.chosen = null; this.draw1(other(holder ?? this.host.side)); return }
    if (hit?.body && !chosen) { this.turnOver([hit.body], null); return }
    const felt = hit?.felt ?? (hit?.body?.felt ? hit.body.lies!.at : null)
    const at: Vec3 = felt ? [felt[0], 0, felt[2]] : dealt(this.world, vec(pointer.from), vec(pointer.way), view.eyes.y - view.tall)
    const yaw = felt ? (Math.random() - 0.5) * 0.14 : Math.atan2(view.way.x, view.way.z)
    if (chosen) this.play(chosen, at, yaw, !!felt)
    else if (holder) this.dealTo(at, yaw, !!felt, this.faceUp)
  }

  // ----- each frame -----
  /** What the tablet has done, done here as well. */
  private sync() {
    const { table } = this
    if (this.deals !== table.deals) {
      const kept = this.mesh?.sheet.cell
      this.deals = table.deals; this.bodies = []; this.chosen = null
      if (!this.mesh) this.mesh = new CardMesh(this.scene, table.deck)
      else if (!table.deck.cards.every(card => kept!.has(card))) this.mesh.deal(table.deck)
    }
    const out = new Map(this.bodies.map(body => [body.slot, body] as const)), side = other(this.host.holder ?? this.host.side)
    let late = 0
    const fresh = (slot: Slot) => { const old = out.get(slot); if (old && old.goal !== 'home') return old; if (old) this.bodies.splice(this.bodies.indexOf(old), 1); const body = this.body(slot); this.bodies.push(body); return body }
    for (const slot of table.slots('hand')) { const body = out.get(slot); if (body?.goal === 'fan') continue; this.intoFan(fresh(slot), side); this.flip(this.bodies.at(-1)!, 0, late++ * 0.01); if (late < 9) this.slide(null, 0.6, late * 0.03) }
    const lay = table.slots('table').filter(slot => { const body = out.get(slot); return !body || body.goal === 'fan' || body.goal === 'home' })
    if (lay.length) this.layOut(table.slots('table').map(fresh))
    for (const slot of table.slots('pile')) { const body = out.get(slot); if (body && body.goal !== 'home') this.goHome(body) }
  }
  /** All in front of their owner, their faces up; those that lay there already among them. */
  private layOut(cards: Body[]) {
    const { view } = this.host, spots = spread(cards.length)
    if (!view) return
    cards.forEach((body, i) => { if (i % 4 === 0 && i < 56) this.slide(null, 0.5, i * 0.014) })
    const table=this.tablePose
    if(table){
      const maxX=Math.max(.001,...spots.map(({x})=>Math.abs(x))), maxZ=Math.max(.001,...spots.map(({z})=>Math.abs(z)))
      const scale=Math.min(1,(CARD_TABLE.playX-.05)/maxX,(CARD_TABLE.playZ-.05)/maxZ)
      cards.forEach((body,i)=>{
        const spot=spots[i]!, [x,z]=cards.length===9 ? CARD_TABLE_NINE[i]! : [spot.x*scale,spot.z*scale]
        this.moveTo(body,tablePoint(table,x,z),table.yaw,{over:0,after:i*.014})
      })
      return
    }
    if (this.felt.shown && !this.headset) {
      const most = Math.max(...spots.map(spot => spot.x), 0.001), deep = Math.max(...spots.map(spot => spot.z), 0.001), kx = Math.min(1, (this.felt.wide / 2 - CARD.w * 0.62) / most), kz = Math.min(1, (this.felt.long / 2 - CARD.h * 0.58) / deep)
      cards.forEach((body, i) => this.moveTo(body, [spots[i]!.x * kx, 0, spots[i]!.z * kz], 0, { over: 0, felt: true, after: i * 0.014 }))
      return
    }
    const yaw = Math.atan2(view.way.x, view.way.z), c = Math.cos(yaw), s = Math.sin(yaw), world = this.world, x = view.eyes.x + s * 0.85, z = view.eyes.z + c * 0.85, ground = view.eyes.y - view.tall, y = world.under(x, z, view.eyes.y - 0.25), at = Number.isFinite(y) ? y : ground
    cards.forEach((body, i) => { const spot = spots[i]!; this.moveTo(body, [x + spot.x * c + spot.z * s, at, z - spot.x * s + spot.z * c], yaw, { over: 0, after: i * 0.014 }) })
  }
  step(seconds: number) {
    const { host, stage } = this, { now } = stage
    if (host.headset !== this.headset) { this.headset = host.headset; this.reset() }
    if (now - this.pileSeen > 0.25) this.pile = null
    if (this.out) this.idle = 0
    else {
      this.felt.shown = false; this.clicked = host.clicks
      // Put away for a while: its sheet of faces is a lot for a headset to keep.
      if (this.mesh && (this.idle += seconds) > 20) { this.dispose(); this.deals = -1 }
      return
    }
    const camera = host.view?.camera
    if (this.headset) {
      this.felt.shown = false
      for (const side of SIDES) {
        const hand = this.seen[side], into = this.fans[side]
        into.shown = !!hand && !hand.tablet
        if (!hand) continue
        // Up out of the fist, leaning away a little, as cards are held.
        into.at.copyFromFloats(0, 0.062, 0.03).applyRotationQuaternionInPlace(hand.turn).addInPlace(hand.at)
        hand.turn.multiplyToRef(Quaternion.RotationYawPitchRollToRef(0, 0.42, 0, q), into.turn)
      }
    } else if (camera) { this.place(camera); if (this.tablePose) this.felt.shown=false }
    this.sync()
    if (!this.headset && host.clicks !== this.clicked) this.click()
    this.clicked = host.clicks
    // What is being shuffled is felt in the hand.
    const t = (now - this.riffled) / (this.still ? 0.4 : 1), tick = Math.floor((t - 0.2) / 0.06)
    if (host.holder && tick > this.ticks && tick <= 9) { this.ticks = tick; stage.haptic(host.holder, 0.16) }
    for (const side of SIDES) this.stepFan(side, seconds)
    const world = this.world
    for (let i = this.bodies.length - 1; i >= 0; i--) {
      const body = this.bodies[i]!
      const turning = (now - body.turned) / (this.still ? 0.08 : TURN)
      if (body.over !== body.to) body.over = turning >= 1 ? body.to : body.from + (body.to - body.from) * ease(turning)
      if (body.goal === 'lie') { if (body.felt) { const { at, turn } = this.lieAt(body); body.at.copyFrom(at); body.turn.copyFrom(turn) } }
      else if (body.goal === 'move') {
        const k = Math.max(0, Math.min(1, (now - body.began) / body.lasts)), e = 1 - (1 - k) ** 2.4, goal = this.lieAt(body)
        Vector3.LerpToRef(body.start, goal.at, e, body.at); body.at.y += Math.sin(Math.PI * Math.min(1, e)) * body.high
        Quaternion.SlerpToRef(body.startTurn, goal.turn, e, body.turn)
        if (body.local.x) Quaternion.RotationAxisToRef(UP, (1 - e) * Math.PI * 2, r).multiplyToRef(body.turn, body.turn)
        if (k >= 1) { body.goal = 'lie'; body.at.copyFrom(goal.at); body.turn.copyFrom(goal.turn); this.tap(body.at, 0.7) }
      } else if (body.goal === 'sail') {
        const flies = body.flies!, lands = sail(flies, seconds, world)
        body.at.copyFromFloats(...flies.at)
        const lean = Math.min(0.5, Math.hypot(flies.v[0], flies.v[2]) * 0.05)
        Quaternion.RotationAxisToRef(UP, flies.yaw, r).multiplyToRef(Quaternion.RotationYawPitchRollToRef(0, Math.PI / 2 - lean, 0, q), body.turn)
        if (lands) { body.lies = rest(flies.at, flies.yaw, this.group(false, body)); body.goal = 'lie'; body.flies = null; const { at, turn } = this.lieAt(body); body.at.copyFrom(at); body.turn.copyFrom(turn); this.tap(body.at) }
        else if (flies.age > 9 || flies.at[1] < (host.view?.eyes.y ?? 0) - 60) { this.table.move(body.slot, 'pile'); this.bodies.splice(i, 1) }
      } else if (body.goal === 'home') {
        const k = Math.max(0, Math.min(1, (now - body.began) / body.lasts)), e = ease(k), { pile } = this
        if (k >= 1 || !pile) { this.bodies.splice(i, 1); continue }
        const top = this.onPile(pile, 0, this.table.left * CARD.thick, 0, 0)
        Vector3.LerpToRef(body.start, top.at, e, body.at); body.at.y += Math.sin(Math.PI * e) * body.high
        Quaternion.SlerpToRef(body.startTurn, top.turn, e, body.turn)
      }
    }
  }
  private stepFan(side: Side, seconds: number) {
    const cards = this.inFan(side), hand = this.fans[side]
    if (!cards.length) return
    const spots = fan(cards.length, this.chosen ? cards.indexOf(this.chosen) : -1), k = this.still ? 1 : 1 - Math.exp(-seconds * 15)
    cards.forEach((body, i) => {
      const spot = spots[i]!
      p.copyFromFloats(spot.x, spot.y + 0.03, -spot.near); Vector3.LerpToRef(body.local, p, k, body.local)
      Quaternion.SlerpToRef(body.spin, Quaternion.RotationYawPitchRollToRef(0, 0, -spot.turn, q), k, body.spin)
      body.local.applyRotationQuaternionToRef(hand.turn, body.at).addInPlace(hand.at); hand.turn.multiplyToRef(body.spin, body.turn)
    })
  }

  /** The deck, in a hand or where it lies. `pad` is only given for what lies about. */
  draw(frame: Matrix, _kick: number, _warm: number, _ready: boolean, tone: number, pad?: Pad | null) {
    const camera = this.host.view?.camera, pile = this.pileAt
    this.lying = pad !== undefined; this.glow = tone; this.pileSeen = this.stage.now
    if (!this.headset && !this.lying && camera) { const { put, s, tall } = this.place(camera); put(pile, (tall ? 0.66 : 0.66) * s, tall ? -0.66 : -0.62, 0.56, -0.8) }
    else {
      frame.decompose(size, pile.turn, pile.at)
      // On top of the thumb, where the glove does not cover it.
      if (!this.lying) pile.at.addInPlace(p.copyFromFloats(0, 0.048, 0.07).applyRotationQuaternionInPlace(pile.turn))
    }
    this.pile = pile
  }
  private show(at: Vector3, turn: Quaternion, over: number, thick: number, face: number, bend = 0, glow = 0) {
    if (over) turn.multiplyToRef(Quaternion.RotationAxisToRef(UP, Math.PI * over, r), q); else q.copyFrom(turn)
    Matrix.ComposeToRef(size.copyFromFloats(CARD.w, CARD.h, thick), q, at, m); this.mesh!.add(m, face, bend, glow)
  }
  /** One block of the deck, lying in it this far off its middle. */
  private block(x: number, y: number, yaw: number, lean: number, thick: number, face: number, bend = 0, glow = 0) {
    const pile = this.pile!, { at } = this.onPile(pile, x, y, 0, 0)
    this.show(at, pile.turn.multiply(Quaternion.RotationYawPitchRoll(yaw, 0, lean)).multiplyInPlace(flatOn), 1, thick, face, bend, glow)
  }
  drawAll() {
    const { mesh, stage } = this
    if (!mesh) return
    mesh.begin()
    if (this.out) {
      const { now } = stage
      if (this.pile && this.table.left) this.drawPile((now - this.riffled) / (this.still ? 0.4 : 1))
      if (this.felt.shown && (this.host.holder || this.bodies.some(body => body.felt))) { const on = this.onPile(this.felt, 0, -0.003, 0, Math.PI / 2); Matrix.ComposeToRef(size.copyFromFloats(this.felt.long, this.felt.wide, 0.004), on.turn, on.at, m); mesh.add(m, mesh.sheet.felt) }
      const wanted = new Set(SIDES.flatMap(side => { const hand = this.seen[side]; return this.headset && hand && !hand.tablet && this.host.holder !== hand.side ? [this.near(hand) ?? this.aimed(hand)] : [] }))
      for (const body of this.bodies) {
        if (body.goal === 'fan' && !this.fans[body.side].shown) continue
        // Turned over where it lies, it comes up for it, and bends.
        const turning = body.over === body.to ? 0 : Math.sin(Math.PI * body.over), bend = this.still ? 0 : turning * 0.32 + (body.goal === 'sail' ? 0.08 : 0) + (body.goal === 'fan' ? 0.07 : 0)
        if (body.goal === 'lie' && turning) { const up = body.felt ? Vector3.Up().applyRotationQuaternionInPlace(this.felt.turn) : UP; p.copyFrom(up).scaleInPlace(turning * 0.045).addInPlace(body.at) } else p.copyFrom(body.at)
        this.show(p, body.turn, body.over, CARD.thick, body.face, bend, wanted.has(body) ? 0.55 : 0)
      }
    }
    mesh.end(this.host.view?.camera?.globalPosition ?? this.host.view?.eyes ?? ONE)
  }
  /** As one block, or in the middle of a shuffle: cut, let fall into each other, and squared up. */
  private drawPile(t: number) {
    const { left } = this.table, thick = left * CARD.thick, glow = this.glow, bottom = this.mesh!.sheet.cell.get(this.table.slots('pile')[0]!.card) ?? 0
    if (t >= 1 || t < 0 || left < 4) { this.block(0, thick / 2, 0, 0, thick, bottom, 0, glow); return }
    const cut = ease(t / 0.2), fall = Math.max(0, Math.min(1, (t - 0.2) / 0.5)), close = ease((t - 0.74) / 0.22), apart = cut * (1 - close), x = CARD.w * 0.54 * apart
    const half = thick / 2 * (1 - fall), done = thick * fall
    // The two halves give their cards away, left and right in turn.
    for (const s of [-1, 1]) if (half > CARD.thick) this.block(s * x, half / 2 + 0.012 * apart + done * 0.4, 0, s * 0.26 * apart, half, bottom)
    if (done > CARD.thick) for (const s of [-1, 1]) this.block(s * CARD.w * 0.06 * (1 - close), done / 2, 0, 0, done, bottom)
    if (fall > 0 && fall < 1) for (let i = 0; i < 8; i++) { const s = i % 2 ? 1 : -1, k = (fall * 9 + i / 8) % 1; this.block(s * x * (1 - k), done + (0.03 - 0.026 * k) * (1 - k * 0.4), 0, s * 0.34 * (1 - k), CARD.thick, bottom, 0.1) }
  }

  // ----- away -----
  rest() {}
  private reset() { this.table.gather(); this.bodies = []; this.chosen = null; this.tops.clear(); this.mine.left = this.mine.right = false; for (const side of SIDES) { delete this.seen[side]; this.hands[side].forget(); this.fans[side].shown = false } }
  /** Another room, or put away: none of it stays behind. */
  clear() { this.reset(); this.pile = null; this.pileSeen = -9; this.felt.shown = false; if (this.mesh) { this.mesh.begin(); this.mesh.end(ONE) } }
  /** A hand that is no longer there. */
  lost(side: Side) { delete this.seen[side]; this.hands[side].forget(); this.fans[side].shown = false }
  dispose() { this.mesh?.dispose(); this.mesh = null }
  state() {
    const lie = this.bodies.filter(body => body.lies), round = (v: number) => Math.round(v * 100) / 100
    const table = this.tablePose, dock=table && tablePoint(table,...CARD_TABLE_PARK)
    const parked = !!(dock && this.lying && this.pile && Vector3.Distance(this.pile.at,new Vector3(...dock))<.045)
    return { tableHeight: table ? round(table.at[1]+CARD_TABLE.height) : null, parked, deck: this.table.deck.id, where: this.where, pile: this.table.left, left: this.inFan('left').length, right: this.inFan('right').length, down: lie.length, up: lie.filter(body => !body.to).length, felt: lie.filter(body => body.felt).length, air: this.bodies.filter(body => body.goal !== 'lie' && body.goal !== 'fan').length,
      drawn: this.drawn, dealt: this.dealtOut, flips: this.flips, shuffles: this.shuffles, tops: this.tops.list.length, shown: this.mesh?.count ?? 0, last: lie.length ? vec(lie.at(-1)!.at).map(round) : null }
  }
}
