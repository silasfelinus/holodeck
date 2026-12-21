// Floating Dreamscape (t-032 Phase 2): a gallery with no floor. Every screen
// floats round one home spot and faces it squarely, arranged as a sphere,
// stacked rings, a double spiral or drifting clusters. Each arrangement only
// says which directions it would like, in order; one placer gives every screen
// the first direction where nothing already placed is in the way, seen from
// the home spot. A fleet that does not fit at the chosen distance floats
// farther out, all together, until it does. Screens that do not overlap as seen from one point can never touch each other, so
// one test covers both. Pure and deterministic; local metres, y up, the
// visitor's feet at the origin facing +z.
import { aspectRatio, GALLERY_TIERS } from './screens.ts'
import type { Arrangement, GalleryConfig, GalleryScreen, GalleryTier, SurfacePose } from './screens.ts'

type Vec3 = [number, number, number]
/** Standing eye height at the home spot: the centre of every arrangement. */
export const DREAM_EYE = 1.65
/** Screens never float farther out than this, and flight stops at FLIGHT_RADIUS, inside the gallery's zone. */
export const MAX_SHELL = 24
export const FLIGHT_RADIUS = 30
/** Radius of the ring of light a visitor stands in. */
export const PERCH_RADIUS = 1.1
/** 16:9 width of each tier at scale 1, metres. */
export const DREAM_WIDTH: Record<GalleryTier, number> = { giant: 4.8, midsize: 2.6, small: 1.5, auxiliary: 0.9 }
/** The lectern floats lower and nearer than on the Wall of Wonders, below the giant screen. */
export const DREAM_BOARD = { position: [0, 0.92, 1.25] as Vec3, tilt: 1 }
/** The arch back to the hub hangs behind the home spot. */
export const DREAM_PORTAL: Vec3 = [0, 1.5, -3.6]

/** Somewhere to stand: the feet's spot, and what to look at on arrival. */
export type Perch = { id: string; label: string; position: Vec3; target: Vec3 }
export type DreamscapeLayout = {
  arrangement: Arrangement
  poses: SurfacePose[]
  /** Screens that found no room even at the farthest distance. */
  unplaced: string[]
  /** Distance the arrangement was built at: the chosen one, or farther when the fleet needed the room. */
  distance: number
  /** Nearest and farthest screen from the home spot, metres. */
  nearest: number; farthest: number
  /** The home spot first, then the others in the order "Next spot" visits them. */
  perches: Perch[]
}

const RAD = Math.PI / 180
const round = (n: number) => Math.round(n * 1000) / 1000
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export function direction(yaw: number, elevation: number): Vec3 {
  return [Math.cos(elevation) * Math.sin(yaw), Math.sin(elevation), Math.cos(elevation) * Math.cos(yaw)]
}

/** A rectangle floating at a direction, as the home spot sees it: half sizes are tangents (metres / distance). */
type Seen = { dir: Vec3; right: Vec3; up: Vec3; halfW: number; halfH: number; cone: number }
function seen(yaw: number, elevation: number, halfW: number, halfH: number): Seen {
  return {
    dir: direction(yaw, elevation), right: [Math.cos(yaw), 0, -Math.sin(yaw)],
    up: [-Math.sin(elevation) * Math.sin(yaw), Math.cos(elevation), -Math.sin(elevation) * Math.cos(yaw)],
    halfW, halfH, cone: Math.atan(Math.hypot(halfW, halfH)),
  }
}
/**
 * Whether two rectangles overlap as seen from the home spot, with `gap`
 * (a tangent) kept clear between them. Exact: b is projected onto a's own
 * plane, where straight edges stay straight, and the two convex shapes are
 * tested on their separating axes.
 */
export function overlaps(a: Seen, b: Seen, gap: number) {
  const cos = Math.max(-1, Math.min(1, dot(a.dir, b.dir)))
  if (Math.acos(cos) > a.cone + b.cone + Math.atan(gap)) return false
  const aw = a.halfW + gap / 2, ah = a.halfH + gap / 2, bw = b.halfW + gap / 2, bh = b.halfH + gap / 2
  const corners: [number, number][] = []
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
    const c: Vec3 = [0, 1, 2].map(i => b.dir[i]! + b.right[i]! * bw * sx + b.up[i]! * bh * sy) as Vec3
    const depth = dot(c, a.dir)
    // Partly behind a's plane: too wide to project, and too close to call clear.
    if (depth < 0.05) return true
    corners.push([dot(c, a.right) / depth, dot(c, a.up) / depth])
  }
  const mine: [number, number][] = [[-aw, -ah], [aw, -ah], [aw, ah], [-aw, ah]]
  const axes: [number, number][] = [[1, 0], [0, 1]]
  for (let i = 0; i < 4; i++) { const p = corners[i]!, q = corners[(i + 1) % 4]!; axes.push([q[1] - p[1], p[0] - q[0]]) }
  for (const [x, y] of axes) {
    let aMin = Infinity, aMax = -Infinity, bMin = Infinity, bMax = -Infinity
    for (const [px, py] of mine) { const v = px * x + py * y; aMin = Math.min(aMin, v); aMax = Math.max(aMax, v) }
    for (const [px, py] of corners) { const v = px * x + py * y; bMin = Math.min(bMin, v); bMax = Math.max(bMax, v) }
    if (aMax <= bMin || bMax <= aMin) return false
  }
  return true
}

/** depth: how much farther out than its shell the screen floats, 0 none. */
type Candidate = { yaw: number; elevation: number; depth?: number }
type Sized = { screen: GalleryScreen; width: number; height: number }
/**
 * Directions for one screen, best first. shrink: 1 at the chosen distance and
 * less as a big fleet is moved out, so the air between screens stays the same
 * in metres.
 */
type Directions = (item: Sized, radius: number, placed: readonly Seen[], shrink: number) => Iterable<Candidate>
/** The first giant stays in front, a little higher if it must clear the lectern; it is never pushed aside. */
const FRONT: readonly Candidate[] = [4, 7, 10, 13].map(e => ({ yaw: 0, elevation: e * Math.PI / 180 }))
const leading = (item: Sized) => item.screen.tier === 'giant' && item.screen.index === 0

/** Comfortable to look at without craning: nothing straight overhead or underfoot. */
const HIGHEST = 66 * RAD, LOWEST = -52 * RAD

function seeded(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Evenly all round: each screen takes the spot farthest from everything placed, leaning to the front. */
function sphere(density: number): Directions {
  // Denser gathers the sphere in toward the front half; sparse wraps it right round.
  const reach = lerp(180, 85, density) * RAD
  const points: { yaw: number; elevation: number; dir: Vec3; front: number }[] = []
  const N = 900
  for (let i = 0; i < N; i++) {
    const elevation = Math.asin(1 - 2 * (i + 0.5) / N), yaw = ((i * 137.50776405) % 360) * RAD
    if (elevation > HIGHEST || elevation < LOWEST) continue
    const dir = direction(yaw, elevation), front = Math.acos(Math.max(-1, Math.min(1, dir[2])))
    if (front <= reach) points.push({ yaw: yaw > Math.PI ? yaw - 2 * Math.PI : yaw, elevation, dir, front })
  }
  const lean: Record<GalleryTier, number> = { giant: 0.6, midsize: 0.35, small: 0.12, auxiliary: 0.04 }
  // Each point's clearance to its nearest neighbour, kept up to date as screens are placed.
  const clear = points.map(() => 2)
  let known = 0
  return function* (item, _radius, placed) {
    for (; known < placed.length; known++) {
      const s = placed[known]!
      points.forEach((p, i) => { clear[i] = Math.min(clear[i]!, Math.acos(Math.max(-1, Math.min(1, dot(p.dir, s.dir)))) - s.cone) })
    }
    if (leading(item)) { yield* FRONT; return }
    // Farthest from everything placed, less a little for being far from the front.
    const order = points.map((p, i) => ({ p, score: clear[i]! - lean[item.screen.tier] * p.front })).sort((a, b) => b.score - a.score)
    for (const { p } of order) yield p
  }
}

/** Level rings stacked above and below eye height, big screens on the middle one. */
function ring(density: number, sizes: readonly Sized[]): Directions {
  const reach = lerp(180, 100, density) * RAD
  const home: Record<GalleryTier, number> = { giant: 0, midsize: 0, small: 1, auxiliary: 2 }
  const tallest = (tier: GalleryTier) => sizes.reduce((h, s) => s.screen.tier === tier ? Math.max(h, s.height) : h, 0)
  const lead = Math.max(tallest('giant'), tallest('midsize')) || tallest('small') || tallest('auxiliary')
  const small = tallest('small') || tallest('auxiliary'), tiny = tallest('auxiliary') || small
  const share = new Map<GalleryTier, number>()
  for (const s of sizes) share.set(s.screen.tier, (share.get(s.screen.tier) ?? 0) + 1)
  // Rings with no room left for a size are not searched again for it.
  const full = new Set<string>()
  return function* (item, radius, _placed, shrink) {
    if (leading(item)) { yield* FRONT; return }
    const air = lerp(9, 2.5, density) * RAD * shrink
    const half = (h: number) => Math.atan(h / 2 / radius)
    // Heights of ring 0, 1, 2 and on: far enough apart that whole rings never touch.
    const levels = [4 * RAD, 4 * RAD + half(lead) + air + half(small)]
    while (levels.length < 14) levels.push(levels[levels.length - 1]! + half(levels.length === 2 ? small : tiny) + air + half(tiny))
    const base = 4 * RAD
    const { tier, index } = item.screen
    const evenly = (count: number, i: number) => {
      // Around the ring from the front, alternating sides, one share of the reach each.
      const step = 2 * reach / Math.max(count, 1), k = Math.ceil(i / 2)
      return (i % 2 ? 1 : -1) * k * step
    }
    const first = home[tier], count = share.get(tier)!
    // Small and auxiliary screens share out over the ring above and the ring below.
    const paired = first > 0
    const slot = paired ? Math.floor(index / 2) : index + (tier === 'midsize' ? 1 : 0)
    const slots = paired ? Math.ceil(count / 2) : (share.get('giant') ?? 0) + (share.get('midsize') ?? 0)
    const wanted = evenly(Math.max(slots, 1), slot)
    // Lower rings start half a step to each side, so the lectern in front costs them nothing.
    const between = (slot % 2 ? 1 : -1) * (Math.floor(slot / 2) + 0.5) * 2 * reach / Math.max(slots, 1)
    const order: { elevation: number; yaw: number }[] = []
    for (let level = first; level < levels.length; level++) {
      const signs = level === 0 ? [0] : index % 2 ? [-1, 1] : [1, -1]
      for (const sign of signs) order.push({ elevation: base + sign * (levels[level]! - base), yaw: level !== first ? 0 : sign < 0 ? between : wanted })
    }
    const step = 1.5 * RAD
    for (const { elevation, yaw } of order) {
      const key = item.width.toFixed(3) + 'x' + item.height.toFixed(3) + '@' + elevation
      if (elevation > HIGHEST || elevation < LOWEST || full.has(key)) continue
      for (let k = 0; k * step <= 2 * reach; k++) for (const side of k ? [1, -1] : [1]) {
        const y = yaw + side * k * step
        if (Math.abs(y) <= reach) yield { yaw: y, elevation }
      }
      full.add(key)
    }
  }
}

/** One ribbon of screens winding up to the left and down to the right of the giant, opening outward as it goes. */
function spiral(density: number, sizes: readonly Sized[]): Directions {
  const lead = sizes.reduce((h, s) => Math.max(h, s.height), 0)
  const typical = sizes.length ? sizes.reduce((sum, s) => sum + s.height, 0) / sizes.length : 1
  // Screens fill the ribbon outward: one size never fits nearer in than the last of its size did.
  const reached = new Map<string, number>()
  return function* (item, radius, _placed, shrink) {
    if (leading(item)) { yield* FRONT; return }
    // Each turn clears the giant's own turn, then keeps an even thread.
    const rise = Math.max(24 * RAD * shrink, Math.atan(lead / 2 / radius) + Math.atan(typical / radius) + lerp(12, 4, density) * RAD * shrink)
    const slope = rise / (2 * Math.PI), step = 0.8 * RAD
    const lean = item.screen.index % 2 ? 1 : -1
    const last = Math.max(HIGHEST - 4 * RAD, 4 * RAD - LOWEST) / slope
    const kind = item.width.toFixed(3) + 'x' + item.height.toFixed(3)
    for (let t = Math.max(step, (reached.get(kind) ?? 0) - 2 * item.width / radius); t <= last; t += step) for (const side of [lean, -lean]) {
      reached.set(kind, t)
      const elevation = 4 * RAD - side * t * slope
      if (elevation > HIGHEST || elevation < LOWEST) continue
      yield { yaw: side * t, elevation, depth: 0.16 * t / (2 * Math.PI) }
    }
  }
}

/** A few loose clouds of screens at different depths, each gathered round one of the larger ones. */
function cluster(density: number, sizes: readonly Sized[], seed: number): Directions {
  const random = seeded(seed)
  const leads = sizes.filter(s => s.screen.tier === 'giant' || s.screen.tier === 'midsize').length
  const count = Math.max(4, Math.min(8, leads || Math.ceil(sizes.length / 10)))
  const reach = lerp(165, 80, density) * RAD
  const anchors = Array.from({ length: count }, (_, i) => {
    const k = Math.ceil(i / 2), side = i % 2 ? 1 : -1
    return i === 0 ? { yaw: 0, elevation: 4 * RAD, depth: 0 } : {
      yaw: side * reach * k / Math.ceil((count - 1) / 2) + (random() - 0.5) * 10 * RAD,
      elevation: (i % 4 < 2 ? 1 : -1) * (8 + random() * 14) * RAD + 4 * RAD, depth: 0.08 + random() * 0.45,
    }
  })
  const typical = sizes.length ? sizes.reduce((sum, s) => sum + s.width, 0) / sizes.length : 1
  let followers = 0
  // Each screen keeps its own cloud and depth on every shell, whatever order the shells are tried in.
  const own = new Map<string, { anchor: number; turn: number; depth: number }>()
  return function* (item, radius) {
    if (leading(item)) { yield* FRONT; return }
    const { tier, index, id } = item.screen
    let mine = own.get(id)
    if (!mine) {
      const lead = tier === 'giant' ? index : tier === 'midsize' ? index + (sizes.some(s => s.screen.tier === 'giant') ? 1 : 0) : -1
      mine = { anchor: lead >= 0 ? lead % count : followers++ % count, turn: random() * 2 * Math.PI, depth: (random() - 0.35) * 0.3 }
      own.set(id, mine)
    }
    const depthOf = (a: { depth: number }) => Math.max(0, a.depth + (tier === 'giant' ? 0 : mine.depth))
    const tight = lerp(0.42, 0.2, density) * typical / radius
    for (let hop = 0; hop < count; hop++) {
      const anchor = anchors[(mine.anchor + hop) % count]!
      for (let k = 0; k < 420; k++) {
        const r = tight * Math.sqrt(k), angle = mine.turn + k * 2.39996
        const elevation = anchor.elevation + r * Math.sin(angle) * 0.75
        if (elevation > HIGHEST || elevation < LOWEST) continue
        yield { yaw: anchor.yaw + r * Math.cos(angle) / Math.cos(elevation), elevation, depth: depthOf(anchor) }
      }
    }
  }
}

function perches(nearest: number, farthest: number): Perch[] {
  // Inside the nearest screens, clear of the lectern in front and the arch behind; the last one looks at it all from outside.
  const r = Math.max(2.4, Math.min(7, nearest * 0.5)), lift = Math.min(2.2, nearest * 0.2)
  const front: Vec3 = [0, round(DREAM_EYE + Math.sin(4 * RAD) * nearest), round(nearest)]
  const at = (id: string, label: string, yaw: number, y: number): Perch =>
    ({ id, label, position: [round(Math.sin(yaw * RAD) * r), round(y), round(Math.cos(yaw * RAD) * r)], target: front })
  const out = Math.min(FLIGHT_RADIUS - 1.5, farthest + 5), away = direction(152 * RAD, 20 * RAD)
  return [
    { id: 'home', label: 'Home', position: [0, 0, 0], target: front },
    at('right', 'Right', 32, 0), at('high', 'High right', 118, lift), at('low', 'Low left', -118, -lift), at('left', 'Left', -32, 0),
    { id: 'overlook', label: 'Overlook', position: [round(away[0] * out), round(away[1] * out), round(away[2] * out)], target: [0, DREAM_EYE, 0] },
  ]
}

export function floatingDreamscape(config: GalleryConfig, screens: readonly GalleryScreen[], seed = 20261221): DreamscapeLayout {
  const { arrangement, distance, scale, density } = config.dreamscape
  const overrides = new Map(config.overrides.map(o => [o.screen, o]))
  const sizes: Sized[] = screens.map(screen => {
    // The same picture area for every shape, so a portrait screen is not a sliver.
    const ratio = aspectRatio(screen.aspect), area = DREAM_WIDTH[screen.tier] ** 2 * 9 / 16
    const s = scale * (overrides.get(screen.id)?.scale ?? 1)
    const height = Math.sqrt(area / ratio) * s
    return { screen, width: height * ratio, height }
  }).sort((a, b) => GALLERY_TIERS.indexOf(a.screen.tier) - GALLERY_TIERS.indexOf(b.screen.tier) || a.screen.index - b.screen.index)
  const attempt = (radius: number, partial: boolean) => {
    const shrink = distance / radius, gap = lerp(0.15, 0.03, density) * shrink
    const directions = arrangement === 'sphere' ? sphere(density) : arrangement === 'ring' ? ring(density, sizes)
      : arrangement === 'spiral' ? spiral(density, sizes) : cluster(density, sizes, seed)
    // The lectern and the arch are kept clear in every arrangement.
    const placed: Seen[] = [seen(0, -31 * RAD, 0.66, 0.27), seen(Math.PI, Math.atan2(DREAM_PORTAL[1] - DREAM_EYE, -DREAM_PORTAL[2]), 0.42, 0.42)]
    const spots: { item: Sized; yaw: number; elevation: number; radius: number }[] = [], unplaced: string[] = []
    for (const item of sizes) {
      let found = false
      for (const { yaw, elevation, depth } of directions(item, radius, placed, shrink)) {
        const r = Math.min(MAX_SHELL, radius * (1 + (depth ?? 0)))
        const view = seen(yaw, elevation, item.width / 2 / r, item.height / 2 / r)
        if (placed.some(other => overlaps(other, view, gap))) continue
        placed.push(view); spots.push({ item, yaw, elevation, radius: r })
        found = true
        break
      }
      if (found) continue
      if (!partial) return null
      unplaced.push(item.screen.id)
    }
    return { spots, unplaced }
  }
  // Start where the pictures could cover at most three quarters of the view all round, then move out until all fit.
  const area = sizes.reduce((sum, s) => sum + s.width * s.height, 0)
  let radius: number = Math.min(MAX_SHELL, Math.max(distance, Math.sqrt(area / (0.75 * 4 * Math.PI)))), result = attempt(radius, false)
  while (!result) {
    const next = Math.min(MAX_SHELL, radius * 1.12)
    result = attempt(next, next === radius)
    radius = next
  }
  const { spots, unplaced } = result
  const poses = spots.map(({ item, yaw, elevation, radius: out }): SurfacePose => {
    const [right, up, toward] = overrides.get(item.screen.id)?.offset ?? [0, 0, 0]
    const dir = direction(yaw, elevation), r = out - toward
    return {
      id: item.screen.id, tier: item.screen.tier,
      position: [round(dir[0] * r + Math.cos(yaw) * right), round(DREAM_EYE + dir[1] * r + up), round(dir[2] * r - Math.sin(yaw) * right)],
      yaw: round(Math.atan2(Math.sin(yaw), Math.cos(yaw))), pitch: round(elevation), width: round(item.width), height: round(item.height),
    }
  })
  const reach = poses.map(p => Math.hypot(p.position[0], p.position[1] - DREAM_EYE, p.position[2]))
  const nearest = reach.length ? round(Math.min(...reach)) : distance, farthest = reach.length ? round(Math.max(...reach)) : distance
  return { arrangement, poses, unplaced, distance: round(radius), nearest, farthest, perches: perches(nearest, farthest) }
}

/** Keep a flying visitor inside the space: a ball round the home spot's eye height. Returns the same point when inside. */
export function clampFlight(point: Vec3): Vec3 {
  const dx = point[0], dy = point[1] - DREAM_EYE, dz = point[2], d = Math.hypot(dx, dy, dz)
  if (d <= FLIGHT_RADIUS) return point
  const k = FLIGHT_RADIUS / d
  return [dx * k, DREAM_EYE + dy * k, dz * k]
}
/** Standing still: the head may lean about inside the ring of light, never leave it. */
export function clampPerch(point: Vec3, perch: Perch, eye = DREAM_EYE): Vec3 {
  const dx = point[0] - perch.position[0], dz = point[2] - perch.position[2], d = Math.hypot(dx, dz)
  const k = d > PERCH_RADIUS * 0.8 ? PERCH_RADIUS * 0.8 / d : 1
  return [perch.position[0] + dx * k, perch.position[1] + eye, perch.position[2] + dz * k]
}
const FLY_DEADZONE = 0.2
/**
 * One frame of optional thumbstick flight, metres: forward goes where the
 * visitor looks, up and down included, sideways strafes level. A constant
 * speed with no build-up or glide, which is the easier kind on the stomach.
 */
export function flyStep(axes: { x: number; y: number }, look: Vec3, metresPerSecond: number, seconds: number): Vec3 {
  if (![axes.x, axes.y, ...look, metresPerSecond, seconds].every(Number.isFinite) || seconds <= 0 || metresPerSecond <= 0) return [0, 0, 0]
  const push = Math.hypot(axes.x, axes.y), length = Math.hypot(...look), level = Math.hypot(look[0], look[2])
  if (push < FLY_DEADZONE || length < 1e-6) return [0, 0, 0]
  const speed = metresPerSecond * Math.min(1, (push - FLY_DEADZONE) / (1 - FLY_DEADZONE)) * Math.min(seconds, 0.1) / push
  const ahead = -axes.y * speed / length
  const side = level > 1e-6 ? axes.x * speed / level : 0
  return [look[0] * ahead + look[2] * side, look[1] * ahead, look[2] * ahead - look[0] * side]
}
