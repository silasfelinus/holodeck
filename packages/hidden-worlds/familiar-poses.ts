import type { V3 } from './plumber-motion.ts'

export const POSE_JOINTS = {
  Head: [45,65,40],
  LeftArm: [160,70,100], RightArm: [160,70,100],
  LeftForeArm: [135,15,15], RightForeArm: [135,15,15],
  LeftHand: [60,35,45], RightHand: [60,35,45],
  Hips: [40,50,35],
  LeftLeg: [135,8,8], RightLeg: [135,8,8],
  LeftFoot: [65,25,30], RightFoot: [65,25,30],
} as const
export type PoseJoint = keyof typeof POSE_JOINTS
export type FamiliarPose = Partial<Record<PoseJoint,V3>>
export type PoseFrame = { time:number; pose:FamiliarPose }
export type PoseSequence = { name:string; loop:boolean; frames:PoseFrame[] }
export const POSE_IDS = Object.keys(POSE_JOINTS) as PoseJoint[]
export const POSE_SECONDS = 4
export const MAX_POSES = 16
export const MAX_SEQUENCES = 16
const isObject=(x:unknown):x is Record<string,unknown>=>typeof x==='object'&&x!==null&&!Array.isArray(x)
export function boundPose(joint:PoseJoint, angles:readonly number[]):V3 {
  const limits=POSE_JOINTS[joint]
  return [0,1,2].map(i=>Number.isFinite(angles[i]) ? Math.max(-limits[i],Math.min(limits[i],angles[i])) : 0) as V3
}
export function readPoseSequences(raw:string):PoseSequence[] {
  if(raw.length>160000)return []
  let value:unknown
  try { value=JSON.parse(raw) } catch { return [] }
  if(!isObject(value)||value.version!==1||!Array.isArray(value.sequences))return []
  const results:PoseSequence[]=[]
  for(const input of value.sequences.slice(0,MAX_SEQUENCES)){
    if(!isObject(input)||typeof input.name!=='string'||!/^[A-Za-z0-9 -]{1,24}$/.test(input.name)||!input.name.trim()||typeof input.loop!=='boolean'||!Array.isArray(input.frames)||input.frames.length<2||input.frames.length>MAX_POSES)continue
    const frames:PoseFrame[]=[]
    for(const key of input.frames){
      if(!isObject(key)||typeof key.time!=='number'||!Number.isFinite(key.time)||key.time<0||key.time>POSE_SECONDS||!isObject(key.pose))break
      if(frames.length&&frames[frames.length-1]!.time>=key.time)break
      const pose:FamiliarPose={}
      for(const joint of POSE_IDS){
        const angles=key.pose[joint]
        if(Array.isArray(angles)&&angles.length===3&&angles.every(a=>typeof a==='number'&&Number.isFinite(a)))pose[joint]=boundPose(joint,angles)
      }
      frames.push({time:key.time,pose})
    }
    if(frames.length===input.frames.length&&!results.some(seq=>seq.name===input.name))results.push({name:input.name,loop:input.loop,frames})
  }
  return results
}
export function poseAt(frames:readonly PoseFrame[],time:number):FamiliarPose {
  if(frames.length===0)return {}
  const right=frames.findIndex(f=>f.time>=time)
  if(right<0)return copyPose(frames[frames.length-1]!.pose)
  if(right===0)return copyPose(frames[0]!.pose)
  const a=frames[right-1]!,b=frames[right]!
  const ratio=(time-a.time)/(b.time-a.time), weight=ratio*ratio*(3-2*ratio)
  return Object.fromEntries(POSE_IDS.map(id=>[id,[0,1,2].map(i=>(a.pose[id]?.[i]??0)*(1-weight)+(b.pose[id]?.[i]??0)*weight)]))
}
export function copyPose(pose:FamiliarPose):FamiliarPose {
  return Object.fromEntries(POSE_IDS.flatMap(id=>pose[id]?[[id,[...pose[id]!]]]:[]))
}
