import type { Pose } from '../../../packages/scene-protocol/index.ts'
import { roomSpeakerPosition } from './spatialRoomAudio.ts'
export type CinemaFit = 'contain' | 'cover'
export function cinemaScreenPose(spawn: Pose): Pose {
  return { position: roomSpeakerPosition(spawn), rotation: [...spawn.rotation] }
}
export function cinemaImageRect(w: number,h: number,W: number,H: number,fit: CinemaFit,zoom: number) {
  if (![w,h,W,H].every(x=>Number.isFinite(x)&&x>0) || !Number.isFinite(zoom)||zoom<1||zoom>2||!['contain','cover'].includes(fit)) return
  const scale=(fit==='contain'?Math.min:Math.max)(W/w,H/h)*zoom
  return {x:(W-w*scale)/2,y:(H-h*scale)/2,width:w*scale,height:h*scale}
}
