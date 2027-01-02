import type { RoomPlane } from './room-model.ts'
import { add, type Vec3 } from '../toys/world.ts'

export const ROOM_SIDES = ['front','back','left','right'] as const
export type VirtualSide = typeof ROOM_SIDES[number]
export type VirtualDistances = Record<VirtualSide, number>
export const VIRTUAL_ROOM_DEFAULT = {front:2,back:1.5,left:1.5,right:1.5}
export const VIRTUAL_WALL_TAG = 'virtual-toy-practice'
export const VIRTUAL_WALL_HEIGHT = 2.15

export const distanceStep = (value:number, delta:number) => Math.min(5,Math.max(.75,Math.round((value+delta)*4)/4))
export type VirtualAnchor = { at:Vec3; forward:Vec3; right:Vec3; scale:number }

export function virtualAnchor(eye:Vec3, ahead:Vec3, floor:number, scale:number, rightHanded=false):VirtualAnchor|undefined {
  const horizontal=Math.hypot(ahead[0],ahead[2])
  if(![...eye,...ahead,floor,scale].every(Number.isFinite)||horizontal<.12||scale<=0)return
  const forward:Vec3=[ahead[0]/horizontal,0,ahead[2]/horizontal], sign=rightHanded?-1:1
  return {at:[eye[0],floor,eye[2]],forward,right:[sign*forward[2],0,-sign*forward[0]],scale}
}

/** Stage-space finite faces. Distances are real metres from a single captured horizontal pose. */
export function virtualTrialWalls(anchor:VirtualAnchor, metres:VirtualDistances):RoomPlane[]{
  const {at,forward:f,right:r,scale}=anchor, h=VIRTUAL_WALL_HEIGHT*scale
  const d=Object.fromEntries(ROOM_SIDES.map(side=>[side,metres[side]*scale])) as VirtualDistances
  const mid=add(at,[0,1,0],h/2), span=[d.left+d.right,d.front+d.back] as const
  const row=add(mid,r,(d.right-d.left)/2), col=add(mid,f,(d.front-d.back)/2)
  const make=(side:VirtualSide,c:Vec3,dir:Vec3,sign:number,u:Vec3,width:number):RoomPlane=>({
    id:'virtual-practice-'+side,label:'wall',center:add(c,dir,d[side]*sign),
    normal:[-sign*dir[0],0,-sign*dir[2]],u,width,height:h,tags:[VIRTUAL_WALL_TAG],
  })
  return [
    make('front',row,f,1,r,span[0]),make('back',row,f,-1,r,span[0]),
    make('left',col,r,-1,f,span[1]),make('right',col,r,1,f,span[1]),
  ]
}
