import { CLIPS, airTurnPose, blendMotion, isGroundStunt, sampleMotion } from './plumber-motion.ts'
import type { AirTurn, GroundStunt, Motion, Pose, V3 } from './plumber-motion.ts'
import type { Landing } from './stunt-layout.ts'
import type { World } from '../toys/world.ts'
import { add, dot, reflect } from '../toys/world.ts'
import { GLIDE, glideVelocity } from './debbie-glide.ts'
import type { GlideMode } from './debbie-glide.ts'

export type Input = { x: number; z: number; jump: boolean; slide: boolean; crouch?: boolean; stunt?: GroundStunt; wallRun?: boolean; airTurn?: AirTurn['direction']; glide?: GlideMode }
export type StuntCue = 'jump' | 'reversal' | 'wallContact' | 'kickOff' | 'crashPad'
export type Actor = { position: V3; yaw: number; motion: Motion; pose: Pose; cues?: readonly StuntCue[]; airTurn?: AirTurn; glide?: GlideMode }
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))
const axis = (n: number) => Number.isFinite(n) ? clamp(n, -1, 1) : 0
const approach = (from: number, to: number, max: number) => from + clamp(to - from, -max, max)
const angleDelta = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from))
const FLOOR_LIMIT = 1.35
export const PRACTICE_WALL = 1.5
export const WALL_RADIUS = .15
const WALL_LOCK = .23
const WALL_RUN_TIME = .72
const WALL_RUN_SPEED = 1.12
const WALL_PROBE = .055
const wallTangent = (wish: V3, normal: V3): V3 => {
  const side = wish[0]*normal[0]+wish[2]*normal[2]
  return [wish[0]-side*normal[0],0,wish[2]-side*normal[2]]
}
const wallPose = (yaw: number, normal: V3) =>
  normal[0]*Math.cos(yaw)-normal[2]*Math.sin(yaw) > 0 ? 'wallRunLeft' : 'wallRunRight'
const STUNT_DISTANCE: Record<GroundStunt, number> = {
  somersault:.46, cartwheel:.65, frontHandspring:.64, backHandspring:.60,
}
const CHAIN_WINDOW = .48
const JUMP_SPEEDS = [1.9, 2.25, 2.95]
const flips = new Set<Motion>(['flip', 'doubleJump', 'tripleJump', 'backflip'])

// Studio floor controller with optional room-model wall contacts. Furniture
// landing, equipment transfer and portals remain separate integration work.
export class PlumberController {
  position: V3 = [0, 0, 0]
  yaw = Math.PI
  motion: Motion = 'idle'
  private cannon?: { yaw: number; airborne: boolean }
  private speed: V3 = [0, 0, 0]
  private elapsed = 0
  private blendFrom: Pose | null = null
  private airTurn?: AirTurn
  private airTurnHeld = false
  private glide?: GlideMode
  private jumped = false
  private slid = false
  private jumps = 0
  private chain = 0
  private sinceLanding = Infinity
  private wallLock = 0
  private reversalCooldown = 0
  private lastWall: V3 | null = null
  private wallRun?: { normal: V3; left: number }
  private stuntPressed = false
  private stunt?: { motion: GroundStunt; start: V3; delta: V3 }

  private readonly walls?: Pick<World, 'trace'>
  private readonly support: (x: number, z: number, maxHeight: number) => Landing
  constructor(walls?: Pick<World, 'trace'>, support = (_x: number, _z: number, _maxHeight: number): Landing => ({height:0,contact:'solid'})) {
    this.walls = walls; this.support = support
  }

  get pose(): Pose {
    const pose = sampleMotion(this.motion, this.elapsed)
    return this.blendFrom && this.elapsed < .12
      ? blendMotion(this.blendFrom, pose, this.elapsed / .12)
      : pose
  }
  private play(motion: Motion, restart = false) {
    if (motion === this.motion && !restart) return
    this.blendFrom = this.pose
    this.motion = motion
    this.elapsed = 0
  }
  reset() {
    this.cannon = undefined
    this.airTurn = undefined; this.airTurnHeld = false
    this.glide = undefined
    this.position = [0, 0, 0]; this.speed = [0, 0, 0]
    this.yaw = Math.PI; this.motion = 'idle'; this.elapsed = 0
    this.jumps = 0; this.jumped = false; this.slid = false; this.blendFrom = null
    this.chain = 0; this.sinceLanding = Infinity; this.wallLock = 0; this.lastWall = null
    this.stunt = undefined; this.stuntPressed = false; this.wallRun = undefined; this.reversalCooldown = 0
  }
  enterCannon(position: V3, yaw: number): boolean {
    if (this.cannon || this.position[1] > this.support(this.position[0], this.position[2], this.position[1]+.002).height+.015
      || Math.hypot(this.position[0]-position[0],this.position[2]-position[2]) > .38
      || Math.abs(this.position[1]-position[1]) > .4) return false
    this.reset()
    this.position = [...position]
    this.cannon = {yaw,airborne:false}
    this.aimCannon(0)
    this.play('crouch',true)
    return true
  }
  aimCannon(degrees: number) {
    if (!this.cannon || this.cannon.airborne || !Number.isFinite(degrees)) return
    this.yaw = this.cannon.yaw + clamp(degrees,-18,18)*Math.PI/180
  }
  launchCannon(): boolean {
    if (!this.cannon || this.cannon.airborne) return false
    this.cannon.airborne = true
    this.speed = [Math.sin(this.yaw)*2.55,2.45,Math.cos(this.yaw)*2.55]
    this.jumps = 2
    this.play('jump',true)
    return true
  }
  get cannonPhase(): 'ready' | 'flight' | undefined {
    return this.cannon ? this.cannon.airborne ? 'flight' : 'ready' : undefined
  }
  step(input: Input, seconds: number): Actor {
    const dt = Number.isFinite(seconds) ? clamp(seconds, 0, .05) : 0
    this.elapsed += dt
    if (this.cannon && !this.cannon.airborne)
      return {position:[...this.position],yaw:this.yaw,motion:this.motion,pose:this.pose}
    if (this.cannon) input = {x:0,z:0,jump:false,slide:false,airTurn:input.airTurn}
    const turnRequest = !this.airTurnHeld ? input.airTurn : undefined
    this.airTurnHeld = !!input.airTurn
    if (this.airTurn) {
      this.airTurn.seconds += dt
      if (this.airTurn.seconds >= CLIPS.airTurn.seconds) this.airTurn = undefined
    }
    this.wallLock = Math.max(0, this.wallLock - dt)
    this.reversalCooldown = Math.max(0,this.reversalCooldown - dt)
    const cues: StuntCue[] = []
    const x = axis(input.x), z = axis(input.z), length = Math.hypot(x, z)
    const moving = length > .15
    const jump = input.jump && !this.jumped, slide = input.slide && !this.slid
    this.jumped = input.jump; this.slid = input.slide
    const prior = this.support(this.position[0], this.position[2], this.position[1] + .002)
    const ground = this.position[1] <= prior.height + .002 && this.speed[1] <= 0
    const balancing = ground && prior.contact === 'rope'
    const crouching = ground && !balancing && !!input.crouch
    const glideRequest = input.glide // Keydown or button press; gameplay sends a one-frame command.
    if (ground || jump || this.wallRun || this.cannon) this.glide = undefined
    else if (glideRequest !== undefined && this.position[1]>prior.height+.045 && this.speed[1]<=.15) {
      this.glide = this.glide===glideRequest ? undefined : glideRequest
      if (this.glide) this.airTurn = undefined
    }
    const request = input.stunt && !this.stuntPressed ? input.stunt : undefined
    this.stuntPressed = !!input.stunt
    if (this.wallRun) {
      this.airTurn = undefined
      const {normal} = this.wallRun
      const tangent = wallTangent([x,0,z],normal)
      const stride = Math.hypot(tangent[0],tangent[2])
      this.wallRun.left -= dt
      if (!jump && input.wallRun && stride >= .25 && this.wallRun.left > 0) {
        const drift: V3 = [tangent[0]/stride*WALL_RUN_SPEED,.09,tangent[2]/stride*WALL_RUN_SPEED]
        const next = add(this.position,drift,dt)
        const center = add(this.position,[0,.24,0]), at = add(next,[0,.24,0])
        const beside = this.walls?.trace(at,add(at,normal,-WALL_PROBE),WALL_RADIUS)
        const closed = Math.abs(next[0])>FLOOR_LIMIT || Math.abs(next[2])>FLOOR_LIMIT ||
          !!this.walls?.trace(center,at,WALL_RADIUS)
        if (!closed && beside && dot(beside.normal,normal) > .95) {
          this.position = next
          this.speed = drift
          this.yaw = Math.atan2(drift[0],drift[2])
          this.play(wallPose(this.yaw,normal))
          return { position:[...this.position], yaw:this.yaw, motion:this.motion, pose:this.pose }
        }
      }
      this.wallRun = undefined
      this.speed = jump ? add([this.speed[0]*.58,1.65,this.speed[2]*.58],normal,.95)
        : [this.speed[0],-.15,this.speed[2]]
      if (jump) {
        this.yaw = Math.atan2(this.speed[0],this.speed[2])
        this.wallLock = WALL_LOCK
        cues.push('kickOff')
      }
      this.play(jump ? 'wallBounce' : 'fall',true)
      return { position:[...this.position], yaw:this.yaw, motion:this.motion, pose:this.pose, cues }
    }
    if (request && isGroundStunt(request) && !this.stunt && ground && prior.contact === 'solid' && !jump && !slide && this.wallLock === 0) {
      // Snap the move's start heading to the player's stick, not the camera.
      if (moving) this.yaw = Math.atan2(x,z)
      const offset = request === 'cartwheel' ? Math.PI/2 : request === 'backHandspring' ? Math.PI : 0
      const distance = STUNT_DISTANCE[request]
      this.stunt = {motion:request,start:[...this.position],delta:[Math.sin(this.yaw+offset)*distance,0,Math.cos(this.yaw+offset)*distance]}
      this.speed = [0,0,0]; this.chain = 0
      this.play(request,true)
    }
    if (this.stunt) {
      const {motion,start,delta} = this.stunt
      const phase = Math.min(1,this.elapsed/CLIPS[motion].seconds)
      const target = add(start,delta,phase*phase*(3-2*phase))
      const center = add(this.position,[0,.24,0])
      const blocked = Math.abs(target[0]) > FLOOR_LIMIT || Math.abs(target[2]) > FLOOR_LIMIT ||
        !!this.walls?.trace(center,add(target,[0,.24,0]),WALL_RADIUS)
      const support = this.support(target[0],target[2],target[1]+.065)
      if (!blocked && support.contact === 'solid' && Math.abs(support.height-start[1]) <= .025) {
        this.position = [target[0],support.height,target[2]]
        const actor: Actor = { position:[...this.position], yaw:this.yaw, motion, pose:this.pose }
        if (phase === 1) { this.stunt = undefined; this.play('idle') }
        return actor
      }
      // Do not turn an interrupted tumble into a fall through a ledge, a
      // collision bypass, or an automatic bounce on a requested move.
      this.stunt = undefined
      this.play('idle')
      return { position:[...this.position], yaw:this.yaw, motion:this.motion, pose:this.pose }
    }
    if (ground) this.sinceLanding += dt
    let turning = false
    if (moving && !crouching && this.wallLock === 0) {
      const target = Math.atan2(x, z)
      const delta = angleDelta(this.yaw, target)
      turning = Math.abs(delta) > .6
      this.yaw += clamp(delta, -10 * dt, 10 * dt)
    }

    // A real skid/reversal cue needs opposing intent and appreciable ground speed.
    const groundSpeed = Math.hypot(this.speed[0],this.speed[2])
    if (dt > 0 && ground && !balancing && !crouching && !jump && !slide && moving &&
        this.wallLock === 0 && this.reversalCooldown === 0 && groundSpeed > .37 &&
        (this.speed[0]*x + this.speed[2]*z) / (groundSpeed*length) < -.67) {
      cues.push('reversal'); this.reversalCooldown = .31
    }
    if (jump && (ground || this.jumps < 2)) {
      cues.push('jump')
      this.jumps = ground ? 1 : this.jumps + 1
      if (ground && crouching) {
        this.chain = 0; this.speed[1] = 2.65
        this.play('backflip', true)
      } else if (ground) {
        this.chain = moving && this.sinceLanding <= CHAIN_WINDOW && this.chain < 3 ? this.chain + 1 : 1
        this.speed[1] = JUMP_SPEEDS[this.chain - 1]!
        this.play(this.chain === 3 ? 'tripleJump' : this.chain === 2 ? 'chainJump' : 'jump', true)
      } else {
        // Aerial double jump remains available but breaks the ground-hop combo.
        this.chain = 0; this.speed[1] = 1.65
        this.play('doubleJump', true)
      }
    } else if (slide && ground && !balancing && Math.hypot(this.speed[0], this.speed[2]) > .25) {
      this.chain = 0; this.play('slide')
    }
    const locked = (this.motion === 'slide' || this.motion === 'land') && this.elapsed < CLIPS[this.motion].seconds
    const speed = moving && !crouching ? (balancing ? .42 : .92) / Math.max(1, length) : 0
    if (this.wallLock === 0 && !this.cannon && !this.glide) {
      this.speed[0] = approach(this.speed[0], locked ? 0 : x * speed, (locked ? 1.6 : 4.2) * dt)
      this.speed[2] = approach(this.speed[2], locked ? 0 : z * speed, (locked ? 1.6 : 4.2) * dt)
    }
    const wasAir = !ground || this.speed[1] > 0
    if (this.glide && wasAir) this.speed = glideVelocity(this.glide,this.speed,x,z,this.yaw,dt)
    else if (wasAir) this.speed[1] -= 6 * dt
    const center: V3 = [this.position[0], this.position[1] + .24, this.position[2]]
    const next = add(center, [this.speed[0], 0, this.speed[2]], dt)
    const hit = this.walls?.trace(center, next, WALL_RADIUS)
    if (hit && Math.abs(hit.normal[1]) < .2) {
      const at = add(hit.point, hit.normal, .002)
      this.position[0] = at[0]; this.position[2] = at[2]
      this.cannon = undefined
      this.glide = undefined
      const into = dot(this.speed, hit.normal)
      const tangent = wallTangent([x,0,z],hit.normal)
      const stride = Math.hypot(tangent[0],tangent[2])
      if (input.wallRun && wasAir && into < -.01 && (this.position[1] > .045 || (jump && this.speed[1] > .5)) && stride >= .25 &&
          (!this.lastWall || dot(this.lastWall,hit.normal) < .9)) {
        const normal: V3 = [...hit.normal]
        this.airTurn = undefined
        this.wallRun = {normal,left:WALL_RUN_TIME}
        this.lastWall = normal
        this.jumps = 1; this.chain = 0
        this.speed = [tangent[0]/stride*WALL_RUN_SPEED,.09,tangent[2]/stride*WALL_RUN_SPEED]
        this.yaw = Math.atan2(this.speed[0],this.speed[2])
        this.play(wallPose(this.yaw,normal),true)
        cues.push('wallContact')
        return { position:[...this.position], yaw:this.yaw, motion:this.motion, pose:this.pose, cues }
      }
      if (wasAir && into < -.01 && (into < -.16 || dot([x, 0, z], hit.normal) < -.25) &&
        (!this.lastWall || dot(this.lastWall, hit.normal) < .9)) {
        const reflected = reflect(this.speed, hit.normal, 1.25)
        const rebound = add(reflected, hit.normal, Math.max(0, .85 - dot(reflected, hit.normal)))
        this.speed[0] = rebound[0]; this.speed[2] = rebound[2]
        this.speed[1] = Math.max(this.speed[1], 1.65)
        this.wallLock = WALL_LOCK; this.lastWall = [...hit.normal]
        this.chain = 0; this.jumps = 1
        this.yaw = Math.atan2(rebound[0], rebound[2]); this.play('wallBounce', true)
        cues.push('wallContact')
      } else if (into < 0) {
        this.speed[0] -= into * hit.normal[0]; this.speed[2] -= into * hit.normal[2]
      }
    } else {
      for (const index of [0, 2] as const) {
        this.position[index] = clamp(next[index], -FLOOR_LIMIT, FLOOR_LIMIT)
        if (Math.abs(this.position[index]) === FLOOR_LIMIT) this.speed[index] = 0
      }
    }
    const oldY = this.position[1]
    const support = this.support(this.position[0], this.position[2], oldY + (wasAir ? .002 : .065))
    const nextY = Math.max(0, oldY + this.speed[1] * dt)
    // The ground tolerance can snap a descending actor the last 2 mm
    // without a nominal air frame. Treat that snap onto a crash pad as the
    // same physical touchdown, so high refresh rates cannot lose the cue.
    const settlesOnCrash = !wasAir && this.speed[1] < 0 && support.contact === 'crash' &&
      oldY > support.height && oldY <= support.height + .002
    const landed = settlesOnCrash || (wasAir && this.speed[1] <= 0 && nextY <= support.height)
    const followed = !wasAir && Math.abs(support.height-oldY) <= .065
    this.position[1] = landed || followed ? support.height : nextY
    if (landed) {
      this.cannon = undefined
      this.glide = undefined
      this.jumps = 0; this.sinceLanding = 0; this.lastWall = null; this.wallLock = 0
      this.speed[1] = support.contact === 'spring' && this.speed[1] < -.45 ? 2.6 : 0
      if (support.contact === 'crash') { this.speed[0] = this.speed[2] = this.chain = 0; cues.push('crashPad') }
      if (this.speed[1] > 0) { this.chain = 0; this.jumps = 1; this.play('jump', true) }
      else if (support.contact === 'rope') this.play(moving ? 'ropeBalance' : 'ropeIdle')
      else this.play('land')
    } else if ((wasAir && !landed) || (!followed && this.position[1] > support.height)) {
      if (this.glide) this.play(GLIDE[this.glide].motion)
      else if (this.motion === 'doubleJump' && this.elapsed >= .14) this.play('flip')
      else if (this.speed[1] < 0 && !((flips.has(this.motion) || this.motion === 'wallBounce')
        && this.elapsed < CLIPS[this.motion].seconds)) this.play('fall')
    } else if (followed && support.contact === 'rope') {
      this.chain = 0; this.play(moving ? 'ropeBalance' : 'ropeIdle')
    } else if (crouching && this.motion !== 'slide') {
      this.chain = 0; this.play('crouch')
    } else if (!locked && this.motion !== 'land') {
      if (moving) {
        if (turning) this.play('turn')
        else if (this.motion !== 'turn' || this.elapsed >= CLIPS.turn.seconds) this.play('run')
      } else if (Math.hypot(this.speed[0], this.speed[2]) > .12) this.play('skid')
      else if (this.motion !== 'skid' || this.elapsed >= CLIPS.skid.seconds) this.play('idle')
    } else if (this.motion === 'land' && !locked) {
      this.play(moving ? 'run' : 'idle')
    }
    const inFreeFlight = !landed && ((wasAir && this.position[1] > support.height+.002) ||
      (!followed && this.position[1] > support.height+.002)) &&
      (this.motion === 'fall' || this.motion === 'jump' || this.motion === 'chainJump')
    if (!inFreeFlight) this.airTurn = undefined
    // A tap chooses the look, never a new force or a different steering path.
    if (inFreeFlight && !ground && !this.airTurn && (turnRequest === -1 || turnRequest === 1))
      this.airTurn = {direction:turnRequest,seconds:dt}
    const turn = this.airTurn ? {...this.airTurn} : undefined
    return { position: [...this.position], yaw:this.yaw, motion:turn ? 'airTurn' : this.motion,
      pose:turn ? airTurnPose(this.pose,turn) : this.pose, cues, airTurn:turn, glide:this.glide }
  }
}

export const ROPE_HEIGHT = .46
export const ROPE_HALF_LENGTH = 1.08
export const ROPE_DEPTHS = [-.52, .52] as const
const ROPE_DURATION = CLIPS.ropeTransferFlip.seconds
// Two fixed practice ropes. World-space transfer endpoints are exact and the
// authored flip is visual only; the later jungle gym can supply other anchors.
export class RopePracticeController {
  position: V3 = [0, ROPE_HEIGHT, ROPE_DEPTHS[0]]
  yaw = Math.PI / 2
  motion: Motion = 'ropeIdle'
  private rope = 0
  private elapsed = 0
  private jumped = false
  private transfer: { from: number; to: number; time: number } | null = null
  reset() {
    this.position = [0, ROPE_HEIGHT, ROPE_DEPTHS[0]]
    this.yaw = Math.PI / 2; this.motion = 'ropeIdle'
    this.rope = 0; this.elapsed = 0; this.jumped = false; this.transfer = null
  }
  step(input: Input, seconds: number): Actor {
    const dt = Number.isFinite(seconds) ? clamp(seconds, 0, .05) : 0
    const x = axis(input.x)
    const jump = input.jump && !this.jumped
    this.jumped = input.jump
    if (jump && !this.transfer) {
      const to = 1 - this.rope
      this.transfer = { from: this.rope, to, time: 0 }
      this.yaw = to === 1 ? 0 : Math.PI
      this.motion = 'ropeTransferFlip'; this.elapsed = 0
    }
    if (this.transfer) {
      const t = this.transfer
      t.time = Math.min(ROPE_DURATION, t.time + dt)
      const u = t.time / ROPE_DURATION
      this.position[1] = ROPE_HEIGHT + .43 * Math.sin(Math.PI * u)
      this.position[2] = ROPE_DEPTHS[t.from]! + (ROPE_DEPTHS[t.to]! - ROPE_DEPTHS[t.from]!) * u
      this.elapsed = t.time
      if (u === 1) {
        this.rope = t.to; this.transfer = null
        this.position[1] = ROPE_HEIGHT; this.position[2] = ROPE_DEPTHS[this.rope]!
        this.yaw = Math.PI / 2; this.motion = 'ropeIdle'; this.elapsed = 0
      }
    } else {
      const moving = Math.abs(x) > .15
      const motion = moving ? 'ropeBalance' : 'ropeIdle'
      if (motion !== this.motion) { this.motion = motion; this.elapsed = 0 }
      this.elapsed += dt
      if (moving) {
        this.yaw = x > 0 ? Math.PI / 2 : -Math.PI / 2
        this.position[0] = clamp(this.position[0] + x * .45 * dt, -ROPE_HALF_LENGTH, ROPE_HALF_LENGTH)
      }
    }
    return { position: [...this.position], yaw: this.yaw, motion: this.motion, pose: sampleMotion(this.motion, this.elapsed) }
  }
}
