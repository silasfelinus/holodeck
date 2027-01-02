// The body of any familiar: a rig, the clips it has, and a move for each thing the
// mind may ask for. It knows nothing of where to go or why.
import { Matrix, Quaternion, TransformNode, Vector3 } from '@babylonjs/core'
import type { AnimationGroup, AssetContainer } from '@babylonjs/core'
import type { V3 } from '../../../packages/hidden-worlds/plumber-motion.ts'
import type { FamiliarState } from '../../../packages/hidden-worlds/familiar-motion.ts'

export type BodyClip = Readonly<{
  name:string
  /** The stretch of the clip to use, from 0 to 1. Backwards is allowed. */
  range?:readonly [number,number]
  /** How long that stretch takes; its own length otherwise. */
  seconds?:number
  loop?:boolean
  /** Played once before it, such as sitting down. */
  intro?:string
}>
/** Turns in degrees about the body's own right, up and ahead, from arms hanging and legs straight. */
export type BodyPose = { turns?:Partial<Record<string,V3>>; lift?:number; tip?:V3 }
type RotationReference = Readonly<{
  phase:number; weight:number; bones:readonly string[]
}>
export type BodyMove = Readonly<{
  clip:BodyClip
  /** Soften selected native rotations toward a known quiet frame of this same clip. */
  quiet?:RotationReference
  /** Laid over the clip. `t` is in seconds, `part` from 0 to 1. */
  pose?:(t:number,part:number)=>BodyPose
  /** Leaps this high, in body heights. */
  hop?:number
  /** Seconds to melt into it. */
  ease?:number
  /** For a gait: metres covered in one cycle, by a body one metre tall. */
  stride?:number
  /** Leave the head to the clip. */
  head?:false
}>
export type BodyPlan = Readonly<{
  /** Height of the model as it was made, in its own units. */
  size:number
  /** The body's name for a joint, and the bone that is it. */
  joints:Readonly<Record<string,string>>
  /** Turn from the bone's rest to hanging loose, in degrees. */
  hang?:Readonly<Record<string,V3>>
  /** Neck first, head last. */
  head:readonly string[]
  /** How far the head turns and nods, in degrees. */
  neck?:Readonly<{turn:number;up:number;down:number}>
  moves:Readonly<Record<string,BodyMove>>
}>
type Bone={node:TransformNode;rest:Quaternion;axes:[Vector3,Vector3,Vector3];hang?:Quaternion}
type Kept=Map<TransformNode,{turn:Quaternion|null;at:Vector3}>
const RAD=Math.PI/180
const ease=(t:number)=>t*t*(3-2*t)
const wrap=(turn:number)=>Math.atan2(Math.sin(turn),Math.cos(turn))
const clamp=(n:number,low:number,high:number)=>Math.max(low,Math.min(high,n))

export class FamiliarBody {
  private readonly bones:TransformNode[]
  private readonly joints=new Map<string,Bone>()
  private readonly necks:TransformNode[]
  private readonly rest:Kept
  private readonly groups=new Map<string,AnimationGroup>()
  private readonly quietRotations=new Map<RotationReference,readonly [TransformNode,Matrix][]>()
  private readonly quietWorld=new Matrix()
  private readonly quietLocal=new Matrix()
  private readonly quietRotation=Quaternion.Identity()
  private playing?:AnimationGroup
  private key=''
  private seconds=Infinity
  private phase=0
  private from?:Kept
  private fromPivot={at:Vector3.Zero(),turn:Quaternion.Identity()}
  private blended=1
  private turned=0
  private nodded=0
  private looking=0
  /** Where the face points, as the head bone sees it. */
  private readonly ahead=Vector3.Forward()
  private speed=0
  private was?:V3
  private readonly parent=new Matrix()
  /** What is showing, for the tests and the tablet. */
  showing=''
  readonly plan:BodyPlan
  private readonly anchor:TransformNode
  private readonly pivot:TransformNode

  /** `anchor` stands on the floor and is turned; `pivot` inside it tips and lifts about the hips. */
  constructor(bank:AssetContainer,anchor:TransformNode,pivot:TransformNode,plan:BodyPlan) {
    this.plan=plan;this.anchor=anchor;this.pivot=pivot
    this.bones=[...new Set(bank.animationGroups.flatMap(group=>group.targetedAnimations
      .map(({target})=>target).filter((target):target is TransformNode=>target instanceof TransformNode)))]
    this.rest=this.keep()
    for(const group of bank.animationGroups)if(group.to>group.from&&group.targetedAnimations.length&&!this.groups.has(group.name))this.groups.set(group.name,group)
    for(const move of Object.values(plan.moves)){
      const reference=move.quiet,group=this.groups.get(move.clip.name)
      if(!reference||!group||this.quietRotations.has(reference))continue
      const frame=group.from+(group.to-group.from)*clamp(reference.phase,0,1)
      const targets:TransformNode[]=[]
      try {
        // Sample the native chain's orientation relative to the actor, not
        // to its twisting Idle spine. The hidden rig returns to rest below.
        for(const {target,animation} of group.targetedAnimations){
          if(!(target instanceof TransformNode)||!target.rotationQuaternion||animation.targetProperty!=='rotationQuaternion')continue
          const sample:unknown=animation.evaluate(frame)
          if(!(sample instanceof Quaternion))continue
          target.rotationQuaternion.copyFrom(sample)
          if(reference.bones.some(name=>target.name===name||target.name.endsWith(':'+name)))targets.push(target)
        }
        const back=anchor.computeWorldMatrix(true).clone().invert()
        const depth=(node:TransformNode)=>{let n=0;for(let parent=node.parent;parent;parent=parent.parent)n++;return n}
        targets.sort((a,b)=>depth(a)-depth(b))
        this.quietRotations.set(reference,targets.map(node=>[node,node.computeWorldMatrix(true).multiply(back)]))
      } finally {
        for(const [node,kept] of this.rest)if(kept.turn)node.rotationQuaternion?.copyFrom(kept.turn)
      }
    }
    const named=(name:string)=>this.bones.find(bone=>bone.name===name)??this.bones.find(bone=>bone.name.toLowerCase().endsWith(name.toLowerCase()))
    for(const [joint,name] of Object.entries(plan.joints)) {
      const node=named(name)
      if(!node?.rotationQuaternion)continue
      // The body's right, up and ahead as the bone sees them at rest. A mirrored rig turns the other way.
      const world=node.computeWorldMatrix(true).multiply(anchor.computeWorldMatrix(true).clone().invert())
      const sign=world.determinant()<0?-1:1, back=world.clone().invert()
      const axes=[Vector3.Right(),Vector3.Up(),Vector3.Forward()].map(axis=>Vector3.TransformNormal(axis,back).normalize().scale(sign)) as Bone['axes']
      const bone:Bone={node,rest:node.rotationQuaternion.clone(),axes}
      const hang=plan.hang?.[joint]
      if(hang)bone.hang=this.turn(bone,hang)
      this.joints.set(joint,bone)
    }
    this.necks=plan.head.flatMap(name=>{const node=named(name);return node?.rotationQuaternion?[node]:[]})
    const head=this.necks[this.necks.length-1]
    if(head)Vector3.TransformNormalToRef(anchor.computeWorldMatrix(true).getRow(2)!.toVector3(),head.computeWorldMatrix(true).clone().invert(),this.ahead)
  }

  has(clip:string){return this.groups.has(clip)}
  private turn(bone:Bone,[x,y,z]:V3) {
    return Quaternion.RotationAxis(bone.axes[1],y*RAD).multiply(Quaternion.RotationAxis(bone.axes[0],x*RAD)).multiply(Quaternion.RotationAxis(bone.axes[2],z*RAD))
  }
  private keep():Kept {
    return new Map(this.bones.map(node=>[node,{turn:node.rotationQuaternion?.clone()??null,at:node.position.clone()}]))
  }
  /** From here on, what shows now gives way to what comes. */
  private melt() {
    this.from=this.keep()
    this.fromPivot={at:this.pivot.position.clone(),turn:this.pivot.rotationQuaternion?.clone()??Quaternion.Identity()}
    this.blended=0
  }
  private length(group:AnimationGroup) {
    const rate=group.targetedAnimations[0]!.animation.framePerSecond
    return rate>0?(group.to-group.from)/rate:1
  }
  private show(group:AnimationGroup,part:number) {
    if(this.playing!==group) {
      this.playing?.stop()
      this.playing=group
      // Bones this clip leaves alone go back to rest, not to what the last clip did.
      for(const [node,kept] of this.rest){if(kept.turn)node.rotationQuaternion?.copyFrom(kept.turn);node.position.copyFrom(kept.at)}
      group.start(true)
      group.pause()
    }
    group.goToFrame(group.from+(group.to-group.from)*clamp(part,0,1))
  }

  draw(state:FamiliarState,dt:number,height:number) {
    const pivoting=state.turning?(state.turning>0?'turnRight':'turnLeft'):''
    const key=state.gait==='still'?state.move?.id??'stand':this.plan.moves[pivoting]?pivoting:state.gait
    const move=this.plan.moves[key]??this.plan.moves.stand!, clip=move.clip, gait=!!move.stride
    const moved=this.was?Math.hypot(state.position[0]-this.was[0],state.position[2]-this.was[2]):0
    if(dt>0)this.speed+=((moved<.3?moved/dt:0)-this.speed)*Math.min(1,dt*14)
    this.was=[...state.position]
    const again=key===this.key&&state.seconds<this.seconds-1e-6&&!gait&&!!state.move
    if(key!==this.key||again) {
      if(this.key)this.melt()
      // One gait runs into the next on the same foot.
      if(!(gait&&this.plan.moves[this.key]?.stride))this.phase=0
      this.key=key
    }
    this.seconds=state.seconds
    this.anchor.setEnabled(true)
    this.anchor.scaling.setAll(height/this.plan.size)
    this.anchor.position.copyFromFloats(...state.position)
    this.anchor.rotation.y=state.yaw

    const main=this.groups.get(clip.name), intro=clip.intro?this.groups.get(clip.intro):undefined
    let t=state.seconds, part=0
    if(intro&&t<this.length(intro))this.show(intro,t/this.length(intro))
    else if(main) {
      if(intro) {
        t-=this.length(intro)
        if(this.playing===intro)this.melt()
      }
      const [a,b]=clip.range??[0,1], lasts=clip.seconds??this.length(main)*Math.abs(b-a)
      if(gait) {
        const cycles=this.speed/Math.max(.05,move.stride!*height)
        this.phase=(this.phase+dt*clamp(cycles,.35/lasts,2.4/lasts))%1
        part=this.phase
      } else if(clip.loop) {
        this.phase=(this.phase+dt/lasts)%1
        part=this.phase
      } else part=Math.min(1,t/lasts)
      this.show(main,a+(b-a)*part)
    }
    if(move.quiet&&main&&this.playing===main){
      const weight=clamp(move.quiet.weight,0,1), anchor=this.anchor.computeWorldMatrix(true)
      for(const [node,reference] of this.quietRotations.get(move.quiet)??[]){
        const over=node.parent
        if(!(over instanceof TransformNode)||!node.rotationQuaternion)continue
        // Keep the bones' lengths, local positions and weights untouched.
        // Decomposing back in parent space also handles the mirrored glTF root.
        over.computeWorldMatrix(true).invertToRef(this.parent)
        reference.multiplyToRef(anchor,this.quietWorld)
        this.quietWorld.multiplyToRef(this.parent,this.quietLocal)
        if(this.quietLocal.decompose(undefined,this.quietRotation))
          Quaternion.SlerpToRef(node.rotationQuaternion,this.quietRotation,weight,node.rotationQuaternion)
      }
    }
    this.showing=key+':'+(this.playing?.name??'')
    const pose=move.pose?.(state.seconds,part)
    for(const [joint,turns] of Object.entries(pose?.turns??{})) {
      const bone=this.joints.get(joint)
      if(!bone||!turns)continue
      const turn=this.turn(bone,turns)
      bone.rest.multiplyToRef(bone.hang?turn.multiply(bone.hang):turn,bone.node.rotationQuaternion!)
    }
    const lift=pose?.lift??0, tip=pose?.tip??[0,0,0]
    this.pivot.position.copyFromFloats(0,lift*this.plan.size,0)
    this.pivot.rotationQuaternion??=Quaternion.Identity()
    Quaternion.RotationYawPitchRollToRef(tip[1]*RAD,tip[0]*RAD,tip[2]*RAD,this.pivot.rotationQuaternion)
    if(move.hop) {
      const up=clamp((part-.18)/.64,0,1)
      this.anchor.position.y+=4*move.hop*height*up*(1-up)
    }
    this.blend(dt,move.ease??.2)
    this.glance(state,dt,height,move.head===false)
    return this.showing
  }

  private blend(dt:number,over:number) {
    if(!this.from)return
    this.blended=Math.min(1,this.blended+dt/over)
    const w=ease(this.blended)
    if(w>=1){this.from=undefined;return}
    for(const [node,kept] of this.from) {
      if(kept.turn&&node.rotationQuaternion)Quaternion.SlerpToRef(kept.turn,node.rotationQuaternion,w,node.rotationQuaternion)
      Vector3.LerpToRef(kept.at,node.position,w,node.position)
    }
    Vector3.LerpToRef(this.fromPivot.at,this.pivot.position,w,this.pivot.position)
    Quaternion.SlerpToRef(this.fromPivot.turn,this.pivot.rotationQuaternion!,w,this.pivot.rotationQuaternion!)
  }

  /** The head follows what it looks at, as far as a neck goes, on top of whatever the clip does. */
  private glance(state:FamiliarState,dt:number,height:number,still:boolean) {
    const neck=this.plan.neck??{turn:68,up:42,down:28}, share=1/Math.max(1,this.necks.length)
    let turn=this.turned,nod=this.nodded,want=0
    if(state.look&&!still) {
      const [x,y,z]=state.position, dx=state.look[0]-x, dz=state.look[2]-z
      const off=wrap(Math.atan2(dx,dz)-state.yaw)
      // What is behind is not stared at over the shoulder.
      if(Math.abs(off)<2.3) {
        want=1
        turn=clamp(off,-neck.turn*RAD,neck.turn*RAD)
        nod=clamp(Math.atan2(state.look[1]-y-height*.9,Math.max(.25,Math.hypot(dx,dz))),-neck.down*RAD,neck.up*RAD)
      }
    }
    const go=Math.min(1,dt*5), head=this.necks[this.necks.length-1]
    this.turned+=(turn-this.turned)*go;this.nodded+=(nod-this.nodded)*go
    this.looking+=(want-this.looking)*Math.min(1,dt*(still?12:4))
    if(!head||this.looking<.01)return
    // Less whatever way the clip already turned it.
    const now=Vector3.TransformNormal(this.ahead,head.computeWorldMatrix(true)).normalize()
    const more=[wrap(this.turned-wrap(Math.atan2(now.x,now.z)-state.yaw)),this.nodded-Math.asin(clamp(now.y,-1,1))].map(n=>n*this.looking*share)
    const right=new Vector3(Math.cos(state.yaw),0,-Math.sin(state.yaw))
    for(const node of this.necks) {
      const over=node.parent as TransformNode|null
      if(!over)continue
      over.computeWorldMatrix(true).invertToRef(this.parent)
      const sign=this.parent.determinant()<0?-1:1
      const axis=(way:Vector3)=>Vector3.TransformNormal(way,this.parent).normalize()
      const bend=Quaternion.RotationAxis(axis(Vector3.Up()),sign*more[0]!)
        .multiply(Quaternion.RotationAxis(axis(right),-sign*more[1]!))
      bend.multiplyToRef(node.rotationQuaternion!,node.rotationQuaternion!)
      node.computeWorldMatrix(true)
    }
  }

  /** Hand the rig back as it was found. */
  release() {
    this.playing?.stop()
    this.playing=undefined;this.key='';this.seconds=Infinity;this.from=undefined;this.was=undefined
    this.phase=this.turned=this.nodded=this.looking=this.speed=0;this.blended=1;this.showing=''
    this.pivot.position.setAll(0);this.pivot.rotationQuaternion=null;this.pivot.rotation.setAll(0)
    for(const [node,kept] of this.rest){if(kept.turn)node.rotationQuaternion?.copyFrom(kept.turn);node.position.copyFrom(kept.at)}
  }
}
