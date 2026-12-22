// The places Herman goes, built for a headset: every plant, hut and seat is
// worked out once, lit as it is made, and merged, so each place is a few
// unlit meshes whose one colour rises and falls with the fire. No person is in
// any of them. The world stands still around the player; only fire, rain and
// water move.
import { Color3, Constants, DynamicTexture, Mesh, MeshBuilder, Sprite, SpriteManager, StandardMaterial, Texture, TransformNode, Vector3, VertexData } from '@babylonjs/core'
import type { Scene } from '@babylonjs/core'
import type { FireSheet } from '../../../packages/hero/nam/fire.ts'
import { fireSheet } from '../../../packages/hero/nam/fire.ts'
import type { NamPlace } from '../../../packages/hero/nam/night.ts'
import { fetchSet } from '../../../packages/hero/nam/pieces.ts'
import { HALL_PLACES, hallState, plainLight } from '../../../packages/hero/nam/hall.ts'
import type { HallCues, HallPlace } from '../../../packages/hero/nam/hall.ts'
import { waterLevel } from './heroNightLayout.ts'
import { BuiltHall, openHall } from './heroNightHall.ts'
import type { HallFiles } from './heroNightHall.ts'

type Vec3 = [number, number, number]
type Ctx = CanvasRenderingContext2D
export type SetId = 'hall' | 'jungle' | 'marsh' | 'village' | 'perimeter'
const SETS: Partial<Record<NamPlace, SetId>> = { hall: 'hall', finale: 'hall', quiet: 'jungle', treeline: 'jungle', marsh: 'marsh', village: 'village', dark: 'perimeter' }
/** Backstage and the empty hall afterwards are the same hall. */
export const setFor = (place: NamPlace): SetId => SETS[place] ?? 'hall'
const HALL_BASE = '/kr-set'
/** How long the building of the night waits for the files of the hall. */
const HALL_PATIENCE = 8000
/** Only hands, tools and the night itself are drawn while it lasts. */
export const NIGHT_LAYER = 0x40000000

export function dice(seed: number) {
  let a = seed >>> 0
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
const rgb = (hex: string): Vec3 => { const c = Color3.FromHexString(hex); return [c.r, c.g, c.b] }

type Light = { key: Vec3; from: Vec3; sky: Vec3; fog: Vec3; thick: number }
type Turn = { at: Vec3; yaw?: number; tip?: number; size?: number }

/** Collects triangles, already lit and already fading into the distance. */
export class Sculpture {
  readonly positions: number[] = []
  readonly colors: number[] = []
  readonly indices: number[] = []
  constructor(readonly light: Light) {}
  get count() { return this.positions.length / 3 }
  vertex(p: Vec3, n: Vec3, color: Vec3, shade = 1) {
    const { key, from, sky, fog, thick } = this.light
    const facing = Math.max(0, n[0] * from[0] + n[1] * from[1] + n[2] * from[2]) * 0.8 + 0.2 * Math.abs(n[0] * from[0] + n[1] * from[1] + n[2] * from[2])
    const above = 0.55 + 0.45 * n[1]
    const far = 1 - Math.exp(-Math.hypot(p[0], p[2]) * thick)
    this.positions.push(...p)
    for (let i = 0; i < 3; i++) this.colors.push((color[i]! * (key[i]! * facing + sky[i]! * above) * shade) * (1 - far) + fog[i]! * far)
    this.colors.push(1)
    return this.count - 1
  }
  quad(a: Vec3, b: Vec3, c: Vec3, d: Vec3, color: Vec3, shade: readonly [number, number, number, number] = [1, 1, 1, 1]) {
    const n = normal(a, b, d)
    const ids = [a, b, c, d].map((p, i) => this.vertex(p, n, color, shade[i]))
    this.indices.push(ids[0]!, ids[1]!, ids[2]!, ids[0]!, ids[2]!, ids[3]!)
  }
  triangle(a: Vec3, b: Vec3, c: Vec3, color: Vec3, shade: readonly [number, number, number] = [1, 1, 1]) {
    const n = normal(a, b, c)
    this.indices.push(...[a, b, c].map((p, i) => this.vertex(p, n, color, shade[i])))
  }
  /** A tapering tube along a path. */
  limb(path: Vec3[], radius: (t: number) => number, color: Vec3, sides = 7, shade: (t: number, a: number) => number = () => 1) {
    const rings: number[][] = []
    path.forEach((p, i) => {
      const t = i / (path.length - 1), next = path[Math.min(path.length - 1, i + 1)]!, last = path[Math.max(0, i - 1)]!
      const along = unit([next[0] - last[0], next[1] - last[1], next[2] - last[2]])
      const u = unit(Math.abs(along[1]) > 0.9 ? cross(along, [1, 0, 0]) : cross(along, [0, 1, 0])), v = cross(along, u)
      const r = radius(t)
      rings.push(Array.from({ length: sides + 1 }, (_, k) => {
        const a = k / sides * Math.PI * 2, x = Math.cos(a), y = Math.sin(a)
        const n: Vec3 = [u[0] * x + v[0] * y, u[1] * x + v[1] * y, u[2] * x + v[2] * y]
        return this.vertex([p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r], n, color, shade(t, a))
      }))
    })
    for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < sides; k++) {
      const a = rings[i]![k]!, b = rings[i]![k + 1]!, c = rings[i + 1]![k + 1]!, d = rings[i + 1]![k]!
      this.indices.push(a, b, c, a, c, d)
    }
  }
  box(size: Vec3, at: Vec3, color: Vec3, yaw = 0, shade: (y: number) => number = () => 1) {
    const [w, h, d] = size.map(v => v / 2) as Vec3
    const put = (x: number, y: number, z: number): Vec3 => [at[0] + x * Math.cos(yaw) + z * Math.sin(yaw), at[1] + y, at[2] - x * Math.sin(yaw) + z * Math.cos(yaw)]
    const low = shade(0), high = shade(1)
    const side = (a: [number, number], b: [number, number]) => this.quad(put(a[0], -h, a[1]), put(b[0], -h, b[1]), put(b[0], h, b[1]), put(a[0], h, a[1]), color, [low, low, high, high])
    side([w, -d], [-w, -d]); side([-w, d], [w, d]); side([-w, -d], [-w, d]); side([w, d], [w, -d])
    this.quad(put(w, h, -d), put(-w, h, -d), put(-w, h, d), put(w, h, d), color, [high, high, high, high])
  }
  /** A squashed ball: a sandbag, a jar, a lamp. */
  ball(size: Vec3, at: Vec3, color: Vec3, yaw = 0, across = 10, up = 6) {
    const rows: number[][] = []
    for (let i = 0; i <= up; i++) {
      const phi = i / up * Math.PI
      rows.push(Array.from({ length: across + 1 }, (_, k) => {
        const a = k / across * Math.PI * 2, x = Math.sin(phi) * Math.cos(a), y = Math.cos(phi), z = Math.sin(phi) * Math.sin(a)
        const turn = (px: number, pz: number): [number, number] => [px * Math.cos(yaw) + pz * Math.sin(yaw), -px * Math.sin(yaw) + pz * Math.cos(yaw)]
        const [px, pz] = turn(x * size[0], z * size[2]), [nx, nz] = turn(x / size[0], z / size[2])
        return this.vertex([at[0] + px, at[1] + y * size[1], at[2] + pz], unit([nx, y / size[1], nz]), color, 0.7 + 0.3 * y)
      }))
    }
    for (let i = 0; i < up; i++) for (let k = 0; k < across; k++) this.indices.push(rows[i]![k]!, rows[i + 1]![k]!, rows[i + 1]![k + 1]!, rows[i]![k]!, rows[i + 1]![k + 1]!, rows[i]![k + 1]!)
  }

  // ---- What grows there ----
  palm(random: () => number, { at, size = 1 }: Turn) {
    const high = (5.6 + random() * 2.6) * size, bend = (random() - 0.5) * 1.6 * size, turn = random() * Math.PI * 2
    const path = Array.from({ length: 7 }, (_, i): Vec3 => { const t = i / 6; return [at[0] + Math.cos(turn) * bend * t * t, at[1] + high * t, at[2] + Math.sin(turn) * bend * t * t] })
    this.limb(path, t => (0.17 - 0.075 * t) * size * (1 + 0.5 * Math.exp(-t * 14)), [0.42, 0.33, 0.24], 7, t => 0.62 + 0.38 * (Math.floor(t * 24) % 2))
    const crown = path[6]!
    const fronds = 12
    for (let f = 0; f < fronds; f++) {
      const a = turn + f / fronds * Math.PI * 2 + random() * 0.3, long = (2.1 + random() * 0.8) * size, lift = 0.5 + random() * 0.55
      const spine = (t: number): Vec3 => [crown[0] + Math.cos(a) * long * t, crown[1] + (lift * t - 1.55 * t * t) * size, crown[2] + Math.sin(a) * long * t]
      const side: Vec3 = [-Math.sin(a), 0, Math.cos(a)]
      const green: Vec3 = [0.2 + random() * 0.08, 0.36 + random() * 0.1, 0.13]
      for (let k = 0; k < 11; k++) {
        const t = (k + 0.6) / 11, p = spine(t), q = spine(Math.min(1, t + 0.1))
        const reach = 0.62 * size * Math.sin(Math.PI * Math.min(1, 0.14 + t * 0.9)) + 0.05
        for (const s of [-1, 1]) this.triangle(p, q, [q[0] + side[0] * reach * s + Math.cos(a) * reach * 0.45, q[1] - reach * 0.42, q[2] + side[2] * reach * s + Math.sin(a) * reach * 0.45], green, [0.55, 0.75, 1.05])
      }
    }
  }
  banana(random: () => number, { at, size = 1 }: Turn) {
    const leaves = 6 + Math.floor(random() * 3), turn = random() * 6
    for (let f = 0; f < leaves; f++) {
      const a = turn + f / leaves * Math.PI * 2 + random() * 0.5, long = (1.3 + random() * 0.8) * size, lift = (1.7 + random() * 0.8) * size
      const spine = (t: number): Vec3 => [at[0] + Math.cos(a) * long * t * (0.35 + 0.65 * t), at[1] + lift * (1.9 * t - 1.25 * t * t), at[2] + Math.sin(a) * long * t * (0.35 + 0.65 * t)]
      const side: Vec3 = [-Math.sin(a), 0, Math.cos(a)], green: Vec3 = [0.24 + random() * 0.1, 0.42 + random() * 0.1, 0.14]
      const rows = 9
      for (let k = 1; k < rows; k++) {
        const p = spine(k / rows), q = spine((k + 1) / rows)
        const wide = (t: number) => 0.31 * size * Math.sin(Math.PI * Math.min(1, Math.max(0, t * 0.96 - 0.06))) ** 0.7
        const w0 = wide(k / rows), w1 = wide((k + 1) / rows)
        for (const s of [-1, 1]) {
          // Torn along the veins, as they are.
          if (random() < 0.12) continue
          this.quad(p, q, [q[0] + side[0] * w1 * s, q[1] + w1 * 0.32, q[2] + side[2] * w1 * s], [p[0] + side[0] * w0 * s, p[1] + w0 * 0.32, p[2] + side[2] * w0 * s], green, [0.6, 0.6, 1, 0.95])
        }
      }
    }
  }
  tuft(random: () => number, { at, size = 1 }: Turn, color: Vec3 = [0.34, 0.42, 0.17], blades = 16) {
    for (let i = 0; i < blades; i++) {
      const a = random() * Math.PI * 2, out = random() * 0.3 * size, high = (0.5 + random() * 0.8) * size, lean = (random() - 0.3) * 0.5 * size
      const x = at[0] + Math.cos(a) * out, z = at[2] + Math.sin(a) * out, w = 0.016 * size
      const mid: Vec3 = [x + Math.cos(a) * lean * 0.35, at[1] + high * 0.6, z + Math.sin(a) * lean * 0.35], tip: Vec3 = [x + Math.cos(a) * lean, at[1] + high, z + Math.sin(a) * lean]
      const sx = -Math.sin(a) * w, sz = Math.cos(a) * w
      this.quad([x - sx, at[1] - 0.05, z - sz], [x + sx, at[1] - 0.05, z + sz], [mid[0] + sx, mid[1], mid[2] + sz], [mid[0] - sx, mid[1], mid[2] - sz], color, [0.25, 0.25, 0.75, 0.75])
      this.triangle([mid[0] - sx, mid[1], mid[2] - sz], [mid[0] + sx, mid[1], mid[2] + sz], tip, color, [0.75, 0.75, 1.15])
    }
  }
  /** Raised on posts, thatched, and nobody home. */
  hut(random: () => number, { at, yaw = 0, size = 1 }: Turn) {
    const w = 3.6 * size, d = 3 * size, floor = 0.55 * size, wall = 1.9 * size
    const put = (x: number, y: number, z: number): Vec3 => [at[0] + x * Math.cos(yaw) + z * Math.sin(yaw), at[1] + y, at[2] - x * Math.sin(yaw) + z * Math.cos(yaw)]
    const wood: Vec3 = [0.34, 0.24, 0.15], mat: Vec3 = [0.66, 0.5, 0.29], straw: Vec3 = [0.72, 0.56, 0.3]
    for (const x of [-1, 0, 1]) for (const z of [-1, 1]) this.box([0.13, floor, 0.13], put(x * w * 0.46, floor / 2, z * d * 0.44), wood, yaw)
    this.box([w + 0.5, 0.09, d + 0.9], put(0, floor, 0), wood, yaw)
    // Woven walls, panel by panel, with a doorway at the front.
    const panel = (a: [number, number], b: [number, number], gap = false) => {
      const n = 22, rows = 12
      for (let i = 0; i < n; i++) for (let k = 0; k < rows; k++) {
        if (gap && i >= 9 && i <= 13 && k < 9) continue
        const p = (t: number, v: number) => put(a[0] + (b[0] - a[0]) * t, floor + wall * v, a[1] + (b[1] - a[1]) * t)
        const tone = ((i + k) % 2 ? 0.86 : 1) * (0.7 + 0.35 * k / rows + random() * 0.16)
        this.quad(p(i / n, k / rows), p((i + 1) / n, k / rows), p((i + 1) / n, (k + 1) / rows), p(i / n, (k + 1) / rows), mat, [tone, tone, tone, tone])
      }
    }
    panel([w / 2, -d / 2], [-w / 2, -d / 2], true); panel([-w / 2, d / 2], [w / 2, d / 2]); panel([-w / 2, -d / 2], [-w / 2, d / 2]); panel([w / 2, d / 2], [w / 2, -d / 2])
    this.quad(put(-w * 0.09, floor, -d / 2 + 0.3), put(w * 0.2, floor, -d / 2 + 0.3), put(w * 0.2, floor + wall * 0.7, -d / 2 + 0.3), put(-w * 0.09, floor + wall * 0.7, -d / 2 + 0.3), [0.05, 0.04, 0.03])
    const eave = floor + wall - 0.15, ridge = floor + wall + 1.35 * size
    for (const s of [-1, 1]) for (let layer = 0; layer < 5; layer++) for (let i = 0; i < 44; i++) {
      const y0 = eave + (ridge - eave) * layer / 5, y1 = eave + (ridge - eave) * Math.min(1, (layer + 1.35) / 5)
      const z0 = (d / 2 + 0.55) * (1 - layer / 5), z1 = (d / 2 + 0.55) * Math.max(0, 1 - (layer + 1.35) / 5)
      const long = (w / 2 + 0.5) * (1 - layer * 0.05), x0 = -long + 2 * long * i / 44, x1 = -long + 2 * long * (i + 1) / 44
      const drop = random() * 0.16, tone = 0.7 + random() * 0.45
      this.quad(put(x0, y0 - drop, s * z0), put(x1, y0 - random() * 0.16, s * z0), put(x1, y1, s * z1), put(x0, y1, s * z1), straw, [tone * 0.6, tone * 0.6, tone, tone])
    }
  }
  /** It turns up in every memory, with the page still open. */
  stand({ at, yaw = 0 }: Turn) {
    const black: Vec3 = [0.12, 0.1, 0.09], paper: Vec3 = [0.95, 0.88, 0.7]
    this.box([0.03, 1.02, 0.03], [at[0], at[1] + 0.51, at[2]], black)
    for (const a of [0, 2.1, 4.2]) this.limb([[at[0], at[1] + 0.2, at[2]], [at[0] + Math.cos(a) * 0.26, at[1], at[2] + Math.sin(a) * 0.26]], () => 0.012, black, 5)
    const put = (x: number, y: number, lift = 0): Vec3 => { const z = y * 0.32 - lift; return [at[0] + x * Math.cos(yaw) + z * Math.sin(yaw), at[1] + 1.14 + y, at[2] - x * Math.sin(yaw) + z * Math.cos(yaw)] }
    this.quad(put(-0.31, -0.19), put(0.31, -0.19), put(0.31, 0.2), put(-0.31, 0.2), black)
    for (const s of [-1, 1]) {
      this.quad(put(s < 0 ? -0.28 : 0.01, -0.16, 0.01), put(s < 0 ? -0.01 : 0.28, -0.16, 0.01), put(s < 0 ? -0.01 : 0.28, 0.18, 0.01), put(s < 0 ? -0.28 : 0.01, 0.18, 0.01), paper)
      for (let row = 0; row < 5; row++) for (let bar = 0; bar < 3; bar++) { const y = 0.125 - row * 0.06, x = (s < 0 ? -0.26 : 0.03) + 0.0, dy = bar * 0.009; this.quad(put(x, y - dy - 0.0015, 0.014), put(x + 0.23, y - dy - 0.0015, 0.014), put(x + 0.23, y - dy + 0.0015, 0.014), put(x, y - dy + 0.0015, 0.014), black) }
    }
  }
  seat({ at, yaw = 0, size = 1 }: Turn) {
    const red: Vec3 = [0.72, 0.06, 0.08], dark: Vec3 = [0.2, 0.05, 0.05]
    const z = (dz: number): Vec3 => [at[0] + Math.sin(yaw) * dz, 0, at[2] + Math.cos(yaw) * dz]
    const back = z(0.18 * size), cushion = z(-0.06 * size)
    this.box([0.46 * size, 0.56 * size, 0.08 * size], [back[0], at[1] + 0.62 * size, back[2]], red, yaw, y => 0.45 + 0.65 * y)
    this.box([0.46 * size, 0.1 * size, 0.4 * size], [cushion[0], at[1] + 0.38 * size, cushion[2]], red, yaw, y => 0.4 + 0.5 * y)
    this.box([0.4 * size, 0.33 * size, 0.1 * size], [cushion[0], at[1] + 0.17 * size, cushion[2]], dark, yaw)
  }

  mesh(name: string, scene: Scene, parent: TransformNode): Mesh {
    const data = new VertexData()
    data.positions = this.positions
    data.colors = this.colors
    data.indices = this.indices
    const mesh = new Mesh(name, scene)
    data.applyToMesh(mesh)
    mesh.parent = parent
    mesh.isPickable = false
    mesh.layerMask = NIGHT_LAYER
    return mesh
  }
}
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (v: Vec3): Vec3 => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l] }
const normal = (a: Vec3, b: Vec3, c: Vec3): Vec3 => unit(cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]))

/** The glow of the shared fire, coloured once: heat to light, smoke to soot. */
function painted(sheet: FireSheet, scene: Scene, name: string, smoky: number): Texture {
  const { data, width, height } = sheet
  const texture = new DynamicTexture(name, { width, height }, scene, true)
  const c = texture.getContext() as Ctx
  const image = c.createImageData(width, height)
  const step = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const from = ((height - 1 - y) * width + x) * 2, to = (y * width + x) * 4
    const heat = data[from]! / 255, smoke = data[from + 1]! / 255 * smoky
    const a = step(0.03, 0.4, heat), b = step(0.26, 0.72, heat), d = step(0.62, 1.05, heat)
    const soot = smoke * (0.16 + 0.35 * heat)
    const light = [a + b * 1.4 + d * 2 + soot, a * 0.13 + b * 0.63 + d * 1.9 + soot * 0.8, a * 0.012 + b * 0.08 + d * 1.2 + soot * 0.7]
    const cover = Math.min(1, Math.max(a, smoke))
    for (let i = 0; i < 3; i++) image.data[to + i] = Math.min(255, light[i]! / Math.max(0.25, cover) * 255)
    image.data[to + 3] = cover * 255
  }
  c.putImageData(image, 0, 0)
  texture.hasAlpha = true
  texture.update(false)
  return texture
}

type Flame = { sprite: Sprite; home: Vec3 }
type Place = { root: TransformNode; tone: StandardMaterial; sky: StandardMaterial; flames: Flame[]; look: Look }
type Look = { base: Vec3; fire: Vec3; sky: number }
const LOOKS: Partial<Record<NamPlace, Look>> & { hall: Look } = {
  hall: { base: [1, 0.97, 0.92], fire: [0.1, 0.06, 0.02], sky: 1 },
  finale: { base: [1.05, 0.74, 0.5], fire: [1.1, 0.6, 0.2], sky: 1 },
  quiet: { base: [0.5, 0.66, 0.86], fire: [0.1, 0.1, 0.1], sky: 0.62 },
  treeline: { base: [1.15, 0.72, 0.42], fire: [1.3, 0.75, 0.34], sky: 1.1 },
  marsh: { base: [0.9, 1.2, 1.25], fire: [0.9, 1, 0.95], sky: 1.15 },
  village: { base: [1.25, 0.68, 0.34], fire: [1.3, 0.62, 0.22], sky: 1.1 },
  dark: { base: [0.84, 0.84, 0.78], fire: [1.1, 0.9, 0.55], sky: 0.85 },
}
const BLASTS = 6
/** Whether anything is on fire there. */
const burning = (place: NamPlace) => place !== 'quiet' && (setFor(place) !== 'hall' || place === 'finale')

export class NightWorld {
  readonly root: TransformNode
  private readonly places = new Map<SetId, Place>()
  private readonly owned: { dispose(): void }[] = []
  private readonly rain: Mesh
  private readonly water: Mesh
  private readonly waterTexture: DynamicTexture
  private readonly deep: Mesh
  private readonly deepTone: StandardMaterial
  private readonly wild: Mesh[] = []
  private flame: { sheet: FireSheet; texture: Texture } | null = null
  private blastSheet: { sheet: FireSheet; texture: Texture } | null = null
  private blasts: SpriteManager | null = null
  private readonly puffs: { sprite: Sprite; age: number; faint: number }[] = []
  private nextPuff = 0
  private seen: NamPlace | null = null
  private flash = 0
  private readonly tone = new Color3()
  private bulbs: StandardMaterial | null = null
  /** How high the eyes were as the night began. */
  standing = 1.6

  /** The hall from its files, when they came; otherwise the one below, made in code. */
  private hall: BuiltHall | null = null
  private arrived: HallFiles | null = null
  private fetching = true
  private cues: HallCues = {}

  constructor(private readonly scene: Scene, parent: TransformNode) {
    void fetchSet(HALL_BASE, 'hall').then(files => files && openHall(files, scene)).then(hall => { this.arrived = hall }, () => undefined).then(() => { this.fetching = false })
    this.root = new TransformNode('hero-night-world', scene)
    this.root.parent = parent
    this.root.setEnabled(false)
    // Rain is one mesh of streaks, stacked twice, falling past.
    const drops = new Sculpture({ key: [0, 0, 0], from: [0, 1, 0], sky: [1, 1, 1], fog: [0, 0, 0], thick: 0.05 })
    const random = dice(5)
    for (let i = 0; i < 520; i++) {
      const a = random() * Math.PI * 2, r = 1.1 + random() * 9, x = Math.cos(a) * r, z = Math.sin(a) * r, y = random() * 7, w = 0.004 + r * 0.0007
      for (const lift of [0, 7]) drops.triangle([x - w * Math.sin(a), y + lift, z + w * Math.cos(a)], [x + w * Math.sin(a), y + lift, z - w * Math.cos(a)], [x, y + lift + 0.5, z], [0.75, 0.9, 1])
    }
    this.rain = drops.mesh('hero-night-rain', scene, this.root)
    const wet = this.unlit('rain')
    wet.emissiveColor.copyFromFloats(0.4, 0.5, 0.55)
    wet.alpha = 0.4
    this.rain.material = wet
    this.rain.hasVertexAlpha = false

    this.waterTexture = new DynamicTexture('hero-night-water', 512, scene, true)
    const c = this.waterTexture.getContext() as Ctx
    c.fillStyle = '#08161a'; c.fillRect(0, 0, 512, 512)
    for (let i = 0; i < 460; i++) {
      const x = random() * 512, y = random() * 512, w = 14 + random() * 60
      c.strokeStyle = `rgba(170,225,225,${0.08 + random() * 0.34})`; c.lineWidth = 1 + random() * 1.6
      for (const dx of [-512, 0, 512]) for (const dy of [-512, 0, 512]) { c.beginPath(); c.ellipse(x + dx, y + dy, w, w * 0.16, 0, Math.PI * 1.05, Math.PI * 1.95); c.stroke() }
    }
    this.waterTexture.update()
    this.waterTexture.wrapU = this.waterTexture.wrapV = Texture.WRAP_ADDRESSMODE
    this.waterTexture.uScale = this.waterTexture.vScale = 11
    this.water = MeshBuilder.CreateDisc('hero-night-water', { radius: 30, tessellation: 40, sideOrientation: Mesh.DOUBLESIDE }, scene)
    this.water.rotation.x = Math.PI / 2
    this.water.parent = this.root
    this.water.layerMask = NIGHT_LAYER
    this.water.isPickable = false
    const surface = this.unlit('water')
    surface.emissiveTexture = this.waterTexture
    surface.emissiveColor = new Color3(0.02, 0.05, 0.055)
    surface.alpha = 0.9
    this.water.material = surface
    // Under it: green, close and dim.
    this.deep = MeshBuilder.CreateSphere('hero-night-deep', { diameter: 5, segments: 10, sideOrientation: Mesh.BACKSIDE }, scene)
    this.deep.parent = this.root
    this.deep.layerMask = NIGHT_LAYER
    this.deep.isPickable = false
    this.deepTone = this.unlit('deep')
    this.deepTone.emissiveColor.copyFromFloats(0.02, 0.2, 0.2)
    this.deepTone.alpha = 0.42
    this.deep.material = this.deepTone
    this.deep.setEnabled(false)
    this.rain.setEnabled(false)
    this.water.setEnabled(false)
  }

  private unlit(name: string) {
    const m = new StandardMaterial('hero-night-' + name, this.scene)
    m.disableLighting = true
    m.diffuseColor = Color3.Black()
    m.specularColor = Color3.Black()
    m.emissiveColor = Color3.White()
    m.backFaceCulling = false
    m.fogEnabled = false
    this.owned.push(m)
    return m
  }

  /** Builds everything a little at a time, so no frame is ever long. */
  *prepare(): Generator<number> {
    for (const [i, kind] of (['flame', 'blast'] as const).entries()) {
      const work = fireSheet(kind)
      let step = work.next()
      while (!step.done) { yield (i + step.value) * 0.25; step = work.next() }
      const sheet = step.value, texture = painted(sheet, this.scene, 'hero-night-' + kind, kind === 'flame' ? 0.5 : 0.9)
      this.owned.push(texture)
      if (kind === 'flame') this.flame = { sheet, texture }
      else this.blastSheet = { sheet, texture }
      yield (i + 1) * 0.25
    }
    this.blasts = this.sprites('blasts', this.blastSheet!, BLASTS * 3)
    for (let i = 0; i < BLASTS * 3; i++) {
      const sprite = new Sprite('blast', this.blasts)
      sprite.isVisible = false
      this.puffs.push({ sprite, age: 9, faint: 1 })
    }
    for (const [i, building] of [this.jungle(), this.marsh(), this.village(), this.perimeter(), this.anyHall()].entries()) for (const _ of building) yield 0.5 + i * 0.1
  }

  private *anyHall(): Generator<void> {
    const until = performance.now() + HALL_PATIENCE
    while (this.fetching && performance.now() < until) yield
    const { arrived } = this
    this.arrived = null
    yield* arrived ? this.carnegie(arrived) : this.hallInCode()
  }

  private sprites(name: string, { sheet, texture }: { sheet: FireSheet; texture: Texture }, capacity: number, glowing = false) {
    const manager = new SpriteManager('hero-night-' + name, '', capacity, { width: sheet.width / sheet.columns, height: sheet.height / sheet.rows }, this.scene, 0.02)
    manager.texture = texture
    manager.layerMask = NIGHT_LAYER
    manager.fogEnabled = false
    manager.isPickable = false
    manager.disableDepthWrite = true
    this.owned.push(manager)
    if (glowing) manager.blendMode = Constants.ALPHA_ADD
    return manager
  }
  private place(id: SetId, body: Sculpture, look: NamPlace, sky: (c: Ctx, w: number, h: number) => void, flames: readonly (readonly [number, number, number, number])[] = []) {
    const root = new TransformNode('hero-night-' + id, this.scene)
    root.parent = this.root
    const tone = this.unlit(id)
    const mesh = body.mesh('hero-night-' + id, this.scene, root)
    mesh.material = tone
    const texture = new DynamicTexture('hero-night-sky-' + id, { width: 2048, height: 768 }, this.scene, true)
    sky(texture.getContext() as Ctx, 2048, 768)
    texture.update()
    this.owned.push(texture)
    const drum = MeshBuilder.CreateCylinder('hero-night-sky-' + id, { diameter: 90, height: 60, tessellation: 40, cap: Mesh.NO_CAP, sideOrientation: Mesh.BACKSIDE }, this.scene)
    drum.position.y = 20
    drum.parent = root
    drum.isPickable = false
    drum.layerMask = NIGHT_LAYER
    const paint = this.unlit('sky-' + id)
    paint.emissiveTexture = texture
    paint.emissiveColor = Color3.Black()
    drum.material = paint
    const fires: Flame[] = []
    if (flames.length) {
      const manager = this.sprites('fire-' + id, this.flame!, flames.length * 2, true)
      const random = dice(77)
      // Each fire is two flames, one behind the other, so it has a heart and an edge.
      for (const [x0, y, z0, size0] of flames) for (const back of [0, 1]) {
        const x = x0 * (1 + back * 0.05) + back * (random() - 0.5) * size0 * 0.7, z = z0 * (1 + back * 0.05), size = size0 * (back ? 1.25 : 1.05)
        const sprite = new Sprite('flame', manager)
        sprite.width = size * (0.95 + random() * 0.25); sprite.height = size * 1.45
        sprite.invertU = random() > 0.5
        const { frames } = this.flame!.sheet
        const from = Math.floor(random() * frames)
        sprite.playAnimation(0, frames - 1, true, 42 + random() * 14)
        sprite.cellIndex = from
        sprite.isVisible = false
        fires.push({ sprite, home: [x, y + size * 0.56, z] })
      }
    }
    if (flames.length) {
      const glow = this.glows(flames)
      glow.parent = root
    }
    root.setEnabled(false)
    this.places.set(id, { root, tone, sky: paint, flames: fires, look: LOOKS[look] ?? LOOKS.hall })
    return root
  }

  /** Hot air and haze around the fires: soft lights that always face the player. */
  private halo: DynamicTexture | null = null
  private glows(at: readonly (readonly [number, number, number, number])[]): Mesh {
    if (!this.halo) {
      this.halo = new DynamicTexture('hero-night-halo', 128, this.scene, true)
      const c = this.halo.getContext() as Ctx, g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
      g.addColorStop(0, 'rgba(255,190,110,0.85)'); g.addColorStop(0.3, 'rgba(255,120,40,0.3)'); g.addColorStop(1, 'rgba(255,70,10,0)')
      c.clearRect(0, 0, 128, 128); c.fillStyle = g; c.fillRect(0, 0, 128, 128)
      this.halo.hasAlpha = true
      this.halo.update()
      this.owned.push(this.halo)
    }
    const data = new VertexData()
    const positions: number[] = [], uvs: number[] = [], indices: number[] = []
    for (const [x, y, z, size] of at) {
      const d = Math.hypot(x, z) || 1, rx = z / d * size * 1.7, rz = -x / d * size * 1.7, n = positions.length / 3, high = size * 1.7, my = y + size * 0.5
      for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) { positions.push(x + rx * (u * 2 - 1), my + high * (v * 2 - 1), z + rz * (u * 2 - 1)); uvs.push(u, v) }
      indices.push(n, n + 1, n + 2, n, n + 2, n + 3)
    }
    data.positions = positions; data.uvs = uvs; data.indices = indices
    const mesh = new Mesh('hero-night-glow', this.scene)
    data.applyToMesh(mesh)
    mesh.isPickable = false
    mesh.layerMask = NIGHT_LAYER
    const m = this.unlit('glow')
    m.emissiveColor = Color3.Black()
    m.emissiveTexture = this.halo
    m.opacityTexture = this.halo
    m.alphaMode = Constants.ALPHA_ADD
    mesh.material = m
    this.glowMeshes.push(mesh)
    return mesh
  }
  private readonly glowMeshes: Mesh[] = []

  // ---- The five places ----
  private floor(body: Sculpture, color: Vec3, random: () => number, radius = 24, path = false) {
    const rings = 30, sides = 72
    const at = (i: number, k: number): Vec3 => {
      const r = radius * (i / rings) ** 1.7, a = k / sides * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r
      return [x, r < 1.4 ? 0 : 0.09 * Math.sin(x * 1.3) * Math.cos(z * 1.1) + 0.02 * Math.sin(x * 5 + z * 4), z]
    }
    const tones = Array.from({ length: (rings + 1) * sides }, () => 0.55 + random() * 0.9)
    for (let i = 0; i < rings; i++) for (let k = 0; k < sides; k++) {
      const a = at(i, k), b = at(i + 1, k), c = at(i + 1, k + 1), d = at(i, k + 1)
      const worn = path ? 0.65 + 0.6 * Math.exp(-(((a[0] + b[0]) / 2) ** 2) * 0.22) : 1
      const tone = (row: number, column: number) => tones[row * sides + column % sides]! * worn
      this.floorQuad(body, [a, d, c, b], color, [tone(i, k), tone(i, k + 1), tone(i + 1, k + 1), tone(i + 1, k)])
    }
  }
  private floorQuad(body: Sculpture, [a, b, c, d]: [Vec3, Vec3, Vec3, Vec3], color: Vec3, shade: [number, number, number, number]) {
    const ids = [a, b, c, d].map((p, i) => body.vertex(p, [0, 1, 0], color, shade[i]))
    body.indices.push(ids[0]!, ids[1]!, ids[2]!, ids[0]!, ids[2]!, ids[3]!)
  }
  /** Scatters around the player and never in reach, or straight ahead of the notes. */
  private around(random: () => number, count: number, near: number, far: number, plant: (at: Turn) => void, clear = 0.9) {
    for (let i = 0, tries = 0; i < count && tries < count * 20; tries++) {
      const a = random() * Math.PI * 2, r = near + (far - near) * random() ** 0.8, x = Math.sin(a) * r, z = Math.cos(a) * r
      if (z > 0 && Math.abs(x) < clear + z * 0.05) continue
      plant({ at: [x, 0, z], size: 0.8 + random() * 0.5, yaw: random() * 6.28 })
      i++
    }
  }
  private *jungle(): Generator<void> {
    const random = dice(11)
    const body = new Sculpture({ key: [1.25, 1.05, 0.9], from: unit([0.35, 0.55, 0.75]), sky: [0.28, 0.32, 0.36], fog: [0.1, 0.075, 0.06], thick: 0.05 })
    this.floor(body, [0.32, 0.24, 0.16], random)
    yield
    this.around(random, 40, 4.4, 20, at => body.palm(random, at), 1.8)
    this.around(random, 62, 2.4, 15, at => body.banana(random, { ...at, size: at.size! * 0.95 }), 1.5)
    yield
    this.around(random, 460, 1.7, 16, at => body.tuft(random, at), 0.8)
    body.stand({ at: [1.5, 0, 3.4], yaw: 0.35 })
    this.place('jungle', body, 'quiet', wood('#130d10', '#5b2413', '#070505', 21, 0.6), [[-6, 0, 11, 2.4], [7.5, 0, 12, 3], [-9, 0, 5, 2.2], [3.4, 0, 15, 2.6], [10, 0, 2, 2]])
  }
  private *marsh(): Generator<void> {
    const random = dice(23)
    const body = new Sculpture({ key: [1.1, 1.2, 1.2], from: unit([0.1, 0.5, 0.85]), sky: [0.24, 0.32, 0.36], fog: [0.07, 0.11, 0.12], thick: 0.055 })
    this.floor(body, [0.14, 0.17, 0.12], random)
    yield
    this.around(random, 300, 1.8, 15, at => body.tuft(random, { ...at, size: at.size! * 2.3 }, [0.42, 0.5, 0.26], 12), 1.3)
    this.around(random, 34, 7, 20, at => body.palm(random, at), 2.5)
    yield
    this.around(random, 9, 5, 11, at => body.banana(random, { ...at, size: 1.5 }), 2.6)
    // The good seats.
    for (const [x, z, yaw] of [[-2.1, 4.6, 2.9], [2.5, 6, 3.4], [-0.8, 8.6, 3]] as const) body.seat({ at: [x, 0.62, z], yaw, size: 1.25 })
    body.stand({ at: [1.35, 0.35, 3.2], yaw: 0.35 })
    this.place('marsh', body, 'marsh', wood('#0a1519', '#4f7274', '#04090b', 31, 0.35, true))
  }
  private *village(): Generator<void> {
    const random = dice(41)
    const body = new Sculpture({ key: [1.25, 0.95, 0.7], from: unit([-0.2, 0.45, 0.4]), sky: [0.4, 0.3, 0.26], fog: [0.42, 0.13, 0.04], thick: 0.04 })
    this.floor(body, [0.42, 0.27, 0.17], random, 24, true)
    yield
    const huts = [[-5.2, 6.4, 0.7, 1.05], [5.4, 7.4, -0.65, 1.1], [-7.4, 0.4, 1.5, 1], [7.2, -0.6, -1.6, 1.05], [-4.2, 14, 0.35, 1.1], [4.8, 15, -0.3, 1.1], [-3.6, -7, 2.7, 1], [4.4, -7.4, 3.5, 1]] as const
    for (const [x, z, yaw, size] of huts) body.hut(random, { at: [x, 0, z], yaw, size })
    yield
    this.around(random, 34, 10, 21, at => body.palm(random, at), 2)
    yield
    this.around(random, 240, 2.6, 17, at => body.tuft(random, { ...at, size: at.size! * 0.55 }), 1.3)
    this.around(random, 14, 6, 14, at => body.banana(random, at), 3)
    yield
    for (const [x, z, s] of [[-2.7, 3.4, 0.3], [-3.1, 3.7, 0.22], [3, 4.4, 0.28], [2.4, -2.6, 0.3]] as const) { body.ball([s, s * 1.15, s], [x, s, z], [0.5, 0.26, 0.15]); body.limb([[x, s * 2, z], [x, s * 2.3, z]], () => s * 0.5, [0.5, 0.26, 0.15], 9) }
    body.stand({ at: [1.35, 0, 3], yaw: 0.35 })
    this.place('village', body, 'village', wood('#3a0d08', '#e2591a', '#170605', 51, 0.9), huts.flatMap(([x, z, , s]) => [[x - 0.9, 2.3 * s, z - 0.3, 2.9], [x + 0.8, 2.6 * s, z, 3.4], [x + 0.1, 0.5, z - 1.7 * Math.sign(z || 1), 1.5]] as [number, number, number, number][]))
  }
  private *perimeter(): Generator<void> {
    const random = dice(61)
    const body = new Sculpture({ key: [1, 1.05, 0.85], from: unit([0.1, 0.75, 0.3]), sky: [0.24, 0.3, 0.27], fog: [0.02, 0.035, 0.03], thick: 0.075 })
    this.floor(body, [0.3, 0.25, 0.17], random)
    yield
    // A wall of sandbags, chest high and open enough to see over.
    for (let row = 0; row < 5; row++) for (let i = -9; i <= 9; i++) {
      const a = (i + (row % 2) * 0.5) * 0.235
      body.ball([0.27, 0.105, 0.19], [Math.sin(a) * 2.2, 0.1 + row * 0.17, Math.cos(a) * 2.2 - 0.55], [0.66, 0.47, 0.3], a + (random() - 0.5) * 0.12, 9, 5)
    }
    this.around(random, 40, 8, 20, at => body.palm(random, at), 1)
    yield
    this.around(random, 340, 3.4, 16, at => body.tuft(random, { ...at, size: at.size! * 1.3 }), 0)
    this.around(random, 34, 6, 15, at => body.banana(random, at), 0.4)
    yield
    body.stand({ at: [-1.35, 0, 1], yaw: -0.7 })
    this.place('perimeter', body, 'dark', wood('#04080a', '#16302a', '#020404', 71, 0.2))
  }
  /** Carnegie Hall from its files, with the fires and the green things that come into it for the last act. */
  private *carnegie(files: HallFiles): Generator<void> {
    const random = dice(81)
    const hall = new BuiltHall(files, this.scene, this.root, NIGHT_LAYER)
    yield* hall.build()
    const spots = files.layout.tiers.flatMap((tier, k) => tier.filter((_, i) => (i + k) % 3 === 1).map(([x, y, z]) => [x * 1.04, y + 0.8, -z + 0.3, 2.9] as [number, number, number, number]))
    for (let i = 0; i < 6; i++) spots.push([(i % 2 ? 1 : -1) * (2.6 + random() * 5), -1.7, 15.5 + random() * 13, 2.2 + random()])
    const none = new Sculpture({ key: [0, 0, 0], from: [0, 1, 0], sky: [0, 0, 0], fog: [0, 0, 0], thick: 0 })
    none.triangle([0, -9, 0], [0, -9, 0], [0, -9, 0], [0, 0, 0])
    const root = this.place('hall', none, 'hall', (c, w, h) => { c.fillStyle = '#050202'; c.fillRect(0, 0, w, h) }, spots)
    hall.root.parent = root
    yield
    const grown = new Sculpture({ key: [1.2, 0.85, 0.55], from: unit([0.1, 0.5, -0.7]), sky: [0.34, 0.3, 0.24], fog: [0.09, 0.03, 0.02], thick: 0.014 })
    for (const [x, z] of [[-4.6, 17], [5, 17.6], [-6.2, 21], [6.4, 22], [-3.4, 26], [3.6, 27]] as const) grown.palm(random, { at: [x, -1.9, z], size: 1.15 })
    for (const [x, z] of [[-2.6, 16], [2.9, 16.4], [-1.7, 19], [1.9, 20], [4.8, 19.4], [-4.8, 19.8]] as const) grown.banana(random, { at: [x, -1.8, z], size: 1.1 })
    for (let i = 0; i < 40; i++) grown.tuft(random, { at: [(random() - 0.5) * 15, -1.7, 14.5 + random() * 12], size: 1 })
    const jungle = grown.mesh('hero-night-grown', this.scene, root)
    jungle.material = this.places.get('hall')!.tone
    this.wild.push(jungle)
    this.hall = hall
  }
  /** What the show has told the hall to do; a glimpse of it is of the hall as it was. */
  stage(cues: HallCues, place: NamPlace) { this.cues = place === this.seen ? cues : {} }
  /** Whether the hall has lamps of its own to light. */
  get furnished() { return !!this.hall }

  private *hallInCode(): Generator<void> {
    const random = dice(81)
    const body = new Sculpture({ key: [1.1, 0.95, 0.72], from: unit([0.1, 0.62, -0.75]), sky: [0.36, 0.27, 0.22], fog: [0.09, 0.03, 0.02], thick: 0.014 })
    const gold: Vec3 = [1, 0.72, 0.3], cream: Vec3 = [0.93, 0.8, 0.58], red: Vec3 = [0.42, 0.05, 0.06], wood_: Vec3 = [0.62, 0.38, 0.19]
    for (let i = -14; i < 14; i++) for (let k = 0; k < 5; k++) { const x = i * 0.3, z = -4 + k * 1.25, tone = 0.7 + random() * 0.4; this.floorQuad(body, [[x, 0, z], [x + 0.295, 0, z], [x + 0.295, 0, z + 1.24], [x, 0, z + 1.24]], wood_, [tone, tone, tone * 0.95, tone * 0.95]) }
    body.box([9, 1, 0.12], [0, -0.52, 2.3], gold)
    // Dark boards under the planks and out to the walls, and the house curtain behind him.
    const dark: Vec3 = [0.16, 0.08, 0.05]
    this.floorQuad(body, [[-16, -0.012, -6], [16, -0.012, -6], [16, -0.012, 2.24], [-16, -0.012, 2.24]], dark, [0.6, 0.6, 0.8, 0.8])
    this.floorQuad(body, [[-40, -1.3, -40], [40, -1.3, -40], [40, -1.3, 40], [-40, -1.3, 40]], dark, [0.3, 0.3, 0.3, 0.3])
    const drape = (t: number, y: number): Vec3 => { const a = -2.1 + 4.2 * t, fold = 0.16 * Math.sin(t * 150); return [Math.sin(a) * (7.4 + fold), y, 1.6 - Math.cos(a) * (6 + fold)] }
    for (let i = 0; i < 150; i++) { const p = i / 150, q = (i + 1) / 150, tone = 0.62 + 0.42 * Math.cos(p * 150), next = 0.62 + 0.42 * Math.cos(q * 150); body.quad(drape(q, 0), drape(p, 0), drape(p, 9), drape(q, 9), [0.62, 0.05, 0.07], [next, tone, tone * 0.25, next * 0.25]) }
    // Four horseshoe tiers, each a gilded front with a dark box behind it.
    const curve = (a: number, r: number): [number, number] => [Math.sin(a) * r * 0.82, 7 + Math.cos(a) * r]
    const sides = 112
    for (let tier = 0; tier < 4; tier++) {
      const y = 1.7 + tier * 2.3, r = 11.5 + tier * 0.7
      for (let i = 0; i < sides; i++) {
        const a0 = -2.3 + 4.6 * i / sides, a1 = -2.3 + 4.6 * (i + 1) / sides
        const p = (a: number, h: number, out: number): Vec3 => { const [x, z] = curve(a, r + out); return [x, y + h, z] }
        const profile: [number, number, Vec3, number][] = [[0, 0.1, gold, 0.8], [0.12, 0, gold, 1], [0.2, 0.03, cream, 0.7], [0.62, -0.06, cream, 1], [0.7, -0.09, gold, 1.05], [0.82, -0.05, gold, 0.9], [0.84, 0.35, red, 0.6]]
        for (let k = 0; k < profile.length - 1; k++) {
          const [h0, o0, color, s0] = profile[k]!, [h1, o1, , s1] = profile[k + 1]!
          const swag = color === cream ? 0.62 + 0.5 * Math.abs(Math.sin(i * Math.PI / 7)) : 1
          body.quad(p(a1, h0, o0), p(a0, h0, o0), p(a0, h1, o1), p(a1, h1, o1), color, [s0 * swag, s0 * swag, s1 * swag, s1 * swag])
        }
        body.quad(p(a1, 0.6, 2.4), p(a0, 0.6, 2.4), p(a0, 2.3, 2.6), p(a1, 2.3, 2.6), red, [0.45, 0.45, 0.16, 0.16])
        body.quad(p(a1, 0, 0.1), p(a0, 0, 0.1), p(a0, -0.1, 2.6), p(a1, -0.1, 2.6), red, [0.4, 0.4, 0.1, 0.1])
      }
    }
    yield
    // The stalls, row on row, and nobody the player can see in them.
    for (let row = 0; row < 13; row++) for (let i = -10; i <= 10; i++) {
      if (i === 0) continue
      const a = i * 0.105 * (1 - row * 0.022), r = 5 + row * 1.02, x = Math.sin(a) * r * 1.15, z = 0.2 + Math.cos(a) * r
      body.seat({ at: [x, -1.1 + row * 0.09, z], yaw: a * 0.8, size: 1.1 })
    }
    this.floorQuad(body, [[-11, -1.12, 2.4], [11, -1.12, 2.4], [11, 0.1, 19], [-11, 0.1, 19]], red, [0.5, 0.5, 0.3, 0.3])
    yield
    // A shallow dome, with rings of light.
    for (let i = 0; i < 40; i++) for (let k = 0; k < 6; k++) {
      const p = (a: number, t: number): Vec3 => { const r = 15 * Math.cos(t), [x, z] = [Math.sin(a) * r * 0.86, 7 + Math.cos(a) * r]; return [x, 10.6 + 4.4 * Math.sin(t), z] }
      const a0 = i / 40 * Math.PI * 2, a1 = (i + 1) / 40 * Math.PI * 2, t0 = k / 6 * 1.5, t1 = (k + 1) / 6 * 1.5
      body.quad(p(a0, t0), p(a1, t0), p(a1, t1), p(a0, t1), cream, i % 5 === 0 ? [0.9, 0.9, 0.8, 0.8] : [0.62 - k * 0.04, 0.62 - k * 0.04, 0.58 - k * 0.04, 0.58 - k * 0.04])
    }
    body.stand({ at: [-0.95, 0, 1.25], yaw: -0.5 })
    const root = this.place('hall', body, 'hall', (c, w, h) => { c.fillStyle = '#120607'; c.fillRect(0, 0, w, h) }, [
      ...[-1.5, -1.1, -0.72, -0.3, 0.1, 0.46, 0.86, 1.24, 1.6].flatMap((a, i) => { const [x, z] = curve(a, 11.4 + (i % 3) * 0.7); return [[x, 2.4 + (i % 3) * 2.3, z, 2.2]] as [number, number, number, number][] }),
      [-3.4, -0.9, 5.4, 1.8], [3.9, -0.8, 7, 2.1], [-1.9, -0.4, 10.5, 1.9], [2.6, -0.3, 12.5, 2.2],
    ])
    yield
    const lamps = new Sculpture({ key: [0, 0, 0], from: [0, 1, 0], sky: [1.4, 1.4, 1.4], fog: [0, 0, 0], thick: 0 })
    for (let tier = 0; tier < 4; tier++) for (let i = 0; i <= 26; i++) { const [x, z] = curve(-2.3 + 4.6 * i / 26, 11.28 + tier * 0.7); lamps.ball([0.07, 0.09, 0.07], [x, 2.6 + tier * 2.3, z], [1, 0.86, 0.55], 0, 6, 4) }
    for (const r of [4, 8]) for (let i = 0; i < r * 4; i++) { const a = i / (r * 4) * Math.PI * 2; lamps.ball([0.08, 0.08, 0.08], [Math.sin(a) * r * 0.86, 14.6 - r * 0.16, 7 + Math.cos(a) * r], [1, 0.9, 0.66], 0, 6, 4) }
    for (let i = -6; i <= 6; i++) lamps.ball([0.06, 0.07, 0.06], [i * 0.6, 0.05, 2.24], [1, 0.82, 0.5], 0, 6, 4)
    const bulbs = lamps.mesh('hero-night-lamps', this.scene, root)
    bulbs.material = this.bulbs = this.unlit('lamps')
    yield
    // For the last act the jungle has come in and sat down.
    const grown = new Sculpture({ key: [1.2, 0.85, 0.55], from: unit([0.1, 0.5, -0.7]), sky: [0.34, 0.3, 0.24], fog: [0.09, 0.03, 0.02], thick: 0.014 })
    for (const [x, z] of [[-4.6, 4.6], [5, 5.2], [-6.6, 9], [6.9, 10], [-3.7, 13], [3.9, 14.4], [-7.6, 2.4], [7.6, 2.6]] as const) grown.palm(random, { at: [x, -1.1, z], size: 1.15 })
    for (const [x, z] of [[-2.6, 4.2], [2.9, 4.6], [-1.7, 7.4], [1.9, 8.6], [4.4, 7], [-4.6, 7.2]] as const) grown.banana(random, { at: [x, -1.1, z], size: 1.1 })
    for (let i = 0; i < 34; i++) grown.tuft(random, { at: [(random() - 0.5) * 12, -1.05, 3.4 + random() * 8], size: 0.9 })
    const jungle = grown.mesh('hero-night-grown', this.scene, root)
    jungle.material = this.places.get('hall')!.tone
    this.wild.push(jungle)
  }

  // ---- The night ----
  get building() { return this.places.size < 5 }
  show(place: NamPlace) {
    if (this.seen === place) return
    this.seen = place
    const id = setFor(place)
    this.flash = 0
    this.cues = {}
    for (const [key, one] of this.places) {
      one.root.setEnabled(key === id)
      for (const { sprite, home } of one.flames) {
        sprite.isVisible = key === id && burning(place)
      }
      if (key === id) one.look = LOOKS[place] ?? LOOKS.hall
    }
    for (const mesh of this.wild) mesh.setEnabled(place === 'finale')
    for (const mesh of this.glowMeshes) mesh.isVisible = burning(place)
    this.rain.setEnabled(place === 'marsh' || place === 'dark' || place === 'treeline')
    this.water.setEnabled(place === 'marsh')
    this.water.position.y = waterLevel(this.standing)
  }
  /** Sprites live in the room's own space, so they are put in place whenever the night is. */
  settle() {
    const matrix = this.root.computeWorldMatrix(true)
    for (const { flames } of this.places.values()) for (const { sprite, home } of flames) Vector3.TransformCoordinatesFromFloatsToRef(...home, matrix, sprite.position)
  }
  /** Something lands, far enough off. Its sound is the show's. A `glow` has no hard light in it. */
  blast(side: number, near: number, glow = false) {
    if (!this.blasts || !this.seen) return
    const inside = setFor(this.seen) === 'hall', away = inside ? (this.hall ? 25 - near * 8 : 15 - near * 4) : 21 - near * 9
    const x = side * (inside ? 7.5 : 8.5), y = inside ? 3.4 + near * 2.6 : 0.2, size = (inside ? 4 : 5) + near * 4.5
    for (let i = 0; i < 3; i++) {
      const puff = this.puffs[this.nextPuff++ % this.puffs.length]!
      Vector3.TransformCoordinatesFromFloatsToRef(x + (i ? (i - 1.5) * size * 0.5 : 0), y + size * (i ? 0.3 : 0.46), away + i * 0.3, this.root.getWorldMatrix(), puff.sprite.position)
      puff.sprite.width = puff.sprite.height = size * (i ? 0.7 : 1)
      puff.sprite.invertU = i % 2 === 1
      puff.age = -i * 0.06
      puff.faint = glow ? 0.45 : 1
    }
    this.flash = Math.max(this.flash, (0.35 + near * 0.8) * (glow ? 0.2 : 1))
  }
  /** Muzzle light: his own, at nobody. */
  spark(strength: number) { this.flash = Math.max(this.flash, strength) }

  update(delta: number, clock: number, frame: { energy: number; dim: number; under: boolean; sweep: number; soft: boolean; breath: number }) {
    const place = this.seen && this.places.get(setFor(this.seen))
    if (!place) return
    this.flash *= Math.exp(-delta * 2.8)
    const { base, fire, sky } = place.look
    const flick = 1 + 0.05 * Math.sin(clock * 13) * Math.sin(clock * 7.3)
    const lit = this.flash * (frame.soft ? 0.35 : 1) + frame.sweep * 0.5
    const plain = this.hall ? 1 : plainLight(this.seen!, this.cues)
    const calm = 0.78 + 0.3 * frame.energy + frame.breath * 0.12
    this.tone.copyFromFloats(...([0, 1, 2].map(i => (base[i]! * calm * flick + fire[i]! * lit) * frame.dim * plain) as Vec3))
    place.tone.emissiveColor.copyFrom(this.tone)
    let burn = 1
    if (this.hall && setFor(this.seen!) === 'hall') {
      const at = (HALL_PLACES.includes(this.seen!) ? this.seen! : 'hall') as HallPlace, state = hallState(at, this.cues)
      this.hall.update(at, state, { energy: frame.energy, flash: lit, flick, dim: frame.dim })
      burn = at === 'finale' ? state.fire : 0
    }
    this.bulbs?.emissiveColor.copyFromFloats(frame.dim * plain, frame.dim * plain, frame.dim * plain)
    ;(place.sky.emissiveTexture as Texture).level = sky * (0.75 + 0.35 * frame.energy + lit * 0.7) * frame.dim
    for (const mesh of this.glowMeshes) if (mesh.isVisible) mesh.visibility = (0.55 + 0.25 * frame.energy + lit * 0.3) * flick * frame.dim * burn
    for (const { sprite } of place.flames) sprite.color.a = frame.dim * burn
    const { sheet } = this.blastSheet!
    for (const puff of this.puffs) {
      puff.age += delta
      const t = puff.age / 1.9
      puff.sprite.isVisible = t >= 0 && t < 1
      if (!puff.sprite.isVisible) continue
      puff.sprite.cellIndex = Math.min(sheet.frames - 1, Math.floor(t ** 0.8 * sheet.frames))
      puff.sprite.color.a = Math.min(1, (1 - t) * 2.5) * puff.faint * frame.dim * (frame.soft ? 0.7 : 1)
    }
    if (this.rain.isEnabled(false)) this.rain.position.y = -((clock * 8.5) % 7)
    if (this.water.isEnabled(false)) {
      this.waterTexture.uOffset = clock * 0.012
      this.waterTexture.vOffset = clock * 0.02
      this.waterTexture.level = (frame.under ? 3.2 : 1.05 + frame.sweep * 1.5 + lit) * frame.dim
      this.water.material!.alpha = frame.under ? 0.62 : 0.93
    }
    if (this.deep.isEnabled(false) !== frame.under) this.deep.setEnabled(frame.under)
  }
  /** Water closes around wherever the head is. */
  deepAt(x: number, y: number, z: number) { this.deep.position.copyFromFloats(x, y, z) }

  dispose() {
    for (const one of this.owned) one.dispose()
    this.waterTexture.dispose()
    this.hall?.dispose()
    this.root.dispose(false, false)
  }
}

/** A sky with a treeline cut out of it, all the way round. */
function wood(top: string, low: string, trees: string, seed: number, glow: number, moon = false) {
  return (c: Ctx, w: number, h: number) => {
    const random = dice(seed), horizon = h * 0.84
    const g = c.createLinearGradient(0, 0, 0, horizon)
    g.addColorStop(0, top); g.addColorStop(0.45, top); g.addColorStop(1, low)
    c.fillStyle = g; c.fillRect(0, 0, w, h)
    if (moon) { const m = c.createRadialGradient(w * 0.25, h * 0.5, 4, w * 0.25, h * 0.5, 190); m.addColorStop(0, 'rgba(235,250,245,1)'); m.addColorStop(0.1, 'rgba(180,215,212,0.5)'); m.addColorStop(1, 'rgba(120,170,170,0)'); c.fillStyle = m; c.fillRect(0, 0, w, h) }
    for (let i = 0; i < 70; i++) {
      const x = random() * w, y = h * (0.2 + random() * 0.55), r = 60 + random() * 170
      const s = c.createRadialGradient(x, y, 0, x, y, r)
      s.addColorStop(0, `rgba(${random() > glow ? '0,0,0' : '255,120,40'},${0.05 + random() * 0.07})`); s.addColorStop(1, 'rgba(0,0,0,0)')
      c.fillStyle = s; c.fillRect(x - r, y - r, r * 2, r * 2)
    }
    for (const [lift, tone] of [[0.12, 0.55], [0.05, 1]] as const) {
      c.globalAlpha = tone
      c.fillStyle = trees
      c.beginPath(); c.moveTo(0, h)
      for (let x = 0; x <= w; x += 6) c.lineTo(x, horizon - h * lift * (0.6 + 0.5 * Math.sin(x * Math.PI * 2 / w * 9) * Math.sin(x * Math.PI * 2 / w * 23)) - random() * 14)
      c.lineTo(w, h); c.fill()
      c.strokeStyle = trees
      for (let i = 0; i < 34; i++) {
        const x = random() * w, y = horizon - h * (lift + 0.06 + random() * 0.12)
        c.lineWidth = 4; c.beginPath(); c.moveTo(x, horizon); c.quadraticCurveTo(x + 6, (horizon + y) / 2, x + 3, y); c.stroke()
        c.lineWidth = 3
        for (let f = 0; f < 11; f++) { const a = f / 11 * Math.PI * 2; c.beginPath(); c.moveTo(x + 3, y); c.quadraticCurveTo(x + 3 + Math.cos(a) * 20, y + Math.sin(a) * 10 - 10, x + 3 + Math.cos(a) * 34, y + Math.sin(a) * 16 + 9); c.stroke() }
      }
      c.globalAlpha = 1
    }
  }
}
