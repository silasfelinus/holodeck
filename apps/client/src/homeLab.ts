// The laboratory in somebody's own room: reads the room a headset tells of, has alchemy-lab's
// home.ts set everything out in it, and lends LabRoom hands, a place and the ingredient box.
// What a room looks like is kept only while it is being looked at; the save never hears of it.
import { DynamicTexture, MeshBuilder, StandardMaterial, Color3, Vector3 } from '@babylonjs/core'
import type { Camera, Mesh, Scene } from '@babylonjs/core'
import { HOME_POT, UNIT, homeStage, pointPot, pointShelf, settle } from '../../../packages/alchemy-lab/home.ts'
import type { Home, HomeStage, Hung, Spot } from '../../../packages/alchemy-lab/home.ts'
import { Cauldron } from '../../../packages/alchemy-lab/brew.ts'
import { far } from '../../../packages/alchemy-lab/globes.ts'
import type { Side } from '../../../packages/alchemy-lab/globes.ts'
import type { Keeper } from '../../../packages/alchemy-lab/keep.ts'
import { boardAt } from '../../../packages/alchemy-lab/lab.ts'
import type { Vec3 } from '../../../packages/alchemy-lab/plan.ts'
import { elementOf } from '../../../packages/alchemy-lab/rules/engine.ts'
import type { Familiar } from '../../../packages/alchemy-lab/rules/secrets.ts'
import type { LabSounds } from '../../../packages/alchemy-lab/rules/sound.ts'
import { createRoomModel } from '../../../packages/hidden-worlds/room-model.ts'
import type { RoomModel, RoomPlane } from '../../../packages/hidden-worlds/room-model.ts'
import type { Effect } from '../../../packages/hidden-worlds/effect-registry.ts'
import { QuestRoomPlaneReader } from '../../../packages/hidden-worlds/quest-room-planes.ts'
import type { QuestPlaneFrame } from '../../../packages/hidden-worlds/quest-room-planes.ts'
import { AR_LAYER } from './arControl'
import { LabRoom } from './labRoom'
import type { LabHand } from './labRoom'
import type { Around, PortableCauldron } from './portableCauldron'

type Acts = { haptic(side: Side, strength: number): void; calm(): boolean; quiet(): boolean; /** Signs its parts in with everything else that is drawn in the room, and out again. */ join(parts: Effect[]): boolean; part(ids: string[]): void }
const PETS: readonly Familiar[] = ['cat', 'frog', 'bat', 'bird'], STATION_ID = 'alchemy-home', IDS = [STATION_ID, ...PETS.map(p => 'alchemy-home-' + p)]
/** The box's face, and the keys on the plate below it, in metres. */
const FACE = { wide: 0.605, high: 0.49, plate: 0.078, gap: 0.034 } as const, TALL = FACE.high + FACE.gap + FACE.plate
/** How long to wait for a room before standing in the air, how long a room that comes later is still taken up, how often to look, and for how many frames the head has to have been followed: the first of a visit can still look where the page did. */
const PATIENCE = 0.7, LATE = 12, LOOK = 0.25, HEAD = 12
type Moving = 'pot' | 'shelf'

/** Flat surfaces as the reader has them, where the scene has them, on a floor that is there even when nobody marked it. */
export function sceneRoom(seen: readonly RoomPlane[], scale: number, flip: boolean, floor: number | null, near: Vec3): RoomModel | null {
  const turn = ([x, y, z]: Vec3, k: number): Vec3 => [x * k, y * k, z * k * (flip ? -1 : 1)]
  const planes: RoomPlane[] = seen.map(p => ({ ...p, center: turn(p.center, scale), normal: turn(p.normal, 1), width: p.width * scale, height: p.height * scale, ...p.u ? { u: turn(p.u, 1) } : {} }))
  if (!planes.length) return null
  if (floor !== null && !planes.some(p => p.label === 'floor')) planes.push({ id: 'ground', label: 'floor', center: [near[0], floor, near[2]], normal: [0, 1, 0], width: 30, height: 30 })
  return createRoomModel({ planes })
}

export class HomeLab implements Around {
  private readonly scene: Scene; private readonly canvas: HTMLCanvasElement; private readonly keeper: Keeper; private readonly sounds: LabSounds; private readonly box: PortableCauldron; private readonly acts: Acts
  private readonly reader = new QuestRoomPlaneReader<XRSpace, XRReferenceSpace>()
  lab: LabRoom | null = null
  private camera: Camera | null = null; private on = false; private joined = false; private since = 0; private frames = 0; private looked = 0
  private room: RoomModel | null = null; private floor: number | null = null; private surfaces = ''; private laidWith: string | null = null; private home: Home | null = null; private stage: HomeStage | null = null
  private chosen: { pot: Spot | null; shelf: Hung | null } = { pot: null, shelf: null }; private moving: Moving | null = null
  /** Where somebody was, and looked, when it was last set out for them. */
  private from: { eyes: Vec3; look: number } = { eyes: [0, 0, 0], look: 0 }
  private clear = 1; private still = false; private readonly hidden = new Set<Familiar>()
  private plate: { mesh: Mesh; paint: DynamicTexture; told: string } | null = null

  constructor(scene: Scene, canvas: HTMLCanvasElement, keeper: Keeper, sounds: LabSounds, box: PortableCauldron, acts: Acts) {
    this.scene = scene; this.canvas = canvas; this.keeper = keeper; this.sounds = sounds; this.box = box; this.acts = acts
  }
  get pot() { return this.lab?.lab.pot ?? IDLE }
  /** Set out, and there to be seen and touched. */
  get ready() { return this.on && !!this.stage }

  // ---- Coming and going
  open(camera: Camera): boolean {
    this.on = true; this.camera = camera; this.since = 0; this.frames = 0; this.looked = 0; this.laidWith = null; this.stage = null; this.home = null; this.moving = null; this.room = null; this.surfaces = ''; this.chosen = { pot: null, shelf: null }; this.reader.reset(); this.clear = 1
    this.canvas.dataset.homeLab = 'looking'; return true
  }
  close() {
    if (!this.on) return
    this.on = false; this.stage = null; this.home = null; this.room = null; this.moving = null; this.camera = null; this.reader.reset()
    if (this.lab) { this.lab.placing = null; this.lab.headset([]); this.lab.update(false, null, 0, true, false) }
    this.plate?.mesh.setEnabled(false); if (this.joined) { this.joined = false; this.acts.part(IDS) }
    for (const key of ['homeLab', 'homeLabFound', 'homeLabStage'] as const) delete this.canvas.dataset[key]
  }
  /** Where the headset counts from has changed: nothing of before is where it was. */
  reset() { this.reader.reset(); this.room = null; this.surfaces = ''; if (this.on) { this.chosen = { pot: null, shelf: null }; this.since = 0; this.frames = 0; this.looked = 0; this.laidWith = null } }

  // ---- The room
  /** Once a frame, with the floor where it is known. Looks at the room a few times a second while it still matters. */
  read(frame: XRFrame, reference: XRReferenceSpace | null, scale: number, tracked: boolean, floor: number | undefined, seconds: number) {
    if (!this.on || !tracked || !reference) return
    if (floor !== undefined) this.floor = floor
    this.since += seconds; this.looked -= seconds; this.frames++
    if (this.looked > 0 || this.laidWith !== null && this.since > LATE && !this.moving) return
    this.looked = LOOK
    this.reader.read(frame as QuestPlaneFrame<XRSpace, XRReferenceSpace>, reference)
    const { seen } = this.reader, eyes = this.eyes(), found = JSON.stringify(seen.map(s => [s.label, ...s.center.map(v => Math.round(v * 20)), Math.round(s.width * 20)]))
    if (seen.length && found !== this.surfaces) { this.surfaces = found; this.room = sceneRoom(seen, scale, !this.scene.useRightHandedSystem, this.floor, eyes) }
    if (this.laidWith === null) { if (this.frames > HEAD && this.since > LOOK && (this.room || this.since > PATIENCE)) { this.from = { eyes, look: this.look() }; this.lay() } return }
    // The room was late, or more of it has been recognised: everything moves once, unless it would hardly move or somebody has begun.
    if (this.laidWith === this.surfaces || this.since > LATE || !this.untouched || !this.home) return
    const { pot, shelf } = this.settled(); this.laidWith = this.surfaces
    if (far(pot.at, this.home.pot.at) > 0.12 || far(shelf.at, this.home.shelf.at) > 0.12 || shelf.size !== this.home.shelf.size) this.lay()
  }
  /** Nobody has begun anything that a better place would spoil. */
  private get untouched() { const lab = this.lab?.lab; return !this.chosen.pot && !this.chosen.shelf && !this.moving && (!lab || lab.pot.now.stage === 'empty' && lab.globes.loose.length === 0) }
  private eyes(): Vec3 { const p = this.camera!.globalPosition; return [p.x, p.y, p.z] }
  private settled() { return settle(this.room, this.from.eyes, this.from.look, this.ground(), this.chosen) }
  private look() { const f = this.camera!.getDirection(Vector3.Forward()); return Math.atan2(f.x, f.z) }
  private ground() { return this.floor ?? this.eyes()[1] - 1.25 }
  private lay() {
    this.laidWith = this.surfaces
    const home = this.home = this.settled(), newest = this.keeper.newest[0], stage = this.stage = homeStage(home, this.lab?.alcove ?? (newest ? elementOf(newest)!.alcove : 0)); stage.nook.hidden = this.hidden
    this.lab ??= new LabRoom(this.scene, this.canvas, stage.origin, { leave: () => { this.box.close(false) }, haptic: (side, strength) => { this.acts.haptic(side, strength) }, stand: () => { /* nobody is moved about in their own room */ }, worn: () => true, store: null, calm: () => this.still || this.acts.calm() }, {
      keeper: this.keeper, sounds: this.sounds, laid: stage, quiet: () => this.acts.quiet(), aside: { aim: (from, way) => this.aim(from, way), press: (u, v, side) => { this.press(u, v, side) } },
    })
    this.lab.lay(stage, home.pot.yaw)
    const at = (p: Vec3): Vec3 => [p[0] + stage.origin[0], p[1] + stage.origin[1], p[2] + stage.origin[2]]; this.box.place(at(stage.box.at), stage.box.yaw); this.layPlate(at(stage.box.at), stage.box.yaw)
    if (!this.joined) { this.joined = this.acts.join(this.parts()); if (!this.joined) { this.box.close(false); return } }
    this.canvas.dataset.homeLab = JSON.stringify({ pot: home.pot.on, shelf: home.shelf.on, size: Math.round(home.shelf.size * 100) / 100, portrait: !!home.portrait, hand: home.hand.length })
  }
  /** What the register of everything drawn knows of it: the laboratory itself and each of its animals. */
  private parts(): Effect[] {
    return [
      { id: STATION_ID, kind: 'toy', cost: 30, apply: p => { this.clear = p.opacity; this.still = p.motionScale > 0 && p.motionScale < 1 }, remove: () => { this.joined = false; this.acts.part(IDS); this.box.close(false) } },
      ...PETS.map((pet): Effect => ({ id: 'alchemy-home-' + pet, kind: 'creature', cost: 1, apply: p => { if (p.opacity > 0) this.hidden.delete(pet); else if (this.clear > 0) this.hidden.add(pet) }, remove: () => { /* goes with the laboratory */ } })),
    ]
  }

  // ---- The box and its plate
  private aim(from: Vec3, way: Vec3) {
    const box = this.stage?.box; if (!box) return null
    const s = Math.sin(box.yaw), c = Math.cos(box.yaw), hit = boardAt(from, way, [box.at[0], box.at[1] + FACE.high / 2 - TALL / 2, box.at[2]], [c, 0, -s], [0, 1, 0])
    return hit && Math.abs(hit.x) < FACE.wide / 2 && Math.abs(hit.y) < TALL / 2 && way[0] * s + way[2] * c > 0 ? { far: hit.far, u: hit.x / FACE.wide + 0.5, v: 0.5 - hit.y / TALL } : null
  }
  private press(u: number, v: number, side: Side) {
    const y = v * TALL
    if (y < FACE.high) { this.box.press(u, y / FACE.high); this.acts.haptic(side, 0.25); return }
    if (y < FACE.high + FACE.gap) return
    this.acts.haptic(side, 0.25); this.sounds.play('page'); this.move(u < 0.5 ? 'pot' : 'shelf')
  }
  private layPlate(at: Vec3, yaw: number) {
    if (!this.plate) {
      const mesh = MeshBuilder.CreatePlane('alchemy-home-plate', { width: FACE.wide, height: FACE.plate }, this.scene), ink = new StandardMaterial('alchemy-home-plate-ink', this.scene), paint = new DynamicTexture('alchemy-home-plate-paint', { width: 768, height: 99 }, this.scene, true)
      ink.emissiveTexture = paint; ink.diffuseColor = Color3.Black(); ink.specularColor = Color3.Black(); ink.disableLighting = true; mesh.material = ink; mesh.isPickable = false; mesh.layerMask |= AR_LAYER; this.plate = { mesh, paint, told: '' }
    }
    this.plate.mesh.position.set(at[0], at[1] - FACE.high / 2 - FACE.gap - FACE.plate / 2, at[2]); this.plate.mesh.rotation.y = yaw
  }
  private write() {
    const { plate } = this, told = String(this.moving) + this.keeper.settings.contrast; if (!plate || plate.told === told) return
    plate.told = told; const c = plate.paint.getContext() as CanvasRenderingContext2D; c.fillStyle = '#191817'; c.fillRect(0, 0, 768, 99); c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = 'bold 33px Georgia'
    for (const [i, kind, label] of [[0, 'pot', 'Move the cauldron'], [1, 'shelf', 'Move the shelves']] as const) { const on = this.moving === kind; c.fillStyle = on ? '#d9a86c' : this.keeper.settings.contrast ? '#000000' : '#5c4030'; c.fillRect(8 + i * 380, 9, 372, 81); c.fillStyle = on ? '#22150d' : '#fff5dc'; c.fillText(on ? 'Leave it here' : label, 194 + i * 380, 51, 350) }
    plate.paint.update()
  }

  // ---- Putting things elsewhere
  /** The next press of a trigger says where it goes. Asked for twice, it stays. */
  private move(kind: Moving) {
    this.moving = this.moving === kind ? null : kind; this.looked = 0; if (!this.lab) return
    if (!this.moving) { this.lab.placing = null; return }
    const where = (from: Vec3, way: Vec3) => kind === 'pot' ? pointPot(this.room, this.eyes(), this.ground(), from, way) : pointShelf(this.room, this.eyes(), this.ground(), from, way)
    this.lab.placing = {
      outline: (from, way) => { const at = where(from, way); return at ? { fits: true, lights: 'size' in at ? edge(at) : round(at.at, HOME_POT.body + 0.03, 22) } : { fits: false, lights: round([from[0] + way[0] * 1.2, from[1] + way[1] * 1.2, from[2] + way[2] * 1.2], 0.1, 8) } },
      put: (from, way) => {
        const at = where(from, way); if (!at) return false
        // Where somebody stands now is where they use it from.
        this.from = { eyes: this.eyes(), look: this.look() }; if ('size' in at) this.chosen.shelf = at; else this.chosen.pot = at
        this.chosen.pot ??= this.home?.pot ?? null; this.chosen.shelf ??= this.home?.shelf ?? null; this.moving = null; if (this.lab) this.lab.placing = null; this.lay(); return true
      },
    }
  }

  // ---- For the box
  add(id: string) { const done = this.lab?.lab.brewByName(id) === true; this.sounds.play(done ? 'lift' : 'nothing'); return done }
  takeBack() { if (this.lab?.lab.takeBack()) this.sounds.play('set') }

  // ---- Every frame
  headset(hands: readonly LabHand[]) { if (this.ready && this.clear > 0.5) this.lab!.headset(hands); else this.lab?.headset([]) }
  update(seconds: number, awake: boolean) {
    if (!this.on || !this.lab || !this.stage || !this.camera) return
    const shown = this.clear > 0.5; this.lab.update(true, this.scene.activeCamera ?? this.camera, seconds, true, awake && shown)
    // What its own hands have just put away.
    if (!this.on) return
    this.lab.veil(!shown); this.box.show(shown); this.plate?.mesh.setEnabled(shown); this.write()
  }
  dispose() { this.close(); this.lab?.dispose(); this.plate?.paint.dispose(); this.plate?.mesh.material?.dispose(); this.plate?.mesh.dispose() }
}
/** What the box reads before there is a cauldron. */
const IDLE = new Cauldron()
const round = ([x, y, z]: Vec3, r: number, n: number): Vec3[] => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2; return [x + Math.sin(a) * r, y + 0.02, z + Math.cos(a) * r] })
/** The four sides of where the shelves would hang. */
function edge({ at, yaw, size }: Hung): Vec3[] {
  const w = UNIT.wide * size / 2, h = UNIT.high * size, c = Math.cos(yaw), s = Math.sin(yaw), out: Vec3[] = [], put = (x: number, y: number) => { out.push([at[0] + c * x - s * 0.03, at[1] + y, at[2] - s * x - c * 0.03]) }
  for (let i = 0; i < 10; i++) { const k = i / 10; put(-w + 2 * w * k, h); put(w - 2 * w * k, 0.03); put(-w, h * k); put(w, h * (1 - k)) }
  return out
}
