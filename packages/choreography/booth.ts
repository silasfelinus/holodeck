// A DJ booth that any world can dress (Conductor resonance-worlds t-014): where
// its stage, desk, controls and dance floor are, in metres, and the ways between
// them. How it looks is the world's. Pure numbers.
//
// Booth space: the middle of the stage is the origin, on the ground; z runs out
// over the desk to the dance floor and x to the right of whoever works the
// decks. A yaw of 0 looks out over the desk, and grows to her right.
import type { Slug } from './moves.ts'

export type Point = readonly [x: number, z: number]
export type Spot = { x: number; z: number; yaw: number }

/** A low stage with a ramp at either end. */
export const STAGE = { half: 1.45, back: -0.8, front: 0.9, high: 0.28, ramp: 1.1 } as const
/** The desk: its top is `top` above the stage. */
export const DESK = { half: 0.8, near: 0.2, far: 0.62, top: 0.92 } as const
/** Two decks, and between them a mixer with a fader and a knob for each deck, and one fader across. */
export const DECKS = { x: 0.5, z: 0.4, radius: 0.165 } as const
export const MIXER = { channel: { x: 0.15, from: 0.3, to: 0.39 }, knob: { x: 0.15, z: 0.445 }, cross: { reach: 0.07, z: 0.25 } } as const
export const FLOOR = { at: [0, 3.6] as Point, radius: 2.1 } as const
/** Each has a side of her own, so nobody has to pass anybody: seen from the floor, Serendipity is on the left, as in the hall. */
export const SIDE: Readonly<Record<Slug, 1 | -1>> = { serendipity: 1, sabrina: -1 }
/** Where she works when both are there, and when the desk is hers alone and she goes from one deck to the other. */
export const AT_DESK = { shared: 0.47, alone: 0.3, z: 0 } as const

/** How high the ground is under somebody in the booth. */
export function height(x: number, z: number): number {
  if (z < STAGE.back || z > STAGE.front) return 0
  return STAGE.high * Math.max(0, Math.min(1, (STAGE.half + STAGE.ramp - Math.abs(x)) / STAGE.ramp))
}
const foot = STAGE.half + STAGE.ramp + 0.3
/** Out of sight, behind and to her own side: where they come from, and where they go when nobody has asked for them. */
export const backstage = (slug: Slug): Spot => ({ x: SIDE[slug] * 3.7, z: -3.1, yaw: -SIDE[slug] * 0.6 })
type Where = 'backstage' | 'desk' | 'floor'
/** The corners on the way from one place to another, by her own ramp; the end itself is left out. */
export function way(slug: Slug, from: Where, to: Where): Point[] {
  const s = SIDE[slug], ramp: Point = [s * foot, -0.1], top: Point = [s * (STAGE.half - 0.2), -0.1], round: Point = [s * (foot + 0.05), 1.5]
  if (from === to) return []
  if (from === 'desk') return to === 'floor' ? [top, ramp, round] : [top, ramp]
  if (to === 'desk') return from === 'floor' ? [round, ramp, top] : [ramp, top]
  return from === 'backstage' ? [ramp, round] : [round, ramp]
}
/** What the desk shows and what hands have done to it. */
export type DeskState = {
  /** How far each platter has turned, in radians, left to right; and each control, 0 to 1. */
  platters: [number, number]
  channels: [number, number]
  knobs: [number, number]
  cross: number
}

/** One thing on the desk that moves: which points of the mesh are its own. */
export type ControlPart = { does: 'platter' | 'channel' | 'knob' | 'cross'; side: 0 | 1; from: number; to: number }
/**
 * Every control where the desk says it is. A world draws them all as one mesh, each modelled in the middle of its own travel, or at no
 * turn at all; `out` gets the points, and the normals of what turns.
 */
export function setControls(parts: readonly ControlPart[], desk: DeskState, rest: { positions: ArrayLike<number>; normals: ArrayLike<number> }, out: { positions: Float32Array; normals: Float32Array }) {
  for (const { does, side, from, to } of parts) {
    const s = side ? 1 : -1
    if (does === 'channel' || does === 'cross') {
      const x = does === 'cross' ? (desk.cross - 0.5) * 2 * MIXER.cross.reach : 0, z = does === 'channel' ? (desk.channels[side] - 0.5) * (MIXER.channel.to - MIXER.channel.from) : 0
      for (let i = from * 3; i < to * 3; i += 3) { out.positions[i] = rest.positions[i]! + x; out.positions[i + 1] = rest.positions[i + 1]!; out.positions[i + 2] = rest.positions[i + 2]! + z }
      continue
    }
    const at = does === 'platter' ? DECKS : MIXER.knob, turn = does === 'platter' ? desk.platters[side] : (desk.knobs[side] - 0.5) * 4.6, sin = Math.sin(turn), cos = Math.cos(turn), ox = at.x * s, oz = at.z
    for (let i = from * 3; i < to * 3; i += 3) {
      const x = rest.positions[i]! - ox, z = rest.positions[i + 2]! - oz, nx = rest.normals[i]!, nz = rest.normals[i + 2]!
      out.positions[i] = ox + x * cos + z * sin; out.positions[i + 1] = rest.positions[i + 1]!; out.positions[i + 2] = oz - x * sin + z * cos
      out.normals[i] = nx * cos + nz * sin; out.normals[i + 1] = rest.normals[i + 1]!; out.normals[i + 2] = -nx * sin + nz * cos
    }
  }
}
