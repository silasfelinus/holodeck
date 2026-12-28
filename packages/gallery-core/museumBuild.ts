// The Infinite Museum's architecture as plain triangles (t-032): white halls
// with a lattice column, a ramp winding round it, stairs, balconies and glass
// roofs, and the rooms between them. Everything is drawn unlit with its shade
// baked into the vertex colours, one mesh a material, so a hall costs a
// headset five draw calls and no lights. Pure and deterministic; positions
// are relative to the place's centre.
import { COLUMN, DOOR, HALL_HALF, HALL_PIER, HALL_STATUES, HALL_TREE, PALETTES, RAMP, ROOM, SLAB, STAIRS, STOREY, VOID_HALF, WALL, museumHash, museumRandom, roomBenches, roomPartitions } from './museum.ts'
import type { Door, Hall, MuseumPlan, Place, Room, Vec3 } from './museum.ts'
import { stretches } from './museumHang.ts'
import { Shape as Sheet, bench, daylight, hoopSculpture, mix, pier, planter, rgb, ringPendant, ringSeat, spot, stripLight, tint as toned, twistSculpture } from './kit.ts'
import type { KitMesh, Rgb } from './kit.ts'
import { SCULPTURES, anyModels, model, standModel } from './models.ts'

export type MuseumMesh = KitMesh
/**
 * solid: walls, stairs, ramp and column. floor: what the Floor switch turns to
 * clear glass. glass: balustrades. mural: painted walls, sharing one picture of
 * MURALS rows. steps: the slopes a teleport may land on, never drawn. pieces:
 * the tree and the sculptures once any of them is a generated model, apart from
 * solid so that a pointer is never tried against their many small triangles.
 */
export type MuseumGeometry = Record<'solid' | 'floor' | 'glass' | 'mural' | 'steps' | 'pieces', MuseumMesh>
/** Paintings stacked in the shared mural picture. */
export const MURALS = 4
const WHITE = rgb('#f6f3ee'), PLASTER = rgb('#ebe6df'), LIGHT: Rgb = [1, 0.99, 0.95], WOOD = rgb('#c79a68'), DARK = rgb('#3a3b45'), METAL = rgb('#8b8f9b'), LEAF = rgb('#6aa05a'), BARK = rgb('#7a5a42')
const shade = daylight

/** Radius of the lattice column at a height: slim beside the ramp, spreading into the roof. */
export function columnRadius(y: number, top: number) { return 0.85 + 6.7 * Math.max(0, Math.min(1, y / top)) ** 7 + 0.4 * Math.max(0, 1 - y / 1.6) ** 2 }

/** A glass balustrade along a line, with its rail and posts. `y` is the floor at either end. */
function balustrade(solid: Sheet, glass: Sheet, from: Vec3, to: Vec3, tint: Rgb) {
  const dx = to[0] - from[0], dz = to[2] - from[2], long = Math.hypot(dx, dz)
  if (long < 0.05) return
  const n: Vec3 = [-dz / long, 0, dx / long], up = (p: Vec3, h: number, off = 0): Vec3 => [p[0] + n[0] * off, p[1] + h, p[2] + n[2] * off]
  glass.quad([up(from, 0.06), up(to, 0.06), up(to, 1), up(from, 1)], n, tint, 0.2, undefined, true)
  const rail = mix(DARK, WHITE, 0.72), side = rail.map(c => c * 0.8) as Rgb
  solid.quad([up(from, 1.06, -0.035), up(to, 1.06, -0.035), up(to, 1.06, 0.035), up(from, 1.06, 0.035)], [0, 1, 0], rail)
  for (const w of [-1, 1]) solid.quad([up(from, 0.99, w * 0.035), up(to, 0.99, w * 0.035), up(to, 1.06, w * 0.035), up(from, 1.06, w * 0.035)], [n[0] * w, 0, n[2] * w], side)
}

function doorway(solid: Sheet, axis: 'x' | 'z', wallAt: number, inward: 1 | -1, y: number, accent: Rgb) {
  // Local frame: `a` across the opening, `d` from the wall's face into the place.
  const p = (a: number, h: number, d: number): Vec3 => axis === 'x' ? [wallAt + inward * d, y + h, a] : [a, y + h, wallAt + inward * d]
  const n = (a: number, h: number, d: number): Vec3 => axis === 'x' ? [inward * d, h, a] : [a, h, inward * d]
  const { half, height } = DOOR, w = 0.16, out = 0.07, deep = -WALL / 2
  const face = (points: Vec3[], normal: Vec3) => { const s = shade(normal); solid.quad(points, normal, accent.map(c => Math.min(1, c * (s + 0.06))) as Rgb) }
  for (const side of [-1, 1]) {
    face([p(side * half, 0, out), p(side * (half + w), 0, out), p(side * (half + w), height + w, out), p(side * half, height + w, out)], n(0, 0, 1))
    face([p(side * half, 0, deep), p(side * half, 0, out), p(side * half, height, out), p(side * half, height, deep)], n(-side, 0, 0))
    face([p(side * (half + w), 0, 0), p(side * (half + w), 0, out), p(side * (half + w), height + w, out), p(side * (half + w), height + w, 0)], n(side, 0, 0))
  }
  face([p(-half, height, out), p(half, height, out), p(half, height + w, out), p(-half, height + w, out)], n(0, 0, 1))
  face([p(-half, height, deep), p(half, height, deep), p(half, height, out), p(-half, height, out)], n(0, -1, 0))
  face([p(-half - w, height + w, 0), p(half + w, height + w, 0), p(half + w, height + w, out), p(-half - w, height + w, out)], n(0, 1, 0))
}

/** One side of a place on one floor: its wall, with a doorway in the middle when there is one. */
function side(solid: Sheet, axis: 'x' | 'z', at: number, reach: number, y: number, tall: number, door: boolean, color: Rgb, accent: Rgb) {
  const inward = at > 0 ? -1 : 1, face = at + inward * WALL / 2, normal: Vec3 = axis === 'x' ? [inward, 0, 0] : [0, 0, inward]
  const wall = (a: number, b: number, y0: number, y1: number) => {
    if (axis === 'x') solid.wall(face, a, face, b, y0, y1, normal, color); else solid.wall(a, face, b, face, y0, y1, normal, color)
    // A skirting board, thinner than the space behind a picture.
    const out = face + inward * 0.035, h = 0.16, p = (u: number, v: number, w: number): Vec3 => axis === 'x' ? [w, v, u] : [u, v, w], trim = mix(color, DARK, 0.3)
    solid.face([p(a, y0, out), p(b, y0, out), p(b, y0 + h, out), p(a, y0 + h, out)], normal, trim)
    solid.face([p(a, y0 + h, out), p(b, y0 + h, out), p(b, y0 + h, face), p(a, y0 + h, face)], [0, 1, 0], trim)
  }
  if (!door) { wall(-reach, reach, y, y + tall); return }
  wall(-reach, -DOOR.half, y, y + tall); wall(DOOR.half, reach, y, y + tall)
  const s = shade(normal), lintel = color.map(c => c * s) as Rgb, p = (a: number, h: number): Vec3 => axis === 'x' ? [face, y + h, a] : [a, y + h, face]
  solid.quad([p(-DOOR.half, DOOR.height), p(DOOR.half, DOOR.height), p(DOOR.half, tall), p(-DOOR.half, tall)], normal, lintel)
  doorway(solid, axis, face, inward, y, accent)
}

const lamp = (solid: Sheet, x: number, z: number, halfX: number, halfZ: number, y: number) => stripLight(solid, x, z, halfX, halfZ, y, LIGHT)

/** Sculptures: rounded figures in the spirit of the owner's picture, a few soft shapes leaning together, or hoops, or a turning slab. */
function statue(solid: Sheet, x: number, y: number, z: number, size: number, random: () => number, colors: readonly Rgb[], turn?: number) {
  const kind = random(), three = [colors[0]!, colors[1 % colors.length]!, colors[2 % colors.length]!]
  const made = SCULPTURES.flatMap(p => model(p) ?? []), kinds = made.length + 1, which = turn === undefined ? Math.floor(kind * kinds) : ((turn % kinds) + kinds) % kinds
  // One in a few stays a hoop, so the halls keep some variety, and halls give a `turn` so that all of them come round. A figure at the side looks towards the middle; its face is its +z.
  if (made.length && which < made.length) { const yaw = random(); solid.at([x, y, z], Math.hypot(x, z) > 2 ? Math.atan2(-x, -z) + (yaw - 0.5) * 0.7 : yaw * 6, () => standModel(solid, made[which]!, size * 2.1, [mix(three[1]!, WHITE, 0.2), three[0]!, three[0]!], { reach: size * 1.05 })); return }
  if (made.length) { solid.at([x, y, z], random() * 6, () => hoopSculpture(solid, 0, size * 1.25, three)); return }
  if (kind < 0.3) { solid.at([x, y, z], random() * 6, () => hoopSculpture(solid, 0, size * 1.25, three)); return }
  if (kind < 0.55) { solid.at([x, y, z], random() * 6, () => twistSculpture(solid, 0, size * 1.15, three)); return }
  const count = 3 + Math.floor(random() * 2)
  let h = y
  for (let i = 0; i < count; i++) {
    const r = size * (0.62 - i * 0.1) * (0.85 + random() * 0.35), flat = 0.8 + random() * 0.5
    h += r * flat * (i ? 0.8 : 0.95)
    solid.ball([x + (random() - 0.5) * size * 0.45, h, z + (random() - 0.5) * size * 0.45], [r, r * flat, r * (0.85 + random() * 0.3)], colors[i % colors.length]!)
    h += r * flat * 0.65
  }
}

function buildHall(plan: MuseumPlan, hall: Hall): MuseumGeometry {
  const solid = new Sheet(), floor = new Sheet(), glass = new Sheet(), mural = new Sheet(), steps = new Sheet(), pieces = anyModels() ? new Sheet() : solid
  const { storeys, top } = plan, palette = PALETTES[hall.palette]!, accent = rgb(palette.accent), second = rgb(palette.second), deep = rgb(palette.deep)
  const F = HALL_HALF - WALL / 2, V = VOID_HALF, tint = mix(WHITE, accent, 0.25)
  const doors = plan.doors(hall), has = (axis: 'x' | 'z', sign: number, s: number) => doors.some(d => d.axis === axis && d.storey === s && Math.sign(d.position[axis === 'x' ? 0 : 2] - hall.centre[axis === 'x' ? 0 : 2]) === sign)
  // Ground floor in broad pale tiles.
  const tiles = 8, size = 2 * F / tiles
  for (let a = 0; a < tiles; a++) for (let b = 0; b < tiles; b++) floor.flat(-F + a * size, -F + b * size, -F + (a + 1) * size, -F + (b + 1) * size, 0, true, mix(PLASTER, mix(WHITE, second, 0.25), (a + b) % 2 ? 0.75 : 0.1))
  // A band of colour let into the floor round the foot of the ramp.
  for (const [r0, r1, k] of [[5.75, 5.85, 0.75], [6.0, 6.55, 0.3]] as const) floor.annulus(r0, r1, 0.012, toned(mix(PLASTER, accent, k), 1), undefined, 48)
  // Piers at the corners of the opening carry the balconies up to the roof.
  for (const [x, z] of HALL_PIER.at) solid.at([x, 0, z], 0, () => pier(solid, HALL_PIER.half, top, STOREY, WHITE, accent, LIGHT))
  // Under the open corner, a tree with a seat round it; over the two corners without a giant picture, hoops of light.
  solid.at([HALL_TREE[0], 0, HALL_TREE[1]], 0, () => { ringSeat(solid, 0.52, HALL_TREE[2], 0.45, mix(WOOD, WHITE, 0.15), DARK) })
  const tree = model('gallery-hall-tree')
  if (tree) {
    solid.at([HALL_TREE[0], 0, HALL_TREE[1]], 0, () => { solid.tube(0, 0, 0, 0.55, 0.45, 0.52, WHITE, 16); solid.disc(0, 0, 0.5, 0.49, toned(BARK, 0.6), 16) })
    pieces.at([HALL_TREE[0], 0.49, HALL_TREE[1]], 0, () => standModel(pieces, tree, 3.9, [BARK, BARK, LEAF], { reach: 2.1, foot: 0.44 }))
  } else pieces.at([HALL_TREE[0], 0, HALL_TREE[1]], 0, () => planter(pieces, 0.52, 4.3, WHITE, LEAF, BARK))
  for (const w of [-1, 1]) for (const [k, r] of [[1.6, 0.85], [2.6, 0.6], [3.5, 0.4]] as const) solid.at([w * 6.6, top - k, -w * 6.6], 0, () => ringPendant(solid, r, k - 0.02, METAL, LIGHT))
  for (let s = 0; s < storeys; s++) {
    const y = s * STOREY, tall = STOREY - (s === storeys - 1 ? 0 : SLAB)
    for (const axis of ['x', 'z'] as const) for (const sign of [-1, 1]) side(solid, axis, sign * HALL_HALF, F, y, tall, has(axis, sign, s), WHITE, accent)
    // The ceiling over the balcony or, on the top floor, round the glass roof.
    const under = y + tall
    const ring = (sheet: Sheet, at: number, up: boolean, color: Rgb) => { sheet.flat(-F, V, F, F, at, up, color); sheet.flat(-F, -F, F, -V, at, up, color); sheet.flat(-F, -V, -V, V, at, up, color); sheet.flat(V, -V, F, V, at, up, color) }
    ring(solid, under, false, WHITE)
    const lampAt = (V + F) / 2
    for (const w of [-1, 1]) for (const c of [-6, 0, 6]) { lamp(solid, c, w * lampAt, 2.2, 0.16, under - 0.03); lamp(solid, w * lampAt, c, 0.16, 2.2, under - 0.03) }
    // The edge of the opening, a coloured band.
    const band = s === storeys - 1 ? [under - 0.01, under + 0.6] : [under, y + STOREY]
    for (const w of [-1, 1]) {
      solid.wall(-V, w * V, V, w * V, band[0]!, band[1]!, [0, 0, -w], accent)
      solid.wall(w * V, -V, w * V, V, band[0]!, band[1]!, [-w, 0, 0], accent)
    }
    if (s === 0) continue
    // The balcony's floor, the bridge to the ramp, and the balustrade round the opening with gaps where people come and go.
    ring(floor, y, true, PLASTER)
    const B = RAMP.bridge, from = RAMP.outer - 0.25
    floor.flat(-B, from, B, V, y, true, PLASTER)
    solid.flat(-B, from, B, V, y - SLAB, false, WHITE)
    for (const w of [-1, 1]) { solid.wall(w * B, from, w * B, V, y - SLAB, y, [w, 0, 0], accent); balustrade(solid, glass, [w * B, y, RAMP.outer + 0.1], [w * B, y, V], tint) }
    solid.wall(-B, from, B, from, y - SLAB, y, [0, 0, -1], accent)
    const line = (axis: 'x' | 'z', w: number, gaps: [number, number][]) => {
      let a = -V
      for (const [g, h] of [...gaps, [V, V] as [number, number]]) { balustrade(solid, glass, axis === 'x' ? [w * V, y, a] : [a, y, w * V], axis === 'x' ? [w * V, y, g] : [g, y, w * V], tint); a = h }
    }
    line('z', 1, [[-B, B]]); line('z', -1, [])
    for (const w of [-1, 1]) {
      const sideOf = (f: number) => f % 2 === 0 ? -1 : 1, gaps: [number, number][] = []
      if (s < storeys - 1 && sideOf(s) === w) gaps.push([-STAIRS.slope - STAIRS.landing, -STAIRS.slope])
      if (sideOf(s - 1) === w) gaps.push([STAIRS.slope, STAIRS.slope + STAIRS.landing])
      line('x', w, gaps)
    }
  }
  // Stairs: a flight between every two floors, on alternate sides.
  for (let f = 0; f < storeys - 1; f++) {
    const w = f % 2 === 0 ? -1 : 1, y = f * STOREY, rise = STOREY / STAIRS.steps, run = 2 * STAIRS.slope / STAIRS.steps, x0 = w * STAIRS.inner, x1 = w * STAIRS.outer, Z = STAIRS.slope, L = STAIRS.landing
    const lo = Math.min(x0, x1), hi = Math.max(x0, x1), tread = mix(PLASTER, WOOD, 0.35)
    for (let i = 0; i < STAIRS.steps; i++) {
      const z = -Z + i * run, h = y + (i + 0.5) * rise
      solid.flat(lo, z, hi, z + run, h, true, tread)
      solid.quad([[lo, i ? h - rise : y, z], [hi, i ? h - rise : y, z], [hi, h, z], [lo, h, z]], [0, 0, -1], mix(tread, DARK, 0.25))
    }
    for (const x of [x0, x1]) solid.quad([[x, y - 0.32, -Z], [x, y + STOREY - 0.32, Z], [x, y + STOREY + 0.06, Z], [x, y + 0.06, -Z]], [Math.sign(x), 0, 0], accent.map(c => c * 0.9) as Rgb, 1, undefined, true)
    solid.quad([[lo, y - 0.32, -Z], [hi, y - 0.32, -Z], [hi, y + STOREY - 0.32, Z], [lo, y + STOREY - 0.32, Z]], [0, -1, 0], WHITE.map(c => c * 0.8) as Rgb)
    steps.quad([[lo, y, -Z], [hi, y, -Z], [hi, y + STOREY, Z], [lo, y + STOREY, Z]], [0, 1, 0], WHITE, 1, undefined, true)
    for (const x of [x0, x1]) balustrade(solid, glass, [x, y, -Z], [x, y + STOREY, Z], tint)
    for (const [from, to, h] of [...(f > 0 ? [[-Z - L, -Z, y]] : []), [Z, Z + L, y + STOREY]] as [number, number, number][]) {
      solid.box([(lo + hi) / 2, h - SLAB / 2, (from + to) / 2], [(hi - lo) / 2, SLAB / 2, L / 2], WHITE, 't')
      solid.flat(lo, from, hi, to, h, true, tread)
      steps.flat(lo, from, hi, to, h, true, WHITE)
      balustrade(solid, glass, [x0, h, from], [x0, h, to], tint)
      const end = to > 0 ? to : from
      balustrade(solid, glass, [lo, h, end], [hi, h, end], tint)
    }
  }
  // The ramp round the column.
  const per = 40, last = Math.round((plan.turns + RAMP.end) * per), KERB = 0.22
  const spin = (t: number, r: number, h: number): Vec3 => [-Math.sin(t * 2 * Math.PI) * r, h, -Math.cos(t * 2 * Math.PI) * r]
  for (let k = 0; k < last; k++) {
    const a = k / per, b = (k + 1) / per, m = (a + b) / 2, ha = plan.rampHeight(a), hb = plan.rampHeight(b), hm = (ha + hb) / 2
    const out = spin(m, 1, 0), inward: Vec3 = [-out[0], 0, -out[2]], { inner, outer, thickness: T } = RAMP
    const s = shade(out), white = WHITE.map(c => c * (s + 0.08)) as Rgb, dim = WHITE.map(c => c * (shade(inward) + 0.02)) as Rgb
    solid.quad([spin(a, inner, ha), spin(a, outer, ha), spin(b, outer, hb), spin(b, inner, hb)], [0, 1, 0], mix(PLASTER, second, k % 2 ? 0.18 : 0.24))
    steps.quad([spin(a, inner, ha), spin(a, outer, ha), spin(b, outer, hb), spin(b, inner, hb)], [0, 1, 0], WHITE, 1, undefined, true)
    solid.quad([spin(a, inner, ha - T), spin(a, outer, ha - T), spin(b, outer, hb - T), spin(b, inner, hb - T)], [0, -1, 0], WHITE.map(c => c * 0.82) as Rgb)
    solid.quad([spin(a, inner, ha - T), spin(b, inner, hb - T), spin(b, inner, hb), spin(a, inner, ha)], inward, dim)
    const landing = Math.abs(spin(m, outer, 0)[0]) < RAMP.bridge + 0.15 && out[2] > 0 && Math.abs(hm / STOREY - Math.round(hm / STOREY)) < 0.08 && hm > 1
    const wall = landing || m < 0.1 ? 0 : KERB
    solid.quad([spin(a, outer, ha - T), spin(b, outer, hb - T), spin(b, outer, hb + wall), spin(a, outer, ha + wall)], out, white)
    if (wall) {
      solid.quad([spin(a, outer - 0.09, ha), spin(b, outer - 0.09, hb), spin(b, outer - 0.09, hb + wall), spin(a, outer - 0.09, ha + wall)], inward, dim)
      solid.quad([spin(a, outer - 0.09, ha + wall), spin(b, outer - 0.09, hb + wall), spin(b, outer, hb + wall), spin(a, outer, ha + wall)], [0, 1, 0], accent)
    }
    if (wall) balustrade(solid, glass, spin(a, outer - 0.045, ha), spin(b, outer - 0.045, hb), tint)
    if (m > 0.1) balustrade(solid, glass, spin(a, inner, ha), spin(b, inner, hb), tint)
  }
  const end = plan.turns + RAMP.end, high = plan.rampHeight(end)
  balustrade(solid, glass, spin(end, RAMP.inner, high), spin(end, RAMP.outer, high), tint)
  // The column: two sets of ribs winding opposite ways about a glowing core, spreading into the roof.
  solid.tube(0, 0, 0, 0.35, COLUMN + 0.1, COLUMN, WHITE, 24); solid.disc(0, 0, 0.35, COLUMN, PLASTER, 24)
  solid.tube(0, 0, 0.35, top, 0.28, 0.28, [1, 1, 1].map((c, i) => c * 0.75 + accent[i]! * 0.45) as Rgb, 8)
  const ribs = 14, rise = 26
  for (const way of [-1, 1]) for (let i = 0; i < ribs; i++) for (let k = 0; k < rise; k++) {
    // Closer together towards the top, where the ribs bend outwards.
    const at = (n: number) => { const t = 1 - (1 - n / rise) ** 1.5; return { y: 0.35 + t * (top - 0.35), a: (i / ribs + way * t * 0.42) * 2 * Math.PI } }
    const p = at(k), q = at(k + 1), mid = (p.a + q.a) / 2, rib = (o: { y: number; a: number }, off: number): Vec3 => { const r = columnRadius(o.y, top), w = off * (0.05 + r * 0.012) / r; return [Math.cos(o.a + w) * r, o.y, Math.sin(o.a + w) * r] }
    const n: Vec3 = [Math.cos(mid), 0, Math.sin(mid)], c = mix(WHITE, [0.62, 0.66, 0.72], 0.35).map(v => v * (shade(n) + 0.05)) as Rgb
    solid.quad([rib(p, -1), rib(p, 1), rib(q, 1), rib(q, -1)], n, c, 1, undefined, true)
  }
  // The roof: open sky between slim beams.
  const beams = 10
  for (let i = 1; i < beams; i++) {
    const c = -V + i * 2 * V / beams, beam = WHITE.map(v => v * 0.9) as Rgb
    solid.quad([[c - 0.05, top, -V], [c + 0.05, top, -V], [c + 0.05, top, V], [c - 0.05, top, V]], [0, -1, 0], beam)
    solid.quad([[-V, top + 0.02, c - 0.05], [V, top + 0.02, c - 0.05], [V, top + 0.02, c + 0.05], [-V, top + 0.02, c + 0.05]], [0, -1, 0], beam)
  }
  const random = museumRandom(plan.plan, 'statues', hall.key), others = PALETTES.filter(p => p !== palette).map(p => rgb(p.accent))
  HALL_STATUES.forEach(([x, z, r], i) => {
    solid.tube(x, z, 0, 0.4, r, r, i ? deep : second); solid.disc(x, z, 0.4, r, mix(i ? deep : second, WHITE, 0.25))
    const first = Math.floor(random() * others.length)
    statue(pieces, x, 0.4, z, r * 0.9, random, [accent, others[first]!, second], hall.i * 2 + hall.j + i)
  })
  for (const s of stretches(plan, hall)) if (s.mural) {
    const [x, y, z] = [s.centre[0] - hall.centre[0], s.centre[1], s.centre[2] - hall.centre[2]], half = s.length / 2 + 0.1, rx = Math.cos(s.yaw), rz = -Math.sin(s.yaw), back = 0.055
    const at = (a: number, h: number): Vec3 => [x + rx * a + Math.sin(s.yaw) * back, y + h, z + rz * a + Math.cos(s.yaw) * back]
    const h = museumHash(plan.plan, 'mural', hall.key, s.id), row = h % MURALS, flip = (h >>> 8) % 2, u0 = flip ? 1 : 0, v0 = row / MURALS + 0.004, v1 = (row + 1) / MURALS - 0.004
    const n: Vec3 = [-Math.sin(s.yaw), 0, -Math.cos(s.yaw)], bright = Math.min(1, shade(n) + 0.12), c: Rgb = [bright, bright, bright]
    mural.quad([at(-half, 0.35), at(half, 0.35), at(half, 4.5), at(-half, 4.5)], n, c, 1, [[u0, v0], [1 - u0, v0], [1 - u0, v1], [u0, v1]])
  }
  return { solid: solid.mesh, floor: floor.mesh, glass: glass.mesh, mural: mural.mesh, steps: steps.mesh, pieces: pieces === solid ? new Sheet().mesh : pieces.mesh }
}

function buildRoom(plan: MuseumPlan, room: Room): MuseumGeometry {
  const solid = new Sheet(), floor = new Sheet(), pieces = anyModels() ? new Sheet() : solid, palette = PALETTES[room.palette]!, accent = rgb(palette.accent), second = rgb(palette.second), deep = rgb(palette.deep)
  const h = museumHash(plan.plan, 'paint', room.key), tall = STOREY - SLAB, U = ROOM.length / 2, W = ROOM.half
  // Built with u along z, then turned for a wing that runs along x.
  const turn = room.axis === 'x'
  const long = turn ? 'x' : 'z', wide = turn ? 'z' : 'x'
  const at = (u: number, v: number): [number, number] => turn ? [u, -v] : [v, u]
  const boards = 12
  for (let i = 0; i < boards; i++) {
    const [x0, z0] = at(-U + i * 2 * U / boards, -W), [x1, z1] = at(-U + (i + 1) * 2 * U / boards, W)
    floor.flat(Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1), 0, true, mix(h % 3 ? mix(WOOD, WHITE, 0.45) : PLASTER, DARK, i % 2 ? 0.03 : 0.09))
  }
  solid.flat(turn ? -U : -W, turn ? -W : -U, turn ? U : W, turn ? W : U, tall, false, WHITE)
  for (const v of [-2.6, 2.6]) { const [x, z] = at(0, v); lamp(solid, x, z, turn ? U - 1 : 0.14, turn ? 0.14 : U - 1, tall - 0.03) }
  for (const v of [-1, 1]) side(solid, wide, v * W, U - WALL / 2, 0, tall, false, (h >>> 4) % 3 === (v > 0 ? 0 : 1) ? mix(WHITE, second, 0.75) : WHITE, accent)
  for (const u of [-1, 1]) side(solid, long, u * U, W - WALL / 2, 0, tall, true, (h >>> 8) % 3 === (u > 0 ? 0 : 1) ? mix(WHITE, accent, 0.8) : WHITE, u > 0 ? accent : deep)
  const block = (b: { u: number; v: number; halfU: number; halfV: number }, height: number, color: Rgb) => {
    const [x, z] = at(b.u, b.v)
    solid.box([x, height / 2, z], [turn ? b.halfU : b.halfV, height / 2, turn ? b.halfV : b.halfU], color, 'b')
  }
  for (const p of roomPartitions(room)) {
    const color = mix(WHITE, room.style === 'salon' ? accent : second, 0.7)
    block(p, 3.4, color)
    // A dark foot, set forward a finger's breadth like the walls' own.
    const [x, z] = at(p.u, p.v), a = p.halfU + 0.03, b = p.halfV + 0.03
    solid.box([x, 0.08, z], [turn ? a : b, 0.08, turn ? b : a], mix(color, DARK, 0.35), 'b')
  }
  // Tracks of spotlights along the ceiling, turned to the walls.
  for (const v of [-1, 1]) {
    const rail = (u: number): Vec3 => { const [x, z] = at(u, v * 1.55); return [x, tall - 0.12, z] }
    solid.bar(rail(-U + 0.6), rail(U - 0.6), 0.03, METAL)
    for (const u of [-4.2, -2.1, 0, 2.1, 4.2]) { const [x, z] = at(0, v); spot(solid, rail(u), [x * 0.9, -0.75, z * 0.9], 0.22, DARK, LIGHT) }
  }
  // A rug under what stands in the middle.
  if (room.style !== 'bays') {
    const [long2, wide2] = room.style === 'open' ? [4.1, 1.25] : [3.7, 1.75], soft = mix(WHITE, second, 0.8)
    for (const [k, y, color] of [[0, 0.012, mix(soft, deep, 0.45)], [0.12, 0.016, soft], [0.3, 0.02, mix(soft, accent, 0.25)], [0.36, 0.024, soft]] as const) { const [x0, z0] = at(-long2 + k, -wide2 + k), [x1, z1] = at(long2 - k, wide2 - k); floor.flat(Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1), y, true, color) }
  }
  const random = museumRandom(plan.plan, 'figure', room.key)
  for (const b of roomBenches(room)) {
    const [x, z] = at(b.u, b.v)
    if (b.height < 0.8) { solid.at([x, 0, z], (b.halfU > b.halfV) === turn ? 0 : Math.PI / 2, () => bench(solid, Math.max(b.halfU, b.halfV), Math.min(b.halfU, b.halfV), b.height, mix(accent, WHITE, 0.12), mix(WOOD, DARK, 0.35))); continue }
    block(b, b.height, WHITE)
    statue(pieces, x, b.height, z, 0.42, random, [accent, deep, second])
  }
  const none = (): MuseumMesh => ({ positions: [], colors: [], uvs: [], indices: [] })
  return { solid: solid.mesh, floor: floor.mesh, glass: none(), mural: none(), steps: none(), pieces: pieces === solid ? none() : pieces.mesh }
}

export function buildPlace(plan: MuseumPlan, place: Place): MuseumGeometry { return place.kind === 'hall' ? buildHall(plan, place) : buildRoom(plan, place) }

/** Where the sign over a door hangs on one side of it, and which way it faces; relative to the gallery. */
export function doorSign(door: Door, place: Place): { position: Vec3; yaw: number } {
  const beyond = door.near === place.key ? 1 : -1, d = WALL / 2 + 0.04, [x, y, z] = door.position
  return { position: door.axis === 'x' ? [x - beyond * d, y + DOOR.height + 0.5, z] : [x, y + DOOR.height + 0.5, z - beyond * d], yaw: door.axis === 'x' ? beyond * Math.PI / 2 : beyond > 0 ? 0 : Math.PI }
}
