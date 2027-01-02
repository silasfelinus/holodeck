import type { AnimateClip } from './animateTablet.ts'
import { Plane, Quaternion, TransformNode, Vector3 } from '@babylonjs/core'
import type { AnimationGroup, AssetContainer, Scene } from '@babylonjs/core'
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader'
import '@babylonjs/loaders/glTF/2.0'
import { HERO_HEIGHT, isGroundStunt, sampleMotion } from '../../../packages/hidden-worlds/plumber-motion.ts'
import type { Joint, Motion, Pose, V3 } from '../../../packages/hidden-worlds/plumber-motion.ts'
import { DEBBIE_FLOOR_CLIPS, DebbieMotion, debbiePelvisOffset } from '../../../packages/hidden-worlds/debbie-motion.ts'

import type { Grip } from '../../../packages/hidden-worlds/plumber-equipment.ts'
import type { CannonPresentation } from '../../../packages/hidden-worlds/stunt-cannon-presentation.ts'

import { MessLook } from './messLook.ts'
import type { MessState } from '../../../packages/hidden-worlds/debbie-mess.ts'
import { familiarPortrait } from './familiarPortrait.ts'
import { FamiliarBody } from './familiarBody.ts'
import { DEBBIE_PLAN } from './debbieMoves.ts'
import type { FamiliarState } from '../../../packages/hidden-worlds/familiar-motion.ts'
import { POSE_IDS, boundPose, type FamiliarPose, type PoseJoint } from '../../../packages/hidden-worlds/familiar-poses.ts'

const familiarNeutral = sampleMotion('idle',0)

// Accept only the exact reviewed, self-contained game asset, bundled or local.
// User-selected bytes are read locally; nothing is uploaded or added to room state.
export const DEBBIE_BYTES = 7_220_084
const DEBBIE_SHA256 = '78411ad363e9d8078f3b9f705947834d6e06748891ffc9134965c854b3f111c8'
const DEBBIE_HEIGHT = 1.903
const requiredClips = DEBBIE_FLOOR_CLIPS
const stuntBones: Partial<Record<Joint,string>> = {
  chest:'Spine2', head:'Head',
  leftArm:'LeftArm', leftForearm:'LeftForeArm', rightArm:'RightArm', rightForearm:'RightForeArm',
  leftLeg:'LeftUpLeg', leftShin:'LeftLeg', rightLeg:'RightUpLeg', rightShin:'RightLeg',
}
const degrees = Math.PI / 180
type StuntBone<T = Joint> = { joint: T; node: TransformNode; rest: Quaternion; axes: [Vector3,Vector3,Vector3] }


export async function debbieBytes(file: Blob): Promise<Uint8Array<ArrayBuffer>> {
  if (file.size !== DEBBIE_BYTES) throw new Error('Use Debbie-Animated.glb from the Debbie rig pack.')
  const bytes = await file.arrayBuffer()
  const hash = await crypto.subtle.digest('SHA-256', bytes)
  const sha = [...new Uint8Array(hash)].map(n => n.toString(16).padStart(2, '0')).join('')
  if (sha !== DEBBIE_SHA256) throw new Error('Use the original Debbie-Animated.glb from the Debbie rig pack.')
  return new Uint8Array(bytes)
}

const DEBBIE_BUNDLE = new URL('./assets/debbie-78411ad3.glb', document.baseURI)

async function bundledDebbie(signal: AbortSignal): Promise<Blob> {
  const response = await fetch(DEBBIE_BUNDLE, { credentials: 'omit', signal, redirect: 'error' })
  if (!response.ok || !response.body) throw new Error('The bundled Debbie game asset is unavailable.')
  const reader = response.body.getReader()
  const bytes = new Uint8Array(DEBBIE_BYTES)
  let offset = 0
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      if (offset + value.length > bytes.length) throw new Error('The bundled asset exceeded its pinned size.')
      bytes.set(value, offset)
      offset += value.length
    }
  } finally {
    if (offset !== bytes.length) await reader.cancel().catch(() => {})
    reader.releaseLock()
  }
  if (offset !== DEBBIE_BYTES) throw new Error('The bundled Debbie game asset is incomplete.')
  return new Blob([bytes])
}

/** Match the controller's authoritative time, position and stage scale. */
export class DebbieAvatar {
  private current?: AnimationGroup
  private rehearsal?: AnimationGroup
  private readonly timing = new DebbieMotion()
  private readonly bones: TransformNode[]
  private from?: Map<TransformNode,{ rotation: Quaternion | null; height: number }>
  private lastPosition?: Vector3
  private speed = 0
  private readonly stuntBones: StuntBone[]
  private readonly familiarBones: StuntBone<PoseJoint>[]
  private inStunt = false
  private stuntExit?: { rotation: Vector3; position: Vector3; elapsed:number }
  private readonly body: FamiliarBody
  private living = false
  private messy?: MessLook
  private readonly crown?: TransformNode
  private readonly neutral: Map<TransformNode, { rotation: Quaternion | null; position: Vector3 }>
  private constructor(private bank: AssetContainer, private anchor: TransformNode, private stuntPivot: TransformNode) {
    this.bones = [...new Set(bank.animationGroups.flatMap(group =>
      group.targetedAnimations.map(({target}) => target).filter((target): target is TransformNode => target instanceof TransformNode)))]
    this.neutral = new Map(this.bones.map(node=>[node,{rotation:node.rotationQuaternion?.clone() ?? null,position:node.position.clone()}]))
    const link = <T extends string>(joint:T,name:string): StuntBone<T>[] => {
      const node = this.bones.find(bone => bone.name.toLowerCase().endsWith(':'+name.toLowerCase()))
      if (!node?.rotationQuaternion) return []
      const inverse = node.computeWorldMatrix(true).clone().invert()
      const axes = [Vector3.Right(),Vector3.Up(),Vector3.Forward()].map(axis => Vector3.TransformNormal(axis,inverse).normalize()) as StuntBone['axes']
      return [{joint,node,rest:node.rotationQuaternion.clone(),axes}]
    }
    this.stuntBones = Object.entries(stuntBones).flatMap(([joint,name])=>link(joint as Joint,name))
    this.familiarBones = POSE_IDS.flatMap(joint=>link(joint,joint))
    this.body = new FamiliarBody(bank,anchor,stuntPivot,DEBBIE_PLAN)
    // Made in the bind pose, so anything worn on her head can be placed in her own metres.
    const head = this.bones.find(bone => bone.name.toLowerCase().endsWith(':head'))
    if (head) {
      const crown = this.crown = new TransformNode('Debbie crown',anchor.getScene())
      // setParent() loses the scale under a pivoted parent, so work the offset out here.
      const local = anchor.computeWorldMatrix(true).multiply(head.computeWorldMatrix(true).clone().invert())
      crown.rotationQuaternion = Quaternion.Identity()
      local.decompose(crown.scaling,crown.rotationQuaternion,crown.position)
      crown.parent = head
    }
  }
  /** Costume mess. Only the Movement Studio asks for it, so a room familiar never pays for it. */
  wear(mess: Readonly<MessState>, dt: number, reduced: boolean) {
    this.messy ??= new MessLook(this.anchor.getScene(),{materials:this.bank.materials,height:DEBBIE_HEIGHT,head:this.crown,hair:'#2f2019'})
    this.messy.draw(mess,dt,reduced)
  }
  static async load(file: File | undefined, scene: Scene, isCurrent: () => boolean, signal: AbortSignal) {
    const bytes = await debbieBytes(file ?? await bundledDebbie(signal))
    if (!isCurrent()) return
    const bank = await LoadAssetContainerAsync(bytes, scene, {
      pluginExtension: '.glb',
      pluginOptions: { gltf: { animationStartMode: 0 } },
    })
    if (!isCurrent()) { bank.dispose(); return }
    if (!bank.skeletons.length || !requiredClips.every(n => bank.animationGroups.some(g => g.name === n))) {
      bank.dispose()
      throw new Error('The Debbie rig could not be loaded.')
    }
    // Discard every room-length translation. Grounded pelvis compression is
    // cosmetic and local to the model; collision, jumps and yaw stay in gameplay.
    for (const group of bank.animationGroups) {
      for (const { target, animation } of group.targetedAnimations) {
        if (animation.targetProperty !== 'position' || !(target instanceof TransformNode)) continue
        const position = target.position.clone()
        const keys = animation.getKeys()
        const first = keys[0]?.value?.y
        const pelvis = /(?:^|:)hips$/i.test(target.name)
        animation.setKeys(keys.map(({ frame, value }) => ({
          frame,
          value: new Vector3(position.x,position.y+(pelvis ? debbiePelvisOffset(group.name,value.y-first) : 0),position.z),
        })))
      }
    }
    bank.addAllToScene()
    const anchor = new TransformNode('Debbie free-play avatar', scene)
    const stuntPivot = new TransformNode('Debbie acrobatics pivot', scene)
    stuntPivot.parent = anchor
    // Invert around the rig's hip height, not her feet. Clip offsets remain
    // a visual component; the controller remains at the support height.
    stuntPivot.setPivotPoint(new Vector3(0,1.048,0))
    for (const node of bank.rootNodes) node.parent = stuntPivot
    anchor.scaling.setAll(HERO_HEIGHT / DEBBIE_HEIGHT)
    const avatar = new DebbieAvatar(bank, anchor, stuntPivot)
    anchor.setEnabled(false)
    return avatar
  }
  includeLayer(mask: number) {
    for (const mesh of this.bank.meshes) mesh.layerMask |= mask
  }
  /** The real pinned character only; no room, players, or device camera pixels. */
  familiarPortrait(): Promise<ImageData | null> {
    return familiarPortrait(this.anchor.getScene(),this.anchor,this.bank.meshes,() => ({ height:DEBBIE_HEIGHT*this.anchor.scaling.y, face:.89, near:2 }))
  }
  setHeight(height: number) { this.anchor.scaling.setAll(height / DEBBIE_HEIGHT) }
  private resetStunt() {
    if (!this.inStunt) return
    this.inStunt = false
    this.stuntPivot.rotation.setAll(0)
    this.stuntPivot.position.setAll(0)
  }
  private drawStunt(motion: Motion, pose: Pose, position: V3, yaw: number) {
    this.stuntExit = undefined
    if (!this.inStunt) {
      this.current?.reset()
      this.current?.stop()
      this.current = undefined
      this.from = undefined
      this.timing.reset()
      for (const [node,rest] of this.neutral) {
        if (rest.rotation) node.rotationQuaternion?.copyFrom(rest.rotation)
        node.position.copyFrom(rest.position)
      }
      this.inStunt = true
    }
    this.anchor.setEnabled(true)
    this.anchor.position.copyFromFloats(...position)
    this.anchor.rotation.y = yaw
    this.stuntPivot.rotation.copyFromFloats(...pose.angles.hips.map(value=>value*degrees) as V3)
    this.stuntPivot.position.copyFromFloats(...pose.offset.map(value=>value*DEBBIE_HEIGHT) as V3)
    for (const {joint,node,rest,axes} of this.stuntBones) {
      const [x,y,z] = pose.angles[joint]
      const delta = Quaternion.RotationAxis(axes[1],y*degrees)
        .multiply(Quaternion.RotationAxis(axes[0],x*degrees))
        .multiply(Quaternion.RotationAxis(axes[2],z*degrees))
      rest.multiplyToRef(delta,node.rotationQuaternion!)
    }
    return motion
  }
  /** As a familiar with a will of her own. Anything else drawn here ends it cleanly. */
  drawLife(state: FamiliarState, dt: number, height: number) {
    if (!this.living) { this.hide(); this.living = true }
    return this.body.draw(state,dt,height)
  }
  private endLife() {
    if (!this.living) return
    this.living = false
    this.body.release()
  }
  /** Render a local Familiar pose. This never writes animation groups or moves collision state. */
  drawFamiliarPose(pose: FamiliarPose, position: V3, yaw: number) {
    this.endLife()
    this.setCannonCrop(undefined)
    this.drawStunt('idle',familiarNeutral,position,yaw)
    for (const {joint,node,rest,axes} of this.familiarBones) {
      const [x,y,z]=boundPose(joint,pose[joint]??[0,0,0])
      const delta=Quaternion.RotationAxis(axes[1],y*degrees).multiply(Quaternion.RotationAxis(axes[0],x*degrees)).multiply(Quaternion.RotationAxis(axes[2],z*degrees))
      rest.multiplyToRef(delta,node.rotationQuaternion!)
    }
    return this.familiarBones.length
  }

  familiarPoseBones(){return this.familiarBones}

  private approvedGroup(clip: AnimateClip) {
    const groups = this.bank.animationGroups.filter(g=>g.name===clip&&g.to>g.from&&g.targetedAnimations.length)
    return groups.length===1?groups[0]:undefined
  }
  approvedClipSeconds(clip: AnimateClip) {
    const group=this.approvedGroup(clip), fps=group?.targetedAnimations[0]?.animation.framePerSecond
    return group&&fps&&fps>0?(group.to-group.from)/fps:0
  }
  drawApprovedClip(clip: AnimateClip, phase: number, position: V3, yaw: number) {
    const group=this.approvedGroup(clip)
    if(!group)return
    if(this.rehearsal!==group){
      this.hide()
      this.rehearsal=group
      group.start(true)
      group.pause()
    }
    this.anchor.setEnabled(true)
    this.anchor.position.copyFromFloats(...position)
    this.anchor.rotation.y=yaw
    const frame=group.from+(group.to-group.from)*phase
    group.goToFrame(frame)
    return frame
  }
  stopApprovedClip() {
    this.rehearsal?.stop()
    this.rehearsal=undefined
  }

  drawApparatus(motion:Motion, pose:Pose, position:V3, yaw:number, grip?:Grip) {
    this.setCannonCrop(undefined)
    this.drawStunt(motion,pose,position,yaw)
    if (grip) {
      const hand = (side:string) => {
        const node = this.bones.find(b=>b.name.toLowerCase().endsWith(':'+side+'hand'))
        node?.computeWorldMatrix(true)
        return node?.getAbsolutePosition()
      }
      const left = hand('left'), right = grip.hand === 'both' ? hand('right') : undefined
      if (left) {
        const point = right ? left.add(right).scale(.5) : left
        this.anchor.position.addInPlace(Vector3.FromArray(grip.point).subtract(point).scale(grip.weight))
      }
    }
    return motion
  }
  private setCannonCrop(crop: CannonPresentation['crop']) {
    const plane = crop ? Plane.FromPositionAndNormal(Vector3.FromArray(crop.point),Vector3.FromArray(crop.normal)) : null
    for (const material of this.bank.materials) material.clipPlane = plane
  }
  draw(motion: Motion, pose: Pose, position: V3, yaw: number, dt: number, cannon?: CannonPresentation) {
    this.endLife()
    this.setCannonCrop(cannon?.crop)
    if (cannon) {
      this.drawStunt(motion,cannon.pose,cannon.position,yaw)
      return cannon.clip
    }
    if (motion === 'fall' || motion === 'airTurn' || motion.endsWith('Glide') || isGroundStunt(motion) || motion === 'wallRunLeft' || motion === 'wallRunRight') return this.drawStunt(motion,pose,position,yaw)
    if (this.inStunt) {
      const rotation = this.stuntPivot.rotation
      const wrap = (r:number) => Math.atan2(Math.sin(r),Math.cos(r))
      this.stuntExit = { rotation:new Vector3(wrap(rotation.x),wrap(rotation.y),wrap(rotation.z)),
        position:this.stuntPivot.position.clone(),elapsed:0 }
    }
    this.resetStunt()
    const previous = this.lastPosition
    if (previous && dt > 0) {
      const horizontal = Math.hypot(previous.x-position[0],previous.z-position[2])
      const observed = horizontal < .16 ? horizontal/dt : 0
      this.speed += (Math.min(observed,1.25)-this.speed)*Math.min(1,dt*18)
    }
    const playback = this.timing.step(motion,this.speed,dt)
    if (!playback) { this.hide(); return }
    if (previous) previous.copyFromFloats(...position)
    else this.lastPosition = Vector3.FromArray(position)
    this.anchor.setEnabled(true)
    this.anchor.position.copyFromFloats(...position)
    // The glTF loader already performs the model's handedness conversion.
    this.anchor.rotation.y = yaw
    if (playback.changed) {
      this.from = this.current || this.stuntExit ? new Map(this.bones.map(node =>
        [node,{rotation:node.rotationQuaternion?.clone() ?? null,height:node.position.y}])) : undefined
      this.current?.stop()
      this.current = this.bank.animationGroups.find(g => g.name === playback.clip)
      this.current?.start(true)
      this.current?.pause()
    }
    const group = this.current!
    group.goToFrame(group.from + (group.to - group.from) * playback.phase)
    let blend = playback.blend
    if (this.stuntExit) {
      const transition = this.stuntExit
      transition.elapsed += dt
      const t = Math.min(1,transition.elapsed/.10)
      blend = Math.min(blend,t*t*(3-2*t))
      transition.rotation.scaleToRef(1-blend,this.stuntPivot.rotation)
      transition.position.scaleToRef(1-blend,this.stuntPivot.position)
      if (t === 1) this.stuntExit = undefined
    }
    if (this.from && blend < 1) {
      for (const [node,previousPose] of this.from) {
        const rotation = node.rotationQuaternion
        if (rotation && previousPose.rotation) Quaternion.SlerpToRef(previousPose.rotation,rotation,blend,rotation)
        node.position.y = previousPose.height + (node.position.y-previousPose.height)*blend
      }
    } else this.from = undefined
    return playback.clip
  }
  hide() {
    this.endLife()
    this.stopApprovedClip()
    this.setCannonCrop(undefined)
    this.stuntExit = undefined
    this.resetStunt()
    this.stuntPivot.rotation.setAll(0)
    this.stuntPivot.position.setAll(0)
    this.anchor.setEnabled(false)
    this.current?.stop()
    this.current = undefined
    this.from = undefined
    this.lastPosition = undefined
    this.speed = 0
    this.timing.reset()
  }
  dispose() {
    this.hide()
    this.messy?.dispose()
    this.bank.dispose()
    this.anchor.dispose()
  }
}
