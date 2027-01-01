import { TabletAnimation, type AnimateAction } from './animateTablet.ts'
import { Ray, Vector3, type AbstractMesh, type Scene } from '@babylonjs/core'
import { FamiliarMotion, type FamiliarDirection, type FamiliarPlayer } from '../../../packages/hidden-worlds/familiar-motion.ts'
import { sampleMotion, type V3 } from '../../../packages/hidden-worlds/plumber-motion.ts'
import { FAMILIAR_DEFAULT_SIZE, FAMILIAR_HEIGHTS, familiarBody, familiarPathFits } from '../../../packages/hidden-worlds/familiar-clearance.ts'
import { catRoomRoam } from '../../../packages/hidden-worlds/cat-room-starter.ts'
import { PoseStudio } from './poseStudioTablet.ts'
import { DebbieAvatar } from './debbieAvatar.ts'
import { AR_LAYER } from './arControl.ts'

export const AR_FAMILIAR_PLACE = 'ar-floor-preview'

export class DebbieFamiliar {
  private avatar?: DebbieAvatar
  private request?: AbortController
  private portraitImage?: ImageData
  private portraitState: 'idle'|'requested'|'rendering'|'complete'='idle'
  readonly animate = new TabletAnimation()
  readonly poseStudio = new PoseStudio((()=>{try{return localStorage}catch{return undefined}})())
  private position?: {position:V3;yaw:number}
  private status='Off'
  private failed=false
  private enabled=false
  private opted=false
  private ar=false
  private arPose?: {position:V3;yaw:number;motion:'idle'}
  private surfaceFrame?: FamiliarPlayer
  private elapsed=0
  private roamed=0
  private size=FAMILIAR_DEFAULT_SIZE
  private heightNotice=''
  private readonly movement=new FamiliarMotion()
  private readonly floorRay=new Ray(Vector3.Zero(),Vector3.Down(),1.3)
  private readonly wallRay=new Ray(Vector3.Zero(),Vector3.Forward(),1)
  constructor(private scene:Scene, private canvas:HTMLCanvasElement, private floors:readonly AbstractMesh[],private changed:()=>void, private pathClear:(place:string,from:V3,to:V3,height:number)=>boolean) {}

  private present(status:string){
    if(this.status===status)return
    this.status=status
    this.canvas.dataset.familiar=status
    this.changed()
  }
  view(){return {enabled:this.enabled,manual:this.movement.mode==='manual',status:this.status,available:!!this.surfaceFrame||this.ar,ar:this.ar,canControl:!!this.surfaceFrame&&!this.ar,height:this.height,heightNotice:this.heightNotice,
    smaller:this.size>0,larger:this.size<FAMILIAR_HEIGHTS.length-1}}
  setAr(active:boolean){
    if(active===this.ar)return
    this.stopAnimate(true)
    this.ar=active
    this.update(undefined,false,0)
    this.changed()
  }
  canPose(){return !!(this.enabled&&this.surfaceFrame&&this.avatar&&this.position)}
  bubbleContact(){
    if(!this.enabled||!this.position||!this.avatar)return undefined
    const [x,y,z]=this.position.position
    return {at:[x,y+this.height*.55,z] as V3,reach:this.height*.34}
  }
  private get height(){return FAMILIAR_HEIGHTS[this.size]!}
  changeHeight(step:-1|1){
    const next=this.size+step, height=FAMILIAR_HEIGHTS[next]
    if(height===undefined)return
    const position=this.movement.position
    if(position&&this.surfaceFrame&&!this.ar&&step>0&&!this.fits(position,position,height)){
      this.heightNotice='Not enough room to grow here'
      this.changed()
      return
    }
    this.size=next
    this.canvas.dataset.familiarHeight=String(Math.round(height/.0254))
    this.heightNotice=''
    this.avatar?.setHeight(height)
    this.changed()
  }
  toggle(){
    if(!this.surfaceFrame&&!this.enabled&&!this.ar)return
    this.opted=true
    this.enabled=!this.enabled
    if(this.enabled)this.failed=false
    this.movement.setMode(this.enabled?'follow':'off')
    if(!this.enabled){this.stopAnimate(true);this.arPose=undefined;this.poseStudio.close();this.avatar?.hide();this.present('Off')}
    else this.present(!this.surfaceFrame&&this.ar?'Waiting for tracked floor':this.avatar?'Following':'Loading Debbie')
    this.changed()
  }
  control(){
    if(!this.enabled||!this.surfaceFrame||this.ar||!this.movement.position)return
    this.movement.setMode(this.movement.mode==='manual'?'follow':'manual')
    this.present(this.movement.mode==='manual'?'Manual control':'Following')
  }
  step(direction:FamiliarDirection){
    if(this.surfaceFrame&&!this.ar)this.movement.command(direction,this.surfaceFrame,this.surface)
  }
  clear(){
    this.stopAnimate(true)
    this.poseStudio.close();this.position=undefined;this.arPose=undefined
    delete this.canvas.dataset.familiarPose
    this.enabled=false;this.opted=true
    this.size=FAMILIAR_DEFAULT_SIZE;this.heightNotice='';this.avatar?.setHeight(this.height)
    delete this.canvas.dataset.familiarHeight
    this.movement.setMode('off')
    this.avatar?.hide()
    this.present('Off')
  }

  private fits(from:V3,to:V3,height:number) {
    return familiarPathFits(from,to,height,(a,b)=>{
      const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],length=Math.hypot(dx,dy,dz)
      if(length<1e-6)return true
      this.wallRay.origin.copyFromFloats(...a)
      this.wallRay.direction.copyFromFloats(dx/length,dy/length,dz/length)
      this.wallRay.length=length
      return !this.scene.pickWithRay(this.wallRay,m=>m.isEnabled()&&
        (this.floors.includes(m)?dy>0:m.checkCollisions),true)?.hit
    })&&(!this.surfaceFrame||this.pathClear(this.surfaceFrame.place,from,to,height))
  }

  // Use actual virtual walkable meshes. The headset boundary is never consulted.
  private readonly surface=(x:number,z:number,from?:V3):V3|null=>{
    const base=from??this.surfaceFrame?.position
    if(!base)return null
    const y=base[1], step=familiarBody(this.height).step
    this.floorRay.origin.copyFromFloats(x,y+step+.005,z)
    this.floorRay.length=step*2+.01
    const floor=this.scene.pickWithRay(this.floorRay,m=>m.isEnabled()&&this.floors.includes(m))
    if(!floor?.hit||!floor.pickedPoint)return null
    const target:V3=[x,floor.pickedPoint.y,z]
    return this.fits(base,target,this.height)?target:null
  }

  // local-floor supplies elevation, not a walkable polygon. Show a stationary
  // companion preview; never route her through unregistered furniture or walls.
  private arPlacement(frame:FamiliarPlayer){
    if(this.arPose)return this.arPose
    const [x,y,z]=frame.position, sin=Math.sin(frame.yaw), cos=Math.cos(frame.yaw)
    return this.arPose={position:[x+1.25*sin+.4*cos,y,z+1.25*cos-.4*sin],yaw:frame.yaw+Math.PI,motion:'idle'}
  }

  animatePress(action: AnimateAction) {
    if(action==='stop'){this.stopAnimate();return}
    if(!this.canPose())return
    if(action==='actor'||action==='Idle'||action==='Walk'){
      this.stopAnimate()
      this.animate.select(action)
    } else if(action==='preview'||action==='play'){
      this.poseStudio.close()
      this.animate.start(action==='preview'?'preview':'loop',this.avatar?.approvedClipSeconds(this.animate.clip)??0)
    }
    this.changed()
  }
  stopAnimate(reset = false) {
    const active = reset?this.animate.reset():this.animate.stop()
    this.avatar?.stopApprovedClip()
    delete this.canvas.dataset.familiarAnimateClip
    delete this.canvas.dataset.familiarAnimateFrame
    if(active)this.changed()
  }

  portrait() { return this.portraitImage }
  preparePortrait() {
    if (this.portraitState!=='idle') return
    this.portraitState='requested'
    if (this.avatar) this.capturePortrait()
    else this.load()
  }
  private capturePortrait() {
    if (!this.avatar||this.portraitState!=='requested') return
    this.portraitState='rendering'
    void this.avatar.familiarPortrait().then(picture=>{
      if (picture&&!this.scene.isDisposed) { this.portraitImage=picture; this.changed() }
    }).catch(()=>{}).finally(()=>{ this.portraitState='complete' })
  }
  private load(){
    if(this.avatar||this.request||this.failed)return
    const request=new AbortController()
    this.request=request
    void DebbieAvatar.load(undefined,this.scene,()=>!this.scene.isDisposed&&!request.signal.aborted,request.signal)
      .then(avatar=>{if(avatar){avatar.includeLayer(AR_LAYER);this.avatar=avatar;this.capturePortrait()}})
      .catch(()=>{if(!request.signal.aborted){this.failed=true;if(this.enabled)this.present('Debbie unavailable')}})
      .finally(()=>{if(this.request===request)this.request=undefined})
  }

  update(frame:FamiliarPlayer|undefined, showCat:boolean, delta:number){
    const old=this.surfaceFrame
    this.surfaceFrame=frame
    if(old?.place!==frame?.place||!frame&&this.animate.mode)this.stopAnimate(true)
    if(old?.place!==frame?.place&&this.poseStudio.active){
      this.poseStudio.close();this.position=undefined;this.changed()
    }
    if(!!old!==!!frame)this.changed()
    const preview=!!frame&&showCat&&!this.opted
    if(!frame||(!this.enabled&&!preview)){
      this.position=undefined;this.arPose=undefined
      const hadStudio=this.poseStudio.active
      this.poseStudio.close()
      if(hadStudio)this.changed()
      delete this.canvas.dataset.familiarPose
      if(!frame&&this.enabled){this.movement.setMode('follow');this.movement.reset();this.present(this.ar?'Waiting for tracked floor':'Paused here')}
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
    const active=this.animate.mode
    if(active&&this.canPose()&&this.position){
      const sample=this.animate.sample(dt)
      if(sample){
        const frame=this.avatar.drawApprovedClip(sample.clip,sample.phase,this.position.position,this.position.yaw)
        if(frame!==undefined){
          this.canvas.dataset.familiarAnimateClip=sample.clip
          this.canvas.dataset.familiarAnimateFrame=frame.toFixed(2)
          this.canvas.dataset.familiarMotion='animate'
          return
        }
      }
      this.stopAnimate()
      this.changed()
    } else if(active) this.stopAnimate(true)
    const wasPlaying=this.poseStudio.isPlaying
    const pose=this.canPose()&&this.poseStudio.sample(dt)
    if(wasPlaying&&!this.poseStudio.isPlaying)this.changed()
    if(pose&&this.position){
      const [x,,z]=this.position.position
      const yaw=frame ? Math.atan2(frame.position[0]-x,frame.position[2]-z) : this.position.yaw
      const joints=this.avatar.drawFamiliarPose(pose,this.position.position,yaw)
      // A non-personal diagnostic for the renderer integration tests.
      this.canvas.dataset.familiarPose=String(joints)
      this.canvas.dataset.familiarMotion='pose'
      return
    }
    delete this.canvas.dataset.familiarPose
    this.elapsed+=dt
    if(preview)this.roamed+=dt
    const state=this.ar?this.arPlacement(frame):preview?catRoomRoam(this.roamed):this.movement.advance(frame,this.surface,dt)
    if(!state){this.position=undefined;this.avatar.hide();this.present('Waiting for clear floor');return}
    this.position={position:[...state.position],yaw:state.yaw}
    this.avatar.setHeight(preview?FAMILIAR_HEIGHTS[FAMILIAR_DEFAULT_SIZE]:this.height)
    const clip=this.avatar.draw(state.motion,sampleMotion(state.motion,this.elapsed),state.position,state.yaw,dt)
    if(this.enabled)this.present(this.ar?'On tracked floor':this.movement.mode==='manual'?'Manual control':'Following')
    if(showCat&&clip)this.canvas.dataset.catResident=clip
    else delete this.canvas.dataset.catResident
    // Test/diagnostic indicates motion and place, never a viewer position or account ID.
    this.canvas.dataset.familiarMotion=state.motion
  }
}
