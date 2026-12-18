import { Color3, DynamicTexture, MeshBuilder, StandardMaterial, Quaternion } from '@babylonjs/core'
import type { Scene } from '@babylonjs/core'
import type { Pose } from '../../../packages/scene-protocol/index'
import { cinemaImageRect, cinemaScreenPose } from './cinemaLayout'
import type { CinemaFit } from './cinemaLayout'
export type CinemaFrame = { source: HTMLVideoElement | HTMLImageElement; width: number; height: number; fit: CinemaFit; zoom: number; revision?: number }
const WIDTH=1024, HEIGHT=576
export class CinemaScreen {
  private mesh: ReturnType<typeof MeshBuilder.CreatePlane>
  private surface: StandardMaterial
  private texture: DynamicTexture
  private last=-Infinity
  private source?: CinemaFrame['source']
  private revision?: number
  private fit?: CinemaFit
  private zoom?: number
  private time=-1
  private room?: string
  constructor(scene: Scene, private readonly canvas: HTMLCanvasElement) {
    this.mesh=MeshBuilder.CreatePlane('private-cinema-screen',{width:4,height:2.25},scene)
    this.mesh.isPickable=false
    this.surface=new StandardMaterial('private-cinema-surface',scene)
    // Babylon adds emissiveColor to the emissive texture: keep the base black
    // so the frame shows its own colours rather than saturating to white.
    this.surface.disableLighting=true
    this.surface.emissiveColor=Color3.Black()
    this.surface.diffuseColor=Color3.Black()
    this.surface.specularColor=Color3.Black()
    this.surface.backFaceCulling=false
    this.texture=new DynamicTexture('private-cinema-frame',{width:WIDTH,height:HEIGHT},scene,false)
    this.surface.emissiveTexture=this.texture
    this.mesh.material=this.surface
    this.mesh.setEnabled(false)
  }
  private clear() {
    if(this.source) {
      const ctx=this.texture.getContext()
      ctx.fillStyle='#000';ctx.fillRect(0,0,WIDTH,HEIGHT);this.texture.update()
    }
    this.source=undefined;this.revision=undefined;this.fit=undefined;this.zoom=undefined;this.time=-1;this.last=-Infinity
    this.mesh.setEnabled(false)
    this.canvas.dataset.cinemaVisible='false'
  }
  update(frame: CinemaFrame | undefined,spawn: Pose | undefined,room: string | undefined,now: number) {
    if(room!==this.room){this.clear();this.room=room}
    if(!frame||!spawn||!room){this.clear();return}
    const placement=cinemaScreenPose(spawn)
    this.mesh.position.copyFromFloats(placement.position[0],placement.position[1],-placement.position[2])
    const [x,y,z,w]=placement.rotation
    this.mesh.rotationQuaternion=new Quaternion(-x,-y,z,w)
    const changed=frame.source!==this.source||frame.revision!==this.revision||frame.fit!==this.fit||frame.zoom!==this.zoom
    const source=frame.source
    const video=source instanceof HTMLVideoElement
    const time=video?source.currentTime:-1
    if(!changed&&(!video||time===this.time||now-this.last<1000/24))return
    const rect=cinemaImageRect(frame.width,frame.height,WIDTH,HEIGHT,frame.fit,frame.zoom)
    if(!rect){this.clear();return}
    try {
      const ctx=this.texture.getContext()
      ctx.fillStyle='#000';ctx.fillRect(0,0,WIDTH,HEIGHT)
      ctx.drawImage(frame.source,rect.x,rect.y,rect.width,rect.height)
      this.texture.update()
      this.source=frame.source;this.revision=frame.revision;this.fit=frame.fit;this.zoom=frame.zoom;this.time=time;this.last=now
      this.mesh.setEnabled(true)
      this.canvas.dataset.cinemaVisible='true';this.canvas.dataset.cinemaFit=frame.fit
    } catch {this.clear()}
  }
  dispose(){this.clear();this.mesh.dispose();this.surface.dispose(false,false);this.texture.dispose()}
}
