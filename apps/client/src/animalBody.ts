// Any rigged animal as a familiar. It works out from the model itself which way it
// faces, how tall it stands and which of its clips mean what.
import { TransformNode, Vector3 } from '@babylonjs/core'
import type { AbstractMesh, AssetContainer, Scene } from '@babylonjs/core'
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader.js'
import '@babylonjs/loaders/glTF/2.0/index.js'
import { catLife, type CatLife } from '../../../packages/hidden-worlds/familiar-clips.ts'
import type { FamiliarState } from '../../../packages/hidden-worlds/familiar-motion.ts'
import { FamiliarBody, type BodyMove } from './familiarBody.ts'
import { familiarPortrait } from './familiarPortrait.ts'

const GAITS={walk:1.5,trot:2.3,run:3.2} as const
const flat=(v:Vector3)=>new Vector3(v.x,0,v.z)

export class AnimalBody {
  readonly life:CatLife
  /** Height it was made at, in metres. */
  readonly natural:number
  private readonly body:FamiliarBody
  private readonly bank:AssetContainer
  private readonly anchor:TransformNode
  private readonly headAt:number

  static async load(bytes:Uint8Array,scene:Scene,current:()=>boolean) {
    const bank=await LoadAssetContainerAsync(bytes,scene,{pluginExtension:'.glb',pluginOptions:{gltf:{animationStartMode:0}}})
    try {
      if(!current()||!bank.skeletons.length||!bank.rootNodes.length){bank.dispose();return}
      const animal=new AnimalBody(bank,scene)
      if(animal.life.clips.walk&&animal.life.clips.stand)return animal
      animal.dispose()
    } catch(error) { bank.dispose(); throw error }
  }

  private constructor(bank:AssetContainer,scene:Scene) {
    this.bank=bank
    const anchor=this.anchor=new TransformNode('familiar animal',scene), pivot=new TransformNode('familiar animal pivot',scene), turn=new TransformNode('familiar animal front',scene)
    pivot.parent=anchor;turn.parent=pivot
    for(const group of bank.animationGroups)group.stop()
    bank.addAllToScene()
    for(const mesh of bank.meshes){mesh.isPickable=false;mesh.checkCollisions=false;if(mesh.skeleton)mesh.alwaysSelectAsActiveMesh=true}
    for(const node of bank.rootNodes)node.parent=turn
    const groups=bank.animationGroups.filter(group=>group.to>group.from&&group.targetedAnimations.length)
    const seconds=(at:number)=>{const g=groups[at]!,rate=g.targetedAnimations[0]!.animation.framePerSecond;return rate>0?(g.to-g.from)/rate:0}
    this.life=catLife(groups.map((group,at)=>({name:group.name,seconds:seconds(at)})))

    const bones=[...new Set(groups.flatMap(group=>group.targetedAnimations.map(({target})=>target)))].filter((node):node is TransformNode=>node instanceof TransformNode)
    const at=(node:TransformNode)=>{node.computeWorldMatrix(true);return node.getAbsolutePosition().clone()}
    const places=bones.map(at), long=places.reduce((most,a)=>places.reduce((m,b)=>Math.max(m,flat(a.subtract(b)).length()),most),0)
    this.moor(long*.35)
    // Stand it up as it stands, then measure that.
    const stand=groups.find(group=>group.name===this.life.clips.stand?.name)
    if(stand){stand.start(true);stand.pause();stand.goToFrame(stand.from)}
    const like=(word:RegExp)=>bones.filter(bone=>word.test(bone.name)&&!/end$|nub|ear|eye|jaw|top/i.test(bone.name))
    const head=like(/head/i)[0], necks=like(/neck/i).slice(0,2), tail=like(/tail/i)[0]
    const centre=bones.reduce((sum,bone)=>sum.addInPlace(at(bone)),Vector3.Zero()).scaleInPlace(1/Math.max(1,bones.length))
    const ahead=flat((head?at(head):centre).subtract(tail?at(tail):centre))
    const yaw=ahead.length()>1e-4?Math.atan2(ahead.x,ahead.z):0
    turn.rotation.y=-yaw
    turn.computeWorldMatrix(true)
    const {min,max}=measure(bank.meshes)
    turn.position.copyFromFloats(-(min.x+max.x)/2,-min.y,-(min.z+max.z)/2)
    this.natural=max.y-min.y
    this.headAt=head?Math.min(1,(at(head).y-min.y)/Math.max(1e-6,this.natural)):.8
    stand?.stop()
    this.body=new FamiliarBody(bank,anchor,pivot,{size:this.natural,joints:{},head:[...necks,...(head?[head]:[])].map(bone=>bone.name),neck:{turn:62,up:48,down:30},moves:moves(this.life)})
    anchor.setEnabled(false)
  }

  /**
   * The mind says where it goes, so a clip may not carry it off: what it travels over
   * the floor from first to last is taken out. Sway and sinking down to lie stay in.
   */
  private moor(far:number) {
    for(const group of this.bank.animationGroups)for(const {target,animation} of group.targetedAnimations) {
      if(animation.targetProperty!=='position'||!(target instanceof TransformNode))continue
      const keys=animation.getKeys(), first=keys[0], last=keys[keys.length-1]
      if(!first||!last||keys.length<2||!(first.value instanceof Vector3))continue
      const over=target.parent as TransformNode|null, world=over?.computeWorldMatrix(true)
      const away=(last.value as Vector3).subtract(first.value), out=world?Vector3.TransformNormal(away,world):away.clone()
      const gone=flat(out)
      // Limbs come back to where they were, and sitting down shifts a little.
      if(gone.length()<Math.max(.01,far))continue
      const drift=world?Vector3.TransformNormal(gone,world.clone().invert()):gone
      const span=last.frame-first.frame
      animation.setKeys(keys.map(key=>({...key,value:(key.value as Vector3).subtract(drift.scale((key.frame-first.frame)/span))})))
    }
  }

  get turnsHead(){return this.body.plan.head.length>0}
  get showing(){return this.body.showing}
  draw(state:FamiliarState,dt:number,height:number){return this.body.draw(state,dt,height)}
  hide(){if(!this.anchor.isEnabled())return;this.body.release();this.anchor.setEnabled(false)}
  includeLayer(mask:number){for(const mesh of this.bank.meshes)mesh.layerMask|=mask}
  portrait(){return familiarPortrait(this.anchor.getScene(),this.anchor,this.bank.meshes as AbstractMesh[],()=>({height:this.natural*this.anchor.scaling.y,face:this.headAt,near:3.4}))}
  dispose(){this.body?.release();this.bank.dispose();this.anchor.dispose(false,false)}
}

/** Where the skin really is now, not the box of the unposed mesh. */
function measure(meshes:readonly AbstractMesh[]) {
  const min=new Vector3(Infinity,Infinity,Infinity), max=new Vector3(-Infinity,-Infinity,-Infinity), point=new Vector3()
  for(const mesh of meshes) {
    if(!mesh.getTotalVertices())continue
    mesh.skeleton?.prepare(true)
    const world=mesh.computeWorldMatrix(true), points=mesh.getPositionData(true,true)
    if(!points)continue
    for(let i=0;i<points.length;i+=3) {
      Vector3.TransformCoordinatesFromFloatsToRef(points[i]!,points[i+1]!,points[i+2]!,world,point)
      min.minimizeInPlace(point);max.maximizeInPlace(point)
    }
  }
  return {min,max}
}

function moves(life:CatLife):Record<string,BodyMove> {
  const out:Record<string,BodyMove>={}, {clips}=life
  const ids:Record<string,string>={gaze:'stand',watch:'sit',hello:'sit'}
  for(const [id,clip] of Object.entries(clips)) {
    if(!clip)continue
    const stride=GAITS[id as keyof typeof GAITS]
    out[id]={clip:{name:clip.name,loop:clip.loop,intro:clip.intro},ease:stride?.22:.45,...(stride?{stride}:{}),...(id==='sleep'||id==='pounce'?{head:false as const}:{})}
  }
  for(const [id,as] of Object.entries(ids))if(out[as])out[id]=out[as]!
  return out
}
