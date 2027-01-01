import { Color3, MeshBuilder, Vector3, type LinesMesh, type Scene } from '@babylonjs/core'
import { readRoomScan, type ScanFrame } from '../../../packages/hidden-worlds/room-scan-preview.ts'
import { captureQuestRoom, locatedRoomMeshes, roomMeshPreview } from '../../../packages/hidden-worlds/room-scan-mesh.ts'
import { AR_LAYER } from './arControl.ts'

type Capture = NonNullable<ReturnType<typeof captureQuestRoom>>

export class ArRoomScan {
  private enabled=false
  private mesh?: LinesMesh
  private stamp=''
  private label=''
  private lastRead=-Infinity
  private captureReady=false
  private pending=false
  private reference?: XRReferenceSpace
  private readonly reset = () => this.invalidate()
  constructor(private scene:Scene,private canvas:HTMLCanvasElement,private refresh:()=>void, private captured:(capture:Capture)=>void) {}

  control() {
    return { label:this.label||'Start Room Scan', press:()=>this.toggle(), canSave:this.captureReady&&!this.pending,
      save:()=>{ if(this.enabled&&this.captureReady){this.pending=true;this.set('Reading room geometry')} } }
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
    this.set('Reading room.')
  }
  invalidate() {
    this.mesh?.dispose();this.mesh=undefined;this.stamp='';this.lastRead=-Infinity
    this.captureReady=false;this.pending=false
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
    if (!this.pending&&now-this.lastRead<350) return
    this.lastRead=now
    const scanFrame=frame as ScanFrame<XRSpace,XRReferenceSpace>
    const sample=readRoomScan(scanFrame,ref)
    const meshes=locatedRoomMeshes(scanFrame,ref)
    const ready=sample.outlines.length>0 || meshes.chunks.length>0
    if (ready!==this.captureReady) { this.captureReady=ready;this.refresh() }
    if (this.pending) {
      this.pending=false
      const capture=captureQuestRoom(sample,meshes)
      if(capture){
        this.captured(capture);this.enabled=false;this.invalidate();this.set('Exit AR to download')
      } else {
        this.captureReady=false
        this.set('No usable geometry to save')
      }
      return
    }
    const outlines = sample.outlines.map(({vertices})=>[...vertices,vertices[0]!])
    const edges = outlines.length ? outlines : roomMeshPreview(meshes.chunks)
    const stamp=JSON.stringify([scale,edges])
    if (stamp!==this.stamp) {
      this.mesh?.dispose();this.mesh=undefined
      if (edges.length) {
        const sign=this.scene.useRightHandedSystem?1:-1
        const lines=edges.map(edge=>edge.map(([x,y,z])=>new Vector3(x*scale,y*scale,z*scale*sign)))
        this.mesh=MeshBuilder.CreateLineSystem('room-scan-outline',{lines},this.scene)
        this.mesh.layerMask=AR_LAYER
        this.mesh.color=Color3.FromHexString('#86dcff')
        this.mesh.isPickable=false
        this.mesh.alpha=.7
      }
      this.stamp=stamp
    }
    const planes=sample.planes==='unavailable'?'No plane access':sample.planes+' planes'
    const meshLabel=sample.meshes==='unavailable'?'no mesh access':(meshes.chunks.length===sample.meshes?sample.meshes:meshes.chunks.length+'/'+sample.meshes)+' meshes'
    this.set(planes+' \u00b7 '+meshLabel+(sample.truncated?' (limited)':''))
  }
}
