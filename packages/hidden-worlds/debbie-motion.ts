import { CLIPS } from './plumber-motion.ts'
import type { Motion } from './plumber-motion.ts'

export const DEBBIE_FLOOR_CLIPS = ['Idle','Walk','Run','Slide','RunningJump','Backflip','RopeClimb'] as const
type Clip = typeof DEBBIE_FLOOR_CLIPS[number]
type Recipe = { clip: Clip; loop?: boolean; still?: number; range?: readonly [number,number] }
const IDLE: Recipe = {clip:'Idle',loop:true}
const WALK: Recipe = {clip:'Walk',loop:true}
const RUN: Recipe = {clip:'Run',loop:true}
const JUMP: Recipe = {clip:'RunningJump',range:[.02,.34]}
const FLIP: Recipe = {clip:'Backflip',range:[.14,.66]}
const FLOOR: Partial<Record<Motion,Recipe>> = {
  idle:IDLE, idleStretch:IDLE, wallEnter:WALK, wallExit:WALK,
  floorEnter:{clip:'RopeClimb',range:[.04,.86]},
  floorExit:{clip:'RopeClimb',range:[.86,.04]},
  skid:{clip:'Slide',range:[.55,.99]},
  slide:{clip:'Slide',range:[0,.99]},
  crouch:{clip:'Slide',still:.30},
  jump:JUMP, doubleJump:JUMP, chainJump:JUMP, wallBounce:JUMP,
  flip:FLIP, tripleJump:FLIP, backflip:FLIP,
  fall:{clip:'RunningJump',still:.27},
  land:{clip:'RunningJump',range:[.29,.43]},
}
const TRANSITION = .095
const GAIT = new Set<Clip>(['Walk','Run'])

/** Pose selection and time only. The gameplay controller still owns XYZ and yaw. */
export class DebbieMotion {
  private recipe?: Recipe
  private motion?: Motion
  private phase = 0
  private blendTime = TRANSITION

  reset() {
    this.recipe = this.motion = undefined
    this.phase = 0
    this.blendTime = TRANSITION
  }

  step(motion: Motion, metresPerSecond: number, delta: number) {
    const dt = Number.isFinite(delta) ? Math.max(0,Math.min(.05,delta)) : 0
    const speed = Number.isFinite(metresPerSecond) ? Math.max(0,Math.min(1.25,metresPerSecond)) : 0
    const recipe = motion === 'run' || motion === 'turn'
      ? (speed >= (this.recipe?.clip === 'Run' ? .49 : .61) ? RUN : WALK)
      : FLOOR[motion]
    if (!recipe) { this.reset(); return }
    const changed = recipe !== this.recipe
    const restart = !changed && !recipe.loop && motion !== this.motion
    if (changed || restart) {
      const preserveGait = this.recipe && GAIT.has(this.recipe.clip) && GAIT.has(recipe.clip)
      if (!preserveGait) this.phase = 0
      this.blendTime = this.recipe ? 0 : TRANSITION
    } else {
      const duration = GAIT.has(recipe.clip)
        ? (recipe.clip === 'Walk' ? 1.1 : .61)
        : CLIPS[motion].seconds
      const rate = GAIT.has(recipe.clip) ? Math.max(.45,speed/(recipe.clip==='Walk'?.5:.9)) : 1
      this.phase += dt*rate/duration
      this.phase = recipe.loop ? this.phase % 1 : Math.min(1,this.phase)
      this.blendTime = Math.min(TRANSITION,this.blendTime+dt)
    }
    this.recipe = recipe
    this.motion = motion
    const [start,end] = recipe.range ?? [0,1]
    const t = this.blendTime/TRANSITION
    return { clip:recipe.clip, phase:recipe.still ?? start+(end-start)*this.phase,
      blend:t*t*(3-2*t), changed:changed||restart }
  }
}

// Use the artistic crouch/compression in grounded clips but discard all baked
// root travel. Airborne height comes from the controller, not the Meshy file.
export function debbiePelvisOffset(clip: string, offset: number): number {
  if (!Number.isFinite(offset)) return 0
  if (clip === 'Slide') return Math.max(-.76,Math.min(.05,offset))
  if (clip === 'Idle' || clip === 'Walk' || clip === 'Run') return Math.max(-.11,Math.min(.11,offset))
  return 0
}
