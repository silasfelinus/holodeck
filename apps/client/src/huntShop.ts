// Curiosities & Questionable Decisions, as lists of simple solids like everything else in
// Finders Keepers: the shelves things stand on, whatever opens in them, and the shop round
// the player's floor. Where a shelf is and what may stand on it is packages/finders-keepers/
// rack.ts'; this only says what it looks like.
import type { Shape, Vec3 } from '../../../packages/finders-keepers/contract.ts'
import { RACK } from '../../../packages/finders-keepers/rack.ts'
import type { Bay, Nook, Place, Rack } from '../../../packages/finders-keepers/rack.ts'
import { looks } from './huntFarm.ts'

type More = Partial<Shape>
const box = (at: Vec3, size: Vec3, color: string, more: More = {}): Shape => ({ form: 'box', at, size, color, ...more })
const ball = (at: Vec3, size: Vec3, color: string, more: More = {}): Shape => ({ form: 'ball', at, size, color, ...more })
const tube = (at: Vec3, size: Vec3, color: string, more: More = {}): Shape => ({ form: 'tube', at, size, color, ...more })
const ring = (at: Vec3, size: Vec3, color: string, more: More = {}): Shape => ({ form: 'ring', at, size, color, ...more })
const INK = '#1c1026', CREAM = '#fff1cf', WHITE = '#fff8e6', RED = '#d8402f', GOLD = '#f2bd2e', BRASS = '#c9922e', WOOD = '#8a4f34', LIGHT = '#b8703f', DARK = '#5b3326', PLUM = '#5a2f66', NIGHT = '#3a2350', TEAL = '#2f9f98', GREEN = '#4f8f5a', BONE = '#f0e2bf'
const BOTH = [-1, 1] as const, RAD = Math.PI / 180
const wander = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s) }
/** Solids made about a spot of their own that looks along z, set down somewhere and turned. */
const put = (shapes: readonly Shape[], at: Vec3, yaw: number, size = 1): Shape[] => {
  const c = Math.cos(yaw * RAD), s = Math.sin(yaw * RAD)
  return shapes.map(shape => { const [x, y, z] = shape.at; return { ...shape, size: shape.size.map((v, i) => shape.form === 'ring' && i === 2 ? v : v * size) as Vec3, at: [at[0] + (x * c + z * s) * size, at[1] + y * size, at[2] + (z * c - x * s) * size], turn: [shape.turn?.[0] ?? 0, (shape.turn?.[1] ?? 0) + yaw, shape.turn?.[2] ?? 0] } })
}
const inThe = (bay: Bay, shapes: readonly Shape[]) => put(shapes, bay.at, bay.yaw / RAD)

/** A wall of shelves, without what opens and what stands on it. */
export function shelving(rack: Rack, books: readonly Place[]): Shape[] {
  const out: Shape[] = [], { deep, base, open, top, feet } = rack, high = top + RACK.pitch + 0.02, trunks = rack.foot === 'trunks' && feet > 0
  rack.bays.forEach((bay, i) => {
    const w = bay.width, all: Shape[] = [
      box([0, (high + base) / 2, -deep - 0.012], [w, high - base, 0.02], i % 2 ? NIGHT : '#432a5c'),
      ...BOTH.map(k => box([k * w / 2, high / 2, -deep / 2], [0.024, high, deep + 0.012], WOOD)),
      // Its top, and what somebody put up there because it had stopped being a joke.
      box([0, high + 0.012, -deep / 2 + 0.012], [w + 0.03, 0.03, deep + 0.06], LIGHT), box([0, high + 0.045, -deep / 2], [w - 0.02, 0.036, deep - 0.04], DARK), ball([w / 2, high + 0.08, 0], [0.06, 0.07, 0.06], BRASS, { sides: 7 }),
      // The plinth, or a cupboard when nothing may lie low.
      box([0, base / 2, -deep / 2 - 0.012], [w - 0.02, base, deep - 0.03], DARK), ...(base > 0.3 ? BOTH.flatMap(k => [box([k * w / 4, base / 2, -0.012], [w / 2 - 0.05, base - 0.1, 0.02], k > 0 ? PLUM : '#6a3a76'), ball([k * 0.03, base / 2, 0.004], [0.022, 0.022, 0.022], BRASS, { sides: 6 })]) : []),
    ]
    if (trunks) all.push(
      box([0, base + 0.014, -deep / 2], [w - 0.03, 0.026, deep - 0.01], DARK), box([0, base + 0.085, -0.004], [w - 0.028, 0.16, 0.022], RED), ...BOTH.flatMap(k => [box([k * (w / 2 - 0.05), base + 0.085, 0.01], [0.05, 0.164, 0.012], BRASS), box([k * w * 0.17, base + 0.085, 0.009], [0.034, 0.16, 0.01], DARK, { bare: true })]), box([0, base + 0.12, 0.012], [0.075, 0.07, 0.014], GOLD), box([0, base + 0.112, 0.02], [0.012, 0.028, 0.003], INK, { bare: true }),
    )
    else for (let r = 0; r <= feet; r++) all.push(box([0, base + r * RACK.drawer + 0.0, -deep / 2], [w - 0.02, 0.014, deep], r === feet ? LIGHT : DARK))
    out.push(...inThe(bay, all))
  })
  for (const board of rack.boards) {
    const { width: w } = board, rows = RACK.rows.filter(r => r < deep - 0.05), at = put([
      box([0, -RACK.board / 2, 0], [w - 0.02, RACK.board, deep], LIGHT), box([0, -0.012, deep / 2 + 0.004], [w - 0.02, 0.034, 0.01], board.bay % 2 ? BRASS : GOLD, { bare: true }),
      // Steps, so that whoever stands behind is seen too.
      ...rows.slice(1).map((r, i) => { const from = r - 0.066, long = deep - from; return box([0, (i + 1) * RACK.step / 2, -from + deep / 2 - long / 2], [w - 0.03, (i + 1) * RACK.step, long], i ? '#7d4630' : WOOD, { bare: i > 0 }) }),
      ...(board.nook >= 0 ? [tube([0, RACK.pitch - 0.035, deep / 2 + 0.004], [0.014, w - 0.03, 0.014], BRASS, { sides: 6, turn: [0, 0, 90] })] : []),
    ], board.at, board.yaw / RAD)
    out.push(...at)
  }
  const cloth = [PLUM, '#3f6f8a', '#a5452f', GREEN, '#b8812a', '#7a3a4a'] as const
  books.forEach((place, n) => {
    const each: Shape[] = []
    let x = -0.054
    for (let i = 0; i < 4; i++) { const wide = 0.018 + wander(n * 9 + i) * 0.012, tall = 0.11 + wander(n * 7 + i + 3) * 0.06, lean = i === 3 ? 13 : 0; if (x + wide > 0.056) break; each.push(box([x + wide / 2 + (lean ? 0.01 : 0), tall / 2, 0], [wide, tall, 0.095], cloth[Math.floor(wander(n * 5 + i * 3) * cloth.length)]!, { turn: [0, 0, lean] })); if (wander(n + i * 11) < 0.5) each.push(box([x + wide / 2, tall * 0.72, 0.049], [wide * 0.7, 0.014, 0.003], GOLD, { bare: true })); x += wide + 0.001 }
    out.push(...put(each, place.at, place.yaw / RAD))
  })
  return out
}

// ---- What opens. Each is made about the middle of its own front, looking along z.

/** A drawer, front and all. */
export const drawer = ({ width: w, high: h }: Pick<Nook, 'width' | 'high'>): Shape[] => [
  box([0, 0, 0], [w, h - 0.006, 0.022], 'tint'), box([0, 0, 0.012], [w - 0.07, h - 0.07, 0.008], LIGHT), tube([0, -0.012, 0.03], [0.044, 0.03, 0.03], BRASS, { sides: 9, turn: [90, 0, 0] }),
  box([0, 0.042, 0.018], [0.085, 0.03, 0.004], CREAM), box([0, 0.045, 0.021], [0.06, 0.005, 0.002], INK, { bare: true }), box([0, 0.036, 0.021], [0.042, 0.004, 0.002], INK, { bare: true }),
  box([0, -h / 2 + 0.013, -0.13], [w - 0.02, 0.01, 0.24], DARK), ...BOTH.map(k => box([k * (w / 2 - 0.014), -h / 2 + 0.05, -0.13], [0.01, 0.084, 0.24], WOOD)), box([0, -h / 2 + 0.05, -0.248], [w - 0.03, 0.084, 0.01], WOOD),
]
/** The roll top of a trunk, about the pole it turns on; and how far that lies behind and below the middle of its front. */
export const LID = { up: -0.02, out: -0.27, round: 0.262, from: 2, to: 74, turn: 84 } as const
export function lid({ width: w }: Pick<Nook, 'width'>): Shape[] {
  const out: Shape[] = [], count = 6, step = (LID.to - LID.from) / count, on = (deg: number, r: number, size: Vec3, color: string, x = 0, more: More = {}) => box([x, Math.sin(deg * RAD) * r, Math.cos(deg * RAD) * r], size, color, { turn: [-deg, 0, 0], ...more }), long = 2 * LID.round * Math.tan(step / 2 * RAD) + 0.002
  for (let i = 0; i < count; i++) { const deg = LID.from + (i + 0.5) * step; out.push(on(deg, LID.round, [w, long, 0.014], 'tint'), ...BOTH.map(k => on(deg, LID.round + 0.007, [0.034, long, 0.008], DARK, k * w * 0.17, { bare: true }))) }
  // Whoever keeps it shut.
  const face = 11, skull = (x: number, up: number, size: Vec3, color: string, off: number, more: More = {}) => { const a = face * RAD; return ball([x, Math.sin(a) * (LID.round + off) + up, Math.cos(a) * (LID.round + off)], size, color, more) }
  out.push(skull(0, 0.004, [0.06, 0.054, 0.034], BONE, 0.012, { sides: 9 }), ...BOTH.map(k => skull(k * 0.014, 0.004, [0.018, 0.02, 0.01], INK, 0.028, { sides: 6, bare: true })), box([0, Math.sin(face * RAD) * LID.round - 0.026, Math.cos(face * RAD) * LID.round + 0.016], [0.032, 0.016, 0.016], BONE), ...[-0.008, 0, 0.008].map(x => box([x, Math.sin(face * RAD) * LID.round - 0.026, Math.cos(face * RAD) * LID.round + 0.0245], [0.002, 0.014, 0.002], INK, { bare: true })))
  return out
}
/** A curtain across its whole width; it is only ever pushed together. */
export function curtain({ width: w, high: h }: Pick<Nook, 'width' | 'high'>): Shape[] {
  const folds = 8, wide = (w - 0.01) / folds
  return Array.from({ length: folds }, (_, i) => tube([(i - (folds - 1) / 2) * wide, -0.008, i % 2 ? 0.004 : -0.004], [wide * 1.3, h - 0.012 - (i % 3) * 0.004, wide * 1.02], 'tint', { sides: 6 })).concat(box([0, -h / 2 + 0.024, 0.0], [w - 0.02, 0.014, 0.052], GOLD, { bare: true }))
}
export const COLOURS: Readonly<Record<Nook['form'], readonly string[]>> = { drawer: [WOOD, PLUM, '#3f6f6a', '#8c5a2e'], lid: [RED, '#a93a3f', '#c4552c'], curtain: ['#c9344a', '#2f8f88', '#8c4fae'] }

// ---- The shop

/** Half its width and length, how high it is, and how high the eye is that it was painted for. */
export const SHOP = { wide: 3.3, long: 3.05, high: 3.05, eye: 1.5, /** Where the lamp hangs, which everything is lit by. */ lamp: [-0.25, 2.42, 0.1] as Vec3 }
/** The bearings of its notices, clear of the shelves, the board and CHOMP. */
export const SHOP_NOTICES = [59, 116, 239, -68, 142] as const

const COUNTER: Shape[] = [
  box([0, 0.46, 0], [1.5, 0.92, 0.5], WOOD), box([0, 0.95, 0.0], [1.66, 0.06, 0.62], DARK), ...[-0.5, 0, 0.5].map(x => box([x, 0.46, 0.256], [0.4, 0.68, 0.02], PLUM)), ...[-0.5, 0, 0.5].map(x => ball([x, 0.46, 0.27], [0.15, 0.2, 0.05], BRASS, { sides: 8 })),
  // The till, which has been fed, and the bell that says not to.
  box([-0.36, 1.14, -0.02], [0.44, 0.32, 0.36], BRASS), box([-0.36, 1.37, -0.08], [0.4, 0.14, 0.12], GOLD), box([-0.36, 1.37, -0.016], [0.3, 0.09, 0.01], CREAM), ...[0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => ball([-0.48 + (i % 3) * 0.12, 1.1 + Math.floor(i / 3) * 0.07, 0.165], [0.05, 0.05, 0.03], i % 2 ? RED : WHITE, { sides: 6 })), tube([-0.1, 1.2, 0], [0.03, 0.24, 0.03], DARK, { turn: [0, 0, -24], sides: 5 }), ball([-0.05, 1.32, 0], [0.07, 0.07, 0.07], RED, { sides: 7 }),
  tube([0.2, 0.995, 0.12], [0.17, 0.03, 0.17], INK, { sides: 9 }), ball([0.2, 1.015, 0.12], [0.15, 0.13, 0.15], GOLD, { sides: 9 }), ball([0.2, 1.09, 0.12], [0.03, 0.03, 0.03], INK, { sides: 5 }),
  // A hand, for ringing it.
  tube([0.52, 1.08, -0.04], [0.09, 0.2, 0.1], WHITE, { sides: 8 }), box([0.52, 1.22, -0.04], [0.1, 0.1, 0.045], '#f7c9a8'), ...[-0.036, -0.012, 0.012, 0.036].map((x, i) => tube([0.52 + x, 1.31 + (i % 3 ? 0.012 : 0), -0.04], [0.022, 0.1, 0.018], '#f7c9a8', { sides: 5, turn: [0, 0, x * -260] })), tube([0.58, 1.22, -0.03], [0.022, 0.08, 0.018], '#f7c9a8', { sides: 5, turn: [0, 0, -58] }),
]
/** A crocodile, stuffed, on strings. */
const CROC: Shape[] = [
  ball([0, 0, 0], [0.42, 0.3, 1.1], '#5f8f4a', { sides: 11 }), ball([0, -0.06, 0.02], [0.34, 0.22, 0.98], '#d9d48a', { sides: 9 }), ball([0, 0.02, 0.62], [0.28, 0.2, 0.42], '#5f8f4a', { sides: 9 }), box([0, 0.03, 0.98], [0.2, 0.07, 0.5], '#5f8f4a'), box([0, -0.055, 0.95], [0.18, 0.05, 0.46], '#5f8f4a', { turn: [9, 0, 0] }),
  ...[0, 1, 2, 3, 4].flatMap(i => BOTH.map(k => tube([k * 0.085, -0.02, 0.8 + i * 0.09], [0.004, 0.05, 0.026], WHITE, { sides: 4 }))), ...BOTH.flatMap(k => [ball([k * 0.03, 0.075, 1.18], [0.05, 0.04, 0.05], '#4c7a3c', { sides: 6 }), ball([k * 0.085, 0.13, 0.66], [0.12, 0.12, 0.11], '#6fa056', { sides: 8 }), ball([k * 0.095, 0.145, 0.7], [0.085, 0.09, 0.07], WHITE, { sides: 8 }), ball([k * 0.1 + 0.012, 0.13, 0.735], [0.03, 0.04, 0.02], INK, { sides: 6, bare: true })]),
  ...[[0.2, 0.34], [-0.2, 0.34], [0.2, -0.32], [-0.2, -0.32]].map(([x, z]) => ball([x!, -0.13, z!], [0.12, 0.14, 0.16], '#5f8f4a', { sides: 7 })), tube([0, 0.02, -0.72], [0.24, 0.62, 0.1], '#5f8f4a', { sides: 8, turn: [-94, 0, 0] }), tube([0, 0.08, -1.18], [0.1, 0.42, 0.01], '#5f8f4a', { sides: 7, turn: [-74, 0, 0] }), ...[-0.4, -0.2, 0, 0.2, 0.4].map((z, i) => tube([0, 0.17 - Math.abs(z) * 0.1, z], [0.05, 0.07, 0.004], i % 2 ? '#4c7a3c' : '#80b062', { sides: 4 })),
  // Somebody has given it a tie. It is a professional.
  box([0, -0.19, 0.42], [0.09, 0.02, 0.24], RED), ball([0, -0.16, 0.54], [0.08, 0.06, 0.08], RED, { sides: 6 }),
]
const PORTRAIT = (coat: string, hair: string, back: string): Shape[] => [
  box([0, 0, 0], [0.66, 0.84, 0.05], GOLD), box([0, 0, 0.02], [0.54, 0.72, 0.03], back), tube([0, -0.23, 0.034], [0.42, 0.26, 0.24], coat, { sides: 8 }), tube([0, -0.08, 0.04], [0.12, 0.08, 0.12], '#e9b893', { sides: 7 }), ball([0, 0.06, 0.04], [0.26, 0.32, 0.06], '#e9b893', { sides: 11 }), ball([0, 0.19, 0.036], [0.31, 0.17, 0.066], hair, { sides: 9 }),
  ...BOTH.flatMap(k => [ball([k * 0.06, 0.08, 0.064], [0.075, 0.06, 0.026], WHITE, { sides: 8 }), box([k * 0.06, 0.13, 0.072], [0.08, 0.014, 0.01], hair, { turn: [0, 0, k * -9] }), ball([k * 0.31, 0.4, 0.03], [0.07, 0.07, 0.04], BRASS, { sides: 7 }), ball([k * 0.31, -0.4, 0.03], [0.07, 0.07, 0.04], BRASS, { sides: 7 })]), ball([0, 0.03, 0.07], [0.035, 0.07, 0.04], '#d99a78', { sides: 6 }), ball([0, -0.045, 0.066], [0.09, 0.022, 0.02], '#a8443c', { sides: 7 }),
]
/** What looks out of all the portraits, one pair each; where they hang, and which way. */
export const PORTRAITS: readonly { at: Vec3; yaw: number; coat: string; hair: string; back: string }[] = [
  { at: [3.26, 2.18, 0.84], yaw: -90, coat: TEAL, hair: '#e8e0d0', back: '#6a4a2c' }, { at: [-3.26, 2.25, 1.0], yaw: 90, coat: RED, hair: INK, back: '#4a5a3a' }, { at: [-3.26, 2.1, -1.5], yaw: 90, coat: GREEN, hair: '#c98246', back: '#4a3a6a' },
]
export const PUPILS: Shape[] = BOTH.map(k => ball([k * 0.06, 0.08, 0.08], [0.028, 0.036, 0.014], INK, { sides: 7, bare: true }))
/** The tall clock, that has come to see how you are getting on. Its foot is at zero and it looks along z. */
export const TALL_CLOCK: Shape[] = [
  box([0, 0.33, 0], [0.5, 0.42, 0.32], DARK), box([0, 0.96, 0], [0.36, 0.9, 0.24], WOOD), box([0, 0.94, 0.122], [0.22, 0.66, 0.02], NIGHT), box([0, 1.68, 0], [0.5, 0.56, 0.32], WOOD), tube([0, 1.68, 0.165], [0.44, 0.03, 0.44], BRASS, { sides: 16, turn: [90, 0, 0] }), tube([0, 1.68, 0.185], [0.37, 0.02, 0.37], CREAM, { sides: 16, turn: [90, 0, 0], bare: true }),
  ...Array.from({ length: 12 }, (_, i) => box([Math.sin(i * 30 * RAD) * 0.155, 1.68 + Math.cos(i * 30 * RAD) * 0.155, 0.197], [0.012, i % 3 ? 0.02 : 0.036, 0.004], INK, { turn: [0, 0, -i * 30], bare: true })), ...looks([0, 1.72, 0.2], 0.065, 0.085, [0, -0.1]), box([0, 1.6, 0.2], [0.13, 0.014, 0.008], INK, { bare: true }),
  tube([0, 2.02, 0], [0.62, 0.16, 0.12], DARK, { sides: 4, turn: [0, 45, 0] }), ball([0, 2.12, 0], [0.09, 0.1, 0.09], BRASS, { sides: 7 }), ...BOTH.map(k => ball([k * 0.24, 2.0, 0.12], [0.07, 0.09, 0.07], BRASS, { sides: 6 })),
  // Feet. They are the reason it is not where it was.
  ...BOTH.flatMap(k => [tube([k * 0.13, 0.09, 0.02], [0.07, 0.16, 0.09], '#f7c9a8', { sides: 7 }), ball([k * 0.13, 0.03, 0.08], [0.11, 0.06, 0.22], '#f7c9a8', { sides: 7 })]),
]
export const PENDULUM: Shape[] = [box([0, -0.2, 0], [0.012, 0.4, 0.006], GOLD, { bare: true }), tube([0, -0.42, 0.004], [0.11, 0.02, 0.11], GOLD, { sides: 10, turn: [90, 0, 0] })]
/** The lamp, on its chain. The middle of the light is zero. */
export const LAMP: Shape[] = [
  ball([0, 0, 0], [0.24, 0.26, 0.24], '#ffe9a0', { sides: 10 }), tube([0, 0.17, 0], [0.4, 0.12, 0.16], RED, { sides: 10 }), ring([0, 0.115, 0], [0.42, 0.024, 1], GOLD, { sides: 12 }), tube([0, -0.14, 0], [0.05, 0.05, 0.12], BRASS, { sides: 7 }), tube([0, 0.42, 0], [0.016, 0.42, 0.016], INK, { sides: 4, bare: true }),
  ...Array.from({ length: 10 }, (_, i) => { const a = i * 36 * RAD; return ball([Math.sin(a) * 0.2, 0.085, Math.cos(a) * 0.2], [0.026, 0.05, 0.026], i % 2 ? GOLD : RED, { sides: 5 }) }),
]
const candle = (high: number): Shape[] => [tube([0, 0.012, 0], [0.13, 0.024, 0.11], BRASS, { sides: 8 }), tube([0, 0.02 + high / 2, 0], [0.05, high, 0.046], WHITE, { sides: 7 }), ball([0.02, 0.03 + high * 0.8, 0.012], [0.03, high * 0.4, 0.024], WHITE, { sides: 5 })]
export const FLAME: Shape[] = [tube([0, 0.02, 0], [0.026, 0.06, 0.002], '#ffb43c', { sides: 6, bare: true }), ball([0, 0.0, 0], [0.028, 0.036, 0.028], '#ffe27a', { sides: 6, bare: true })]
/** Where a flame burns. */
export const FLAMES: readonly Vec3[] = [[2.72, 1.31, 0.8], [-2.86, 1.28, -1.18], [-2.72, 1.22, -1.0], [2.56, 1.22, -2.25]]
const TRUNK = (color: string, w: number, h: number, d: number): Shape[] => [box([0, h / 2, 0], [w, h, d], color), ...BOTH.map(k => box([k * w * 0.32, h / 2, 0], [0.05, h + 0.012, d + 0.012], DARK)), box([0, h * 0.62, d / 2 + 0.01], [0.09, 0.08, 0.02], GOLD), box([0, h * 0.7, 0], [w + 0.01, 0.014, d + 0.014], INK, { bare: true })]

/** Everything that stands still there. All of it is beyond the largest floor and the shelves round it. */
export function shop(): Shape[] {
  const out: Shape[] = [], { wide: W, long: L } = SHOP
  // Boards on the floor, none of them quite as long as the next, and a rug that has seen things.
  for (let i = 0; i < 22; i++) { const w = W * 2 / 22, x = -W + (i + 0.5) * w, cut = (wander(i) - 0.5) * L * 1.2; for (const [from, to, n] of [[-L, cut, 0], [cut, L, 1]] as const) out.push(box([x, -0.045, (from + to) / 2], [w, 0.08, to - from], ['#6d4030', '#7a4a34', '#643a2e', '#74452f'][(i * 3 + n * 2) % 4]!, { bare: true }), box([x - w / 2, -0.004, (from + to) / 2], [0.008, 0.004, to - from], INK, { bare: true })); out.push(box([x, -0.004, cut], [w, 0.004, 0.008], INK, { bare: true })) }
  out.push(...([[2.12, RED], [1.98, GOLD], [1.9, PLUM], [1.5, '#8c3a3a'], [1.42, GOLD], [1.36, TEAL]] as const).map(([r, color], i) => tube([0, -0.012 + i * 0.002, 0], [r * 2, 0.012, r * 2], color, { sides: 32, bare: true })))
  for (let i = 0; i < 16; i++) { const a = i * 22.5; out.push(ball([Math.sin(a * RAD) * 1.7, 0.001, Math.cos(a * RAD) * 1.7], [0.24, 0.008, 0.15], WHITE, { sides: 10, bare: true, turn: [0, a, 0] }), ball([Math.sin(a * RAD) * 1.7, 0.005, Math.cos(a * RAD) * 1.7], [0.1, 0.008, 0.12], i % 2 ? TEAL : RED, { sides: 8, bare: true, turn: [0, a, 0] }), ball([Math.sin(a * RAD) * 1.7, 0.009, Math.cos(a * RAD) * 1.7], [0.044, 0.006, 0.07], INK, { sides: 6, bare: true, turn: [0, a, 0] })) }
  // Panelling along the foot of the walls: the rest of them is painted.
  for (const [x, z, long, yaw] of [[W, 0, L * 2, -90], [-W, 0, L * 2, 90], [0, L, W * 2, 180], [0, -L, W * 2, 0]] as const) { const panels = Math.round(long / 0.62), w = long / panels; out.push(...put([box([0, 0.36, 0], [long, 0.72, 0.06], '#4a2b3a', { bare: true }), box([0, 0.74, 0.02], [long, 0.05, 0.09], LIGHT), box([0, 0.06, 0.03], [long, 0.12, 0.05], DARK), ...Array.from({ length: panels }, (_, i) => box([(i + 0.5) * w - long / 2, 0.42, 0.034], [w - 0.12, 0.46, 0.02], '#5f3646'))], [x, 0, z], yaw)) }
  out.push(...put(COUNTER, [2.72, 0, 0.42], -90), ...put(CROC, [1.95, 2.42, -0.55], -28), ...[[-0.3, 0.3], [0.45, -0.25]].map(([x, z]) => box([1.95 + x!, 2.78, -0.55 + z! * 0.5], [0.006, 0.6, 0.006], INK, { bare: true })))
  for (const { at, yaw, coat, hair, back } of PORTRAITS) out.push(...put(PORTRAIT(coat, hair, back), at, yaw))
  // Luggage nobody came back for.
  out.push(...put(TRUNK(TEAL, 0.86, 0.44, 0.5), [-2.78, 0, -1.1], 82), ...put(TRUNK('#b8812a', 0.66, 0.34, 0.42), [-2.8, 0.44, -1.08], 97), ...put(TRUNK(PLUM, 0.46, 0.24, 0.32), [-2.82, 0.78, -1.1], 78), ...put(TRUNK('#8c4a2e', 0.8, 0.5, 0.52), [2.6, 0, -2.25], -60), ...put(TRUNK(GREEN, 0.6, 0.5, 0.4), [2.58, 0.5, -2.25], -84))
  for (const [i, high] of [0.24, 0.2, 0.14, 0.17].entries()) { const [x, y, z] = FLAMES[i]!; out.push(...put(candle(high), [x, y - high - 0.05, z], i * 70)) }
  // A stand of umbrellas, and what else was left in it.
  out.push(...put([tube([0, 0.24, 0], [0.34, 0.5, 0.4], BRASS, { sides: 10 }), ring([0, 0.49, 0], [0.4, 0.03, 1], GOLD, { sides: 12 }), ...[[-0.07, 0.05, 9, INK], [0.08, 0.02, -8, PLUM], [0.0, -0.07, 3, RED]].map(([x, z, lean, color]) => tube([x as number, 0.66, z as number], [0.05, 0.7, 0.025], color as string, { sides: 7, turn: [0, 0, lean as number] })), tube([0.05, 0.72, 0.09], [0.06, 0.62, 0.05], BONE, { sides: 6, turn: [8, 0, -14] }), ball([0.13, 1.04, 0.13], [0.09, 0.08, 0.08], BONE, { sides: 7 })], [-2.86, 0, 0.56], 90))
  // The door out, for those who are let.
  out.push(...put([box([0, 1.06, 0], [1.02, 2.12, 0.07], DARK), box([0, 1.03, 0.03], [0.84, 1.98, 0.05], GREEN), box([0, 1.44, 0.056], [0.56, 0.78, 0.02], '#2a2250'), box([0, 1.44, 0.068], [0.03, 0.78, 0.014], DARK), box([0, 1.44, 0.068], [0.56, 0.03, 0.014], DARK), ball([0.13, 1.6, 0.07], [0.2, 0.2, 0.01], '#fff0b0', { sides: 12, bare: true }), box([0, 0.5, 0.06], [0.56, 0.56, 0.02], '#3f7549'), ball([0.34, 1.0, 0.09], [0.07, 0.07, 0.07], BRASS, { sides: 8 }), box([0, 1.16, 0.09], [0.36, 0.16, 0.012], CREAM, { turn: [0, 0, 5] }), box([0, 1.175, 0.098], [0.25, 0.02, 0.004], RED, { turn: [0, 0, 5], bare: true }), box([0, 1.14, 0.098], [0.2, 0.014, 0.004], INK, { turn: [0, 0, 5], bare: true })], [-3.22, 0, -0.18], 90))
  // Its notices are on easels, for want of a wall that would have them.
  SHOP_NOTICES.forEach((b, i) => { const x = Math.sin(b * RAD) * 3.03, z = Math.cos(b * RAD) * 3.03; out.push(tube([x, 0.42, z], [0.05, 0.86, 0.04], i % 2 ? RED : BRASS, { sides: 6 }), tube([x, 0.03, z], [0.34, 0.06, 0.26], DARK, { sides: 9 })) })
  return out
}
