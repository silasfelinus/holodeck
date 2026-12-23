// The Band Stage's real-kit instruments as geometry: a mesh pad with its
// hoop, a rubber cymbal with its bell and grooves, a kick tower, a pedal, a
// drum module, an 88-key keyboard and a concert ukulele, all at their real
// sizes, with colours in the vertices so each instrument is one or two draws.
// No maker's name or mark is drawn on any of them.
import { Mesh, VertexData } from '@babylonjs/core'
import type { Scene } from '@babylonjs/core'
import { BLACK_DEPTH, BLACK_WIDTH, KEY_DEPTH, RIM, WHITE_KEYS, keyMiddles } from '../../../packages/band/rig.ts'

type RGB = readonly [number, number, number]
type P3 = readonly [number, number, number]
export const hex = (h: string): RGB => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255) as unknown as RGB

/** Flat-coloured triangles gathered into one mesh. */
export class Shape {
  private readonly positions: number[] = []
  private readonly indices: number[] = []
  private readonly colors: number[] = []
  /** Four corners, clockwise seen from the front. */
  quad(a: P3, b: P3, c: P3, d: P3, color: RGB, far: RGB = color) {
    const at = this.positions.length / 3
    this.positions.push(...a, ...b, ...c, ...d)
    this.colors.push(...color, 1, ...far, 1, ...far, 1, ...color, 1)
    this.indices.push(at, at + 2, at + 1, at, at + 3, at + 2)
    return this
  }
  box(at: P3, size: P3, color: RGB, sides: RGB = color) {
    const [x, y, z] = at, [w, h, d] = [size[0] / 2, size[1] / 2, size[2] / 2]
    const p = (sx: number, sy: number, sz: number): P3 => [x + sx * w, y + sy * h, z + sz * d]
    this.quad(p(-1, 1, -1), p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), color)
    this.quad(p(-1, -1, -1), p(-1, 1, -1), p(1, 1, -1), p(1, -1, -1), sides)
    this.quad(p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1), p(-1, -1, 1), sides)
    this.quad(p(-1, -1, 1), p(-1, 1, 1), p(-1, 1, -1), p(-1, -1, -1), sides)
    this.quad(p(1, -1, -1), p(1, 1, -1), p(1, 1, 1), p(1, -1, 1), sides)
    return this
  }
  /** A profile of [radius, height] turned about the vertical, outside in or top down, each band in its own colour. */
  lathe(profile: readonly (readonly [number, number, RGB])[], sides: number, centre: P3 = [0, 0, 0], shade?: (angle: number, color: RGB) => RGB) {
    for (let i = 0; i + 1 < profile.length; i++) {
      const [r0, y0] = profile[i]!, [r1, y1, color] = profile[i + 1]!
      for (let s = 0; s < sides; s++) {
        const a = 2 * Math.PI * s / sides, b = 2 * Math.PI * (s + 1) / sides
        const at = (r: number, y: number, t: number): P3 => [centre[0] + Math.sin(t) * r, centre[1] + y, centre[2] + Math.cos(t) * r]
        this.quad(at(r0, y0, a), at(r0, y0, b), at(r1, y1, b), at(r1, y1, a), shade ? shade((a + b) / 2, color) : color)
      }
    }
    return this
  }
  build(name: string, scene: Scene): Mesh {
    const mesh = new Mesh(name, scene), data = new VertexData()
    const normals: number[] = []
    VertexData.ComputeNormals(this.positions, this.indices, normals)
    data.positions = this.positions; data.indices = this.indices; data.colors = this.colors; data.normals = normals
    data.applyToMesh(mesh)
    mesh.isPickable = false
    mesh.checkCollisions = false
    return mesh
  }
}

const RUBBER = hex('#17181b'), HOOP = hex('#22242a'), HEAD = hex('#dcdcd8'), WHITE_HOOP = hex('#f1f0ec'), LUG = hex('#7d828c'), STEEL = hex('#a9afb9'), PLASTIC = hex('#1d1f24')
const dim = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k]

/** A mesh pad, face up at the origin, for a head `size` metres across. The snare has a deep black hoop, the toms a white one inside the rubber. */
export function meshPad(size: number, snare: boolean): Shape {
  const r = size / 2, out = r + RIM, s = new Shape()
  const inner = snare ? HOOP : WHITE_HOOP
  s.lathe([[0.0001, -0.05, PLASTIC], [out - 0.02, -0.05, PLASTIC], [out - 0.004, -0.035, RUBBER], [out, -0.012, RUBBER], [out - 0.002, 0.004, dim(RUBBER, 1.5)], [out - 0.012, 0.009, dim(RUBBER, 1.9)],
    [r + 0.013, 0.007, dim(RUBBER, 1.5)], [r + 0.012, 0.004, inner], [r + 0.002, 0.003, inner], [r, -0.001, dim(inner, 0.6)], [r * 0.97, -0.001, dim(HEAD, 0.86)], [r * 0.6, -0.0012, HEAD], [0.0001, -0.0014, dim(HEAD, 1.03)]], 40)
  const lugs = snare ? 8 : 5
  for (let i = 0; i < lugs; i++) {
    const a = 2 * Math.PI * (i + 0.5) / lugs
    s.lathe([[0.0065, 0.004, LUG], [0.006, 0.012, LUG], [0.0001, 0.013, STEEL]], 8, [Math.sin(a) * (r + 0.007), 0, Math.cos(a) * (r + 0.007)])
  }
  return s
}

/** A rubber cymbal `size` metres across: bell, grooves, and the lines that mark the part you play. */
export function cymbalPad(size: number): Shape {
  const r = size / 2, s = new Shape(), base = hex('#2b2d31'), light = hex('#3a3d43')
  const rings: [number, number, RGB][] = [[r - 0.004, -0.02, PLASTIC], [r, -0.012, RUBBER]]
  const steps = 13
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, rad = r - (r - 0.034) * t
    rings.push([rad, -0.009 + 0.012 * t * t, i % 2 ? base : light])
  }
  rings.push([0.03, 0.012, light], [0.018, 0.017, base], [0.0001, 0.018, base])
  // The playing part faces the drummer, a little brighter between its two lines.
  s.lathe(rings, 48, [0, 0, 0], (angle, color) => { const back = Math.abs(Math.PI - angle); return back < 1 ? dim(color, 1.18) : back < 1.07 ? dim(color, 0.5) : color })
  s.lathe([[0.014, 0.016, RUBBER], [0.014, 0.046, RUBBER], [0.011, 0.05, RUBBER], [0.0001, 0.05, RUBBER]], 16)
  s.lathe([[0.004, 0.05, STEEL], [0.004, 0.06, STEEL], [0.0001, 0.061, STEEL]], 8)
  return s
}

/** The kick pad, face up like the others (its pose stands it upright), with its frame behind. */
export function kickPad(size: number): Shape {
  const r = size / 2
  return new Shape().lathe([[0.0001, -0.07, PLASTIC], [r + 0.012, -0.07, PLASTIC], [r + 0.014, -0.01, RUBBER], [r + 0.006, 0.004, dim(RUBBER, 1.6)], [r - 0.004, 0.002, HOOP], [r * 0.35, 0.002, hex('#3b3e45')], [0.0001, 0.003, hex('#565a63')]], 32)
}
/** A pedal on the floor, its heel toward the player: 30 cm long, footboard rising ahead. */
export function pedal(): Shape {
  const s = new Shape(), plate = hex('#8e949e'), dark = hex('#24262b')
  s.box([0, -0.05, 0], [0.1, 0.012, 0.3], dark)
  const a: P3 = [-0.042, -0.04, -0.15], b: P3 = [0.042, -0.04, -0.15], c: P3 = [0.036, 0.055, 0.1], d: P3 = [-0.036, 0.055, 0.1]
  s.quad(a, d, c, b, plate, hex('#c3c8d0'))
  s.quad([-0.042, -0.05, -0.15], a, b, [0.042, -0.05, -0.15], dark)
  for (let i = 1; i < 6; i++) { const t = i / 6; const y = -0.04 + 0.095 * t + 0.002, z = -0.15 + 0.25 * t; s.box([0, y, z], [0.06, 0.003, 0.008], dark) }
  for (const x of [-0.05, 0.05]) s.box([x, 0.03, 0.11], [0.014, 0.16, 0.02], STEEL)
  s.box([0, 0.1, 0.11], [0.11, 0.014, 0.014], STEEL)
  return s
}

/** The drum module: 223 by 196 by 65 mm, screen, big dial and three rows of keys. */
export function drumModule(): Shape {
  const s = new Shape(), body = hex('#1b1d21'), key = hex('#4a4e57')
  s.box([0, 0, 0], [0.223, 0.05, 0.196], body, hex('#131417'))
  const y = 0.0262
  const tile = (x: number, z: number, w: number, d: number, c: RGB) => s.quad([x - w / 2, y, z - d / 2], [x - w / 2, y, z + d / 2], [x + w / 2, y, z + d / 2], [x + w / 2, y, z - d / 2], c)
  tile(-0.05, -0.055, 0.075, 0.034, hex('#9fd0ff'))
  s.lathe([[0.026, y, hex('#2b2e34')], [0.026, y + 0.012, hex('#2b2e34')], [0.0001, y + 0.013, hex('#3c4048')]], 24, [0.02, 0, 0.012])
  for (let i = 0; i < 12; i++) { const a = 2 * Math.PI * i / 12; tile(0.02 + Math.sin(a) * 0.038, 0.012 + Math.cos(a) * 0.038, 0.013, 0.007, i % 3 ? key : hex('#d8dde6')) }
  for (let row = 0; row < 3; row++) for (let i = 0; i < 4; i++) tile(0.02 + i * 0.024, 0.062 + row * 0.012, 0.014, 0.005, key)
  for (let i = 0; i < 3; i++) s.lathe([[0.006, y, key], [0.005, y + 0.012, hex('#8b909a')], [0.0001, y + 0.012, hex('#8b909a')]], 10, [-0.09 + i * 0.024, 0, 0.074])
  return s
}

/**
 * The keyboard's case around a keybed `width` metres across (1320 by 405 by
 * 168 mm at full size). The origin is the middle of the keys' front edge, on
 * top of the keys, as the rig's pose has it.
 */
export function keyboardCase(width: number): Shape {
  const s = new Shape(), body = hex('#2a2c30'), side = hex('#1e2024'), half = width / 2, cheek = 0.045
  const front = -0.03, back = 0.365, low = -0.12, slope = KEY_DEPTH + 0.012
  s.box([0, (low - 0.028) / 2, (front + back) / 2], [width + cheek * 2, -0.028 - low, back - front], side)
  for (const x of [-1, 1]) s.box([x * (half + cheek / 2), 0.004, (front + back) / 2], [cheek, 0.072, back - front], body, side)
  s.box([0, -0.02, front / 2], [width, 0.026, -front], side)
  // The control panel slopes up and away behind the keys.
  const near: [number, number] = [0.016, slope], far: [number, number] = [0.045, back - 0.02]
  s.quad([-half, near[0], near[1]], [-half, far[0], far[1]], [half, far[0], far[1]], [half, near[0], near[1]], body)
  s.quad([-half, -0.03, slope], [-half, near[0], slope], [half, near[0], slope], [half, -0.03, slope], side)
  s.quad([half + cheek, 0.04, back - 0.02], [half + cheek, 0.045, back - 0.02], [-half - cheek, 0.045, back - 0.02], [-half - cheek, 0.04, back - 0.02], side)
  s.quad([-half, far[0], far[1]], [-half, 0.02, back], [half, 0.02, back], [half, far[0], far[1]], side)
  const lift = (z: number) => near[0] + (far[0] - near[0]) * (z - near[1]) / (far[1] - near[1]) + 0.0012
  const k = width / 1.222
  const tile = (x: number, z: number, w: number, d: number, c: RGB, up = 0) => {
    const l = (x - w / 2) * k, r = (x + w / 2) * k, a = z - d / 2, b = z + d / 2
    s.quad([l, lift(a) + up, a], [l, lift(b) + up, b], [r, lift(b) + up, b], [r, lift(a) + up, a], c)
  }
  const knob = (x: number, z: number, r: number, h: number, c: RGB) => s.lathe([[r, 0, c], [r * 0.94, h, c], [0.0001, h, dim(c, 1.7)]], 18, [x * k, lift(z), z])
  const line = hex('#4a4d54'), key = hex('#c9ccd2'), dark = hex('#0d0e10')
  // Pitch and modulation wheels, volume, four knobs, the screen, the big dial and the rows of keys, as on his.
  for (const x of [-0.545, -0.508]) { tile(x, 0.31, 0.024, 0.062, dark); s.box([x * k, lift(0.31) + 0.006, 0.31], [0.016, 0.016, 0.05], hex('#33363c')) }
  knob(-0.4, 0.265, 0.011, 0.016, dark)
  for (let i = 0; i < 4; i++) knob(-0.345 + i * 0.026, 0.262, 0.0085, 0.017, dark)
  for (const [x, w] of [[-0.215, 0.1], [-0.125, 0.06], [0.42, 0.012]] as const) tile(x, 0.27, w + 0.008, 0.075, line)
  for (let row = 0; row < 3; row++) for (let i = 0; i < 5; i++) tile(-0.255 + i * 0.024 + (i > 2 ? 0.012 : 0), 0.245 + row * 0.024, 0.014, 0.008, dark, 0.0012)
  tile(-0.03, 0.27, 0.13, 0.05, dark); tile(-0.028, 0.274, 0.074, 0.018, hex('#e6f2cf'), 0.0012)
  knob(0.085, 0.28, 0.02, 0.012, dark)
  for (let i = 0; i < 6; i++) tile(0.125 + (i % 3) * 0.02, 0.262 + Math.floor(i / 3) * 0.026, 0.013, 0.008, i === 4 ? key : dark)
  for (let row = 0; row < 2; row++) for (let i = 0; i < 8; i++) tile(0.208 + i * 0.0185, 0.25 + row * 0.02, 0.013, 0.01, key)
  for (let i = 0; i < 6; i++) tile(0.208 + i * 0.0185, 0.294, 0.011, 0.007, dark)
  return s
}
/** The 52 white or 36 black keys, in the case's own space. */
export function pianoKeys(width: number, black: boolean): Shape {
  const s = new Shape(), pitch = width / WHITE_KEYS
  for (const k of keyMiddles(width)) {
    if (k.black !== black) continue
    if (black) s.box([k.x, 0.0055, KEY_DEPTH - BLACK_DEPTH / 2], [pitch * BLACK_WIDTH, 0.011, BLACK_DEPTH], hex('#1a1a1d'), hex('#0c0c0e'))
    else s.box([k.x, -0.011, KEY_DEPTH / 2], [pitch - 0.0012, 0.022, KEY_DEPTH], hex('#f3f1ea'), hex('#bdbab2'))
  }
  return s
}
/** The keyboard's stand: two boxy feet and a brace, from the floor to `height` under the case. */
export function keyboardStand(height: number): Shape {
  const s = new Shape(), steel = hex('#17181b')
  for (const x of [-0.3, 0.3]) {
    s.box([x, height / 2, 0.17], [0.06, height, 0.05], steel)
    s.box([x, 0.02, 0.15], [0.06, 0.04, 0.42], steel)
    s.box([x, height - 0.02, 0.17], [0.06, 0.04, 0.36], steel)
  }
  s.box([0, height * 0.55, 0.17], [0.6, 0.05, 0.03], steel)
  return s
}

/** Half the width of a concert ukulele's body, `t` from its shoulder (0) to its end (1), for a ukulele one metre long. */
export function ukeOutline(t: number): number {
  const upper = 0.1225, lower = 0.163, waist = 0.103
  if (t <= 0 || t >= 1) return 0
  // Upper bout, waist and lower bout, joined smoothly, with rounded ends.
  const ease = (a: number, b: number, x: number) => { const c = Math.min(1, Math.max(0, x)); return a + (b - a) * c * c * (3 - 2 * c) }
  const wide = t < 0.22 ? upper : t < 0.42 ? ease(upper, waist, (t - 0.22) / 0.2) : ease(waist, lower, (t - 0.42) / 0.3)
  const top = Math.min(1, t / 0.2), end = Math.min(1, (1 - t) / 0.3)
  return wide * Math.sqrt(1 - (1 - top) ** 2.6) * Math.sqrt(1 - (1 - end) ** 2.4)
}
/** Frets along a ukulele one metre long, from the nut toward the bridge. */
const SCALE = 0.634, NUT = 0.4815, BRIDGE = NUT - SCALE
export const fretAt = (fret: number) => BRIDGE + SCALE * 2 ** (-fret / 12)
/**
 * A concert ukulele one metre long lying face up, neck toward its far end,
 * the middle of the sound hole at the origin: proportions measured off his,
 * mahogany with a cream edge, dark fingerboard, four strings and black pegs.
 */
export function ukulele(): Shape {
  const s = new Shape()
  const wood = hex('#7a3a20'), grain = hex('#6a3019'), edge = hex('#e6d9b8'), ebony = hex('#201a18'), neck = hex('#6b3520'), hole = hex('#0c0706'), wire = hex('#eceae4'), silver = hex('#c8ccd2')
  const top = 0.147, bottom = -0.2995, thick = 0.105, slices = 60
  const zAt = (i: number) => { const t = 0.5 - 0.5 * Math.cos(Math.PI * i / slices); return { t, z: top + (bottom - top) * t, w: ukeOutline(t) } }
  const inset = 0.006
  for (let i = 0; i < slices; i++) {
    const a = zAt(i), b = zAt(i + 1), strips = 14
    const wa = Math.max(0, a.w - inset), wb = Math.max(0, b.w - inset)
    for (let k = 0; k < strips; k++) {
      const l = k / strips * 2 - 1, r = (k + 1) / strips * 2 - 1, c = (k * 7) % 3 ? wood : grain
      s.quad([l * wb, 0, b.z], [l * wa, 0, a.z], [r * wa, 0, a.z], [r * wb, 0, b.z], c)
    }
    for (const side of [-1, 1]) {
      const p = (w: number, y: number, z: number): P3 => [side * w, y, z]
      const flip = (q: [P3, P3, P3, P3]) => side > 0 ? q : [q[3], q[2], q[1], q[0]] as [P3, P3, P3, P3]
      s.quad(...flip([p(wb, 0.0005, b.z), p(wa, 0.0005, a.z), p(a.w, -0.002, a.z), p(b.w, -0.002, b.z)]), edge)
      s.quad(...flip([p(b.w, -0.002, b.z), p(a.w, -0.002, a.z), p(a.w, -thick, a.z), p(b.w, -thick, b.z)]), dim(wood, 0.8))
      s.quad(...flip([p(b.w, -thick, b.z), p(a.w, -thick, a.z), p(0, -thick - 0.006, a.z), p(0, -thick - 0.006, b.z)]), dim(wood, 0.7))
    }
  }
  s.lathe([[0.056, 0.0012, hex('#c9b083')], [0.05, 0.0014, hole], [0.0001, 0.0014, hole]], 32)
  // Fingerboard over the neck, frets, nut and dots.
  const board = 0.012
  const half = (z: number) => 0.0295 + (NUT - z) / (NUT - 0.03) * 0.0095
  const end = 0.043
  s.quad([-half(end), board, end], [-half(NUT), board, NUT], [half(NUT), board, NUT], [half(end), board, end], ebony)
  for (const side of [-1, 1]) { const q: [P3, P3, P3, P3] = [[side * half(end), 0, end], [side * half(NUT), 0, NUT], [side * half(NUT), board, NUT], [side * half(end), board, end]]; s.quad(...(side < 0 ? q : [q[3], q[2], q[1], q[0]] as typeof q), dim(ebony, 0.8)) }
  s.quad([-half(end), 0, end], [-half(end), board, end], [half(end), board, end], [half(end), 0, end], ebony)
  s.box([0, -0.012, (NUT + top) / 2], [0.056, 0.024, NUT - top + 0.01], neck)
  s.box([0, -0.03, (NUT + top) / 2], [0.034, 0.014, NUT - top], dim(neck, 0.85))
  for (let f = 1; f <= 18; f++) { const z = fretAt(f); if (z > end) s.box([0, board + 0.0012, z], [half(z) * 2, 0.0028, 0.0022], silver) }
  for (const [f, x] of [[5, 0], [7, 0], [10, 0], [12, -0.018], [12, 0.018], [15, 0]] as const) {
    const z = (fretAt(f) + fretAt(f - 1)) / 2
    s.lathe([[0.0042, board + 0.0008, wire], [0.0001, board + 0.0008, wire]], 10, [x, 0, z])
  }
  s.box([0, board + 0.002, NUT + 0.003], [0.06, 0.008, 0.006], edge)
  // Head, four posts and four pegs.
  s.box([0, -0.006, NUT + 0.1], [0.092, 0.024, 0.19], wood, neck)
  for (const [x, z] of [[-1, NUT + 0.075], [1, NUT + 0.075], [-1, NUT + 0.14], [1, NUT + 0.14]] as const) {
    s.lathe([[0.007, 0.006, silver], [0.005, 0.02, silver], [0.0001, 0.021, silver]], 10, [x * 0.027, 0, z])
    s.box([x * 0.066, -0.008, z], [0.03, 0.012, 0.022], ebony)
  }
  // Bridge, saddle and strings.
  s.box([0, 0.005, BRIDGE - 0.012], [0.143, 0.01, 0.038], ebony)
  s.box([0, 0.012, BRIDGE], [0.084, 0.006, 0.005], edge)
  for (let i = 0; i < 4; i++) {
    const a = (i - 1.5) * 0.0215, b = (i - 1.5) * 0.0135
    s.quad([a - 0.0009, 0.0165, BRIDGE], [b - 0.0009, 0.0185, NUT], [b + 0.0009, 0.0185, NUT], [a + 0.0009, 0.0165, BRIDGE], wire)
  }
  return s
}
/** The pink capo, lying across the strings at the origin, for a ukulele one metre long. */
export function capo(): Shape {
  const pink = hex('#e0518d')
  return new Shape().box([0.004, 0.028, 0], [0.108, 0.016, 0.024], pink, dim(pink, 0.8)).box([-0.044, 0, 0], [0.014, 0.05, 0.024], pink, dim(pink, 0.8)).box([-0.01, -0.03, 0], [0.08, 0.012, 0.02], dim(pink, 0.85))
}
/** A straight tube one metre long and one across, standing on the origin, for stands stretched to fit. */
export function tube(): Shape {
  const c = hex('#1a1b1f')
  return new Shape().lathe([[0.5, 0, c], [0.5, 1, hex('#26282d')], [0.0001, 1, c]], 10)
}
