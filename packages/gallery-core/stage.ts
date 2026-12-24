// What stands round the screens of the Wall of Wonders and the Floating
// Dreamscape (t-032 Phase 3), put together from kit.ts. The Wall gets a studio
// floor with sofas, desks and trees, and its ends are carried by a lighting
// rig in the Dark room or by pylons under an open sky; all of it comes and
// goes with the Floor switch, so space stays empty. The Dreamscape gets
// lanterns, always farther out than the screens. One mesh for what is solid,
// one for the floor, one for added light. Pure; gallery-local metres, the
// viewing spot at the origin facing +z, y up.
import { Shape, bollard, curvedSofa, daylight, desk, lantern, mix, planter, pouf, pylon, rgb, screenlight, spot, tint, truss, trussTower } from './kit.ts'
import type { KitMesh, Rgb, Vec3 } from './kit.ts'
import { surroundings } from './frames.ts'
import { model, standModel } from './models.ts'
import { DREAM_EYE, FLIGHT_RADIUS } from './dreamscape.ts'
import type { Perch } from './dreamscape.ts'
import type { Furnishing, GalleryEnvironment, SurfacePose } from './screens.ts'

/** Radius of the Wall of Wonders' floor, metres. */
export const DECK_RADIUS = 30
type Cloth = { deck: Rgb; metal: Rgb; seat: Rgb; leaf: Rgb; open: boolean }
/** Floor, metal, cloth and leaves for each of the places; `open`: under a sky worth seeing, so nothing is hung overhead. */
const CLOTH: Record<GalleryEnvironment, Cloth> = {
  void: { deck: rgb('#12152b'), metal: rgb('#4a5072'), seat: rgb('#3a4d92'), leaf: rgb('#4c9a6a'), open: false },
  'cosmic-void': { deck: rgb('#0d0b20'), metal: rgb('#544d80'), seat: rgb('#5a3f9e'), leaf: rgb('#7c6bd0'), open: true },
  'oceanic-dream': { deck: rgb('#08283a'), metal: rgb('#3a6f86'), seat: rgb('#1f8391'), leaf: rgb('#2fae8c'), open: true },
  psychedelia: { deck: rgb('#33183c'), metal: rgb('#9a5a30'), seat: rgb('#d9552f'), leaf: rgb('#e8559c'), open: true },
  'cloud-kingdom': { deck: rgb('#cfc4cb'), metal: rgb('#c6a468'), seat: rgb('#f0dfd2'), leaf: rgb('#6fa84e'), open: true },
  bioluminescence: { deck: rgb('#0a1a2a'), metal: rgb('#34597a'), seat: rgb('#4a38a0'), leaf: rgb('#35d3d8'), open: true },
  'the-void': { deck: rgb('#0a0716'), metal: rgb('#372e54'), seat: rgb('#3b2570'), leaf: rgb('#8a4fe0'), open: true },
}
const WARM: Rgb = [1, 0.92, 0.76], COOL: Rgb = [0.86, 0.94, 1], TRUNK = rgb('#6b4a35')

export type Stage = {
  solid: KitMesh
  /** The floor, on its own: with everything on, it lets the screens show in it. */
  deck: KitMesh
  /** Drawn as added light; empty unless furnishing is full. */
  glow: KitMesh
  /** Boxes nobody walks through, never drawn. */
  block: KitMesh
}
export type WallStage = { poses: readonly SurfacePose[]; radius: number | null; distance: number; elevation: number }

/** Where the wall runs: `u` metres along it from the middle, `out` behind it. The same bend wall.ts gives the screens. */
function along(wall: WallStage) {
  const { radius: R, distance } = wall
  return (u: number, out: number, y: number): Vec3 => R === null ? [u, y, distance + out] : [Math.sin(u / R) * (R + out), y, distance - R + Math.cos(u / R) * (R + out)]
}
/** How far the screens reach either way, and how high. */
export function wallReach(wall: WallStage) {
  let side = 3, top = 3
  for (const p of wall.poses) {
    const u = wall.radius === null ? p.position[0] : p.yaw * wall.radius
    side = Math.max(side, Math.abs(u) + p.width / 2); top = Math.max(top, p.position[1] + p.height / 2)
  }
  return { side, top }
}

/** The floor alone: panels in rings, dark at the edge, with the two rings of light Phase 1 had. */
function deck(s: Shape, base: Rgb, accent: Rgb) {
  const rings = [0, 2.2, 4.4, 6, 8.5, 11, 14, 18, 22, 26, DECK_RADIUS], around = 40
  for (let r = 0; r + 1 < rings.length; r++) for (let k = 0; k < around; k++) {
    const a = k / around * 2 * Math.PI, b = (k + 1) / around * 2 * Math.PI, far = rings[r + 1]! / DECK_RADIUS, p = (t: number, d: number): Vec3 => [Math.sin(t) * d, 0, Math.cos(t) * d]
    const panel = 1 + 0.1 * (((k >> 1) * 5 + r * 3) % 4) / 3, c = tint(base, panel * (1.25 - 0.6 * far)), d = tint(base, panel * (1.25 - 0.6 * far) * 0.93)
    s.quad([p(a, rings[r]!), p(a, rings[r + 1]!), p(b, rings[r + 1]!), p(b, rings[r]!)], [0, 1, 0], [c, d, d, c])
  }
  for (const [r, w, k] of [[6, 0.05, 0.95], [18, 0.05, 0.8], [DECK_RADIUS - 0.35, 0.09, 0.6]] as const) s.annulus(r - w, r + w, 0.012, tint(accent, k), undefined, 72)
  // Where to stand: a fine ring, and four marks that point at the middle.
  s.annulus(0.98, 1.02, 0.012, tint(accent, 0.7), undefined, 40)
  for (let k = 0; k < 4; k++) s.at([0, 0, 0], k * Math.PI / 2, () => s.quad([[-0.09, 0.012, 1.24], [0.09, 0.012, 1.24], [0, 0.012, 1.1], [0, 0.012, 1.1]], [0, 1, 0], tint(accent, 0.7)))
}

export function wallStage(wall: WallStage, environment: GalleryEnvironment, furnishing: Furnishing): Stage {
  const cloth = CLOTH[environment], { accent } = surroundings(environment), light = mix(accent, [1, 1, 1], 0.25)
  const solid = new Shape(environment === 'cloud-kingdom' ? daylight : screenlight), floor = new Shape(), glow = new Shape(), block = new Shape()
  const done = (): Stage => ({ solid: solid.mesh, deck: floor.mesh, glow: glow.mesh, block: block.mesh })
  deck(floor, cloth.deck, accent)
  if (furnishing === 'none') return done()
  /** A piece, and the box round it that nobody walks through: as tall as a visitor, who would slide up over a lower one. */
  const stand = (where: Vec3, yaw: number, draw: () => void, half: number) => { solid.at(where, yaw, draw); block.at(where, yaw, () => block.box([0, 1, 0], [half, 1, half], cloth.metal)) }
  const at = along(wall), { side, top } = wallReach(wall), full = furnishing === 'full', end = side + 0.75
  const steps = Math.max(6, Math.round(2 * end / 1.7)), us = Array.from({ length: steps + 1 }, (_, i) => -end + 2 * end * i / steps)

  // A kerb under the lowest screens, with a line of light along it.
  const kerb = Math.min(0.24, wall.elevation - 0.09)
  if (kerb > 0.08) for (let i = 0; i < steps; i++) {
    const a = us[i]!, b = us[i + 1]!, m = (a + b) / 2, near = at(m, -0.2, 0), far = at(m, 0.3, 0), n: Vec3 = [near[0] - far[0], 0, near[2] - far[2]]
    solid.face([at(a, -0.2, 0), at(b, -0.2, 0), at(b, -0.2, kerb), at(a, -0.2, kerb)], n, cloth.metal, 0.7)
    solid.face([at(a, -0.2, kerb), at(b, -0.2, kerb), at(b, 0.3, kerb), at(a, 0.3, kerb)], [0, 1, 0], cloth.metal, 0.8)
    solid.face([at(a, 0.3, 0), at(b, 0.3, 0), at(b, 0.3, kerb), at(a, 0.3, kerb)], [-n[0], 0, -n[2]], cloth.metal, 0.6)
    solid.quad([at(a, -0.206, kerb - 0.06), at(b, -0.206, kerb - 0.06), at(b, -0.206, kerb - 0.025), at(a, -0.206, kerb - 0.025)], n, light)
  }

  const high = top + 0.75, yawAt = (u: number) => wall.radius === null ? 0 : u / wall.radius
  if (cloth.open) for (const u of [-end, end]) {
    // Two pylons under the open sky, a little taller than the screens.
    stand(at(u, 0.1, 0), yawAt(u), () => pylon(solid, 0.42, high, cloth.metal, light), 0.5)
    if (full) glow.halo(at(u, 0.1, high + 0.4), 1.5, light, 0.5)
  } else {
    // The Dark room is a studio: a truss over the screens, two more reaching back over the visitor, and panes of light between them.
    for (const u of [-end, end]) stand(at(u, 0.15, 0), yawAt(u), () => trussTower(solid, 0.24, high, cloth.metal), 0.4)
    truss(solid, us.map(u => at(u, 0.15, high)), 0.42, cloth.metal)
    const left = at(-end, 0.15, high), right = at(end, 0.15, high), wide = Math.min(9.5, Math.max(6.5, right[0] * 0.75)), rear = -7.5, bays = 6
    const beam = (sx: number, t: number): Vec3 => { const f = sx < 0 ? left : right; return [f[0] + (sx * wide - f[0]) * t, high, f[2] + (rear - f[2]) * t] }
    for (const sx of [-1, 1]) {
      truss(solid, Array.from({ length: bays * 2 + 1 }, (_, i) => beam(sx, i / bays / 2)), 0.42, cloth.metal)
      const [x, , z] = beam(sx, 1)
      stand([x, 0, z], 0, () => trussTower(solid, 0.24, high, cloth.metal), 0.4)
    }
    for (let i = 1; i <= bays; i++) {
      const a = beam(-1, i / bays), b = beam(1, i / bays), lerp = (t: number, y: number, dz = 0): Vec3 => [a[0] + (b[0] - a[0]) * t, y, a[2] + dz]
      solid.bar([a[0], high, a[2]], [b[0], high, b[2]], 0.06, cloth.metal)
      if (i === bays) continue
      // Panes of soft light, by threes.
      for (const t of [0.26, 0.5, 0.74]) {
        const w = 0.075 + ((i * 3 + Math.round(t * 4)) % 3) * 0.012, y = high - 0.12
        solid.quad([lerp(t - w, y, -0.3), lerp(t + w, y, -0.3), lerp(t + w, y, 0.3), lerp(t - w, y, 0.3)], [0, -1, 0], i % 2 ? COOL : mix(COOL, accent, 0.25))
        solid.face([lerp(t - w - 0.004, y + 0.03, -0.36), lerp(t + w + 0.004, y + 0.03, -0.36), lerp(t + w + 0.004, y + 0.03, 0.36), lerp(t - w - 0.004, y + 0.03, 0.36)], [0, 1, 0], cloth.metal)
        solid.face([lerp(t - w - 0.004, y + 0.03, -0.36), lerp(t + w + 0.004, y + 0.03, -0.36), lerp(t + w + 0.004, y + 0.03, 0.36), lerp(t - w - 0.004, y + 0.03, 0.36)], [0, -1, 0], cloth.metal)
      }
    }
    // Spotlights along the front truss, looking down at the floor before the screens.
    const lamps = 8
    for (let i = 0; i < lamps; i++) {
      const u = -end + 2 * end * (i + 0.5) / lamps, from = at(u, -0.1, high - 0.42), to = at(u * 0.72, -5.2, 0), aim: Vec3 = [to[0] - from[0], to[1] - from[1], to[2] - from[2]]
      spot(solid, from, aim, 0.34, tint(cloth.metal, 0.75), i % 2 ? WARM : COOL)
      if (full) for (let k = 0; k < 14; k++) { const a = k / 14 * 2 * Math.PI, b = (k + 1) / 14 * 2 * Math.PI, r = 1.5, p = (t: number): Vec3 => [to[0] + Math.cos(t) * r, 0.02, to[2] + Math.sin(t) * r * 1.3]; glow.quad([[to[0], 0.02, to[2]], p(a), p(b), [to[0], 0.02, to[2]]], [0, 1, 0], i % 2 ? WARM : COOL, [0.2, 0, 0, 0.2]) }
    }
  }
  // The light the screens throw on the floor in front of them.
  if (full) for (let i = 0; i < steps; i++) {
    const a = us[i]!, b = us[i + 1]!, k = (u: number) => 0.32 * (1 - (u / end) ** 4)
    glow.quad([at(a, -0.25, 0.018), at(b, -0.25, 0.018), at(b, -4.6, 0.018), at(a, -4.6, 0.018)], [0, 1, 0], light, [k(a), k(b), 0, 0])
  }

  // Seats behind the viewing spot, either side of the way home; desks ahead of it where there is room, low enough to look over.
  const RAD = Math.PI / 180, seats = 4.7
  for (const w of [-1, 1]) {
    const from = w > 0 ? 100 * RAD : -154 * RAD, to = w > 0 ? 154 * RAD : -100 * RAD
    curvedSofa(solid, seats, from, to, cloth.seat, tint(cloth.metal, 0.6), 9)
    block.arc(seats + 0.1, seats + 0.85, 0, 2, from, to, 4, cloth.seat, 'b')
    stand([Math.sin(118 * w * RAD) * 3.3, 0, Math.cos(118 * w * RAD) * 3.3], 0, () => pouf(solid, 0.34, 0.4, mix(cloth.seat, accent, 0.45)), 0.3)
    stand([Math.sin(84 * w * RAD) * 5.6, 0, Math.cos(84 * w * RAD) * 5.6], w, () => {
      const tree = model('gallery-potted-tree'), pot = tint(cloth.metal, 0.9)
      if (tree) standModel(solid, tree, 2.5, [pot, TRUNK, cloth.leaf], { reach: 0.95 }); else planter(solid, 0.46, 2.7, pot, cloth.leaf, TRUNK)
    }, 0.45)
  }
  if (wall.distance >= 9) {
    const r = Math.min(6.6, wall.distance * 0.44)
    for (const w of [-1, 1]) {
      const from = (w > 0 ? 24 : -62) * RAD, to = (w > 0 ? 62 : -24) * RAD
      desk(solid, r, from, to, tint(cloth.metal, 0.55), tint(cloth.metal, 0.8), light)
      block.arc(r, r + 0.68, 0, 2, from, to, 4, cloth.seat, 'b')
    }
  }
  // Small lights round the edge, where the floor ends.
  for (let i = 0; i < 20; i++) { const a = (i + 0.5) / 20 * 2 * Math.PI; solid.at([Math.sin(a) * (DECK_RADIUS - 1.2), 0, Math.cos(a) * (DECK_RADIUS - 1.2)], a, () => bollard(solid, 0.7, cloth.metal, light)) }
  return done()
}

/** Lanterns drifting beyond the screens, so that none ever hangs in front of a picture seen from home. */
export function lanternSpots(farthest: number, perches: readonly Pick<Perch, 'position'>[], count = 18): { at: Vec3; size: number }[] {
  const out: { at: Vec3; size: number }[] = []
  for (let i = 0; out.length < count && i < count * 4; i++) {
    const part = (k: number) => { const v = Math.sin((i + 1) * k) * 43758.5453; return v - Math.floor(v) }
    const yaw = i * 2.39996, elevation = (-38 + 92 * part(12.9898)) * Math.PI / 180, r = Math.min(FLIGHT_RADIUS - 1, farthest + 1.4 + 6 * part(78.233))
    const at: Vec3 = [Math.sin(yaw) * Math.cos(elevation) * r, DREAM_EYE + Math.sin(elevation) * r, Math.cos(yaw) * Math.cos(elevation) * r]
    if (perches.some(p => Math.hypot(p.position[0] - at[0], p.position[1] + DREAM_EYE - at[1], p.position[2] - at[2]) < 3.5)) continue
    out.push({ at, size: 0.32 + 0.3 * part(37.719) })
  }
  return out
}
export function dreamStage(farthest: number, perches: readonly Pick<Perch, 'position'>[], environment: GalleryEnvironment, furnishing: Furnishing): Stage {
  const { accent } = surroundings(environment), solid = new Shape(), glow = new Shape(), none = new Shape()
  if (furnishing !== 'none') lanternSpots(farthest, perches).forEach(({ at, size }, i) => {
    const light = mix(accent, i % 3 ? [1, 1, 1] : [1, 0.7, 0.55], 0.35)
    solid.at(at, i, () => lantern(solid, size, tint(CLOTH[environment].metal, 1.1), light))
    if (furnishing === 'full') glow.halo(at, size * 4.2, light, 0.55, [0, DREAM_EYE, 0], 10)
  })
  return { solid: solid.mesh, deck: none.mesh, glow: glow.mesh, block: none.mesh }
}

// ----- teleport markers: rings of light to stand in, and the light over each that is picked from afar -----
/** petals: open, for the Dreamscape. inlay: let into the museum's floors. */
export function markerRing(kind: 'petals' | 'inlay', radius: number, color: Rgb): KitMesh {
  const s = new Shape(), n = 16
  s.annulus(radius - 0.025, radius + 0.025, 0, color, undefined, 40)
  if (kind === 'inlay') {
    s.annulus(radius - 0.16, radius - 0.14, 0, tint(color, 0.85), undefined, 32)
    for (let k = 0; k < 4; k++) s.at([0, 0, 0], k * Math.PI / 2, () => s.quad([[-0.12, 0, radius - 0.42], [0.12, 0, radius - 0.42], [0, 0, radius - 0.22], [0, 0, radius - 0.22]], [0, 1, 0], color))
  } else for (let k = 0; k < n; k++) s.at([0, 0, 0], k / n * 2 * Math.PI, () => {
    // A petal curls up past the ring, and is seen from below as well.
    const long = k % 2 ? 0.26 : 0.38, w = 0.085, root: Vec3 = [0, 0, radius + 0.05], left: Vec3 = [-w, 0.02, radius + 0.05 + long * 0.45], right: Vec3 = [w, 0.02, radius + 0.05 + long * 0.45], spine: Vec3 = [0, -0.005, radius + 0.05 + long * 0.5], tip: Vec3 = [0, 0.1, radius + 0.05 + long]
    for (const side of [left, right]) s.quad([root, side, tip, spine], [0, 1, 0], [tint(color, 0.35), tint(color, side === left ? 0.75 : 0.95), color, tint(color, 0.6)], 1, undefined, true)
  })
  // Seen from below too: the Dreamscape has spots over one's head.
  if (kind === 'petals') { const base = s.mesh.indices.slice(0, 40 * 6); for (let i = 0; i < base.length; i += 3) s.mesh.indices.push(base[i]!, base[i + 2]!, base[i + 1]!) }
  return s.mesh
}
/** A cut stone of light in a fine hoop. */
export function markerBeacon(color: Rgb): KitMesh {
  const s = new Shape(), r = 0.09, tall = 0.15, pale = mix(color, [1, 1, 1], 0.55)
  for (const y of [-1, 1]) for (let i = 0; i < 6; i++) { const a = i / 6 * 2 * Math.PI, b = (i + 1) / 6 * 2 * Math.PI, m = (a + b) / 2; s.quad([[Math.cos(a) * r, 0, Math.sin(a) * r], [Math.cos(b) * r, 0, Math.sin(b) * r], [0, y * tall, 0], [0, y * tall, 0]], [Math.cos(m), y * 0.6, Math.sin(m)], tint(i % 2 ? color : pale, y > 0 ? 1.05 : 0.85)) }
  s.arc(0.17, 0.19, -0.012, 0.012, 0, 2 * Math.PI, 18, color, '')
  return s.mesh
}
