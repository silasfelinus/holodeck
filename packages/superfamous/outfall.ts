// The Outfall, at the west end of Slag Causeway across from the cemetery: a storm drain as high
// as a house, and the one that nobody at the council will put on a map. At the other end of it
// the sun has been going down since 1954. Sand has come through, and a surf shack with it, and
// people who said that they were only going to have a look. It is the way in to Nuclear Sunset
// (Conductor resonance-worlds t-033, packages/sunset); sunsetGate.ts hangs the light in it and
// main.ts carries whoever walks through.
//
// It faces east, up the street, as the curio shop across from it does.
import { eye, kit } from './outskirts.ts'
import type { Outskirt, OutskirtSign } from './outskirts.ts'
import type { Look, Part, Vec3 } from './plan.ts'
import type { Tear } from '../wasteland/rift.ts'

/** The middle of the drain's mouth, on the ground. */
const AT = [-125, -45] as const, E = Math.PI / 2
/** The light in it, in the city's metres. */
export const OUTFALL: Tear = { at: [AT[0], 2.35, AT[1]], yaw: E, half: [2.1, 2.3] }
/** Where whoever comes back out stands, and what they look at. */
export const OUTFALL_SPOT = { feet: [AT[0] + 8.4, 0, AT[1]] as Vec3, look: [AT[0], 2.5, AT[1]] as Vec3 }

const INK = '#1d1226', SAND = '#f2b46a', SHADE = '#d98f55', PIPE = '#8f86a0', DARK = '#4c4560', TEAL = '#1f9aa0', HOT = '#ff4f86', SUN = '#ffb52e', CREAM = '#fff1cf', TOXIC = '#a8ff3a', WOOD = '#9a6238', PLUM = '#5a2a6e', RED = '#e8432f', LEAF = '#2fae6a', SKY = '#ff7a4a'
const DOME: Part['outline'] = [[1, 0], [0.74, 0.68], [0, 1]], FLAT: Part['outline'] = [[1, 0], [0.8, 0.5], [0, 1]]
export function outfall(): Omit<Outskirt, 'entrance'> {
  const { b, big, end } = kit(), signs: OutskirtSign[] = [], [cx, cz] = AT
  /** Across to the right of whoever comes out, up, and out toward the street. */
  const at = (x: number, y: number, z: number): Vec3 => [cx + z, y, cz - x]
  const box = (p: Vec3, [w, h, d]: Vec3, color: string, look: Look = 'plain', more: Partial<Part> = {}) => b.part('box', at(...p), more.tip || more.roll || more.yaw ? [w, h, d] : [d, h, w], color, look, more.tip || more.roll || more.yaw ? { ...more, yaw: E + (more.yaw ?? 0) } : more)
  const hard = (p: Vec3, [w, h, d]: Vec3) => b.solid(at(...p), [d, h, w]), wall = (p: Vec3, size: Vec3, color: string, look: Look = 'plain') => { box(p, size, color, look); hard(p, size) }
  const hose = (p: Vec3, size: Vec3, color: string, look: Look, path: readonly (readonly [number, number, number])[]) => b.part('hose', at(...p), size, color, look, { path: path.map(([x, y, z]) => [z, y, -x] as Vec3) })
  /** A palm that came through as a nut, and has made the best of it. */
  const palm = (x: number, z: number, high: number, lean: number) => {
    hose([x, 0, z], [0.5, 0, 0.26], WOOD, 'plain', [[0, 0, 0], [lean * 0.3, high * 0.5, 0.1], [lean, high, 0.3]]); hard([x, 0, z], [0.7, 3, 0.7])
    for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2 + x, s = Math.sin(a), c = Math.cos(a), r = 2.1; hose([x + lean, high, z + 0.3], [0.62, 0, 0.06], i % 3 ? LEAF : '#7fd84a', 'plain', [[0, 0, 0], [s * r * 0.5, 0.55, c * r * 0.5], [s * r, -0.35, c * r], [s * r * 1.2, -1.2, c * r * 1.2]]) }
    for (const [dx, dz] of [[0.25, 0.2], [-0.2, 0.3], [0.05, -0.25]] as const) b.part('ball', at(x + lean + dx, high - 0.45, z + 0.3 + dz), [0.42, 0.42, 0.42], TOXIC, 'glow')
  }
  /** Half a surfboard's worth of colour, standing on its tail. */
  const board = (x: number, z: number, high: number, tone: string, stripe: string, roll: number) => { b.part('ball', at(x, 0.02, z), [0.66, high, 0.14], tone, 'plate', { yaw: E, roll }); b.part('ball', at(x, 0.08, z + 0.035), [0.16, high * 0.96, 0.12], stripe, 'glow', { yaw: E, roll }) }
  big(() => {
    // Sand that has come through, and is not going back.
    box([0, 0, 6], [21, 0.05, 12.6], SHADE, 'stone'); b.part('turned', at(0, 0.03, 3.4), [15, 0.34, 15], SAND, 'plain', { outline: FLAT, lumps: 0.05 }); for (const [x, z, r, h] of [[-7.6, 3.2, 6, 0.9], [7.8, 2.6, 6.4, 1.05], [-8.8, 9, 4.2, 0.5], [9.2, 8.4, 4, 0.42]] as const) b.part('turned', at(x, 0.02, z), [r, h, r], x > 0 ? SAND : '#eda659', 'plain', { outline: DOME, lumps: 0.09 })
    // The embankment, in slabs, and what the sun on the other side has done to it.
    for (const s of [-1, 1]) {
      wall([s * 6.1, 0, -1.4], [6.6, 6.6, 2.6], DARK, 'stone'); wall([s * 10.4, 0, -1.2], [2.6, 4.8, 2.2], '#3d3752', 'stone'); box([s * 6.1, 6.6, -1.4], [7, 0.44, 3], PIPE, 'plate'); box([s * 10.4, 4.8, -1.2], [2.9, 0.4, 2.5], PIPE, 'plate')
      b.part('wedge', at(s * 9, 0, 0.6), [1, 4.6, 1.9], DARK, 'stone', { yaw: E }); hard([s * 9, 0, 0.6], [1, 2.6, 1.8])
    }
    wall([0, 5.0, -1.4], [6, 3, 2.6], DARK, 'stone'); box([0, 8, -1.4], [6.8, 0.5, 3.1], PIPE, 'plate'); for (const x of [-2.75, 2.75]) wall([x, 0, -1.4], [0.7, 5, 2.6], DARK, 'stone')
    box([0, 0, -2.4], [5.4, 5, 0.2], '#3a0f34'); hard([0, 0, -2.0], [5.6, 5, 0.6])
    // The mouth of the pipe: a collar of old concrete, a lip of light, and bolts.
    b.part('ring', at(0, 2.35 - 0.42, 0.05), [5.9, 0.84, 0], PIPE, 'stone', { yaw: E, tip: E }); b.part('ring', at(0, 2.35 - 0.17, 0.50), [5.1, 0.34, 0], SUN, 'glow', { yaw: E, tip: E }); b.part('ring', at(0, 2.35 - 0.09, 0.56), [6.7, 0.18, 0], HOT, 'glow', { yaw: E, tip: E })
    for (let i = 0; i < 12; i++) { const a = (i + 0.5) / 12 * Math.PI * 2; b.part('ball', at(Math.sin(a) * 2.95, 2.35 + Math.cos(a) * 2.95 - 0.13, 0.46), [0.26, 0.26, 0.26], i % 4 === 1 ? TOXIC : DARK, i % 4 === 1 ? 'glow' : 'plate') }
    // Over it the sun again, in tin and bulbs, for whoever comes up the street at night.
    for (let i = 0; i < 11; i++) { const a = (i - 5) * 0.29, r = i % 2 ? 2.2 : 2.9; b.part('box', at(Math.sin(a) * (2.05 + r / 2), 8.5 + Math.cos(a) * (2.05 + r / 2) - r / 2, 0.25), [i % 2 ? 0.34 : 0.5, r, 0.16], [SUN, HOT, SKY][i % 3]!, 'glow', { yaw: E, roll: -a }) }
    b.part('turned', at(0, 10.35, 0.24), [3.9, 0.3, 3.9], SUN, 'glow', { yaw: E, tip: E, outline: [[1, 0], [0.94, 0.7], [0, 1]] })
    box([0, 6.05, 0.42], [9, 2.2, 0.24], INK); signs.push({ at: at(0, 7.15, 0.56), yaw: E, width: 8.8, height: 2.06, says: 'outfall' }); for (const s of [-1, 1]) box([s * 4.62, 5.7, 0.46], [0.24, 2.9, 0.32], SUN, 'plate')
    // A lifeguard's stand, on the wrong side of the wall. He says that this is where they need him.
    for (const [x, z] of [[-7.9, 3.4], [-6.1, 3.4], [-7.9, 5.2], [-6.1, 5.2]] as const) { box([x, 0, z], [0.18, 3.1, 0.18], CREAM); hard([x, 0, z], [0.3, 2.4, 0.3]) } box([-7, 3.1, 4.3], [2.4, 0.16, 2.4], RED); for (const z of [3.2, 5.4]) box([-7, 3.9, z], [2.3, 0.12, 0.1], CREAM); for (let i = 0; i < 6; i++) box([-8 + i * 0.4, 5.3, 4.3], [0.4, 0.12, 2.8], i % 2 ? CREAM : RED); for (const [x, z] of [[-8, 3.2], [-6, 3.2], [-8, 5.4], [-6, 5.4]] as const) box([x, 3.2, z], [0.1, 2.1, 0.1], CREAM); for (let i = 0; i < 6; i++) box([-7, 0.4 + i * 0.46, 5.6 + (5 - i) * 0.1], [0.8, 0.07, 0.09], CREAM)
    // The shack: rent, buy, or simply never bring it back.
    wall([7.4, 0, 4.4], [4.2, 2.9, 2.8], TEAL, 'shutter'); box([7.4, 2.9, 4.6], [5, 0.2, 3.9], WOOD); for (let i = 0; i < 11; i++) b.part('cone', at(5.1 + i * 0.46, 3.05, 6.3), [0.5, 0.6, 0.5], i % 2 ? '#e8c26a' : '#cfa04a', 'plain', { tip: Math.PI }); box([7.4, 1.0, 5.86], [3.3, 0.12, 0.5], CREAM); box([7.4, 1.25, 5.82], [3, 1.35, 0.06], '#3a1440'); for (let i = 0; i < 5; i++) b.part('ball', at(6.3 + i * 0.55, 1.14, 5.95), [0.3, 0.36, 0.3], [HOT, TOXIC, SUN, '#5fe0e6', '#c77dff'][i]!, 'glow')
    palm(-11, 2.6, 6.4, 0.9); palm(10.9, 7.4, 5.4, -0.8); palm(11.2, 1.3, 7.2, 0.4)
    b.lamp(at(0, 2.6, 3.2), '#ff8a3a', 78); b.lamp(at(-5.5, 3.6, 5), '#ff4f86', 40); b.lamp(at(6, 3.4, 7), '#ffb52e', 42); b.lamp(at(0, 9.6, 3), '#ffb060', 36); b.lamp(at(0, 3, 10.5), '#ffa070', 26)
  })
  for (const [i, x] of [4.7, 5.35, 9.75, 10.35].entries()) board(x, 6.25 - Math.abs(i - 1.5) * 0.12, 2.7 + 0.2 * (i % 3), [HOT, '#5fe0e6', TOXIC, SUN][i]!, [CREAM, PLUM, HOT, TEAL][i]!, (i - 1.5) * 0.05)
  // Drums that nobody has asked about, an umbrella, two towels, and a set that still gets the news.
  for (const [x, z, tone] of [[-4.6, 1.9, SUN], [-5.5, 2.5, PLUM], [4.7, 1.8, SUN]] as const) { b.part('tube', at(x, 0.05, z), [0.86, 1.25, 0.86], tone, 'plate'); for (const y of [0.4, 0.85]) b.part('ring', at(x, y, z), [0.92, 0.07, 0], INK, 'plain'); trefoil(at(x, 0.72, z + 0.45)); hard([x, 0, z], [0.84, 1.3, 0.84]) }
  function trefoil([x, y, z]: Vec3) { for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; b.part('cone', [x - 0.02, y + Math.cos(a) * 0.13 - 0.09, z + Math.sin(a) * 0.13], [0.17, 0.18, 0.05], INK, 'plain', { yaw: E, roll: Math.PI - a }) } }
  b.part('tube', at(-9.4, 0, 9), [0.1, 2.7, 0.1], CREAM); b.part('cone', at(-9.4, 2.3, 9), [3.4, 0.75, 3.4], HOT, 'plain', { stripe: CREAM }); hard([-9.4, 0, 9], [0.4, 2, 0.4]); for (const [x, z, tone, yaw] of [[-8.2, 10, TEAL, 0.2], [-10.4, 10.3, SUN, -0.15]] as const) { b.part('box', at(x, 0.10, z), [1, 0.045, 2], tone, 'shutter', { yaw: E + yaw + E }); }
  { const [x, z] = [3.7, 5.6]; b.part('box', at(x, -0.08, z), [1.5, 1.15, 0.95], WOOD, 'plate', { yaw: E - 0.35, roll: 0.10, tip: -0.12 }); b.part('box', at(x + 0.14, 0.16, z + 0.45), [1.0, 0.72, 0.12], '#9dffd8', 'glow', { yaw: E - 0.35, roll: 0.10, tip: -0.12 }); for (const s of [-1, 1]) hose([x, 1.05, z], [0.05, 0, 0.05], CREAM, 'plate', [[0, 0, 0], [s * 0.45, 0.8, 0]]); hard([x, 0, z], [1.4, 1.1, 1.2]) }
  // The council's notice, and a gull on it who has read it.
  box([-3.6, 0.95, 8.7], [3.0, 2.1, 0.14], TEAL); for (const s of [-1, 1]) box([-3.6 + s * 1.25, 0, 8.6], [0.17, 3.1, 0.17], WOOD); hard([-3.6, 0, 8.65], [3, 3, 0.3]); signs.push({ at: at(-3.6, 2.0, 8.79), yaw: E, width: 2.84, height: 1.9, says: 'outfall-notice' }); b.lamp(at(-3.6, 3, 10.4), '#ffe0a0', 10)
  b.part('ball', at(-4.4, 3.05, 8.65), [0.44, 0.42, 0.62], CREAM); b.part('ball', at(-4.4, 3.36, 8.86), [0.32, 0.34, 0.32], CREAM); b.part('cone', at(-4.4, 3.44, 9.0), [0.12, 0.28, 0.12], SUN, 'plain', { yaw: E, tip: E }); for (const [dx, dy] of [[-0.12, 0.1], [0.12, 0.1], [0, 0.22]] as const) eye(b, at(-4.4 + dx, 3.5 + dy, 9.0), 0.13, RED, E)
  // Lamps up to it: bulbs in jars, each a fish who was asked.
  for (const [i, z] of [4.2, 7.4, 10.6].entries()) for (const s of [-1, 1]) { const x = s * 2.9; b.part('tube', at(x, 0, z), [0.42, 0.24, 0.42], DARK, 'plate'); b.part('tube', at(x, 0.24, z), [0.12, 1.6, 0.12], WOOD); b.part('ball', at(x, 1.8, z), [0.62, 0.74, 0.62], [SUN, HOT, TOXIC][(i + (s > 0 ? 1 : 0)) % 3]!, 'glow'); b.part('tube', at(x, 2.5, z), [0.36, 0.12, 0.36], DARK, 'plate'); hard([x, 0, z], [0.44, 2.6, 0.44]) }
  for (let i = 0; i < 9; i++) { const s = b.rnd(0.10, 0.28); b.part('ball', at(b.rnd(-5, 5), b.rnd(1.2, 6.4), b.rnd(1, 7)), [s, s, s], b.pick([SUN, HOT, TOXIC]), 'glow') }
  const made = end()
  return { id: 'outfall', ...made, signs, min: [cx - 4, cz - 12], max: [cx + 13, cz + 12] }
}
