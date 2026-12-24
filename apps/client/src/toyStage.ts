// What every item is given to work with, and what it has to be able to do. A new item
// (packages/toys/items.ts) is one of these: when its trigger is pulled, when its special
// is let go, what it moves by itself each frame and how it is drawn in a hand.
import type { Matrix, Quaternion, Vector3 } from '@babylonjs/core'
import type { Target } from '../../../packages/toys/balls.ts'
import type { ItemId, Side } from '../../../packages/toys/items.ts'
import type { Pad } from '../../../packages/toys/springs.ts'
import type { Shape } from '../../../packages/toys/shapes.ts'
import type { Vec3, World } from '../../../packages/toys/world.ts'
import type { Crowd } from './toyClay'
import type { ToyFx } from './toyFx'
import type { ToySound } from './toySound'

export type Stage = {
  readonly world: World
  readonly fx: ToyFx
  readonly sound: ToySound
  readonly now: number
  /** The copies of one shape that are drawn this frame. */
  crowd(name: Shape): Crowd
  /** Everybody there is to hit. */
  targets(): Target[]
  /** Somebody was hit: how hard, which way, and how good a shot it was. */
  hurt(by: ItemId, target: number, power: number, way: Vec3, trick: number, at: Vec3): void
  haptic(side: Side, strength: number): void
  /** Where this item is now, in a hand or on the floor; null while it is away. */
  home(id: ItemId): Vec3 | null
  /** The floor that its owner is on. */
  readonly floor: number
  /** The trampolines that are open. */
  readonly pads: readonly Pad[]
  /** Out of this hand and that fast ahead, by itself. `charged`: its special goes with it. */
  toss(side: Side, speed: number, charged: boolean): void
}
/** An item in a hand, as the hand has it this frame. */
export type Grip = {
  side: Side
  /** Where its own things are in the world: its shapes are drawn with this. */
  frame: Matrix
  at: Vector3; turn: Quaternion
  /** Where it shoots. */
  way: Vec3
  /** How fast the hand itself moves. */
  carried: Vec3
  /** 0 to 1: how much of a kick is left, and how warm it has run. */
  kick: number; warm: number
}
export interface Play {
  fire(grip: Grip): void
  /** False when there was nothing to let go of, and it stays charged. */
  special(grip: Grip): boolean
  step(seconds: number): void
  /** In a hand, or lying about: then there is no grip, only where it is. A trampoline that lies about is a `pad`, this far open. */
  draw(frame: Matrix, kick: number, warm: number, ready: boolean, tone: number, pad?: Pad | null, open?: number): void
  /** Its own things in the air. */
  drawAll(): void
  /** Whether anything of it is still about. */
  readonly busy: boolean
  clear(): void
}
/** A point in an item's own metres, in the world. */
export function out([x, y, z]: Vec3, { m }: Matrix): Vec3 {
  return [x * m[0]! + y * m[4]! + z * m[8]! + m[12]!, x * m[1]! + y * m[5]! + z * m[9]! + m[13]!, x * m[2]! + y * m[6]! + z * m[10]! + m[14]!]
}
