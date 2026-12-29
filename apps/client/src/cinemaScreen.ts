import { Color3, DynamicTexture, MeshBuilder, StandardMaterial, Quaternion } from '@babylonjs/core'
import type { Node, Scene } from '@babylonjs/core'
import type { Pose } from '../../../packages/scene-protocol/index'
import { captionLines, cinemaImageRect, cinemaScreenPose } from './cinemaLayout'
import type { CinemaFit } from './cinemaLayout'
import { MediaStation } from './mediaStation'
import type { StationStyle } from './mediaStationLayout'
import { StereoVideoView } from './stereoScreen'
import type { StereoPlacement } from './stereoScreen'
import { isFlatVideo, isImmersive, presetIdOf } from './stereoVideo'
import type { StereoMode } from './stereoVideo'
export type CinemaFrame = { source: HTMLVideoElement | HTMLImageElement; bitmap?: ImageBitmap; width: number; height: number; fit: CinemaFit; zoom: number; revision?: number; caption?: string; stereo?: StereoMode }
const WIDTH=1024, HEIGHT=576
const CAPTION_FONT=34, CAPTION_LINE=42, CAPTION_WIDTH=WIDTH-120
// Captions are plain canvas text: legible from the couch on Quest 2 (34 px on
// a 576 px frame) and never parsed as markup.
function drawCaption(ctx: CanvasRenderingContext2D, text: string) {
  ctx.font='600 '+CAPTION_FONT+'px sans-serif'
  const lines=captionLines(text,line=>ctx.measureText(line).width,CAPTION_WIDTH)
  if(!lines.length)return
  const width=Math.min(WIDTH-40,Math.max(...lines.map(line=>ctx.measureText(line).width))+40)
  const height=lines.length*CAPTION_LINE+20
  const top=HEIGHT-24-height
  ctx.fillStyle='rgba(0,0,0,0.72)'
  ctx.fillRect((WIDTH-width)/2,top,width,height)
  ctx.fillStyle='#fff';ctx.textAlign='center';ctx.textBaseline='top'
  lines.forEach((line,i)=>ctx.fillText(line,WIDTH/2,top+10+i*CAPTION_LINE,WIDTH-60))
  ctx.textAlign='start';ctx.textBaseline='alphabetic'
}
export class CinemaScreen {
  private mesh: ReturnType<typeof MeshBuilder.CreatePlane>
  private surface: StandardMaterial
  private texture: DynamicTexture
  private last=-Infinity
  private source?: CinemaFrame['source']
  private revision?: number
  private bitmap?: ImageBitmap
  private fit?: CinemaFit
  private zoom?: number
  private caption?: string
  private time=-1
  private room?: string
  readonly station: MediaStation
  /** 3D and 180°/360° video (t-030); the flat plane below stays for 2D frames and photos. */
  readonly stereo: StereoVideoView
  constructor(scene: Scene, private readonly canvas: HTMLCanvasElement, style: StationStyle, overlayRoots: () => Node[] = () => []) {
    this.station=new MediaStation(scene,style)
    this.stereo=new StereoVideoView(scene,overlayRoots)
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
    this.source=undefined;this.bitmap=undefined;this.revision=undefined;this.fit=undefined;this.zoom=undefined;this.caption=undefined;this.time=-1;this.last=-Infinity
    this.mesh.setEnabled(false)
    this.canvas.dataset.cinemaVisible='false'
    this.stereo.hide();delete this.canvas.dataset.cinemaStereoSurfaces;delete this.canvas.dataset.cinemaStereo;this.canvas.dataset.cinemaImmersive="false"
  }
  /** `stage`: a theatre screen in a music world (theatre.ts) that a film in 3D shows on instead. */
  update(frame: CinemaFrame | undefined,spawn: Pose | undefined,room: string | undefined,now: number,stage?: StereoPlacement, mirror?: StereoPlacement) {
    if(room!==this.room){this.clear();this.room=room}
    // The station stands in every joined room, screen on or off.
    if(spawn&&room){this.station.place(cinemaScreenPose(spawn));this.canvas.dataset.mediaStation=this.station.style;this.canvas.dataset.mediaStationParts=String(this.station.partCount)}
    else {this.station.hide();delete this.canvas.dataset.mediaStation}
    if(!frame||!spawn||!room){this.clear();return}
    const placement=cinemaScreenPose(spawn)
    this.mesh.position.copyFromFloats(placement.position[0],placement.position[1],-placement.position[2])
    const [x,y,z,w]=placement.rotation
    this.mesh.rotationQuaternion=new Quaternion(-x,-y,z,w)
    const stereo=!isFlatVideo(frame.stereo)?frame.stereo:undefined
    if(stereo){
      // The flat plane gives way to the per-eye picture; the station's frame stays.
      if(this.source){const ctx=this.texture.getContext();ctx.fillStyle='#000';ctx.fillRect(0,0,WIDTH,HEIGHT);this.texture.update()}
      this.source=undefined;this.bitmap=undefined;this.revision=undefined;this.time=-1;this.last=-Infinity
      this.mesh.setEnabled(false)
      this.stereo.update(frame.source,stereo,stage??{position:this.mesh.position.clone(),rotation:this.mesh.rotationQuaternion.clone()},frame.caption,stage ? mirror : undefined)
      this.canvas.dataset.cinemaStereoSurfaces=String(this.stereo.surfaces)
      const live=this.stereo.showing
      this.canvas.dataset.cinemaVisible=live?'true':'false'
      this.canvas.dataset.cinemaStereo=live?presetIdOf(stereo)+(stereo.swap?':swap':''):'waiting'
      this.canvas.dataset.cinemaImmersive=live&&isImmersive(stereo)?'true':'false'
      this.canvas.dataset.cinemaCaption=frame.caption?'true':'false'
      return
    }
    delete this.canvas.dataset.cinemaStereoSurfaces
    if(this.stereo.showing){this.stereo.hide();delete this.canvas.dataset.cinemaStereo;this.canvas.dataset.cinemaImmersive='false'}
    const changed=frame.source!==this.source||frame.bitmap!==this.bitmap||frame.revision!==this.revision||frame.fit!==this.fit||frame.zoom!==this.zoom||(frame.caption??'')!==(this.caption??'')
    const source=frame.source
    const video=source instanceof HTMLVideoElement
    const time=video?source.currentTime:-1
    if(!changed&&(!video||time===this.time||now-this.last<1000/24))return
    const rect=cinemaImageRect(frame.width,frame.height,WIDTH,HEIGHT,frame.fit,frame.zoom)
    if(!rect){this.clear();return}
    try {
      const ctx=this.texture.getContext()
      ctx.fillStyle='#000';ctx.fillRect(0,0,WIDTH,HEIGHT)
      ctx.drawImage(frame.bitmap??frame.source,rect.x,rect.y,rect.width,rect.height)
      if(frame.caption)drawCaption(ctx as unknown as CanvasRenderingContext2D,frame.caption)
      this.texture.update()
      this.source=frame.source;this.bitmap=frame.bitmap;this.revision=frame.revision;this.fit=frame.fit;this.zoom=frame.zoom;this.caption=frame.caption;this.time=time;this.last=now
      this.mesh.setEnabled(true)
      this.canvas.dataset.cinemaVisible='true';this.canvas.dataset.cinemaFit=frame.fit
      this.canvas.dataset.cinemaCaption=frame.caption?'true':'false'
    } catch {this.clear()}
  }
  dispose(){this.clear();this.stereo.dispose();this.station.dispose();this.mesh.dispose();this.surface.dispose(false,false);this.texture.dispose()}
}
