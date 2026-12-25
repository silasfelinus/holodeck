// What a world has to say to have a music player of its own (Conductor resonance-worlds
// t-005): only the shape. Where the face stands on it and in which colors, which of its
// parts work something, and where the cover goes. What it can do, and how it answers a
// pointer, a finger or a click, is the same in every world (worldPlayer.ts).
//
// Metres, in the body's own space: its origin on the floor, up is +y, its front toward -z.
// Pure, unit tested.
import { FACE } from './musicDesk.ts'
import type { DeskKnob } from './musicDesk.ts'
import type { DeskLook } from './musicDeskDraw.ts'

export type Vec3 = readonly [number, number, number]
export type BodyFace = {
  /** The middle of it. */
  at: Vec3
  /** How wide it stands; it is three quarters as high. */
  width: number
  /** Leant back, and turned to its left, in radians. */
  lean?: number; turn?: number
  look: DeskLook
  /** Always there, or a sheet of light that opens for somebody who comes this close (and closes a little farther off). */
  opens?: number
  /** How far it comes down for somebody who is small, or sits: metres at most. */
  lowers?: number
}
/** A part of the body to press: a ball round it, so it need not be modelled exactly. */
export type BodyKnob = { does: DeskKnob; at: Vec3; radius: number }
/** A round place for the cover: a record that turns while music plays, or the picture alone. */
export type BodyCover = { at: Vec3; radius: number; lean?: number; turn?: number; record?: boolean }
export type PlayerBody = { face: BodyFace; knobs?: readonly BodyKnob[]; cover?: BodyCover }

export const faceHeight = (face: BodyFace) => face.width * FACE.height / FACE.width
/** How high over somebody's eyes the middle of a face may be, and still be read and reached. */
const OVER_EYES = 0.3
/** How far down a face comes for eyes at this height over the body's floor. */
export const lowered = ({ at, lowers = 0 }: BodyFace, eyes: number) => Math.max(0, Math.min(lowers, at[1] - eyes - OVER_EYES))
/** How far past the distance it opens at somebody goes before it closes. */
export const LEAVE = 1.4
/** How long a face called from farther off stays without being used, in milliseconds. */
export const CALLED_MS = 25_000

/** Which way a tilted face looks: out of its front. */
export function facing({ lean = 0, turn = 0 }: { lean?: number; turn?: number }): Vec3 {
  return [-Math.cos(lean) * Math.sin(turn), Math.sin(lean), -Math.cos(lean) * Math.cos(turn)]
}

/** Where a ray from `from` along `way` (a unit) first meets a ball, or undefined. */
export function meetsBall(from: Vec3, way: Vec3, at: Vec3, radius: number): number | undefined {
  const to = [at[0] - from[0], at[1] - from[1], at[2] - from[2]] as const
  const along = to[0] * way[0] + to[1] * way[1] + to[2] * way[2]
  const aside = to[0] ** 2 + to[1] ** 2 + to[2] ** 2 - along ** 2
  if (along <= 0 || aside > radius ** 2) return undefined
  return Math.max(0, along - Math.sqrt(radius ** 2 - aside))
}

/** A fingertip at a knob: it presses once as it arrives, and again only after it has gone. */
export class KnobTouch {
  #on = -1
  /** The knob pressed just now, or -1. */
  step(tip: Vec3 | null, knobs: readonly BodyKnob[]): number {
    if (!tip) { this.#on = -1; return -1 }
    const far = ({ at }: BodyKnob) => Math.hypot(tip[0] - at[0], tip[1] - at[1], tip[2] - at[2])
    const held = knobs[this.#on]
    if (held && far(held) < held.radius * 1.5) return -1
    this.#on = knobs.findIndex(knob => far(knob) < knob.radius)
    return this.#on
  }
}
