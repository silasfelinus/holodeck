import { Ray, Vector3, type AbstractMesh, type Scene } from '@babylonjs/core'
import { FamiliarMotion, type FamiliarDirection, type FamiliarPlayer } from '../../../packages/hidden-worlds/familiar-motion.ts'
import { sampleMotion, type V3 } from '../../../packages/hidden-worlds/plumber-motion.ts'
import { catRoomRoam } from '../../../packages/hidden-worlds/cat-room-starter.ts'
import { DebbieAvatar } from './debbieAvatar.ts'

export class DebbieFamiliar {
  private avatar?: DebbieAvatar
  private request?: AbortController
  private status='Off'
  private failed=false
  private enabled=false
  private opted=false
  private surfaceFrame?: FamiliarPlayer
  private elapsed=0
  private roamed=0
  private readonly movement=new FamiliarMotion()
  private readonly floorRay=new Ray(Vector3.Zero(),Vector3.Down(),1.3)
  private readonly wallRay=new Ray(Vector3.Zero(),Vector3.Forward(),1)
  constructor(private scene:Scene, private canvas:HTMLCanvasElement, private floors:readonly AbstractMesh[],private changed:()=>void, private pathClear:(place:string,from:V3,to:V3)=>boolean) {}

  private present(status:string){
    if(this.status===status)return
    this.status=status
    this.canvas.dataset.familiar=status
    this.changed()
  }
  view(){return {enabled:this.enabled,manual:this.movement.mode==='manual',status:this.status,available:!!this.surfaceFrame}}
  toggle(){
    if(!this.surfaceFrame&&!this.enabled)return
    this.opted=true
    this.enabled=!this.enabled
    if(this.enabled)this.failed=false
    this.movement.setMode(this.enabled?'follow':'off')
    if(!this.enabled){this.avatar?.hide();this.present('Off')}
    else this.present(this.avatar?'Following':'Loading Debbie')
    this.changed()
  }
  control(){
    if(!this.enabled||!this.surfaceFrame||!this.movement.position)return
    this.movement.setMode(this.movement.mode==='manual'?'follow':'manual')
    this.present(this.movement.mode==='manual'?'Manual control':'Following')
  }
  step(direction:FamiliarDirection){
    if(this.surfaceFrame)this.movement.command(direction,this.surfaceFrame,this.surface)
  }
  clear(){
    this.enabled=false;this.opted=true
    this.movement.setMode('off')
    this.avatar?.hide()
    this.present('Off')
  }

  // Use actual virtual walkable meshes. The headset boundary is never consulted.
  private readonly surface=(x:number,z:number,from?:V3):V3|null=>{
    const base=from??this.surfaceFrame?.position
    if(!base)return null
    const [ox,y,oz]=base
    this.floorRay.origin.copyFromFloats(x,y+.45,z)
    const floor=this.scene.pickWithRay(this.floorRay,m=>m.isEnabled()&&this.floors.includes(m))
    if(!floor?.hit||!floor.pickedPoint||Math.abs(floor.pickedPoint.y-y)>.35)return null
    const dx=x-ox,dz=z-oz,dist=Math.hypot(dx,dz)
    if(dist>.001){
      this.wallRay.origin.copyFromFloats(ox,y+.24,oz)
      this.wallRay.direction.copyFromFloats(dx/dist,0,dz/dist)
      this.wallRay.length=dist+.24
      if(this.scene.pickWithRay(this.wallRay,m=>m.isEnabled()&&m.checkCollisions&&!this.floors.includes(m))?.hit)return null
    }
    const target:V3=[x,floor.pickedPoint.y,z]
    if(this.surfaceFrame&&!this.pathClear(this.surfaceFrame.place,base,target))return null
    return target
  }

  private load(){
    if(this.avatar||this.request||this.failed)return
    const request=new AbortController()
    this.request=request
    void DebbieAvatar.load(undefined,this.scene,()=>!this.scene.isDisposed&&!request.signal.aborted,request.signal)
      .then(avatar=>{if(avatar)this.avatar=avatar})
      .catch(()=>{if(!request.signal.aborted){this.failed=true;if(this.enabled)this.present('Debbie unavailable')}})
      .finally(()=>{if(this.request===request)this.request=undefined})
  }

  update(frame:FamiliarPlayer|undefined, showCat:boolean, delta:number){
    const old=this.surfaceFrame
    this.surfaceFrame=frame
    if(!!old!==!!frame)this.changed()
    const preview=!!frame&&showCat&&!this.opted
    if(!frame||(!this.enabled&&!preview)){
      if(!frame&&this.enabled){this.movement.setMode('follow');this.movement.reset();this.present('Paused here')}
      this.avatar?.hide()
      delete this.canvas.dataset.catResident
      delete this.canvas.dataset.familiarMotion
      return
    }
    if(!this.avatar){
      this.load()
      return
    }
    const dt=Math.min(.05,Math.max(0,delta/1000))
    this.elapsed+=dt
    if(preview)this.roamed+=dt
    const state=preview?catRoomRoam(this.roamed):this.movement.advance(frame,this.surface,dt)
    if(!state){this.avatar.hide();this.present('Waiting for clear floor');return}
    const clip=this.avatar.draw(state.motion,sampleMotion(state.motion,this.elapsed),state.position,state.yaw,dt)
    if(this.enabled)this.present(this.movement.mode==='manual'?'Manual control':'Following')
    if(showCat&&clip)this.canvas.dataset.catResident=clip
    else delete this.canvas.dataset.catResident
    // Test/diagnostic indicates motion and place, never a viewer position or account ID.
    this.canvas.dataset.familiarMotion=state.motion
  }
}
