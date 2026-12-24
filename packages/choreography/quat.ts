// The little rotation arithmetic a rig needs. Vectors are [x, y, z] and
// rotations [x, y, z, w], in the right-handed space of a glTF file.
export type Vec = [number, number, number]
export type Quat = [number, number, number, number]

export const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const scale = (a: Vec, k: number): Vec => [a[0] * k, a[1] * k, a[2] * k]
export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const length = (a: Vec) => Math.hypot(a[0], a[1], a[2])
export const unitVec = (a: Vec): Vec => { const l = length(a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }

/** `a` after `b`. */
export const times = (a: Quat, b: Quat): Quat => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
]
export const undo = (q: Quat): Quat => [-q[0], -q[1], -q[2], q[3]]
export function turned(q: Quat, v: Vec): Vec {
  const [x, y, z, w] = q
  const tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0])
  return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx]
}
export function about(axis: Vec, angle: number): Quat {
  const s = Math.sin(angle / 2)
  return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(angle / 2)]
}
/** Lean forward, lean to her left, then turn to her left. */
export const leaning = (yaw: number, pitch: number, roll: number): Quat =>
  times(about([0, 1, 0], yaw), times(about([0, 0, 1], -roll), about([1, 0, 0], pitch)))
export function between(a: Quat, b: Quat, t: number): Quat {
  let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]
  const sign = d < 0 ? -1 : 1
  d *= sign
  let p = 1 - t, q = t
  if (d < 0.9995) { const angle = Math.acos(d), s = Math.sin(angle); p = Math.sin(p * angle) / s; q = Math.sin(q * angle) / s }
  q *= sign
  const out: Quat = [a[0] * p + b[0] * q, a[1] * p + b[1] * q, a[2] * p + b[2] * q, a[3] * p + b[3] * q]
  const l = Math.hypot(...out)
  return [out[0] / l, out[1] / l, out[2] / l, out[3] / l]
}
/** The turn that carries one pair of crossed unit directions to another. */
export function carry(from: Vec, fromSide: Vec, to: Vec, toSide: Vec): Quat {
  const a = frame(from, fromSide), b = frame(to, toSide)
  return times(b, undo(a))
}
function frame(y: Vec, x: Vec): Quat {
  const z = cross(x, y)
  const m00 = x[0], m10 = x[1], m20 = x[2], m01 = y[0], m11 = y[1], m21 = y[2], m02 = z[0], m12 = z[1], m22 = z[2]
  const trace = m00 + m11 + m22
  let q: Quat
  if (trace > 0) { const s = 2 * Math.sqrt(trace + 1); q = [(m21 - m12) / s, (m02 - m20) / s, (m10 - m01) / s, s / 4] }
  else if (m00 > m11 && m00 > m22) { const s = 2 * Math.sqrt(1 + m00 - m11 - m22); q = [s / 4, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s] }
  else if (m11 > m22) { const s = 2 * Math.sqrt(1 + m11 - m00 - m22); q = [(m01 + m10) / s, s / 4, (m12 + m21) / s, (m02 - m20) / s] }
  else { const s = 2 * Math.sqrt(1 + m22 - m00 - m11); q = [(m02 + m20) / s, (m12 + m21) / s, s / 4, (m10 - m01) / s] }
  const l = Math.hypot(...q)
  return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]
}
