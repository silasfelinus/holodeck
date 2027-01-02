// The items that do something, out of the tablet's Assets tab and into a hand (Conductor
// holodeck/t-158). Whatever it is, it is held, carried, dropped, thrown and picked up the
// same way here; what its trigger does is its own (toyStage.ts). Also the optional horde
// that a weapon can be tried on, and what each weapon's best was. Every visitor has their
// own: nobody else in the room sees them yet.
import { canGripItem } from '../../../packages/toys/items.ts'
import { Matrix, Quaternion, TransformNode, Vector3 } from '@babylonjs/core'
import type { Camera, Scene } from '@babylonjs/core'
import { SUPERBALL_LIMIT_CHOICES } from '../../../packages/cube-world/superballs.ts'
import { Contacts, round } from '../../../packages/toys/contact.ts'
import type { End, Solid } from '../../../packages/toys/contact.ts'
import { Grasp, LOOSE, Swing, thrown } from '../../../packages/toys/hold.ts'
import { lie, move, standUp, unprop, wake, wayOf } from '../../../packages/toys/lying.ts'
import type { Lying } from '../../../packages/toys/lying.ts'
import { LONG } from '../../../packages/toys/rods.ts'
import { stuffOf } from '../../../packages/toys/stuff.ts'
import type { BubbleContact } from '../../../packages/toys/bubbleToys.ts'
import { isMagicToy } from '../../../packages/toys/magicProps.ts'
import { JUGGLING, isJuggling, wristTumble, WRIST_ARM } from '../../../packages/toys/jugglingKit.ts'
import { HORDE } from '../../../packages/toys/horde.ts'
import type { HordeEvent } from '../../../packages/toys/horde.ts'
import { ArToyWorld } from '../../../packages/hidden-worlds/ar-toy-world.ts'
import { ToyPlunger } from './toyPlunger'
import { ITEMS, ITEM_ORDER, SHELVES, SIDES, SPECIAL, isItem, shelfOf } from '../../../packages/toys/items.ts'
import type { ItemId, Shelf, Side } from '../../../packages/toys/items.ts'
import type { Row } from '../../../packages/toys/scores.ts'
import { ToyScores, boardsOf } from '../../../packages/toys/scores.ts'
import { SPRING, height, lands, overPad, spring, sprung, steady } from '../../../packages/toys/springs.ts'
import type { Pad } from '../../../packages/toys/springs.ts'
import { fits, quiet } from '../../../packages/toys/song.ts'
import type { PartySong } from '../../../packages/toys/song.ts'
import type { Vec3, World } from '../../../packages/toys/world.ts'
import type { Shape } from '../../../packages/toys/shapes.ts'
import { PartyFx } from './partyFx'
import { PartyBubbles, PartyFloor, PartyPopper } from './partyThings'
import { PartyBrush, PartyPoi, PartySparkler } from './partyWands'
import { BubbleGun, BubbleMachine } from './toyBubblePair'
import { ToyBalls } from './toyBalls'
import { ToyBoomerang } from './toyBoomerang'
import { isPracticeTarget } from '../../../packages/hidden-worlds/practice-targets.ts'
import type { ArPracticeTargets } from './arPracticeTargets.ts'
import { ToyButterfly } from './toyButterfly'
import { ToyCats } from './toyCats'
import { ToyDeck } from './toyDeck'
import { CARD_TABLE_PARK, findCardTable, tablePoint } from '../../../packages/toys/card-table.ts'
import { drawCardTable } from './cardTableProp.ts'
import type { CardControls } from './toyDeck'
import { Crowd, ToyPaint } from './toyClay'
import { ToyFx, rgb } from './toyFx'
import { ToyMagic } from './toyMagic'
import { ToySurprises } from './toySurprises'
import type { Rarity } from '../../../packages/resonance/rarity.ts'
import type { Gift } from '../../../packages/toys/hatLives.ts'
import { SURPRISES } from '../../../packages/toys/hatSurprises.ts'
import { ToyJuggling } from './toyJuggling'
import { ToyHorde } from './toyHorde'
import { ToyLaser } from './toyLaser'
import { ToyPlate, nth } from './toyPlate'
import type { PlateView } from './toyPlate'
import { ToySound } from './toySound'
import { ToySprings } from './toySprings'
import { out } from './toyStage'
import type { Grip, Play, Stage } from './toyStage'
import { toyRow } from './toyTablet'
import type { ToyAction, ToyView } from './toyTablet'
import { readPortableDrawing, type PortableDrawing } from '../../../packages/toys/ribbons.ts'

export type ToyHand = {
  side: Side; at: Vector3; turn: Quaternion; gripTurn?: Quaternion; way: Vector3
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
  /** How fast they go up, whether they stand on something, and what sends them up. */
  rising: number; grounded: boolean; /** `x` and `z`: aside, in metres a second. */ jump(up: number, x: number, z: number): void
  camera: Camera | null; immersive: boolean; ar?: boolean
  /** They are in one of the music worlds: the tab opens on what is for a party. */
  dancing?: boolean
  placeKey?: string
  /** How often they want what is rare. */
  rare?: Rarity
  bubbleNeighbors?(): readonly BubbleContact[]
  /** Whatever else here the toys knock into (docs/toy-contact.md). */
  solids?(): readonly Solid[]
}
/** The page has no hands: what its pointer and keys ask for. */
export type ToyPointer = { from: Vector3; way: Vector3 } | null
type Held = { id: ItemId; /** Which one it is, for something out of the hat. */ gift?: Gift; triggerReady: boolean; shown: boolean; grow: number; cool: number; kick: number; warm: number; charge: number; help: number; frame: Matrix; at: Vector3; turn: Quaternion; way: Vec3; /** As the other toys meet it. */ solid?: Solid }
type Loose = Lying & { id: ItemId; charge: number; turn: Quaternion; axis: Vector3; /** A trampoline that has come to rest, this far open. */ pad: Pad | null; open: number; mega: boolean }
type Store = Pick<Storage, 'getItem' | 'setItem'>
type Kit = { root: TransformNode; paint: ToyPaint; fx: ToyFx; party: PartyFx; plate: ToyPlate; horde: ToyHorde; plays: Record<ItemId, Play>; balls: ToyBalls }

const DRAWING_KEY = 'holodeck.drawing.v1'
const KEY = 'holodeck.toys.v1', MOST: Partial<Record<Shape, number>> = { rubber: 48, 'cat-coat': 20, 'cat-face': 20, disco: 6, square: 128, 'hat-silk': 26, 'hat-heart': 40 }, SOON = 0.25
const kick = Quaternion.Identity(), posed = Quaternion.Identity(), size = Vector3.One(), place = Vector3.Zero(), matrix = new Matrix(), lying = Quaternion.RotationYawPitchRoll(0, 0, Math.PI * 0.42)
const over = Vector3.Zero()
const vec = (v: Vector3): Vec3 => [v.x, v.y, v.z]

export class ToyBox implements Stage {
  onArRayImpact?: (at: Vec3, normal: Vec3) => void
  arRayImpact(at: Vec3, normal: Vec3) {
    if (this.scenery?.ar) this.onArRayImpact?.(at, normal)
  }
  world: World = { trace: () => null, under: () => 0 }
  /** What `world` was made of. */
  private bare: World | null = null
  readonly pads: Pad[] = []
  private readonly homes = new Map<ItemId, Vec3>()
  private stood: Vec3 | null = null
  private fell = 0
  private bouncedAt = -9
  /** From the first bounce until they stand still again: from how high, how high it went, and how many. */
  private flight: { from: number; most: number; peak: number; bounces: number } | null = null
  private pad = 1
  now = 0
  private side: Side = 'right'
  /** The card that is open on the tablet. */
  private chosen: ItemId = ITEM_ORDER[0]!
  /** The shelf somebody opened; until then it goes by where they are. */
  private shelf: Shelf | null = null
  /** What is playing: main.ts puts the engine's own here (toySong.ts). */
  song: PartySong = quiet()
  private turns = 0
  private readonly hands: Record<Side, Held | null> = { left: null, right: null }
  private readonly seen: Partial<Record<Side, ToyHand>> = {}
  private readonly grasps = { left: new Grasp(), right: new Grasp() }
  private readonly wrists = { left: new Swing(), right: new Swing() }
  private readonly swings = { left: new Swing(), right: new Swing() }
  private readonly pressed = { left: false, right: false }
  private readonly loose: Loose[] = []
  private readonly contacts = new Contacts()
  /** Everything that could be knocked this frame, for whoever wants to know what is about. */
  solids: readonly Solid[] = []
  private changes: number | undefined
  /** How many knocks there have been. */
  private knocks = 0
  private readonly scores: ToyScores
  private readonly crowds = new Map<Shape, Crowd>()
  private kit: Kit | null = null
  readonly sound = new ToySound()
  /** Put on by the headset: a buzz in this hand. */
  buzz: (side: Side, strength: number) => void = () => {}
  private inHeadset = false
  private away = false
  private limit: number
  private last: { id: ItemId; score: number; wave: number; place: number | null; until: number; run: string } | null = null
  /** The room's boards, while one is joined that keeps them. */
  private room: { ask(body: object): Promise<unknown>; boards: Record<ItemId, Row[]> | null } | null = null
  private scenery: ToyScene | null = null
  private bubblePlacementBlocked = false
  private savedDrawing: PortableDrawing | null = null
  private drawingNote = ''
  private get boomerang() { return this.kit?.plays.boomerang as ToyBoomerang | undefined }
  private get bubbleMachine() { return this.kit?.plays['bubble-machine'] as BubbleMachine | undefined }
  private told = ''
  private toldAt = 0
  private turnOf: Side = 'right'
  private shotAt = -9
  pointer: ToyPointer = null
  private fires = false
  /** How often the page's button went down: a tap may be over before the next frame looks. */
  private clicks = 0
  get firing() { return this.fires }
  set firing(on: boolean) { if (on && !this.fires) this.clicks++; this.fires = on }

  /** The deck of cards, which the tablet's own page of cards works on too, whether it is out or not. */
  private readonly cards: ToyDeck
  constructor(private readonly scene: Scene, private readonly canvas: HTMLCanvasElement, private readonly store: Store | undefined, private readonly still: boolean, private readonly stowTablet = () => {}) {
    this.scores = new ToyScores(store)
    const box = this
    this.cards = new ToyDeck(this, scene, {
      get headset() { return box.inHeadset }, get ar() { return !!box.scenery?.ar }, get view() { return box.scenery }, get pointer() { return box.pointer }, get clicks() { return box.clicks },
      get holder() { return SIDES.find(side => box.hands[side]?.id === 'deck') ?? null }, get side() { return box.side },
    }, still)
    try { this.savedDrawing = readPortableDrawing(store?.getItem(DRAWING_KEY) ?? null) } catch { /* unavailable local storage */ }
    const kept = ((): { side?: unknown; limit?: unknown } | null => { try { return JSON.parse(store?.getItem(KEY) ?? 'null') } catch { return null } })()
    if (kept?.side === 'left') this.side = 'left'
    this.limit = SUPERBALL_LIMIT_CHOICES.find(one => one === kept?.limit) ?? 24
  }
  private toggleBubbles() {
    const scenery = this.scenery, toys = this.bubbleMachine?.toys
    if (!scenery?.world || !toys) return
    this.bubblePlacementBlocked = false
    if (toys.placed) { toys.toggle(null); return }
    const { eyes, floor, way } = scenery, yaw = Math.atan2(way.x, way.z)
    for (const distance of [1.9, 1.25, 0.8]) {
      const x = eyes.x + Math.sin(yaw) * distance, z = eyes.z + Math.cos(yaw) * distance
      const ground = scenery.world.under(x, z, floor + 0.45)
      if (!Number.isFinite(ground) || Math.abs(ground - floor) > 0.45) continue
      if (scenery.world.trace([eyes.x, floor + 0.32, eyes.z], [x, ground + 0.32, z], 0.21)) continue
      toys.toggle({ at: [x, ground, z], yaw })
      return
    }
    this.bubblePlacementBlocked = true
  }
  private bubbleContacts(): BubbleContact[] {
    const scenery = this.scenery
    if (!scenery) return []
    const { eyes, tall } = scenery
    return [
      { at: vec(eyes), reach: 0.19 },
      { at: [eyes.x, eyes.y - tall * 0.31, eyes.z], reach: 0.26 },
      { at: [eyes.x, eyes.y - tall * 0.68, eyes.z], reach: 0.23 },
      ...(scenery.bubbleNeighbors?.() ?? []),
    ]
  }
  private resetBubbleToys() {
    this.bubblePlacementBlocked = false
    this.bubbleMachine?.clear()
    this.putAwayBubbleGun()
  }
  private putAwayBubbleGun() {
    for (const side of SIDES) if (this.hands[side]?.id === 'bubble-gun') this.vanish(side)
    for (let i = this.loose.length - 1; i >= 0; i--) if (this.loose[i]!.id === 'bubble-gun') this.lift(this.loose[i]!)
  }
  private resetBoomerang() {
    this.boomerang?.clear()
    for (const side of SIDES) if (this.hands[side]?.id === 'boomerang') this.vanish(side)
  }
  private get hat() { return this.kit?.plays['magic-hat'] as ToyMagic | undefined }
  private get surprises() { return this.kit?.plays['hat-surprise'] as ToySurprises | undefined }
  /** Everybody the surprises can see: eyes, hands, other people and hats. On the page the pointer is as good as a hand. */
  private company() {
    const { scenery } = this
    if (!scenery) return null
    const eyes = vec(scenery.eyes), way = vec(scenery.way), hats = this.hat?.mouths ?? [], friends = (scenery.bubbleNeighbors?.() ?? []).map(({ at, reach }) => ({ at: [...at] as Vec3, reach }))
    const hands = SIDES.flatMap(side => { const hand = this.seen[side]; return hand ? [{ at: vec(hand.at), speed: Math.hypot(...this.swings[side].v), empty: !this.hands[side] && !this.cards.holds(side) && !hand.tablet }] : [] })
    if (!this.inHeadset && this.pointer) hands.push({ ...this.poke(), empty: true })
    return { eyes, way, floor: this.floor, hands, friends, hats }
  }
  private poked: { at: Vec3; now: number; speed: number } = { at: [0, 0, 0], now: -1, speed: 0 }
  /** Where the page's pointer is in the room: at whatever it is on, or an arm's length off. */
  private poke() {
    const from = vec(this.pointer!.from), way = vec(this.pointer!.way), on = this.pointed()
    const far = on ? Math.max(0.3, Math.hypot(on.body.at[0] - from[0], on.body.at[1] - from[1], on.body.at[2] - from[2]) - 0.1) : 1.3, at: Vec3 = [from[0] + way[0] * far, from[1] + way[1] * far, from[2] + way[2] * far], { poked } = this
    if (this.now > poked.now) { const gone = Math.hypot(at[0] - poked.at[0], at[1] - poked.at[1], at[2] - poked.at[2]); poked.speed += ((gone > 0.8 ? 0 : gone / (this.now - poked.now)) - poked.speed) * 0.4; poked.at = at; poked.now = this.now }
    return { at, speed: poked.speed }
  }
  /** On the page: the surprise under the pointer, if it is near enough to reach. */
  private pointed() {
    const { pointer } = this
    if (!pointer) return null
    const { from, way } = pointer, found = this.surprises?.nearest(([x, y, z]) => { const a = x - from.x, b = y - from.y, c = z - from.z, along = a * way.x + b * way.y + c * way.z; return along < 0.2 || along > 4.5 ? Infinity : Math.sqrt(Math.max(0, a * a + b * b + c * c - along * along)) })
    return found && found.far < 0.17 ? found.one : null
  }
  /** Out of the hat and into this hand. */
  private receive(side: Side, gift: Gift, help = 6) {
    this.unhand(side); this.hands[side] = { ...this.fresh('hat-surprise'), gift, grow: 0.2, help }; this.chosen = 'magic-hat'
  }
  /** What the tablet's Card decks page does, done in the room as well. */
  get deck(): CardControls {
    const { cards } = this
    return { table: cards.table, get where() { return cards.where }, get hasRoomTable() { return !!cards.tablePose }, layNine: () => { if(cards.tablePose && !cards.table.table.length && cards.table.left >= 9) for (let i=0;i<9;i++) cards.table.top('table') }, get faceUp() { return cards.faceUp }, set faceUp(up) { cards.faceUp = up }, deal: deck => cards.deal(deck), hold: () => this.call('deck'), shuffle: () => cards.shuffle() }
  }
  private cardTableProp: ReturnType<typeof drawCardTable> | null = null
  cardTableState: 'away' | 'placed' | 'blocked' = 'away'
  toggleCardTable() {
    if(this.cardTableProp){ this.removeCardTable();return }
    const place=this.scenery
    const pose=place?.world && !place.ar ? findCardTable(place.world,vec(place.eyes),place.floor,Math.atan2(place.way.x,place.way.z)) : null
    if(!pose){this.cardTableState='blocked';return}
    this.resetDeck()
    this.cards.tablePose=pose
    this.cardTableProp=drawCardTable(this.scene,pose)
    this.cardTableState='placed'
  }
  private removeCardTable() {
    if(this.cardTableProp) {
      this.cardTableProp.dispose();this.cardTableProp=null
      this.cards.tablePose=null
      this.resetDeck()
    }
    this.cardTableState='away'
  }
  /** Another place: the cards that were lying about are back in the deck. */
  private resetDeck(hands = false) {
    if (hands) for (const side of SIDES) if (this.hands[side]?.id === 'deck') this.hands[side] = null
    for (let i = this.loose.length - 1; i >= 0; i--) if (this.loose[i]!.id === 'deck') this.lift(this.loose[i]!)
    this.cards.clear()
  }
  private resetMagic() {
    this.surprises?.clear()
    this.hat?.clear()
    for (const side of SIDES) if (isMagicToy(this.hands[side]?.id ?? '') || this.hands[side]?.gift) {
      this.unhand(side); this.hands[side] = null
    }
    for (let i = this.loose.length-1; i>=0; i--) if(isMagicToy(this.loose[i]!.id)) this.lift(this.loose[i]!)
  }
  private resetJuggling() {
    for (const side of SIDES) if (isJuggling(this.hands[side]?.id ?? '')) {
      this.unhand(side); this.hands[side] = null
    }
    for (let i = this.loose.length - 1; i >= 0; i--) if (isJuggling(this.loose[i]!.id)) this.lift(this.loose[i]!)
  }
  private keep() { try { this.store?.setItem(KEY, JSON.stringify({ side: this.side, limit: this.limit })) } catch { /* kept for this visit */ } }
  /** Everything it takes to show one, made when the first is called up. */
  private open(): Kit {
    if (this.kit) return this.kit
    const { scene } = this, root = new TransformNode('toys', scene), paint = new ToyPaint(scene), fx = new ToyFx(scene, this.still), party = new PartyFx(scene), balls = new ToyBalls(this)
    fx.arPolicy(...this.arPresentation)
    balls.balls.setLimit(this.limit)
    const bubbles = new BubbleMachine(this, this.still, () => this.bubbleContacts())
    return this.kit = { root, paint, fx, party, plate: new ToyPlate(scene), horde: new ToyHorde(this), balls, plays: { deck: this.cards, 'juggling-ball': new ToyJuggling(this, 'juggling-ball'), 'juggling-club': new ToyJuggling(this, 'juggling-club'), 'juggling-torch': new ToyJuggling(this, 'juggling-torch'),
      'magic-hat': new ToyMagic(this, 'magic-hat', () => this.arPresentation[1], () => this.surprises!.next(), (gift, at, v) => this.surprises!.drop(gift, at, v, null)),
      'stage-puffer': new ToyMagic(this, 'stage-puffer', () => this.arPresentation[1]),
      'hat-surprise': new ToySurprises(this, scene, root, paint, this.store, () => this.company(), () => this.arPresentation[1], () => SIDES.flatMap(side => this.hands[side]?.gift ?? []), (side, v) => this.drop(side, v)),
      superball: balls, laser: new ToyLaser(this), cat: new ToyCats(this), trampoline: new ToySprings(this),
      boomerang: new ToyBoomerang(this, this.still), plunger: new ToyPlunger(this, () => {
        const s=this.scenery
        return s?.ar && s.world instanceof ArToyWorld && s.world.floor!==undefined ? {world:s.world,eye:vec(s.eyes),face:vec(s.way)} : undefined
      }), butterfly: new ToyButterfly(this, this.still),
      sparkler: new PartySparkler(this), rainbow: new PartyBrush(this), poi: new PartyPoi(this), confetti: new PartyPopper(this), bubbles: new PartyBubbles(this), dancefloor: new PartyFloor(this), 'bubble-machine': bubbles, 'bubble-gun': new BubbleGun(this, bubbles) } }
  }
  // ----- what the items are given -----
  get fx(): ToyFx { return this.open().fx }
  get party(): PartyFx { return this.open().party }
  note() { return fits(this.song, this.turns++) }
  touches() {
    const hands = SIDES.flatMap(side => { const hand = this.seen[side]; return hand && !hand.tablet && !this.holds(side) ? [{ side, at: vec(hand.at), reach: 0.07, hand: true }] : [] })
    return [...hands, ...ITEM_ORDER.flatMap(id => this.kit?.plays[id].tips?.().map(tip => ({ ...tip, hand: false })) ?? [])]
  }
  get finger() { const { pointer } = this; return this.inHeadset || !pointer || this.firing ? null : { from: vec(pointer.from), way: vec(pointer.way) } }
  get feet(): Vec3 | null { const { scenery } = this; return scenery ? [scenery.eyes.x, scenery.eyes.y - scenery.tall, scenery.eyes.z] : null }
  crowd(name: Shape): Crowd {
    let one = this.crowds.get(name)
    if (!one) { const { root, paint } = this.open(); this.crowds.set(name, one = new Crowd(this.scene, root, paint, name, MOST[name] ?? 16)); one.begin() }
    return one
  }
  private practice?: ArPracticeTargets
  connectPractice(practice: ArPracticeTargets) { this.practice = practice }
  targets() {
    const regular = this.kit?.horde.rules.targets() ?? [], target = this.practice?.rules.current
    return target ? [...regular, target] : regular
  }
  practiceSweep(from: Vec3, to: Vec3, radius: number) {
    const target = this.practice?.sweep(from, to, radius)
    if (target) this.sound.plop(target.at)
  }
  hurt(by: ItemId, target: number, power: number, way: Vec3, trick: number, _at: Vec3) {
    if (isPracticeTarget(target)) {
      const hit = this.practice?.hit(target)
      if (hit) this.sound.plop(hit.at)
      return
    }
    const { horde } = this.open(), events = horde.hurt(by, target, power, way, trick)
    for (const side of SIDES) { const held = this.hands[side]; if (held?.id === by) held.charge += events.some(event => event.kind === 'done') ? SPECIAL.kill : SPECIAL.hit }
    this.heard(events)
  }
  haptic(side: Side, strength: number) { this.buzz(side, strength) }
  home(id: ItemId) { return this.homes.get(id) ?? null }
  get floor() { const { scenery } = this; return scenery ? scenery.eyes.y - scenery.tall : 0 }
  toss(side: Side, speed: number, charged: boolean) {
    const held = this.hands[side]
    if (!held) return
    this.drop(side)
    const one = this.loose.at(-1)
    if (one?.id === held.id) this.loose[this.loose.length - 1] = this.letGo(held, one.at, [held.way[0] * speed, held.way[1] * speed + 1.4, held.way[2] * speed], charged)
  }

  // ----- the tablet -----
  /** Into a hand, out of nowhere. The same again puts it back there. */
  call(id: ItemId, side: Side = this.side) {
    if (id === 'plunger' && !this.scenery?.ar) return
    const { sound } = this
    this.open(); this.chosen = id; this.shelf = ITEMS[id].shelf
    if (id === 'bubble-machine') { this.toggleBubbles(); return }
    if (this.hands[side]?.id === id) { this.vanish(side); if (id === 'deck') this.cards.clear(); return }
    this.cards.free(side)
    // There is one deck: it comes from wherever it was, and the cards that are out stay out.
    if (id === 'deck') {
      for (const other of SIDES) if (this.hands[other]?.id === id) this.hands[other] = null
      for (const one of this.loose.filter(one => one.id === id)) this.lift(one)
      if (!this.cards.table.left) this.cards.gather()
    }
    if (id === 'boomerang' || id === 'plunger') for (const other of SIDES) if (other !== side && this.hands[other]?.id === id) this.vanish(other)
    this.unhand(side)
    this.hands[side] = this.fresh(id); this.grasps[side].forget(this.seen[side]?.closed)
    if (!this.inHeadset) sound.poof(null)
  }
  private fresh(id: ItemId, charge = 0.5): Held { return { id, triggerReady: false, shown: false, grow: 0, cool: SOON, kick: 0, warm: 0, charge, help: 8, frame: new Matrix(), at: Vector3.Zero(), turn: Quaternion.Identity(), way: [0, 0, 1] } }
  /** What was in this hand no longer is: whatever it swung or drew with it ends. */
  private unhand(side: Side) { const held = this.hands[side]; if (held) this.kit?.plays[held.id].rest?.(side) }
  private vanish(side: Side) {
    const held = this.hands[side]
    if (!held) return
    if (held.shown) { this.fx.poof(vec(held.at), rgb(ITEMS[held.id].color)); this.sound.away(vec(held.at)) }
    this.hands[side] = null; this.kit?.plays[held.id].rest?.(side)
  }
  private arPresentation: [number, number] = [1, 1]
  arEffectPolicy(opacity: number, motion: number) { this.arPresentation = [opacity, motion]; this.kit?.fx.arPolicy(opacity, motion) }
  clearArEffects() { (this.kit?.plays['stage-puffer'] as ToyMagic | undefined)?.clear(); this.kit?.fx.clearTransient(); (this.kit?.plays.plunger as ToyPlunger | undefined)?.clearShots() }
  private clearAll() {
    for (const side of SIDES) this.vanish(side)
    for (const one of this.loose) this.fx.poof(one.at, rgb(ITEMS[one.id].color))
    this.loose.length = this.pads.length = 0; this.stopHorde()
    if (this.kit) { for (const id of ITEM_ORDER) this.kit.plays[id].clear(); this.kit.party.clear() }
  }
  /** In a room its boards are the ones that count; the device keeps its own as well. */
  joined(ask: ((body: object) => Promise<unknown>) | null) { this.resetBubbleToys(); this.resetBoomerang(); this.room = ask && { ask, boards: null }; if (ask) void this.ask({ action: 'read' }) }
  private askedAt = 0
  private async ask(body: object) { const { room } = this; this.askedAt = performance.now(); try { const boards = boardsOf(await room?.ask(body)); if (room && boards) room.boards = boards } catch { /* a room without boards, or a score in the same breath: the device's own stand */ } }
  private share() { const { last } = this; if (last && last.score > 0 && this.room?.boards) void this.ask({ action: 'add', item: last.id, run: last.run, row: { who: this.scores.who, score: last.score, wave: Math.max(1, last.wave) } }) }
  private startHorde() {
    const { horde } = this.open(), id = ITEMS[this.shown].weapon ? this.shown : null, eyes = this.scenery
    if (!id || !eyes?.world) return
    if (!SIDES.some(side => this.hands[side]?.id === id)) this.call(id)
    horde.weapon = id; this.last = null
    horde.rules.start(Date.now() >>> 0, Math.atan2(eyes.way.x, eyes.way.z))
  }
  private stopHorde() { const { horde } = this.kit ?? {}; if (horde?.rules.on) { horde.scatter(); this.heard(horde.rules.stop()) } }
  private heard(events: readonly HordeEvent[]) { for (const event of events) if (event.kind === 'over') this.scored(this.kit!.horde.weapon, event.score, event.wave) }
  /** Onto its board, if it is good enough. */
  private scored(id: ItemId, score: number, wave: number) {
    if (!ITEMS[id].board) return
    const place = score > 0 ? this.scores.add(id, score, Math.max(1, wave)) : null
    this.last = { id, score, wave, place, until: this.now + 9, run: crypto.randomUUID() }; this.share()
    this.sound.over(place === 1)
  }
  /** The shelf that is open, and the item on it that the tab tells about. */
  private get opened(): Shelf { return this.shelf ?? (this.scenery?.dancing ? 'party' : 'toys') }
  private get shown(): ItemId {
    const { opened } = this, chosen = this.chosen === 'hat-surprise' ? 'magic-hat' : this.chosen, cards = shelfOf(opened, this.scenery?.ar)
    return cards.includes(chosen) ? chosen : cards[0]!
  }
  view(): ToyView {
    // Somebody else may have been better since.
    if (this.room?.boards && performance.now() - this.askedAt > 20_000) void this.ask({ action: 'read' })
    const rules = this.kit?.horde.rules, { shown, opened } = this, item = ITEMS[shown]
    return {
      shelves: SHELVES.map(({ id, name }) => ({ id, name, open: id === opened })),
      cards: shelfOf(opened, this.scenery?.ar).map(id => ({ id, name: ITEMS[id].name, color: ITEMS[id].color, chosen: id === shown, hands: SIDES.filter(side => this.hands[side]?.id === id) })),
      pairOnSelect: this.scenery?.ar && shown === 'poi',
      brush: shown === 'rainbow' && !this.away ? { color: (this.kit?.plays.rainbow as PartyBrush | undefined)?.color ?? 'Rainbow', erasing: !!(this.kit?.plays.rainbow as PartyBrush | undefined)?.erasing, saved: !!this.savedDrawing, note: this.drawingNote } : undefined,
      name: item.name, line: item.line, special: item.special, side: this.side, headset: this.inHeadset, away: this.away,
      plain: !!item.plain, machine: shown === 'bubble-machine' ? this.bubbleMachine?.toys.placed ? this.bubbleMachine.toys.placed.on ? 'Running' : 'Off' : this.bubblePlacementBlocked ? 'Blocked' : 'Not placed' : null,
      wind: shown === 'bubble-machine' && this.bubbleMachine?.toys.placed
        ? { direction: this.bubbleMachine.toys.direction, strength: this.bubbleMachine.toys.strength } : null,
      horde: item.weapon ? { on: !!rules?.on, wave: rules?.on ? rules.wave : 0, score: rules?.on ? rules.score : 0 } : null,
      board: item.board && { kind: item.board, room: !!this.room?.boards, rows: (this.room?.boards?.[shown] ?? this.scores.best(shown)).slice(0, 5) }, does: item.does, wand: !!item.wand, tap: !!item.tap, tips: item.tips ?? [], who: this.scores.who, fresh: this.latest(),
      limit: shown === 'superball' ? this.limit : null, out: this.loose.length + Number(this.cards.busy) + (this.surprises?.out.length ?? 0) + Number(!!this.bubbleMachine?.busy) + SIDES.filter(side => this.hands[side]).length,
    }
  }
  /** Which row of the board that shows was just made. */
  private latest() { const { last } = this, rows = last && this.room?.boards?.[last.id]; if (!last || last.id !== this.shown) return null; if (!rows) return last.place; const at = rows.findIndex(row => row.score === last.score && row.who === this.scores.who); return at < 0 ? null : at + 1 }
  /** For a juggling card the index trigger inspects; it never drops or replaces a held prop. */
  inspect(action: ToyAction): boolean {
    if (typeof action !== 'string' || !isJuggling(action)) return false
    this.chosen = action; this.shelf = ITEMS[action].shelf
    return true
  }
  gripItem(action: ToyAction) { return !this.away && canGripItem(action, !!this.scenery?.ar) }
  grab(action: ToyAction, side: Side) {
    // A squeeze on a card must never replace the toy or card already in that hand.
    if (!this.inHeadset || this.away || !canGripItem(action, !!this.scenery?.ar) || this.hands[side] || this.cards.holds(side)) return
    this.call(action, side)
    this.grasps[side].forget(true)
    if (isJuggling(action)) this.hands[side]!.grow = 1
  }
  press(action: ToyAction) {
    if (action === 'left' || action === 'right') { this.side = action; this.keep() }
    else if (action === 'toys' || action === 'party') this.shelf = action
    else if (action === 'wind-direction') { if (this.shown === 'bubble-machine') this.bubbleMachine?.toys.turnWind() }
    else if (action === 'wind-strength') { if (this.shown === 'bubble-machine') this.bubbleMachine?.toys.changeWindStrength() }
    else if (action === 'brush-color' || action === 'brush-erase' || action === 'brush-clear' || action === 'brush-save' || action === 'brush-open') {
      if (this.shown !== 'rainbow' || this.away) return
      const brush = this.kit?.plays.rainbow as PartyBrush | undefined
      this.drawingNote = ''
      if (action === 'brush-save') this.saveSketch()
      else if (action === 'brush-open') this.openSketch()
      else if (action === 'brush-clear') brush?.clearArt()
      else if (action === 'brush-erase') brush?.toggleErase()
      else brush?.nextColor()
    }
    else if (action === 'away') this.clearAll()
    else if (action === 'horde') { if (this.kit?.horde.rules.on) this.stopHorde(); else this.startHorde() }
    else if (action === 'limit') { const list = SUPERBALL_LIMIT_CHOICES as readonly number[]; this.limit = list[(list.indexOf(this.limit) + 1) % list.length]!; this.kit?.balls.balls.setLimit(this.limit); this.keep() }
    else if (typeof action === 'object') { this.scores.letter(action.letter, this.last?.place ? { id: this.last.id, place: this.last.place } : undefined); this.share() }
    else if (isItem(action)) {
      if (this.scenery?.ar && action === 'bubble-gun') return
      if (this.scenery?.ar && action === 'poi') {
        for (const side of SIDES) if (this.hands[side]?.id !== 'poi') this.call('poi', side)
        this.chosen = 'poi'
        this.stowTablet()
      } else this.call(action)
    }
  }

  private saveSketch() {
    const party = this.kit?.party
    const drawing = party?.paint.saveDrawing(party.now)
    if (!drawing) { this.drawingNote = 'Nothing portable to save yet.'; return }
    if (!this.store) { this.drawingNote = 'Saving is unavailable on this device.'; return }
    try {
      this.store.setItem(DRAWING_KEY, JSON.stringify(drawing))
      this.savedDrawing = drawing
      this.drawingNote = 'Drawing saved on this device.'
    } catch { this.drawingNote = 'Could not save on this device.' }
  }
  private openSketch() {
    const party = this.kit?.party, view = this.scenery, sketch = this.savedDrawing
    if (!party || !view || !sketch) return
    if (party.paint.visible(party.now)) { this.drawingNote = 'Clear the current drawing first.'; return }
    const forward = Math.hypot(view.way.x, view.way.z)
    if (!Number.isFinite(forward) || forward < .05) { this.drawingNote = 'Look forward to open the drawing.'; return }
    const centre: Vec3 = [view.eyes.x + view.way.x / forward * 2, view.eyes.y, view.eyes.z + view.way.z / forward * 2]
    if (party.paint.openDrawing(sketch, centre, party.now)) { (this.kit?.plays.rainbow as PartyBrush | undefined)?.clear(); this.drawingNote = 'Drawing opened ahead of you.' }
    else this.drawingNote = 'Could not open the drawing here.'
  }

  // ----- the hands -----
  /** Whether this hand is full: it then moves nobody and presses nothing. */
  holds(side: string) { return (side === 'left' || side === 'right') && (!!this.hands[side]?.shown || this.cards.holds(side)) }
  /** The items in hands, for the light they leave behind when they are swung (motion.ts). */
  get carried(): { id: string; at: Vec3 }[] { return SIDES.flatMap(side => { const held = this.hands[side]; return held?.shown ? [{ id: side + '-' + held.id, at: vec(held.at) }] : [] }) }
  /** Whether the page's pointer shoots. */
  get armed() { return !this.inHeadset && !this.away && (SIDES.some(side => this.hands[side]) || this.cards.pointed) }
  /** Whether the page's pointer is what somebody waves: dragging it then draws, and does not look round. */
  get waves() { return this.armed && SIDES.some(side => this.hands[side] && ITEMS[this.hands[side]!.id].wand) }
  /** Whether a horde is on: a game, for whoever asks. */
  /** Whether a trigger has just been an item's: the click that Babylon makes of it is nobody else's. */
  get shot() { return this.now - this.shotAt < 0.7 }
  get inPlay() { return !!this.kit?.horde.rules.on }
  /** What this hand would take hold of if it closed now. */
  reaches(side: string): boolean { const hand = side === 'left' || side === 'right' ? this.seen[side] : undefined; return !!hand && !this.hands[hand.side] && !hand.tablet && (!!this.nearest(hand) || !!this.hat?.reached(hand.at) || !!this.nearestGift(hand) || this.cards.reaches(hand)) }
  /** Whether this empty hand's trigger would be for a card, and for nothing behind it. */
  pinches(side: string): boolean { const hand = side === 'left' || side === 'right' ? this.seen[side] : undefined; return !!hand && !this.away && !this.hands[hand.side] && this.cards.pinches(hand) }
  private nearest(hand: ToyHand): Loose | null {
    let best: Loose | null = null, least = Infinity
    for (const one of this.loose) {
      const id = one.id, up = wayOf(one)
      const grip = isJuggling(id) && LONG[id] && up ? one.at.map((x, i) => x - up[i]! * JUGGLING[id].gripToCenter[1]) as Vec3 : one.at
      const worth = this.worth(hand, grip, one.pad ? one.id === 'trampoline' ? SPRING.wide * 0.6 : 0.15 : 0, isJuggling(one.id))
      if (worth < least) { least = worth; best = one }
    }
    return best && this.nearestGift(hand, least) ? null : best
  }
  /** How good a thing there is to take: what is within reach before what is only pointed at. */
  private worth(hand: ToyHand, at: Vec3, more = 0, local = false) {
    const x = at[0] - hand.at.x, y = at[1] - hand.at.y, z = at[2] - hand.at.z, far = Math.hypot(x, y, z), along = (x * hand.way.x + y * hand.way.y + z * hand.way.z) / (far || 1)
    return far < (local ? 0.17 : LOOSE.reach) + more ? far : !local && far < LOOSE.far && along > 0.975 ? 1 + far + (1 - along) * 40 : Infinity
  }
  /** The same among what came out of a hat, if it is nearer than this. */
  private nearestGift(hand: ToyHand, than = Infinity) { const found = this.surprises?.nearest(at => this.worth(hand, at)); return found && found.far < than ? found.one : null }
  /** Which surprise a hand, or the page's pointer, would take now. */
  private offered() {
    if (!this.surprises?.out.length) return null
    if (!this.inHeadset) return SIDES.every(side => this.hands[side]) ? null : this.pointed()
    for (const side of SIDES) { const hand = this.seen[side], found = hand && !this.hands[side] && !this.cards.holds(side) && !hand.tablet && !this.nearest(hand) ? this.nearestGift(hand) : null; if (found) return found }
    return null
  }
  /** Every tracked frame. */
  headset(hands: readonly ToyHand[]) {
    this.inHeadset = true
    for (const side of SIDES) {
      const hand = hands.find(one => one.side === side)
      if (!hand) { this.hat?.cancelGrasp(side); if ((this.hands[side]?.id === 'boomerang' || isJuggling(this.hands[side]?.id ?? ''))) this.vanish(side); delete this.seen[side]; this.swings[side].clear(); this.wrists[side].clear(); this.cards.lost(side); continue }
      this.seen[side] = hand; this.swings[side].add(vec(hand.at), this.now)
      const turn = hand.gripTurn ?? hand.turn
      const up = over.copyFromFloats(0, 1, 0).applyRotationQuaternionInPlace(turn)
      this.wrists[side].add(vec(place.copyFrom(up).scaleInPlace(WRIST_ARM).addInPlace(hand.at)), this.now)
      if (!hand.closed || this.away || hand.tablet || this.hands[side]) this.hat?.cancelGrasp(side)
      if (!this.away && this.cards.hand(hand, this.swings[side].v, this.hands[side]?.id ?? null)) { this.hat?.cancelGrasp(side); this.grasps[side].forget(hand.closed); continue }
      if (this.away || hand.tablet) { this.grasps[side].forget(hand.closed); continue }
      const act = this.grasps[side].step(hand.closed, this.now, !!this.hands[side])
      if (act === 'take') this.take(side, hand)
      else if (act === 'drop') {
        const held = this.hands[side]
        if (held && isJuggling(held.id)) {
          held.turn.copyFrom(turn); held.at.copyFrom(hand.at)
          this.drop(side, undefined, wristTumble(vec(up), this.swings[side].v, this.wrists[side].v))
        } else this.drop(side)
      }
      if (hand.closed && !this.hands[side]) {
        const gift = this.hat?.withdraw(side, hand.at)
        if (gift) { this.receive(side, gift); this.grasps[side].forget(true); this.haptic(side, 0.5) }
      }
    }
  }
  leave(keepProps = false) { this.resetDeck(true); this.resetMagic(); this.resetJuggling(); for (const side of SIDES) if (this.hands[side]?.id === 'plunger') this.vanish(side); if (!keepProps) { this.resetBubbleToys(); this.resetBoomerang() } this.inHeadset = false; for (const side of SIDES) { delete this.seen[side]; this.grasps[side].forget(); this.swings[side].clear(); this.wrists[side].clear(); this.pressed[side] = false; this.unhand(side) } }
  private take(side: Side, hand: ToyHand) {
    if (this.hat?.grasp(side, hand.at)) return
    const one = this.nearest(hand), other = one ? null : this.nearestGift(hand)
    if (other) { const { at } = other.body; if (other.body.rest < 1) this.surprises!.caught = true; this.receive(side, this.surprises!.take(other, vec(hand.at)), 2); this.sound.thud([...at], 0.25); this.haptic(side, 0.6); return }
    if (!one) return
    if (one.rest < 1 && this.surprises) this.surprises.caught = true
    this.lift(one)
    const circus = isJuggling(one.id)
    if (circus) this.grasps[side].forget(true)
    this.hands[side] = { ...this.fresh(one.id, one.charge), grow: circus ? 1 : 0.5, help: 0 }; this.chosen = one.id
    this.fx.poof(one.at, rgb(ITEMS[one.id].color), 0.08); this.sound.thud(vec(hand.at), 0.4); this.haptic(side, 0.6)
  }
  /** Off the floor; a trampoline folds up as it goes. */
  private lift(one: Loose) { this.loose.splice(this.loose.indexOf(one), 1); const pad = one.pad ? this.pads.indexOf(one.pad) : -1; if (pad >= 0) this.pads.splice(pad, 1); unprop(this.loose.filter(other => !other.pad), one) }
  /** Let go of: it flies with the hand. On the page it is tossed a step ahead. */
  private drop(side: Side, thrownAt?: Vec3, turning?: Vec3) {
    const held = this.hands[side]
    if (!held) return
    if (held.gift) {
      this.unhand(side); this.hands[side] = null
      const { grip } = SURPRISES[held.gift.id]
      if (held.shown) this.surprises!.drop(held.gift, out([...grip], held.frame), thrownAt ?? (this.inHeadset ? this.swings[side].v : [held.way[0] * 1.5, 0.9, held.way[2] * 1.5]), held.turn)
      this.haptic(side, 0.3)
      return
    }
    if (held.id === 'plunger') { this.vanish(side); return }
    if (held.id === 'boomerang') {
      if (held.shown) this.boomerang?.fire(this.grip(side, held))
      return
    }
    this.unhand(side); this.hands[side] = null
    if (!held.shown) return
    const v = this.inHeadset ? this.swings[side].v : [held.way[0] * 2.6, 1.6, held.way[2] * 2.6] as Vec3
    const offset = isJuggling(held.id) ? JUGGLING[held.id].gripToCenter : null
    const at = offset
      ? place.copyFromFloats(offset[0], offset[1], offset[2]).applyRotationQuaternionInPlace(held.turn).addInPlace(held.at)
      : held.at
    const park=held.id==='deck' && !this.inHeadset ? this.cards.tablePose : null
    const drop = park ? tablePoint(park,...CARD_TABLE_PARK) : vec(at)
    if(park){drop[1]+=.012;held.turn.copyFrom(Quaternion.RotationAxis(Vector3.Up(),park.yaw))}
    if (held.id === 'deck') this.cards.setDown(drop, park ? [0,0,0] : v)
    const one = this.letGo(held, drop, park ? [0,0,0] : v, false, turning)
    if (turning && held.id === 'juggling-ball') one.spin = Math.hypot(...turning) / 5
    this.loose.push(one)
    // Set down on its foot, and not dropped: a club stands.
    const way = wayOf(one), form = LONG[held.id]
    if (way && form && this.inHeadset && way[1] > 0.88 && Math.hypot(...v) < 0.7) {
      const foot = one.at[1] + form.foot - form.thin, ground = this.world.under(one.at[0], one.at[2], foot + 0.06)
      if (foot - ground < 0.16) { standUp(one, ground); this.sound.thud(one.at, 0.2) }
    }
    if (this.loose.length > LOOSE.most) { const old = this.loose[0]!; this.fx.poof(old.at, [1, 1, 1]); this.lift(old) }
    this.haptic(side, 0.3)
  }
  /** On its way out of a hand, turning as it goes. */
  private letGo(held: Held, at: Vec3, v: Vec3, mega = false, turning?: Vec3): Loose {
    const axis = (turning ? new Vector3(...turning) : new Vector3(v[2], 0.2, -v[0])).normalize(), spin = turning ? Math.hypot(...turning) : Math.hypot(...v) < 0.7 ? 0 : thrown(at, v).spin * 5, up = vec(over.copyFromFloats(0, 1, 0).applyRotationQuaternionInPlace(held.turn))
    return Object.assign(lie(held.id, at, v, isJuggling(held.id) ? JUGGLING[held.id].radius : held.id === 'deck' ? 0.012 : LOOSE.radius, up, [axis.x * spin, axis.y * spin, axis.z * spin]), { id: held.id, axis, charge: mega ? 0 : held.charge, turn: held.turn.clone(), pad: null, open: 0, mega })
  }
  /** The page's keys. False when it is not for these. */
  key(code: string): boolean {
    if (this.away || this.inHeadset || (code !== 'KeyG' && code !== 'KeyT')) return false
    if (code === 'KeyG') this.dropOrTake(); else this.special()
    return true
  }
  /** Puts down, or takes up again what lies nearest. */
  private dropOrTake() {
    const free = [this.side, ...SIDES].find(one => !this.hands[one] && !this.cards.holds(one)), on = free && !this.away ? this.pointed() : null
    if (free && on) { if (on.body.rest < 1) this.surprises!.caught = true; this.receive(free, this.surprises!.take(on, [...on.body.at])); this.sound.thud(null, 0.3); return }
    const side = SIDES.find(one => this.hands[one]?.gift) ?? SIDES.find(one => this.hands[one])
    if (side) { this.drop(side); return }
    const { scenery } = this
    if (!scenery || this.away) return
    let best: Loose | null = null, least = 5
    for (const one of this.loose) { const far = Math.hypot(one.at[0] - scenery.eyes.x, one.at[1] - scenery.eyes.y, one.at[2] - scenery.eyes.z); if (far < least) { least = far; best = one } }
    if (!best) return
    this.lift(best); this.hands[this.side] = { ...this.fresh(best.id, best.charge), grow: 0.4 }; this.chosen = best.id; this.sound.thud(null, 0.4)
  }
  private special(side = SIDES.find(one => this.hands[one])) {
    const held = side && this.hands[side]
    if (side && held?.shown && held.id === 'deck') { this.cards.special(); return }
    if (!side || !held?.shown || ITEMS[held.id].plain) return
    if (held.charge < 1) { this.sound.empty(vec(held.at)); return }
    if (!this.kit!.plays[held.id].special(this.grip(side, held))) { this.sound.empty(vec(held.at)); return }
    held.charge = 0; held.kick = 1.6; held.help = Math.min(held.help, 1)
  }
  private grip(side: Side, held: Held): Grip { return { side, frame: held.frame, at: held.at, turn: held.turn, way: held.way, carried: this.inHeadset ? this.swings[side].v : [0, 0, 0], kick: held.kick, warm: held.warm } }

  // ----- each frame -----
  update(seconds: number, scenery: ToyScene) {
    const dt = Math.min(0.1, Math.max(0, seconds))
    if (this.scenery?.placeKey !== scenery.placeKey || this.scenery?.ar !== scenery.ar || !scenery.world) this.removeCardTable()
    if (this.scenery?.placeKey !== scenery.placeKey) { this.resetBubbleToys(); this.resetBoomerang(); this.resetJuggling(); this.resetMagic(); this.resetDeck() }
    if (scenery.ar && !this.scenery?.ar) { this.resetDeck(); this.putAwayBubbleGun(); this.resetJuggling(); this.resetMagic() }
    if (scenery.ar && !Number.isFinite(scenery.world?.under(scenery.eyes.x, scenery.eyes.z, Infinity))) { this.resetJuggling(); this.resetMagic() }
    this.now += dt; this.scenery = scenery
    const { kit } = this, away = !scenery.world
    if (away !== this.away) { this.away = away; if (away) this.leavePlace() }
    if (!kit) return
    const idle = !SIDES.some(side => this.hands[side]) && !this.loose.length && !kit.horde.busy && !this.last && !kit.party.busy && !ITEM_ORDER.some(id => kit.plays[id].busy)
    if (scenery.world && scenery.world !== this.bare) { this.bare = scenery.world; this.world = sprung(scenery.world, () => this.pads, pad => { if (pad.press < 0.3) this.sound.sproing(pad.at, 0.1); pad.press = Math.max(pad.press, 0.45) }) }
    kit.fx.stand(scenery.floor)
    kit.fx.begin(dt); kit.party.begin(dt); this.sound.listen(vec(scenery.eyes), vec(scenery.right))
    for (const crowd of this.crowds.values()) crowd.begin()
    this.surprises!.begin()
    if (idle) this.sound.rest()
    this.homes.clear()
    if (!away) {
      this.bounce(dt, scenery)
      this.hold(dt, scenery)
      this.wherever()
      if (scenery.rare) this.surprises!.deck.rarity = scenery.rare
      this.surprises!.others = this.loose.filter(one => !one.pad && one.id !== 'magic-hat')
      for (const id of ITEM_ORDER) kit.plays[id].step(dt)
      this.fallLoose(dt, scenery)
      this.knockAbout(dt, scenery)
      const { rules } = kit.horde
      if (rules.on) { const events = rules.step(dt, vec(scenery.eyes), scenery.tall, this.world); this.flingFoes(scenery.eyes); kit.horde.tell(events); this.heard(events) }
      this.drawLoose(dt, scenery)
      this.surprises!.light(this.offered())
      kit.horde.draw(dt)
      for (const id of ITEM_ORDER) kit.plays[id].drawAll()
    }
    this.plate(scenery)
    kit.paint.look(scenery.camera?.globalPosition ?? scenery.eyes)
    for (const crowd of this.crowds.values()) crowd.end()
    this.surprises!.end()
    kit.fx.end(scenery.camera?.globalPosition ?? scenery.eyes, vec(scenery.way)); kit.party.end(scenery.camera?.globalPosition ?? scenery.eyes, this.song)
    this.tell()
  }
  /** Somewhere with toys of its own: what is held waits until they come out again. */
  private leavePlace() {
    this.stopHorde(); this.kit?.horde.clear()
    if (this.kit) { for (const id of ITEM_ORDER) this.kit.plays[id].clear(); this.kit.party.clear() }
    for (const side of SIDES) { const held = this.hands[side]; if (held) { held.shown = false; held.grow = 0 } }
  }
  /** Where each item is, for whatever comes back to it: in a hand before on the floor. */
  private wherever() {
    for (const one of this.loose) this.homes.set(one.id, one.at)
    for (const side of SIDES) { const held = this.hands[side]; if (held?.shown) this.homes.set(held.id, vec(held.at)) }
  }
  /** Whoever comes down on a trampoline goes up again, its owner first. */
  private bounce(dt: number, scenery: ToyScene) {
    const { eyes, tall, rising, grounded } = scenery, feet: Vec3 = [eyes.x, eyes.y - tall, eyes.z], was = this.stood ?? feet, { fx } = this.kit!
    this.stood = feet
    // Not bounced but sent somewhere.
    if (Math.hypot(feet[0] - was[0], feet[1] - was[1], feet[2] - was[2]) > 5) { this.flight = null; this.fell = 0; return }
    // The street may have stopped them a moment before the canvas does.
    this.fell = Math.max(-rising, this.fell - dt * 60)
    const pad = this.now - this.bouncedAt > 0.2 ? lands(this.pads, feet, was, -rising) : null
    if (pad) {
      const up = spring(this.fell, pad.mega), top = pad.at[1] + SPRING.high, hard = up / SPRING.most, p = fx.local([pad.at[0], top, pad.at[2]])
      // The way they ran is left behind, so that whoever does nothing comes down on it again:
      // over to a roof is what the stick is for.
      const { x, z } = steady(pad, feet, up); scenery.jump(up, x, z); this.bouncedAt = this.now; this.fell = 0; pad.press = 1; pad.mega = false
      this.flight ??= { from: top, most: 0, peak: 0, bounces: 0 }
      this.flight.most = Math.max(this.flight.most, height(up)); this.flight.bounces++
      this.sound.sproing(null, hard); for (const side of SIDES) this.haptic(side, 0.4 + 0.6 * Math.min(1, hard))
      fx.air.ring(p, [1, 0.85, 0.35], 1.6 + 2.5 * hard, 0.45); fx.air.spray('star', p, 5, [1, 0.5, 0.75], 4 + 6 * hard, 0.05, 0.6, [0, 0.8, 0], { spin: 5 })
      if (hard > 0.45) fx.word('SPROING!', [pad.at[0], top + 0.9, pad.at[2]], 0.45)
      return
    }
    const { flight } = this
    if (!flight) return
    // What a jetpack adds is not the trampoline's.
    flight.peak = Math.max(flight.peak, Math.min(flight.most + 0.5, feet[1] - flight.from))
    if (!grounded || this.now - this.bouncedAt < 0.3) return
    this.flight = null
    if (flight.bounces > 1 || flight.peak > 3) this.scored('trampoline', Math.round(flight.peak * 100), flight.bounces)
  }
  /** Those on their feet who walk onto a trampoline are not on them for long. */
  private flingFoes(eyes: Vector3) {
    const { rules } = this.kit!.horde
    for (const pad of this.pads) for (const foe of rules.foes) {
      if (!overPad(pad, foe.at[0], foe.at[2], -0.15) || foe.at[1] > pad.at[1] + 0.5) continue
      const x = foe.at[0] - eyes.x, z = foe.at[2] - eyes.z, far = Math.hypot(x, z) || 1
      if (rules.fling(foe.id, 7.5 + Math.random() * 3, [x / far * 3, 0, z / far * 3])) { pad.press = 1; this.sound.sproing(pad.at, 0.4); this.kit!.fx.word('SPROING!', [pad.at[0], pad.at[1] + 1.2, pad.at[2]], 0.3) }
    }
  }
  private hold(dt: number, scenery: ToyScene) {
    const { kit } = this, { camera } = scenery
    this.surprises!.again()
    for (const side of SIDES) {
      const held = this.hands[side], hand = this.seen[side]
      if (!held) { this.pressed[side] = false; continue }
      const item = ITEMS[held.id], here = this.inHeadset ? !!hand && !hand.tablet : !!camera
      if (!here) { if (held.shown) this.unhand(side); held.shown = false; held.grow = 0; held.triggerReady = false; continue }
      const s = side === 'left' ? -1 : 1
      if (this.inHeadset) { held.at.copyFrom(hand!.at); held.turn.copyFrom(isJuggling(held.id) ? hand!.gripTurn ?? hand!.turn : hand!.turn); held.way = vec(hand!.way) }
      else {
        const down = Math.tan(camera!.fov / 2), look = camera!.absoluteRotation
        if (item.wand && this.pointer) this.wave(held, s, look)
        else {
          place.copyFromFloats(s * (0.1 + 0.42 * down), -0.12 - 0.4 * down, 0.78).applyRotationQuaternionInPlace(look)
          held.at.copyFrom(camera!.globalPosition).addInPlace(place)
          look.multiplyToRef(Quaternion.RotationYawPitchRollToRef(-s * 0.12, -0.08, -s * 0.05, posed), held.turn)
        }
        held.way = this.aim(held.at)
      }
      if (!held.shown) { held.shown = true; held.cool = SOON; if (this.inHeadset) { this.sound.poof(vec(held.at)); this.haptic(side, 0.7) } kit!.fx.poof(vec(held.at), rgb(item.color), 0.12) }
      held.grow = Math.min(1, held.grow + dt * 5); held.cool -= dt; held.kick = Math.max(0, held.kick - dt * 7); held.warm = Math.max(0, held.warm - dt * 0.4); held.help = Math.max(0, held.help - dt)
      const was = held.charge; if (!item.plain) held.charge = Math.min(1, held.charge + dt / SPECIAL.waits)
      if (was < 1 && held.charge >= 1) { this.sound.charged(vec(held.at)); this.haptic(side, 0.4) }
      // Pops up too big, and the shot pushes it back and up.
      const grown = held.grow < 1 ? held.grow * (1 + 0.6 * Math.sin(held.grow * Math.PI)) : 1, back = held.kick * held.kick
      Quaternion.RotationYawPitchRollToRef(0, -0.3 * Math.min(1, back), 0, kick)
      held.turn.multiplyToRef(kick, posed); size.setAll(Math.max(0.01, grown))
      place.copyFromFloats(0, 0, -0.045 * back).applyRotationQuaternionInPlace(held.turn).addInPlace(held.at)
      Matrix.ComposeToRef(size, posed, place, held.frame)
      const turn = this.inHeadset ? hand!.trigger && !isJuggling(held.id) : this.firing && (this.turnOf === side || !this.hands[side === 'left' ? 'right' : 'left'])
      if (!(this.inHeadset ? hand!.trigger : this.firing)) held.triggerReady = true
      if (item.wand) {
        const on = turn && held.cool <= 0
        if (on) { this.shotAt = this.now; held.help = Math.min(held.help, 2) }
        kit!.plays[held.id].hold?.(this.grip(side, held), dt, on, turn)
      } else if (turn && !(this.inHeadset && held.id === 'magic-hat') && held.cool <= 0 && ((held.id !== 'bubble-gun' && held.id !== 'plunger' && !isMagicToy(held.id) && !held.gift) || held.triggerReady)) {
        held.cool = item.every; this.shotAt = this.now; held.kick = item.plain ? 0 : Math.max(held.kick, 0.75); held.warm = Math.min(1, held.warm + 0.09); held.help = Math.min(held.help, 2)
        if (isMagicToy(held.id) || held.gift) held.triggerReady = false
        if (held.gift) this.surprises!.show(side, held.gift, held.frame)
        kit!.plays[held.id].fire(this.grip(side, held)); this.turnOf = side === 'left' ? 'right' : 'left'
        // A trick can take it out of the hand.
        if (this.hands[side] !== held) continue
      }
      const face = this.inHeadset && hand!.face
      if (face && !this.pressed[side]) this.special(side)
      this.pressed[side] = face
      if (held.gift) this.surprises!.show(side, held.gift, held.frame)
      else kit!.plays[held.id].draw(held.frame, held.kick, held.warm, held.charge >= 1, 0)
    }
  }
  /** On the page, something to wave goes where the pointer goes: an arm's length off, its far end on what is pointed at. */
  private wave(held: Held, s: number, look: Quaternion) {
    const { from, way } = this.pointer!, far = held.id === 'poi' ? 1.7 : 1.35, both = SIDES.every(side => this.hands[side] && ITEMS[this.hands[side]!.id].wand) ? 0.16 * s : 0
    look.multiplyToRef(Quaternion.RotationYawPitchRollToRef(-s * 0.35, held.id === 'poi' ? 0 : -0.75, 0, posed), held.turn)
    place.copyFromFloats(both, 0, 0).applyRotationQuaternionInPlace(look)
    held.at.copyFromFloats(from.x + way.x * far + place.x, from.y + way.y * far + place.y, from.z + way.z * far + place.z)
    if (held.id !== 'poi') { place.copyFromFloats(0, 0.05, held.id === 'rainbow' ? 0.222 : 0.306).applyRotationQuaternionInPlace(held.turn); held.at.subtractInPlace(place) }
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
  /** What lies about falls, rolls and comes to rest. */
  private fallLoose(dt: number, { eyes, world }: ToyScene) {
    const { fx } = this.kit!
    // A table that was there is not: nothing stays up in the air.
    if (world?.changes !== this.changes) {
      this.changes = world?.changes
      for (const one of this.loose) { if (one.pad) { const pad = this.pads.indexOf(one.pad); if (pad >= 0) this.pads.splice(pad, 1); one.pad = null; one.open = 0 } wake(one) }
    }
    for (let i = this.loose.length - 1; i >= 0; i--) {
      const one = this.loose[i]!, far = Math.hypot(one.at[0] - eyes.x, one.at[1] - eyes.y, one.at[2] - eyes.z)
      if (one.at[1] < eyes.y - 120) { this.loose.splice(i, 1); continue }
      if (far > 60) continue
      if (one.knocked) { one.knocked = false; one.axis.copyFromFloats(one.v[2], 0.2, -one.v[0]).normalize() }
      if (move(one, dt, one.id === 'deck' ? this.cards.world : this.world)) {
        if (one.id === 'deck' && one.squash > 0.72) { this.lift(one); this.cards.burst(one.at, one.v); continue }
        if (isJuggling(one.id) && this.surprises) this.surprises.missed = true
        this.sound.thud(one.at, one.squash); fx.air.puff(fx.local([one.at[0], one.at[1] - one.radius, one.at[2]]), [0.8, 0.75, 0.7], 0.07, 0.35) }
    }
    unprop(this.loose.filter(one => !one.pad))
  }
  /** What a hand holds, as the other toys meet it: it pushes, and is not pushed. */
  private heldSolid(side: Side, held: Held, dt: number): Solid {
    const form = LONG[held.id], stuff = stuffOf(held.id), grip = isJuggling(held.id) ? JUGGLING[held.id].gripToCenter : [0, 0, 0.05] as const
    const at = (up: number): Vec3 => out([grip[0], grip[1] + up, grip[2]], held.frame), places = form ? [at(form.foot), at(form.head)] : [at(0)]
    const body = held.solid ??= { ...round(places[0]!, [0, 0, 0], 0.08, stuff.weight), springs: stuff.springs, voice: stuff.voice, firm: true, side, ...(held.id === 'cat' ? { kin: 'cat' } : {}) }
    if (body.ends.length !== places.length) body.ends = places.map((p, i): End => ({ at: p, was: [...p], v: [0, 0, 0], radius: 0, weight: stuff.weight * (form ? (i === 0 ? 1 - form.share : form.share) : 1) })) as unknown as Solid['ends']
    for (const [i, end] of body.ends.entries()) {
      end.at = places[i]!; end.radius = form ? [form.thin, form.thick][i]! : held.id === 'juggling-ball' ? JUGGLING['juggling-ball'].radius : 0.08
      const d: Vec3 = [end.at[0] - end.was[0], end.at[1] - end.was[1], end.at[2] - end.was[2]], far = Math.hypot(...d)
      // Turned round on the spot, or sent elsewhere: that is no swing.
      if (far > 0.6) { end.was = [...end.at]; end.v = [0, 0, 0] } else { const k = Math.min(14 / Math.max(1e-6, far), 1 / Math.max(0.004, dt)); end.v = [d[0] * k, d[1] * k, d[2] * k] }
    }
    return body
  }
  /** Who ran into whom: one sound each, and a pulse for the hand that holds one of them. */
  private knockAbout(dt: number, scenery: ToyScene) {
    const kit = this.kit!, all: Solid[] = []
    for (const one of this.loose) if (!one.pad) all.push(one.solid)
    for (const side of SIDES) { const held = this.hands[side]; if (held?.shown && !(held.id === 'boomerang' && this.boomerang?.busy)) all.push(this.heldSolid(side, held, dt)) }
    for (const id of ITEM_ORDER) { const more = kit.plays[id].solids?.(); if (more) all.push(...more) }
    const more = scenery.solids?.(); if (more) all.push(...more)
    this.solids = all
    const heard = this.contacts.step(dt, all, this.world).filter(touch => touch.fresh).sort((a, b) => b.hard - a.hard)
    this.knocks += heard.length
    // In a storm of them nobody hears more than the two hardest at once, and each sound costs more than the knock.
    for (const { a, b, at, normal, hard } of heard.slice(0, 2)) {
      this.sound.knock(at, a.voice, b.voice, hard)
      for (const { side } of [a, b]) if (side) this.haptic(side, Math.min(0.9, 0.18 + hard * 0.07))
      if (hard > 2.5) kit.fx.air.ring(kit.fx.local(at), [1, 0.92, 0.7], 0.1 + 0.02 * Math.min(10, hard), 0.18, normal)
    }
  }
  private drawLoose(dt: number, { eyes }: ToyScene) {
    const kit = this.kit!
    for (let i = this.loose.length - 1; i >= 0; i--) {
      const one = this.loose[i]!
      if (Math.hypot(one.at[0] - eyes.x, one.at[1] - eyes.y, one.at[2] - eyes.z) > 60) continue
      const prop = isJuggling(one.id) ? JUGGLING[one.id] : null, points = wayOf(one), cards = one.id === 'deck'
      // The hat stands on its crown, with room for a hand.
      const springs = one.id === 'trampoline', hat = one.id === 'magic-hat', upright = springs || one.id === 'dancefloor'
      if (upright && one.rest >= 1 && !one.pad) {
        one.pad = { id: this.pad++, at: [one.at[0], one.at[1] - LOOSE.radius, one.at[2]], press: 1, mega: one.mega }
        kit.fx.air.ring(kit.fx.local(one.pad.at), [1, 0.9, 0.8], 2.6, 0.4)
        // Only a trampoline sends anybody up.
        if (springs) { this.pads.push(one.pad); this.sound.sproing(one.at, 0.6); kit.fx.word('SPROING!', [one.at[0], one.at[1] + 0.9, one.at[2]], 0.35) }
      }
      if (one.pad) one.open = Math.min(1, one.open + dt * 2.6)
      if (points) { place.copyFromFloats(0, 1, 0).applyRotationQuaternionInPlace(one.turn); Quaternion.FromUnitVectorsToRef(place, over.copyFromFloats(...points), posed); posed.multiplyToRef(one.turn, one.turn).normalize() }
      else if (stuffOf(one.id).rolls) { if (one.rest < 1) { const fast = Math.hypot(one.v[0], one.v[2]); if (!one.low) Quaternion.RotationAxis(one.axis, one.spin * dt * 5).multiplyToRef(one.turn, one.turn); else if (fast > 0.01) Quaternion.RotationAxis(over.copyFromFloats(one.v[2] / fast, 0, -one.v[0] / fast), fast * dt / one.radius).multiplyToRef(one.turn, one.turn) } }
      else if (one.rest < 1 && one.spin) Quaternion.RotationAxis(one.axis, one.spin * dt * 5).multiplyToRef(one.turn, one.turn)
      else { const yaw = one.turn.toEulerAngles().y; Quaternion.SlerpToRef(one.turn, Quaternion.RotationYawPitchRollToRef(yaw, 0, 0, posed).multiplyInPlace(hat || cards ? kick.copyFromFloats(0, 0, 0, 1) : lying), Math.min(1, dt * 9), one.turn) }
      // A club is too stiff to squash.
      const flat = points || cards ? 0 : one.squash
      size.copyFromFloats(1 + 0.25 * flat, 1 - 0.4 * flat, 1 + 0.25 * flat); place.copyFromFloats(one.at[0], one.at[1] - (prop ? 0 : hat ? 0.105 : cards ? one.radius - 0.0005 : 0.05), one.at[2])
      Matrix.ComposeToRef(size, one.turn, place, matrix)
      const wanted = SIDES.some(side => { const hand = this.seen[side]; return !!hand && !this.hands[side] && !hand.tablet && this.nearest(hand) === one })
      const tone = wanted ? 0.22 + 0.12 * Math.sin(this.now * 8) : 0
      if (hat) this.hat?.draw(matrix, 0, 0, false, tone, one)
      else kit.plays[one.id].draw(matrix, 0, 0, false, tone, one.pad, one.open)
      if (wanted) kit.fx.air.draw('ring', kit.fx.local(one.at), 0.26, [1, 0.85, 0.35], 1, null, false, this.now, 0.3)
    }
  }
  private plate({ camera }: ToyScene) {
    const kit = this.kit!, { rules } = kit.horde, over = this.last && this.now < this.last.until ? this.last : null
    if (this.last && this.now >= this.last.until + 60) this.last = null
    const side = SIDES.find(one => this.hands[one]?.shown && (!rules.on || this.hands[one]!.id === kit.horde.weapon)) ?? SIDES.find(one => this.hands[one]?.shown), held = side ? this.hands[side]! : null
    if (this.away || !camera || (!held && !over && !rules.on)) { kit.plate.show(null, place, null); return }
    const id = held?.id ?? kit.horde.weapon, item = held?.gift ? { ...ITEMS[id], ...SURPRISES[held.gift.id] } : ITEMS[id]
    const view: PlateView = {
      name: item.name, color: item.color, special: held && !item.plain ? { name: item.special.name, charge: held.charge } : null,
      horde: rules.on ? { hearts: rules.hearts, most: HORDE.hearts, wave: rules.wave, score: rules.score, combo: rules.combo } : null,
      over: over && this.verdict(over),
      help: !rules.on && held && held.help > 0 ? held.id === 'magic-hat' && this.inHeadset ? ['Reach in with your free hand', 'Hold grip and lift to pull out a surprise'] : held.id === 'deck' ? (this.inHeadset ? ['Trigger: deal one where you point · A or X: shuffle', 'Other hand at the deck: draw. Grip, or a pull of the trigger'] : ['Click the deck: draw · click the felt: deal · T: shuffle', 'Click a card: turn it over, or choose one in your hand']) : this.inHeadset && isJuggling(id) ? ['Keep the grip closed to hold it.', 'Swing and release to toss. Grip near it to catch.'] : [`${this.inHeadset ? 'Trigger' : item.tap ? 'Click' : item.wand ? 'Hold and move' : 'Click'}: ${item.does}${item.plain ? '' : ` · ${this.inHeadset ? 'A or X' : 'T'}: ${item.special.name}`}`, id === 'trampoline' ? 'Then walk onto it, and take it up again' : id === 'dancefloor' ? 'Then dance on it, and take it up again' : id === 'boomerang' ? this.inHeadset ? 'Grip release: throw. Hold still to catch.' : 'It returns to your hand automatically.' : this.inHeadset ? 'Close and open your hand: drop or throw' : 'G: put it down or take it up'] : null,
    }
    if (!view.horde && !view.over && !view.help && !(held && !item.plain && held.charge < 1)) { kit.plate.show(null, place, null); return }
    if (this.inHeadset && held) {
      // Over the weapon, and a little toward the middle of what they see.
      const eye = camera.globalPosition, ahead = this.scenery!.way, far = Vector3.Distance(eye, held.at)
      place.copyFrom(held.at); place.y += 0.3
      place.x += (eye.x + ahead.x * far - place.x) * 0.4; place.z += (eye.z + ahead.z * far - place.z) * 0.4
      kit.plate.show(view, place, camera, over ? 1 : 0.62)
    }
    else {
      const down = Math.tan(camera.fov / 2), far = this.inHeadset ? 1.4 : 0.9
      place.copyFromFloats(0, this.inHeadset ? -0.2 : -down * far * (id === 'deck' ? -0.34 : 0.76), far).applyRotationQuaternionInPlace(camera.absoluteRotation).addInPlace(camera.globalPosition)
      kit.plate.show(view, place, camera, this.inHeadset ? 1.6 : over ? 1.3 * down / 0.42 : down / 0.42)
    }
  }
  private verdict({ id, score, wave, place }: NonNullable<ToyBox['last']>): PlateView['over'] {
    const { board } = ITEMS[id], { much, how } = toyRow(board ?? 'horde', { score, wave })
    return { title: place ? nth(place) : board === 'height' ? 'Back on the ground' : this.kit!.horde.rules.hearts > 0 ? 'Called off' : 'They had you for lunch', good: !!place, much, how: `${board === 'horde' ? 'Wave ' + wave : how} · ${this.scores.who}` }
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
    const now = JSON.stringify({ left: name('left'), right: name('right'), cards: this.cards.state(), cardTable: this.cardTableState, magic: {hat:this.surprises!.state(), puffer:(this.kit!.plays['stage-puffer'] as ToyMagic).state()}, shot: this.shot, plunger: (this.kit!.plays.plunger as ToyPlunger).state(), butterfly: (this.kit!.plays.butterfly as ToyButterfly).state(), boomerang: this.boomerang!.state(), loose: this.loose.length, knocks: this.knocks, standing: this.loose.filter(one => one.rod?.stands && one.rest >= 1).length, balls: this.kit!.balls.balls.list.length, horde: rules.on ? rules.wave : -1, foes: rules.foes.length, score: rules.score, seen: this.spotted(), cats: 9 - (this.kit!.plays.cat as ToyCats).cats.in, pads: this.pads.length, up: this.flight ? Math.round(this.flight.peak * 10) / 10 : 0, full: SIDES.some(side => (this.hands[side]?.charge ?? 0) >= 1), party: this.partied() })
    if (now !== this.told) this.canvas.dataset.toys = this.told = now
  }
  /** Of the items for a party: what hangs in the air, and what has been done with it. */
  private partied() {
    const { plays, party } = this.kit!, brush = plays.rainbow as PartyBrush, fish = plays.bubbles as PartyBubbles, floor = plays.dancefloor as PartyFloor, poi = [...(plays.poi as PartyPoi).swung.values()]
    return { paint: party.paint.visible(party.now), ink: brush.color, eraser: brush.erasing, trails: party.trails.busy(party.now) ? party.trails.filled : 0, strokes: brush.strokes, strummed: brush.strummed, bubbles: fish.bubbles.list.length, /** Where one of them is that can be burst. */ bubble: fish.bubbles.list.find(one => one.age > 0.6)?.at.map(v => Math.round(v * 100) / 100) ?? null, popped: fish.popped, pops: (plays.confetti as PartyPopper).pops, floors: floor.nights.size, played: floor.played, fast: Math.round(Math.max(0, ...poi.map(one => one.poi.fast))), song: Math.round(this.song.on * 10) / 10, bubbleToys: { placed: !!this.bubbleMachine?.toys.placed, running: !!this.bubbleMachine?.toys.placed?.on, live: this.bubbleMachine?.toys.bubbles.list.length ?? 0, emitted: this.bubbleMachine?.toys.emitted ?? 0, popped: this.bubbleMachine?.toys.popped ?? 0, wind: [this.bubbleMachine?.toys.direction ?? 0, this.bubbleMachine?.toys.strength ?? 0] } }
  }
  dispose() {
    for (const crowd of this.crowds.values()) crowd.dispose()
    if (this.kit) { this.surprises!.dispose(); this.kit.plate.dispose(); this.kit.party.dispose(); this.kit.fx.dispose(); this.kit.paint.dispose(); this.kit.root.dispose() }
    this.removeCardTable(); this.cards.dispose(); this.sound.dispose()
  }
}
