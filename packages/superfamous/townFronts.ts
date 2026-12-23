// What stands at every address of the town: a porch over the old shop window with
// a screen or a doorway in it, a name board with something on top that says what
// it is from down the street, and the ring of signs round the middle. Parts and
// boxes only, apart from the city's own plan, which the Blender set is made of.
import { Builder, LIFT } from './plan.ts'
import type { Lamp, Panel, Part, Solid, Vec3 } from './plan.ts'
import { MANHOLE } from './manhole.ts'
import { house } from './townHouse.ts'
import type { House } from './townHouse.ts'
import { AVENUES, PLACES, PORCH, RING, ringSigns } from './town.ts'
import type { Avenue, RingSign, TownPlace } from './town.ts'

/** The screen at a front, and the board with the name on it. Metres; heights are of their middles. */
export const FRONT = { screen: { width: 3.4, height: 2.125, y: 1.87 }, board: { width: 7.1, height: 1.57, y: 4.82 }, door: { width: 2.3, height: 2.85 } } as const
/** Four boards low on the ring that name the avenues, and the same names again on the taxi stands. */
export const AVENUE_SIGN = { width: 2.1, height: 0.465, y: 2.42 }
export type TownPanel = Panel & { place: string }
export type Town = {
  parts: Part[]; solids: Solid[]; lamps: Lamp[]
  screens: TownPanel[]; names: TownPanel[]
  /** The Space Couch's house, in the pieces that come and go. */
  house: Pick<House, 'roof' | 'shut' | 'ajar'>
  ring: RingSign[]; avenues: (Panel & { avenue: Avenue })[]
}

const DARK = '#120626', NIGHT = '#241442', CREAM = '#fff0dc', GOLD = '#ffd23f'
const mix = (a: string, b: string, k: number) => '#' + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('')

/** Puts pieces up against one wall: across it, up, and out from it. */
class Stand {
  readonly place: TownPlace
  private readonly b: Builder
  private readonly base: Vec3
  constructor(b: Builder, place: TownPlace, base: Vec3 = [0, 0, 0]) { this.b = b; this.place = place; this.base = base }
  at([across, up, out]: Vec3): Vec3 {
    const { at: [x, z], yaw } = this.place, c = Math.cos(yaw), s = Math.sin(yaw), a = across + this.base[0], o = out + this.base[2]
    return [x + c * a + s * o, up + this.base[1], z - s * a + c * o]
  }
  p(shape: Part['shape'], at: Vec3, size: Vec3, color: string, look: Part['look'] = 'plain', more: Partial<Part> = {}) {
    this.b.part(shape, this.at(at), size, color, look, { ...more, yaw: this.place.yaw + (more.yaw ?? 0) })
  }
  solid(at: Vec3, [w, h, d]: Vec3) { const side = Math.abs(Math.sin(this.place.yaw)) > 0.5; this.b.solid(this.at(at), side ? [d, h, w] : [w, h, d]) }
  lamp(at: Vec3, power: number, color = this.place.color) { this.b.lamp(this.at(at), color, power) }
}
type Topper = (s: Stand) => void
const eyes = (s: Stand, y: number, out: number, gap = 0.34, color = CREAM) => { for (const k of [-1, 1]) { s.p('ball', [k * gap, y, out], [0.42, 0.5, 0.2], color, 'glow'); s.p('ball', [k * gap, y + 0.12, out + 0.09], [0.16, 0.26, 0.1], DARK) } }

/** One thing for the top of each name board, about two metres high. A place without one gets a star. */
export const TOPPERS: Readonly<Record<string, Topper>> = {
  arcade: s => { s.p('box', [0, 0, 0], [1.9, 0.5, 1.1], '#2b1a52'); s.p('tube', [-0.35, 0.5, 0], [0.2, 0.9, 0.2], CREAM); s.p('ball', [-0.35, 1.2, 0], [0.75, 0.75, 0.75], '#ff3b5c'); s.p('tube', [0.45, 0.5, 0.15], [0.42, 0.14, 0.42], '#5fe0e6', 'glow'); s.p('tube', [0.45, 0.5, -0.3], [0.42, 0.14, 0.42], GOLD, 'glow') },
  'prom-of-doom': s => { s.p('tube', [0, 0, 0], [1.7, 0.5, 0.9], GOLD); for (const k of [-0.65, 0, 0.65]) { s.p('cone', [k, 0.45, 0], [0.5, k ? 0.75 : 1.15, 0.4], GOLD, 'plain', { top: 0 }); s.p('ball', [k, k ? 1.12 : 1.5, 0], [0.24, 0.24, 0.24], '#ff5fa2', 'glow') } },
  'save-the-plumber': s => { s.p('tube', [0, 0, 0], [1.1, 1.3, 1.1], '#3fae5a'); s.p('tube', [0, 1.3, 0], [1.45, 0.45, 1.3], '#58d077'); eyes(s, 0.55, 0.52) },
  mandarin: s => { s.p('ball', [0, 0.25, 0], [1.6, 1.2, 1.2], '#ff3b2b', 'glow'); s.p('tube', [0, 1.38, 0], [0.7, 0.2, 0.7], GOLD); s.p('tube', [0, 0.12, 0], [0.7, 0.2, 0.7], GOLD) },
  'space-princess': s => { s.p('ball', [0, 0.35, 0], [1.1, 1.1, 1.1], '#c9a2ff'); s.p('ring', [0, 0.82, 0], [1.9, 0.14, 0], GOLD, 'glow', { tip: 0.35, roll: 0.25 }); for (const k of [-0.22, 0, 0.22]) s.p('cone', [k, 1.4, 0], [0.24, k ? 0.32 : 0.46, 0.2], GOLD, 'glow', { top: 0 }) },
  'hopeful-hues': s => { ['#ff4f5e', '#ffb04a', '#5fd8a0', '#5c8dff'].forEach((c, i) => s.p('ring', [0, 0.35 - i * 0.02, i * 0.03], [2.1 - i * 0.42, 0.2, 0], c, 'glow', { tip: Math.PI / 2 })) },
  'bhop-ring': s => { for (const [i, w] of [1.9, 1.2, 0.5].entries()) s.p('ring', [0, 0.95, i * 0.12], [w, 0.17, 0], i % 2 ? CREAM : '#5c8dff', 'glow', { tip: Math.PI / 2 }) },
  'bespoke-abode': s => { s.p('box', [0, 0.05, 0], [1.9, 0.5, 0.9], '#2f8f7c'); s.p('box', [0, 0.5, -0.3], [1.9, 0.7, 0.3], '#3fae97'); for (const k of [-0.95, 0.95]) s.p('box', [k, 0.05, 0], [0.3, 0.8, 0.95], '#3fae97'); s.p('box', [0.4, 0.55, 0.1], [0.5, 0.4, 0.2], GOLD, 'plain', { roll: 0.3 }) },
  'cube-world': s => { s.p('box', [-0.5, 0, 0], [0.9, 0.9, 0.9], '#ff7a59'); s.p('box', [0.5, 0, 0], [0.9, 0.9, 0.9], '#5fe0e6'); s.p('box', [0, 0.92, 0], [0.9, 0.9, 0.9], GOLD, 'plain', { yaw: 0.3 }) },
  hybridizer: s => { s.p('ball', [-0.32, 0.1, 0], [1.1, 1.4, 1], '#8dff4a'); s.p('ball', [0.32, 0.1, 0], [1.1, 1.4, 1], '#ff5fa2'); s.p('cone', [-0.6, 1.2, 0], [0.4, 0.6, 0.3], '#8dff4a', 'plain', { top: 0 }); s.p('tube', [0.55, 1.25, 0], [0.16, 0.7, 0.16], '#ff5fa2', 'plain', { roll: -0.3 }); eyes(s, 0.65, 0.5) },
  'band-stage': s => { s.p('ball', [0, 0.05, 0], [1.2, 1, 0.4], '#ff5a3b'); s.p('ball', [0.05, 0.6, 0], [0.9, 0.8, 0.38], '#ff5a3b'); s.p('box', [0.1, 1.1, 0.04], [0.2, 1.3, 0.16], '#6a3a20'); s.p('box', [0.1, 2.3, 0.04], [0.42, 0.42, 0.2], CREAM); s.p('tube', [0, 0.45, 0.17], [0.36, 0.1, 0.36], DARK, 'plain', { tip: Math.PI / 2 }) },
  'video-studio': s => { s.p('box', [0, 0, 0], [2, 1.2, 0.25], DARK); s.p('box', [0, 0.12, 0.13], [1.8, 0.9, 0.05], '#ff3b4a', 'glow'); s.p('box', [0.02, 1.36, 0], [2, 0.3, 0.25], CREAM, 'plain', { roll: 0.2 }); for (const k of [-0.6, 0, 0.6]) s.p('box', [k, 1.4 - k * 0.0 + k * 0.2, 0.04], [0.26, 0.31, 0.25], DARK, 'plain', { roll: 0.2 }) },
  'art-studio': s => { s.p('ball', [0, 0.05, 0], [2, 1.4, 0.3], '#d8a26a'); ['#ff4f5e', GOLD, '#5fd8a0', '#5c8dff'].forEach((c, i) => s.p('ball', [-0.62 + i * 0.4, 0.7 + (i % 2) * 0.22, 0.14], [0.32, 0.32, 0.16], c, 'glow')); s.p('tube', [0.75, 0.5, 0.2], [0.13, 1.8, 0.13], '#7a5138', 'plain', { roll: -0.5 }) },
  'infinite-gallery': s => { for (const [i, w] of [2.1, 1.45, 0.85].entries()) { s.p('box', [0, 0.1 + i * 0.16, i * 0.1], [w, w * 0.8, 0.12], i % 2 ? CREAM : GOLD); s.p('box', [0, 0.18 + i * 0.16, i * 0.1 + 0.05], [w - 0.16, w * 0.8 - 0.16, 0.06], NIGHT) } s.p('ball', [0, 0.62, 0.32], [0.3, 0.3, 0.2], '#5fe0e6', 'glow') },
  'sliding-tile-gallery': s => { ['#ff5fa2', GOLD, '#5fe0e6', '#7dff9a', '#ff9a3b', '#b06cff', '#6fc3ff', '#ff5a52'].forEach((c, i) => s.p('box', [(i % 3 - 1) * 0.62, Math.floor(i / 3) * 0.62, 0], [0.56, 0.56, 0.3], c)) },
  'checkmate-chaos': s => { s.p('tube', [0, 0, 0], [1.1, 0.25, 1.1], '#d86cff'); s.p('cone', [0, 0.25, 0], [0.8, 1.1, 0.8], CREAM, 'plain', { top: 0.5 }); s.p('ball', [0, 1.15, 0], [0.75, 0.5, 0.75], CREAM); s.p('box', [0, 1.55, 0], [0.16, 0.6, 0.16], GOLD, 'glow'); s.p('box', [0, 1.75, 0], [0.45, 0.16, 0.16], GOLD, 'glow') },
  chessweeper: s => { s.p('ball', [0, 0.3, 0], [1.2, 1.2, 1.2], '#2a2140'); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; s.p('cone', [Math.sin(a) * 0.72, 0.72 + Math.cos(a) * 0.72, 0], [0.26, 0.4, 0.26], '#ff5a52', 'plain', { top: 0, roll: -a }) } s.p('ball', [0, 0.72, 0.52], [0.34, 0.34, 0.2], '#ff5a52', 'glow') },
  'ruler-hooked': s => { s.p('tube', [0.32, 0.55, 0], [0.16, 1.5, 0.16], CREAM); s.p('ring', [0, 0.45, 0], [0.64, 0.16, 0], CREAM, 'plain', { tip: Math.PI / 2 }); s.p('ball', [-0.55, 0.75, 0.05], [1, 0.5, 0.4], '#5fc8ff'); s.p('cone', [-1.1, 0.75, 0.05], [0.5, 0.5, 0.2], '#5fc8ff', 'plain', { top: 0, roll: -Math.PI / 2 }); s.p('ball', [-0.25, 0.95, 0.22], [0.14, 0.14, 0.1], DARK) },
  'downward-mobility': s => { s.p('box', [0, 0.95, 0], [0.7, 0.9, 0.35], '#b8ff6a', 'glow'); s.p('cone', [0, 0, 0], [1.5, 1, 0.4], '#b8ff6a', 'glow', { top: 0, roll: Math.PI }) },
  aquarium: s => { s.p('ball', [0, 0.35, 0], [1.3, 1.3, 1.1], '#2f9f86'); for (const k of [-0.75, -0.38, 0, 0.38, 0.75]) s.p('cone', [k, -0.05, 0.25], [0.3, 0.95, 0.3], '#4fd0a8', 'plain', { top: 0.3, roll: k * 0.9 }); eyes(s, 0.95, 0.5, 0.26, '#fff36a') },
  ecotone: s => { s.p('ball', [0, 0.02, 0], [2.4, 0.55, 0.6], '#ffe04a'); s.p('ball', [-0.95, 0.2, 0], [0.7, 0.7, 0.55], '#ffe04a'); for (const k of [-0.12, 0.12]) { s.p('tube', [-1.05 + k, 0.8, 0], [0.07, 0.45, 0.07], '#ffe04a', 'plain', { roll: -k * 2 }); s.p('ball', [-1.05 + k * 1.7, 1.2, 0], [0.16, 0.16, 0.16], DARK) } for (const k of [0.1, 0.6]) s.p('ball', [k, 0.42, 0.1], [0.3, 0.16, 0.3], '#7a5138') },
  'zuzu-showdown': s => { s.p('ball', [0, 0.15, 0], [1.4, 1.3, 1], '#a9a4b8'); for (const k of [-1, 1]) { s.p('ball', [k * 0.75, 0.95, -0.05], [0.7, 0.7, 0.3], '#a9a4b8'); s.p('ball', [k * 0.75, 1.05, 0.08], [0.42, 0.45, 0.2], '#ffb7d4') } s.p('ball', [0, 0.5, 0.45], [0.36, 0.5, 0.24], DARK); for (const k of [-0.36, 0.36]) s.p('ball', [k, 0.88, 0.42], [0.2, 0.2, 0.14], DARK); s.p('box', [0, 1.14, 0.04], [1.3, 0.18, 1], '#ff3b2b') },
  tarot: s => { s.p('ball', [0, 0.45, 0], [1.3, 1.3, 1.3], '#b98cff', 'glow'); s.p('cone', [0, 0, 0], [1.4, 0.55, 1.2], GOLD, 'plain', { top: 0.6 }); for (const [k, r] of [[-1.05, 0.3], [1.05, -0.3]] as const) s.p('box', [k, 0.1, 0], [0.6, 1, 0.06], CREAM, 'plain', { roll: r }) },
  'zuzu-ghost-trail': s => { s.p('box', [0, 0, 0], [0.9, 0.16, 0.9], '#2a2140'); s.p('box', [0, 0.16, 0], [0.66, 0.9, 0.66], '#ffb95a', 'glow'); s.p('cone', [0, 1.06, 0], [1, 0.45, 1], '#2a2140', 'plain', { top: 0.2 }); s.p('ring', [0, 1.62, 0], [0.5, 0.09, 0], '#2a2140', 'plain', { tip: Math.PI / 2 }); s.p('ball', [0.95, 0.4, 0], [0.6, 0.9, 0.4], '#d8f2ff', 'glow') },
  'crystal-street': s => { for (const [x, h, r] of [[0, 1.9, 0], [-0.5, 1.3, 0.3], [0.5, 1.4, -0.28], [0.95, 0.8, -0.5]] as const) s.p('cone', [x, 0, 0], [0.55, h, 0.5], x ? '#8fb0ff' : '#c8d8ff', 'glow', { top: 0, roll: r }) },
  monstrique: s => { s.p('tube', [0, 0, 0], [0.8, 0.12, 0.8], CREAM); s.p('tube', [0, 0.12, 0], [0.12, 0.7, 0.12], CREAM); s.p('cone', [0, 0.8, 0], [1.5, 0.85, 1.2], '#ff6fae', 'glow', { top: 0.05, roll: Math.PI }); s.p('ball', [0.3, 1.45, 0.1], [0.36, 0.36, 0.36], '#7dff6a'); s.p('ball', [0.3, 1.55, 0.26], [0.16, 0.16, 0.1], DARK) },
  'zuzu-pinball': s => { s.p('cone', [0, 0.25, 0], [1.4, 1.2, 1.2], GOLD, 'plain', { top: 0.45 }); s.p('ball', [0, 1.2, 0], [0.62, 0.5, 0.55], GOLD); s.p('ball', [0, 0.05, 0], [0.4, 0.4, 0.4], '#c8d0e0'); for (const k of [-1, 1]) s.p('box', [k * 1, 0.3, 0.1], [0.9, 0.24, 0.24], '#ff5a52', 'plain', { roll: k * 0.45 }) },
  deepheart: s => { for (const k of [-1, 1]) s.p('ball', [k * 0.36, 0.75, 0], [0.95, 0.9, 0.6], '#ff3b2b', 'glow'); s.p('cone', [0, -0.02, 0], [1.45, 1.1, 0.5], '#ff3b2b', 'glow', { top: 0, roll: Math.PI }); s.p('box', [0, 0.55, 0.12], [0.14, 1.7, 0.1], '#d8d4e8', 'plain', { roll: 0.5 }) },
  'zuzu-shifting-lands': s => { s.p('tube', [0, 0, 0], [0.55, 1.7, 0.55], '#4fae5a'); s.p('ball', [0, 1.5, 0], [0.55, 0.45, 0.55], '#4fae5a'); for (const k of [-1, 1]) { s.p('box', [k * 0.5, 0.65 + k * 0.12, 0], [0.6, 0.26, 0.3], '#4fae5a'); s.p('tube', [k * 0.75, 0.65 + k * 0.12, 0], [0.32, 0.75, 0.32], '#4fae5a') } s.p('ball', [0.05, 1.82, 0], [0.3, 0.3, 0.3], '#ff5fa2', 'glow') },
  'memory-dungeon': s => { for (const [k, r, c] of [[-0.5, 0.16, '#b8a2ff'], [0.5, -0.16, '#ff9fb0']] as const) { s.p('box', [k, 0.05, k * 0.1], [0.95, 1.4, 0.1], CREAM, 'plain', { roll: r }); s.p('ball', [k * 1.05, 0.5, k * 0.1 + 0.05], [0.5, 0.5, 0.14], c, 'glow') } },
  'emperor-of-dust': s => { s.p('box', [0, 0, 0], [1.9, 0.8, 0.8], '#c98a4a', 'brick'); for (const k of [-0.75, 0, 0.75]) { s.p('box', [k, 0.8, 0], [0.5, k ? 0.5 : 0.9, 0.7], '#c98a4a', 'brick'); s.p('cone', [k, k ? 1.3 : 1.7, 0], [0.62, 0.45, 0.62], '#ff5a2b', 'plain', { top: 0 }) } },
  'zuzu-gamebook': s => { for (const k of [-1, 1]) { s.p('box', [k * 0.62, 0.35, 0], [1.25, 0.16, 1], CREAM, 'plain', { roll: k * 0.28 }); s.p('box', [k * 0.64, 0.22, 0], [1.36, 0.1, 1.1], '#a8432b', 'plain', { roll: k * 0.28 }) } s.p('ball', [0, 0.75, 0], [0.5, 0.5, 0.5], GOLD, 'glow') },
}
const star: Topper = s => { for (let i = 0; i < 5; i++) { const a = i * Math.PI * 0.4; s.p('cone', [Math.sin(a) * 0.55, 0.65 + Math.cos(a) * 0.55, 0], [0.62, 0.8, 0.3], GOLD, 'glow', { top: 0, roll: -a }) } }

function front(b: Builder, place: TownPlace, screens: TownPanel[], names: TownPanel[]) {
  const s = new Stand(b, place), { width, color, door, id } = place, { deep, high } = PORCH, body = mix(color, NIGHT, 0.62), room = door.kind === 'room'
  const { screen, board } = FRONT, wide = Math.min(width, 8.4), low = id === 'media-room' ? 1.5 : 2.02
  if (room) {
    const { width: gap, height: tall } = FRONT.door, side = (wide - gap) / 2
    for (const k of [-1, 1]) { const at: Vec3 = [k * (gap + side) / 2, 0, deep / 2]; s.p('box', at, [side, high, deep], body, 'shutter'); s.solid(at, [side, high, deep]) }
    s.p('box', [0, tall, deep / 2], [gap, high - tall, deep], body); s.solid([0, tall, deep / 2], [gap, high - tall, deep])
    // What is inside, seen through the open doors.
    screens.push({ at: s.at([0, tall / 2, 0.12]), yaw: place.yaw, width: gap, height: tall, place: id })
    for (const k of [-1, 1]) s.p('box', [k * (gap / 2 + 0.08), 0, deep + 0.05], [0.16, tall + 0.16, 0.12], color, 'glow')
    s.p('box', [0, tall, deep + 0.05], [gap, 0.16, 0.12], color, 'glow')
  } else {
    s.p('box', [0, 0, deep / 2], [wide, high, deep], body, 'shutter'); s.solid([0, 0, deep / 2], [wide, high, deep])
    const foot = screen.y - screen.height / 2
    s.p('box', [0, foot - 0.16, deep], [screen.width + 0.32, screen.height + 0.32, 0.12], DARK)
    s.p('box', [0, foot - 0.28, deep + 0.04], [screen.width + 0.56, 0.1, 0.12], color, 'glow'); s.p('box', [0, foot + screen.height + 0.18, deep + 0.04], [screen.width + 0.56, 0.1, 0.12], color, 'glow')
    for (const k of [-1, 1]) s.p('box', [k * (screen.width / 2 + 0.23), foot - 0.18, deep + 0.04], [0.1, screen.height + 0.36, 0.12], color, 'glow')
    screens.push({ at: s.at([0, screen.y, deep + 0.08]), yaw: place.yaw, width: screen.width, height: screen.height, place: id })
  }
  // Posts at the corners, and a mat to stand on.
  for (const k of [-1, 1]) { s.p('tube', [k * (wide / 2 - 0.2), 0, deep + 0.05], [0.34, high, 0.34], color); s.p('ball', [k * (wide / 2 - 0.2), high - 0.05, deep + 0.05], [0.55, 0.55, 0.55], CREAM, 'glow') }
  s.p('box', [0, 0, deep + 1.5], [3.6, 0.03, 2.2], mix(color, NIGHT, 0.3))
  // The name covers the old shop's own sign.
  const long = Math.min(wide, 7.7) + 0.15
  s.p('box', [0, high, 0.52], [long, low, 0.4], DARK); s.p('box', [0, high + low, 0.52], [long, 0.1, 0.46], color, 'glow')
  const h = Math.min(board.height, low - 0.3), w = Math.min(long - 0.3, h * board.width / board.height)
  names.push({ at: s.at([0, high + low / 2, 0.75]), yaw: place.yaw, width: w, height: w * board.height / board.width, place: id })
  // The Media Room is in a picture palace, whose own big screen is right above.
  if (id === 'media-room') for (const k of [-1, 1]) { s.p('tube', [k * 3.1, 1.1, deep - 0.02], [1.5, 0.14, 1.5], '#c8d0e0', 'plain', { tip: Math.PI / 2 }); for (let i = 0; i < 5; i++) { const a = i * Math.PI * 0.4; s.p('ball', [k * 3.1 + Math.sin(a) * 0.45, 1.05 + Math.cos(a) * 0.45, deep + 0.04], [0.34, 0.34, 0.12], DARK) } }
  else (TOPPERS[id] ?? star)(new Stand(b, place, [0, high + low + 0.1, 0.62]))
  s.lamp([0, 3.4, deep + 2.2], 16, mix(color, CREAM, 0.35)); s.lamp([0, high + low + 1.4, 2.6], 9)
}

/** The mouth of Slime City's alley: a sign over it, a hole with its lid off, and what came up out of it. */
function alley(b: Builder, place: TownPlace, names: TownPanel[]) {
  const s = new Stand(b, place), { color, id } = place, lime = '#a8e61d', r = MANHOLE.radius, wide = 2.5
  // Over the alley's mouth, five and a half metres out toward the avenue.
  s.p('box', [0, 3.1, 5.55], [wide + 0.1, 0.72, 0.16], DARK); s.p('box', [0, 3.82, 5.55], [wide + 0.1, 0.07, 0.24], color, 'glow'); s.p('box', [0, 3.04, 5.55], [wide + 0.1, 0.07, 0.24], color, 'glow')
  names.push({ at: s.at([0, 3.46, 5.65]), yaw: place.yaw, width: 2.4, height: 0.53, place: id })
  for (const [x, long] of [[-1.05, 0.7], [-0.7, 0.35], [-0.2, 0.5], [0.45, 0.85], [0.8, 0.4], [1.1, 0.6]] as const) { s.p('tube', [x, 3.06 - long, 5.6], [0.09, long, 0.09], lime, 'glow'); s.p('ball', [x, 2.98 - long, 5.6], [0.17, 0.2, 0.17], lime, 'glow') }
  s.p('box', [0, 4.35, 5.6], [0.34, 0.6, 0.14], color, 'glow'); s.p('cone', [0, 3.92, 5.6], [0.95, 0.5, 0.16], color, 'glow', { top: 0, roll: Math.PI })
  // The rim, the lid thrown against the wall, and a barrier around the far side.
  s.p('ring', [0, 0, 0], [r * 2 + 0.14, 0.12, 0], '#8d8aa8'); s.p('ring', [0, 0.02, 0], [r * 2 + 0.42, 0.06, 0], lime, 'glow')
  s.p('tube', [0.98, 0.05, -0.4], [1.12, 0.08, 1.12], '#6f6a86', 'plain', { roll: -1.2 }); s.p('tube', [0.93, 0.07, -0.4], [0.8, 0.08, 0.8], '#8d8aa8', 'plain', { roll: -1.2 })
  for (const k of [-0.8, 0.8]) { s.p('cone', [k, 0, -1.25], [0.42, 0.75, 0.42], '#ff7a2b', 'plain', { top: 0.12 }); s.p('box', [k, 0, -1.25], [0.5, 0.05, 0.5], '#ff7a2b') }
  s.p('box', [0, 0.62, -1.25], [1.7, 0.16, 0.07], GOLD)
  for (const [x, z, w, d] of [[-0.75, 0.9, 0.9, 0.7], [0.35, 1.5, 1.2, 0.8], [-0.3, 2.6, 0.7, 1.1], [0.55, 3.7, 0.5, 0.6]] as const) s.p('ball', [x, -0.05, z], [w, 0.12, d], lime)
  s.lamp([0, 0.4, 0.3], 6, lime); s.lamp([0, 3, 4.2], 9)
}

function ringFrame(b: Builder, ring: readonly RingSign[], avenues: Town['avenues']) {
  for (const { place, at: [x, y, z], yaw } of ring) {
    const back = 0.05, ox = Math.sin(yaw), oz = Math.cos(yaw)
    b.part('box', [x - ox * back, y - RING.tall / 2 - 0.05, z - oz * back], [RING.wide + 0.1, RING.tall + 0.1, 0.05], place.color, 'glow', { yaw, tip: RING.tilt })
    b.part('box', [x - ox * (back + 0.05), y - RING.tall / 2 - 0.03, z - oz * (back + 0.05)], [RING.wide + 0.06, RING.tall + 0.06, 0.06], NIGHT, 'plain', { yaw, tip: RING.tilt })
  }
  for (const { at: [x, y, z], yaw, width, height, avenue } of avenues) {
    const ox = Math.sin(yaw), oz = Math.cos(yaw)
    b.part('box', [x - ox * 0.05, y - height / 2 - 0.05, z - oz * 0.05], [width + 0.1, height + 0.1, 0.05], AVENUES[avenue].color, 'glow', { yaw })
    b.part('box', [x - ox * 0.1, y - height / 2 - 0.03, z - oz * 0.1], [width + 0.06, height + 0.06, 0.06], NIGHT, 'plain', { yaw })
    // An arrow on the paving, from the middle out.
    b.part('box', [-ox * 1.75, 0, -oz * 1.75], [0.5, 0.04, 1.1], AVENUES[avenue].color, 'glow', { yaw })
    b.part('box', [-ox * 2.55, 0, -oz * 2.55], [0.95, 0.04, 0.95], AVENUES[avenue].color, 'glow', { yaw: yaw + Math.PI / 4 })
  }
  b.part('tube', [0, 0, 0], [2.2, 0.03, 2.2], GOLD); b.part('tube', [0, 0, 0], [1.7, 0.05, 1.7], NIGHT)
}

/** A taxi stand on its own island between the lanes, one on each arm of the crossing, with the avenue's name on both sides. */
function stands(b: Builder, avenues: Town['avenues']) {
  (['north', 'east', 'south', 'west'] as const).forEach((avenue, i) => {
    const yaw = i * Math.PI / 2, c = Math.round(Math.cos(yaw)), s = Math.round(Math.sin(yaw)), { color } = AVENUES[avenue]
    // Along its avenue, and across it to the right of somebody walking out.
    const at = (out: number, y: number, aside: number): Vec3 => [aside * c + out * s, y, -aside * s + out * c], size = (long: number, h: number, thick: number): Vec3 => c ? [thick, h, long] : [long, h, thick]
    b.part('box', at(12, 0, 5.8), size(4, 0.14, 0.52), '#a596ad')
    b.wall(at(12, 0.14, 5.8), size(3.6, 2.1, 0.16), NIGHT)
    b.part('box', at(12, 2.24, 5.8), size(4, 0.1, 0.56), '#ffc832'); b.part('box', at(12, 0.3, 5.8), size(3.64, 0.1, 0.2), color, 'glow')
    for (const k of [-1, 1]) {
      b.part('cone', at(12 + k * 1.1, 2.34, 5.8), size(0.5, 0.5, 0.3), '#ffc832', 'plain', { top: 0 })
      avenues.push({ avenue, at: at(12, 1.5, 5.8 + k * 0.1), yaw: yaw + k * Math.PI / 2, width: 3.3, height: 0.73 })
    }
  })
}

/** Everything the town adds to the city, but the ways in with a file of their own. */
export function town(places: readonly TownPlace[] = PLACES): Town {
  const b = new Builder(), screens: TownPanel[] = [], names: TownPanel[] = [], ring = ringSigns(places)
  for (const place of places) if (place.door.kind === 'game' || place.door.kind === 'room') front(b, place, screens, names); else if (place.door.kind === 'manhole') alley(b, place, names)
  const avenues = (['north', 'east', 'south', 'west'] as const).map((avenue, i) => { const a = i * Math.PI / 2; return { avenue, at: [Math.sin(a) * RING.radius, AVENUE_SIGN.y, Math.cos(a) * RING.radius] as Vec3, yaw: a + Math.PI, width: AVENUE_SIGN.width, height: AVENUE_SIGN.height } })
  ringFrame(b, ring, avenues); stands(b, avenues)
  const home = house()
  names.push(...home.names)
  // Over the lift, on the sides that people come from.
  const [x, , z] = LIFT.at, y = LIFT.high + 0.95, out = LIFT.size / 2 + 0.16, width = 2.6, height = width * FRONT.board.height / FRONT.board.width
  for (const yaw of [0, -Math.PI / 2, Math.PI]) { const s = Math.round(Math.sin(yaw)), c = Math.round(Math.cos(yaw)); b.part('box', [x + s * out, y - height / 2 - 0.05, z + c * out], [width + 0.14, height + 0.1, 0.08], '#ffe9a8', 'glow', { yaw }); names.push({ at: [x + s * (out + 0.06), y, z + c * (out + 0.06)], yaw, width, height, place: 'superfamous' }) }
  return { parts: [...b.plan.parts, ...home.parts], solids: [...b.plan.solids, ...home.solids], lamps: [...b.plan.lamps, ...home.lamps], house: { roof: home.roof, shut: home.shut, ajar: home.ajar }, screens, names, ring, avenues }
}
