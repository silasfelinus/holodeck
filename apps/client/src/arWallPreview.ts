import { Color3, MeshBuilder, Vector3, type Camera, type LinesMesh, type Scene } from '@babylonjs/core'
import type { Vec3 } from '../../../packages/toys/world.ts'
import { pickCouchCourse, type CouchLane } from '../../../packages/hidden-worlds/couch-course.ts'
import { QuestRoomPlaneReader, type QuestPlaneFrame } from '../../../packages/hidden-worlds/quest-room-planes.ts'
import type { RoomSurface } from '../../../packages/hidden-worlds/room-model.ts'
import { AR_LAYER } from './arControl.ts'

type Choice = { lane: CouchLane; face: RoomSurface }
export class ArWallPreview {
  private reader = new QuestRoomPlaneReader<XRSpace, XRReferenceSpace>()
  private enabled = false
  private reference?: XRReferenceSpace
  private selected?: Choice
  private approved?: Choice
  private mesh?: LinesMesh
  private stamp = ''
  private label = ''
  private scale = 1
  private readonly restart = () => this.invalidate()

  constructor(private scene: Scene, private canvas: HTMLCanvasElement, private refresh: () => void) {}

  control() {
    return { label: this.label || 'Find a wall', press: () => this.press() }
  }

  confirmedFace() { return this.approved?.face }

  private set(label: string) {
    if (label === this.label) return
    this.label = label
    this.canvas.dataset.arWall = label || 'off'
    this.refresh()
  }

  private draw(choice?: Choice) {
    let stamp = ''
    let points: Vector3[] = []
    if (choice) {
      const { face } = choice
      const xform = ([x,y,z]:Vec3) => new Vector3(x*this.scale,y*this.scale,z*this.scale*(this.scene.useRightHandedSystem?1:-1))
      // Show the exact finite face that will be used for virtual toy contact.
      points = [...face.vertices, face.vertices[0]!].map(xform)
      stamp = JSON.stringify([this.approved !== undefined, ...points.map(p => p.asArray().map(n=>Math.round(n*100)))])
    }
    if (stamp === this.stamp) return
    this.mesh?.dispose()
    this.mesh = points.length ? MeshBuilder.CreateLines('ar-clear-wall-preview',{points},this.scene) : undefined
    if (this.mesh) {
      this.mesh.layerMask = AR_LAYER
      this.mesh.color = Color3.FromHexString(this.approved ? '#6fffbf' : '#ffe296')
      this.mesh.isPickable = false
    }
    this.stamp = stamp
  }

  press() {
    if (!this.enabled) {
      this.enabled = true
      this.set('Look at an open stretch of wall')
    } else if (!this.approved && this.selected && this.reader.confirmWall(this.selected.lane.surfaceId)) {
      this.approved = this.selected
      this.set('Wall confirmed · visual marks only')
      this.draw(this.approved)
    } else this.clear()
  }

  invalidate() {
    this.reader.reset()
    this.selected = this.approved = undefined
    this.draw()
    if (this.enabled) this.set('Wall lost · look at a clear wall')
  }

  clear() {
    this.enabled = false
    this.reference?.removeEventListener('reset', this.restart)
    this.reference = undefined
    this.invalidate()
    this.set('')
  }

  frame(frame: XRFrame, ref: XRReferenceSpace, camera: Camera, scale: number, visible: boolean) {
    if (!this.enabled) return
    if (!visible || !ref) { this.invalidate(); return }
    if (ref !== this.reference) {
      this.reference?.removeEventListener('reset', this.restart)
      if (this.reference) this.invalidate()
      this.reference = ref
      ref.addEventListener('reset', this.restart)
    }
    const scaled = scale !== this.scale
    this.scale = scale
    const read = this.reader.read(frame as QuestPlaneFrame<XRSpace, XRReferenceSpace>, ref)
    if (this.approved && read.confirmedWalls.includes(this.approved.lane.surfaceId)) {
      if (scaled) this.draw(this.approved)
      return
    }
    this.approved = this.selected = undefined
    const room = read.room
    if (room) {
      const pose = frame.getViewerPose(ref)
      if (pose) {
        const p = pose.transform.position
        const gaze = camera.getForwardRay().direction
        const lane = pickCouchCourse(room, read.candidates.map(c=>c.id),[p.x,p.y,p.z],
          [gaze.x,gaze.y,gaze.z*(this.scene.useRightHandedSystem?1:-1)]).lanes[0]
        const face = lane && room.surfaces.find(s=>s.id===lane.surfaceId)
        if (lane && face) this.selected = {lane,face}
      }
    }
    this.draw(this.selected)
    this.set(this.selected ? 'Confirm outlined wall' : read.status === 'unavailable'
      ? 'No room data · use virtual practice' : 'Looking for clear wall · tap to stop')
  }
}

