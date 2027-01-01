import { CAT_APPARATUS } from './cat-playground.ts'
import { PolePractice, PoolPractice, TrapezePractice } from './plumber-equipment.ts'
import type { EquipmentActor } from './plumber-equipment.ts'
import type { Input } from './plumber-controller.ts'
import { blendMotion, sampleMotion } from './plumber-motion.ts'
import type { V3 } from './plumber-motion.ts'

export type CatApparatus = keyof typeof CAT_APPARATUS
export const CAT_APPARATUS_LABELS: Record<CatApparatus,string> = {
  trapeze:'Trapeze', pole:'Climbing pole', pool:'Splash pool',
}
export function nearCatApparatus(position:V3): CatApparatus | undefined {
  return (Object.keys(CAT_APPARATUS) as CatApparatus[])
    .map(id=>({id,entry:CAT_APPARATUS[id].entry}))
    .filter(({entry})=>Math.abs(entry[1]-position[1])<=.025)
    .map(({id,entry})=>({id,distance:Math.hypot(entry[0]-position[0],entry[2]-position[2])}))
    .filter(a=>a.distance<=.32)
    .sort((a,b)=>a.distance-b.distance)[0]?.id
}
const transform = (point:V3,id:CatApparatus):V3 => {
  const { origin,scale } = CAT_APPARATUS[id]
  return [origin[0]+point[0]*scale,origin[1]+point[1]*scale,origin[2]+point[2]*scale]
}
const mix = (a:V3,b:V3,t:number):V3 => [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]

/** Attach to an apparatus in the existing floor room, then put the performer back on that floor. */
export class CatPlaygroundEquipment {
  private readonly rigs = {trapeze:new TrapezePractice(),pole:new PolePractice(),pool:new PoolPractice()}
  private state?: {id:CatApparatus; from:V3; time:number; first:boolean; mounted:boolean; last?: EquipmentActor; landing?:V3; leaving?:number}
  get active() { return this.state?.id }
  get readyToLeave() { return this.state?.id === 'pool' && this.state.mounted && this.state.leaving === undefined }
  reset() { this.state = undefined; for (const rig of Object.values(this.rigs)) rig.reset() }
  enter(position:V3) {
    if (this.state) return false
    const id = nearCatApparatus(position)
    if (!id) return false
    this.rigs[id].reset()
    this.state = {id,from:[...position],time:0,first:true,mounted:false}
    return true
  }
  enterPoolFromDive(position:V3,yaw:number){
    const p=CAT_APPARATUS.pool,local=position.map((n,i)=>(n-p.origin[i])/p.scale) as V3
    this.rigs.pool.startAt(local,yaw)
    this.state={id:'pool',from:[...position],time:1,first:false,mounted:true}
  }
  leave() {
    const state = this.state
    if (state && this.readyToLeave && state.last) state.leaving=0
  }
  step(input:Input,seconds:number): {actor:EquipmentActor; exit?:{position:V3;yaw:number}} | undefined {
    const s = this.state
    if (!s) return
    const dt = Number.isFinite(seconds) ? Math.max(0,Math.min(.05,seconds)) : 0
    if (s.leaving !== undefined && s.last) {
      s.leaving+=dt
      const t=Math.min(1,s.leaving/.42)
      const from=s.last
      const entry=CAT_APPARATUS[s.id].entry
      const position=mix(from.position,entry,t*t*(3-2*t))
      position[1]+=.14*Math.sin(t*Math.PI)
      const begin=blendMotion(from.pose,sampleMotion('poleClimb',s.leaving),Math.min(1,t*3))
      const actor:EquipmentActor={position,yaw:Math.PI,motion:'poleDismount',
        pose:blendMotion(begin,sampleMotion('idle',0),Math.max(0,(t-.64)/.36))}
      if (t===1) { this.reset(); return {actor,exit:{position:[...entry],yaw:actor.yaw}} }
      return {actor}
    }
    s.time += dt
    const attach = Math.min(1,s.time/.22)
    const first = s.first && attach===1
    if (first) s.first=false
    const actor = this.rigs[s.id].step(attach===1 ? {...input,jump:first ? s.id!=='pool' : input.jump}
      : {x:0,z:0,jump:false,slide:false},attach===1?dt:0)
    const world = transform(actor.position,s.id)
    world[0]=Math.max(-1.35,Math.min(1.35,world[0]))
    world[2]=Math.max(-1.35,Math.min(1.35,world[2]))
    const blend = attach*attach*(3-2*attach)
    const result:EquipmentActor = {...actor,position:attach===1 ? world : mix(s.from,world,blend),
      grip:actor.grip ? {...actor.grip,point:transform(actor.grip.point,s.id)} : undefined,
      bar:actor.bar ? transform(actor.bar,s.id) : undefined}
    if (actor.motion === 'land') s.landing = world
    if (s.mounted && s.landing && actor.motion === 'idle' && s.last) {
      const exit = {position:s.landing,yaw:s.last.yaw}
      const last = s.last
      this.reset()
      return {actor:last,exit}
    }
    s.mounted ||= attach===1
    s.last = result
    return {actor:result}
  }
}
