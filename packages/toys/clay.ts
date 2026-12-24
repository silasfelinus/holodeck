// A small modeller for toys: round things, turned things, bent things and boxes with
// soft corners, each with its own paint, pressed into one lump that is drawn at once.
// Nothing here is a file: the shapes are made when somebody first picks one up. Pure
// numbers; metres, x right, y up, z ahead.
import type { Vec3 } from './world.ts'

/** Four numbers a point: its paint, and how it takes the light (0 dull, a half polished, 1 lit from inside). */
export type Lump = { positions: number[]; normals: number[]; colors: number[]; indices: number[] }
export type Look = 'dull' | 'shine' | 'glow'
const LOOKS: Readonly<Record<Look, number>> = { dull: 0, shine: 0.5, glow: 1 }
type Soup = { positions: number[]; normals: number[]; indices: number[] }

const long = (x: number, y: number, z: number) => Math.hypot(x, y, z) || 1
/** A ball of radius 1. */
export function ball(round = 12, high = 8): Soup {
  const positions: number[] = [], indices: number[] = []
  for (let j = 0; j <= high; j++) for (let i = 0; i <= round; i++) { const a = i / round * Math.PI * 2, b = j / high * Math.PI; positions.push(Math.sin(a) * Math.sin(b), Math.cos(b), Math.cos(a) * Math.sin(b)) }
  for (let j = 0; j < high; j++) for (let i = 0; i < round; i++) { const a = j * (round + 1) + i, b = a + round + 1; if (j) indices.push(a, a + 1, b); if (j < high - 1) indices.push(a + 1, b + 1, b) }
  return { positions, normals: [...positions], indices }
}
/** Turned on a lathe round the z axis: `[radius, z]` from one end to the other. Bends sharper than a right angle's half stay sharp. */
export function lathe(line: readonly (readonly [number, number])[], round = 16): Soup {
  const positions: number[] = [], normals: number[] = [], indices: number[] = []
  const slope = line.slice(1).map(([r, z], i) => { const dr = r - line[i]![0], dz = z - line[i]![1], l = Math.hypot(dr, dz) || 1; return [dz / l, -dr / l] as const })
  const ring = ([r, z]: readonly [number, number], [nr, nz]: readonly [number, number]) => { const from = positions.length / 3; for (let i = 0; i <= round; i++) { const a = i / round * Math.PI * 2, s = Math.sin(a), c = Math.cos(a); positions.push(s * r, c * r, z); normals.push(s * nr, c * nr, nz) } return from }
  const soft = (i: number): readonly [number, number] => { const a = slope[i]!, b = slope[i + 1]; if (!b || a[0] * b[0] + a[1] * b[1] < 0.72) return a; const l = Math.hypot(a[0] + b[0], a[1] + b[1]); return [(a[0] + b[0]) / l, (a[1] + b[1]) / l] }
  for (let i = 0; i < slope.length; i++) {
    const before = i ? soft(i - 1) : slope[0]!, own = slope[i]!, first = i && before[0] * own[0] + before[1] * own[1] > 0.72 ? before : own
    const a = ring(line[i]!, first), b = ring(line[i + 1]!, soft(i))
    for (let k = 0; k < round; k++) indices.push(a + k, a + k + 1, b + k, a + k + 1, b + k + 1, b + k)
  }
  return { positions, normals, indices }
}
/** A box from -1 to 1 with corners rounded off by this share of it; 0 leaves them sharp. */
export function box(soft = 0.25): Soup {
  const positions: number[] = [], normals: number[] = [], indices: number[] = [], line = soft ? [-1, -1 + soft, 1 - soft, 1] : [-1, 1], n = line.length
  for (let side = 0; side < 6; side++) {
    const axis = side >> 1, sign = side & 1 ? 1 : -1, u = (axis + 1) % 3, v = (axis + 2) % 3, from = positions.length / 3
    for (const a of line) for (const b of line) {
      const p: Vec3 = [0, 0, 0]; p[axis] = sign; p[u] = a; p[v] = b
      if (!soft) { const m: Vec3 = [0, 0, 0]; m[axis] = sign; positions.push(...p); normals.push(...m); continue }
      const inner = p.map(x => Math.max(-1 + soft, Math.min(1 - soft, x))), d = p.map((x, i) => x - inner[i]!), l = long(d[0]!, d[1]!, d[2]!)
      positions.push(inner[0]! + d[0]! / l * soft, inner[1]! + d[1]! / l * soft, inner[2]! + d[2]! / l * soft); normals.push(d[0]! / l, d[1]! / l, d[2]! / l)
    }
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < n - 1; k++) { const a = from + i * n + k, b = a + n; if (sign > 0) indices.push(a, a + 1, b, a + 1, b + 1, b); else indices.push(a, b, a + 1, a + 1, b, b + 1) }
  }
  return { positions, normals, indices }
}
/** Bent out of rod: through these points, this thick at each. */
export function rod(line: readonly Vec3[], thick: number | readonly number[], round = 8): Soup {
  const positions: number[] = [], normals: number[] = [], indices: number[] = [], at = (i: number) => typeof thick === 'number' ? thick : thick[Math.min(i, thick.length - 1)]!
  let over: Vec3 = [0, 1, 0]
  line.forEach((p, i) => {
    const a = line[Math.max(0, i - 1)]!, b = line[Math.min(line.length - 1, i + 1)]!, l = long(b[0] - a[0], b[1] - a[1], b[2] - a[2]), w: Vec3 = [(b[0] - a[0]) / l, (b[1] - a[1]) / l, (b[2] - a[2]) / l]
    if (!i && Math.abs(w[1]) > 0.9) over = [1, 0, 0]
    const k = over[0] * w[0] + over[1] * w[1] + over[2] * w[2], ox = over[0] - w[0] * k, oy = over[1] - w[1] * k, oz = over[2] - w[2] * k, ol = long(ox, oy, oz)
    over = [ox / ol, oy / ol, oz / ol]
    const side: Vec3 = [w[1] * over[2] - w[2] * over[1], w[2] * over[0] - w[0] * over[2], w[0] * over[1] - w[1] * over[0]]
    for (let j = 0; j <= round; j++) { const t = j / round * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), n: Vec3 = [over[0] * c + side[0] * s, over[1] * c + side[1] * s, over[2] * c + side[2] * s]; positions.push(p[0] + n[0] * at(i), p[1] + n[1] * at(i), p[2] + n[2] * at(i)); normals.push(...n) }
  })
  for (let i = 0; i < line.length - 1; i++) for (let j = 0; j < round; j++) { const a = i * (round + 1) + j, b = a + round + 1; indices.push(a, b, a + 1, a + 1, b, b + 1) }
  return { positions, normals, indices }
}

export type Press = { at?: Vec3; size?: number | Vec3; /** Turned round x, then y, then z. */ turn?: Vec3; look?: Look }
const paint = (hex: string): Vec3 => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255) as Vec3
export class Clay {
  readonly lump: Lump = { positions: [], normals: [], colors: [], indices: [] }
  add(soup: Soup, color: string, { at = [0, 0, 0], size = 1, turn = [0, 0, 0], look = 'dull' }: Press = {}): this {
    const { positions, normals, colors, indices } = this.lump, from = positions.length / 3, s = typeof size === 'number' ? [size, size, size] as Vec3 : size, [r, g, b] = paint(color)
    const [cx, sx, cy, sy, cz, sz] = [Math.cos(turn[0]), Math.sin(turn[0]), Math.cos(turn[1]), Math.sin(turn[1]), Math.cos(turn[2]), Math.sin(turn[2])]
    const spin = (x: number, y: number, z: number): Vec3 => { [y, z] = [y * cx - z * sx, y * sx + z * cx]; [x, z] = [x * cy + z * sy, -x * sy + z * cy]; return [x * cz - y * sz, x * sz + y * cz, z] }
    for (let i = 0; i < soup.positions.length; i += 3) {
      const p = spin(soup.positions[i]! * s[0], soup.positions[i + 1]! * s[1], soup.positions[i + 2]! * s[2]), n = spin(soup.normals[i]! / s[0], soup.normals[i + 1]! / s[1], soup.normals[i + 2]! / s[2]), l = long(...n)
      positions.push(p[0] + at[0], p[1] + at[1], p[2] + at[2]); normals.push(n[0] / l, n[1] / l, n[2] / l); colors.push(r, g, b, LOOKS[look])
    }
    // Mirrored by a size below nothing, a face has to be read the other way round.
    const flip = s[0] * s[1] * s[2] < 0
    for (let i = 0; i < soup.indices.length; i += 3) indices.push(from + soup.indices[i]!, from + soup.indices[i + (flip ? 2 : 1)]!, from + soup.indices[i + (flip ? 1 : 2)]!)
    return this
  }
  get points() { return this.lump.positions.length / 3 }
}
