// Whose street it is. The hub is the middle of Slime City (owner direction
// 2026-12-23: "the city in Superfamous should be slime city, or at least one of the
// Burroughs"), and six of the card game's seven districts meet here round the
// seventh, the Pitworks. The names, crews and streets are the game's own
// (kind_robots utils/slimeCity); docs/slime-city-streets.md says what is not.

export type Turf = 'chimera' | 'foundry' | 'undertow' | 'redline' | 'needles' | 'crown'
export const TURF_IDS: readonly Turf[] = ['chimera', 'foundry', 'undertow', 'redline', 'needles', 'crown']
/** What a storey is built of; a wall look of the plan. */
type Storey = 'flats' | 'glass' | 'deco' | 'brick' | 'plate' | 'stone' | 'shutter' | 'flesh'
export type TurfLook = {
  name: string; crew: string
  /** Paint for the walls, from the street up; what trims them, and what shines. */
  walls: readonly string[]; trim: string; glow: string
  /** At the street, in the middle, and at the top of anything tall, where the money is. */
  street: readonly Storey[]; middle: readonly Storey[]; top: readonly Storey[]
}
export const TURFS: Readonly<Record<Turf, TurfLook>> = {
  chimera: { name: 'Chimera Heights', crew: 'Gene Riot Catgirls', walls: ['#3f7f8c', '#6a5aa8', '#4a93a0', '#8a5aa0', '#5a6fb0'], trim: '#ff5fb0', glow: '#4ff0e0', street: ['stone', 'plate', 'shutter'], middle: ['flats', 'flats', 'plate'], top: ['glass', 'deco'] },
  foundry: { name: 'The Foundry', crew: 'Ironjaw Chrome Lizards', walls: ['#a8583a', '#8a5a4a', '#b0703a', '#6f6b8a', '#94483c'], trim: '#ffb03a', glow: '#ff8a2a', street: ['plate', 'brick', 'plate'], middle: ['brick', 'flats', 'plate'], top: ['plate', 'flats'] },
  undertow: { name: 'The Undertow', crew: 'Undertow Intelligence', walls: ['#2f6a86', '#3a5a94', '#2f7f7a', '#4a5a8a', '#3a4a78'], trim: '#5fe0e6', glow: '#3fd0ff', street: ['brick', 'stone', 'brick'], middle: ['flats', 'brick'], top: ['flats', 'glass'] },
  redline: { name: 'Redline Riot', crew: 'Anarkiss', walls: ['#c02f52', '#a83a78', '#d0503f', '#8a2f6a', '#b8407f'], trim: '#ffd23f', glow: '#ff3b6a', street: ['shutter', 'brick', 'stone'], middle: ['flats', 'deco'], top: ['deco', 'glass'] },
  needles: { name: 'Needle Alley', crew: 'Queen Pin & the Bloodfairies', walls: ['#7a3f9a', '#94407f', '#5a3a94', '#a04a94', '#6a3a78'], trim: '#ff4fd0', glow: '#c77dff', street: ['brick', 'shutter', 'brick'], middle: ['flats', 'brick'], top: ['flats', 'deco'] },
  crown: { name: 'Crown Market', crew: 'The Meat Exchange', walls: ['#b08a3a', '#7a3040', '#c0a050', '#5a2a3c', '#947040'], trim: '#ffd86a', glow: '#ffc04a', street: ['stone', 'deco', 'stone'], middle: ['deco', 'stone'], top: ['deco', 'glass'] },
}
/** Which crew holds a block, by its column from the west and its row from the south. */
const HOLDS: readonly (readonly Turf[])[] = [
  ['foundry', 'undertow', 'undertow', 'undertow', 'crown', 'crown'],
  ['foundry', 'foundry', 'undertow', 'undertow', 'crown', 'crown'],
  ['foundry', 'foundry', 'undertow', 'undertow', 'redline', 'crown'],
  ['foundry', 'foundry', 'chimera', 'redline', 'redline', 'redline'],
  ['foundry', 'chimera', 'chimera', 'chimera', 'needles', 'redline'],
  ['chimera', 'chimera', 'chimera', 'chimera', 'needles', 'needles'],
]
export const turfAt = (col: number, row: number): Turf => HOLDS[row]![col]!
