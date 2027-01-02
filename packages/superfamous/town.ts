// The city as the way in to everything (owner direction 2026-12-22: "connect
// each game in our play section to their eventual location in the city ... This
// will become the new hub, so we want a design where the places can be found in
// a 360 degree field"). Every game of Kind Robots' Play section, the studios
// beside it and every room of the Holodeck has an address here. Visitors arrive
// in the middle of the crossing, with a ring of signs round them, each hung in
// the direction its place really lies.
//
// To add a place: one entry in PLACES, on a shop front of the city's own plan
// that nobody has yet, and a topper in `townFronts.ts` if it should have one.
import type { Vec3 } from './plan.ts'
import { LAB_RIFT, LAB_SPOT } from '../wasteland/rift.ts'
import { OUTFALL, OUTFALL_SPOT } from './outfall.ts'
import { SLUICE, SLUICE_SPOT } from './sluice.ts'

export type Avenue = 'north' | 'east' | 'south' | 'west'
/** What each arm of the crossing is known for. */
export const AVENUES: Readonly<Record<Avenue, { name: string; line: string; color: string }>> = {
  north: { name: 'Splice Avenue', line: 'Arcades, claws and home', color: '#ff5fa2' },
  east: { name: 'Fuse Street', line: 'Films, music and other loud noises', color: '#ffd23f' },
  south: { name: 'The Long Drain', line: 'Boards, water and what lives under it', color: '#5fe0e6' },
  west: { name: 'Slag Causeway', line: 'Cards, cellars and the night shift', color: '#ff9a3b' },
}

/**
 * What is behind a door. `game`: the real Kind Robots game, played on the screen
 * at its front. `room`: a room of the Holodeck, walked into. `lift`: the way up to
 * the terrace where the board game is laid. `manhole` and `house` are ways in of their own,
 * and so is `rift`: the accident in the laboratory, with Zuzu's wasteland and all of his games
 * on its far side (packages/wasteland).
 * `edge`: a gate at the edge of the city, with open ground behind it (`outskirts.ts`, `pond.ts`, `curio.ts`).
 * `sea`: the sluice where the drains end (`sluice.ts`), with the Abyssal Symphony behind it.
 * `studio`: a local, browser-based Holodeck demo, entered through its show door.
 * `beach`: the drain at the end of Slag Causeway (`outfall.ts`), with Nuclear Sunset at the other end.
 */
export type Door =
  | { kind: 'game'; game: string }
  | { kind: 'studio'; game: 'break-a-leg' }
  | { kind: 'room'; room: 'media-room' | 'cube-world' | 'band-stage' | 'infinite-gallery' | 'dream-theatre' }
  | { kind: 'lift' } | { kind: 'manhole' } | { kind: 'house' } | { kind: 'rift' } | { kind: 'edge' } | { kind: 'sea' } | { kind: 'beach' }
export type TownPlace = {
  id: string; name: string; line: string; avenue: Avenue; color: string; door: Door
  /** The middle of the wall it stands against at street level, and which way that wall faces (0 north, a quarter turn east). */
  at: [number, number]; yaw: number; width: number
  /** Kind Robots' own pictures, by their address on the site without the ending: a scene, and the name as it is drawn there. */
  art?: string; title?: string
}

const N = 0, E = Math.PI / 2, S = Math.PI, W = -Math.PI / 2
export const BREAK_A_LEG_ART = 'arcade/break-a-leg'
const channel = (tab: string) => `images/channels/arcade/${tab}`, title = (tab: string) => `title-art/arcade-${tab}`

export const PLACES: readonly TownPlace[] = [
  // North, up the avenue to the letters on the hill.
  { id: 'space-couch', name: 'Space Couch', line: 'The house at the end of the street', avenue: 'north', color: '#ff4a5a', door: { kind: 'house' }, at: [18, 131], yaw: N, width: 8.6, art: 'game-of-captains/front/splash', title: title('game-of-captains') },
  { id: 'arcade', name: 'Kind Robots Arcade', line: 'A hall of cabinets, all originals', avenue: 'north', color: '#b06cff', door: { kind: 'game', game: 'arcade' }, at: [11.9, 17.5], yaw: W, width: 8.4, art: 'arcade/arcade-attract-splash', title: title('arcade') },
  { id: 'prom-of-doom', name: 'Prom of Doom', line: 'Capes, crushes and one last ball', avenue: 'north', color: '#ff5fa2', door: { kind: 'game', game: 'prom-of-doom' }, at: [-11.9, 17.5], yaw: E, width: 8.4, art: 'comet-city-academy/front/splash', title: title('comet-city-academy') },
  { id: 'save-the-plumber', name: 'Save the Plumber', line: 'Eight worlds, one wrench', avenue: 'north', color: '#4fd8c8', door: { kind: 'game', game: 'save-the-plumber' }, at: [11.9, 28.5], yaw: W, width: 8.4, art: channel('save-the-plumber'), title: title('save-the-plumber') },
  { id: 'mandarin', name: 'Mandarin Tutor', line: 'Learn a character over tea', avenue: 'north', color: '#ff5a3b', door: { kind: 'game', game: 'mandarin' }, at: [-11.9, 28.5], yaw: E, width: 8.4, art: 'images/channels/plan/mandarin', title: 'title-art/projects-mandarin' },
  { id: 'space-princess', name: 'Space Princess', line: 'Rainbow bullets, no apologies', avenue: 'north', color: '#c9a2ff', door: { kind: 'game', game: 'space-princess' }, at: [12.1, 53.4], yaw: W, width: 8.4, art: channel('rainbow-bullet-hell-space-princess'), title: title('rainbow-bullet-hell-space-princess') },
  { id: 'hopeful-hues', name: 'Hopeful Hues', line: 'Superkate\'s rainbow, three at a time', avenue: 'north', color: '#ffb04a', door: { kind: 'game', game: 'hopeful-hues' }, at: [-12.1, 53.6], yaw: E, width: 8.4, art: channel('hopeful-hues'), title: title('hopeful-hues') },
  { id: 'bhop-ring', name: 'Bhop Ring', line: 'Hop to the middle of the ring', avenue: 'north', color: '#5c8dff', door: { kind: 'game', game: 'bhop-ring' }, at: [12.1, 65.5], yaw: W, width: 7.7, art: 'bhop-ring/title' },
  { id: 'bespoke-abode', name: 'Bespoke Abode', line: 'Rooms made to measure', avenue: 'north', color: '#7dbfa8', door: { kind: 'game', game: 'bespoke-abode' }, at: [-12.1, 64.4], yaw: E, width: 8.4, art: channel('bespoke-abode'), title: title('bespoke-abode') },
  { id: 'cube-world', name: 'Cube World', line: 'WizBattle, walk in', avenue: 'north', color: '#ff7a59', door: { kind: 'room', room: 'cube-world' }, at: [12.9, 89], yaw: W, width: 8.4 },
  { id: 'hybridizer', name: 'Hybridizer', line: 'Any two things, together at last', avenue: 'north', color: '#8dff4a', door: { kind: 'game', game: 'hybridizer' }, at: [-12.1, 88.4], yaw: E, width: 7.5, art: 'images/channels/projects/hybridizer', title: 'title-art/projects-hybridizer' },

  // East, along the picture palace.
  { id: 'band-stage', name: 'Kind Band', line: 'The stage door is open', avenue: 'east', color: '#4f9dff', door: { kind: 'room', room: 'band-stage' }, at: [17.5, 11.9], yaw: S, width: 8.4, art: 'kind-band/kind-band-highlight' },
  { id: 'superfamous', name: 'Superfamous', line: 'The board game, up above the smog', avenue: 'east', color: '#ffd23f', door: { kind: 'lift' }, at: [17.6, -14.2], yaw: N, width: 4, art: channel('superfamous'), title: title('superfamous') },
  { id: 'video-studio', name: 'Video Studio', line: 'Make a picture move', avenue: 'east', color: '#ff3b4a', door: { kind: 'game', game: 'video-studio' }, at: [28.5, 11.9], yaw: S, width: 8.4, art: 'images/channels/projects/video-generator', title: 'title-art/projects-video-generator' },
  { id: 'art-studio', name: 'Art Studio', line: 'Every picture starts here', avenue: 'east', color: '#ff9fb0', door: { kind: 'game', game: 'art-studio' }, at: [53.4, 12.1], yaw: S, width: 8.4, art: 'images/dashboard-tabs/art/generate', title: 'title-art/projects-art' },
  { id: 'media-room', name: 'Media Room', line: 'Films, photos, music and 3D', avenue: 'east', color: '#46bfbd', door: { kind: 'room', room: 'media-room' }, at: [59, -12.5], yaw: N, width: 8.4 },
  { id: 'infinite-gallery', name: 'Infinite Gallery', line: 'Screens all around, step in', avenue: 'east', color: '#ffdca3', door: { kind: 'room', room: 'infinite-gallery' }, at: [65.5, 12.1], yaw: S, width: 7.8 },
  { id: 'sliding-tile-gallery', name: 'Sliding Tile Gallery', line: 'Postcards that will not sit still', avenue: 'east', color: '#6fc3ff', door: { kind: 'game', game: 'sliding-tile-gallery' }, at: [87.8, 12.1], yaw: S, width: 6.4, art: channel('sliding-tile-gallery'), title: title('sliding-tile-gallery') },
  { id: 'zuzu-wasteland', name: 'Zuzu\'s Wasteland', line: 'There has been an accident at the lab', avenue: 'east', color: '#ff7a2b', door: { kind: 'rift' }, at: [LAB_RIFT.at[0], LAB_RIFT.at[2]], yaw: W, width: 3.4, art: 'zuzu-showdown-art/hall-card' },
  { id: 'observatory', name: 'Constellation Prize', line: 'Stars, some of them in the right place', avenue: 'east', color: '#ffd65a', door: { kind: 'edge' }, at: [113, 45], yaw: W, width: 9 },
  { id: 'pond', name: 'What the Duck?!', line: 'Something has been left in the bath', avenue: 'east', color: '#ffd42e', door: { kind: 'edge' }, at: [113, -45], yaw: W, width: 9 },
  { id: 'dream-theatre', name: 'The Dream Theatre', line: 'A picture palace, adrift in the clouds', avenue: 'east', color: '#ff7d92', door: { kind: 'room', room: 'dream-theatre' }, at: [88.3, -12.1], yaw: N, width: 7.4 },

  // South, down to the water.
  { id: 'slime-city', name: 'Slime City', line: 'Down the manhole. Mind the drip', avenue: 'south', color: '#d5ff22', door: { kind: 'manhole' }, at: [17.6, -58.4], yaw: W, width: 2.6, art: 'images/slime-city/slime-city-01-radioactive-gutter-desktop', title: 'slime-city/title/slime-city-title' },
  { id: 'checkmate-chaos', name: 'Checkmate Chaos', line: 'Chess, until it is not', avenue: 'south', color: '#d86cff', door: { kind: 'game', game: 'checkmate-chaos' }, at: [-11.9, -17.5], yaw: E, width: 8.4, art: channel('checkmate-chaos'), title: title('checkmate-chaos') },
  { id: 'chessweeper', name: 'Chessweeper', line: 'Chess, mines and saw blades', avenue: 'south', color: '#ff5a52', door: { kind: 'game', game: 'chessweeper' }, at: [-11.9, -28.5], yaw: E, width: 8.4, art: 'chessweeper/link-preview', title: title('chessweeper') },
  { id: 'ruler-hooked', name: 'The Ruler Is Hooked', line: 'Fish first, rule later', avenue: 'south', color: '#5fc8ff', door: { kind: 'game', game: 'ruler-hooked' }, at: [12.1, -52.6], yaw: W, width: 8.1, art: channel('ruler-hooked'), title: title('ruler-hooked') },
  { id: 'downward-mobility', name: 'Downward Mobility', line: 'The elevator only goes down', avenue: 'south', color: '#b8ff6a', door: { kind: 'game', game: 'downward-mobility' }, at: [-12.1, -53.6], yaw: E, width: 8.4, art: channel('shifting-desks'), title: title('shifting-desks') },
  { id: 'aquarium', name: 'Cthulhuquarium', line: 'Feed the things in the tank', avenue: 'south', color: '#4fd0a8', door: { kind: 'game', game: 'aquarium' }, at: [12.1, -64.7], yaw: W, width: 8.4, art: channel('aquarium'), title: title('aquarium') },
  { id: 'ecotone', name: 'Ecotone', line: 'A festival, a fog, a very long banana slug', avenue: 'south', color: '#8fd06a', door: { kind: 'game', game: 'ecotone' }, at: [-12.1, -64.4], yaw: E, width: 8.4, art: channel('ecotone'), title: title('ecotone') },
  { id: 'farm', name: 'Slime City Farm', line: 'It used to be a small field', avenue: 'south', color: '#ffcf5a', door: { kind: 'edge' }, at: [42, -111], yaw: N, width: 7 },
  { id: 'wood', name: 'Overflow Wood', line: 'Where the drain comes out, things grow', avenue: 'south', color: '#4fe0b0', door: { kind: 'edge' }, at: [-42, -111], yaw: N, width: 7 },

  // West, where the lamps get further apart.
  { id: 'break-a-leg', name: 'Break a Leg!', line: 'Debbie Danger’s Movement Studio', avenue: 'west', color: '#ff829b', door: { kind: 'studio', game: 'break-a-leg' }, at: [-17.5, 11.94], yaw: S, width: 8.4, art: BREAK_A_LEG_ART },
  { id: 'tarot', name: 'Kind Tarot', line: 'The cards already know you came', avenue: 'west', color: '#9b6bff', door: { kind: 'game', game: 'tarot' }, at: [-17.5, -11.9], yaw: N, width: 8.4, art: 'images/channels/projects/tarot', title: 'title-art/projects-tarot' },
  { id: 'crystal-street', name: 'Crystal Street', line: 'Halloween week, 1986', avenue: 'west', color: '#8fb0ff', door: { kind: 'game', game: 'crystal-street' }, at: [-28.5, -11.9], yaw: N, width: 8.4, art: 'crystal-street/link-preview', title: title('crystal-street') },
  { id: 'monstrique', name: 'Monstrique', line: 'The last call was for you', avenue: 'west', color: '#ff6fae', door: { kind: 'game', game: 'monstrique' }, at: [-51.3, -11.3], yaw: N, width: 6.9, art: 'monstrique/front/hero', title: title('monstrique') },
  { id: 'deepheart', name: 'Deepheart', line: 'Down the stairs, deck in hand', avenue: 'west', color: '#ff6a2b', door: { kind: 'game', game: 'deepheart' }, at: [-59, -11.3], yaw: N, width: 6.9, title: 'deepheart/title/deepheart-title' },
  { id: 'memory-dungeon', name: 'Memory Dungeon', line: 'You have seen this card before', avenue: 'west', color: '#b8a2ff', door: { kind: 'game', game: 'memory-dungeon' }, at: [-66.7, -11.3], yaw: N, width: 6.9, art: channel('experiments'), title: title('experiments') },
  { id: 'curio', name: 'The Curio Shop', line: 'Curiosities and questionable decisions', avenue: 'west', color: '#b08aff', door: { kind: 'edge' }, at: [-113, 45], yaw: E, width: 9 },
  { id: 'abyssal', name: 'The Abyssal Symphony', line: 'The sea is standing in the sluice. Walk in', avenue: 'west', color: '#4fe6e0', door: { kind: 'sea' }, at: [SLUICE.at[0], SLUICE.at[2]], yaw: N, width: 6 },
  { id: 'sunset', name: 'Nuclear Sunset', line: 'There is a beach at the end of the drain', avenue: 'west', color: '#ff7a4a', door: { kind: 'beach' }, at: [OUTFALL.at[0], OUTFALL.at[2]], yaw: E, width: 6 },
]
export const placeOf = (id: string) => PLACES.find(place => place.id === id)

/** How far a front stands out from its wall, and how far off its owner's guests are put down. */
export const PORCH = { deep: 1.25, high: 3.8, stand: 3.4 }
export type Spot = { feet: Vec3; look: Vec3 }
/** Where somebody who asked for a place is put down: on the pavement, facing its door. */
export function spotOf(place: TownPlace): Spot {
  const { door, at: [x, z], yaw } = place
  // A step short of the manhole, in the mouth of its alley.
  if (door.kind === 'manhole') return { feet: [x - 4.4, 0, z], look: [x, 0.4, z] }
  if (door.kind === 'lift') return { feet: [x, 0, z + 3], look: [x, 1.7, z] }
  if (door.kind === 'rift') return LAB_SPOT
  if (door.kind === 'sea') return SLUICE_SPOT
  if (door.kind === 'beach') return OUTFALL_SPOT
  const off = PORCH.deep + (door.kind === 'house' ? 4.5 : PORCH.stand)
  return { feet: [x + Math.sin(yaw) * off, 0, z + Math.cos(yaw) * off], look: [x, 1.7, z] }
}

/** Where everybody arrives: the middle of the crossing, looking up the avenue at the hill. */
export const ARRIVAL: Spot = { feet: [0, 0, 0], look: [0, 2.6, 20] }
/** The ring of signs round it: how far off, and the middle height of each of its rows, near places in the lowest. */
export const RING = { radius: 8.8, rows: [3.35, 4.6, 5.85], near: [47, 62], wide: 1.95, tall: 1.12, tilt: 0.2, gap: 13.4 * Math.PI / 180 } as const
export type RingSign = { place: TownPlace; at: Vec3; yaw: number; metres: number; row: number }
const turnOf = (place: TownPlace) => { const [x, , z] = spotOf(place).feet; return Math.atan2(x, z) }
/** Pushes signs of one row apart until none overlaps, each as near as can be to the way its place really lies. */
export function spread(turns: readonly number[], gap: number): number[] {
  const order = turns.map((turn, i) => ({ i, turn, at: turn })).sort((a, b) => a.turn - b.turn), n = order.length
  for (let round = 0; round < 400; round++) for (let k = 0; k < n; k++) {
    const a = order[k]!, b = order[(k + 1) % n]!, far = (b.at + (k === n - 1 ? 2 * Math.PI : 0)) - a.at
    if (n > 1 && far < gap) { a.at -= (gap - far) / 2; b.at += (gap - far) / 2 }
    // A light pull home, so that a crowd settles round where it belongs.
    if (round < 340) a.at += (a.turn - a.at) * 0.02
  }
  const out: number[] = []
  for (const { i, at } of order) out[i] = at
  return out
}
/** Every place's sign, in a row by how far away it is. */
export function ringSigns(places: readonly TownPlace[] = PLACES): RingSign[] {
  const far = places.map(place => { const [x, , z] = spotOf(place).feet; return Math.hypot(x, z) })
  const rows = RING.rows.map((_, row) => places.map((_, i) => i).filter(i => RING.near.filter(edge => far[i]! >= edge).length === row))
  return rows.flatMap((list, row) => {
    const turns = spread(list.map(i => turnOf(places[i]!)), RING.gap)
    return list.map((i, k) => ({ place: places[i]!, at: [Math.sin(turns[k]!) * RING.radius, RING.rows[row]!, Math.cos(turns[k]!) * RING.radius] as Vec3, yaw: turns[k]! + Math.PI, metres: Math.round(far[i]!), row }))
  })
}
