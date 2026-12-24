// The items that do something, out of the tablet's Assets tab and into a hand (Conductor
// holodeck/t-158). Whatever it is, it is held, carried, dropped, thrown and picked up the
// same way here; what its trigger does is its own (toyStage.ts). Also the optional horde
// that a weapon can be tried on, and what each weapon's best was. Every visitor has their
// own: nobody else in the room sees them yet.
import { Matrix, Quaternion, TransformNode, Vector3 } from '@babylonjs/core'
import type { Camera, Scene } from '@babylonjs/core'
import { SUPERBALL_LIMIT_CHOICES } from '../../../packages/cube-world/superballs.ts'
import { Grasp, LOOSE, Swing, fall, thrown } from '../../../packages/toys/hold.ts'
import type { Body } from '../../../packages/toys/hold.ts'
import { HORDE } from '../../../packages/toys/horde.ts'
import type { HordeEvent } from '../../../packages/toys/horde.ts'
import { ITEMS, ITEM_ORDER, SIDES, SPECIAL, isItem } from '../../../packages/toys/items.ts'
import type { ItemId, Side } from '../../../packages/toys/items.ts'
import { ToyScores } from '../../../packages/toys/scores.ts'
import type { Vec3, World } from '../../../packages/toys/world.ts'
import type { Shape } from '../../../packages/toys/shapes.ts'
import { ToyBalls } from './toyBalls'
import { Crowd, ToyPaint } from './toyClay'
import { ToyFx, rgb } from './toyFx'
import { ToyHorde } from './toyHorde'
import { ToyPlate } from './toyPlate'
import type { PlateView } from './toyPlate'
import { ToySound } from './toySound'
import type { Grip, Play, Stage } from './toyStage'
import type { ToyAction, ToyView } from './toyTablet'

export type ToyHand = {
  side: Side; at: Vector3; turn: Quaternion; way: Vector3
  /** The grip, the trigger, and A or X. */
  closed: boolean; trigger: boolean; face: boolean
  /** This hand has the tablet: what else it holds waits. */
  tablet: boolean
}
export type ToyScene = {
  eyes: Vector3; way: Vector3; right: Vector3
  /** How high their eyes are over their own floor. */
  tall: number
  /** What there is to bounce off; null where a place has toys of its own. */
  world: World | null
  floor: number
  camera: Camera | null; immersive: boolean
}
/** The page has no hands: what its pointer and keys ask for. */
export type ToyPointer = { from: Vector3; way: Vector3 } | null
type Held = { id: ItemId; shown: boolean; grow: number; cool: number; kick: number; warm: number; charge: number; help: number; frame: Matrix; at: Vector3; turn: Quaternion; way: Vec3 }
type Loose = Body & { id: ItemId; charge: number; turn: Quaternion; axis: Vector3 }
type Store = Pick<Storage, 'getItem' | 'setItem'>
type Kit = { root: TransformNode; paint: ToyPaint; fx: ToyFx; plate: ToyPlate; horde: ToyHorde; plays: Record<ItemId, Play>; balls: ToyBalls }

const KEY = 'holodeck.toys.v1', MOST: Partial<Record<Shape, number>> = { rubber: 48 }, SOON = 0.25
const kick = Quaternion.Identity(), posed = Quaternion.Identity(), size = Vector3.One(), place = Vector3.Zero(), matrix = new Matrix(), lying = Quaternion.RotationYawPitchRoll(0, 0, Math.PI * 0.42)
const vec = (v: Vector3): Vec3 => [v.x, v.y, v.z]

export class ToyBox implements Stage {
  world: World = { trace: () => null, under: () => 0 }
  now = 0
  private side: Side = 'right'
  /** The card that is open on the tablet. */
  private chosen: ItemId = ITEM_ORDER[0]!
  private readonly hands: Record<Side, Held | null> = { left: null, right: null }
  private readonly seen: Partial<Record<Side, ToyHand>> = {}
  private readonly grasps = { left: new Grasp(), right: new Grasp() }
  private readonly swings = { left: new Swing(), right: new Swing() }
  private readonly pressed = { left: false, right: false }
  private readonly loose: Loose[] = []
  private readonly scores: ToyScores
  private readonly crowds = new Map<Shape, Crowd>()
  private kit: Kit | null = null
  readonly sound = new ToySound()
  /** Put on by the headset: a buzz in this hand. */
  buzz: (side: Side, strength: number) => void = () => {}
  private inHeadset = false
  private away = false
  private limit: number
  private last: { id: ItemId; score: number; wave: number; place: number | null; until: number } | null = null
  private scenery: ToyScene | null = null
  private told = ''
  private toldAt = 0
  private turnOf: Side = 'right'
  private shotAt = -9
  pointer: ToyPointer = null
  firing = false

  constructor(private readonly scene: Scene, private readonly canvas: HTMLCanvasElement, private readonly store: Store | undefined, private readonly still: boolean) {
    this.scores = new ToyScores(store)
    const kept = ((): { side?: unknown; limit?: unknown } | null => { try { return JSON.parse(store?.getItem(KEY) ?? 'null') } catch { return null } })()
    if (kept?.side === 'left') this.side = 'left'
    this.limit = SUPERBALL_LIMIT_CHOICES.find(one => one === kept?.limit) ?? 24
  }
  private keep() { try { this.store?.setItem(KEY, JSON.stringify({ side: this.side, limit: this.limit })) } catch { /* kept for this visit */ } }
  /** Everything it takes to show one, made when the first is called up. */
  private open(): Kit {
    if (this.kit) return this.kit
    const { scene } = this, root = new TransformNode('toys', scene), fx = new ToyFx(scene, this.still), balls = new ToyBalls(this)
    balls.balls.setLimit(this.limit)
    return this.kit = { root, paint: new ToyPaint(scene), fx, plate: new ToyPlate(scene), horde: new ToyHorde(this), balls, plays: { superball: balls } }
  }
  // ----- what the items are given -----
  get fx(): ToyFx { return this.open().fx }
  crowd(name: Shape): Crowd {
    let one = this.crowds.get(name)
    if (!one) { const { root, paint } = this.open(); this.crowds.set(name, one = new Crowd(this.scene, root, paint, name, MOST[name] ?? 16)); one.begin() }
    return one
  }
  targets() { return this.kit?.horde.rules.targets() ?? [] }
  hurt(by: ItemId, target: number, power: number, way: Vec3, trick: number, _at: Vec3) {
    const { horde } = this.open(), events = horde.hurt(by, target, power, way, trick)
    for (const side of SIDES) { const held = this.hands[side]; if (held?.id === by) held.charge += events.some(event => event.kind === 'done') ? SPECIAL.kill : SPECIAL.hit }
    this.heard(events)
  }
  haptic(side: Side, strength: number) { this.buzz(side, strength) }

  // ----- the tablet -----
  /** Into a hand, out of nowhere. The same again puts it back there. */
  call(id: ItemId, side: Side = this.side) {
    const { sound } = this
    this.open(); this.chosen = id
    if (this.hands[side]?.id === id) { this.vanish(side); return }
    this.hands[side] = this.fresh(id); this.grasps[side].forget(this.seen[side]?.closed)
    if (!this.inHeadset) sound.poof(null)
  }
  private fresh(id: ItemId, charge = 0.5): Held { return { id, shown: false, grow: 0, cool: SOON, kick: 0, warm: 0, charge, help: 8, frame: new Matrix(), at: Vector3.Zero(), turn: Quaternion.Identity(), way: [0, 0, 1] } }
  private vanish(side: Side) {
    const held = this.hands[side]
    if (!held) return
    if (held.shown) { this.fx.poof(vec(held.at), rgb(ITEMS[held.id].color)); this.sound.away(vec(held.at)) }
    this.hands[side] = null
  }
  private clearAll() {
    for (const side of SIDES) this.vanish(side)
    for (const one of this.loose) this.fx.poof(one.at, rgb(ITEMS[one.id].color))
    this.loose.length = 0; this.stopHorde()
    if (this.kit) for (const id of ITEM_ORDER) this.kit.plays[id].clear()
  }
  private startHorde() {
    const { horde } = this.open(), id = ITEMS[this.chosen].weapon ? this.chosen : null, eyes = this.scenery
    if (!id || !eyes?.world) return
    if (!SIDES.some(side => this.hands[side]?.id === id)) this.call(id)
    horde.weapon = id; this.last = null
    horde.rules.start(Date.now() >>> 0, Math.atan2(eyes.way.x, eyes.way.z))
  }
  private stopHorde() { const { horde } = this.kit ?? {}; if (horde?.rules.on) { horde.scatter(); this.heard(horde.rules.stop()) } }
  private heard(events: readonly HordeEvent[]) {
    for (const event of events) if (event.kind === 'over') {
      const id = this.kit!.horde.weapon, place = event.score > 0 ? this.scores.add(id, event.score, Math.max(1, event.wave)) : null
      this.last = { id, score: event.score, wave: event.wave, place, until: this.now + 9 }
      this.sound.over(place === 1)
    }
  }
  view(): ToyView {
    const rules = this.kit?.horde.rules, item = ITEMS[this.chosen]
    return {
      cards: ITEM_ORDER.map(id => ({ id, name: ITEMS[id].name, color: ITEMS[id].color, chosen: id === this.chosen, hands: SIDES.filter(side => this.hands[side]?.id === id) })),
      name: item.name, line: item.line, special: item.special, side: this.side, headset: this.inHeadset, away: this.away,
      horde: item.weapon ? { on: !!rules?.on, wave: rules?.on ? rules.wave : 0, score: rules?.on ? rules.score : 0 } : null,
      board: this.scores.best(this.chosen).slice(0, 5), who: this.scores.who, fresh: this.last?.id === this.chosen ? this.last.place : null,
      limit: this.chosen === 'superball' ? this.limit : null, out: this.loose.length + SIDES.filter(side => this.hands[side]).length,
    }
  }
  press(action: ToyAction) {
    if (action === 'left' || action === 'right') { this.side = action; this.keep() }
    else if (action === 'away') this.clearAll()
    else if (action === 'horde') { if (this.kit?.horde.rules.on) this.stopHorde(); else this.startHorde() }
    else if (action === 'limit') { const list = SUPERBALL_LIMIT_CHOICES as readonly number[]; this.limit = list[(list.indexOf(this.limit) + 1) % list.length]!; this.kit?.balls.balls.setLimit(this.limit); this.keep() }
    else if (typeof action === 'object') this.scores.letter(action.letter, this.last?.place ? { id: this.last.id, place: this.last.place } : undefined)
    else if (isItem(action)) this.call(action)
  }

  // ----- the hands -----
  /** Whether this hand is full: it then moves nobody and presses nothing. */
  holds(side: string) { return (side === 'left' || side === 'right') && !!this.hands[side]?.shown }
  /** Whether the page's pointer shoots. */
  get armed() { return !this.inHeadset && !this.away && SIDES.some(side => this.hands[side]) }
  /** Whether a horde is on: a game, for whoever asks. */
  /** Whether a trigger has just been an item's: the click that Babylon makes of it is nobody else's. */
  get shot() { return this.now - this.shotAt < 0.7 }
  get inPlay() { return !!this.kit?.horde.rules.on }
  /** What this hand would take hold of if it closed now. */
  reaches(side: string): boolean { const hand = side === 'left' || side === 'right' ? this.seen[side] : undefined; return !!hand && !this.hands[hand.side] && !hand.tablet && !!this.nearest(hand) }
  private nearest(hand: ToyHand): Loose | null {
    let best: Loose | null = null, least = Infinity
    for (const one of this.loose) {
      const x = one.at[0] - hand.at.x, y = one.at[1] - hand.at.y, z = one.at[2] - hand.at.z, far = Math.hypot(x, y, z), along = (x * hand.way.x + y * hand.way.y + z * hand.way.z) / (far || 1)
      const worth = far < LOOSE.reach ? far : far < LOOSE.far && along > 0.975 ? 1 + far + (1 - along) * 40 : Infinity
      if (worth < least) { least = worth; best = one }
    }
    return best
  }
  /** Every tracked frame. */
  headset(hands: readonly ToyHand[]) {
    this.inHeadset = true
    for (const side of SIDES) {
      const hand = hands.find(one => one.side === side)
      if (!hand) { delete this.seen[side]; this.swings[side].clear(); continue }
      this.seen[side] = hand; this.swings[side].add(vec(hand.at), this.now)
      if (this.away || hand.tablet) { this.grasps[side].forget(hand.closed); continue }
      const act = this.grasps[side].step(hand.closed, this.now, !!this.hands[side])
      if (act === 'take') this.take(side, hand)
      else if (act === 'drop') this.drop(side)
    }
  }
  leave() { this.inHeadset = false; for (const side of SIDES) { delete this.seen[side]; this.grasps[side].forget(); this.pressed[side] = false } }
  private take(side: Side, hand: ToyHand) {
    const one = this.nearest(hand)
    if (!one) return
    this.loose.splice(this.loose.indexOf(one), 1)
    this.hands[side] = { ...this.fresh(one.id, one.charge), grow: 0.5, help: 0 }; this.chosen = one.id
    this.fx.poof(one.at, rgb(ITEMS[one.id].color), 0.08); this.sound.thud(vec(hand.at), 0.4); this.haptic(side, 0.6)
  }
  /** Let go of: it flies with the hand. On the page it is tossed a step ahead. */
  private drop(side: Side) {
    const held = this.hands[side]
    if (!held) return
    this.hands[side] = null
    if (!held.shown) return
    const v = this.inHeadset ? this.swings[side].v : [held.way[0] * 2.6, 1.6, held.way[2] * 2.6] as Vec3, body = thrown(vec(held.at), v)
    this.loose.push({ ...body, id: held.id, charge: held.charge, turn: held.turn.clone(), axis: new Vector3(v[2], 0.2, -v[0]).normalize() })
    if (this.loose.length > LOOSE.most) this.fx.poof(this.loose.shift()!.at, [1, 1, 1])
    this.haptic(side, 0.3)
  }
  /** The page's keys. False when it is not for these. */
  key(code: string): boolean {
    if (this.away || this.inHeadset || (code !== 'KeyG' && code !== 'KeyT')) return false
    if (code === 'KeyG') this.dropOrTake(); else this.special()
    return true
  }
  /** Puts down, or takes up again what lies nearest. */
  private dropOrTake() {
    const side = SIDES.find(one => this.hands[one])
    if (side) { this.drop(side); return }
    const { scenery } = this
    if (!scenery || this.away) return
    let best: Loose | null = null, least = 5
    for (const one of this.loose) { const far = Math.hypot(one.at[0] - scenery.eyes.x, one.at[1] - scenery.eyes.y, one.at[2] - scenery.eyes.z); if (far < least) { least = far; best = one } }
    if (!best) return
    this.loose.splice(this.loose.indexOf(best), 1); this.hands[this.side] = { ...this.fresh(best.id, best.charge), grow: 0.4 }; this.chosen = best.id; this.sound.thud(null, 0.4)
  }
  private special(side = SIDES.find(one => this.hands[one])) {
    const held = side && this.hands[side]
    if (!side || !held?.shown) return
    if (held.charge < 1) { this.sound.empty(vec(held.at)); return }
    held.charge = 0; held.kick = 1.6; held.help = Math.min(held.help, 1)
    this.kit!.plays[held.id].special(this.grip(side, held))
  }
  private grip(side: Side, held: Held): Grip { return { side, frame: held.frame, at: held.at, turn: held.turn, way: held.way, carried: this.inHeadset ? this.swings[side].v : [0, 0, 0], kick: held.kick, warm: held.warm } }

  // ----- each frame -----
  update(seconds: number, scenery: ToyScene) {
    const dt = Math.min(0.1, Math.max(0, seconds))
    this.now += dt; this.scenery = scenery
    const { kit } = this, away = !scenery.world
    if (away !== this.away) { this.away = away; if (away) this.leavePlace() }
    if (!kit) return
    const idle = !SIDES.some(side => this.hands[side]) && !this.loose.length && !kit.horde.busy && !this.last && !ITEM_ORDER.some(id => kit.plays[id].busy)
    if (scenery.world) this.world = scenery.world
    kit.fx.stand(scenery.floor)
    kit.fx.begin(dt); this.sound.listen(vec(scenery.eyes), vec(scenery.right))
    for (const crowd of this.crowds.values()) crowd.begin()
    if (idle) this.sound.rest()
    if (!away) {
      this.hold(dt, scenery)
      for (const id of ITEM_ORDER) kit.plays[id].step(dt)
      const { rules } = kit.horde
      if (rules.on) { const events = rules.step(dt, vec(scenery.eyes), scenery.tall, this.world); kit.horde.tell(events); this.heard(events) }
      this.drawLoose(dt, scenery)
      kit.horde.draw(dt)
      for (const id of ITEM_ORDER) kit.plays[id].drawAll()
    }
    this.plate(scenery)
    kit.paint.look(scenery.camera?.globalPosition ?? scenery.eyes)
    for (const crowd of this.crowds.values()) crowd.end()
    kit.fx.end(scenery.camera?.globalPosition ?? scenery.eyes, vec(scenery.way))
    this.tell()
  }
  /** Somewhere with toys of its own: what is held waits until they come out again. */
  private leavePlace() {
    this.stopHorde(); this.kit?.horde.clear()
    if (this.kit) for (const id of ITEM_ORDER) this.kit.plays[id].clear()
    for (const side of SIDES) { const held = this.hands[side]; if (held) { held.shown = false; held.grow = 0 } }
  }
  private hold(dt: number, scenery: ToyScene) {
    const { kit } = this, { camera } = scenery
    for (const side of SIDES) {
      const held = this.hands[side], hand = this.seen[side]
      if (!held) { this.pressed[side] = false; continue }
      const item = ITEMS[held.id], here = this.inHeadset ? !!hand && !hand.tablet : !!camera
      if (!here) { held.shown = false; held.grow = 0; continue }
      const s = side === 'left' ? -1 : 1
      if (this.inHeadset) { held.at.copyFrom(hand!.at); held.turn.copyFrom(hand!.turn); held.way = vec(hand!.way) }
      else {
        const down = Math.tan(camera!.fov / 2), look = camera!.absoluteRotation
        place.copyFromFloats(s * (0.1 + 0.42 * down), -0.12 - 0.4 * down, 0.78).applyRotationQuaternionInPlace(look)
        held.at.copyFrom(camera!.globalPosition).addInPlace(place)
        look.multiplyToRef(Quaternion.RotationYawPitchRollToRef(-s * 0.12, -0.08, -s * 0.05, posed), held.turn)
        held.way = this.aim(held.at)
      }
      if (!held.shown) { held.shown = true; held.cool = SOON; if (this.inHeadset) { this.sound.poof(vec(held.at)); this.haptic(side, 0.7) } kit!.fx.poof(vec(held.at), rgb(item.color), 0.12) }
      held.grow = Math.min(1, held.grow + dt * 5); held.cool -= dt; held.kick = Math.max(0, held.kick - dt * 7); held.warm = Math.max(0, held.warm - dt * 0.4); held.help = Math.max(0, held.help - dt)
      const was = held.charge; held.charge = Math.min(1, held.charge + dt / SPECIAL.waits)
      if (was < 1 && held.charge >= 1) { this.sound.charged(vec(held.at)); this.haptic(side, 0.4) }
      // Pops up too big, and the shot pushes it back and up.
      const grown = held.grow < 1 ? held.grow * (1 + 0.6 * Math.sin(held.grow * Math.PI)) : 1, back = held.kick * held.kick
      Quaternion.RotationYawPitchRollToRef(0, -0.3 * Math.min(1, back), 0, kick)
      held.turn.multiplyToRef(kick, posed); size.setAll(Math.max(0.01, grown))
      place.copyFromFloats(0, 0, -0.045 * back).applyRotationQuaternionInPlace(held.turn).addInPlace(held.at)
      Matrix.ComposeToRef(size, posed, place, held.frame)
      const turn = this.inHeadset ? hand!.trigger : this.firing && (this.turnOf === side || !this.hands[side === 'left' ? 'right' : 'left'])
      if (turn && held.cool <= 0) {
        held.cool = item.every; this.shotAt = this.now; held.kick = Math.max(held.kick, 0.75); held.warm = Math.min(1, held.warm + 0.09); held.help = Math.min(held.help, 2)
        kit!.plays[held.id].fire(this.grip(side, held)); this.turnOf = side === 'left' ? 'right' : 'left'
      }
      const face = this.inHeadset && hand!.face
      if (face && !this.pressed[side]) this.special(side)
      this.pressed[side] = face
      kit!.plays[held.id].draw(held.frame, held.kick, held.warm, held.charge >= 1, 0)
    }
  }
  /** On the page: from the barrel to whatever the pointer is on. */
  private aim(from: Vector3): Vec3 {
    const { pointer, scenery } = this, start = pointer?.from ?? scenery!.eyes, way = pointer?.way ?? scenery!.way
    let far = 40
    const a = vec(start), hit = this.world.trace(a, [a[0] + way.x * 40, a[1] + way.y * 40, a[2] + way.z * 40], 0.02)
    if (hit) far = Math.max(2, hit.at * 40)
    for (const { at, radius } of this.targets()) { const x = at[0] - a[0], y = at[1] - a[1], z = at[2] - a[2], along = x * way.x + y * way.y + z * way.z; if (along > 1 && along < far && x * x + y * y + z * z - along * along < radius * radius * 1.7) far = along }
    const x = start.x + way.x * far - from.x, y = start.y + way.y * far - from.y, z = start.z + way.z * far - from.z, l = Math.hypot(x, y, z) || 1
    return [x / l, y / l, z / l]
  }
  private drawLoose(dt: number, { eyes }: ToyScene) {
    const kit = this.kit!
    for (let i = this.loose.length - 1; i >= 0; i--) {
      const one = this.loose[i]!, far = Math.hypot(one.at[0] - eyes.x, one.at[1] - eyes.y, one.at[2] - eyes.z)
      if (one.at[1] < eyes.y - 120) { this.loose.splice(i, 1); continue }
      if (far > 60) continue
      if (fall(one, dt, this.world)) { this.sound.thud(one.at, one.squash); kit.fx.air.puff(kit.fx.local([one.at[0], one.at[1] - LOOSE.radius, one.at[2]]), [0.8, 0.75, 0.7], 0.07, 0.35) }
      if (one.rest < 1 && one.spin) Quaternion.RotationAxis(one.axis, one.spin * dt * 5).multiplyToRef(one.turn, one.turn)
      else { const yaw = one.turn.toEulerAngles().y; Quaternion.SlerpToRef(one.turn, Quaternion.RotationYawPitchRollToRef(yaw, 0, 0, posed).multiplyInPlace(lying), Math.min(1, dt * 9), one.turn) }
      size.copyFromFloats(1 + 0.25 * one.squash, 1 - 0.4 * one.squash, 1 + 0.25 * one.squash); place.copyFromFloats(one.at[0], one.at[1] - 0.05, one.at[2])
      Matrix.ComposeToRef(size, one.turn, place, matrix)
      const wanted = SIDES.some(side => { const hand = this.seen[side]; return !!hand && !this.hands[side] && !hand.tablet && this.nearest(hand) === one })
      kit.plays[one.id].draw(matrix, 0, 0, false, wanted ? 0.22 + 0.12 * Math.sin(this.now * 8) : 0)
      if (wanted) kit.fx.air.draw('ring', kit.fx.local(one.at), 0.26, [1, 0.85, 0.35], 1, null, false, this.now, 0.3)
    }
  }
  private plate({ camera }: ToyScene) {
    const kit = this.kit!, { rules } = kit.horde, over = this.last && this.now < this.last.until ? this.last : null
    if (this.last && this.now >= this.last.until + 60) this.last = null
    const side = SIDES.find(one => this.hands[one]?.shown && (!rules.on || this.hands[one]!.id === kit.horde.weapon)) ?? SIDES.find(one => this.hands[one]?.shown), held = side ? this.hands[side]! : null
    if (this.away || !camera || (!held && !over && !rules.on)) { kit.plate.show(null, place, null); return }
    const id = held?.id ?? kit.horde.weapon, item = ITEMS[id]
    const view: PlateView = {
      name: item.name, color: item.color, special: held ? { name: item.special.name, charge: held.charge } : null,
      horde: rules.on ? { hearts: rules.hearts, most: HORDE.hearts, wave: rules.wave, score: rules.score, combo: rules.combo } : null,
      over: over && { wave: over.wave, score: over.score, place: over.place, who: this.scores.who },
      help: !rules.on && held && held.help > 0 ? this.inHeadset ? ['Trigger: fire · A or X: ' + item.special.name, 'Close and open your hand: drop or throw'] : ['Click: fire · T: ' + item.special.name, 'G: put it down or take it up'] : null,
    }
    if (!view.horde && !view.over && !view.help && !(held && held.charge < 1)) { kit.plate.show(null, place, null); return }
    if (this.inHeadset && held) {
      // Over the weapon, and a little toward the middle of what they see.
      const eye = camera.globalPosition, ahead = this.scenery!.way, far = Vector3.Distance(eye, held.at)
      place.copyFrom(held.at); place.y += 0.3
      place.x += (eye.x + ahead.x * far - place.x) * 0.4; place.z += (eye.z + ahead.z * far - place.z) * 0.4
      kit.plate.show(view, place, camera, over ? 1 : 0.62)
    }
    else {
      const down = Math.tan(camera.fov / 2), far = this.inHeadset ? 1.4 : 0.9
      place.copyFromFloats(0, this.inHeadset ? -0.2 : -down * far * 0.76, far).applyRotationQuaternionInPlace(camera.absoluteRotation).addInPlace(camera.globalPosition)
      kit.plate.show(view, place, camera, this.inHeadset ? 1.6 : over ? 1.3 * down / 0.42 : down / 0.42)
    }
  }
  /** Where in the picture the one of the horde nearest its middle is, from its top left corner. */
  private spotted(): [number, number] | null {
    const camera = this.scenery?.camera, foes = this.kit!.horde.rules.targets()
    if (this.inHeadset || !camera || !foes.length) return null
    const all = foes.map(foe => { const at = Vector3.TransformCoordinates(new Vector3(...foe.at), camera.getViewMatrix()); return { ahead: at.z * (this.scene.useRightHandedSystem ? -1 : 1), on: Vector3.TransformCoordinates(at, camera.getProjectionMatrix()) } })
    const best = all.filter(one => one.ahead > 0.3).sort((a, b) => Math.abs(a.on.x) - Math.abs(b.on.x))[0]
    return best ? [Math.round(50 + best.on.x * 50) / 100, Math.round(50 - best.on.y * 50) / 100] : null
  }
  /** For whoever looks from outside, as the browser check does. */
  private tell() {
    if (this.now - this.toldAt < 0.2) return
    this.toldAt = this.now
    const rules = this.kit!.horde.rules, name = (side: Side) => this.hands[side] ? this.hands[side]!.id + (this.hands[side]!.shown ? '' : ' waits') : 'none'
    const now = JSON.stringify({ left: name('left'), right: name('right'), loose: this.loose.length, balls: this.kit!.balls.balls.list.length, horde: rules.on ? rules.wave : -1, foes: rules.foes.length, score: rules.score, seen: this.spotted() })
    if (now !== this.told) this.canvas.dataset.toys = this.told = now
  }
  dispose() {
    for (const crowd of this.crowds.values()) crowd.dispose()
    if (this.kit) { this.kit.plate.dispose(); this.kit.fx.dispose(); this.kit.paint.dispose(); this.kit.root.dispose() }
    this.sound.dispose()
  }
}
