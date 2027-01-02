import { TabletAnimation, type AnimateAction } from './animateTablet.ts'
import type { AbstractMesh, Ray, Scene, Vector3 } from '@babylonjs/core'
import { FamiliarMotion, type FamiliarDirection, type FamiliarPlayer } from '../../../packages/hidden-worlds/familiar-motion.ts'
import { FamiliarMind } from '../../../packages/hidden-worlds/familiar-mind.ts'
import { HERO_HEIGHT, sampleMotion, type V3 } from '../../../packages/hidden-worlds/plumber-motion.ts'
import { FAMILIAR_DEFAULT_SIZE, FAMILIAR_HEIGHTS } from '../../../packages/hidden-worlds/familiar-clearance.ts'
import { catRoomRoam } from '../../../packages/hidden-worlds/cat-room-starter.ts'
import { PoseHandlesXR, type PoseHandXR } from './poseHandlesXR.ts'
import { PoseStudio } from './poseStudioTablet.ts'
import { DebbieAvatar } from './debbieAvatar.ts'
import { DEBBIE_MOVES, DEBBIE_TEMPER } from './debbieMoves.ts'
import { FamiliarGround, pressed, touches } from './familiarGround.ts'
import type { FamiliarControls } from './familiarTablet.ts'
import { AR_LAYER } from './arControl.ts'

export const AR_FAMILIAR_PLACE = 'ar-floor-preview'

export class DebbieFamiliar implements FamiliarControls {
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
  private surfaceFrame?: FamiliarPlayer
  private elapsed=0
  private roamed=0
  private size=FAMILIAR_DEFAULT_SIZE
  private heightNotice=''
  private readonly movement=new FamiliarMotion(new FamiliarMind(DEBBIE_TEMPER,DEBBIE_MOVES))
  private readonly ground:FamiliarGround
  private readonly handles:PoseHandlesXR
  private poseYaw?:number
  /** The player's hands this frame, in a headset. */
  hands:readonly Vector3[]=[]
  constructor(private scene:Scene, private canvas:HTMLCanvasElement, floors:readonly AbstractMesh[],private changed:()=>void, pathClear:(place:string,from:V3,to:V3,height:number)=>boolean, others?:()=>readonly {at:V3;reach:number}[]) {
    this.ground=new FamiliarGround(scene,floors,pathClear,others)
    this.handles=new PoseHandlesXR(scene,this.poseStudio,canvas,changed)
    scene.onDisposeObservable.addOnce(()=>this.handles.dispose())
    // A flip needs headroom. Without a map of the room there is none to be sure of.
    this.movement.allowed=(move,at)=>move.id!=='backflip'||!this.ar&&this.ground.fits(at,at,this.height*1.7)
  }

  wantsPoseHands(){return this.poseStudio.active||this.handles.ownsGrip}
  poseHands(inVR:boolean,hands:readonly PoseHandXR[]){
    if(this.poseStudio.spatial!==inVR){this.poseStudio.spatial=inVR;this.changed()}
    if(!inVR){this.handles.end();return}
    return this.handles.frame(hands)
  }

  private present(status:string){
    if(this.status===status)return
    this.status=status
    this.canvas.dataset.familiar=status
    this.changed()
  }
  view(){return {enabled:this.enabled,ar:this.ar,name:'Debbie Danger',out:this.enabled,status:this.enabled?this.status:'Tap to call',
    available:!!this.surfaceFrame||this.ar,manual:this.movement.mode==='manual',canControl:this.enabled&&!!this.surfaceFrame&&!this.ar,
    height:this.height,heightNotice:this.heightNotice,smaller:this.size>0,larger:this.size<FAMILIAR_HEIGHTS.length-1,pose:this.canPose(),
    note:!this.surfaceFrame&&!this.ar?'Familiars wait outside while you are in here.':this.ar?'In your own room she keeps to one spot for now.':
      this.movement.mode==='manual'?'You steer. She stops at walls.':'She goes where she likes and comes when you call.'}}
  setAr(active:boolean){
    if(active===this.ar)return
    this.stopAnimate(true)
    this.ar=active
    this.update(undefined,false,0)
    this.changed()
  }
  get out(){return this.enabled}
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
    if(position&&this.surfaceFrame&&!this.ar&&step>0&&!this.ground.fits(position,position,height)){
      this.heightNotice='Not enough room to grow here'
      this.changed()
      return
    }
    this.size=next
    this.ground.height=height;this.movement.size=height/HERO_HEIGHT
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
    this.movement.setMode(this.enabled?'free':'off')
    if(!this.enabled){this.stopAnimate(true);this.poseStudio.close();this.avatar?.hide();this.present('Off')}
    else this.present(!this.surfaceFrame&&this.ar?'Waiting for tracked floor':this.avatar?this.movement.word:'Loading Debbie')
    this.changed()
  }
  control(){
    if(!this.enabled||!this.surfaceFrame||this.ar||!this.movement.position)return
    this.movement.setMode(this.movement.mode==='manual'?'free':'manual')
    this.present(this.movement.mode==='manual'?'Manual control':this.movement.word)
  }
  /** She comes, whatever she was doing. In passthrough she takes her place beside you again. */
  call(){
    if(!this.enabled||!this.surfaceFrame)return
    this.stopAnimate();this.poseStudio.close()
    if(this.ar)this.stand(this.surfaceFrame)
    this.movement.call()
    this.changed()
  }
  /** True when a pointer on the page was pressed on her. */
  touch(ray:Ray,wall=Infinity){
    if(!this.enabled||!this.position||!pressed(this.position.position,this.height,ray,wall))return false
    this.movement.stroke()
    return true
  }
  step(direction:FamiliarDirection){
    if(this.surfaceFrame&&!this.ar)this.movement.command(direction,this.surfaceFrame,this.ground.surface)
  }
  clear(){
    this.stopAnimate(true)
    this.poseStudio.close();this.position=undefined
    delete this.canvas.dataset.familiarPose
    this.enabled=false;this.opted=true
    this.size=FAMILIAR_DEFAULT_SIZE;this.ground.height=this.height;this.movement.size=1;this.heightNotice='';this.avatar?.setHeight(this.height)
    delete this.canvas.dataset.familiarHeight
    this.movement.setMode('off')
    this.avatar?.hide()
    this.present('Off')
  }

  // local-floor supplies elevation, not a walkable polygon. She keeps to one spot of
  // it and never walks through unregistered furniture or walls.
  private stand(frame:FamiliarPlayer){
    const [x,y,z]=frame.position, sin=Math.sin(frame.yaw), cos=Math.cos(frame.yaw)
    this.movement.set([x+1.25*sin+.4*cos,y,z+1.25*cos-.4*sin],frame.yaw+Math.PI,frame.place)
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
    this.surfaceFrame=this.ground.frame=frame
    if(old?.place!==frame?.place||!frame&&this.animate.mode)this.stopAnimate(true)
    if(old?.place!==frame?.place&&this.poseStudio.active){
      this.poseStudio.close();this.position=undefined;this.changed()
    }
    if(!!old!==!!frame)this.changed()
    if(!this.poseStudio.canGrab||!this.canPose())this.handles.hide()
    if(!this.poseStudio.active||!this.poseStudio.spatial)this.poseYaw=undefined
    const preview=!!frame&&showCat&&!this.opted
    if(!frame||(!this.enabled&&!preview)){
      this.position=undefined
      const hadStudio=this.poseStudio.active
      this.poseStudio.close()
      if(hadStudio)this.changed()
      delete this.canvas.dataset.familiarPose
      if(!frame&&this.enabled){this.movement.setMode('free');this.movement.reset();this.present(this.ar?'Waiting for tracked floor':'Paused here')}
      this.avatar?.hide()
      delete this.canvas.dataset.catResident
      delete this.canvas.dataset.familiarMotion
      delete this.canvas.dataset.familiarDoing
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
      if(this.poseStudio.spatial)this.poseYaw??=yaw
      const joints=this.avatar.drawFamiliarPose(pose,this.position.position,this.poseYaw??yaw)
      this.handles.draw(this.avatar.familiarPoseBones(),this.height)
      // A non-personal diagnostic for the renderer integration tests.
      this.canvas.dataset.familiarPose=String(joints)
      this.canvas.dataset.familiarMotion='pose'
      return
    }
    delete this.canvas.dataset.familiarPose
    this.elapsed+=dt
    if(preview)this.roamed+=dt
    if(preview) {
      const roam=catRoomRoam(this.roamed)
      this.position={position:roam.position,yaw:roam.yaw}
      this.avatar.setHeight(FAMILIAR_HEIGHTS[FAMILIAR_DEFAULT_SIZE])
      this.canvas.dataset.catResident=this.avatar.draw(roam.motion,sampleMotion(roam.motion,this.elapsed),roam.position,roam.yaw,dt)??''
      this.canvas.dataset.familiarMotion=roam.motion
      return
    }
    if(this.ar&&!this.movement.position)this.stand(frame)
    if(this.position&&touches(this.position.position,this.height,this.hands))this.movement.stroke()
    const state=this.movement.advance(frame,this.ar?null:this.ground.surface,dt)
    if(!state){this.position=undefined;this.avatar.hide();this.present('Waiting for clear floor');return}
    this.position={position:[...state.position],yaw:state.yaw}
    const clip=this.avatar.drawLife(state,dt,this.height)
    this.present(this.movement.mode==='manual'?'Manual control':this.movement.word)
    if(showCat&&clip)this.canvas.dataset.catResident=clip
    else delete this.canvas.dataset.catResident
    // Test/diagnostic indicates motion and place, never a viewer position or account ID.
    this.canvas.dataset.familiarMotion=state.gait==='still'?'idle':'run'
    if(this.canvas.dataset.familiarDoing!==clip)this.canvas.dataset.familiarDoing=clip
  }
}
