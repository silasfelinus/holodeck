import type { V3 } from './plumber-motion.ts'

export const GLIDE_MODES = ['squirrel','umbrella','parachute'] as const
export type GlideMode = typeof GLIDE_MODES[number]

export const GLIDE = {
  squirrel: { label:'Squirrel suit', motion:'squirrelGlide', speed:1.30, sink:.79, steer:3.2, brake:6, forward:true },
  umbrella: { label:'Umbrella', motion:'umbrellaGlide', speed:.73, sink:.53, steer:2.4, brake:8, forward:false },
  parachute: { label:'Parachute', motion:'parachuteGlide', speed:.40, sink:.30, steer:1.7, brake:9, forward:false },
} as const satisfies Record<GlideMode,{label:string; motion:string; speed:number; sink:number; steer:number; brake:number; forward:boolean}>

const approach = (from: number, to: number, amount: number) => from+Math.max(-amount,Math.min(amount,to-from))

// Target a bounded sink instead of adding lift. Early deploy and cancellation
// preserve momentum, and the shared controller still performs all contacts.
export function glideVelocity(mode: GlideMode, velocity: V3, x: number, z: number, yaw: number, dt: number): V3 {
  const gear=GLIDE[mode], length=Math.hypot(x,z)
  let targetX=0, targetZ=0
  if (gear.forward) {
    targetX=Math.sin(yaw)*gear.speed; targetZ=Math.cos(yaw)*gear.speed
  } else if (length>.15) {
    targetX=x*gear.speed/Math.max(1,length); targetZ=z*gear.speed/Math.max(1,length)
  }
  return [approach(velocity[0],targetX,gear.steer*dt),
    approach(velocity[1],-gear.sink,gear.brake*dt),approach(velocity[2],targetZ,gear.steer*dt)]
}
