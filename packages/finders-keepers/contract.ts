// What a hunt is made of. A location of Finders Keepers is one `HuntRoom`: what can
// be found there, where it can lie, what it says, and the assignments set in it. The
// engine (space.ts, place.ts, run.ts, loose.ts) reads it and knows no location by
// name, so another location is another file of data.
//
// A hunt's objects are made on the device from a seed. They are never objects of a
// Holodeck room (scene-protocol), which stop at 256 and belong to everybody in it.
import type { Stance } from './space.ts'
import type { Seed } from './seed.ts'
import type { SkyRules } from './sky.ts'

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
  /** On a shape in the copy's own colour: which of its two pictures lies on it (`HuntItem.skin`). */
  skin?: SkinPart
}
export type SkinPart = 'coat' | 'face'
export type SoundTag = 'rustle' | 'clink' | 'thud' | 'squeak' | 'squawk' | 'bell' | 'alarm' | 'whinny' | 'quack' | 'boing' | 'squelch' | 'snuffle' | 'crackle' | 'mrow' | 'giggle' | 'glug' | 'tock' | 'creak'

/**
 * Something copies of one kind differ in besides their colour: what is painted on
 * them, what they have on, how they look at you. `says`: where it goes in the name,
 * 'before' the noun ('spotted duck'), 'after' it ('duck in a crown') or in its place
 * ('stuffed raven' for a stuffed animal), and then none of its options is the plain one.
 */
export type Trait = { id: string; says: 'before' | 'after' | 'noun'; options: readonly TraitOption[]; /** What the manifest says may be any when nobody asks for it: 'mood'. */ any?: string }
export type TraitOption = {
  id: string
  /** In a name; the first option of a trait is the plain one, which nobody mentions. */
  name: string
  /** Something it has on, drawn along with it. */
  model?: readonly Shape[]
  /** Its cell of the location's sheet of pictures. */
  cell?: number
  /** How often it comes up beside the others, which count 1. */
  share?: number
  /** The option it is most easily taken for. */
  like?: string
  /** How a riddle puts it, without its name. */
  clue?: string
}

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
  tints?: readonly { name: string; color: string; clue?: string }[]
  /** Flat on its base ('stands'), on its side ('lies'), or any way up ('tumbles'). */
  rests: 'stands' | 'lies' | 'tumbles'
  sound: SoundTag
  /** Read when somebody turns it over in their hand. */
  label?: string
  /** What CHOMP says when it is fed this and should not have been. */
  refusal?: string
  /** Lies over other things to hide them. It is cleared away, and feeding it to CHOMP is no mistake. */
  cover?: boolean
  /** Fills the heaps by the hundred, over and under what is asked for. Unlike cover, each is a mistake to feed. */
  pile?: boolean
  /** Thrown out over the edge it is gone for good, and out of the way. Unless it was asked for: then it comes back. */
  floats?: boolean
  /** Not a thing, strictly speaking: it looks about, and says so. */
  alive?: boolean
  traits?: readonly Trait[]
  /** Where on the model its two pictures are laid: the middle and the size of what each goes round. */
  skin?: Readonly<Record<SkinPart, { at: Vec3; size: Vec3; /** Laid on from the front and not from both sides. */ front?: boolean }>>
  /** The same with fewer corners and no pen line, for copies that lie under others. */
  coarse?: readonly Shape[]
  /** Printed on it instead of `label`, a different one on each. */
  labels?: readonly string[]
  /** How a riddle puts it, without its name. */
  clue?: string
  /** Turns to whoever is there: all the time, or only while nobody looks. */
  watches?: 'always' | 'unseen'
  /** Which of the painted sheets its two pictures are on; the ducks' own without it. */
  sheet?: string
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
  | { kind: 'heap'; layers: number; cell: number; /** How much of arm's height it takes up: all of it, unless something behind it is worth seeing. */ top?: number; /** Metres between two layers, and how deep in the slope the lowest lies. */ step?: number; under?: number; /** How far out of the slope whatever is thrown on it stays, for what lies there already. */ cushion?: number }
  /** A flat top at a share of the player's eye height: a shelf, a table, a bale. */
  | { kind: 'top'; height: number; deep: number }
  | { kind: 'floor' }
  /**
   * A wall of shelves in bays, with something at its foot that has to be opened. For a walker
   * it stands along one side of the square, so its middle has to be straight ahead, behind or beside.
   * `curtains`: that many of its compartments have one drawn across them, others every time.
   */
  | { kind: 'rack'; foot: 'trunks' | 'drawers'; curtains: number }
)
/** Something that stands in the way of nothing and is always there: CHOMP and the clerk's board. */
export type Fixture = { bearing: number; still: number; /** The board lies low, like a desk, and leaves what is ahead free. */ desk?: boolean }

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
export type Want = { item?: string; tag?: string; tint?: string; traits?: Readonly<Record<string, string>> }
/** 'tint' or the ID of a trait. */
export type Attribute = string
/** Several sorts of one kind at once, drawn from the seed: 'two in top hats, three blue spotted ones'. */
export type Asks = {
  lines: readonly [number, number]
  /** What a line can name, one of these for each. */
  by: readonly (readonly Attribute[])[]
  /** Holds for every line. */
  all?: Want
  /** The first line, whatever the seed. */
  first?: Want
  /** Several kinds at once: each line is about the next of these, whatever the seed makes of their order, and `by` is not read. */
  of?: readonly { item: string; by: readonly (readonly Attribute[])[] }[]
  /** How many of the lines are riddles, without a picture. */
  riddles?: number
}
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
  /** How many of the wanted things are behind something that has to be opened, where a location has such places. */
  tucked?: readonly [number, number]
  /** Teaches each step as it goes. */
  lessons?: boolean
  /** For a kind with traits: more than one sort to find, different every time. `want` then only says which kind. */
  asks?: Asks
  /** The share of the pile that differs from something asked for in one thing only. */
  near?: number
  /** Degrees either way that a front may be turned from the player. */
  facing?: number
  /** What the pile is limited to, by attribute. */
  only?: Readonly<Record<Attribute, readonly string[]>>
  /** One line of the manifest for everything that is wanted, whatever it is, and what it says instead of a picture until one has been found. */
  lump?: { name: string; clue: string }
  /** One thing that does not belong here: its class is about how much else there is, not how many to find. */
  odd?: boolean
  /** For lines between stars: what the sky is like (sky.ts). Such a job has nothing lying about, and its distractors are stars. */
  sky?: SkyRules
  /** Its own memo, before the location's. */
  briefing?: readonly string[]
  order?: string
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
  /** What the board calls things that were only in the way, and how it sums up a great many of them. */
  cleared: string; heaps: string
  /** For several sorts of thing at once; 'objects' without it. */
  many?: string
  /** In place of CHOMP's own. */
  streak?: readonly string[]; expired?: string
  /** What CHOMP says to something that was nearly right, by the attribute that was wrong. */
  nearly?: Readonly<Record<Attribute, readonly string[]>>
  /** Where nothing is fed to it: what CHOMP says when everything is found and when the player is out of chances, and the last word of the report on those two. */
  done?: readonly string[]; struck?: string; remarks?: { struck: string; done: string; many: string }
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
    if (Array.isArray(item.model) && item.model.some(s => s.skin && (s.color !== 'tint' || !item.skin))) say(item.id + ' has a picture with nowhere to go')
  }
  for (const zone of room.zones) for (const span of [zone.bearing, zone.still]) if (span && !(span[0] < span[1] && span[0] >= -180 && span[1] <= 360)) say(zone.id + ' has no width')
  for (const zone of room.zones) if (zone.kind === 'rack' && ((zone.bearing[0] + zone.bearing[1]) / 2) % 90 !== 0) say(zone.id + ' stands askew')
  if (room.challenges.some(c => c.act === 'feed') && !room.zones.some(z => z.still)) say('has nothing for somebody who stays put')
  for (const c of room.challenges) {
    const profile = PROFILES[c.classification], strays = (c.strays ?? []).filter(id => !items.has(id))
    if (strays.length) say(`${c.id} wants strays that are not there: ${strays}`)
    if (!c.odd && !inside(c.targets, profile.targets)) say(c.id + ' has too many or too few to find for ' + c.classification)
    if (!inside(c.distractors, profile.distractors)) say(c.id + ' has too much or too little about for ' + c.classification)
    if (c.strayCount[1] > c.distractors[0]) say(c.id + ' has more strays than distractors')
    if (profile.window === null ? c.window !== null : c.window === null || c.window < profile.window[0] || c.window > profile.window[1]) say(c.id + ' has the wrong time for ' + c.classification)
    const kind = items.get(c.want.item ?? '')
    for (const { item: id, by } of c.asks?.of ?? []) { const it = items.get(id); if (!it || by.some(b => b.some(a => a === 'tint' ? !it.tints : !it.traits?.some(t => t.id === a)))) say(`${c.id} asks by something ${id} has not`); else if (c.asks!.riddles && (!it.clue || by.flat().some(a => a === 'tint' ? it.tints!.some(t => !t.clue) : it.traits!.find(t => t.id === a)!.options.some((o, i) => !o.clue && (i || it.traits!.find(t => t.id === a)!.says === 'noun'))))) say(`${c.id} has no riddle for some ${id}`) }
    if (c.asks && !c.asks.of) for (const id of new Set([...c.asks.by.flat(), ...Object.keys(c.asks.all?.traits ?? {}), ...Object.keys(c.asks.first?.traits ?? {})])) if (id !== 'tint' && !kind?.traits?.some(t => t.id === id)) say(`${c.id} asks by ${id}, which nothing has`)
    for (const [id, values] of Object.entries(c.only ?? {})) { const known = id === 'tint' ? kind?.tints?.map(t => t.name) : kind?.traits?.find(t => t.id === id)?.options.map(o => o.id); if (values.some(v => !known?.includes(v))) say(`${c.id} is limited to a ${id} that is not there`) }
    if ((c.act === 'join') !== !!c.sky) say(c.id + ' has no sky, or one for nothing')
    if (c.act === 'feed' && !room.items.some(item => wanted(item, c.want))) say(c.id + ' asks for something nobody has')
    if (c.act === 'feed' && room.items.some(item => item.cover && wanted(item, c.want))) say(c.id + ' asks for its own cover')
  }
  return wrong
}
/** Whether a kind of thing is what is asked for; with a colour and traits, whether that copy of it is. */
export function wanted(item: HuntItem, want: Want, tint?: string, traits?: readonly number[]): boolean {
  if (!(want.item || want.tag || want.tint || want.traits)) return false
  if ((want.item && want.item !== item.id) || (want.tag && !item.tags.includes(want.tag))) return false
  if (want.tint && !(tint ? tint === want.tint : item.tints?.some(t => t.name === want.tint))) return false
  return Object.entries(want.traits ?? {}).every(([id, value]) => {
    const at = item.traits?.findIndex(t => t.id === id) ?? -1, options = item.traits?.[at]?.options
    return !!options && (traits ? options[traits[at]!]?.id === value : options.some(o => o.id === value))
  })
}
const plural = (name: string, n: number) => n === 1 ? name : /(s|sh|ch|x)$/.test(name) ? name + 'es' : name + 's'
/** A thing in words, as far as somebody asks: 'furious spotted blue duck in a top hat'. */
export function describe(item: HuntItem, want: Want, n = 1): string {
  const said = (item.traits ?? []).flatMap(t => { const i = t.options.findIndex(o => o.id === want.traits?.[t.id]); return i > 0 || (i === 0 && t.says === 'noun') ? [{ says: t.says, name: t.options[i]!.name }] : [] }), part = (says: Trait['says']) => said.filter(x => x.says === says).map(x => x.name)
  return [...part('before'), ...(want.tint ? [want.tint] : []), plural(part('noun')[0] ?? item.name.toLowerCase(), n), ...part('after')].join(' ')
}
/** The same as a riddle, which never says what it is. */
export function riddle(item: HuntItem, want: Want): string {
  const tint = want.tint && item.tints?.find(t => t.name === want.tint)?.clue
  return [item.clue, tint, ...(item.traits ?? []).map(t => t.options.find(o => o.id === want.traits?.[t.id])?.clue)].filter(Boolean).join(' ')
}
