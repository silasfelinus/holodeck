import type { Target } from '../toys/balls.ts'
import { add, dot, long, sub, unit, type Vec3, type World } from '../toys/world.ts'

export const PRACTICE_STYLES = ['bullseye', 'mosquito', 'balloon'] as const
export type PracticeStyle = typeof PRACTICE_STYLES[number]
export type PracticeView = { eyes: Vec3; ahead: Vec3; floor?: number; wall: boolean }
export type PracticeTarget = Target & { style: PracticeStyle }

const RADII = { bullseye: .18, mosquito: .15, balloon: .18 }
const APART = .42
const finite = (v: Vec3) => v.every(Number.isFinite)
export const isPracticeTarget = (id: number) => Number.isSafeInteger(id) && id < 0
export const PRACTICE_LABELS = { bullseye: 'Bullseye', mosquito: 'Mosquito', balloon: 'Balloon' } as const

/** Exactly one scoreless toy target. All coordinates are virtual, never room entities. */
export class PracticeTargets {
  enabled = false
  style: PracticeStyle = 'bullseye'
  current: PracticeTarget | null = null
  private next = -1
  private last?: Vec3
  private tried?: PracticeView
  private facing?: Vec3
  private tracked = false
  private random: () => number
  constructor(random = Math.random) { this.random = random }

  toggle() {
    this.enabled = !this.enabled
    this.resetPlacement()
  }
  choose(style: PracticeStyle) {
    if (!PRACTICE_STYLES.includes(style) || style === this.style) return
    this.style = style
    this.resetPlacement()
  }
  private resetPlacement() {
    if (this.current) this.last = this.current.at
    this.current = null
    this.tried = undefined
    this.facing = undefined
  }
  lost() { this.tracked = false; this.resetPlacement() }
  stop() {
    this.enabled = false
    this.lost()
    this.last = undefined
  }
  frame(view: PracticeView, world: World) {
    const { eyes, ahead, floor, wall } = view
    if (!this.enabled || !finite(eyes) || !finite(ahead) || Math.hypot(ahead[0], ahead[2]) < .1) { this.lost(); return }
    this.tracked = true
    const forward = unit([ahead[0], 0, ahead[2]])
    // Stable world pose until a hit or a real change makes it invalid. If the player
    // looks away, keep the target in place; don't have it chase the player's gaze.
    const valid = (at: Vec3, radius: number) =>
      (floor === undefined || at[1] - radius >= floor + .46) && !world.trace(eyes, at, radius + .035)
    if (this.current && (long(sub(eyes, this.current.at)) > 2.8 || !valid(this.current.at, this.current.radius))) this.resetPlacement()
    if (this.current) return
    if (this.tried && long(sub(eyes, this.tried.eyes)) < .07 && this.facing && dot(this.facing, forward) > .99 &&
        floor === this.tried.floor && wall === this.tried.wall) return
    this.tried = { ...view, eyes: [...eyes] }
    this.facing = forward
    const radius = RADII[this.style], right: Vec3 = [forward[2], 0, -forward[0]]
    const choices: Vec3[] = []
    for (const yaw of [-28, -16, -7, 7, 16, 28]) {
      const angle = yaw * Math.PI / 180
      for (const distance of [1.18, 1.5, 1.82]) {
        const at = add(add(eyes, forward, Math.cos(angle) * distance), right, Math.sin(angle) * distance)
        at[1] -= yaw % 2 ? .14 : .30
        if ((!this.last || long(sub(this.last, at)) > APART) && valid(at, radius)) choices.push(at)
      }
    }
    if (!choices.length) return
    const at = choices[Math.floor(Math.max(0, Math.min(.999999, this.random())) * choices.length)]
    if (at) this.current = { id: this.next--, at, radius, style: this.style }
  }
  hit(id: number): PracticeTarget | null {
    const target = this.enabled && this.tracked && this.current?.id === id ? this.current : null
    if (target) this.resetPlacement()
    return target
  }
  sweep(from: Vec3, to: Vec3, radius: number): PracticeTarget | null {
    const target = this.current
    if (!target || !finite(from) || !finite(to) || !Number.isFinite(radius) || radius < 0 || radius > .2) return null
    const way = sub(to, from), length = dot(way, way)
    if (length < 1e-8) return null
    const point = add(from, way, Math.max(0, Math.min(1, dot(sub(target.at, from), way) / length)))
    return long(sub(point, target.at)) <= target.radius + radius ? this.hit(target.id) : null
  }
}
