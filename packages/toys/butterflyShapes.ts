import { ball, box, Clay, rod } from './clay.ts'
import type { Vec3 } from './world.ts'

const MIDNIGHT = '#32254c', PEARL = '#f7ead9', BRASS = '#edbd65', SOCKET = '#605780'
type Flat = readonly [number, number]

/** A slim enamel plate with its rim and both faces; points run round x/z. */
function pane(points: readonly Flat[], thick: number) {
  const positions: number[] = [], normals: number[] = [], indices: number[] = []
  const triangle = (a: Vec3, b: Vec3, c: Vec3, n: Vec3) => {
    const ab = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cb = [c[0] - b[0], c[1] - b[1], c[2] - b[2]]
    const front = (ab[1]! * cb[2]! - ab[2]! * cb[1]!) * n[0] + (ab[2]! * cb[0]! - ab[0]! * cb[2]!) * n[1] + (ab[0]! * cb[1]! - ab[1]! * cb[0]!) * n[2]
    const i = positions.length / 3
    positions.push(...a, ...b, ...c); normals.push(...n, ...n, ...n)
    indices.push(i, i + (front >= 0 ? 1 : 2), i + (front >= 0 ? 2 : 1))
  }
  const point = ([x, z]: Flat, y: number): Vec3 => [x, y, z]
  const middle = points.reduce(([x, z], [u, v]): Flat => [x + u / points.length, z + v / points.length], [0, 0] as Flat)
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length]!
    triangle(point(middle, thick), point(p, thick), point(q, thick), [0, 1, 0])
    triangle(point(middle, -thick), point(p, -thick), point(q, -thick), [0, -1, 0])
    const x = q[1] - p[1], z = p[0] - q[0], l = Math.hypot(x, z) || 1
    const side = x * (middle[0] - p[0]) + z * (middle[1] - p[1]) < 0 ? 1 : -1
    const n: Vec3 = [x / l * side, 0, z / l * side]
    triangle(point(p, -thick), point(q, -thick), point(p, thick), n)
    triangle(point(p, thick), point(q, -thick), point(q, thick), n)
  })
  return { positions, normals, indices }
}
const top: Flat[] = [[0.012, 0.003], [0.04, 0.086], [0.116, 0.156], [0.219, 0.156], [0.27, 0.119], [0.262, 0.065], [0.164, 0.014], [0.084, -0.015]]
const low: Flat[] = [[0.014, -0.016], [0.075, 0.006], [0.158, -0.013], [0.22, -0.06], [0.202, -0.106], [0.144, -0.137], [0.093, -0.129], [0.052, -0.076]]
const topVeins: Flat[][] = [
  [[0.038, 0.012], [0.064, 0.09], [0.112, 0.127], [0.153, 0.126], [0.104, 0.061], [0.08, 0.004]],
  [[0.089, 0.004], [0.12, 0.057], [0.164, 0.126], [0.218, 0.126], [0.208, 0.077], [0.143, 0.017]],
  [[0.146, 0.019], [0.214, 0.074], [0.226, 0.123], [0.258, 0.111], [0.253, 0.073], [0.19, 0.036]],
]
const lowVeins: Flat[][] = [
  [[0.034, -0.021], [0.077, -0.004], [0.117, -0.017], [0.113, -0.053], [0.072, -0.06]],
  [[0.08, -0.069], [0.123, -0.057], [0.129, -0.019], [0.165, -0.029], [0.17, -0.083], [0.122, -0.112], [0.101, -0.115]],
  [[0.133, -0.111], [0.178, -0.087], [0.173, -0.034], [0.21, -0.06], [0.193, -0.10], [0.144, -0.127]],
]
function wing(hand: 1 | -1) {
  const clay = new Clay(), size: Vec3 = [hand, 1, 1]
  clay.add(pane(top, 0.006), MIDNIGHT, { size }).add(pane(low, 0.006), MIDNIGHT, { size })
  for (const [cells, colors] of [[topVeins, ['#ed507b', '#ff9f45', '#f6de60']], [lowVeins, ['#62e8b2', '#4ecdf4', '#8766ec']]] as const)
    cells.forEach((cell, i) => clay.add(pane(cell, 0.0065), colors[i]!, { size, look: 'shine' }))
  for (const [x, z] of [[0.238, 0.105], [0.195, -0.071], [0.102, -0.105]] as const)
    clay.add(ball(7, 4), PEARL, { at: [x * hand, 0.007, z], size: 0.005, look: 'glow' })
  return clay.lump
}

export const BUTTERFLY_PERCH: Vec3 = [0, 0.086, 0.063]
export function butterflyShapes() {
  const body = new Clay(), dock = new Clay()
  body.add(ball(10, 7), MIDNIGHT, { size: [0.039, 0.027, 0.061], look: 'shine' })
    .add(ball(9, 6), SOCKET, { at: [0, -0.005, -0.045], size: [0.027, 0.024, 0.066], look: 'shine' })
    .add(ball(9, 6), PEARL, { at: [0, 0.002, 0.052], size: [0.035, 0.028, 0.037], look: 'shine' })
  for (const x of [-1, 1]) {
    body.add(ball(8, 5), '#13304e', { at: [x * 0.016, 0.006, 0.079], size: 0.010 })
      .add(ball(7, 4), '#77eacb', { at: [x * 0.018, 0.009, 0.086], size: 0.0045, look: 'glow' })
      .add(rod([[x * 0.014, 0.02, 0.066], [x * 0.022, 0.046, 0.09], [x * 0.041, 0.076, 0.111]], 0.004, 6), BRASS, { look: 'shine' })
      .add(ball(7, 5), '#fd87b6', { at: [x * 0.041, 0.076, 0.111], size: 0.009, look: 'glow' })
      .add(rod([[x * 0.01, 0.006, 0.01], [x * 0.041, 0.006, 0.01]], 0.012, 8), BRASS, { look: 'shine' })
    for (const z of [-0.076, -0.048, -0.019])
      body.add(ball(6, 4), BRASS, { at: [x * 0.018, 0.014, z], size: 0.004, look: 'shine' })
  }
  dock.add(box(0.55), MIDNIGHT, { at: [0, -0.012, 0.012], size: [0.025, 0.051, 0.028] })
    .add(box(0.5), SOCKET, { at: [0, 0.043, 0.043], size: [0.045, 0.019, 0.057], look: 'shine' })
    .add(box(0.55), BRASS, { at: [0, 0.058, 0.063], size: [0.033, 0.008, 0.033], look: 'shine' })
    .add(ball(7, 4), '#78e0cc', { at: [0, 0.044, -0.005], size: 0.008, look: 'glow' })
  return { body: body.lump, dock: dock.lump, left: wing(-1), right: wing(1) }
}
