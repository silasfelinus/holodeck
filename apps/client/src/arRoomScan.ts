import { Color3, MeshBuilder, Vector3, type LinesMesh, type Scene } from '@babylonjs/core'
import { encodeQuestOutlineCapture, readRoomScan, type RoomScanSample, type ScanFrame } from '../../../packages/hidden-worlds/room-scan-preview.ts'
import { AR_LAYER } from './arControl.ts'

export class ArRoomScan {
  private enabled=false
  private mesh?: LinesMesh
  private stamp=''
  private label=''
  private lastRead=-Infinity
  private sample?: RoomScanSample
  private captureReady=false
  private reference?: XRReferenceSpace
  private readonly reset = () => this.invalidate()
  constructor(private scene:Scene,private canvas:HTMLCanvasElement,private refresh:()=>void, private captured:(json:string,count:number)=>void) {}

  control() { return { label:this.label||'Start Room Scan', press:()=>this.toggle(), canSave:this.captureReady, save:()=>this.save() } }

  private save() {
    if (!this.enabled || !this.sample || performance.now()-this.lastRead > 1500) return
    const data=encodeQuestOutlineCapture(this.sample)
    if (!data) return
    this.captured(data,this.sample.outlines.length)
    this.enabled=false
    this.invalidate()
    this.set('Exit AR to download')
  }
  private set(label:string) {
    if (label===this.label) return
    this.label=label
    this.canvas.dataset.arRoomScan=label||'off'
    this.refresh()
  }

  private toggle() {
    if (this.enabled) {this.clear();return}
    this.enabled=true
    this.set('Reading room…')
  }

  invalidate() {
    this.mesh?.dispose();this.mesh=undefined;this.stamp='';this.lastRead=-Infinity
    this.sample=undefined; this.captureReady=false
    if (this.enabled) this.set('Tracking paused')
  }

  clear() {
    const wasReady=this.captureReady
    this.enabled=false;this.invalidate();this.set('')
    this.reference?.removeEventListener('reset',this.reset);this.reference=undefined
    if (wasReady) this.refresh()
  }

  frame(frame:XRFrame,ref:XRReferenceSpace,scale:number,visible:boolean) {
    if (!this.enabled) return
    if (!visible||!ref) {this.invalidate();return}
    if (ref!==this.reference) {
      this.reference?.removeEventListener('reset',this.reset)
      this.invalidate();this.reference=ref;ref.addEventListener('reset',this.reset)
    }
    const now=performance.now()
    if (now-this.lastRead<150) return
    this.lastRead=now
    const sample=readRoomScan(frame as ScanFrame<XRSpace,XRReferenceSpace>,ref)
    this.sample=sample
    const ready=sample.outlines.length > 0
    if (ready!==this.captureReady) { this.captureReady=ready;this.refresh() }
    const stamp=JSON.stringify([scale,sample.outlines])
    if (stamp!==this.stamp) {
      this.mesh?.dispose();this.mesh=undefined
      if (sample.outlines.length) {
        const sign=this.scene.useRightHandedSystem?1:-1
        const lines=sample.outlines.map(({vertices})=>[...vertices,vertices[0]!].map(([x,y,z])=>new Vector3(x*scale,y*scale,z*scale*sign)))
        this.mesh=MeshBuilder.CreateLineSystem('room-scan-outline',{lines},this.scene)
        this.mesh.layerMask=AR_LAYER
        this.mesh.color=Color3.FromHexString('#86dcff')
        this.mesh.isPickable=false
        this.mesh.alpha=.7
      }
      this.stamp=stamp
    }
    const planes=sample.planes==='unavailable'?'No plane access':sample.planes+' planes'
    const meshes=sample.meshes==='unavailable'?'no mesh access':sample.meshes+' meshes'
    this.set(planes+' · '+meshes+(sample.truncated?' (limited)':''))
  }
}
