// Theatre screens for any music world (Conductor resonance-worlds t-020): which screens hang
// where, how a picture fits them, what the film's own light does to the place, and what
// follows a music video. A world only names the spots where a screen may hang; the poses and
// the frames round them are the Infinite Gallery's (packages/gallery-core). Pure: metres from
// the world's own middle, x east, y up, z north. apps/client/src/theatre.ts draws it.
import type { SurfacePose } from '../gallery-core/screens.ts'
import { GalleryTimeline } from '../gallery-core/timeline.ts'
import { defineEffect } from './effects.ts'
import type { Rgb } from './color.ts'
import { HERE, SCREEN_SHAPES } from './screenSettings.ts'
import type { ScreenAfter, ScreenSettings, ScreenSpot, Vec3, WorldScreens } from './screenSettings.ts'
import { ease, unit } from './spectrum.ts'

export type { Vec3 }

const AHEAD = 7.5
const tenth = (v: number) => Math.round(v * 10) / 10 + 0
/** A screen in front of somebody where they are: their eyes, and which way they look (0 is north). */
export function hereSpot(world: string, eyes: Vec3, yaw: number): string {
  const turned = Math.atan2(Math.sin(yaw), Math.cos(yaw))
  return `here:${world}:${eyes.map(tenth).join(',')},${Math.round(turned * 100) / 100 + 0}`
}
/** The spot somebody chose, or the world's first: a place of their own counts only in the world it was made in. */
export function spotFor(screens: WorldScreens, world: string, spot: string): ScreenSpot {
  const own = HERE.exec(spot)
  if (own && own[1] === world) {
    const [x, y, z, yaw] = own.slice(2).map(Number) as [number, number, number, number], eyes: Vec3 = [x, y, z]
    return { id: 'here', label: 'Where I put it', at: [x + Math.sin(yaw) * AHEAD, y + 0.9, z + Math.cos(yaw) * AHEAD], eyes, widest: 9, shapes: SCREEN_SHAPES, ring: { middle: [x, y + 0.9, z], radius: AHEAD } }
  }
  return screens.spots.find(s => s.id === spot) ?? screens.spots[0]!
}

const SHAPE = 16 / 9
const LEAST = 0.4
/** The wings are this much of the big one, and this far from it. */
const WING = 0.62, GAP = 0.035
const ROUND = 6
/** How wide the big screen is. */
export const screenWidth = (spot: ScreenSpot, size: number) => spot.widest * (LEAST + (1 - LEAST) * unit(size))
/** The largest picture of a shape in a box of 16 to 9: a film has no black bars, because its screen has its shape. */
export function pictureSize(aspect: number, width: number): { width: number; height: number } {
  const shape = Number.isFinite(aspect) && aspect > 0 ? Math.max(0.5, Math.min(3, aspect)) : SHAPE, height = width / SHAPE
  return shape >= SHAPE ? { width, height: width / shape } : { width: height * shape, height }
}
function hung(id: string, tier: SurfacePose['tier'], at: Vec3, eyes: Vec3, width: number, aspect: number): SurfacePose {
  const dx = at[0] - eyes[0], dy = at[1] - eyes[1], dz = at[2] - eyes[2]
  return { id, tier, position: at, yaw: Math.atan2(dx, dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)), ...pictureSize(aspect, width) }
}
/** Every screen, the big one first. `ground`: how high the floor is, which no screen hangs lower than. */
export function hangScreens(spot: ScreenSpot, settings: Pick<ScreenSettings, 'screenShape' | 'screenSize'>, aspect = SHAPE, ground?: (x: number, z: number) => number): SurfacePose[] {
  const shape = spot.shapes.includes(settings.screenShape) ? settings.screenShape : 'one', width = screenWidth(spot, settings.screenSize), { eyes } = spot
  /** Up, if need be, until it clears the floor by a hand. */
  const clear = ([x, y, z]: Vec3, wide: number): Vec3 => [x, ground ? Math.max(y, ground(x, z) + wide / SHAPE / 2 + 0.25) : y, z]
  if (shape === 'round' && spot.ring) {
    const { middle, radius } = spot.ring, wide = Math.min(width, 2 * radius * Math.tan(Math.PI / ROUND) * 0.9), first = Math.atan2(spot.at[0] - middle[0], spot.at[2] - middle[2])
    // They face somebody in the middle, whose eyes are as high as the ones the spot was made for.
    return Array.from({ length: ROUND }, (_, i) => { const a = first + i * 2 * Math.PI / ROUND, at = clear([middle[0] + Math.sin(a) * radius, middle[1], middle[2] + Math.cos(a) * radius], wide); return hung(i ? 'midsize-' + (i - 1) : 'giant-0', i ? 'midsize' : 'giant', at, [middle[0], eyes[1], middle[2]], wide, aspect) })
  }
  const at = clear(spot.at, width), big = hung('giant-0', 'giant', at, eyes, width, aspect)
  if (shape !== 'three') return [big]
  // On an arc round the same eyes, each turned to them, their near edges a little way off from the big one.
  const far = Math.hypot(at[0] - eyes[0], at[2] - eyes[2]), side = Math.atan(big.width / 2 / far) + Math.atan(big.width * WING / 2 / far) + GAP
  return [big, ...[-1, 1].map((s, i) => { const a = big.yaw + s * side; return hung('midsize-' + i, 'midsize', [eyes[0] + Math.sin(a) * far, at[1], eyes[2] + Math.cos(a) * far], eyes, width * WING, aspect) })]
}
/** All flat surfaces sample the same picture; only their local poses differ. */
export function projectionScreens(screens: WorldScreens, spot: ScreenSpot, settings: Pick<ScreenSettings, 'screenShape' | 'screenSize'> & { screen: boolean }, aspect: number, ground?: (x: number, z: number) => number, stereo = false): SurfacePose[] {
  const fixed = stereo ? undefined : screens.spots.find(p => p.id === screens.fixedSpot)
  if (!fixed) return hangScreens(spot, settings, aspect, ground)
  const [stage] = hangScreens(fixed, { ...settings, screenShape: 'one' }, aspect, ground)
  if (!settings.screen) return [stage!]
  const optional = hangScreens(spot, settings, aspect, ground)
  // Default stage and side wings already contain the same main panel; a portable
  // slot that lands right on the stage shouldn't stack coplanar quads either.
  return [stage!, ...optional
    .filter(p => Math.hypot(...p.position.map((v, i) => v - stage!.position[i]!)) > 0.75)
    .map(p => ({ ...p, id: 'mirror-' + p.id }))]
}

/** Where a ray meets one of the screens, in metres along it; Infinity when it goes past, or comes from behind. */
export function meetsScreen(pose: SurfacePose, from: Vec3, way: Vec3): number {
  const { across, up, face } = axes(pose), by = way[0] * face[0] + way[1] * face[1] + way[2] * face[2]
  if (by >= -1e-6) return Infinity
  const to = pose.position.map((p, i) => p - from[i]!) as Vec3, far = (to[0] * face[0] + to[1] * face[1] + to[2] * face[2]) / by
  if (far <= 0) return Infinity
  const hit = way.map((w, i) => w * far - to[i]!) as Vec3, dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  return Math.abs(dot(hit, across)) <= pose.width / 2 && Math.abs(dot(hit, up)) <= pose.height / 2 ? far : Infinity
}
/** Which way its right edge and its top are, and which way it faces: unit vectors. */
export function axes({ yaw, pitch }: Pick<SurfacePose, 'yaw' | 'pitch'>): { across: Vec3; up: Vec3; face: Vec3 } {
  const s = Math.sin(yaw), c = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch)
  // Seen from the front, right is to the right of whoever looks along the yaw. Its top leans to them.
  return { across: [c, 0, -s], up: [-s * sp, cp, -c * sp], face: [-s * cp, -sp, -c * cp] }
}

// ----- what the place does while something plays -----
/** Registered while a screen is on. They keep outside the picture, whose light nothing here touches. */
export const SCREEN_HALO = defineEffect({
  id: 'screen-halo', label: 'A soft light in the colours of the film breathes behind the screen', follows: 'The low end and the loudness of the film or the music.',
  channels: { glow: { mix: { low: 0.4, intensity: 0.5 }, up: 160, down: 700 } }, cost: { draws: 1, triangles: 12, particles: 0 },
})
export const SPARKS = 96
export const SCREEN_SPARKS = defineEffect({
  id: 'screen-sparks', label: 'Small lights leave the edges of the screen and drift away from it', follows: 'Cymbals, strings and voices: more of them, and faster, the more there is up high.',
  channels: { flow: { mix: { treble: 0.7, mid: 0.3 }, up: 400, down: 1600 } }, cost: { draws: 1, triangles: SPARKS * 2, particles: SPARKS },
})
export const SCREEN_EFFECTS = [SCREEN_HALO, SCREEN_SPARKS] as const
/** How much of everything else a world does while a film is on: with the lights all the way down, a little over half. */
export const hushOf = (dark: number, showing: number) => 1 - 0.45 * unit(dark) * unit(showing)

/** How fast the film's light on the place may change. A film may flash; the walls round it never do. */
const LIGHT_UP = 420, LIGHT_DOWN = 700, LIGHT_SOFT = 2200
/** Points of the picture that are looked at, across and down. */
export const LOOKS = [8, 5] as const
/** Left, right, top and bottom. */
const EDGES: readonly ((x: number, y: number) => boolean)[] = [x => x < 2, x => x >= LOOKS[0] - 2, (_x, y) => y < 1, (_x, y) => y >= LOOKS[1] - 1]
/** The light that a film throws on the place: its colour, eased, so that a cut is a change of light and a strobe is none at all. */
export class FilmLight {
  readonly tone: Rgb = [0, 0, 0]
  /** The same for each edge of the picture alone, for the light behind it: left, right, top, bottom. */
  readonly edges: [Rgb, Rgb, Rgb, Rgb] = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]]
  /** How far the picture is on, and with it how far the lights are down: 0 to 1. */
  showing = 0
  private wanted: Rgb[] = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]]
  /** What LOOKS points of the picture show now, as bytes, row by row from the top left. */
  sees(points: ArrayLike<number>) {
    const [w, h] = LOOKS
    if (points.length < w * h * 4) return
    this.wanted = [() => true, ...EDGES].map(counts => {
      const sum = [0, 0, 0]; let n = 0
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (counts(x, y)) { n++; for (let c = 0; c < 3; c++) sum[c]! += (points[(y * w + x) * 4 + c]! / 255) ** 2 }
      return sum.map(v => Math.sqrt(v / n)) as Rgb
    })
  }
  update(on: boolean, soft: boolean, deltaMs: number) {
    const dt = Math.max(0, Math.min(250, deltaMs))
    this.showing = ease(this.showing, on ? 1 : 0, dt, 900)
    if (!on && this.showing < 0.004) this.showing = 0
    ;[this.tone, ...this.edges].forEach((tone, i) => {
      for (let c = 0; c < 3; c++) { const goal = on ? this.wanted[i]![c]! : 0; tone[c] = ease(tone[c]!, goal, dt, soft ? LIGHT_SOFT : goal > tone[c]! ? LIGHT_UP : LIGHT_DOWN) }
    })
  }
}

// ----- one music video after another -----
/** Longer than this it was a film, an episode or a concert, and nothing follows by itself. */
export const MUSIC_VIDEO = 15 * 60
/** Which of a folder's videos comes when one ends: by the gallery's own shuffle, none twice until all have been. */
export class PlayOn {
  private folder = ''
  private bag: GalleryTimeline | null = null
  private readonly seed: () => number
  private clock = 0
  constructor(seed: () => number = () => Math.floor(Math.random() * 0xffffffff)) { this.seed = seed }
  next(library: string, ids: readonly string[], ended: string, after: ScreenAfter): string | null {
    const others = ids.filter(id => id !== ended)
    if (after === 'stop' || !others.length) return null
    if (after === 'next') { const at = ids.indexOf(ended); return ids[at + 1] ?? null }
    const folder = library + ':' + [...ids].sort().join()
    if (folder !== this.folder) { this.folder = folder; this.bag = new GalleryTimeline(ids.map(itemId => ({ libraryId: library, itemId })), this.seed() >>> 0, 1, this.clock, { minSeconds: 30, maxSeconds: 30, staticMode: true }) }
    const shown = () => this.bag!.snapshot().frames[0]?.image?.itemId ?? null
    // What was chosen by hand may be the next in the bag.
    if (shown() === ended || !shown()) this.bag!.next(0, ++this.clock)
    const pick = shown(); this.bag!.next(0, ++this.clock)
    return pick === ended ? others[0]! : pick
  }
}
