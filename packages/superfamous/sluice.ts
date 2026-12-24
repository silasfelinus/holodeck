// The Sluice, where the Undertow ends: the last gate on the drains, a ring of brass as high
// as a house in a wall that leaks. Somebody opened it once to see what was behind it. It
// was the sea, all of it, and it has stood in the ring ever since and has not come in. It is
// the way in to the Abyssal Symphony (Conductor resonance-worlds t-009, packages/abyssal);
// abyssGate.ts hangs the water in it and main.ts carries whoever walks through.
//
// It faces north, toward the last street, like the farm and the wood beside it.
import { eye, kit } from './outskirts.ts'
import type { Outskirt, OutskirtSign } from './outskirts.ts'
import type { Part, Vec3 } from './plan.ts'
import type { Tear } from '../wasteland/rift.ts'

/** The middle of the ring, on the ground. */
const AT = [-101, -126] as const
/** The water in it, in the city's metres. */
export const SLUICE: Tear = { at: [AT[0], 2.6, AT[1]], yaw: 0, half: [2.1, 2.5] }
/** Where whoever comes back out stands, and what they look at. */
export const SLUICE_SPOT = { feet: [AT[0], 0, AT[1] + 7.5] as Vec3, look: [AT[0], 2.4, AT[1]] as Vec3 }

const E = Math.PI / 2, INK = '#1d1226', BRASS = '#dba63a', OLD = '#8a5a2e', WET = '#2f5a78', DEEP = '#24405e', TEAL = '#2f9f98', FOAM = '#8ae6ff', PINK = '#ff7ab0', VIOLET = '#9163e0', BONE = '#f2e4c4', STEEL = '#8a83a6'
const DOME: Part['outline'] = [[1, 0], [0.74, 0.68], [0, 1]]
export function sluice(): Omit<Outskirt, 'entrance'> {
  const { b, big, end } = kit(), signs: OutskirtSign[] = [], [cx, cz] = AT
  const at = (x: number, y: number, z: number): Vec3 => [cx + x, y, cz + z]
  /** Coral that has come through with the water, and likes it here. */
  const coral = (x: number, y: number, z: number, high: number, color: string, arms = 4) => { for (let i = 0; i < arms; i++) { const a = i * 2.4 + x, s = Math.sin(a), c = Math.cos(a), h = high * (1 - i * 0.13); b.part('hose', at(x, y, z), [high * 0.13, 0, high * 0.06], color, 'plain', { path: [[0, 0, 0], [s * h * 0.22, h * 0.45, c * h * 0.22], [s * h * 0.5, h, c * h * 0.4]] }); b.part('ball', at(x + s * h * 0.5, y + h - high * 0.05, z + c * h * 0.4), [high * 0.15, high * 0.15, high * 0.15], i % 2 ? FOAM : '#ffe0f0', 'glow') } }
  big(() => {
    // Wet flagstones, up to the ring.
    b.part('box', at(0, 0, 5.6), [17, 0.055, 13], DEEP, 'stone'); for (let i = 0; i < 4; i++) b.part('box', at((i % 2 ? 0.3 : -0.2), 0, 1.7 + i * 2.7), [4.6, 0.13, 2.3], i % 2 ? WET : '#3a6a88', 'stone', { yaw: (i - 1.5) * 0.02 })
    // The wall, in courses, higher in the middle; what is behind it leans on it.
    for (const s of [-1, 1]) {
      b.wall(at(s * 6.4, 0, -1.1), [6, 7.4, 2.2], WET, 'brick'); b.wall(at(s * 10.9, 0, -0.9), [3.4, 5.4, 1.8], DEEP, 'brick')
      b.part('box', at(s * 6.4, 7.4, -1.1), [6.4, 0.5, 2.6], STEEL, 'plate'); b.part('box', at(s * 10.9, 5.4, -0.9), [3.8, 0.42, 2.2], STEEL, 'plate')
      // Buttresses, and the leaks between them.
      b.part('wedge', at(s * 9.1, 0, 0.7), [1, 5.6, 2.2], DEEP, 'brick'); b.solid(at(s * 9.1, 0, 0.7), [1, 3, 2])
      b.part('drip', at(s * 5.6, 5.2, 0.12), [2.6, 3.2, 0.24], FOAM, 'glow'); b.part('drip', at(s * 11.3, 3.6, 0.12), [1.6, 2.2, 0.24], TEAL, 'goo')
      b.part('turned', at(s * 5.8, 0.06, 1.5), [2.8, 0.1, 1.9], FOAM, 'goo', { outline: DOME, lumps: 0.08 })
    }
    b.wall(at(0, 6.1, -1.1), [6.8, 2.6, 2.2], WET, 'brick'); b.part('box', at(0, 8.7, -1.1), [7.4, 0.55, 2.7], STEEL, 'plate')
    for (const [x, w] of [[-3.1, 0.7], [3.1, 0.7]] as const) b.wall(at(x, 0, -1.1), [w, 6.1, 2.2], WET, 'brick')
    // The dark it stands in, a step behind the water, so that nobody sees the wall's own back.
    b.part('box', at(0, 0, -1.9), [5.6, 6.1, 0.2], '#0a1430'); b.solid(at(0, 0, -1.6), [5.8, 6.1, 0.5])
    // The ring: brass, twice, with rivets, and shells that have settled on it.
    b.part('ring', at(0, 2.6 - 0.35, 0.02), [6.1, 0.7, 0], BRASS, 'plate', { tip: E }); b.part('ring', at(0, 2.6 - 0.16, 0.42), [5.5, 0.32, 0], '#ffd97a', 'plain', { tip: E })
    for (let i = 0; i < 14; i++) { const a = (i + 0.5) / 14 * Math.PI * 2; b.part('ball', at(Math.sin(a) * 2.72, 2.6 + Math.cos(a) * 2.72 - 0.13, 0.4), [0.26, 0.26, 0.26], i % 7 === 3 ? FOAM : OLD, i % 7 === 3 ? 'glow' : 'plate') }
    // The wheel that opened it. Nobody has found the one that shuts it.
    b.part('hose', at(4.9, 0, 1.6), [0.34, 0, 0.3], OLD, 'plate', { path: [[0, 0, 0], [0, 1.1, 0], [0, 1.45, -0.2]] }); b.part('ring', at(4.9, 1.36, 1.7), [1.7, 0.2, 0], '#d8402f', 'plain', { tip: E - 0.35 }); for (const roll of [0, E]) b.part('box', at(4.9, 1.4, 1.7), [1.5, 0.12, 0.12], '#d8402f', 'plain', { roll, tip: -0.35 }); b.solid(at(4.9, 0, 1.6), [1.2, 1.9, 0.9])
    // Pipes that used to be the Undertow's, coming in from both sides.
    for (const s of [-1, 1]) for (const [y, r, tone] of [[1.1, 0.9, OLD], [2.5, 0.6, STEEL]] as const) { b.part('hose', at(s * 12.4, y, 0.4), [r, 0, r], tone, 'plate', { path: [[s * 5, 0, 1.2], [s * 1.6, 0, 0.9], [0, 0, 0.2], [-s * 0.9, 0, -0.9]] }) }
    // A sign over it, in light, on a rail; and an octopus who has taken the lease on the wall.
    b.part('box', at(0, 6.9, 0.34), [8.8, 2.1, 0.22], INK); signs.push({ at: at(0, 7.95, 0.49), yaw: 0, width: 8.6, height: 2.02, says: 'sluice' }); for (const s of [-1, 1]) b.part('box', at(s * 4.5, 6.6, 0.4), [0.24, 2.7, 0.3], BRASS, 'plate')
    b.part('ball', at(-7.6, 7.6, -0.7), [3.2, 3, 2.8], VIOLET, 'flesh', { roll: 0.2 }); b.part('ball', at(-8, 9.3, -1), [2.6, 2.7, 2.5], VIOLET, 'flesh', { roll: 0.35 }); eye(b, at(-7.2, 9.1, 0.55), 0.9, '#ffd23f', 0.25); eye(b, at(-8.7, 9, 0.35), 0.8, '#ffd23f', -0.1)
    for (const [x, path] of [[-6.6, [[0, 0, 0], [0.5, -0.4, 0.9], [0.9, -2.2, 1.1], [0.3, -3.6, 1.2], [0.8, -4.4, 1.5]]], [-7.4, [[0, 0, 0], [0.1, -0.3, 1.1], [-0.2, -2.4, 1.2], [0.4, -4.4, 1.3]]], [-8.6, [[0, 0, 0], [-0.7, -0.2, 0.9], [-1.4, -1.8, 1], [-1.1, -3.4, 1.1], [-1.9, -4.2, 1.4]]], [-6.2, [[0, 0, 0], [1.6, 0.5, 0.5], [3, 1.3, 0.3], [4, 1.1, 0.7], [4.3, 0.4, 0.9]]]] as const) b.part('hose', at(x, 8, -0.3), [0.72, 0, 0.16], VIOLET, 'flesh', { path: path.map(p => [...p] as Vec3) })
    b.lamp(at(0, 3, 3.4), '#5fe0e6', 70); b.lamp(at(-6, 4, 4), '#8a6aff', 36); b.lamp(at(6, 4, 4), '#5fe0e6', 36); b.lamp(at(0, 8, 3.6), '#ff9ad0', 30); b.lamp(at(0, 3, 11), '#9ff0ff', 26)
  })
  // Lamps along the way up: jellyfish in jars, who were asked first.
  for (const [i, z] of [4.4, 8.2, 12].entries()) for (const s of [-1, 1]) {
    b.part('tube', at(s * 3.6, 0, z), [0.5, 0.3, 0.5], OLD, 'plate'); b.part('tube', at(s * 3.6, 0.3, z), [0.14, 1.7, 0.14], BRASS, 'plate'); b.part('ball', at(s * 3.6, 1.95, z), [0.78, 0.9, 0.78], (i + (s > 0 ? 1 : 0)) % 2 ? '#ff9ad0' : FOAM, 'glow'); b.part('tube', at(s * 3.6, 2.8, z), [0.42, 0.14, 0.42], BRASS, 'plate'); b.solid(at(s * 3.6, 0, z), [0.5, 2.9, 0.5])
    for (const k of [-0.16, 0, 0.16]) b.part('cone', at(s * 3.6 + k, 1.5, z + 0.1), [0.05, 0.55, 0.05], '#ffffff', 'glow', { top: 0.2 })
  }
  coral(-4.3, 0, 1.3, 1.3, PINK); coral(3.7, 0, 0.8, 1.1, VIOLET); coral(-9.9, 0, 1.4, 1.7, TEAL, 5); coral(7.4, 0, 1.2, 1.5, PINK, 5); coral(-5.6, 7.9, -0.6, 1.1, TEAL, 3); coral(5.9, 7.9, -0.8, 1.3, PINK, 4); coral(10.6, 5.8, -0.9, 1, VIOLET, 3); coral(1.9, 9.2, -1.1, 0.9, FOAM, 3)
  // The council's notice, on a post of its own, and a deck chair somebody has kept free since low tide.
  b.part('box', at(6.6, 0.9, 5.6), [3.2, 2.2, 0.14], DEEP); for (const s of [-1, 1]) b.part('box', at(6.6 + s * 1.35, 0, 5.5), [0.18, 3.2, 0.18], OLD); b.solid(at(6.6, 0, 5.55), [3.2, 3.1, 0.3]); signs.push({ at: at(6.6, 2, 5.69), yaw: 0, width: 3, height: 2, says: 'sluice-notice' }); b.lamp(at(6.6, 3, 7.4), '#ffe0a0', 10)
  for (const [x, z, yaw] of [[-6.6, 5.6, 0.5], [-8.6, 6.4, 0.9]] as const) { b.part('box', at(x, 0.34, z), [0.9, 0.1, 1.1], PINK, 'shutter', { yaw, tip: 0.16 }); b.part('box', at(x - Math.sin(yaw) * 0.62, 0.42, z - Math.cos(yaw) * 0.62), [0.9, 1.2, 0.1], PINK, 'shutter', { yaw, tip: -0.42 }); for (const s of [-1, 1]) b.part('box', at(x + Math.cos(yaw) * s * 0.42, 0, z - Math.sin(yaw) * s * 0.42), [0.08, 0.4, 0.9], BONE, 'plain', { yaw }); b.solid(at(x, 0, z), [0.9, 0.9, 0.9]) }
  for (let i = 0; i < 12; i++) { const s = b.rnd(0.14, 0.44); b.part('ball', at(b.rnd(-6, 6), b.rnd(1.4, 8), b.rnd(1, 7)), [s, s, s], b.pick([FOAM, '#d8f6ff', '#ffd0ec']), 'glow') }
  const made = end()
  return { id: 'sluice', ...made, signs, min: [cx - 14, cz - 3], max: [cx + 14, cz + 13] }
}
