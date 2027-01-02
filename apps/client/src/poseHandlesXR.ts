import { Color3, Matrix, Mesh, MeshBuilder, Quaternion, StandardMaterial, TransformNode, Vector3 } from '@babylonjs/core'
import type { Ray, Scene } from '@babylonjs/core'
import type { PoseJoint } from '../../../packages/hidden-worlds/familiar-poses.ts'
import { MOVE_PARENT, type PoseStudio } from './poseStudioTablet.ts'

export type PoseBone = {
  joint: PoseJoint; node: TransformNode; rest: Quaternion; axes: [Vector3,Vector3,Vector3]
}
type Side = 'left'|'right'
export type PoseHandXR = {
  side: Side; at: Vector3; turn: Quaternion; ray: Ray; closed: boolean; blocked: boolean
}
const reach = 2.2
const degrees = 180/Math.PI
type Grip = {
  side: Side
  selected: PoseJoint
  driven: PoseBone
  mode: PoseStudio['handleMode']
  orientation: Quaternion
  initial: Quaternion
  inverseParent: Matrix
  from: Vector3
  target: Vector3
  pivot: Vector3
  rayDepth: number
  initialAt: Vector3
}
function rayDepth(ray:Ray, point:Vector3, radius:number) {
  const diff=point.subtract(ray.origin), d=Vector3.Dot(diff,ray.direction)
  const square=diff.lengthSquared()-d*d
  return d>=0&&d<=reach&&square<=radius*radius ? d-Math.sqrt(Math.max(0,radius*radius-square)) : undefined
}
function poseAngles(bone:PoseBone, rotation:Quaternion) {
  const delta=bone.rest.conjugate().multiply(rotation)
  const vec=new Vector3(delta.x,delta.y,delta.z)
  const [x,y,z]=bone.axes
  const sign=Vector3.Dot(Vector3.Cross(x,y),z)<0?-1:1
  const euler=new Quaternion(Vector3.Dot(vec,x)*sign,Vector3.Dot(vec,y)*sign,Vector3.Dot(vec,z)*sign,delta.w).normalize().toEulerAngles()
  return [euler.x*degrees,euler.y*degrees,euler.z*degrees].map(angle=>angle*sign)
}
function parentRotation(delta:Quaternion,inverseParent:Matrix) {
  // The imported armature can have scale or reflected axes. Transform an
  // angular vector (including the parity flip), rather than baking a scaled
  // world matrix into a bone's local rotation.
  const v=new Vector3(delta.x,delta.y,delta.z)
  const length=v.length()
  if(length<1e-6)return Quaternion.Identity()
  const n=Vector3.TransformNormal(v,inverseParent).normalize().scale(length*(inverseParent.determinant()<0?-1:1))
  return new Quaternion(n.x,n.y,n.z,delta.w).normalize()
}
function pointOf(hand:PoseHandXR, depth:number){
  return depth>0?hand.ray.origin.add(hand.ray.direction.scale(depth)):hand.at
}

export class PoseHandlesXR {
  private readonly spheres=new Map<PoseJoint,Mesh>()
  private normal?:StandardMaterial
  private selected?:StandardMaterial
  private disabled?:StandardMaterial
  private bones:readonly PoseBone[]=[]
  private radius=.02
  private grip?:Grip
  private readonly pressed={left:true,right:true}
  private active=false
  private reserved?:Side
  get ownsGrip(){return this.reserved!==undefined}
  private readonly scene:Scene
  private readonly studio:PoseStudio
  private readonly canvas:HTMLCanvasElement
  private readonly changed:()=>void
  constructor(scene:Scene,studio:PoseStudio,canvas:HTMLCanvasElement,changed:()=>void){
    this.scene=scene;this.studio=studio;this.canvas=canvas;this.changed=changed
  }

  private sphere(joint:PoseJoint){
    let result=this.spheres.get(joint)
    if(!result){
      if(!this.normal){
        const material=(name:string,color:string,alpha:number)=>{
          const mat=new StandardMaterial(name,this.scene)
          mat.emissiveColor=Color3.FromHexString(color)
          mat.disableLighting=true;mat.alpha=alpha
          return mat
        }
        this.normal=material('Joint blue','#4187f3',.54)
        this.selected=material('Selected joint','#85d4ff',.82)
        this.disabled=material('Rotation only','#487298',.26)
      }
      result=MeshBuilder.CreateSphere('Debbie pose handle '+joint,{diameter:2,segments:8},this.scene)
      result.isPickable=false
      result.alwaysSelectAsActiveMesh=false
      this.spheres.set(joint,result)
    }
    return result
  }

  draw(bones:readonly PoseBone[],height:number){
    if(!this.studio.canGrab){this.hide();return}
    this.active=true
    this.bones=bones;this.radius=Math.min(.045,Math.max(.014,height*.027))
    let count=0
    const mode=this.studio.handleMode
    for(const bone of bones){
      const highlighted=bone.joint===this.studio.selectedJoint
      const visible=highlighted||this.studio.allHandles
      const mesh=visible?this.sphere(bone.joint):this.spheres.get(bone.joint)
      if(!mesh)continue
      mesh.setEnabled(visible)
      if(!visible)continue
      const size=this.radius*(highlighted?1.22:1)
      mesh.scaling.setAll(size)
      mesh.position.copyFrom(bone.node.computeWorldMatrix(true).getTranslation())
      mesh.material=mode==='move'&&!MOVE_PARENT[bone.joint]?this.disabled!:highlighted?this.selected!:this.normal!
      count++
    }
    this.canvas.dataset.xrPoseHandles=String(count)
    this.canvas.dataset.xrPoseJoint=this.studio.selectedJoint
    this.canvas.dataset.xrPoseMode=mode
  }

  hide(){
    if(!this.active)return
    this.active=false;this.grip=undefined;this.bones=[]
    for(const mesh of this.spheres.values())mesh.setEnabled(false)
    delete this.canvas.dataset.xrPoseHandles
    delete this.canvas.dataset.xrPoseJoint
    delete this.canvas.dataset.xrPoseMode
    delete this.canvas.dataset.xrPoseGrip
  }

  private begin(hand:PoseHandXR){
    const mode=this.studio.handleMode
    let best: {selected:PoseBone;driven:PoseBone;score:number;depth:number}|undefined
    for(const selected of this.bones){
      const mesh=this.spheres.get(selected.joint)
      if(!mesh?.isEnabled())continue
      const driven=mode==='rotate'?selected:this.bones.find(bone=>bone.joint===MOVE_PARENT[selected.joint])
      if(!driven?.node.rotationQuaternion)continue
      const near=Vector3.Distance(hand.at,mesh.position)
      const contact=rayDepth(hand.ray,mesh.position,this.radius*1.32)
      const depth=near<this.radius+.035?0:contact
      if(depth===undefined)continue
      const score=depth===0?near-1:depth
      if(!best||score<best.score)best={selected,driven,depth,score}
    }
    if(!best)return
    const {selected,driven,depth}=best
    const inverseParent=(driven.node.parent instanceof TransformNode ? driven.node.parent.computeWorldMatrix(true).clone() : Matrix.Identity()).invert()
    const target=this.spheres.get(selected.joint)!.position.clone()
    const pivot=driven.node.getAbsolutePosition().clone()
    const from=Vector3.TransformNormal(target.subtract(pivot),inverseParent)
    this.studio.selectHandle(selected.joint)
    this.grip={ side:hand.side,selected:selected.joint,driven,mode,orientation:hand.turn.clone(),
      initial:driven.node.rotationQuaternion!.clone(),inverseParent,from,target,pivot,rayDepth:depth,initialAt:pointOf(hand,depth).clone() }
    this.reserved=hand.side
    this.canvas.dataset.xrPoseGrip=hand.side
    this.changed()
  }

  /** One grip owns one local joint. No fallthrough into toy pickup for that grip. */
  frame(hands:readonly PoseHandXR[]):Side|undefined {
    if(!this.studio.canGrab)this.hide()
    for(const side of ['left','right'] as const){
      const hand=hands.find(h=>h.side===side)
      const fresh=!!hand?.closed&&!this.pressed[side]
      // A controller returning from tracking loss must first open its grip.
      this.pressed[side]=!hand||hand.closed
      if(this.grip?.side===side&&(!hand?.closed||hand.blocked||this.grip.mode!==this.studio.handleMode||this.grip.selected!==this.studio.selectedJoint)){
        this.grip=undefined
        delete this.canvas.dataset.xrPoseGrip
        this.changed()
      }
      if(this.reserved===side&&hand&&!hand.closed)this.reserved=undefined
      if(!hand?.closed)continue
      if(this.active&&fresh&&!hand.blocked&&!this.reserved)this.begin(hand)
      const grip=this.grip
      if(grip?.side!==side)continue
      let delta:Quaternion
      if(grip.mode==='rotate'){
        const world=hand.turn.multiply(grip.orientation.conjugate()).normalize()
        delta=parentRotation(world,grip.inverseParent)
      }else{
        const to=Vector3.TransformNormal(grip.target.subtract(grip.pivot).add(pointOf(hand,grip.rayDepth).subtract(grip.initialAt)),grip.inverseParent)
        if(grip.from.lengthSquared()<1e-6||to.lengthSquared()<1e-6)continue
        delta=Quaternion.FromUnitVectorsToRef(grip.from.clone().normalize(),to.normalize(),new Quaternion())
      }
      this.studio.updateHandle(grip.driven.joint,poseAngles(grip.driven,delta.multiply(grip.initial)))
    }
    return this.reserved
  }

  end(){
    this.hide();this.reserved=undefined
    this.pressed.left=this.pressed.right=true
  }

  dispose(){
    this.hide()
    for(const sphere of this.spheres.values())sphere.dispose()
    this.spheres.clear()
    this.normal?.dispose();this.selected?.dispose();this.disabled?.dispose()
  }
}
