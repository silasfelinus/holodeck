import type { Vec3, World } from './world.ts'

export const CARD_TABLE = { height: .74, width: 1.08, depth: .78, playX: .44, playZ: .29 } as const
export const CARD_TABLE_PARK = [.32,0] as const
export const CARD_TABLE_NINE = Array.from({length:9},(_,i)=>[-.15+(i%3-1)*.135,(1-Math.floor(i/3))*.15] as const)
export type CardTablePose = { at: Vec3; yaw: number }
export function tablePoint(pose: CardTablePose, x: number, z: number): Vec3 {
  const s = Math.sin(pose.yaw), c = Math.cos(pose.yaw)
  return [pose.at[0] + c*x + s*z, pose.at[1] + CARD_TABLE.height, pose.at[2] - s*x + c*z]
}
export function cardTableWorld(world: World, pose: CardTablePose): World {
  const top = pose.at[1] + CARD_TABLE.height, s = Math.sin(pose.yaw), c = Math.cos(pose.yaw)
  const fits = (x: number,z: number) => {
    const dx=x-pose.at[0], dz=z-pose.at[2]
    return Math.abs(c*dx-s*dz)<=CARD_TABLE.playX && Math.abs(s*dx+c*dz)<=CARD_TABLE.playZ
  }
  return {
    trace(from,to,radius) {
      const hit=world.trace(from,to,radius), y=top+radius
      if(from[1]<y || to[1]>=y) return hit
      const at=(from[1]-y)/(from[1]-to[1])
      const point:Vec3=[from[0]+(to[0]-from[0])*at,y,from[2]+(to[2]-from[2])*at]
      return at<(hit?.at??Infinity) && fits(point[0],point[2]) ? {at,point,normal:[0,1,0]} : hit
    },
    under(x,z,y) {
      const base=world.under(x,z,y)
      return top<=y && fits(x,z) && !(base>=top) ? top : base
    },
  }
}
export function findCardTable(world:World, eyes:Vec3, floor:number, yaw:number):CardTablePose|null {
  if(![...eyes,floor,yaw].every(Number.isFinite)) return null
  const s=Math.sin(yaw), c=Math.cos(yaw)
  for(const reach of [.84,1.05,1.25]) {
    const x=eyes[0]+s*reach, z=eyes[2]+c*reach
    const ground=world.under(x,z,floor+.08)
    if(!Number.isFinite(ground) || Math.abs(ground-floor)>.08) continue
    const pose={at:[x,ground,z] as Vec3,yaw}, top=ground+CARD_TABLE.height
    if(world.trace([eyes[0],top,eyes[2]],[x,top,z],.045)) continue
    const corners=[[-.54,-.39],[.54,-.39],[.54,.39],[-.54,.39]].map(([a,b])=>tablePoint(pose,a!,b!))
    if(corners.some(([cx,,cz])=>{
      const base=world.under(cx,cz,top+.1)
      return !Number.isFinite(base)||Math.abs(base-ground)>.08
    })) continue
    if(corners.some((a,i)=>world.trace(a,corners[(i+1)%4]!,.025))) continue
    return pose
  }
  return null
}
