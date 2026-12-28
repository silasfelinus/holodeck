// Turns a model written as a list of simple solids into one mesh. The pen line is in
// it too: every solid has a second, inside-out skin that the shader pushes out a
// little, so a kind of thing and its outline are drawn together, however many lie about.
import type { Shape, Vec3 } from './contract.ts'
import { about, after, turned } from './turn.ts'
import type { Turn } from './turn.ts'

/** The fourth number of a colour says what the vertex is for. */
export const PAINT = { ink: 0, tint: 0.5, plain: 1 } as const
/** A vertex in the copy's own colour has no use for one, and says here which picture is laid on it instead. */
const PART = { none: [1, 1, 1], coat: [1, 0, 0], face: [0, 1, 0] } as const
export type Geometry = { positions: number[]; normals: number[]; colors: number[]; indices: number[] }
export const empty = (): Geometry => ({ positions: [], normals: [], colors: [], indices: [] })
export const triangles = (g: Geometry) => g.indices.length / 3
export const INK = '#1c1026'

export const linear = (hex: string): Vec3 => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255) as Vec3
type Skin = { at: Vec3[]; out: Vec3[]; faces: number[][] }
const RAD = Math.PI / 180

/** Points and faces of one solid about its own middle. `flat` gives every face corners of its own. */
function solid(shape: Shape): Skin {
  const [a, b, c] = shape.size, sides = Math.max(3, shape.sides ?? 10), at: Vec3[] = [], out: Vec3[] = [], faces: number[][] = []
  if (shape.form === 'box') {
    for (const y of [-1, 1]) for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) { at.push([x * a / 2, y * b / 2, z * c / 2]); out.push([x * 0.577, y * 0.577, z * 0.577]) }
    faces.push([0, 1, 2, 3], [7, 6, 5, 4], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0])
  } else if (shape.form === 'ball') {
    const rows = Math.max(3, Math.round(sides * 0.6))
    for (let r = 0; r <= rows; r++) for (let s = 0; s < (r === 0 || r === rows ? 1 : sides); s++) {
      const up = Math.PI * (r / rows - 0.5), turn = (s + (r % 2) / 2) / sides * Math.PI * 2, d: Vec3 = [Math.cos(up) * Math.sin(turn), Math.sin(up), Math.cos(up) * Math.cos(turn)]
      at.push([d[0] * a / 2, d[1] * b / 2, d[2] * c / 2])
      const n: Vec3 = [d[0] / a, d[1] / b, d[2] / c], long = Math.hypot(...n); out.push([n[0] / long, n[1] / long, n[2] / long])
    }
    const start = (r: number) => r === 0 ? 0 : 1 + (r - 1) * sides
    for (let s = 0; s < sides; s++) {
      const next = (s + 1) % sides
      faces.push([0, 1 + s, 1 + next]); faces.push([start(rows), start(rows - 1) + next, start(rows - 1) + s])
      for (let r = 1; r < rows - 1; r++) {
        // Every other ring is turned half a side.
        const p = start(r), q = start(r + 1)
        if (r % 2) faces.push([p + s, q + next, p + next], [p + s, q + s, q + next]); else faces.push([p + s, q + s, p + next], [p + next, q + s, q + next])
      }
    }
  } else if (shape.form === 'tube') {
    const lean = (a - c) / 2 / b, flat = Math.hypot(1, lean)
    for (const [k, r] of [[0, a / 2], [1, c / 2]] as const) for (let s = 0; s < sides; s++) {
      const t = s / sides * Math.PI * 2, x = Math.sin(t), z = Math.cos(t)
      at.push([x * r, (k - 0.5) * b, z * r]); out.push([x / flat, lean / flat, z / flat])
    }
    for (let s = 0; s < sides; s++) { const n = (s + 1) % sides; faces.push([s, sides + s, sides + n, n]) }
    // Its two ends; one drawn to a point has none.
    const around = Array.from({ length: sides }, (_, s) => s)
    if (a > 0.0045) faces.push(around)
    if (c > 0.0045) faces.push(around.map(s => sides * 2 - 1 - s))
  } else {
    const tubeSides = 6, big = (a - b) / 2, thick = b / 2, stretch = c || 1
    for (let s = 0; s < sides; s++) for (let t = 0; t < tubeSides; t++) {
      const u = s / sides * Math.PI * 2, v = t / tubeSides * Math.PI * 2, x = Math.sin(u), z = Math.cos(u), r = big + thick * Math.cos(v)
      at.push([x * r, thick * Math.sin(v), z * big * stretch + z * thick * Math.cos(v)]); out.push([x * Math.cos(v), Math.sin(v), z * Math.cos(v)])
    }
    for (let s = 0; s < sides; s++) for (let t = 0; t < tubeSides; t++) { const n = (s + 1) % sides, m = (t + 1) % tubeSides; faces.push([s * tubeSides + t, s * tubeSides + m, n * tubeSides + m, n * tubeSides + t]) }
  }
  return { at, out, faces }
}
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const minus = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const middle = (points: readonly Vec3[]): Vec3 => [0, 1, 2].map(k => points.reduce((sum, p) => sum + p[k]!, 0) / points.length) as Vec3

/** About x, then y, then z, in degrees. */
export const turnOf = ([x, y, z]: Vec3): Turn => after(about([0, 0, 1], z * RAD), after(about([0, 1, 0], y * RAD), about([1, 0, 0], x * RAD)))
export type Pose = { at?: Vec3; turn?: Turn; scale?: number }

/** Adds solids to a mesh. `ink` false leaves every pen line out, for things too far off to have one. */
export function build(shapes: readonly Shape[], into: Geometry = empty(), pose: Pose = {}, ink = true): Geometry {
  const { positions, normals, colors, indices } = into, k = pose.scale ?? 1
  const place = (p: Vec3): Vec3 => { const q = pose.turn ? turned(pose.turn, p) : p; return [q[0] * k + (pose.at?.[0] ?? 0), q[1] * k + (pose.at?.[1] ?? 0), q[2] * k + (pose.at?.[2] ?? 0)] }
  const spin = (n: Vec3): Vec3 => pose.turn ? turned(pose.turn, n) : n
  for (const shape of shapes) {
    const skin = solid(shape), turn = shape.turn ? turnOf(shape.turn) : null, own = (p: Vec3) => turn ? turned(turn, p) : p
    const centre = middle(skin.at), at = skin.at.map(p => { const q = own(p); return place([q[0] + shape.at[0], q[1] + shape.at[1], q[2] + shape.at[2]]) }), out = skin.out.map(n => spin(own(n)))
    const tint = shape.color === 'tint', rgb = tint ? PART[shape.skin ?? 'none'] : linear(shape.color), code = tint ? PAINT.tint : PAINT.plain
    const put = (p: Vec3, n: Vec3, color: readonly number[], a: number) => { positions.push(...p); normals.push(...n); colors.push(color[0]!, color[1]!, color[2]!, a); return positions.length / 3 - 1 }
    const smooth = shape.form === 'ball' || shape.form === 'ring', first = positions.length / 3
    if (smooth) at.forEach((p, i) => put(p, out[i]!, rgb, code))
    const hull: number[][] = []
    for (const face of skin.faces) {
      // Which way round it is wound is settled here, so that no solid can be inside out.
      const own_ = face.map(i => skin.at[i]!), [p, q, r] = own_ as [Vec3, Vec3, Vec3], normal = cross(minus(p, q), minus(r, q)), away = shape.form === 'ring' ? middle(face.map(i => skin.out[i]!)) : minus(middle(own_), centre)
      const good = normal[0] * away[0] + normal[1] * away[1] + normal[2] * away[2] >= 0 ? face : [...face].reverse()
      hull.push([...good].reverse())
      let corners: number[]
      if (smooth) corners = good.map(i => first + i)
      else {
        const side = shape.form === 'tube' && face.length === 4 && skin.faces.indexOf(face) < (shape.sides ?? 10) && (shape.sides ?? 10) > 4
        const long = Math.hypot(...normal) || 1, sign = good === face ? 1 : -1, flat = spin(own([normal[0] / long * sign, normal[1] / long * sign, normal[2] / long * sign]))
        corners = good.map(i => put(at[i]!, side ? out[i]! : flat, rgb, code))
      }
      for (let i = 1; i < corners.length - 1; i++) indices.push(corners[0]!, corners[i]!, corners[i + 1]!)
    }
    if (!ink || shape.bare) continue
    const line = linear(INK), start = positions.length / 3
    // Out of a tube's rim as well as off its side, so that the line closes round its ends.
    at.forEach((p, i) => { const n = shape.form === 'tube' ? spin(own(tilted(skin.out[i]!, i >= skin.at.length / 2 ? 1 : -1))) : out[i]!; put(p, n, line, PAINT.ink) })
    for (const face of hull) for (let i = 1; i < face.length - 1; i++) indices.push(start + face[0]!, start + face[i]!, start + face[i + 1]!)
  }
  return into
}
const tilted = (n: Vec3, up: number): Vec3 => { const v: Vec3 = [n[0], n[1] + up * 0.7, n[2]], long = Math.hypot(...v) || 1; return [v[0] / long, v[1] / long, v[2] / long] }
/** How far a mesh reaches from its middle. */
export const reach = (g: Geometry) => { let most = 0; for (let i = 0; i < g.positions.length; i += 3) most = Math.max(most, Math.hypot(g.positions[i]!, g.positions[i + 1]!, g.positions[i + 2]!)); return most }
