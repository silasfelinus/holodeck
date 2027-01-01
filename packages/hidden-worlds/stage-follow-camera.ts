import type { V3 } from './plumber-motion.ts'

export const STAGE_FEED_INTERVAL_MS = 56
export type FollowShot = { position:V3; target:V3 }
const finite=(v:V3)=>v.every(Number.isFinite)

/** Cosmetic position only. Never feeds back to player view, controls or physics. */
export function stageFollowShot(last:FollowShot | undefined, subject:V3, seconds:number):FollowShot | undefined {
  if(!finite(subject))return
  const center:V3=[subject[0],subject[1]+.26,subject[2]]
  const previous=last?.target
  const dt=Number.isFinite(seconds)?Math.min(.1,Math.max(seconds,0)):0
  let target=center
  if(previous&&finite(previous)){
    const distance=Math.hypot(...center.map((c,i)=>c-previous[i]!))
    if(distance<1.35&&distance>0){
      // Small catch-up for movement on the feed, no random shake. Cap the
      // framing error even on a cannon launch so Debbie cannot leave frame.
      const settle=Math.max(1-Math.exp(-9*dt),1-.14/distance)
      target=center.map((c,i)=>previous[i]!+(c-previous[i]!)*settle) as V3
    }
  }
  return {position:[target[0]-.19,target[1]+.12,target[2]-1.13],target}
}

/** Wall-clock cap, regardless of display refresh. Re-entry should refresh now. */
export function stageFeedDue(now:number,last:number) {
  return Number.isFinite(now)&&(now<last||now-last>=STAGE_FEED_INTERVAL_MS)
}
