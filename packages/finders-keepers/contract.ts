// What a hunt is made of. A location of Finders Keepers is one `HuntRoom`: what can
// be found there, where it can lie, what it says, and the assignments set in it. The
// engine (space.ts, place.ts, run.ts, loose.ts) reads it and knows no location by
// name, so another location is another file of data.
//
// A hunt's objects are made on the device from a seed. They are never objects of a
// Holodeck room (scene-protocol), which stop at 256 and belong to everybody in it.
import type { Stance } from './space.ts'
import type { Seed } from './seed.ts'

export const HUNT_VERSION = 1
export type Vec3 = [number, number, number]

/** A model as a list of simple solids, drawn by shape.ts. Metres at scale 1, y up, its middle at the origin. */
export type Shape = {
  /** box and ball: width, height, depth. tube: bottom diameter, height, top diameter. ring: diameter, thickness. */
  form: 'box' | 'ball' | 'tube' | 'ring'
  at: Vec3; size: Vec3; /** '#rrggbb', or 'tint' for the copy's own colour. */ color: string
  /** Turned about x, y and z, in degrees. */
  turn?: Vec3
  /** How round: sides of a tube or ball. */
  sides?: number
  /** Without a pen line round it, for small marks that lie on something else. */
  bare?: boolean
}
export type SoundTag = 'rustle' | 'clink' | 'thud' | 'squeak' | 'squawk' | 'bell' | 'alarm' | 'whinny' | 'quack' | 'boing' | 'squelch' | 'snuffle' | 'crackle'

/** One kind of thing that can lie about in a location. */
export type HuntItem = {
  id: string
  /** As the Recovery Manifest calls it. */
  name: string
  /** What a challenge can ask for: 'needle', 'pointed', 'animal'. */
  tags: readonly string[]
  /** Either a model drawn from solids, or an approved asset of the shared catalogue by its ID. */
  model: readonly Shape[] | { asset: string }
  /** Half its length along its own y, and how far it reaches sideways, at scale 1. */
  long: number; round: number
  /** Colours it comes in, for a model with 'tint' in it. */
  tints?: readonly { name: string; color: string }[]
  /** Flat on its base ('stands'), on its side ('lies'), or any way up ('tumbles'). */
  rests: 'stands' | 'lies' | 'tumbles'
  sound: SoundTag
  /** Read when somebody turns it over in their hand. */
  label?: string
  /** What CHOMP says when it is fed this and should not have been. */
  refusal?: string
  /** Lies over other things to hide them. It is cleared away, and feeding it to CHOMP is no mistake. */
  cover?: boolean
}

/**
 * Where things can lie. Bearings are degrees from straight ahead, clockwise, as seen
 * from the middle of the floor. `still` is for somebody who stays where they are,
 * standing or seated: null leaves the zone out for them.
 */
export type SpawnZone = {
  id: string
  bearing: readonly [number, number]
  still: readonly [number, number] | null
} & (
  /** A slope of loose stuff in layers, from the floor to as high as arms go. */
  | { kind: 'heap'; layers: number; cell: number }
  /** A flat top at a share of the player's eye height: a shelf, a table, a bale. */
  | { kind: 'top'; height: number; deep: number }
  | { kind: 'floor' }
)
/** Something that stands in the way of nothing and is always there: CHOMP and the clerk's board. */
export type Fixture = { bearing: number; still: number }

export type Classification = 'tutorial' | 'easy' | 'normal' | 'hard' | 'expert' | 'unreasonable'
export type Profile = { label: string; targets: readonly [number, number]; distractors: readonly [number, number]; /** Seconds, or null for no limit. */ window: readonly [number, number] | null }
/** Silas's balancing targets of 2026-12-22. Object counts above Normal wait for a measured Quest 2. */
export const PROFILES: Readonly<Record<Classification, Profile>> = {
  tutorial: { label: 'Harmless', targets: [1, 3], distractors: [10, 20], window: null },
  easy: { label: 'Irregular', targets: [3, 5], distractors: [30, 60], window: [180, 180] },
  normal: { label: 'Concerning', targets: [5, 8], distractors: [80, 150], window: [180, 180] },
  hard: { label: 'Alarming', targets: [8, 12], distractors: [150, 300], window: [120, 180] },
  expert: { label: 'Career-Limiting', targets: [10, 15], distractors: [300, 500], window: [120, 120] },
  unreasonable: { label: 'Unreasonable', targets: [15, 40], distractors: [500, 900], window: [60, 600] },
}

/** Which things of a location answer the assignment: every word given has to fit. */
export type Want = { item?: string; tag?: string; tint?: string }
/**
 * What the player does. `feed`: finds objects and gives them to CHOMP. `join`: draws a
 * line between two marks, as between two stars, with nothing to pick up. Both are
 * answers that are right or wrong, so run.ts keeps the time, the mistakes and the score for either.
 */
export type Challenge = {
  id: string
  name: string
  /** One line under its name in the Assignment Bureau. */
  line: string
  classification: Classification
  act: 'feed' | 'join'
  want: Want
  targets: readonly [number, number]
  distractors: readonly [number, number]
  /** Seconds, or null for no limit. */
  window: number | null
  /** Wrong answers that end it, or null for as many as anybody likes. */
  mistakes: number | null
  /** How big the wanted things are, and how much of them is not length: 1 keeps the model's own shape. */
  scale: number; girth?: number
  /** Layers of cover over each wanted thing in a heap; 'out' leaves them standing in it for all to see. */
  hidden: readonly [number, number] | 'out'
  /** Kinds that may lie about, by ID; without it, any that are neither wanted nor cover. */
  strays?: readonly string[]
  /** How many of the distractors are such strays; the rest is cover. */
  strayCount: readonly [number, number]
  /** Teaches each step as it goes. */
  lessons?: boolean
}

export type HuntRoom = {
  version: typeof HUNT_VERSION
  id: string; name: string; tagline: string
  items: readonly HuntItem[]
  zones: readonly SpawnZone[]
  chomp: Fixture; board: Fixture
  challenges: readonly Challenge[]
  /** Which of the client's settings stands round it, and which tune plays. A location without either gets the Department's plain ones. */
  scenery: string; costume: string; tune: string
  words: RoomWords
}
/** Lines are drawn without repeats until all have been said. {n}, {what} and {found} are filled in. */
export type RoomWords = {
  briefing: readonly string[]
  orders: readonly string[]
  right: readonly string[]
  cover: readonly string[]
  hungry: readonly string[]
  notices: readonly string[]
}

export type Medal = 'bronze' | 'silver' | 'gold' | 'platinum'
export type Outcome = 'complete' | 'expired' | 'struck-out' | 'left'
/** What is kept of a run. With the seed and the choices in it, the room can be made again exactly. */
export type RunResult = {
  version: typeof HUNT_VERSION
  room: string; challenge: string; seed: Seed
  space: { size: number; stance: Stance; device: 'headset' | 'page' }
  outcome: Outcome
  found: number; wanted: number; wrong: number; cleared: number; longest: number
  seconds: number; window: number | null
  medal: Medal | null
}

const inside = ([a, b]: readonly [number, number], [low, high]: readonly [number, number]) => a >= low && b <= high && a <= b
/** What is wrong with a location's data, in words. An empty list is a good one. */
export function checkRoom(room: HuntRoom): string[] {
  const wrong: string[] = [], items = new Map(room.items.map(item => [item.id, item]))
  const say = (text: string) => wrong.push(`${room.id}: ${text}`)
  if (room.version !== HUNT_VERSION) say('is version ' + room.version)
  if (items.size !== room.items.length) say('has two items with one ID')
  if (new Set(room.zones.map(z => z.id)).size !== room.zones.length) say('has two zones with one ID')
  if (new Set(room.challenges.map(c => c.id)).size !== room.challenges.length) say('has two challenges with one ID')
  for (const item of room.items) {
    if (!(item.long > 0 && item.round > 0)) say(item.id + ' has no size')
    if (Array.isArray(item.model) && item.model.some(s => s.color === 'tint') && !item.tints?.length) say(item.id + ' has no colours to be')
  }
  for (const zone of room.zones) for (const span of [zone.bearing, zone.still]) if (span && !(span[0] < span[1] && span[0] >= -180 && span[1] <= 360)) say(zone.id + ' has no width')
  if (!room.zones.some(z => z.still)) say('has nothing for somebody who stays put')
  for (const c of room.challenges) {
    const profile = PROFILES[c.classification], strays = (c.strays ?? []).filter(id => !items.has(id))
    if (strays.length) say(`${c.id} wants strays that are not there: ${strays}`)
    if (!inside(c.targets, profile.targets)) say(c.id + ' has too many or too few to find for ' + c.classification)
    if (!inside(c.distractors, profile.distractors)) say(c.id + ' has too much or too little about for ' + c.classification)
    if (c.strayCount[1] > c.distractors[0]) say(c.id + ' has more strays than distractors')
    if (profile.window === null ? c.window !== null : c.window === null || c.window < profile.window[0] || c.window > profile.window[1]) say(c.id + ' has the wrong time for ' + c.classification)
    if (c.act === 'feed' && !room.items.some(item => wanted(item, c.want))) say(c.id + ' asks for something nobody has')
    if (c.act === 'feed' && room.items.some(item => item.cover && wanted(item, c.want))) say(c.id + ' asks for its own cover')
  }
  return wrong
}
/** Whether a kind of thing, in this colour, is what is asked for. */
export function wanted(item: HuntItem, want: Want, tint?: string): boolean {
  return (!want.item || want.item === item.id) && (!want.tag || item.tags.includes(want.tag)) && (!want.tint || (tint ? tint === want.tint : !!item.tints?.some(t => t.name === want.tint)))
    && !!(want.item || want.tag || want.tint)
}
