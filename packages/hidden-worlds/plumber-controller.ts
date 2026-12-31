import { CLIPS, blendMotion, sampleMotion } from './plumber-motion.ts'
import type { Motion, Pose, V3 } from './plumber-motion.ts'

export type Input = { x: number; z: number; jump: boolean; slide: boolean }
export type Actor = { position: V3; yaw: number; motion: Motion; pose: Pose }
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))
const axis = (n: number) => Number.isFinite(n) ? clamp(n, -1, 1) : 0
const approach = (from: number, to: number, max: number) => from + clamp(to - from, -max, max)
const angleDelta = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from))
const FLOOR_LIMIT = 1.35

// Local-only floor controller for the rig studio. The later room course owns
// collision against furniture, walls, traversal tools and scanned surfaces.
export class PlumberController {
  position: V3 = [0, 0, 0]
  yaw = Math.PI
  motion: Motion = 'idle'
  private speed: V3 = [0, 0, 0]
  private elapsed = 0
  private blendFrom: Pose | null = null
  private jumped = false
  private slid = false
  private jumps = 0

  get pose(): Pose {
    const pose = sampleMotion(this.motion, this.elapsed)
    return this.blendFrom && this.elapsed < .12
      ? blendMotion(this.blendFrom, pose, this.elapsed / .12)
      : pose
  }
  private play(motion: Motion) {
    if (motion === this.motion) return
    this.blendFrom = this.pose
    this.motion = motion
    this.elapsed = 0
  }
  reset() {
    this.position = [0, 0, 0]; this.speed = [0, 0, 0]
    this.yaw = Math.PI; this.motion = 'idle'; this.elapsed = 0
    this.jumps = 0; this.jumped = false; this.slid = false; this.blendFrom = null
  }
  step(input: Input, seconds: number): Actor {
    const dt = Number.isFinite(seconds) ? clamp(seconds, 0, .05) : 0
    this.elapsed += dt
    const x = axis(input.x), z = axis(input.z), length = Math.hypot(x, z)
    const moving = length > .15
    const jump = input.jump && !this.jumped, slide = input.slide && !this.slid
    this.jumped = input.jump; this.slid = input.slide
    const ground = this.position[1] <= 0 && this.speed[1] <= 0
    let turning = false
    if (moving) {
      const target = Math.atan2(x, z)
      const delta = angleDelta(this.yaw, target)
      turning = Math.abs(delta) > .6
      this.yaw += clamp(delta, -10 * dt, 10 * dt)
    }

    if (jump && (ground || this.jumps < 2)) {
      this.jumps = ground ? 1 : this.jumps + 1
      this.speed[1] = ground ? 1.9 : 1.65
      this.play(ground ? 'jump' : 'doubleJump')
    } else if (slide && ground && Math.hypot(this.speed[0], this.speed[2]) > .25) {
      this.play('slide')
    }
    const locked = (this.motion === 'slide' || this.motion === 'land') && this.elapsed < CLIPS[this.motion].seconds
    const speed = moving ? .92 / Math.max(1, length) : 0
    this.speed[0] = approach(this.speed[0], locked ? 0 : x * speed, (locked ? 1.6 : 4.2) * dt)
    this.speed[2] = approach(this.speed[2], locked ? 0 : z * speed, (locked ? 1.6 : 4.2) * dt)
    const wasAir = !ground || this.speed[1] > 0
    if (wasAir) this.speed[1] -= 6 * dt
    for (const index of [0, 2] as const) {
      this.position[index] = clamp(this.position[index] + this.speed[index] * dt, -FLOOR_LIMIT, FLOOR_LIMIT)
      if (Math.abs(this.position[index]) === FLOOR_LIMIT) this.speed[index] = 0
    }
    this.position[1] = Math.max(0, this.position[1] + this.speed[1] * dt)
    if (wasAir && this.position[1] === 0 && this.speed[1] <= 0) {
      this.speed[1] = 0; this.jumps = 0; this.play('land')
    } else if (this.position[1] > 0) {
      if (this.motion === 'doubleJump' && this.elapsed >= .14) this.play('flip')
      else if (this.speed[1] < 0 && this.motion !== 'flip' && this.motion !== 'doubleJump') this.play('fall')
    } else if (!locked && this.motion !== 'land') {
      if (moving) {
        if (turning) this.play('turn')
        else if (this.motion !== 'turn' || this.elapsed >= CLIPS.turn.seconds) this.play('run')
      } else if (Math.hypot(this.speed[0], this.speed[2]) > .12) this.play('skid')
      else if (this.motion !== 'skid' || this.elapsed >= CLIPS.skid.seconds) this.play('idle')
    } else if (this.motion === 'land' && !locked) {
      this.play(moving ? 'run' : 'idle')
    }
    return { position: [...this.position], yaw: this.yaw, motion: this.motion, pose: this.pose }
  }
}
