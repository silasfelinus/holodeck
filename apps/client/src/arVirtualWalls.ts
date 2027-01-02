import { Color3, Color4, MeshBuilder, Vector3 } from '@babylonjs/core'
import type { LinesMesh, Scene } from '@babylonjs/core'
import { createRoomModel, type RoomPlane } from '../../../packages/hidden-worlds/room-model.ts'
import { VIRTUAL_ROOM_DEFAULT, distanceStep, virtualAnchor, virtualTrialWalls, type VirtualAnchor } from '../../../packages/hidden-worlds/virtual-toy-room.ts'
import type { Vec3 } from '../../../packages/toys/world.ts'
import type { VirtualWallAction, VirtualWallControl } from './arRoomTablet.ts'
import { AR_LAYER } from './arControl.ts'

/** Locally drawn virtual practice rectangles; never a scan or a player boundary. */
export class ArVirtualWalls {
  private distances={...VIRTUAL_ROOM_DEFAULT}
  private phase:'off'|'preview'|'active'='off'
  private page=false
  private available?:VirtualAnchor
  private anchor?:VirtualAnchor
  private ref?:XRReferenceSpace
  private blocked=false
  private mesh?:LinesMesh
  private told=''
  private walls:readonly RoomPlane[]=[]
  constructor(private scene:Scene,private canvas:HTMLCanvasElement,private refresh:()=>void){}
  get faces(){return this.phase==='active'?this.walls:undefined}
  frame(ref:XRReferenceSpace|undefined, eye:Vec3, direction:Vec3, floor:number|undefined,scale:number,realWall:boolean) {
    if(ref!==this.ref || (this.anchor&&(scale!==this.anchor.scale || floor!==undefined&&Math.abs(floor-this.anchor.at[1])>.10)))this.clear()
    this.ref=ref
    this.blocked=realWall
    this.available=ref&&floor!==undefined&&!realWall?virtualAnchor(eye,direction,floor,scale,this.scene.useRightHandedSystem):undefined
    // Head pitch can make a new capture unavailable; it must not change the existing pose.
    if(!ref || floor===undefined || realWall){this.clear();return}
    this.tell()
  }
  control():VirtualWallControl {
    return {page:this.page,phase:this.phase,distances:this.distances,canCapture:!!this.available,
      line:this.blocked?'A confirmed real wall is already in use.':this.phase==='active'?'Virtual · toys only. Not a walking boundary.':this.phase==='preview'?'Preview only. Check the outline, then confirm.':'Face your front wall position, then preview.',
      act:action=>this.act(action)}
  }
  private act(action:VirtualWallAction) {
    if(action.kind==='open'){this.page=true;this.tell();return}
    if(action.kind==='close'){this.page=false;this.tell();return}
    if(action.kind==='remove'){this.clear();return}
    if(action.kind==='capture'){
      if(!this.available)return
      this.anchor=this.available;this.phase='preview'
    }else if(action.kind==='confirm'){
      if(this.phase!=='preview'||!this.anchor||!this.ref||this.blocked)return
      this.phase='active'
    }else if(action.kind==='distance'){
      if(!action.delta)return
      if(this.phase==='active')this.phase='preview'
      this.distances={...this.distances,[action.side]:distanceStep(this.distances[action.side],action.delta)}
    }
    this.draw();this.tell()
  }
  private tell(){
    const {phase,blocked,distances,page}=this, canCapture=!!this.available
    const state=JSON.stringify({phase,blocked,distances,page,canCapture})
    if(state===this.told)return
    this.told=state
    if(this.ref)this.canvas.dataset.arVirtualWalls=state
    else delete this.canvas.dataset.arVirtualWalls
    this.refresh()
  }
  invalidate(){this.available=this.ref=undefined;this.clear()}
  clear(reset=false){
    this.phase='off';this.anchor=undefined;this.mesh?.dispose();this.mesh=undefined;this.walls=[]
    if(reset){this.page=false;this.available=this.ref=undefined;this.blocked=false;this.distances={...VIRTUAL_ROOM_DEFAULT}}
    this.tell()
  }
  private draw(){
    this.mesh?.dispose();this.mesh=undefined
    const a=this.anchor
    this.walls=a?virtualTrialWalls(a,this.distances):[]
    if(!a)return
    const {r,g,b}=Color3.FromHexString(this.phase==='active'?'#eb81ff':'#b89cde')
    const lines:Vector3[][]=[],colors:Color4[][]=[]
    const add=(v:Vec3[])=>{lines.push(v.map(p=>Vector3.FromArray(p))); colors.push(v.map(()=>new Color4(r,g,b,1)))}
    for(const face of createRoomModel({planes:[...this.walls]}).surfaces){
      const v=face.vertices
      // Outline and a sparse X identify a virtual plane; no opaque passthrough cover.
      add([...v,v[0]!]);add([v[0]!,v[2]!]);add([v[1]!,v[3]!])
    }
    this.mesh=MeshBuilder.CreateLineSystem('Virtual practice walls (toys only)',{lines,colors,useVertexAlpha:false},this.scene)
    this.mesh.layerMask=AR_LAYER;this.mesh.isPickable=false
  }
}
