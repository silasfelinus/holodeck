// Just enough turning for things that lie about: quaternions as [x, y, z, w].
import type { Vec3 } from './contract.ts'
export type Turn = [number, number, number, number]
export const STRAIGHT: Turn = [0, 0, 0, 1]
export const about = ([x, y, z]: Vec3, angle: number): Turn => { const s = Math.sin(angle / 2); return [x * s, y * s, z * s, Math.cos(angle / 2)] }
/** First b, then a. */
export const after = ([ax, ay, az, aw]: Turn, [bx, by, bz, bw]: Turn): Turn => [
  aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz,
]
export function turned([x, y, z, w]: Turn, [a, b, c]: Vec3): Vec3 {
  const ix = w * a + y * c - z * b, iy = w * b + z * a - x * c, iz = w * c + x * b - y * a, iw = -x * a - y * b - z * c
  return [ix * w - iw * x - iy * z + iz * y, iy * w - iw * y - iz * x + ix * z, iz * w - iw * z - ix * y + iy * x]
}
export const unit = (v: Vec3): Vec3 => { const n = Math.hypot(...v) || 1; return [v[0] / n, v[1] / n, v[2] / n] }
/** Turns something whose length runs along y to lie along `way`, rolled by `spin` about it. */
export function along(way: Vec3, spin = 0): Turn {
  const [x, y, z] = unit(way), roll = about([x, y, z], spin)
  if (y < -0.99999) return after(roll, [1, 0, 0, 0])
  const w = Math.sqrt((1 + y) * 2)
  return after(roll, [z / w, 0, -x / w, w / 2])
}
