// Fills a location with things from a seed. Everything asked for is put where an arm
// can get it, under no more cover than the assignment says, clear of its
// neighbours and of CHOMP; check.ts proves it afterwards, over thousands of seeds.
// The same seed on the same floor for the same eyes is the same room, everywhere.
import type { Challenge, HuntItem, HuntRoom, SpawnZone, Vec3 } from './contract.ts'
import { wanted } from './contract.ts'
import { Heap } from './heap.ts'
import { dice } from './seed.ts'
import type { Dice, Seed } from './seed.ts'
import { band, comfortable, fetches, ringPoint } from './space.ts'
import type { PlaySpace } from './space.ts'
import { STRAIGHT, about, after, along, turned } from './turn.ts'
import type { Turn } from './turn.ts'

export type Thing = {
  id: number; item: string
  /** Which of its kind's colours it has. */
  tint: number
  at: Vec3; turn: Turn
  scale: number; girth: number
  wanted: boolean; cover: boolean
  zone: string
  /** Its column in a heap, and how many things lie under it there. */
  cell: number; layer: number
}
export type Top = { zone: string; at: Vec3; yaw: number; width: number; deep: number }
export type Stand = { at: Vec3; /** Which way its front looks. */ yaw: number }
export type Order = { item: string; tint: string | null; name: string; count: number }
export type Population = {
  room: HuntRoom; challenge: Challenge; space: PlaySpace; seed: Seed
  things: Thing[]
  heaps: Map<string, Heap>
  tops: Top[]
  /** The middle of CHOMP's mouth, and of the clerk's board. */
  mouth: Stand; board: Stand
  orders: Order[]
}

/** Half a thing's length, and how far it reaches sideways, as large as it is here. */
export const longOf = (item: HuntItem, thing: Pick<Thing, 'scale'>) => item.long * thing.scale
export const roundOf = (item: HuntItem, thing: Pick<Thing, 'scale' | 'girth'>) => item.round * thing.scale * thing.girth
const near = (n: number) => Math.round(n * 1e4) / 1e4
const point = (v: Vec3): Vec3 => [near(v[0]), near(v[1]), near(v[2])]

function stand(space: PlaySpace, bearing: number, share: number, y: number): Stand {
  const [x, z] = ringPoint(space, bearing, share)
  return { at: point([x, y, z]), yaw: Math.atan2(-x, -z) }
}
/** Where CHOMP and the board stand. Its mouth is as high as a hand that throws without thinking. */
export function fixtures(room: HuntRoom, space: PlaySpace) {
  const still = space.stance !== 'walk', { low, high } = band(space)
  return {
    mouth: stand(space, still ? room.chomp.still : room.chomp.bearing, still ? 1.18 : 1.04, Math.max(low + 0.1, space.eye * 0.62)),
    board: stand(space, still ? room.board.still : room.board.bearing, still ? 1.02 : 1.1, Math.min(high, space.eye * 0.86)),
  }
}
export function topOf(zone: Extract<SpawnZone, { kind: 'top' }>, space: PlaySpace): Top | null {
  const span = space.stance === 'walk' ? zone.bearing : zone.still
  if (!span) return null
  const mid = (span[0] + span[1]) / 2, { low, high } = band(space), y = Math.max(low, Math.min(high - 0.2, zone.height * space.eye))
  const [x, z] = ringPoint(space, mid, 0.62), a = ringPoint(space, span[0], 0.62), b = ringPoint(space, span[1], 0.62)
  return { zone: zone.id, at: point([x, y, z]), yaw: Math.atan2(-x, -z), width: near(Math.hypot(a[0] - b[0], a[1] - b[1])), deep: zone.deep }
}

/** How a kind of thing lies on something flat, and how high its middle is then. */
function resting(item: HuntItem, long: number, round: number, roll: Dice): { turn: Turn; high: number } {
  const spin = roll.between(0, Math.PI * 2)
  if (item.rests === 'stands') return { turn: about([0, 1, 0], spin), high: long }
  return { turn: along([Math.sin(spin), 0, Math.cos(spin)], roll.between(0, Math.PI * 2)), high: round }
}

/** Stands along `way` with its front, which is its own z, turned as far as it goes toward `front`. */
function showing(way: Vec3, front: Vec3): Turn {
  let best = along(way), most = -Infinity
  for (let i = 0; i < 36; i++) { const turn = along(way, i * Math.PI / 18), z = turned(turn, [0, 0, 1]), d = z[0] * front[0] + z[1] * front[1] + z[2] * front[2]; if (d > most) { most = d; best = turn } }
  return best
}
export function populate(room: HuntRoom, challenge: Challenge, space: PlaySpace, seed: Seed): Population {
  const still = space.stance !== 'walk', { mouth, board } = fixtures(room, space)
  const roll = dice(room.id, challenge.id, seed, 'counts'), kinds = new Map(room.items.map(item => [item.id, item]))
  const things: Thing[] = [], heaps = new Map<string, Heap>(), tops: Top[] = []
  const targets = roll.whole(...challenge.targets), about_ = roll.whole(...challenge.distractors), strays = roll.whole(...challenge.strayCount)

  const zones = room.zones.filter(zone => still ? !!zone.still : true).filter(zone => zone.kind !== 'floor' || space.crouch || fetches(space))
  for (const zone of zones) if (zone.kind === 'heap') heaps.set(zone.id, new Heap(zone, space)); else if (zone.kind === 'top') tops.push(topOf(zone, space)!)
  const columns = new Map([...heaps].map(([id, heap]) => [id, heap.cells.map(() => [] as Thing[])]))

  const tintOf = (item: HuntItem, dice_: Dice) => item.tints?.length ? dice_.whole(0, item.tints.length - 1) : 0
  const make = (item: HuntItem, more: Partial<Thing>): Thing => {
    const thing: Thing = { id: things.length, item: item.id, tint: 0, at: [0, 0, 0], turn: STRAIGHT, scale: 1, girth: 1, wanted: false, cover: !!item.cover, zone: '', cell: -1, layer: 0, ...more }
    things.push(thing)
    return thing
  }
  /** Room enough between something that is not cover and everything else that is not. */
  const clear = (at: Vec3, size: number) => Math.hypot(at[0] - mouth.at[0], at[1] - mouth.at[1], at[2] - mouth.at[2]) > size + 0.34 && things.every(other => {
    if (other.cover) return true
    const kind = kinds.get(other.item)!, reach = Math.min(0.3, Math.max(roundOf(kind, other), longOf(kind, other) * 0.7))
    return Math.hypot(at[0] - other.at[0], at[1] - other.at[1], at[2] - other.at[2]) > (size + reach) * 0.92
  })

  const hay = room.items.filter(item => item.cover), layRoll = dice(room.id, challenge.id, seed, 'lay')
  let cover = hay.length ? about_ - strays : 0
  /** Lies across a slope, tipped out of it a little. */
  const onSlope = (heap: Heap, cell: number, item: HuntItem): Turn => {
    const { out } = heap.cells[cell]!, spin = layRoll.between(0, Math.PI * 2)
    if (item.rests === 'stands') return after(about([0, 1, 0], spin), along([out[0] * 0.5, 1, out[2] * 0.5]))
    const flat = Math.hypot(out[0], out[2]) || 1, side: Vec3 = [out[2] / flat, 0, -out[0] / flat]
    const up: Vec3 = [out[1] * side[2] - out[2] * side[1], out[2] * side[0] - out[0] * side[2], out[0] * side[1] - out[1] * side[0]]
    const c = Math.cos(spin), s = Math.sin(spin), tip = layRoll.between(0.05, 0.3)
    return along([side[0] * c + up[0] * s + out[0] * tip, side[1] * c + up[1] * s + out[1] * tip, side[2] * c + up[2] * s + out[2] * tip], layRoll.between(0, Math.PI * 2))
  }
  /** How many layers there will be on average: nothing is laid higher than the cover can carry. */
  const cells = [...heaps.values()].reduce((n, heap) => n + heap.cells.length, 0), full = cells ? cover / cells : 0
  const level = (most: number) => Math.floor(layRoll.between(0, Math.max(1, Math.min(full, most) + 0.6)))
  const lieInHeap = (item: HuntItem, more: Partial<Thing>, layer: number, over: number, tries = 90): Thing | null => {
    const all = [...heaps].flatMap(([zone, heap]) => heap.cells.map((_, cell) => ({ zone, heap, cell })))
    if (!all.length) return null
    const size = Math.min(0.3, Math.max(item.round * (more.scale ?? 1) * (more.girth ?? 1), item.long * (more.scale ?? 1) * 0.7))
    for (let i = 0; i < tries; i++) {
      const { zone, heap, cell } = layRoll.pick(all), column = columns.get(zone)![cell]!
      if (column.some(t => !t.cover)) continue
      const deep = Math.min(layer, heap.layers - 1 - over), at = point(heap.spot(cell, deep))
      if (!comfortable(space, at) || !clear(at, size)) continue
      const under = Math.max(0, deep - column.length), above = Math.max(0, over)
      if (under + above > cover) continue
      column.length = Math.min(column.length, deep)
      for (let k = 0; k < under; k++) layCover(zone, heap, cell)
      const thing = make(item, { zone, cell, layer: column.length, at, turn: onSlope(heap, cell, item), ...more })
      column.push(thing)
      for (let k = 0; k < above; k++) layCover(zone, heap, cell)
      return thing
    }
    return null
  }
  const layCover = (zone: string, heap: Heap, cell: number) => {
    const column = columns.get(zone)![cell]!, item = layRoll.pick(hay)
    column.push(make(item, { zone, cell, layer: column.length, tint: tintOf(item, layRoll), at: point(heap.spot(cell, column.length)), turn: onSlope(heap, cell, item), scale: near(layRoll.between(0.86, 1.18)) }))
    cover--
  }
  const flats = zones.filter(zone => zone.kind === 'top' || (zone.kind === 'floor' && space.crouch))
  const lieFlat = (item: HuntItem, more: Partial<Thing>, tries = 60): Thing | null => {
    const long = item.long * (more.scale ?? 1), round = item.round * (more.scale ?? 1) * (more.girth ?? 1)
    if (flats.length) for (let i = 0; i < tries; i++) {
      const zone = layRoll.pick(flats), { turn, high } = resting(item, long, round, layRoll), span = still ? zone.still! : zone.bearing
      let at: Vec3
      if (zone.kind === 'top') {
        const top = tops.find(t => t.zone === zone.id)!, across = layRoll.between(-0.5, 0.5) * Math.max(0, top.width - round), out = layRoll.between(-0.5, 0.5) * Math.max(0, top.deep - round * 2), c = Math.cos(top.yaw), s = Math.sin(top.yaw)
        at = point([top.at[0] + c * across + s * out, top.at[1] + high, top.at[2] - s * across + c * out])
      } else { const [x, z] = ringPoint(space, layRoll.between(...span), layRoll.between(0.35, 0.85)); at = point([x, high, z]) }
      if (comfortable(space, at) && clear(at, Math.max(round, item.rests === 'stands' ? 0 : long * 0.7))) return make(item, { zone: zone.id, at, turn, ...more })
    }
    return null
  }

  // What is asked for.
  const asked = room.items.filter(item => wanted(item, challenge.want))
  for (let i = 0; i < targets; i++) {
    const item = layRoll.pick(asked), tints = (item.tints ?? []).map((t, k) => ({ t, k })).filter(({ t }) => wanted(item, challenge.want, t.name))
    const more: Partial<Thing> = { wanted: true, scale: challenge.scale, girth: challenge.girth ?? 1, tint: tints.length ? layRoll.pick(tints).k : 0 }
    if (challenge.hidden === 'out' && heaps.size) {
      // Stuck in the middle of the slope with most of it standing out: nobody has ever missed one.
      const [zone, heap] = [...heaps][0]!, mid = (heap.span[0] + heap.span[1]) / 2, part = (heap.span[1] - heap.span[0]) / (targets + 1)
      const bearing = mid + (i - (targets - 1) / 2) * part + layRoll.between(-6, 6), y = band(space).low + (heap.top - band(space).low) * layRoll.between(0.42, 0.55), face = heap.point(bearing, y), out = heap.normal(bearing, y)
      const lean = layRoll.between(-0.5, 0.5), way: Vec3 = [out[0] * 0.55 + out[2] * lean, 0.95, out[2] * 0.55 - out[0] * lean], long = Math.hypot(...way), share = item.long * challenge.scale * 0.34 / long
      make(item, { ...more, zone, at: point([face[0] + way[0] * share, face[1] + way[1] * share, face[2] + way[2] * share]), turn: showing(way, out) })
      continue
    }
    const over = challenge.hidden === 'out' ? 0 : layRoll.whole(...challenge.hidden)
    if (!lieInHeap(item, more, level(4), over, 400) && !lieFlat(item, more, 400)) throw new Error(`${room.id}/${challenge.id}: seed ${seed} has no room for what is asked for`)
  }
  // What is only in the way.
  const others = room.items.filter(item => !item.cover && !wanted(item, challenge.want) && (!challenge.strays || challenge.strays.includes(item.id)))
  let deck: HuntItem[] = []
  for (let i = 0; i < strays && others.length; i++) {
    if (!deck.length) deck = layRoll.shuffle(others)
    const item = deck.pop()!, more: Partial<Thing> = { tint: tintOf(item, layRoll), scale: near(layRoll.between(0.94, 1.06)) }
    const flat = flats.length > 0 && layRoll() < (heaps.size ? 0.42 : 1), over = full > 0.5 && layRoll() < 0.35 ? 1 : 0
    const done = flat ? lieFlat(item, more) ?? lieInHeap(item, more, level(4), 0) : lieInHeap(item, more, level(4), over) ?? lieFlat(item, more)
    // No room for this one: something smaller may still fit.
    if (!done && !lieFlat(item, { ...more, scale: 0.7 }, 200)) lieInHeap(item, { ...more, scale: 0.7 }, 0, 0, 300)
  }
  // And cover, as evenly as things fall.
  for (const [zone, heap] of heaps) for (let level = 0; level < heap.layers && cover > 0; level++) {
    for (const cell of layRoll.shuffle(heap.cells.map((_, i) => i))) {
      const column = columns.get(zone)![cell]!
      // Nothing more is laid over what may only have so much over it.
      if (cover <= 0) break
      if (column.length <= level && column.length < heap.layers && !column.some(t => !t.cover)) layCover(zone, heap, cell)
    }
  }

  const orders: Order[] = []
  for (const thing of things) if (thing.wanted) {
    const item = kinds.get(thing.item)!, tint = item.tints?.[thing.tint]?.name ?? null, same = orders.find(o => o.item === thing.item && o.tint === tint)
    if (same) same.count++; else orders.push({ item: thing.item, tint, name: item.name, count: 1 })
  }
  return { room, challenge, space, seed, things, heaps, tops, mouth, board, orders }
}

/** What lies on top of a thing in its column. */
export const over = (things: Iterable<Thing>, thing: Thing) => [...things].filter(t => t.cell >= 0 && t.cell === thing.cell && t.zone === thing.zone && t.layer > thing.layer)
/** The two ends of a thing, for hands and rays that want to touch it. */
export function ends(item: HuntItem, thing: Pick<Thing, 'at' | 'turn' | 'scale' | 'girth'>): [Vec3, Vec3] {
  const reach = Math.max(0, longOf(item, thing) - roundOf(item, thing)), [x, y, z] = turned(thing.turn, [0, reach, 0]), [a, b, c] = thing.at
  return [[a - x, b - y, c - z], [a + x, b + y, c + z]]
}
/** Takes a thing out of its column. What lay on it settles down one; those are answered, already where they now lie. */
export function takeOut(pop: Population, thing: Thing): Thing[] {
  const heap = pop.heaps.get(thing.zone), moved = heap && thing.cell >= 0 ? over(pop.things, thing) : []
  for (const other of moved) { other.layer--; other.at = point(heap!.spot(other.cell, other.layer)) }
  thing.cell = -1; thing.layer = 0; thing.zone = ''
  return moved
}
