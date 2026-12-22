// Hanging the Infinite Museum (t-032): one fleet of screens for a building
// with no end. The screens hang in the place the visitor is in and in the
// room behind the nearest door; when a door closes behind the visitor, the
// pictures from that side are carried ahead and hung as a new exhibition. A
// place in sight is never touched, so nothing appears, moves or disappears
// while someone is looking. Pure and deterministic; poses are gallery-local.
import { aspectRatio, GALLERY_TIERS } from './screens.ts'
import type { GalleryConfig, GalleryScreen, GalleryTier, SurfacePose } from './screens.ts'
import { DOOR, HALL_HALF, ROOM, STOREY, VOID_HALF, WALL, museumHash, roomPartitions } from './museum.ts'
import type { MuseumPlan, Place, Vec3 } from './museum.ts'

/** 16:9 width of each tier at scale 1, metres. */
export const MUSEUM_WIDTH: Record<GalleryTier, number> = { giant: 6, midsize: 3.4, small: 2.2, auxiliary: 1.3 }
/** The tallest a picture may be: a room's walls are 4.9 m high. */
export const TALLEST = 4
export const WIDEST = 8
/** Picture surface to wall, leaving room for the frame behind it. */
export const OFF_WALL = 0.1
/** How much of the fleet a place takes: a hall more than half, so the first room beyond it still has something to show. */
export const SHARE = { hall: 0.6, room: 0.5 } as const
const GAP = { side: 0.3, widest: 0.9, above: 0.22 } as const
/** Height the middle of a picture hangs at, and the lowest its edge goes. */
const EYE_LINE = 1.7
const LOWEST = 0.5

/** A stretch of wall. `centre` is on its face at floor level; yaw as SurfacePose, so 0 is a wall north of the viewer. */
export type Stretch = {
  id: string; centre: Vec3; yaw: number; length: number; height: number
  /** How readily it is used: 1 first, small numbers only when the rest is full. */
  weight: number
  /** Only for the giant screens: hung across a corner of a hall's opening, high up. */
  giant?: boolean
  /** Has a mural painted on it. */
  mural?: boolean
}
export type SizedScreen = { screen: GalleryScreen; width: number; height: number }

const round = (n: number) => Math.round(n * 1000) / 1000
/** Picture area, square metres, that half a fleet can still hang in the smallest room. */
const MOST_AREA = 115
/** How big each screen is in the museum, wherever it hangs. A fleet too big for the rooms has smaller pictures, all by the same amount. */
export function museumSizes(config: GalleryConfig, screens: readonly GalleryScreen[]): SizedScreen[] {
  const own = new Map(config.overrides.map(o => [o.screen, o.scale]))
  const sized = (scale: number) => screens.map(screen => {
    // The same picture area for every shape, as in the Dreamscape.
    const ratio = aspectRatio(screen.aspect)
    let height = Math.sqrt(MUSEUM_WIDTH[screen.tier] ** 2 * 9 / 16 / ratio) * scale * (own.get(screen.id) ?? 1)
    height = Math.min(height, TALLEST, WIDEST / ratio)
    return { screen, width: round(height * ratio), height: round(height) }
  })
  const wanted = sized(config.museum.scale), area = wanted.reduce((sum, s) => sum + s.width * s.height, 0)
  return area <= MOST_AREA ? wanted : sized(config.museum.scale * Math.sqrt(MOST_AREA / area))
}

/** Every wall of a place that can carry pictures, best first. */
export function stretches(plan: MuseumPlan, place: Place): Stretch[] {
  const out: Stretch[] = [], height = STOREY - 0.35
  const face = WALL / 2 + OFF_WALL
  if (place.kind === 'hall') {
    const [cx, , cz] = place.centre
    // Across two corners of the opening, above the ground floor and clear of the stairs: the first is ahead and to the right of the way in.
    const reach = VOID_HALF - 2.6
    for (const side of [1, -1]) out.push({ id: 'corner' + side, centre: [cx + side * reach, STOREY + 0.55, cz + side * reach], yaw: round(side > 0 ? Math.PI / 4 : -3 * Math.PI / 4), length: 2 * Math.SQRT2 * (VOID_HALF - reach), height: TALLEST, weight: 1, giant: true })
    const from = DOOR.half + 0.35, to = HALL_HALF - 0.5, middle = (from + to) / 2, length = to - from
    for (let s = 0; s < plan.storeys; s++) for (const [name, yaw] of [['north', 0], ['east', Math.PI / 2], ['west', -Math.PI / 2], ['south', Math.PI]] as const) for (const side of [-1, 1]) {
      const id = name + s + (side < 0 ? 'l' : 'r')
      const mural = name !== 'north' && museumHash(plan.plan, place.key, id) % 5 < 2
      // Seen from inside, `side` 1 is to the right. The arch home takes the ground floor's south wall beside the door.
      const arch = name === 'south' && s === 0 && side < 0
      const at = arch ? 9.2 : middle, long = arch ? 4.6 : length
      const d = HALL_HALF - face, sin = Math.sin(yaw), cos = Math.cos(yaw)
      out.push({
        id, centre: [round(cx + sin * d + cos * side * at), s * STOREY, round(cz + cos * d - sin * side * at)], yaw, length: long, height,
        weight: mural ? 0.08 : s === 0 ? name === 'south' ? 0.5 : 1 : name === 'north' ? 0.9 : 0.6, mural,
      })
    }
    return out
  }
  const [cx, cy, cz] = place.centre, turn = place.axis === 'x' ? Math.PI / 2 : 0
  // u along the wing, v to its right for someone walking towards +u.
  const add = (id: string, u: number, v: number, facing: number, length: number, weight: number, tall = height) => {
    const yaw = Math.atan2(Math.sin(facing + turn), Math.cos(facing + turn))
    out.push({ id, centre: [round(cx + (place.axis === 'x' ? u : v)), cy, round(cz + (place.axis === 'x' ? -v : u))], yaw: round(yaw), length, height: tall, weight })
  }
  const partitions = roomPartitions(place), bays = place.style === 'bays'
  for (const side of [-1, 1]) {
    const v = side * (ROOM.half - face), facing = side * Math.PI / 2
    // Bays down one side, one long wall down the other.
    if (bays && side < 0) for (const [i, u, length] of [[0, -4.05, 3.4], [1, 0, 3.7], [2, 4.05, 3.4]] as const) add('side' + side + i, u, v, facing, length, 1)
    else add('side' + side, 0, v, facing, ROOM.length - 1, 1)
  }
  partitions.forEach((p, i) => { for (const way of [-1, 1]) add('wall' + i + way, p.u - way * (p.halfU + OFF_WALL), p.v, way < 0 ? Math.PI : 0, 2 * p.halfV - 0.3, bays ? 0.7 : 1, 3.4) })
  for (const end of [-1, 1]) for (const side of [-1, 1]) {
    const from = DOOR.half + 0.3, to = ROOM.half - 0.4
    add('end' + end + side, end * (ROOM.length / 2 - face), side * (from + to) / 2, end > 0 ? 0 : Math.PI, to - from, 0.6)
  }
  return out
}

type Column = { items: SizedScreen[]; width: number; height: number }
/** Pictures arranged on one stretch: stacked only as much as they must be to fit. */
function columns(items: readonly SizedScreen[], length: number, height: number): Column[] | undefined {
  const sorted = [...items].sort((a, b) => b.height - a.height || b.width - a.width || (a.screen.id < b.screen.id ? -1 : 1))
  const tallest = sorted[0]?.height ?? 0
  const most = height - LOWEST - 0.2
  if (tallest > most) return undefined
  for (const limit of [tallest, 2.1, 3, most]) {
    if (limit < tallest || limit > most) continue
    const out: Column[] = []
    for (const item of sorted) {
      const under = out.find(c => c.height + GAP.above + item.height <= limit && item.width <= c.width + 1e-6)
      if (under) { under.items.push(item); under.height += GAP.above + item.height } else out.push({ items: [item], width: item.width, height: item.height })
    }
    if (out.reduce((sum, c) => sum + c.width, 0) + (out.length - 1) * GAP.side <= length) return out
  }
  return undefined
}

/** Hang as many of these as there is room for, spread over the walls. */
export function hang(plan: MuseumPlan, place: Place, items: readonly SizedScreen[], offsets: ReadonlyMap<string, Vec3> = new Map()): { poses: SurfacePose[]; left: string[] } {
  const walls = stretches(plan, place), on = new Map(walls.map(w => [w, [] as SizedScreen[]])), left: string[] = []
  const load = (w: Stretch) => on.get(w)!.reduce((sum, i) => sum + i.width * i.height, 0) / (w.length * w.weight)
  const order = [...items].sort((a, b) => b.width * b.height - a.width * a.height || GALLERY_TIERS.indexOf(a.screen.tier) - GALLERY_TIERS.indexOf(b.screen.tier) || a.screen.index - b.screen.index)
  for (const item of order) {
    const corner = item.screen.tier === 'giant' ? walls.find(w => w.giant && !on.get(w)!.length && item.width <= w.length && item.height <= w.height) : undefined
    const wall = corner ?? walls.filter(w => !w.giant).map((w, i) => ({ w, i, load: load(w) + item.width * item.height / (w.length * w.weight) }))
      .sort((a, b) => a.load - b.load || a.i - b.i).find(({ w }) => columns([...on.get(w)!, item], w.length, w.height))?.w
    if (wall) on.get(wall)!.push(item); else left.push(item.screen.id)
  }
  const poses: SurfacePose[] = []
  for (const [wall, list] of on) {
    if (!list.length) continue
    const [x, y, z] = wall.centre, right: [number, number] = [Math.cos(wall.yaw), -Math.sin(wall.yaw)]
    const put = (item: SizedScreen, along: number, up: number) => {
      const [du, dv, dd] = offsets.get(item.screen.id) ?? [0, 0, 0], a = along + du, out = Math.max(0, dd)
      poses.push({
        id: item.screen.id, tier: item.screen.tier, yaw: round(wall.yaw), pitch: 0, width: item.width, height: item.height,
        position: [round(x + right[0] * a - Math.sin(wall.yaw) * out), round(y + up + dv), round(z + right[1] * a - Math.cos(wall.yaw) * out)],
      })
    }
    if (wall.giant) { put(list[0]!, 0, wall.height / 2); continue }
    // The biggest in the middle, the others outwards by turns.
    const row: Column[] = []
    columns(list, wall.length, wall.height)!.forEach((c, i) => i % 2 ? row.push(c) : row.unshift(c))
    const width = row.reduce((sum, c) => sum + c.width, 0), gap = row.length > 1 ? Math.min(GAP.widest, (wall.length - width) / (row.length - 1)) : 0
    let at = -(width + gap * (row.length - 1)) / 2
    for (const c of row) {
      const middle = Math.min(Math.max(EYE_LINE, LOWEST + c.height / 2), wall.height - 0.15 - c.height / 2)
      let top = middle + c.height / 2
      for (const item of c.items) { put(item, at + c.width / 2, top - item.height / 2); top -= item.height + GAP.above }
      at += c.width + gap
    }
  }
  return { poses, left }
}

/** Which screens hang where. A place is hung once, when it comes ready, and kept as it is until it is taken down. */
export class MuseumHanging {
  #plan: MuseumPlan
  #sized: Map<string, SizedScreen>
  #offsets: Map<string, Vec3>
  #rank: Map<string, number>
  #hung = new Map<string, SurfacePose[]>()
  #store: string[]
  /** Screens the last place had no wall for. */
  #homeless: string[] = []
  constructor(plan: MuseumPlan, config: GalleryConfig, screens: readonly GalleryScreen[]) {
    this.#plan = plan
    const sized = museumSizes(config, screens)
    this.#sized = new Map(sized.map(s => [s.screen.id, s]))
    this.#offsets = new Map(config.overrides.map(o => [o.screen, o.offset]))
    // Taken in this order, any share of the fleet has its share of every size, the biggest first.
    this.#rank = new Map(screens.map(s => [s.id, (s.index + 0.5) / config.tiers[s.tier].count + GALLERY_TIERS.indexOf(s.tier) * 1e-6]))
    this.#store = this.#sort(screens.map(s => s.id))
  }
  #sort(ids: string[]) { return ids.sort((a, b) => this.#rank.get(a)! - this.#rank.get(b)!) }
  has(place: string) { return this.#hung.has(place) }
  get places(): string[] { return [...this.#hung.keys()] }
  get stored(): readonly string[] { return this.#store }
  get homeless(): readonly string[] { return this.#homeless }
  poses(place?: string): SurfacePose[] { return place === undefined ? [...this.#hung.values()].flat() : this.#hung.get(place) ?? [] }
  /** Hang a share of what is in store in a place. The screens it took. */
  hang(place: Place): SurfacePose[] {
    const before = this.#hung.get(place.key)
    if (before) return before
    const want = Math.max(1, Math.ceil(this.#sized.size * SHARE[place.kind])), take = this.#sort([...this.#store]).slice(0, want)
    const { poses, left } = hang(this.#plan, place, take.map(id => this.#sized.get(id)!), this.#offsets), hung = new Set(poses.map(p => p.id))
    this.#homeless = left
    this.#store = this.#store.filter(id => !hung.has(id))
    this.#hung.set(place.key, poses)
    return poses
  }
  /** Take a place's screens down, back into store. */
  strike(place: string) {
    const poses = this.#hung.get(place)
    if (!poses) return
    this.#hung.delete(place)
    this.#store.push(...poses.map(p => p.id))
  }
}
