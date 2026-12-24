// A pattern drawn on the cloth of the suit a sister already wears (Conductor
// resonance-worlds t-015). It is a colour for every place on her, not a picture, so
// scales go round her leg and a line runs down her side whatever way the suit's own
// picture was unfolded. The folds that were painted stay. Pure numbers.
import type { Body, Vec3 } from './body.ts'

/** Somewhere on her suit. */
export type Spot = {
  /** Where she stands in her file, in metres. */
  p: Vec3
  leg: boolean
  /** Under her boot, where only a fold of it may show. */
  boot: boolean
  /** 1 her left, -1 her right. */
  side: 1 | -1
  /** Round her leg, or above the belt round her body: 0 is ahead, half a turn behind, and it grows outward on both sides. */
  turn: number
  /** How far from the middle of that leg or body. */
  out: number
}
/** Writes red, green and blue, 0 to 255, and how much of it shines by itself, 0 to 255. */
export type Pattern = (spot: Spot, out: { r: number; g: number; b: number; glow: number }) => void

/** Where a place on her suit is, as a pattern wants to know it. */
export function spotOn(body: Body, p: Vec3, spot: Spot): Spot {
  const [x, y, z] = p, leg = y < body.belt, side = x < 0 ? -1 : 1
  let mx = 0, mz = body.at.Hips![2]
  if (leg) {
    const s = side > 0 ? 'Left' : 'Right', hip = body.at[s + 'UpLeg']!, knee = body.at[s + 'Leg']!, foot = body.at[s + 'Foot']!, [a, b] = y > knee[1] ? [knee, hip] : [foot, knee], t = Math.max(0, Math.min(1, (y - a[1]) / (b[1] - a[1])))
    mx = a[0] + (b[0] - a[0]) * t; mz = a[2] + (b[2] - a[2]) * t
  }
  spot.p = p; spot.leg = leg; spot.boot = y < body.boots; spot.side = side
  spot.turn = Math.atan2(leg ? (x - mx) * side : Math.abs(x), z - mz); spot.out = Math.hypot(x - mx, z - mz)
  return spot
}

export type Unfolded = { positions: ArrayLike<number>; uvs: ArrayLike<number>; indices: ArrayLike<number> }
/** Triangles between one breath and the next. */
const BAND = 260
/**
 * Draws a pattern into RGBA pixels, in place, wherever `share` says there is cloth: 0 to 1 for a pixel, with how light the painted fold is there.
 * What shines goes into the fourth number of a pixel, 0 everywhere else. Stops now and then, so that a headset keeps drawing.
 */
export function* drawPattern(pixels: Uint8Array | Uint8ClampedArray, width: number, height: number, cloth: Unfolded, body: Body, pattern: Pattern, share: (r: number, g: number, b: number) => readonly [share: number, light: number]): Generator<void> {
  const { positions: p, uvs, indices } = cloth, done = new Uint8Array(width * height), spot: Spot = { p: [0, 0, 0], leg: false, boot: false, side: 1, turn: 0, out: 0 }, ink = { r: 0, g: 0, b: 0, glow: 0 }, at: Vec3 = [0, 0, 0]
  for (let i = 3; i < pixels.length; i += 4) pixels[i] = 0
  yield
  // Once what each triangle covers, and once a pixel more round it, so that no seam shows.
  for (const more of [0, 1.6]) for (let t = 0; t < indices.length; t += 3) {
    if (t % (BAND * 3) === 0) yield
    const [a, b, c] = [indices[t]!, indices[t + 1]!, indices[t + 2]!], ax = uvs[a * 2]! * width - 0.5, ay = uvs[a * 2 + 1]! * height - 0.5, bx = uvs[b * 2]! * width - 0.5, by = uvs[b * 2 + 1]! * height - 0.5, cx = uvs[c * 2]! * width - 0.5, cy = uvs[c * 2 + 1]! * height - 0.5
    const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay)
    if (Math.abs(area) < 1e-6) continue
    // How much of a corner's share a pixel's step off the triangle may cost.
    const ma = more * Math.hypot(cx - bx, cy - by) / Math.abs(area), mb = more * Math.hypot(cx - ax, cy - ay) / Math.abs(area), mc = more * Math.hypot(bx - ax, by - ay) / Math.abs(area)
    for (let y = Math.max(0, Math.floor(Math.min(ay, by, cy) - more)); y <= Math.min(height - 1, Math.ceil(Math.max(ay, by, cy) + more)); y++) for (let x = Math.max(0, Math.floor(Math.min(ax, bx, cx) - more)); x <= Math.min(width - 1, Math.ceil(Math.max(ax, bx, cx) + more)); x++) {
      const k = y * width + x
      if (done[k]) continue
      const v = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / area, w = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / area, u = 1 - v - w
      if (u < -ma || v < -mb || w < -mc) continue
      done[k] = 1
      const i = k * 4, [much, light] = share(pixels[i]!, pixels[i + 1]!, pixels[i + 2]!)
      if (!much) continue
      for (let n = 0; n < 3; n++) at[n] = p[a * 3 + n]! * u + p[b * 3 + n]! * v + p[c * 3 + n]! * w
      pattern(spotOn(body, at, spot), ink)
      pixels[i] = Math.min(255, pixels[i]! + (ink.r * light - pixels[i]!) * much); pixels[i + 1] = Math.min(255, pixels[i + 1]! + (ink.g * light - pixels[i + 1]!) * much); pixels[i + 2] = Math.min(255, pixels[i + 2]! + (ink.b * light - pixels[i + 2]!) * much)
      pixels[i + 3] = Math.min(255, ink.glow * much)
    }
  }
}
