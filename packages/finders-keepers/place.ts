// Fills a location with things from a seed. Everything asked for is put where an arm
// can get it, under no more cover than the assignment says, clear of its
// neighbours and of CHOMP; check.ts proves it afterwards, over thousands of seeds.
// The same seed on the same floor for the same eyes is the same room, everywhere.
import type { Attribute, Challenge, HuntItem, HuntRoom, SpawnZone, Vec3, Want } from './contract.ts'
import { describe, riddle, wanted } from './contract.ts'
import { Heap } from './heap.ts'
import { Rack } from './rack.ts'
import type { Nook, Place } from './rack.ts'
import { dice } from './seed.ts'
import type { Dice, Seed } from './seed.ts'
import { band, comfortable, fetches, ringPoint } from './space.ts'
import type { PlaySpace } from './space.ts'
import { chartSky } from './sky.ts'
import type { Sky } from './sky.ts'
import { figureOf } from './figures.ts'
import { STRAIGHT, about, after, along, turned } from './turn.ts'
import type { Turn } from './turn.ts'

export type Thing = {
  id: number; item: string
  /** Which of its kind's colours it has. */
  tint: number
  /** Which option of each of its kind's traits. */
  traits: readonly number[]
  at: Vec3; turn: Turn
  scale: number; girth: number
  wanted: boolean; cover: boolean
  /** The line of the manifest it answers, or -1. */
  order: number
  zone: string
  /** Its column in a heap, and how many things lie under it there. */
  cell: number; layer: number
  /** What has to be open before a hand gets at it, or -1. */
  nook: number
  /** Where it stands when everything is in its place, for things that have one. */
  home: Home | null
}
export type Home = { at: Vec3; turn: Turn; nook: number }
export type Top = { zone: string; at: Vec3; yaw: number; width: number; deep: number }
export type Stand = { at: Vec3; /** Which way its front looks. */ yaw: number }
export type Order = { item: string; tint: string | null; name: string; count: number; /** For a kind with traits: what this line names, and everything else is all the same to it. */ want: Want | null; /** What the manifest says instead of what it is. */ clue: string | null; /** For a constellation, which `item` then names: the two of its stars that are colored in. */ marks?: readonly [number, number] }
export type Population = {
  room: HuntRoom; challenge: Challenge; space: PlaySpace; seed: Seed
  things: Thing[]
  heaps: Map<string, Heap>
  tops: Top[]
  racks: Rack[]
  /** Everything that opens, by its ID. */
  nooks: Nook[]
  /** Where nothing stands, and a few old books lean instead: nobody wants those. */
  books: Place[]
  /** The middle of CHOMP's mouth, and of the clerk's board. */
  mouth: Stand; board: Stand
  /** The stars, where lines are drawn between them. Then nothing lies about. */
  sky: Sky | null
  /** Every sort that counts. Anything that fits one of them was put there to be found. */
  wants: readonly Want[]
  orders: Order[]
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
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
type Look = { tint: number; traits: readonly number[] }
/** Decides what copies of a kind look like: some as asked for, some nearly, the rest anyhow, and never by chance what is asked for. */
class Dresser {
  readonly wants: Want[] = []
  private readonly challenge: Challenge
  constructor(challenge: Challenge, kinds: ReadonlyMap<string, HuntItem>, roll: Dice) {
    this.challenge = challenge
    const { asks, want } = challenge, only = kinds.get(want.item ?? '')
    if (!asks || !(only || asks.of)) { this.wants.push(want); return }
    const lines = roll.whole(...asks.lines), used = new Set<string>()
    if (asks.first && only) this.wants.push({ ...asks.first, item: only.id })
    let sorts: { kind: HuntItem; by: readonly Attribute[] }[] = []
    while (this.wants.length < lines) {
      if (!sorts.length) sorts = asks.of ? roll.shuffle(asks.of).map(({ item, by }) => ({ kind: kinds.get(item)!, by: roll.pick(by) })) : roll.shuffle(asks.by).map(by => ({ kind: only!, by }))
      const { kind, by } = sorts.pop()!, made: { tint?: string; traits: Record<string, string> } = { ...(asks.all?.tint ? { tint: asks.all.tint } : {}), traits: { ...asks.all?.traits } }
      for (const id of by) {
        if (id === 'tint') { made.tint = asks.all?.tint ?? roll.pick(this.colours(kind)).name; continue }
        // The plain one of anything is nothing to look for, and two lines should not say the same.
        const trait = kind.traits!.find(t => t.id === id)!, key = asks.of ? kind.id + id : id, all = trait.says === 'noun' ? trait.options : trait.options.slice(1), fresh = all.filter(o => !used.has(key + o.id)), option = roll.pick(fresh.length ? fresh : all)
        used.add(key + option.id); made.traits[id] = option.id
      }
      this.wants.push({ item: kind.id, ...made })
    }
  }
  private colours(item: HuntItem) { const only = this.challenge.only?.tint; return (item.tints ?? []).filter(t => !only || only.includes(t.name)) }
  /** Everything about a copy that `want` leaves open, by chance. */
  private anyhow(item: HuntItem, want: Want, roll: Dice): Look {
    const tints = item.tints ?? [], tint = want.tint ? tints.findIndex(t => t.name === want.tint) : tints.length ? tints.indexOf(roll.pick(this.colours(item))) : 0
    const traits = (item.traits ?? []).map(trait => {
      const asked = want.traits?.[trait.id]
      if (asked) return trait.options.findIndex(o => o.id === asked)
      const only = this.challenge.only?.[trait.id], weights = trait.options.map(o => only && !only.includes(o.id) ? 0 : o.share ?? 1)
      let at = roll() * weights.reduce((a, b) => a + b, 0), i = 0
      while (i < weights.length - 1 && (at -= weights[i]!) >= 0) i++
      return i
    })
    return { tint, traits }
  }
  private fits(item: HuntItem, { tint, traits }: Look) { return this.wants.filter(w => wanted(item, w, item.tints?.[tint]?.name, traits)).length }
  /** A copy that answers this line and no other. */
  asked(item: HuntItem, line: number, roll: Dice): Look {
    for (let i = 0; i < 200; i++) { const look = this.anyhow(item, this.wants[line]!, roll); if (this.fits(item, look) === 1) return look }
    throw new Error('two lines of the manifest ask for the same thing')
  }
  /** A copy that answers none. */
  stray(item: HuntItem, roll: Dice): Look {
    for (let i = 0; i < 60; i++) {
      const like = this.wants.filter(w => w.item === item.id), near = i < 20 && roll() < (this.challenge.near ?? 0), look = this.anyhow(item, near && like.length ? this.nearly(item, roll.pick(like), roll) : {}, roll)
      if (!this.fits(item, look)) return look
    }
    throw new Error('everything here is asked for')
  }
  /** All that is asked for but one thing, which is another of its sort. */
  private nearly(item: HuntItem, want: Want, roll: Dice): Want {
    const keys = [...(want.tint ? ['tint'] : []), ...Object.keys(want.traits ?? {})], off = roll.pick(keys)
    if (off === 'tint') { const other = this.colours(item).filter(t => t.name !== want.tint); return { ...want, ...(other.length ? { tint: roll.pick(other).name } : {}) } }
    const options = item.traits!.find(t => t.id === off)!.options, own = options.find(o => o.id === want.traits![off])!, only = this.challenge.only?.[off], others = options.filter(o => o !== own && (!only || only.includes(o.id)))
    const twin = own.like && roll() < 0.6 ? own.like : others.length ? roll.pick(others).id : own.id
    return { ...want, traits: { ...want.traits, [off]: twin } }
  }
}
export function populate(room: HuntRoom, challenge: Challenge, space: PlaySpace, seed: Seed): Population {
  const still = space.stance !== 'walk', { mouth, board } = fixtures(room, space)
  if (challenge.sky) {
    const sky = chartSky(room.id, challenge, seed)
    return { room, challenge, space, seed, things: [], heaps: new Map(), tops: [], racks: [], nooks: [], books: [], mouth, board, wants: [], sky, orders: sky.charts.map(({ figure, marks }) => ({ item: figure, tint: null, name: figureOf(figure).name, count: 1, want: null, clue: null, marks })) }
  }
  const roll = dice(room.id, challenge.id, seed, 'counts'), kinds = new Map(room.items.map(item => [item.id, item]))
  const things: Thing[] = [], heaps = new Map<string, Heap>(), tops: Top[] = []
  const targets = roll.whole(...challenge.targets), planned = roll.whole(...challenge.distractors), strays = roll.whole(...challenge.strayCount)

  const zones = room.zones.filter(zone => still ? !!zone.still : true).filter(zone => zone.kind !== 'floor' || space.crouch || fetches(space))
  for (const zone of zones) if (zone.kind === 'heap') heaps.set(zone.id, new Heap(zone, space)); else if (zone.kind === 'top') tops.push(topOf(zone, space)!)
  const racks: Rack[] = [], nooks: Nook[] = []
  for (const zone of zones) if (zone.kind === 'rack') { const rack = new Rack(zone, space, dice(room.id, challenge.id, seed, 'curtains', zone.id), nooks.length); racks.push(rack); nooks.push(...rack.nooks) }
  const columns = new Map([...heaps].map(([id, heap]) => [id, heap.cells.map(() => [] as Thing[])]))

  // On very small shelves there is less about than was meant, and never a thing without a place.
  const about_ = racks.length ? Math.min(planned, racks.reduce((n, rack) => n + rack.places.length, 0) - targets - 12) : planned

  const soft = (thing: Thing) => thing.cover || (!thing.wanted && !!kinds.get(thing.item)!.pile)
  const dresser = new Dresser(challenge, kinds, dice(room.id, challenge.id, seed, 'asks'))
  const tintOf = (item: HuntItem, dice_: Dice) => item.tints?.length ? dice_.whole(0, item.tints.length - 1) : 0
  const make = (item: HuntItem, more: Partial<Thing>): Thing => {
    const thing: Thing = { id: things.length, item: item.id, tint: 0, traits: [], order: -1, at: [0, 0, 0], turn: STRAIGHT, scale: 1, girth: 1, wanted: false, cover: !!item.cover, zone: '', cell: -1, layer: 0, nook: -1, home: null, ...more }
    things.push(thing)
    return thing
  }
  /** Room enough between something that is not cover and everything else that is not. */
  const clear = (at: Vec3, size: number) => Math.hypot(at[0] - mouth.at[0], at[1] - mouth.at[1], at[2] - mouth.at[2]) > size + 0.34 && things.every(other => {
    if (soft(other)) return true
    const kind = kinds.get(other.item)!, reach = Math.min(0.3, Math.max(roundOf(kind, other), longOf(kind, other) * 0.7))
    return Math.hypot(at[0] - other.at[0], at[1] - other.at[1], at[2] - other.at[2]) > (size + reach) * 0.92
  })

  const hay = room.items.filter(item => item.cover || item.pile), layRoll = dice(room.id, challenge.id, seed, 'lay')
  let cover = hay.length ? about_ - strays : 0
  /** Lies across a slope, tipped out of it a little. */
  const onSlope = (heap: Heap, cell: number, item: HuntItem): Turn => {
    const { out, at } = heap.cells[cell]!
    if (challenge.facing !== undefined && item.rests === 'stands') {
      // Its face to whoever is looking for it, or so far away from them; leaning back low down, and forward where it looks down on them.
      const yaw = Math.atan2(out[0], out[2]) + layRoll.between(-1, 1) * challenge.facing * Math.PI / 180, lean = -0.2 + 0.55 * Math.min(1, at[1] / space.eye), flat = Math.hypot(out[0], out[2]) || 1
      return after(along([out[0] / flat * lean, 1, out[2] / flat * lean]), about([0, 1, 0], yaw))
    }
    const spin = layRoll.between(0, Math.PI * 2)
    if (item.rests === 'stands') return after(about([0, 1, 0], spin), along([out[0] * 0.5, 1, out[2] * 0.5]))
    const flat = Math.hypot(out[0], out[2]) || 1, side: Vec3 = [out[2] / flat, 0, -out[0] / flat]
    const up: Vec3 = [out[1] * side[2] - out[2] * side[1], out[2] * side[0] - out[0] * side[2], out[0] * side[1] - out[1] * side[0]]
    const c = Math.cos(spin), s = Math.sin(spin), tip = layRoll.between(0.05, 0.3)
    return along([side[0] * c + up[0] * s + out[0] * tip, side[1] * c + up[1] * s + out[1] * tip, side[2] * c + up[2] * s + out[2] * tip], layRoll.between(0, Math.PI * 2))
  }
  /** How many layers there will be on average: nothing is laid higher than the cover can carry. */
  const cells = [...heaps.values()].reduce((n, heap) => n + heap.cells.length, 0), full = cells ? cover / cells : 0
  const level = (most: number) => Math.floor(layRoll.between(0, Math.max(1, Math.min(full, most) + 0.6)))
  // A pile lies in drifts, two or three deep, with bare slope between them: only these columns are used.
  const everywhere = [...heaps].flatMap(([zone, heap]) => heap.cells.map((_, cell) => ({ zone, heap, cell }))), drifts = room.items.some(item => item.pile) && everywhere.length > 0
  const used = drifts ? (() => {
    const count = Math.min(everywhere.length, Math.ceil((about_ + targets) / 1.25)), middles = Array.from({ length: 5 + Math.round(count / 40) }, () => { const { heap, cell } = layRoll.pick(everywhere); return heap.cells[cell]!.at })
    const far = everywhere.map(spot => { const { at } = spot.heap.cells[spot.cell]!; return { spot, far: Math.min(...middles.map(m => Math.hypot(at[0] - m[0], at[1] - m[1], at[2] - m[2]))) + layRoll.between(0, 0.09) } })
    return far.sort((a, b) => a.far - b.far).slice(0, count).map(f => f.spot)
  })() : everywhere
  const lieInHeap = (item: HuntItem, more: Partial<Thing>, layer: number, over: number, tries = 90): Thing | null => {
    if (!used.length) return null
    const size = Math.min(0.3, Math.max(item.round * (more.scale ?? 1) * (more.girth ?? 1), item.long * (more.scale ?? 1) * 0.7))
    for (let i = 0; i < tries; i++) {
      const { zone, heap, cell } = layRoll.pick(used), column = columns.get(zone)![cell]!
      if (column.some(t => !soft(t))) continue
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
    const column = columns.get(zone)![cell]!, item = layRoll.pick(hay), look = item.pile ? dresser.stray(item, layRoll) : { tint: tintOf(item, layRoll) }
    column.push(make(item, { zone, cell, layer: column.length, ...look, at: point(heap.spot(cell, column.length)), turn: onSlope(heap, cell, item), scale: near(item.pile ? layRoll.between(0.95, 1.05) : layRoll.between(0.86, 1.18)) }))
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

  let books: Place[] = []
  const finish = (): Population => {
    const orders: Order[] = [], riddles = challenge.asks?.riddles ?? 0
    for (const [line, want] of dresser.wants.entries()) {
      const count = things.filter(t => t.order === line).length, item = kinds.get(want.item ?? '')
      if (count && item) orders.push({ item: item.id, tint: want.tint ?? null, name: capital(describe(item, want)), count, want, clue: line >= dresser.wants.length - riddles ? riddle(item, want) : null })
    }
    const lot = challenge.lump && things.filter(t => t.wanted)
    if (lot?.length) { for (const t of lot) t.order = 0; orders.push({ item: lot[0]!.item, tint: null, name: challenge.lump!.name, count: lot.length, want: null, clue: challenge.lump!.clue }) }
    for (const thing of things) if (thing.wanted && thing.order < 0) {
      const item = kinds.get(thing.item)!, tint = item.tints?.[thing.tint]?.name ?? null, same = orders.findIndex(o => o.item === thing.item && o.tint === tint)
      if (same >= 0) { orders[same]!.count++; thing.order = same } else thing.order = orders.push({ item: thing.item, tint, name: item.name, count: 1, want: null, clue: null }) - 1
    }
    return { room, challenge, space, seed, things, heaps, tops, racks, nooks, books, mouth, board, sky: null, wants: dresser.wants, orders }
  }
  if (racks.length) {
    // On shelves everything has a place, and is given one: first what is asked for, then the rest.
    const clearOf = (p: Place) => Math.hypot(p.at[0] - mouth.at[0], p.at[1] + 0.07 - mouth.at[1], p.at[2] - mouth.at[2]) > 0.4, places = layRoll.shuffle(racks.flatMap(rack => rack.places).filter(clearOf)), open = places.filter(p => p.nook < 0), shut = places.filter(p => p.nook >= 0)
    const stands = (item: HuntItem, place: Place | undefined, more: Partial<Thing>) => {
      if (!place) throw new Error(`${room.id}/${challenge.id}: seed ${seed} has no place left`)
      const scale = near(layRoll.between(0.95, 1.05)), at = point([place.at[0], place.at[1] + item.long * scale, place.at[2]]), turn = about([0, 1, 0], place.yaw + layRoll.between(-1, 1) * (challenge.facing ?? 25) * Math.PI / 180), home = { at, turn, nook: place.nook }
      return make(item, { ...home, at: [...at], turn: [...turn], home, zone: racks.find(r => place.nook < 0 ? r.places.includes(place) : r.nooks.some(n => n.id === place.nook))!.zone, scale, ...more })
    }
    const kindsAsked = dresser.wants.map(want => layRoll.shuffle(room.items.filter(item => wanted(item, want)))), hidden = new Set(layRoll.shuffle(Array.from({ length: targets }, (_, i) => i)).slice(0, layRoll.whole(...(challenge.tucked ?? [0, 0]))))
    for (let i = 0; i < targets; i++) {
      const line = i % dresser.wants.length, sorts = kindsAsked[line]!, item = sorts[Math.floor(i / dresser.wants.length) % sorts.length]!
      // Two of them are not behind the same lid, as long as there is another.
      const from = hidden.has(i) ? shut : open, used = new Set(things.map(t => t.nook)), at = hidden.has(i) ? Math.max(0, from.findIndex(p => !used.has(p.nook))) : 0, [place] = from.splice(at, 1)
      stands(item, place, { wanted: true, ...(item.traits ? { ...dresser.asked(item, line, layRoll), order: line } : { tint: tintOf(item, layRoll) }) })
    }
    const rest = layRoll.shuffle([...open, ...shut]), others = layRoll.shuffle(room.items.filter(item => !item.pile && !wanted(item, challenge.want) && (!challenge.strays || challenge.strays.includes(item.id)))), pile = room.items.filter(item => item.pile)
    for (let i = 0; i < strays; i++) { const item = others[i % others.length]!; stands(item, rest.pop(), { tint: tintOf(item, layRoll) }) }
    let deck: HuntItem[] = []
    for (let i = strays; i < about_; i++) {
      if (!deck.length) deck = layRoll.shuffle(pile)
      // Where one kind is asked for by name, half of what stands about is that kind.
      const only = kinds.get(challenge.want.item ?? ''), item = only?.pile && layRoll() < 0.5 ? only : deck.pop()!
      stands(item, rest.pop(), dresser.stray(item, layRoll))
    }
    // Never before something that stands in the row behind: books do not move.
    const shelved = dice(room.id, challenge.id, seed, 'books'), near_ = (a: Vec3, b: Vec3, flat: number) => Math.abs(a[1] - b[1]) < 0.12 && Math.hypot(a[0] - b[0], a[2] - b[2]) < flat
    books = rest.filter(p => p.nook < 0 && shelved() < 0.78 && !things.some(t => near_([t.at[0], t.home!.at[1] - kinds.get(t.item)!.long, t.at[2]], p.at, 0.19) && Math.hypot(t.at[0], t.at[2]) > Math.hypot(p.at[0], p.at[2]) + 0.04))
    return finish()
  }

  // What is asked for.
  const asked = room.items.filter(item => wanted(item, challenge.want))
  for (let i = 0; i < targets; i++) {
    const item = layRoll.pick(asked), line = i % dresser.wants.length, tints = (item.tints ?? []).map((t, k) => ({ t, k })).filter(({ t }) => wanted(item, challenge.want, t.name))
    const more: Partial<Thing> = { wanted: true, scale: challenge.scale, girth: challenge.girth ?? 1, tint: tints.length ? layRoll.pick(tints).k : 0 }
    if (item.traits) Object.assign(more, dresser.asked(item, line, layRoll), { order: line })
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
  const others = room.items.filter(item => !item.cover && !item.pile && !wanted(item, challenge.want) && (!challenge.strays || challenge.strays.includes(item.id)))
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
  const deepest = Math.max(0, ...[...heaps.values()].map(heap => heap.layers))
  for (let level = 0; level < deepest && cover > 0; level++) {
    for (const { zone, heap, cell } of layRoll.shuffle(used)) {
      const column = columns.get(zone)![cell]!
      // Nothing more is laid over what may only have so much over it.
      if (cover <= 0) break
      if (column.length <= level && column.length < heap.layers && !column.some(t => !soft(t))) layCover(zone, heap, cell)
    }
  }

  return finish()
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
  thing.cell = -1; thing.layer = 0; thing.zone = ''; thing.nook = -1
  return moved
}
