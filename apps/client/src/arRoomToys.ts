// Shows somebody what the headset knows of their room, and lends it to the toys when WebXR
// supplies permitted geometry: every wall, table, couch and the ceiling, outlined. What it is and when it
// is gone is packages/hidden-worlds/toy-room.ts; nothing of it is kept or sent.
import { Color3, Color4, MeshBuilder, Vector3 } from '@babylonjs/core'
import type { Camera, LinesMesh, Scene } from '@babylonjs/core'
import { ToyRoom, lookedAt, outlineOf, roomSaid } from '../../../packages/hidden-worlds/toy-room.ts'
import type { QuestPlaneFrame } from '../../../packages/hidden-worlds/quest-room-planes.ts'
import type { Vec3 } from '../../../packages/toys/world.ts'
import { AR_LAYER } from './arControl.ts'
import type { ArRoomControl } from './arRoomTablet.ts'

const colour = (hex: string) => { const { r, g, b } = Color3.FromHexString(hex); return new Color4(r, g, b, 1) }
const MAYBE = colour('#ffe296'), COUNTS = colour('#6fffbf'), NOT = colour('#8c8496'), SEEN = colour('#ffffff')
/** Seconds that the outlines stay once they count: after that only the toys show where things are. */
const STAYS = 8

export class ArRoomToys {
  private readonly room = new ToyRoom<XRSpace, XRReferenceSpace>()
  private reference?: XRReferenceSpace
  private mesh?: LinesMesh
  private stamp = ''
  private told = ''
  private seen = ''
  private scale = 1
  private until = 0
  private page = false
  private readonly restart = () => this.invalidate()
  constructor(private readonly scene: Scene, private readonly canvas: HTMLCanvasElement, private readonly refresh: () => void) {}

  /** What the toys meet: the same array until something about it changes. */
  get faces() { return this.room.solid }
  get scan() { return this.room.mesh?.scan }
  get scannedWalls() { return !!this.room.mesh?.walls }
  gymInventory() { return this.room.gymInventory() }
  control(): ArRoomControl {
    const { room } = this, { phase } = room
    return {
      phase, parts: room.parts.map(({ id, name, on }) => ({ id, name, on, seen: id === this.seen })),
      line: phase === 'off' ? 'Toys then bounce off your walls and rest on your tables.' : phase === 'looking' ? room.nothing ? 'Your headset has no room to show. Set one up in its settings.' : 'Look around your room.' : phase === 'found' ? roomSaid(room.parts) + '. Look at one to see which it is.' : [roomSaid(room.parts.filter(part => part.on)), room.mesh ? 'Headset mesh surfaces' : ''].filter(Boolean).join(' · ') || 'All switched off.',
      press: () => { if (phase === 'off') room.enable(); else room.press(); this.shown(); this.tell() }, flip: id => { room.flip(id); this.shown(); this.tell() },
    }
  }
  enable() { this.room.enable(); this.tell() }
  /** The tablet has its page open: then the outlines are there to choose by. */
  open(page: boolean) { if (page !== this.page) { this.page = page; this.shown() } }
  private shown() { this.until = performance.now() / 1000 + STAYS }
  /** For the tablet, and for whoever looks from outside, as the browser check does. */
  private tell() {
    const { phase, parts, nothing } = this.room, now = JSON.stringify({ phase, parts: parts.map(({ name, on }) => name + (on ? '' : ' off')), seen: parts.find(part => part.id === this.seen)?.name ?? null, ...(nothing ? { nothing } : {}), ...(this.scan ? { scan: true } : {}) })
    if (now === this.told) return
    this.told = this.canvas.dataset.arRoom = now; this.refresh()
  }
  private draw(now: number) {
    const { phase, parts } = this.room, show = parts.length > 0 && (phase === 'found' || this.page || now < this.until)
    const stamp = show ? [phase, this.scale, this.seen, this.page, ...parts.map(part => part.id + part.on + part.solid.map(p => [...p.center, p.width, p.height].map(v => Math.round(v * 100))))].join() : ''
    if (stamp === this.stamp) return
    this.stamp = stamp; this.mesh?.dispose(); this.mesh = undefined
    if (!show) return
    const z = this.scale * (this.scene.useRightHandedSystem ? 1 : -1), lines: Vector3[][] = [], colors: Color4[][] = []
    for (const part of parts) {
      // One that is switched off is only there to be switched on again.
      if (!part.on && phase === 'on' && !this.page) continue
      const tone = part.id === this.seen && (this.page || phase === 'found') ? SEEN : !part.on ? NOT : phase === 'on' ? COUNTS : MAYBE
      for (const path of outlineOf(part)) { lines.push(path.map(p => new Vector3(p[0] * this.scale, p[1] * this.scale, p[2] * z))); colors.push(path.map(() => tone)) }
    }
    if (!lines.length) return
    this.mesh = MeshBuilder.CreateLineSystem('ar-room-outline', { lines, colors, useVertexAlpha: false }, this.scene)
    this.mesh.layerMask = AR_LAYER; this.mesh.isPickable = false
  }
  /** Tracking or the room's place is lost: all of it is gone at once, and comes back by itself when the headset knows it again. */
  invalidate() { this.room.lost(); this.seen = ''; this.draw(0); this.tell() }
  clear() {
    this.reference?.removeEventListener('reset', this.restart); this.reference = undefined
    this.room.clear(); this.seen = ''; this.until = 0; this.draw(0); this.tell()
  }
  /** `floor` is the floor's height as the headset counts, in metres. */
  frame(frame: XRFrame, ref: XRReferenceSpace | undefined, camera: Camera, floor: number, scale: number, visible: boolean) {
    if (this.room.phase === 'off') { if (this.stamp) this.draw(0); return }
    if (!visible || !ref) { if (this.room.parts.length || this.room.mesh) this.invalidate(); return }
    if (ref !== this.reference) { this.reference?.removeEventListener('reset', this.restart); if (this.reference) this.room.lost(); this.reference = ref; ref.addEventListener('reset', this.restart) }
    const now = performance.now() / 1000, had = this.room.solid
    this.scale = scale
    this.room.frame(frame as QuestPlaneFrame<XRSpace, XRReferenceSpace>, ref, floor, now)
    if (this.room.solid !== had && this.room.solid.length) this.shown()
    const pose = frame.getViewerPose(ref)
    if (pose && (this.page || this.room.phase === 'found')) {
      const { x, y, z } = pose.transform.position, way = camera.getForwardRay(1).direction, to: Vec3 = [way.x, way.y, way.z * (this.scene.useRightHandedSystem ? 1 : -1)]
      this.seen = lookedAt(this.room.parts, [x, y, z], to)?.id ?? ''
    } else this.seen = ''
    this.draw(now); this.tell()
  }
}
