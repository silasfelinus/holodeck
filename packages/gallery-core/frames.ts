// Frames round the gallery's screens, and what holds the floating ones up
// (t-032 Phase 3). A frame is a moulding: a line of points from the picture's
// edge outwards, carried round its four sides with mitred corners, so one
// style fits a picture of any size without stretching. Every frame in sight is
// part of one mesh. Pure; the same screen always has the same frame.
import { Shape, cross, mix, rgb, tint, unit } from './kit.ts'
import type { KitMesh, Rgb, Vec3 } from './kit.ts'
import { ENVIRONMENTS } from './environments.ts'
import type { FrameStyle, FrameChoice, GalleryEnvironment, GalleryLayout, GalleryTier, SurfacePose } from './screens.ts'

/** The Dark room's own colours, as Phase 1 had them. */
export const DARK_ROOM = { frame: rgb('#1b1d33'), accent: rgb('#46bfbd') }
export function surroundings(environment: GalleryEnvironment): { frame: Rgb; accent: Rgb; ambient: Rgb } {
  if (environment === 'void') return { ...DARK_ROOM, ambient: [1, 1, 1] }
  const { frame, accent, ambient } = ENVIRONMENTS[environment]
  return { frame: [...frame], accent: [...accent], ambient: [...ambient.color] }
}

const GOLD = rgb('#d9a441'), WOODS = [rgb('#a9713f'), rgb('#6d4327'), rgb('#caa06c')], MAT = rgb('#f4f0e6'), INK = rgb('#23232b')
/** out: share of the frame's width from the picture's edge. depth: metres towards the visitor. lit: drawn as light, not shaded. */
type Step = { out: number; depth: number; color: Rgb; lit?: boolean }
type Moulding = { wide: number; steps: Step[] }

function moulding(style: FrameStyle, seed: number, frame: Rgb, accent: Rgb): Moulding {
  const wood = WOODS[seed % WOODS.length]!, dark = tint(frame, 1.5), bright = mix(accent, [1, 1, 1], 0.2)
  switch (style) {
    case 'slim': return { wide: 0.55, steps: [{ out: 0, depth: 0.014, color: mix(frame, [1, 1, 1], 0.16) }, { out: 0.3, depth: 0.026, color: dark }, { out: 1, depth: 0.026, color: frame }] }
    case 'mount': return { wide: 1.25, steps: [{ out: 0, depth: 0.004, color: MAT }, { out: 0.68, depth: 0.004, color: INK }, { out: 0.68, depth: 0.04, color: INK }, { out: 1, depth: 0.04, color: INK }] }
    case 'gilded': return { wide: 1.2, steps: [{ out: 0, depth: 0.012, color: tint(GOLD, 0.72) }, { out: 0.16, depth: 0.034, color: GOLD }, { out: 0.36, depth: 0.012, color: tint(GOLD, 0.8) }, { out: 0.7, depth: 0.066, color: tint(GOLD, 1.12) }, { out: 1, depth: 0.03, color: GOLD }] }
    case 'timber': return { wide: 0.9, steps: [{ out: 0, depth: 0.01, color: tint(wood, 0.7) }, { out: 0.12, depth: 0.04, color: wood }, { out: 0.88, depth: 0.046, color: wood }, { out: 1, depth: 0.03, color: tint(wood, 0.85) }] }
    case 'shadow-box': return { wide: 0.7, steps: [{ out: 0, depth: 0, color: tint(mix(frame, INK, 0.5), 0.8) }, { out: 0, depth: 0.085, color: accent, lit: true }, { out: 0.14, depth: 0.085, color: dark }, { out: 1, depth: 0.085, color: frame }] }
    case 'glow': return { wide: 0.75, steps: [{ out: 0, depth: 0.01, color: tint(frame, 0.8) }, { out: 0.36, depth: 0.02, color: bright, lit: true }, { out: 0.7, depth: 0.02, color: tint(frame, 1.2) }, { out: 1, depth: 0.012, color: frame }] }
    case 'studio': return { wide: 0.6, steps: [{ out: 0, depth: 0.012, color: tint(frame, 0.9) }, { out: 0.5, depth: 0.03, color: tint(frame, 1.9) }, { out: 1, depth: 0.022, color: frame }] }
    case 'beaded': return { wide: 0.8, steps: [{ out: 0, depth: 0.012, color: tint(frame, 1.1) }, { out: 0.2, depth: 0.004, color: frame }, { out: 1, depth: 0.004, color: frame }] }
  }
}
/** The frame's back stands this far behind the picture: against the wall, in the museum. */
const BACK = 0.075

/** A number for a screen, the same every time. */
export function screenSeed(id: string) { let h = 7; for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0; return (h ^ (h >>> 9)) >>> 0 }

const MUSEUM: Record<GalleryTier, readonly FrameStyle[]> = { giant: ['gilded'], midsize: ['gilded', 'timber', 'shadow-box'], small: ['mount', 'timber', 'slim', 'mount'], auxiliary: ['mount', 'slim', 'timber'] }
const AROUND: Record<GalleryEnvironment, FrameStyle> = { void: 'studio', 'cosmic-void': 'shadow-box', 'oceanic-dream': 'beaded', psychedelia: 'beaded', 'cloud-kingdom': 'gilded', bioluminescence: 'glow', 'the-void': 'glow' }
/** The style a screen's frame has: the one chosen for all, or the one that suits the place. */
export function frameStyle(choice: FrameChoice, layout: GalleryLayout, environment: GalleryEnvironment, screen: Pick<SurfacePose, 'id' | 'tier'>): FrameStyle {
  if (choice !== 'matched') return choice
  // Beads want room: the Wall's screens stand too close for them.
  if (layout !== 'infinite-museum') return layout === 'wall-of-wonders' && AROUND[environment] === 'beaded' ? 'glow' : AROUND[environment]
  const list = MUSEUM[screen.tier]
  return list[screenSeed(screen.id) % list.length]!
}
/** How wide a frame is, metres: more for a bigger picture, and never more than the room beside it. */
export function frameWidth(pose: Pick<SurfacePose, 'width' | 'height'>, wide: number, most: number) {
  return Math.max(0.012, Math.min(most, wide * Math.min(0.12, 0.03 + 0.032 * Math.min(pose.width, pose.height))))
}
/** How much room a layout leaves beside a picture for half of the space between two of them. */
export function frameRoom(layout: GalleryLayout, spacing: number) { return layout === 'wall-of-wonders' ? Math.min(0.1, spacing / 2 - 0.004) : layout === 'infinite-museum' ? 0.105 : 0.12 }

export type FrameSetting = { choice: FrameChoice; layout: GalleryLayout; environment: GalleryEnvironment; spacing: number }
const SIDES = [{ n: [0, 1], light: 1.12 }, { n: [1, 0], light: 0.9 }, { n: [0, -1], light: 0.74 }, { n: [-1, 0], light: 1 }] as const

/** Round one picture, in its own plane: x right, y up, the visitor on the -z side. */
function surround(s: Shape, w: number, h: number, width: number, steps: readonly Step[], outside: Rgb, back = true) {
  const corner = (side: number, out: number, z: number): Vec3 => { const [sx, sy] = ([[-1, 1], [1, 1], [1, -1], [-1, -1]] as const)[side % 4]!; return [sx * (w / 2 + out), sy * (h / 2 + out), z] }
  SIDES.forEach(({ n, light }, i) => {
    for (let k = 0; k <= steps.length - 1; k++) {
      const a = steps[k]!, last = k === steps.length - 1, b = last ? { out: a.out, depth: -BACK } : steps[k + 1]!
      const ao = a.out * width, bo = b.out * width, run = bo - ao, rise = b.depth - a.depth
      if (Math.abs(run) + Math.abs(rise) < 1e-6) continue
      // Across the moulding and up it: its own way of facing, for the light and for which side is drawn.
      const normal = unit([n[0] * -rise, n[1] * -rise, -Math.abs(run)] as Vec3), face: Vec3 = Math.abs(run) < 1e-6 ? [n[0] * -Math.sign(rise), n[1] * -Math.sign(rise), 0] : normal
      const shade = a.lit ? 1 : 0.94 + (light - 0.94) * (0.35 + Math.min(1, Math.abs(rise) / (Math.abs(run) + 0.01)) * 0.9)
      s.quad([corner(i, ao, -a.depth), corner(i + 1, ao, -a.depth), corner(i + 1, bo, -b.depth), corner(i, bo, -b.depth)], face, tint(last ? outside : a.color, last ? light * 0.8 : shade))
    }
  })
  if (!back) return
  // The back, a little lighter towards the top: half the Dreamscape is seen from behind.
  const X = w / 2 + width, Y = h / 2 + width
  s.quad([[-X, -Y, BACK], [X, -Y, BACK], [X, Y, BACK], [-X, Y, BACK]], [0, 0, 1], [tint(outside, 0.6), tint(outside, 0.6), tint(outside, 0.95), tint(outside, 0.95)])
}
/** Beads threaded all round, no more than `most` whatever the size. */
function beads(s: Shape, w: number, h: number, width: number, color: (t: number) => Rgb, most = 36) {
  const around = 2 * (w + h) + 4 * width, gap = Math.max(width * 1.9, around / most), n = Math.max(8, Math.round(around / gap)), r = Math.min(width * 0.5, gap * 0.42), W = w + width, H = h + width
  for (let i = 0; i < n; i++) {
    let d = i / n * 2 * (W + H), x: number, y: number
    if (d < W) { x = -W / 2 + d; y = H / 2 } else if ((d -= W) < H) { x = W / 2; y = H / 2 - d } else if ((d -= H) < W) { x = W / 2 - d; y = -H / 2 } else { d -= W; x = -W / 2; y = -H / 2 + d }
    const c = color(i / n), tip: Vec3 = [x, y, -0.012 - r * 0.8], at = (k: number): Vec3 => [x + Math.cos(k * Math.PI / 2) * r, y + Math.sin(k * Math.PI / 2) * r, -0.004]
    for (let k = 0; k < 4; k++) { const m = (k + 0.5) * Math.PI / 2; s.quad([at(k), at(k + 1), tip, tip], [Math.cos(m), Math.sin(m), -0.8], tint(c, [1, 1.18, 0.86, 0.72][k]!)) }
  }
}
/** Bright brackets over the four corners. */
function brackets(s: Shape, w: number, h: number, width: number, color: Rgb) {
  const long = Math.min(w, h) * 0.16, z = -0.036
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const X = sx * (w / 2 + width), Y = sy * (h / 2 + width), x = X - sx * width * 0.8, y = Y - sy * width * 0.8
    s.quad([[X, Y, z], [X - sx * long, Y, z], [X - sx * long, y, z], [X, y, z]], [0, 0, -1], color)
    s.quad([[X, y, z], [x, y, z], [x, Y - sy * long, z], [X, Y - sy * long, z]], [0, 0, -1], color)
  }
}

export const MOUNTS = ['thrusters', 'coral', 'cloud', 'leaves'] as const
export type Mount = typeof MOUNTS[number]
/** What carries a floating screen in each of the places. */
export const MOUNT_OF: Record<GalleryEnvironment, Mount> = { void: 'thrusters', 'cosmic-void': 'thrusters', 'the-void': 'thrusters', 'oceanic-dream': 'coral', 'cloud-kingdom': 'cloud', psychedelia: 'leaves', bioluminescence: 'leaves' }
/** Behind and just under a screen, in its own plane. It never rises over the picture or hangs lower than `room`. */
export function mount(s: Shape, kind: Mount, w: number, h: number, room: number, frame: Rgb, accent: Rgb, seed: number) {
  const foot = -h / 2 - 0.02, k = room
  if (kind === 'thrusters') {
    const metal = mix(frame, [0.6, 0.6, 0.72], 0.35)
    s.box([0, foot + k * 0.3, 0.14], [w * 0.32, k * 0.14, 0.04], metal)
    for (const x of [-w * 0.3, w * 0.3]) {
      s.tube(x, 0.14, foot - k * 0.35, foot + k * 0.55, k * 0.26, k * 0.36, metal, 7)
      s.disc(x, 0.14, foot + k * 0.55, k * 0.36, tint(metal, 1.1), 8)
      // The flame: bright at the nozzle, gone at the tip.
      for (let i = 0; i < 6; i++) { const a = i / 6 * 2 * Math.PI, b = (i + 1) / 6 * 2 * Math.PI, m = (a + b) / 2, r = k * 0.2; s.quad([[x + Math.cos(a) * r, foot - k * 0.35, 0.14 + Math.sin(a) * r], [x + Math.cos(b) * r, foot - k * 0.35, 0.14 + Math.sin(b) * r], [x, foot - k, 0.14], [x, foot - k, 0.14]], [Math.cos(m), -0.3, Math.sin(m)], [mix(accent, [1, 1, 1], 0.6), mix(accent, [1, 1, 1], 0.6), accent, accent]) }
    }
    return
  }
  const random = () => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8 & 0xffff) / 65536 }
  if (kind === 'coral') {
    const reds: Rgb[] = [[0.96, 0.42, 0.5], [1, 0.62, 0.4], [0.66, 0.46, 0.96]]
    for (const side of [-1, 1]) for (let i = 0; i < 4; i++) {
      const x = side * w * (0.5 - i * 0.075), c = reds[(seed + i) % 3]!, tall = k * (2.4 - i * 0.45) * (0.8 + random() * 0.4), lean = side * k * (0.5 - i * 0.2)
      const from: Vec3 = [x, foot - k * 0.55, 0.11], to: Vec3 = [x + lean, foot + tall, 0.12]
      s.bar(from, to, k * 0.09, tint(c, 0.8)); s.ball(to, [k * 0.17, k * 0.17, k * 0.12], tint(c, 1.15), 6, 4)
    }
    s.ball([0, foot - k * 0.2, 0.13], [w * 0.36, k * 0.42, 0.06], tint(mix(frame, reds[seed % 3]!, 0.45), 0.9), 10, 5)
    return
  }
  if (kind === 'cloud') {
    const n = Math.max(4, Math.min(8, Math.round(w / k / 1.6)))
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n * 2 - 1, r = k * (1.05 - 0.35 * t * t) * (0.85 + random() * 0.3); s.ball([t * w * 0.44, foot - k * 0.05 + (random() - 0.5) * k * 0.3, 0.16], [r * 1.25, Math.min(k * 0.8, r * 0.8), 0.12], mix([1, 0.95, 0.94], [0.93, 0.82, 0.86], random()), 8, 5) }
    return
  }
  // Leaves: fans of petals from the two lower corners, folded behind the picture.
  for (const side of [-1, 1]) for (let i = 0; i < 6; i++) {
    const a = 1.15 - i * 0.42, long = k * (3.1 - Math.abs(i - 2.5) * 0.35), x = side * (w / 2 - k * 0.5), y = foot + k * 0.9
    const up: Vec3 = [side * Math.cos(a), -Math.sin(a), 0], across = unit(cross(up, [0, 0, 1])), wide = long * 0.17, z = 0.1 + i * 0.006
    const p = (t: number, u: number): Vec3 => [x + up[0] * long * t + across[0] * wide * u, y + Math.max(-1.6 * k, up[1] * long * t) + across[1] * wide * u, z + 0.03 * t], c = mix(accent, i % 2 ? [1, 0.55, 0.82] : [0.3, 0.75, 0.7], 0.45)
    s.quad([p(0, 0), p(0.5, 1), p(1, 0), p(0.5, -1)], [0, 0, -1], [tint(c, 0.4), c, mix(c, [1, 1, 1], 0.35), tint(c, 0.8)], 1, undefined, true)
  }
}

/** Every frame, and in the Dreamscape every mount, as one mesh. */
export function buildFrames(poses: readonly SurfacePose[], setting: FrameSetting, mounts = false): KitMesh {
  const s = new Shape(n => 0.8 + 0.28 * n[1]), { frame, accent, ambient } = surroundings(setting.environment), room = frameRoom(setting.layout, setting.spacing), museum = setting.layout === 'infinite-museum'
  // The place's own light falls on wood and gold, a little; the museum has daylight of its own.
  const fall = (c: Rgb): Rgb => museum ? c : [c[0] * (0.45 + 0.55 * ambient[0]), c[1] * (0.45 + 0.55 * ambient[1]), c[2] * (0.45 + 0.55 * ambient[2])]
  for (const pose of poses) {
    const seed = screenSeed(pose.id), style = frameStyle(setting.choice, setting.layout, setting.environment, pose), base = museum ? INK : frame, m = moulding(style, seed, base, accent), width = frameWidth(pose, m.wide, room)
    s.at(pose.position, pose.yaw, () => {
      const steps = m.steps.map(p => p.lit ? p : { ...p, color: fall(p.color) })
      surround(s, pose.width, pose.height, width, steps, steps.at(-1)!.color)
      if (style === 'beaded') beads(s, pose.width, pose.height, width, setting.environment === 'psychedelia' ? rainbow : t => mix([0.93, 0.92, 1], accent, 0.35 + 0.35 * Math.sin(t * 40)))
      if (style === 'studio') brackets(s, pose.width, pose.height, width, accent)
      if (mounts && pose.tier !== 'auxiliary') mount(s, MOUNT_OF[setting.environment], pose.width, pose.height, Math.min(0.26, 0.05 + pose.height * 0.07), frame, accent, seed)
    }, pose.pitch)
  }
  return s.mesh
}
const RAINBOW: Rgb[] = [[1, 0.36, 0.55], [1, 0.6, 0.22], [1, 0.86, 0.3], [0.4, 0.86, 0.42], [0.25, 0.74, 0.92], [0.62, 0.42, 1]]
function rainbow(t: number): Rgb { const k = t * RAINBOW.length, i = Math.floor(k); return mix(RAINBOW[i % 6]!, RAINBOW[(i + 1) % 6]!, k - i) }

/** The lit border of the screen whose controls are open: over its frame and a little past it. */
export function buildOutline(pose: SurfacePose, setting: FrameSetting, color: Rgb): KitMesh {
  const s = new Shape(), { frame, accent } = surroundings(setting.environment), wide = frameWidth(pose, moulding(frameStyle(setting.choice, setting.layout, setting.environment, pose), 0, frame, accent).wide, frameRoom(setting.layout, setting.spacing))
  s.at(pose.position, pose.yaw, () => surround(s, pose.width, pose.height, Math.max(0.05, wide + 0.03), [{ out: 0, depth: 0.09, color, lit: true }, { out: 1, depth: 0.09, color, lit: true }], color, false), pose.pitch)
  return s.mesh
}
