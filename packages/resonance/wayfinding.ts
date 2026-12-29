// Finding one's way in the music worlds (Conductor resonance-worlds t-029; the owner on 2026-12-25, after his
// first visit: "We should have teleport links with images for each of the other soundscape rooms", "it would be
// great if there was an indicator of where to find it on the map inside each level"). For each world: where its
// guide board stands, where its music player is and what somebody would call it, and a map of the place. Pure
// data, in each world's own metres: x east, y up, z north, which is also up on the map and the way
// everybody faces as they arrive.
import { ARCH as SEA_ARCH, BOOTH as SEA_BOOTH, FLOOR, GATE, ORGAN, PIECES, PILLARS, SEATS as SEA_SEATS, STEPS, TEMPLE, ground as seaFloor } from '../abyssal/plan.ts'
import { ARRIVAL as SEA_ARRIVAL } from '../abyssal/plan.ts'
import { ARRIVAL as DREAM_ARRIVAL, DECK, DOORS, DREAM, HIFI, SEATS as DREAM_SEATS, STAGE } from '../dream-theatre/plan.ts'
import { ARCH as GLEN_ARCH, BEDS, BOOTH as GLEN_BOOTH, CAPS, GLEN, OAK, POOL, SEATS as GLEN_SEATS, STONES } from '../faerie/plan.ts'
import { CLUB } from '../neon/club.ts'
import { BEACH, BINGO, BLANKETS, BOARDS, BOOTH as BEACH_BOOTH, CABANA, CABANAS, CLIFF, DRAIN, FIRE, POOLS, RADIO, ROCKS, SEA, SEATS as BEACH_SEATS, TOWER } from '../sunset/plan.ts'
import { BOOTH as CLUB_BOOTH, DECKS, LUCKY, PODIUMS, TILES, WALL } from '../neon/plan.ts'

export type Vec3 = [number, number, number]
type Flat = readonly [x: number, z: number]
/** What a map is drawn with, in the order it is given. */
export type MapShape =
  | { kind: 'disc'; at: Flat; r: number; tone: string; edge?: string }
  | { kind: 'line'; points: readonly Flat[]; wide: number; tone: string }
  | { kind: 'box'; at: Flat; half: Flat; tone: string; edge?: string; yaw?: number }
/** Something worth walking to. `sign`: what is drawn there. */
export type MapMark = { sign: 'door' | 'sisters' | 'seat' | 'thing'; at: Flat; label?: string }
export type WayWorld = {
  /** Its id on the Places list, which is also its zone; and its id among the worlds with effects. */
  id: 'abyssal' | 'faerie' | 'neon' | 'dream-theatre' | 'sunset'; effects: string
  name: string
  origin: Vec3
  /** Where somebody is put down. */
  arrival: Vec3
  /** The guide board: the floor under its middle, and which way somebody looks who reads it. One that `hangs` has its middle so high, and is so much larger. */
  board: { at: Vec3; yaw: number; hangs?: { high: number; size: number } }
  /** The music player: what it is, where its mark hangs over it, and where one stands to use it. */
  player: { name: string; where: string; at: Vec3; mark: number; feet: Vec3 }
  map: { middle: Flat; /** Metres shown to each side of the middle. */ half: number; ground: string; shapes: readonly MapShape[]; marks: readonly MapMark[] }
  look: WayLook
}
/** How its board and its marks are painted. */
export type WayLook = { ground: readonly [string, string]; rim: string; title: string; text: string; soft: string; key: string; lit: string; litText: string; mark: string; font: string }

const flat = ([x, , z]: Readonly<Vec3>): Flat => [x, z]
const round = (r: number, from: number, to: number, steps = 24): Flat[] => Array.from({ length: steps + 1 }, (_, i) => { const a = from + (to - from) * i / steps; return [Math.sin(a) * r, Math.cos(a) * r] })
/** So far in front of something whose front is turned by `yaw` from the south. */
const before = ([x, y, z]: Readonly<Vec3>, yaw: number, far: number): Vec3 => [x - Math.sin(yaw) * far, y, z - Math.cos(yaw) * far]
const facing = (from: Readonly<Vec3>, to: Readonly<Vec3>) => Math.atan2(to[0] - from[0], to[2] - from[2])
const sans = 'system-ui, sans-serif'
const board = (at: Vec3, reader: Readonly<Vec3>) => ({ at, yaw: facing(reader, at) })

const SHELL = PIECES[0]!, SEA_BOARD: Vec3 = [-2.8, seaFloor(-2.8, -25.1), -25.1]
const DEEP = 39
export const WAY_WORLDS: readonly WayWorld[] = [
  {
    id: 'abyssal', effects: 'abyssal', name: 'The Abyssal Symphony', origin: [0, 0, 1500], arrival: SEA_ARRIVAL.feet, board: board(SEA_BOARD, SEA_ARRIVAL.feet),
    player: { name: 'The seashell', where: 'straight ahead in the hall', at: SHELL.at, mark: 2.5, feet: before(SHELL.at, 0, 2) },
    map: {
      middle: [0, -3], half: DEEP, ground: '#0d4a5c',
      shapes: [
        { kind: 'disc', at: [0, -2], r: 33, tone: '#17687a' },
        { kind: 'box', at: [0, 34], half: [30, 8], tone: '#06283c' },
        { kind: 'line', points: [flat(GATE.at), [0, -FLOOR.radius]], wide: 5, tone: '#d9c79a' },
        { kind: 'disc', at: [0, 0], r: FLOOR.radius, tone: '#cdbd96', edge: '#f2e6c4' },
        ...STEPS.rows.map(([r]): MapShape => ({ kind: 'line', points: [...round(r + STEPS.deep / 2, STEPS.from, STEPS.to)], wide: 1.1, tone: '#a5946d' })),
        ...STEPS.rows.map(([r]): MapShape => ({ kind: 'line', points: [...round(r + STEPS.deep / 2, -STEPS.to, -STEPS.from)], wide: 1.1, tone: '#a5946d' })),
        ...PILLARS.map((p): MapShape => ({ kind: 'disc', at: flat(p.at), r: 1.1, tone: '#fff6dc' })),
        ...[-1, 1].map((s): MapShape => ({ kind: 'disc', at: [s * SEA_ARCH.half, SEA_ARCH.z], r: 1.7, tone: '#8fb3a8' })),
        { kind: 'disc', at: flat(TEMPLE.at), r: TEMPLE.radius, tone: '#8fa99a', edge: '#d8e6d2' },
        { kind: 'disc', at: flat(ORGAN.at), r: 3, tone: '#ff8f9c' },
      ],
      marks: [
        { sign: 'door', at: flat(GATE.at), label: 'Way out' }, { sign: 'sisters', at: flat(SEA_BOOTH.at), label: 'DJs' },
        ...SEA_SEATS.map((s): MapMark => ({ sign: 'seat', at: flat(s.at) })), { sign: 'thing', at: flat(PIECES[1]!.at), label: 'Clam' }, { sign: 'thing', at: flat(PIECES[4]!.at), label: 'Bell' }, { sign: 'thing', at: flat(PIECES[3]!.at), label: 'Coral pipes' },
      ],
    },
    look: { ground: ['#0b3a4c', '#071d33'], rim: '#e8d5a2', title: '#fdf6de', text: '#d6f3ef', soft: '#9cc9cb', key: '#165a6b', lit: '#8ff0e2', litText: '#05303a', mark: '#8ff0e2', font: 'Georgia, serif' },
  },
  {
    id: 'faerie', effects: 'faerie', name: 'The Faerie Frequency', origin: [...GLEN.origin], arrival: [GLEN.arrival[0], 0, GLEN.arrival[2]], board: board([-2.2, 0, -7.3], [0, 0, -10.6]),
    player: { name: 'The wooden altar', where: 'straight ahead in the clearing', at: [...GLEN.altar], mark: 2.2, feet: before(GLEN.altar, 0, 2.1) },
    map: {
      middle: [0, 2.6], half: 20.5, ground: '#1f4a34',
      shapes: [
        { kind: 'disc', at: [0, 1], r: 17, tone: '#3d7a48' }, { kind: 'disc', at: [0, 0.5], r: 10.5, tone: '#5d9a56' },
        { kind: 'disc', at: flat(POOL.at), r: POOL.wide, tone: '#57b5cf', edge: '#b4ecf2' },
        ...BEDS.map((b): MapShape => ({ kind: 'disc', at: flat(b.at), r: b.wide, tone: '#d79ad0' })),
        ...STONES.map((s): MapShape => ({ kind: 'disc', at: flat(s.at), r: 0.42, tone: '#dfe6cf' })),
        { kind: 'disc', at: flat(OAK.at), r: OAK.radius + 1.2, tone: '#7a5a38', edge: '#b98c56' },
        ...CAPS.map((c): MapShape => ({ kind: 'disc', at: flat(c.at), r: 0.44, tone: '#ffb3a0' })),
      ],
      marks: [
        { sign: 'door', at: flat(GLEN_ARCH.at), label: 'Way out' }, { sign: 'sisters', at: flat(GLEN_BOOTH.at), label: 'DJs' }, { sign: 'thing', at: flat(OAK.at), label: 'Old oak' },
        { sign: 'thing', at: flat(CAPS[6]!.at), label: 'Mushrooms' }, ...GLEN_SEATS.map((s): MapMark => ({ sign: 'seat', at: flat(s.at) })),
      ],
    },
    look: { ground: ['#2c4a35', '#1a2c28'], rim: '#d9b777', title: '#fff3d6', text: '#e6f1d8', soft: '#b3cda6', key: '#42694a', lit: '#ffdc8c', litText: '#2b2a14', mark: '#ffe3a0', font: 'Georgia, serif' },
  },
  {
    id: 'neon', effects: 'neon', name: 'Neon Neko Underground', origin: [...CLUB.origin], arrival: [CLUB.arrival[0], 0, CLUB.arrival[2]], board: { ...board([4.5, 0, -4.6], [0, 0, -11]), hangs: { high: 3.12, size: 1.3 } },
    player: { name: 'The DJ decks', where: 'on the left as you come in', at: [...DECKS.at], mark: 2.7, feet: before(DECKS.at, DECKS.yaw, 1.9) },
    map: {
      middle: [0, -0.4], half: 12.6, ground: '#120d26',
      shapes: [
        { kind: 'box', at: [0, -0.5], half: [9.4, 11.6], tone: '#241a44', edge: '#ed7abc' },
        { kind: 'box', at: [0, 0], half: [TILES.half, TILES.to], tone: '#4a2c7c', edge: '#80e2dc' },
        ...[-2.2, -1.1, 0, 1.1, 2.2].map((x): MapShape => ({ kind: 'line', points: [[x, TILES.from], [x, TILES.to]], wide: 0.05, tone: '#80e2dc' })),
        { kind: 'box', at: [0, WALL.z], half: [WALL.half, 0.35], tone: '#ed7abc' },
        ...PODIUMS.map((p): MapShape => ({ kind: 'disc', at: flat(p.at), r: p.radius, tone: '#8e5bd0', edge: '#d7b8ff' })),
      ],
      marks: [{ sign: 'sisters', at: flat(CLUB_BOOTH.at), label: 'DJs' }, { sign: 'thing', at: flat(LUCKY.at), label: 'Lucky cat' }, { sign: 'thing', at: [0, 1.6], label: 'Dance floor' }],
    },
    look: { ground: ['#1b1638', '#2a0f3e'], rim: '#ed7abc', title: '#fff3f9', text: '#e8def9', soft: '#b6aad5', key: '#4c3164', lit: '#80e2dc', litText: '#162d33', mark: '#80e2dc', font: sans },
  },
  {
    id: 'dream-theatre', effects: 'theatre', name: 'The Dream Theatre', origin: [...DREAM.origin], arrival: DREAM_ARRIVAL.feet, board: board([2.6, 0, -6.2], DREAM_ARRIVAL.feet),
    player: { name: 'The walnut hi-fi', where: 'on the left of the hall', at: HIFI.at, mark: 2.9, feet: before(HIFI.at, HIFI.yaw, 2.1) },
    map: {
      middle: [0, 2.4], half: 15.4, ground: '#6a4f8e',
      shapes: [
        { kind: 'disc', at: [-9, 12], r: 5, tone: '#8a6cae' }, { kind: 'disc', at: [10, 13], r: 5.5, tone: '#8a6cae' }, { kind: 'disc', at: [12, -9], r: 4, tone: '#7d609f' }, { kind: 'disc', at: [-12, -9], r: 4.4, tone: '#7d609f' },
        { kind: 'disc', at: [0, 0], r: DECK.radius, tone: '#a4683f', edge: '#e2a33a' },
        { kind: 'box', at: [0, STAGE.front + 3.6], half: [STAGE.half, 3.6], tone: '#8a1f40', edge: '#f0b04a' },
        ...DREAM_SEATS.map((s): MapShape => ({ kind: 'box', at: flat(s.at), half: [s.box[0] / 2, s.box[2] / 2], tone: '#c23a5a', edge: '#ffc7b0', yaw: s.id === 'rail' ? 1.6 : 0 })),
        { kind: 'box', at: flat(HIFI.at), half: [HIFI.width / 2, HIFI.deep / 2], tone: '#5a3420', yaw: HIFI.yaw },
      ],
      marks: [{ sign: 'door', at: flat(DOORS.at), label: 'Way out' }, { sign: 'seat', at: flat(DREAM_SEATS[0]!.at), label: 'Sofa' }, { sign: 'seat', at: flat(DREAM_SEATS[3]!.at), label: 'Cushions' }, { sign: 'seat', at: flat(DREAM_SEATS[4]!.at) }],
    },
    look: { ground: ['#4a1838', '#24143a'], rim: '#e2a33a', title: '#ffe9c4', text: '#f6dcc0', soft: '#d3a894', key: '#6a2a40', lit: '#f0b04a', litText: '#2a1020', mark: '#ffd98a', font: 'Georgia, serif' },
  },
  {
    id: 'sunset', effects: 'sunset', name: 'Nuclear Sunset', origin: [...BEACH.origin], arrival: [BEACH.arrival[0], 0, BEACH.arrival[2]], board: board([-3.4, 0, -10.4], [0, 0, -17.5]),
    player: { name: 'The giant radio', where: 'on the right as you come in', at: [...RADIO.at], mark: 3.5, feet: before(RADIO.at, RADIO.yaw, 2.4) },
    map: {
      middle: [1.5, 2.6], half: 24.5, ground: '#1d8f9e',
      shapes: [
        { kind: 'box', at: [0, -6], half: [60, SEA.line + 4], tone: '#ffcf9a' }, { kind: 'line', points: [[-60, SEA.line - 1.6], [60, SEA.line - 1.6]], wide: 2.6, tone: '#e79a8a' }, { kind: 'line', points: [[-60, SEA.line + 1.6], [60, SEA.line + 1.6]], wide: 0.8, tone: '#e8fff4' },
        { kind: 'line', points: CLIFF.map(([x, z]) => [x, z - 5] as const), wide: 11, tone: '#6d7f58' }, { kind: 'box', at: [DRAIN.at[0], DRAIN.at[2] - 1], half: [DRAIN.half, 2], tone: '#3b2a4a' },
        ...ROCKS.map((r): MapShape => ({ kind: 'disc', at: flat(r.at), r: Math.max(r.size[0], r.size[2]), tone: '#4f4a66' })), ...POOLS.map((p): MapShape => ({ kind: 'disc', at: flat(p.at), r: p.radius, tone: '#59f0b8', edge: '#d8fff0' })),
        { kind: 'box', at: flat(BINGO.at), half: [BINGO.half, BINGO.half], tone: '#fff3d8', edge: '#e8475c' }, ...BLANKETS.map((b): MapShape => ({ kind: 'box', at: flat(b.at), half: [0.85, 1.1], tone: '#ff6f91', yaw: b.yaw })),
        ...CABANAS.map((c, i): MapShape => ({ kind: 'box', at: [c.at[0], c.at[2] - CABANA.deep / 2], half: [CABANA.half, CABANA.deep / 2], tone: ['#e0552a', '#3a62d6', '#6bb52e', '#c22c3c', '#d83f9c'][i]!, yaw: c.yaw })),
        ...BOARDS.map((b, i): MapShape => ({ kind: 'disc', at: flat(b.at), r: 0.45, tone: ['#46e6c8', '#ff5a7d', '#ffd23f'][i % 3]! })), { kind: 'box', at: flat(TOWER.at), half: [TOWER.half, TOWER.half], tone: '#d8324f', edge: '#fff' }, { kind: 'disc', at: flat(FIRE), r: 0.9, tone: '#ff8a2e' },
      ],
      marks: [
        { sign: 'door', at: flat(DRAIN.at), label: 'Slime City' }, { sign: 'sisters', at: flat(BEACH_BOOTH.at), label: 'DJs and band' }, { sign: 'thing', at: flat(BINGO.at), label: 'Bingo' }, { sign: 'thing', at: [CABANAS[2]!.at[0], CABANAS[2]!.at[2]], label: 'Cabanas' }, { sign: 'thing', at: [BOARDS[5]!.at[0], BOARDS[5]!.at[2]], label: 'Surfboards' },
        ...BEACH_SEATS.map((s): MapMark => ({ sign: 'seat', at: flat(s.at) })),
      ],
    },
    look: { ground: ['#5a1650', '#1d1040'], rim: '#ffb52e', title: '#fff1cf', text: '#ffe0d0', soft: '#ffb0a0', key: '#8a2458', lit: '#46e6c8', litText: '#0c2f38', mark: '#ffd23f', font: '"Trebuchet MS", system-ui, sans-serif' },
  },
]
export type WayId = WayWorld['id']
export const wayWorld = (zone: string): WayWorld | null => WAY_WORLDS.find(w => w.id === zone) ?? null
/** The others, in the order of the list. */
export const otherWorlds = (id: string) => WAY_WORLDS.filter(w => w.id !== id)
/** Where a place in the world is on a square map of this size: right and down from its top left corner. */
export function onMap({ map: { middle, half } }: Pick<WayWorld, 'map'>, x: number, z: number, size: number): [number, number] {
  return [(0.5 + (x - middle[0]) / half / 2) * size, (0.5 - (z - middle[1]) / half / 2) * size]
}
