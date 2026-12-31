import { Color3, MeshBuilder, StandardMaterial, Vector3, type Mesh, type Scene } from '@babylonjs/core'
import { CAT_ROOM, CAT_SOFA, catRoomPoint, catRoomRoam } from '../../../packages/hidden-worlds/cat-room-starter.ts'
import { sampleMotion } from '../../../packages/hidden-worlds/plumber-motion.ts'
import { DebbieAvatar } from './debbieAvatar.ts'

/** A lightweight, opt-in layout that shares Holodeck's normal controls and tablet. */
export class CatRoomStarter {
  private floor?: Mesh
  private resident?: DebbieAvatar
  private request?: AbortController
  private active = false
  private elapsed = 0
  constructor(private scene: Scene, private canvas: HTMLCanvasElement) {}

  prepare() {
    if (this.floor) return this.floor
    const material = (name: string, color: string) => {
      const mat = new StandardMaterial('cat-starter-' + name, this.scene)
      mat.diffuseColor = Color3.FromHexString(color)
      mat.specularColor.set(.04, .04, .04)
      return mat
    }
    const wall = material('wall', '#D0C1B9'), trim = material('trim', '#9B736D')
    const fabric = material('sofa', '#666474'), cushions = material('cushions', '#828091')
    const wood = material('wood', '#926B52'), rug = material('rug', '#7E5F84')
    const box = (name: string, x: number, y: number, z: number, w: number, h: number, d: number, mat: StandardMaterial, collision = false) => {
      const mesh = MeshBuilder.CreateBox('cat-starter-' + name, { width:w,height:h,depth:d }, this.scene)
      mesh.position.copyFromFloats(...catRoomPoint(x,y,z))
      mesh.material = mat
      mesh.checkCollisions = collision
      mesh.isPickable = false
      return mesh
    }
    const { width:w, depth:d, height:h } = CAT_ROOM
    const floor = MeshBuilder.CreateGround('cat-starter-floor', { width:w, height:d }, this.scene)
    floor.position = Vector3.FromArray(catRoomPoint(0,0,0))
    floor.material = wood
    floor.checkCollisions = true
    this.floor = floor
    for (const side of [-1, 1]) {
      box('end-wall', 0, h/2, side*(d/2+.055), w+.22, h, .11, wall, true)
      box('side-wall', side*(w/2+.055), h/2, 0, .11,h,d, wall, true)
      box('end-trim', 0,.07,side*(d/2-.012),w,.14,.032,trim)
      box('side-trim', side*(w/2-.012),.07,0,.032,.14,d,trim)
    }
    box('ceiling', 0,h+.05,0,w+.22,.1,d+.22,wall)
    box('rug', .5,.007,.5,2.7,.014,2.35,rug)
    const { x,z,width,depth } = CAT_SOFA
    box('sofa-base', x,.24,z,width,.43,depth,fabric,true)
    box('sofa-back', x,.55,z+depth/2-.09,width,.67,.18,fabric,true)
    for (const side of [-1, 1]) {
      box('sofa-arm',x+side*(width/2-.087),.43,z,.175,.42,depth,fabric,true)
      box('sofa-seat',x+side*(width-.34)/4,.47,z-.075,(width-.37)/2,.13,depth-.18,cushions,true)
      box('sofa-back-cushion',x+side*(width-.34)/4,.67,z+.23,(width-.37)/2,.36,.15,cushions)
    }
    return floor
  }

  update(active: boolean, ms: number) {
    if (active !== this.active) {
      this.active = active
      if (!active) {
        this.resident?.hide()
        this.request?.abort()
        this.request = undefined
        delete this.canvas.dataset.catResident
        return
      }
      if (!this.resident && !this.request) {
        const request = new AbortController()
        this.request = request
        this.canvas.dataset.catResident = 'loading'
        void DebbieAvatar.load(undefined, this.scene, () => this.active && this.request === request && !this.scene.isDisposed, request.signal)
          .then(avatar => { if (avatar) this.resident = avatar })
          .catch(() => { if (!request.signal.aborted && this.active) this.canvas.dataset.catResident = 'unavailable' })
          .finally(() => { if (this.request === request) this.request = undefined })
      }
    }
    if (!active || !this.resident) return
    const dt = Math.min(.05, Math.max(0, ms / 1000))
    this.elapsed += dt
    const step = catRoomRoam(this.elapsed)
    const clip = this.resident.draw(step.motion, sampleMotion(step.motion, this.elapsed), step.position, step.yaw, dt)
    if (clip && this.canvas.dataset.catResident !== clip) this.canvas.dataset.catResident = clip
  }
}
