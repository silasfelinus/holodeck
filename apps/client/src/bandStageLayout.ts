// Where the Band Stage's instruments stand, in stage-local metres (x to the
// right of someone walking in, y up, z from the doorway toward the far wall;
// spaceLayout.ts bandStagePoint() maps it to the world). Everyone faces the
// programming screen on the far wall while they play, so the programming is
// always in view. Pure data with the hit tests, unit tested.
import { DRUM_VOICES } from '../../../packages/band/kits.ts'
import type { DrumVoice } from '../../../packages/band/kits.ts'

type Vec3 = [number, number, number]

export const STAGE_SCREEN = { center: [0, 2.35, 10.62] as Vec3, width: 4.6, height: 2.5875 }

/** Instrument stations along a line in front of the screen; the player stands about 0.8 m nearer the door. */
export const STATIONS = {
  drums: [-4.9, 0, 6.2] as Vec3,
  keys: [-2.35, 0, 6.2] as Vec3,
  synth: [0, 0, 6.2] as Vec3,
  uke: [2.3, 0, 6.2] as Vec3,
  sax: [4.2, 0, 6.2] as Vec3,
  accordion: [5.9, 0, 6.2] as Vec3,
} as const
export type StationId = keyof typeof STATIONS

/** The trainers' highway board, between the sax and accordion stands and a little behind them; `lead` is seconds of notes shown ahead. */
export const HIGHWAY = { at: [5.05, 1.7, 7.5] as Vec3, width: 1.3, height: 1.5, lead: 2.4 }

/** The microphone stand and the looping desk stand in a front row, either side of the walk in from the door. */
export const FRONT = {
  mic: [1.7, 0, 3.3] as Vec3,
  looper: [-1.7, 0, 3.3] as Vec3,
} as const
export const MIC_HEAD = { height: 1.55, radius: 0.06 }
/** The looper desk's touch panel: four layer buttons, then bars and clear. */
export const LOOPER_PANEL = { width: 0.9, height: 0.45, height0: 1.02, tilt: 0.7 }
export const LOOPER_CELLS = 6
/** Which looper button (0-3 layers, 4 bars, 5 clear) a point on the panel texture is over (u, v from 0 to 1, v down). */
export function looperButtonAt(u: number, v: number): number | undefined {
  if (u < 0 || u > 1 || v < 0 || v > 1) return undefined
  if (v < 0.62) { const i = Math.floor(u * 4); return i >= 0 && i < 4 ? i : undefined }
  return u < 0.5 ? 4 : 5
}

/** Drum pads around the drummer: offset from the drum station, pad radius, pad-top height. */
export const DRUM_PADS: Record<DrumVoice, { at: [number, number]; radius: number; height: number }> = {
  kick: { at: [0, 0.05], radius: 0.24, height: 0.62 },
  snare: { at: [-0.42, -0.08], radius: 0.19, height: 0.82 },
  hat: { at: [-0.78, 0.02], radius: 0.17, height: 0.98 },
  'open-hat': { at: [-0.86, 0.42], radius: 0.17, height: 1.12 },
  clap: { at: [0.42, -0.08], radius: 0.17, height: 0.82 },
  'low-tom': { at: [0.78, 0.04], radius: 0.2, height: 0.9 },
  'high-tom': { at: [0.18, 0.4], radius: 0.17, height: 1.02 },
  crash: { at: [0.72, 0.5], radius: 0.24, height: 1.34 },
}

/** The drum pad a stage-local point is in: within its radius, just above or into its face. */
export function padAt(local: Vec3, slack = 0.03): DrumVoice | undefined {
  const [sx, , sz] = STATIONS.drums
  for (const voice of DRUM_VOICES) {
    const pad = DRUM_PADS[voice]
    const dx = local[0] - (sx + pad.at[0]), dz = local[2] - (sz + pad.at[1])
    if (Math.hypot(dx, dz) > pad.radius + slack) continue
    if (local[1] < pad.height - 0.1 || local[1] > pad.height + 0.05) continue
    return voice
  }
  return undefined
}

/** Two octaves and a top note: 15 white keys plus the top C, 10 black keys. */
export const KEYBED = { whiteWidth: 0.056, whiteDepth: 0.16, height: 0.96, blackDepth: 0.1, blackWidth: 0.032, keys: 25 }
const WHITE_STEPS = [0, 2, 4, 5, 7, 9, 11]
export const isBlack = (semitone: number) => !WHITE_STEPS.includes(((semitone % 12) + 12) % 12)
const whites = () => Array.from({ length: KEYBED.keys }, (_, i) => i).filter(i => !isBlack(i))
export const KEYBED_WIDTH = whites().length * KEYBED.whiteWidth

/** Key centres along the keybed (x from its left end) and whether each is black, low to high. */
export function keyCentres(): { x: number; black: boolean }[] {
  const out: { x: number; black: boolean }[] = []
  let white = 0
  for (let i = 0; i < KEYBED.keys; i++) {
    if (isBlack(i)) out.push({ x: white * KEYBED.whiteWidth, black: true })
    else { out.push({ x: (white + 0.5) * KEYBED.whiteWidth, black: false }); white++ }
  }
  return out
}

/**
 * Which key (0 = lowest) a point on a keybed is over, from the keybed's own
 * left-front corner: x along it, z away from the player, y up from its top.
 * Black keys sit on the far part of the bed and win where they overlap.
 */
export function keyAt(x: number, z: number): number | undefined {
  if (x < 0 || x > KEYBED_WIDTH || z < 0 || z > KEYBED.whiteDepth) return undefined
  const keys = keyCentres()
  if (z > KEYBED.whiteDepth - KEYBED.blackDepth) {
    const black = keys.findIndex(k => k.black && Math.abs(x - k.x) <= KEYBED.blackWidth / 2)
    if (black >= 0) return black
  }
  const index = keys.findIndex(k => !k.black && Math.abs(x - k.x) <= KEYBED.whiteWidth / 2)
  return index >= 0 ? index : undefined
}

/** The ukulele's strum zone, relative to its station: a box a swipe passes through. */
export const UKE_STRUM = { at: [0, 1.2, 0] as Vec3, size: [0.34, 0.3, 0.2] as Vec3 }
export function inStrumZone(local: Vec3): boolean {
  const [sx, , sz] = STATIONS.uke
  const [ax, ay, az] = UKE_STRUM.at, [w, h, d] = UKE_STRUM.size
  return Math.abs(local[0] - sx - ax) <= w / 2 && Math.abs(local[1] - ay) <= h / 2 && Math.abs(local[2] - sz - az) <= d / 2
}
