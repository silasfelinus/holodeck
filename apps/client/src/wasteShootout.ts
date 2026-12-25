// Boot Hill as it is seen and heard: who comes up, what they do with their arms,
// what flies, and the barricades. shootout.ts has the rules and knows nothing of this.
import { bindings } from './rebind'
import { MeshBuilder, TransformNode } from '@babylonjs/core'
import type { InstancedMesh, Mesh, Scene } from '@babylonjs/core'
import { castThing } from '../../../packages/wasteland/cast.ts'
import type { Cast, Part, Vec3 } from '../../../packages/wasteland/cast.ts'
import { JOINTS, plainFoeCasts } from '../../../packages/wasteland/figures.ts'
import type { FoeId } from '../../../packages/wasteland/figures.ts'
import { COVER, GULCH, STRETCHES } from '../../../packages/wasteland/gulch.ts'
import { DRAW, NATURE, Shootout, plateOf } from '../../../packages/wasteland/shootout.ts'
import type { Enemy, ShootEvent, Side, Slug } from '../../../packages/wasteland/shootout.ts'
import type { Square } from '../../../packages/wasteland/set.ts'
import type { Solids } from '../../../packages/superfamous/solids.ts'
import { bare, board, centred, heart, p } from './wasteGuns'
import type { Splinters, WastePlate } from './wasteGuns'
import type { WasteSound } from './wasteSound'

export type WasteStage = { scene: Scene; root: TransformNode; pieces: ReadonlyMap<string, Square>; meshOf(cast: Cast, name: string): Mesh; squareOf(square: Square): Mesh; splinters: Splinters; sound: WasteSound; big: WastePlate; small: WastePlate; haptic(side: Side, strength: number, ms: number): void; best(score: number): { best: number; first: boolean }; /** Whether they are on the page, with keys, and not in a headset. */ page(): boolean }
type Rig = { root: TransformNode; body: InstancedMesh; arm: InstancedMesh | null; legs: InstancedMesh[]; glint: InstancedMesh; kind: FoeId; foe: Enemy | null }
const KINDS = Object.keys(JOINTS) as FoeId[], SAID: Partial<Record<FoeId, readonly string[]>> = {
  slinger: ['HE WAS FASTER ONCE', 'DEAD AGAIN'], mutant: ['THAT WAS THE TONIC', 'NO REFUNDS'], ghoul: ['BACK TO BED'], bones: ['GOOD BOY'], wisp: ['LIGHTS OUT'],
}

export class BootHill {
  readonly game: Shootout
  private readonly kinds = new Map<FoeId, { body: Mesh; arm: Mesh | null; leg: Mesh | null }>()
  private readonly rigs: Rig[] = []
  private glint!: Mesh
  private readonly slugs = new Map<number, { mesh: InstancedMesh; ring: InstancedMesh | null; pool: InstancedMesh[] }>()
  private readonly straight: InstancedMesh[] = []
  private readonly thrown: InstancedMesh[] = []
  private readonly rings: InstancedMesh[] = []
  private readonly tonics = new Map<number, Mesh>()
  private readonly gates: { mesh: Mesh; solid: Mesh; down: number }[] = []
  private blast!: Mesh
  private blown = 0
  private words: { head: string; line: string; left: number } | null = null
  private seconds = 0
  private said = 0
  constructor(private readonly stage: WasteStage, solids: Solids, seed = Math.floor(Math.random() * 1e6)) {
    this.game = new Shootout(solids, seed)
  }
  /** Everything there is to see of it, a piece at a step. */
  *make(): Generator<void> {
    const { stage } = this, { scene, root } = stage, spare = (mesh: Mesh) => { mesh.isVisible = false; mesh.metadata = { seenFrom: 120 }; return mesh }
    for (const kind of KINDS) {
      const plain = stage.pieces.has(`foe-${kind}-body`) ? null : plainFoeCasts(kind), piece = (name: string) => { const square = stage.pieces.get(`foe-${kind}-${name}`), cast = plain?.find(c => c.name.endsWith(name)); return square ? spare(stage.squareOf(square)) : cast ? spare(stage.meshOf(cast, 'waste-' + cast.name)) : null }
      this.kinds.set(kind, { body: piece('body')!, arm: piece('arm'), leg: piece('leg') })
      yield
    }
    this.glint = spare(stage.meshOf(castThing('glint', [p('ball', [0, -0.5, 0], [1, 1, 1], '#fff0b4', 'glow')]), 'waste-glint'))
    const slug = spare(stage.meshOf(bare(castThing('slug', [p('box', [0, -0.05, 0], [0.1, 0.1, 0.42], '#ff5a2b', 'glow'), p('box', [0, -0.03, 0.04], [0.06, 0.06, 0.44], '#fff0b4', 'glow')])), 'waste-slug')), lob = spare(stage.meshOf(castThing('lob', [p('ball', [0, -0.17, 0], [0.34, 0.34, 0.34], '#7affa0', 'glow'), p('ball', [0, -0.08, 0], [0.18, 0.18, 0.18], '#f0ffe0', 'glow')]), 'waste-lob')), ring = spare(stage.meshOf(castThing('ring', [p('ring', [0, 0, 0], [2.2, 0.07, 0], '#7affa0', 'glow')]), 'waste-ring'))
    const some = (source: Mesh, n: number) => Array.from({ length: n }, (_, i) => this.like(source, i))
    this.straight.push(...some(slug, 14)); this.thrown.push(...some(lob, 3)); this.rings.push(...some(ring, 3))
    yield
    for (const one of COVER) if (one.kind === 'tonic') this.tonics.set(one.id, this.tonicAt(one.at, one.size))
    this.blast = stage.meshOf(castThing('blast', [p('ball', [0, -0.5, 0], [1, 1, 1], '#ffd45a', 'glow'), p('ball', [0.2, -0.3, 0.1], [0.8, 0.8, 0.8], '#ff7a2b', 'glow'), p('ball', [-0.25, -0.5, -0.1], [0.75, 0.75, 0.75], '#b4ec1e', 'glow')]), 'waste-blast'); this.blast.setEnabled(false)
    GULCH.gates.forEach(x => {
      const mesh = stage.meshOf(barricade(), 'waste-barricade'), solid = MeshBuilder.CreateBox('waste-barricade-solid', { width: 0.7, height: 2.4, depth: GULCH.gap * 2 + 1 }, scene)
      mesh.position.set(x, 0, GULCH.mid); solid.parent = root; solid.position.set(x, 1.2, GULCH.mid); solid.visibility = 0; solid.isPickable = false; solid.checkCollisions = true
      this.gates.push({ mesh, solid, down: 0 })
    })
  }
  private like(source: Mesh, i: number) { const one = source.createInstance(source.name + '-' + i); one.parent = this.stage.root; one.isPickable = false; one.metadata = { seenFrom: 120 }; one.setEnabled(false); return one }
  private tonicAt([x, , z]: Vec3, [w, h, d]: Vec3) {
    const { stage } = this, mesh = stage.meshOf(castThing('tonic', [p('tube', [0, 0, 0], [w, h * 0.5, d], '#6d8a3a', 'plank', { top: 1.12 }), p('tube', [0, h * 0.5, 0], [w * 1.12, h * 0.5, d * 1.12], '#6d8a3a', 'plank', { top: 0.89 }), ...[0.14, 0.76].map(k => p('tube', [0, h * k, 0], [w * 1.12, 0.06, d * 1.12], '#4a4648', 'iron')), p('tube', [0, h, 0], [w * 0.8, 0.03, d * 0.8], '#b4ec1e', 'glow'), p('ball', [-w * 0.52, h * 0.32, 0], [0.06, 0.34, 0.34], '#eadfc4', 'plain'), ...[-1, 1].map(s => p('ball', [-w * 0.55, h * 0.5, s * 0.07], [0.05, 0.08, 0.08], '#241a1c', 'plain'))]), 'waste-tonic')
    mesh.position.set(x, 0, z)
    return mesh
  }
  private rigFor(foe: Enemy): Rig {
    const old = this.rigs.find(r => r.kind === foe.kind && !r.foe)
    if (old) { old.foe = foe; old.root.setEnabled(true); return old }
    const { body, arm, leg } = this.kinds.get(foe.kind)!, joints = JOINTS[foe.kind], n = this.rigs.length, root = new TransformNode('waste-foe-' + n, this.stage.scene), hang = (source: Mesh, to: TransformNode, at: Vec3) => { const one = this.like(source, n); one.parent = to; one.position.set(...at); one.setEnabled(true); return one }
    root.parent = this.stage.root
    const torso = hang(body, root, [0, joints.hip, 0]), legs: InstancedMesh[] = []
    if (leg && joints.leg) for (const at of [joints.leg, ...(joints.back ? [joints.back] : [])]) for (const s of [-1, 1]) legs.push(hang(leg, root, [s * at[0], joints.hip + at[1], at[2]]))
    const hand = arm && joints.shoulder ? hang(arm, torso, joints.shoulder) : null, rig: Rig = { root, body: torso, arm: hand, legs, glint: hang(this.glint, hand ?? torso, hand ? [0, 0.04, foe.kind === 'marshal' ? 1.15 : 0.72] : [0, 0.2, 0.5]), kind: foe.kind, foe }
    this.rigs.push(rig)
    return rig
  }

  get small() { return this.stage.small }
  get big() { return this.stage.big }
  fire(side: Side, from: Vec3, way: Vec3) { return this.game.fire(side, from, way) }
  update(dt: number, here: Vec3, down: Readonly<Record<Side, boolean>>) {
    this.seconds += dt
    for (const event of this.game.step(dt, here, down)) this.tell(event, here)
    const { game } = this, live = new Set(game.foes)
    for (const rig of this.rigs) if (rig.foe && !live.has(rig.foe)) { rig.foe = null; rig.root.setEnabled(false) }
    for (const foe of game.foes) this.pose(this.rigs.find(r => r.foe === foe) ?? this.rigFor(foe), foe)
    this.flights(game.slugs)
    this.gates.forEach((gate, i) => { const open = game.open > i; gate.down += ((open ? 1 : 0) - gate.down) * Math.min(1, dt * 2.5); gate.mesh.position.y = -2.7 * gate.down; gate.mesh.setEnabled(gate.down < 0.97); gate.solid.setEnabled(!open) })
    for (const [id, mesh] of this.tonics) mesh.setEnabled(game.tonic.has(id))
    if (this.blown > 0) { this.blown -= dt; const k = 1 - this.blown / 0.38; this.blast.scaling.setAll(1 + 4.6 * Math.sqrt(Math.max(0, k)) * (k > 0.7 ? (1 - k) / 0.3 : 1)); this.blast.rotation.y += dt * 5; if (this.blown <= 0) this.blast.setEnabled(false) }
    this.plates(dt, here)
  }
  /** Out of the scene altogether: nobody is anywhere near. */
  away(here: Vec3 | null, dt: number) { if (this.game.foes.length || this.game.open || this.game.phase !== 'quiet') this.update(dt, here ?? [0, 1.65, 0], { left: false, right: false }) }

  private pose(rig: Rig, foe: Enemy) {
    const { root, body, arm, legs, glint } = rig, joints = JOINTS[foe.kind], own = NATURE[foe.kind], beat = this.seconds * (foe.kind === 'bones' ? 13 : foe.goal ? 11 : 5) + foe.id
    const walks = foe.mood === 'walk', swing = walks ? Math.sin(beat) * (foe.kind === 'ghoul' ? 0.35 : 0.6) : 0
    let up = 0, lean = foe.low * 0.35, reach = 1.25, side = 0
    if (foe.mood === 'rise') { const k = Math.min(1, foe.t / own.rises); up = foe.spot.grave && foe.kind !== 'wisp' ? -joints.high * 1.05 * (1 - k * (2 - k)) : 0; reach = foe.spot.grave ? -1.2 * (1 - k) + 1.25 * k : 1.25; side = Math.sin(this.seconds * 9) * 0.06 * (1 - k) }
    if (foe.mood === 'aim') reach = 1.25 * Math.max(0, 1 - foe.t * 5) + Math.sin(this.seconds * 17 + foe.id) * 0.012
    if (foe.kind === 'ghoul' && foe.mood !== 'rise') reach = 0.1 + Math.sin(beat * 0.5) * 0.12
    if (foe.mood === 'strike') { const k = Math.min(1, foe.t / 0.6); lean = foe.kind === 'bones' ? -0.35 * Math.sin(k * Math.PI) : 0.5 * k * k; reach = -1.4 + 2 * k * k; if (foe.kind === 'bones') up = Math.sin(k * Math.PI) * 0.45 }
    if (foe.kind === 'marshal' && foe.goal) reach = 1.1
    lean += foe.hurt * -0.22
    root.rotation.set(0, foe.yaw, side); root.position.set(foe.at[0], foe.at[1] + up, foe.at[2])
    if (foe.mood === 'fall') {
      // Over backwards, and into the ground they came from.
      const k = Math.min(1, foe.t / 0.45), sink = Math.max(0, foe.t - (foe.kind === 'marshal' ? 2.2 : 0.8)); lean = 0; root.rotation.x = -1.45 * k * k; root.position.y = foe.at[1] * (1 - k) + 0.12 * k - sink * (foe.kind === 'marshal' ? 0.6 : 0.8); reach = -0.6
    }
    const crouch = 1 - 0.55 * foe.low, float = foe.kind === 'wisp' ? 0 : walks ? Math.abs(Math.cos(beat)) * 0.05 : 0
    body.position.y = joints.hip * crouch + float; body.rotation.x = lean + (walks && foe.goal ? 0.22 : 0); body.rotation.z = swing * 0.12
    legs.forEach((leg, i) => { leg.position.y = (joints.hip + (i > 1 ? joints.back![1] : joints.leg![1])) * crouch; leg.scaling.y = crouch; leg.rotation.x = (i % 2 ? 1 : -1) * (i > 1 ? -1 : 1) * swing })
    if (arm) arm.rotation.x = reach - lean * 0.6
    const warns = foe.mood === 'aim' ? Math.min(1, foe.t / own.aims) : 0
    glint.setEnabled(warns > 0.15); glint.scaling.setAll((foe.kind === 'marshal' ? 0.34 : foe.kind === 'wisp' ? 0.4 : 0.16) * warns * (1 + 0.25 * Math.sin(this.seconds * 40)))
  }
  private flights(slugs: readonly Slug[]) {
    const now = new Set(slugs.map(s => s.id))
    for (const [id, { mesh, ring, pool }] of this.slugs) if (!now.has(id)) { mesh.setEnabled(false); pool.push(mesh); if (ring) { ring.setEnabled(false); this.rings.push(ring) } this.slugs.delete(id) }
    for (const slug of slugs) {
      let one = this.slugs.get(slug.id)
      if (!one) {
        const pool = slug.lands ? this.thrown : this.straight, mesh = pool.pop()
        if (!mesh) continue
        const ring = slug.lands ? this.rings.pop() ?? null : null
        one = { mesh, ring, pool }; this.slugs.set(slug.id, one); mesh.setEnabled(true)
        if (ring && slug.lands) { ring.position.set(slug.lands[0], 0.05, slug.lands[2]); ring.setEnabled(true) }
      }
      one.mesh.position.set(...slug.at)
      if (!slug.lands) one.mesh.rotation.set(-Math.asin(slug.way[1] / Math.hypot(...slug.way)), Math.atan2(slug.way[0], slug.way[2]), 0); else one.ring?.scaling.setAll(0.75 + 0.2 * Math.sin(this.seconds * 14))
    }
  }
  private tell(event: ShootEvent, here: Vec3) {
    const { splinters, sound, haptic } = this.stage, both = (much: number, ms: number) => { haptic('left', much, ms); haptic('right', much, ms) }, say = (head: string, line: string, left = 3.4) => { this.words = { head, line, left } }
    switch (event.kind) {
      case 'stretch': say(STRETCHES[event.n]!.name.toUpperCase(), event.n === 0 ? this.stage.page() ? bindings.words('guns', 'Hold C behind something: it hides you and loads your guns.') : 'Get down behind something. It loads your guns.' : event.n === 1 ? 'Some of them were buried here.' : 'Whoever locked it left somebody behind.'); sound.toll(); break
      case 'comes': if (event.foe.spot.grave) { splinters.burst('dust', [event.foe.at[0], 0.1, event.foe.at[2]], 9, 3, 0.16); sound.groan(event.foe.at, here) } if (event.foe.kind === 'marshal') { say('THE GRAVE MARSHAL', 'He still thinks this is his town.', 4); sound.toll() } break
      case 'aims': sound.cock(event.foe.at, here); break
      case 'shoots': sound.shot(event.slug.at, here, event.slug.from === 'wisp' ? 'lob' : event.slug.from === 'marshal' ? 'cannon' : 'theirs'); break
      case 'splash': splinters.burst(event.slug.lands ? 'slime' : 'fire', event.at, event.slug.lands ? 10 : 4, 2.2, 0.06); if (event.slug.lands) sound.thud(event.at, here); else sound.ping(event.at, here); break
      case 'hit': splinters.burst(event.foe.kind === 'mutant' ? 'slime' : 'bone', event.at, event.head ? 7 : 4); sound.thud(event.at, here); break
      case 'falls': {
        splinters.burst(event.foe.kind === 'mutant' ? 'slime' : event.foe.kind === 'wisp' ? 'fire' : 'bone', event.at, 12, 3.6, 0.1); sound.falls(event.at, here)
        const lines = SAID[event.foe.kind]; if (event.head && lines && !this.words) say(lines[this.said++ % lines.length]!, `Between the eyes. ${event.points}`, 1.3)
        break
      }
      case 'spark': splinters.burst('wood', event.at, 4, 1.8, 0.05); sound.ping(event.at, here); break
      case 'popped': splinters.burst('slime', event.at, 10); sound.thud(event.at, here); break
      case 'boom': this.blast.position.set(event.at[0], 0.8, event.at[2]); this.blast.setEnabled(true); this.blown = 0.38; splinters.burst('slime', event.at, 12, 6, 0.14); splinters.burst('wood', event.at, 12, 5, 0.12); sound.boom(event.at, here); both(0.7, 120); break
      case 'hurt': sound.ouch(); both(1, 180); break
      case 'round': haptic(event.side, 0.25, 15); sound.load(event.full); break
      case 'dry': sound.click(); haptic(event.side, 0.15, 10); break
      case 'slow': sound.slow(event.on); if (event.on) say('DEAD EYE', 'Nothing is in a hurry but you.', 2); break
      case 'half': say('HE CALLS THE REST', 'Mind the graves.', 2.4); sound.toll(); break
      case 'clear': say('QUIET', event.n < 2 ? 'The barricade is down.' : 'For now.', 3.4); sound.toll(); break
      case 'down': { const { best, first } = this.stage.best(event.score); say('YOU ARE DEAD', `${event.score} points. ${first ? 'Nobody has done better.' : `The best is ${best}.`} Dig.`, DRAW.down); sound.toll(); break }
      case 'won': { const { best, first } = this.stage.best(event.score); say('BOOT HILL IS QUIET', `${event.score} points. ${first ? 'Nobody has done better.' : `The best is ${best}.`}`, 9); sound.won(); break }
      case 'reset': if (event.score) this.stage.best(event.score); this.words = null; break
    }
  }
  private plates(dt: number, here: Vec3) {
    const { game, stage: { big, small } } = this, inside = Shootout.inside(here)
    if (this.words && (this.words.left -= dt) <= 0) this.words = null
    const words = this.words ?? (inside && game.phase === 'quiet' ? { ...plateOf(game), ...(this.stage.page() && !game.open ? { line: bindings.words('guns', 'Click to fire. Hold C to get down, R to load.') } : {}), left: 1 } : null)
    big.mesh.setEnabled(inside && !!words); big.mesh.scaling.setAll(1)
    if (inside && words) {
      big.draw(`${words.head}|${words.line}`, (c, w, h) => { board(c, w, h); centred(c, words.head, w / 2, h * 0.2, h * 0.32, w - 110, '#f0dcae'); centred(c, words.line, w / 2, h * 0.65, h * 0.14, w - 110, '#e0a04a') })
      big.face([here[0] + 6.5, 3, GULCH.mid], here)
    }
    small.mesh.setEnabled(inside)
    if (inside) small.draw([game.hearts, game.score, game.rounds.left, game.rounds.right, game.left, game.phase, game.slow > 0].join(), (c, w, h) => {
      board(c, w, h, game.slow > 0 ? '#2f4a3a' : '#4a2a22')
      for (let i = 0; i < DRAW.hearts; i++) heart(c, 66 + i * 52, h * 0.32, 21, i < game.hearts)
      centred(c, String(game.score), w - 118, h * 0.2, h * 0.24, 170, '#f0dcae'); centred(c, game.phase === 'on' ? `${game.left} LEFT` : 'QUIET', w / 2, h * 0.68, h * 0.15, 150, '#e0a04a')
      for (const [side, x] of [['left', 48], ['right', w - 48 - 5 * 19]] as const) for (let i = 0; i < DRAW.rounds; i++) { const on = i < game.rounds[side]; c.fillStyle = on ? '#e8b850' : 'rgba(20,10,12,.6)'; c.beginPath(); c.arc(x + i * 19, h * 0.75, 7.5, 0, 7); c.fill(); c.lineWidth = 2; c.strokeStyle = '#170f12'; c.stroke() }
    })
  }
}

/** Planks, a wheel and somebody's front door. */
function barricade(): Cast {
  const g = GULCH.gap, parts: Part[] = []
  for (let i = 0; i < 9; i++) { const z = (i / 8 - 0.5) * g * 2; parts.push(p('box', [0.12 * Math.sin(i * 5), -0.1, z], [0.12, 1.7 + 0.5 * Math.abs(Math.sin(i * 3.3)), 0.3], i % 3 ? '#7d5a43' : '#a5835f', 'plank', { tip: Math.sin(i * 7) * 0.1 })) }
  for (const [y, tip] of [[0.5, 0.06], [1.15, -0.09]] as const) parts.push(p('box', [-0.12, y, 0], [0.08, 0.22, g * 2 + 0.6], '#5a4236', 'plank', { tip }))
  parts.push(p('box', [-0.3, 0, -1.1], [0.1, 2.05, 0.95], '#7a2c1c', 'plank', { roll: 0.14 }), p('ball', [-0.42, 1, -0.78], [0.08, 0.08, 0.08], '#c9a45a'), p('ring', [-0.32, 0.62, 1.15], [1.15, 0.09, 0], '#5a4236', 'plank', { roll: Math.PI / 2 - 0.2 }))
  for (let i = 0; i < 4; i++) parts.push(p('box', [-0.32, 0.08, 1.15], [0.05, 1.08, 0.06], '#7d5a43', 'plank', { tip: i * Math.PI / 4 }))
  return castThing('barricade', parts)
}
