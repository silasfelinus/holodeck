import { boardWorld } from './high-dive.ts'
import type { V3 } from './plumber-motion.ts'
import type { FollowShot } from './stage-follow-camera.ts'
import type { Piece } from './stunt-layout.ts'

export const MIDNIGHT_LADDER_CLIP='Test the Plumb Ladder'
export const MIDNIGHT_RETREAT_CLIP='Retreat and hold'
export const MIDNIGHT_WALK_CLIP='Cautious walk'
export const MIDNIGHT_BEAT_SECONDS=4.29
export const MIDNIGHT_MEOW_SECONDS=1.55
const ladderZ=-.29, forwardToRung=.278
const smooth=(p:number)=>{const t=Math.max(0,Math.min(1,p));return t*t*(3-2*t)}

export type MidnightFrame={
  position:V3; yaw:number; shot:FollowShot; clip:string; phase:number
}

/** This is local authored blocking; no camera poses come from the player or headset. */
export function midnightLadderFrame(piece:Piece,t:number):MidnightFrame|undefined {
  if(piece.kind!=='ceilingBoard'||!Number.isFinite(t)||t<0||t>=MIDNIGHT_BEAT_SECONDS)return
  let phase=0, clip=MIDNIGHT_LADDER_CLIP, back=0, turn=0
  if(t<2.61){
    phase=smooth((t-.15)/2.44)
    back=.09*smooth((t-2.28)/.33)
  }else if(t<3.07){
    clip=MIDNIGHT_RETREAT_CLIP
    const p=smooth((t-2.61)/.46)
    phase=.07+.46*p; back=.09+.06*p
  }else{
    clip=MIDNIGHT_WALK_CLIP
    phase=((t-3.07)*1.12)%1
    back=.15+.30*smooth((t-3.07)/1.22)
    turn=Math.PI*smooth((t-3.07)/.41)
  }
  const mark=ladderZ-forwardToRung
  const aim=mark+.063-.145*smooth((t-2.78)/1.4)
  return {
    position:boardWorld(piece,[0,0,mark-back]), yaw:piece.turn*Math.PI/2+turn, clip, phase,
    shot:{position:boardWorld(piece,[1.23,.29,aim+.138]),target:boardWorld(piece,[0,.183,aim])},
  }
}
