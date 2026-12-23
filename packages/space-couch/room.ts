// The Space Couch living room (t-050): a red couch, a TV, a warm lamp, and a
// ceiling that was never meant to open. Room-local metres: the doorway is the
// origin, x to the right of someone walking in, y up, z into the room. The
// couch faces the far wall. Everything stands in one mesh per thing that
// moves on its own, already lit.
import { Sculpt, add, clamp, dot, fbm, hex, mix, noise, seeded, smooth, sub, times, unit } from './sculpt.ts'
import type { Light, MeshData, Paint, Rgb, Vec3 } from './sculpt.ts'

export const ROOM = { halfWidth: 4, depth: 8.4, height: 3, wall: 0.3, doorWidth: 2.2, doorHeight: 2.9 }
/** The middle of the couch's floor: the origin of everything that flies. */
export const COUCH: Vec3 = [-0.45, 0, 4.1]
export const SEATS = [-0.74, 0, 0.74] as const
/** Couch-local places. The rider sits by the right arm, where the secret is. */
export const COUCH_SHAPE = { width: 2.78, depth: 1, seat: 0.46, back: 1.02, arm: 1.25, armWidth: 0.28, armHeight: 0.66, armFront: 0.44, armBack: -0.42 }
export const RIDER = { x: SEATS[2], z: 0.02, eyes: 1.2 }
/** The lid is the arm's own top, hinged on its outer edge. */
export const LID = { hinge: [COUCH_SHAPE.arm + COUCH_SHAPE.armWidth / 2, COUCH_SHAPE.armHeight, 0.08] as Vec3, width: COUCH_SHAPE.armWidth, length: 0.56, open: 1.95 }
export const CONSOLE = {
  launch: [COUCH_SHAPE.arm, COUCH_SHAPE.armHeight - 0.005, 0.25] as Vec3, launchRadius: 0.07,
  side: [COUCH_SHAPE.arm, COUCH_SHAPE.armHeight + 0.012, 0.115] as Vec3, sideSize: [0.2, 0.05] as [number, number],
  screen: [COUCH_SHAPE.arm, COUCH_SHAPE.armHeight + 0.03, -0.04] as Vec3, screenSize: 0.2, screenTilt: 0.5,
}
export const TV = { at: [-0.1, 1.53, ROOM.depth - 0.13] as Vec3, size: [2.3, 1.4375] as [number, number] }
/** Standing up puts you here, couch-local: in front of the cushion. */
export const STAND: Vec3 = [RIDER.x, 0, 1.05]
/** Half-lengths of the rug: wide enough for the lamp and the table, short enough to look down past. */
export const RUG = { x: 2.05, z: 1.12, at: 0.1 }
/** Someone walking in arrives here, room-local, and walks out past this line. */
export const ENTRY_Z = 1.1
export const EXIT_Z = 0.55

const RED: Rgb = hex('#b0142c'), WALNUT = hex('#7a4a2b'), TEAL = hex('#2f7f86'), CREAM = hex('#efe3c8'), BRASS = hex('#d6a24a'), MUSTARD = hex('#dba236')
const LAMP: Vec3 = [-2.35, 1.72, 3.75]
const WINDOW = { x: ROOM.halfWidth, y: 1.6, z: 4.9, width: 2.3, height: 1.35 }

const inRoom = (p: Vec3) => {
  const { halfWidth: w, depth: d, height: h } = ROOM
  const near = (gap: number) => 0.62 + 0.38 * smooth(0, 0.55, gap)
  return near(p[1]) * near(h - p[1]) * near(w - Math.abs(p[0])) * near(d - p[2]) * near(p[2] + 0.1)
}
/** A lamp, a late sun through the window and the room's own bounce. */
export const roomLight: Light = (p, n, c) => {
  const lamp = sub(LAMP, p), far = Math.hypot(...lamp), glow = Math.max(0, dot(n, unit(lamp)) * 0.75 + 0.25) * 1.5 / (0.55 + far * far * 0.36)
  const day = sub([WINDOW.x, WINDOW.y + 0.3, WINDOW.z], p), away = Math.hypot(...day), sun = Math.max(0, dot(n, unit(day)) * 0.8 + 0.2) * 1.5 / (1.2 + away * away * 0.3)
  const sky = 0.46 + 0.14 * n[1], shade = inRoom(p)
  return [c[0] * (sky * 1.02 + glow * 1.05 + sun * 0.95) * shade, c[1] * (sky * 0.95 + glow * 0.78 + sun * 0.9) * shade, c[2] * (sky * 0.98 + glow * 0.5 + sun * 0.84) * shade]
}
/** Outdoors on a clear late afternoon. */
const SUN: Vec3 = unit([0.55, 0.62, 0.35])
export const dayLight: Light = (_p, n, c) => {
  const sun = Math.max(0, dot(n, SUN)), sky = 0.5 + 0.18 * n[1]
  return [c[0] * (sky + sun * 0.62), c[1] * (sky + sun * 0.56), c[2] * (sky * 1.12 + sun * 0.42)]
}
/** The couch's own light: it has to look right on the rug and against the stars. */
export const couchLight: Light = (p, n, c) => {
  const key = Math.max(0, dot(n, unit([-0.55, 0.8, 0.3]))), fill = Math.max(0, dot(n, unit([0.7, 0.25, 0.6])))
  // Creases: near the floor, and down between the cushions and the arms.
  const floor = 0.55 + 0.45 * smooth(0, 0.35, p[1]), gap = Math.min(...[-1.11, -0.37, 0.37, 1.11].map(x => Math.abs(p[0] - x)))
  const crease = p[1] > 0.3 && p[1] < 1 ? 0.6 + 0.4 * smooth(0, 0.09, gap) : 1, k = (0.4 + 0.1 * n[1]) * floor * crease
  return [c[0] * (k + key * 0.72 * crease + fill * 0.16), c[1] * (k + key * 0.62 * crease + fill * 0.17), c[2] * (k + key * 0.48 * crease + fill * 0.24)]
}

const wood = (tone: Rgb, along: 0 | 1 | 2, plank = 0.18): Paint => p => {
  const across = along === 0 ? p[2] : p[0], board = Math.floor(across / plank), grain = noise([p[0] * (along === 0 ? 2 : 22), p[1] * (along === 1 ? 2 : 22), p[2] * (along === 2 ? 2 : 22)], board)
  return times(tone as Vec3, 0.78 + 0.22 * noise([board * 3.7, 0, 0], 5) + 0.18 * grain)
}
const fabric = (tone: Rgb): Paint => p => times(tone as Vec3, 0.9 + 0.2 * noise([p[0] * 34, p[1] * 34, p[2] * 34], 3))

/** The couch, rug, lamp and side table: everything that leaves with you. Couch-local. */
export function couchMesh(coarse = false): MeshData {
  const s = new Sculpt(couchLight, coarse), { arm, armWidth, armHeight, back } = COUCH_SHAPE, red = fabric(RED), deep = fabric([0.5, 0.05, 0.11])
  // Rug: a launch pad to anyone who looks twice.
  const rings = [hex('#8f2f2a'), CREAM, TEAL, MUSTARD, hex('#8f2f2a'), CREAM, hex('#d9603f')]
  const oval = (inner: number, outer: number, y: number, yOut: number, paint: Paint, up: Vec3 | undefined, rows = 3) =>
    s.sheet(Array.from({ length: rows + 1 }, (_, i) => i / rows), Array.from({ length: 65 }, (_, i) => i / 64), (u, v) => { const a = v * 2 * Math.PI, k = inner + (outer - inner) * u; return [Math.cos(a) * RUG.x * k, y + (yOut - y) * u, RUG.at + Math.sin(a) * RUG.z * k] }, paint, up ? { flat: up } : { out: p => [p[0], -0.4, p[2]] })
  rings.forEach((tone, i) => oval(i / rings.length, (i + 1) / rings.length, 0.022, 0.022, p => times(tone as Vec3, 0.84 + 0.24 * noise([p[0] * 26, 0, p[2] * 26], 9)), [0, 1, 0]))
  // Its underside, for the neighbours: a tidy little hull.
  oval(0.995, 1, -0.09, 0.022, [0.3, 0.27, 0.27], undefined, 1)
  oval(0.5, 0.995, -0.32, -0.09, [0.42, 0.44, 0.5], undefined)
  // Feet, plinth, seat cushions, back cushions and arms.
  for (const x of [-1.22, 1.22]) for (const z of [-0.36, 0.38]) s.cylinder(0.022, 0.034, 0.12, [x, 0.08, z], WALNUT, 10)
  s.box([2.5, 0.2, 0.86], [0, 0.23, 0], deep, { round: 0.05, steps: 6 })
  for (const x of SEATS) {
    s.box([0.73, 0.2, 0.8], [x, 0.385, 0.06], red, { round: 0.075, puff: 0.035, steps: 7 })
    s.within({ at: [x, 0.71, -0.3], pitch: 0.17 }, () => {
      s.box([0.73, 0.56, 0.2], [0, 0, 0], red, { round: 0.085, puff: 0.05, steps: 7 })
      for (const bx of [-0.18, 0.18]) for (const by of [-0.11, 0.12]) s.ball([0.02, 0.02, 0.012], [bx, by, 0.142], [0.42, 0.03, 0.08], 5, 8)
    })
  }
  s.within({ at: [0, 0.6, -0.42], pitch: 0.1 }, () => s.box([2.6, 0.84, 0.13], [0, 0, 0], deep, { round: 0.06, steps: 8 }))
  // The left arm is honest. The right one is a box with its top off: the lid is its own mesh.
  s.box([armWidth, armHeight - 0.14, 0.92], [-arm, 0.14 + (armHeight - 0.14) / 2, 0], red, { round: 0.085, puff: 0.012, steps: 6 })
  const top = armHeight - 0.075, inside: Rgb = [0.1, 0.11, 0.14]
  s.box([armWidth, top - 0.14, 0.92], [arm, 0.14 + (top - 0.14) / 2, 0], red, { round: 0.03, steps: 6 })
  s.box([armWidth, 0.075, 0.12], [arm, armHeight - 0.0375, 0.4], red, { round: 0.028, steps: 2 })
  s.box([armWidth, 0.075, 0.26], [arm, armHeight - 0.0375, -0.33], red, { round: 0.028, steps: 2 })
  for (const side of [-1, 1]) s.box([0.018, 0.068, 0.56], [arm + side * (armWidth / 2 - 0.009), armHeight - 0.041, 0.08], [0.4, 0.05, 0.1])
  s.box([armWidth - 0.03, 0.006, 0.55], [arm, top + 0.002, 0.08], inside)
  // Brass ring round the button.
  s.lathe([[0.1, 0], [0.098, 0.014], [0.08, 0.018], [0.076, 0.004]], [CONSOLE.launch[0], top + 0.004, CONSOLE.launch[2]], BRASS, 24)
  // A throw, a scatter cushion, the lamp and the table with the mug.
  s.within({ at: [-1.02, 0.62, -0.06], yaw: 0.5, roll: -0.35, pitch: -0.1 }, () => s.box([0.4, 0.4, 0.12], [0, 0, 0], p => p[0] * p[1] > 0 ? MUSTARD : times(MUSTARD as Vec3, 0.82), { round: 0.05, puff: 0.045, steps: 5 }))
  const lampAt = sub(LAMP, COUCH)
  s.cylinder(0.17, 0.15, 0.03, [lampAt[0], 0.04, lampAt[2] - 0.05], BRASS, 20)
  s.tube([[lampAt[0], 0.05, lampAt[2] - 0.05], [lampAt[0], 0.7, lampAt[2] - 0.05], [lampAt[0], 1.62, lampAt[2]]], 0.014, BRASS)
  s.within({ at: [-1.72, 0, -0.1] }, () => {
    for (const a of [0.5, 2.6, 4.7]) s.tube([[Math.cos(a) * 0.2, 0.02, Math.sin(a) * 0.2], [Math.cos(a) * 0.1, 0.46, Math.sin(a) * 0.1]], 0.014, WALNUT)
    s.lathe([[0, 0.47], [0.25, 0.47], [0.26, 0.485], [0.25, 0.5], [0, 0.5]], [0, 0, 0], wood(WALNUT, 0, 0.09), 28)
    s.lathe([[0, 0.505], [0.038, 0.505], [0.042, 0.59], [0.036, 0.59], [0.034, 0.52], [0, 0.52]], [0.09, 0, 0.06], CREAM, 16)
    s.torus(0.024, 0.006, [0.09, 0.55, 0.115], CREAM, 12, 6)
    s.box([0.15, 0.03, 0.21], [-0.07, 0.516, -0.05], TEAL, { round: 0.004 }).box([0.14, 0.026, 0.2], [-0.065, 0.545, -0.045], hex('#d9603f'), { round: 0.004 })
  })
  return s.mesh
}
/** What glows on the couch: the lampshade and the light in the seam. */
export function couchGlow(): MeshData {
  const s = new Sculpt(), at = sub(LAMP, COUCH)
  s.lathe([[0.2, -0.13], [0.14, 0.13]], at, p => mix([1, 0.72, 0.4], [1, 0.9, 0.68], clamp((p[1] - at[1]) * 3 + 0.5)), 24)
  s.lathe([[0.139, 0.129], [0.199, -0.13]], at, [1, 0.88, 0.62], 24)
  return s.mesh
}
/** The arm's top. Its hinge is the origin; closed, it lies toward -x. */
export function lidMesh(): MeshData {
  const { width, length } = LID, s = new Sculpt((p, n, c) => couchLight(add(p, LID.hinge), n, c))
  s.box([width, 0.075, length], [-width / 2, -0.036, 0], fabric(RED), { round: 0.028, steps: 5 })
  // Its underside, seen only once it is open: hazard stripes and a brass plate.
  for (let i = 0; i < 12; i++) s.box([width - 0.07, 0.004, (length - 0.08) / 12], [-width / 2, -0.076, -length / 2 + 0.04 + (length - 0.08) * (i + 0.5) / 12], i % 2 ? [1, 0.76, 0.12] : [0.12, 0.1, 0.09])
  return s.mesh
}
export function buttonMesh(): MeshData {
  const r = CONSOLE.launchRadius
  return new Sculpt((_p, n, c) => times(c as Vec3, 0.62 + 0.5 * Math.max(0, dot(n, unit([-0.3, 0.9, 0.2]))))).lathe([[r, -0.068], [r, 0.012], [r * 0.93, 0.024], [r * 0.7, 0.031], [0, 0.034]], [0, 0, 0], [1, 0.16, 0.12], 28).mesh
}

/** What the little screen and the side button are set in. Couch-local, up. */
export function housingMesh(): MeshData {
  const s = new Sculpt(couchLight), metal: Rgb = [0.17, 0.18, 0.21], [w, d] = CONSOLE.sideSize
  s.within({ at: add(CONSOLE.screen, [0, -0.012, -0.004]), pitch: -CONSOLE.screenTilt }, () => s.box([0.225, 0.018, 0.225], [0, 0, 0], metal, { round: 0.006 }))
  s.box([0.03, 0.09, 0.05], add(CONSOLE.screen, [0, -0.065, -0.03]), metal)
  s.box([w + 0.016, 0.08, d + 0.014], add(CONSOLE.side, [0, -0.0425, 0]), metal, { round: 0.006 })
  return s.mesh
}

/** The room itself, without its floor, its roof or its couch. Room-local. */
export function roomMesh(): MeshData {
  const s = new Sculpt(roomLight), { halfWidth: w, depth: d, height: h, doorWidth: dw, doorHeight: dh } = ROOM
  const steps = (a: number, b: number, gap = 0.4) => { const n = Math.max(1, Math.round(Math.abs(b - a) / gap)); return Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n) }
  // Walls: walnut panelling to the rail, paper above it.
  const panel = wood(WALNUT, 1, 0.24) as (p: Vec3, n: Vec3) => Rgb
  const paper: Paint = p => {
    if (p[1] < 0.95) return panel(p, [0, 0, 0])
    const u = (p[2] + p[0]) * 2.2, v = p[1] * 2.2, dot2 = Math.hypot(u - Math.round(u), v - Math.round(v))
    return dot2 < 0.2 ? mix(TEAL, CREAM, 0.24) : TEAL
  }
  const wall = (us: number[], vs: number[], at: (u: number, v: number) => Vec3, flat: Vec3) => s.sheet(us, vs, at, paper, { flat })
  const { width: ww, height: wh, y: wy, z: wz } = WINDOW, low = wy - wh / 2, high = wy + wh / 2
  wall(steps(0, d, 0.15), steps(0, h, 0.15), (u, v) => [-w, v, u], [1, 0, 0])
  // The window's wall, in four pieces round the opening.
  for (const [z0, z1, y0, y1] of [[0, wz - ww / 2, 0, h], [wz + ww / 2, d, 0, h], [wz - ww / 2, wz + ww / 2, 0, low], [wz - ww / 2, wz + ww / 2, high, h]] as const)
    wall(steps(z0, z1, 0.15), steps(y0, y1, 0.15), (u, v) => [w, v, u], [-1, 0, 0])
  wall(steps(-w, w, 0.15), steps(0, h, 0.15), (u, v) => [u, v, d], [0, 0, -1])
  for (const [x0, x1, y0] of [[-w, -dw / 2, 0], [dw / 2, w, 0], [-dw / 2, dw / 2, dh]] as const)
    wall(steps(x0, x1, 0.15), steps(y0, h, 0.15), (u, v) => [u, v, 0], [0, 0, 1])
  // Rail and skirting, on every wall but across the door and the window.
  for (const [y, t] of [[0.97, 0.05], [0.06, 0.12]] as const) {
    s.box([0.03, t, d], [-w + 0.015, y, d / 2], CREAM, { steps: 10 }); s.box([0.03, t, d], [w - 0.015, y - (y > 0.5 ? 0.06 : 0), d / 2], CREAM, { steps: 10 })
    s.box([2 * w, t, 0.03], [0, y, d - 0.015], CREAM, { steps: 10 })
    for (const side of [-1, 1]) s.box([w - dw / 2 - 0.1, t, 0.03], [side * (w + dw / 2 + 0.1) / 2, y, 0.015], CREAM, { steps: 5 })
  }
  for (const side of [-1, 1]) s.box([0.12, dh, 0.1], [side * (dw / 2 + 0.06), dh / 2, 0.02], WALNUT, { steps: 6 })
  s.box([dw + 0.24, 0.1, 0.12], [0, dh + 0.03, 0.02], WALNUT)
  // Window frame and curtains.
  for (const y of [low, high, wy]) s.box([0.09, 0.05, ww + 0.1], [w - 0.02, y, wz], CREAM)
  for (const z of [wz - ww / 2, wz, wz + ww / 2]) s.box([0.09, wh, 0.05], [w - 0.02, wy, z], CREAM)
  s.tube([[w - 0.12, high + 0.16, wz - ww / 2 - 0.4], [w - 0.12, high + 0.16, wz + ww / 2 + 0.4]], 0.016, BRASS)
  for (const side of [-1, 1]) s.sheet(steps(0, 0.62, 0.03), steps(low - 0.5, high + 0.15, 0.3), (u, v) => [w - 0.12 + 0.035 * Math.sin(u * 62), v, wz + side * (ww / 2 + 0.36 - u)], hex('#c9702f'), { out: () => [-1, 0, 0] })
  // The low sideboard under the TV, a record player and records.
  s.within({ at: [TV.at[0], 0, d - 0.28] }, () => {
    s.box([3.2, 0.42, 0.42], [0, 0.4, 0], wood(WALNUT, 0, 0.14), { round: 0.012, steps: 8 })
    for (const x of [-0.8, 0, 0.8]) { s.box([0.74, 0.34, 0.015], [x, 0.4, -0.215], wood(hex('#8c5833'), 0, 0.2), { steps: 3 }); s.cylinder(0.018, 0.018, 0.02, [x + 0.3, 0.4, -0.232], BRASS, 8) }
    for (const x of [-1.45, 1.45]) for (const z of [-0.14, 0.14]) s.cylinder(0.016, 0.024, 0.19, [x, 0.095, z], WALNUT, 8)
    s.box([0.44, 0.09, 0.34], [-1.32, 0.655, 0], hex('#d9603f'), { round: 0.015 }).disc(0.14, [-1.36, 0.706, 0], p => Math.hypot(p[0] + 1.36, p[2]) < 0.045 ? MUSTARD : [0.06, 0.06, 0.07], { rings: 5 })
    s.tube([[-1.16, 0.72, 0.1], [-1.18, 0.73, -0.02], [-1.27, 0.715, -0.07]], 0.006, BRASS)
    // A model rocket on a stand.
    s.lathe([[0.03, 0], [0.055, 0.1], [0.055, 0.2], [0.035, 0.3], [0, 0.38]], [1.42, 0.7, 0], p => p[1] > 0.98 ? RED : CREAM, 16)
    for (const a of [0.5, 2.6, 4.7]) s.box([0.012, 0.1, 0.05], [1.42 + Math.cos(a) * 0.065, 0.71, Math.sin(a) * 0.065], RED)
    s.cylinder(0.07, 0.05, 0.05, [1.42, 0.64, 0], WALNUT, 12)
  })
  s.box([TV.size[0] + 0.12, TV.size[1] + 0.12, 0.09], [TV.at[0], TV.at[1], d - 0.055], [0.07, 0.07, 0.08], { round: 0.02, steps: 3 })
  // Left wall: a shelf of books, a globe, and a sunburst clock.
  const random = seeded(12)
  s.within({ at: [-w + 0.17, 0, 6.35] }, () => {
    for (const y of [0.05, 0.5, 0.95, 1.4, 1.85]) s.box([0.3, 0.035, 1.5], [0, y, 0], wood(WALNUT, 2, 0.1), { steps: 3 })
    for (const z of [-0.76, 0.76]) s.box([0.3, 1.87, 0.035], [0, 0.94, z], wood(WALNUT, 1, 0.1), { steps: 4 })
    for (const y of [0.07, 0.52, 0.97, 1.42]) for (let z = -0.7; z < 0.62;) {
      const thick = 0.025 + random() * 0.035, tall = 0.24 + random() * 0.12
      if (random() > 0.12) s.box([0.2, tall, thick], [-0.02, y + tall / 2, z + thick / 2], times([RED, TEAL, MUSTARD, CREAM, hex('#4b4978'), hex('#d9603f')][Math.floor(random() * 6)]! as Vec3, 0.9))
      z += thick + 0.004
    }
    s.ball(0.13, [0.02, 2.05, -0.35], p => fbm(times(p, 9), 3, 4) > 0.52 ? hex('#6fa35c') : hex('#3b7fb5'), 12, 18).cylinder(0.07, 0.03, 0.05, [0.02, 1.89, -0.35], BRASS)
  })
  s.within({ at: [-w + 0.03, 2.05, 2.7] }, () => {
    for (let i = 0; i < 16; i++) { const a = i / 16 * 2 * Math.PI, l = i % 2 ? 0.42 : 0.3; s.box([0.012, 0.018, 0.018], [0, Math.cos(a) * l, Math.sin(a) * l], BRASS, { round: 0.004 }); s.tube([[0, Math.cos(a) * 0.12, Math.sin(a) * 0.12], [0, Math.cos(a) * l, Math.sin(a) * l]], 0.006, BRASS, 5) }
    s.ball([0.03, 0.14, 0.14], [0, 0, 0], WALNUT, 8, 18)
    s.box([0.008, 0.1, 0.012], [0.032, 0.05, 0], CREAM); s.box([0.008, 0.012, 0.07], [0.032, 0, 0.035], CREAM)
  })
  // Framed pictures beside the door and on the far wall.
  const frame = (at: Vec3, yaw: number, size: [number, number], art: Paint) => s.within({ at, yaw }, () => {
    s.box([size[0] + 0.06, size[1] + 0.06, 0.03], [0, 0, 0], WALNUT).sheet(steps(-size[0] / 2, size[0] / 2, 0.03), steps(-size[1] / 2, size[1] / 2, 0.03), (u, v) => [u, v, 0.017], art, { flat: [0, 0, 1] })
  })
  const planetPrint: Paint = p => { const r = Math.hypot(p[0], p[1]), ring = Math.abs(Math.hypot(p[0], (p[1] + p[0] * 0.3) * 3.4) - 0.31) < 0.03; return ring ? CREAM : r < 0.17 ? (Math.floor((p[1] + 1) / 0.055) % 2 ? hex('#d9603f') : MUSTARD) : hex('#1d2a4a') }
  const moonPrint: Paint = p => { const r = Math.hypot(p[0] + 0.05, p[1] - 0.14); return p[1] < -0.16 + 0.03 * Math.sin(p[0] * 9) ? hex('#8a7fa8') : r < 0.12 ? CREAM : mix(hex('#c9603f'), hex('#2b1f4d'), clamp((p[1] + 0.2) * 1.8)) }
  frame([-w + 0.03, 1.75, 4.2], Math.PI / 2, [0.6, 0.8], planetPrint)
  frame([2.35, 1.75, d - 0.03], Math.PI, [0.6, 0.8], moonPrint)
  frame([-2.6, 1.7, 0.03], 0, [0.8, 0.6], moonPrint)
  // A big plant by the window and one that has given up.
  const plant = (at: Vec3, size: number, leaves: number, tone: Rgb) => s.within({ at, scale: size }, () => {
    s.lathe([[0.12, 0], [0.17, 0.3], [0.15, 0.3], [0.14, 0.25], [0, 0.25]], [0, 0, 0], hex('#c9683f'), 16)
    for (let i = 0; i < leaves; i++) {
      const a = i * 2.4, reach = 0.3 + random() * 0.35, high = 0.6 + random() * 0.75
      s.sheet(steps(0, 1, 0.14), [-1, 0, 1], (t, v) => { const wide = 0.1 * Math.sin(Math.PI * clamp(t * 1.02)) * v, out = reach * t * t + 0.02, up = 0.25 + high * Math.sin(t * 2) * 0.8; return [Math.cos(a) * out - Math.sin(a) * wide, up - Math.abs(v) * 0.02, Math.sin(a) * out + Math.cos(a) * wide] }, times(tone as Vec3, 0.75 + random() * 0.4), { out: () => [0, 1, 0] })
      s.sheet(steps(0, 1, 0.14), [-1, 0, 1], (t, v) => { const wide = 0.1 * Math.sin(Math.PI * clamp(t * 1.02)) * v, out = reach * t * t + 0.02, up = 0.245 + high * Math.sin(t * 2) * 0.8; return [Math.cos(a) * out - Math.sin(a) * wide, up - Math.abs(v) * 0.02, Math.sin(a) * out + Math.cos(a) * wide] }, times(tone as Vec3, 0.55), { out: () => [0, -1, 0] })
    }
  })
  plant([3.45, 0, 7.4], 1.25, 13, hex('#4c8a4b'))
  plant([-3.4, 0, 0.75], 0.85, 8, hex('#5f8f4a'))
  // Under the rug: the bay the couch goes up from.
  const bay = (k: number, a: number): Vec3 => [COUCH[0] + Math.cos(a) * RUG.x * k, 0.012, COUCH[2] + RUG.at + Math.sin(a) * RUG.z * k]
  s.sheet([0, 0.45, 0.9], Array.from({ length: 49 }, (_, i) => i / 48), (k, v) => bay(k, v * 2 * Math.PI), [0.07, 0.075, 0.1], { flat: [0, 1, 0] })
  for (let i = 0; i < 28; i++) s.sheet([0.9, 0.985], [i / 28, (i + 0.5) / 28, (i + 1) / 28], (k, v) => bay(k, v * 2 * Math.PI), i % 2 ? [1, 0.76, 0.12] : [0.12, 0.1, 0.09], { flat: [0, 1, 0] })
  return s.mesh
}
export function floorMesh(): MeshData {
  const { halfWidth: w, depth: d } = ROOM, n = 54, m = 54
  return new Sculpt(roomLight).sheet(Array.from({ length: n + 1 }, (_, i) => -w - 0.1 + (2 * w + 0.2) * i / n), Array.from({ length: m + 1 }, (_, i) => -0.4 + (d + 0.5) * i / m), (u, v) => [u, 0, v], p => {
    // Its light is worked out here: a floor lies in its own corner.
    const board = Math.floor(p[0] / 0.16), end = Math.floor((p[2] + (board % 3) * 0.7) / 2.1)
    return times(hex('#a06a3c') as Vec3, 1.3 * (0.82 + 0.3 * noise([board * 5.3, end * 3.1, 0], 8) + 0.1 * noise([p[0] * 20, 0, p[2] * 2], 4)))
  }, { flat: [0, 1, 0] }).mesh
}
/** One half of the ceiling with the roof above it, hinged at the eaves. The hinge is the origin; `side` is -1 for the left half. */
export function roofMesh(side: -1 | 1): MeshData {
  const { halfWidth: w, depth: d, height: h, wall } = ROOM, over = w + wall
  const s = new Sculpt((p, n, c) => {
    const room: Vec3 = [p[0] + side * over, p[1] + h, p[2]]
    return n[1] < -0.5 && p[1] < 0.03 ? roomLight([room[0], h - 0.6, room[2]], n, c) : dayLight(room, n, c)
  })
  const x0 = -side * over, thick = 0.12, n = 16
  const us = Array.from({ length: n + 1 }, (_, i) => x0 * i / n), vs = Array.from({ length: n + 1 }, (_, i) => -wall + (d + 2 * wall) * i / n)
  s.sheet(us, vs, (u, v) => [u, 0, v], p => Math.abs(p[2] - Math.round(p[2] / 1.4) * 1.4) < 0.05 ? times(CREAM as Vec3, 0.84) : CREAM, { flat: [0, -1, 0] })
  // The edge nobody was supposed to see.
  for (let i = 0; i < 40; i++) { const long = (d + 2 * wall) / 40, from = -wall + long * i; s.sheet([from, from + long], [0, thick], (u, v) => [x0, v, u], i % 2 ? [1, 0.76, 0.12] : [0.1, 0.09, 0.09], { flat: [-side, 0, 0] }) }
  for (const z of [0.6, 3, 5.4, 7.8]) s.box([0.1, 0.05, 0.3], [x0 + side * 0.1, thick - 0.01, z], [1, 0.3, 0.2])
  // Tiles outside, up to the ridge.
  const ridge = 1.5
  s.sheet(Array.from({ length: 13 }, (_, i) => i / 12), Array.from({ length: 21 }, (_, i) => i / 20), (u, v) => [side * 0.35 + (x0 - side * 0.35) * u, 0.02 + ridge * u, -wall - 0.25 + (d + 2 * wall + 0.5) * v], p => times(hex('#9c4a34') as Vec3, 0.75 + 0.4 * noise([p[1] * 9, 0, p[2] * 3], 6)), { out: () => [0, 1, 0] })
  for (const z of [-wall, d + wall]) s.sheet([0, 1], [0, 1], (u, v) => [x0 * u, v * ridge * u, z], CREAM, { flat: [0, 0, z < 0 ? -1 : 1] })
  return s.mesh
}
/** Solid boxes for walking: [size, centre], room-local. The couch comes last, and is stepped through when you sit. */
export function roomSolids(): { walls: [Vec3, Vec3][]; couch: [Vec3, Vec3] } {
  const { halfWidth: w, depth: d, height: h, doorWidth: dw, wall: t } = ROOM, side = w - dw / 2
  return {
    walls: [
      [[t, h, d + 2 * t], [-w - t / 2, h / 2, d / 2]], [[t, h, d + 2 * t], [w + t / 2, h / 2, d / 2]], [[2 * w + 2 * t, h, t], [0, h / 2, d + t / 2]],
      [[side, h, t], [-w + side / 2, h / 2, -t / 2]], [[side, h, t], [w - side / 2, h / 2, -t / 2]],
      [[3.2, 0.9, 0.5], [TV.at[0], 0.45, d - 0.25]], [[0.36, 2, 1.6], [-w + 0.18, 1, 6.35]], [[0.6, 1.4, 0.6], [3.45, 0.7, 7.4]], [[0.5, 1.2, 0.5], [-3.4, 0.6, 0.75]],
    ],
    couch: [[COUCH_SHAPE.width, 1, COUCH_SHAPE.depth], [COUCH[0], 0.5, COUCH[2]]],
  }
}
