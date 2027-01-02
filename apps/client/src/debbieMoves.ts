// What Debbie Danger does when nobody tells her what to do. Her own clips where she
// has them; otherwise a pose laid over her idle, in her own rig.
import { sampleMotion, type Motion } from '../../../packages/hidden-worlds/plumber-motion.ts'
import type { Move, Temper } from '../../../packages/hidden-worlds/familiar-mind.ts'
import type { BodyClip, BodyMove, BodyPlan, BodyPose } from './familiarBody.ts'

/** Bold, never still for long, and she does like an audience. */
export const DEBBIE_TEMPER:Temper={bold:.75,lively:.85,fond:.7}
export const DEBBIE_MOVES:readonly Move[]=[
  {id:'gaze',act:'look',seconds:[2.6,4.6],eyes:'about'},
  {id:'peer',act:'look',seconds:[2.6,4],eyes:'about'},
  {id:'stretch',act:'look',seconds:[2.6,2.6],eyes:'ahead'},
  {id:'stand',act:'rest',seconds:[4,7],restores:.012,eyes:'player'},
  {id:'sit',act:'rest',seconds:[8,15],eyes:'player',energy:[0,.72],restores:.026,then:'stretch'},
  {id:'somersault',act:'play',seconds:[.95,.95],travel:.46,eyes:'ahead'},
  {id:'cartwheel',act:'play',seconds:[.95,.95],travel:.65,eyes:'ahead'},
  {id:'dance',act:'play',seconds:[4.2,6.3],eyes:'ahead'},
  {id:'backflip',act:'show',seconds:[1.15,1.15],eyes:'ahead',energy:[.3,1]},
  {id:'bow',act:'show',seconds:[3.9,3.9],eyes:'ahead'},
  {id:'wave',act:'greet',seconds:[2.2,3.2],eyes:'player'},
  {id:'cheer',act:'greet',seconds:[1.8,2.4],eyes:'player'},
  {id:'giggle',act:'petted',seconds:[1.6,2.4],eyes:'player'},
]
const IDLE:BodyClip={name:'Idle',loop:true}
// This is the pinned Idle's measured 1.6s frame: both wrists hang near the
// hips, not at opposite extremes of the performance swing. Keep breathing,
// gaze, small arm motion and finger tracks; only soften the standing arm chain.
const QUIET_ARMS={phase:.4,weight:.88,bones:[
  'LeftShoulder','LeftArm','LeftForeArm','LeftHand',
  'RightShoulder','RightArm','RightForeArm','RightHand',
]} as const
const sin=(t:number,hz:number)=>Math.sin(t*hz*Math.PI*2)
/** A stunt from the movement set, in place of the idle. */
const stunt=(motion:Motion,seconds:number)=>(t:number):BodyPose=>{
  const pose=sampleMotion(motion,t/seconds*LENGTHS[motion]!)
  const {hips,...turns}=pose.angles
  return {turns,tip:hips,lift:pose.offset[1]}
}
const LENGTHS:Partial<Record<Motion,number>>={somersault:.66,cartwheel:.87,idleStretch:2.2}

const MOVES:Record<string,BodyMove>={
  stand:{clip:IDLE,ease:.3,quiet:QUIET_ARMS},
  gaze:{clip:IDLE,ease:.3,quiet:QUIET_ARMS},
  walk:{clip:{name:'Walk',loop:true},stride:1.2},
  trot:{clip:{name:'Run',loop:true},stride:1.5},
  run:{clip:{name:'Run',loop:true},stride:1.5},
  // Hands on hips, leaning in to size it up.
  peer:{clip:IDLE,ease:.3,pose:t=>({turns:{rightArm:[-43,-14,33],rightForearm:[-20,0,-62],leftArm:[-43,14,-33],leftForearm:[-20,0,62],chest:[10,9*sin(t,.22),0]}})},
  stretch:{clip:IDLE,ease:.3,pose:stunt('idleStretch',2.6)},
  sit:{clip:IDLE,ease:.55,pose:t=>({lift:-.405,turns:{
    chest:[7+1.5*sin(t,.24),0,0],
    leftLeg:[-82,0,-46],rightLeg:[-82,0,46],leftShin:[128,0,34],rightShin:[128,0,-34],
    leftArm:[-34,0,-14],rightArm:[-34,0,14],leftForearm:[-34,0,18],rightForearm:[-34,0,-18]}})},
  somersault:{clip:IDLE,ease:.1,pose:stunt('somersault',.95),head:false},
  cartwheel:{clip:IDLE,ease:.1,pose:stunt('cartwheel',.95),head:false},
  dance:{clip:IDLE,ease:.25,pose:t=>{
    const beat=sin(t,1),sway=sin(t,.5)
    return {lift:-.025+.012*sin(t,2),tip:[0,0,5*sway],turns:{
      chest:[4,16*sway,-6*sway],
      leftArm:[-58-26*beat,0,-26],rightArm:[-58+26*beat,0,26],leftForearm:[-92,0,0],rightForearm:[-92,0,0],
      leftLeg:[-10-9*beat,0,-7-4*sway],rightLeg:[-10+9*beat,0,7-4*sway],leftShin:[18+12*Math.max(0,beat),0,0],rightShin:[18+12*Math.max(0,-beat),0,0]}}
  }},
  backflip:{clip:{name:'Backflip',range:[.14,.66],seconds:1.15},hop:.62,ease:.12,head:false},
  bow:{clip:{name:'CurtainCallBow',range:[.08,.72],seconds:3.9},ease:.25,head:false},
  wave:{clip:IDLE,ease:.25,pose:t=>({turns:{rightArm:[-2,0,122+7*sin(t,1.6)],rightForearm:[-52,0,26*sin(t,1.6)],chest:[0,0,-4]}})},
  cheer:{clip:IDLE,ease:.18,pose:t=>({turns:{rightArm:[-142+9*sin(t,1.8),24,16],rightForearm:[-45,0,-47],chest:[-4,0,0]}})},
  giggle:{clip:IDLE,ease:.2,pose:t=>({lift:-.012+.01*sin(t,3.1),turns:{
    rightArm:[-81,0,-18],rightForearm:[-29,9,-33],leftArm:[-64,-6,6],leftForearm:[-27,-3,44],chest:[9+3*sin(t,3.1),0,5*sin(t,.8)]}})},
}
export const DEBBIE_PLAN:BodyPlan={
  size:1.903,
  joints:{chest:'Spine2',head:'Head',leftArm:'LeftArm',leftForearm:'LeftForeArm',rightArm:'RightArm',rightForearm:'RightForeArm',
    leftLeg:'LeftUpLeg',leftShin:':LeftLeg',rightLeg:'RightUpLeg',rightShin:':RightLeg'},
  hang:{leftArm:[0,0,78],rightArm:[0,0,-78]},
  head:['Neck','Head'],
  moves:MOVES,
}
