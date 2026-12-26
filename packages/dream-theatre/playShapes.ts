// The models of what there is to play with in the Dream Theatre, and of what makes it lush
// (Conductor resonance-worlds t-030): seven wind-up toys, roses, strings of bulbs, a paper town,
// balloons with baskets, a paper whale and the stage hand's desk. Original procedural geometry,
// like shapes.ts, whose `own` numbers they share; what they mean is said beside each.
import { hex, mix, noise, seeded, smooth, times } from '../space-couch/sculpt.ts'
import type { Paint, Rgb, Sculpt } from '../space-couch/sculpt.ts'
import { ARCH, BOXES, CANNONS, DECK, DESK, DOORS, FESTOONS, FOOTLIGHTS, LEVERS, MASTS, ORCHESTRA, ORRERY, STAGE, TOWN, TREES, alongString, leverAt } from './plan.ts'
import type { PlayerId, Vec3 } from './plan.ts'
import { CREAM, Cut, DULL, GILDED, GILT, INK, OLD, PALE, POLISHED, VELVET, WALNUT, plush, wood } from './shapes.ts'
import type { Own, Shape } from './shapes.ts'

const TAU = Math.PI * 2, BULB = hex('#ffcf7a'), BRASS = hex('#e8b04a'), LEAF = hex('#3f7a4a')

// ----- the Toy Orchestra -----
/** How a part moves: about its joint, tipping forward, sideways, or round; or it swells, or it opens like bellows. */
const TIPS = 0, LEANS = 1, TURNS = 2, SWELLS = 3, OPENS = 4
/** What each joint turns about, in the toy's own metres: right arm, left arm, head, and what its sound comes out of. */
export const PIVOTS: Record<PlayerId, readonly [Vec3, Vec3, Vec3, Vec3]> = {
  bass: [[0.24, 0.74, 0.02], [-0.24, 0.80, 0.02], [0, 0.93, 0], [-0.12, 0.42, 0.36]],
  drums: [[0.2, 0.62, 0.02], [-0.2, 0.62, 0.02], [0, 0.76, 0], [0, 0.36, 0.46]],
  squeezebox: [[0.16, 0.42, 0.04], [-0.16, 0.42, 0.04], [0, 0.56, 0.02], [0, 0.42, 0.33]],
  conductor: [[0.15, 0.78, 0.0], [-0.15, 0.78, 0.0], [0, 0.92, 0.02], [0, 0, 0]],
  cymbals: [[0.16, 0.62, 0.02], [-0.16, 0.62, 0.02], [0, 0.74, 0], [0, 0.66, 0.34]],
  fiddle: [[0.17, 0.60, 0.02], [-0.17, 0.60, 0.02], [0, 0.73, 0], [-0.14, 0.66, 0.2]],
  trumpet: [[0.17, 0.42, 0.02], [0.17, 0.42, 0.02], [0, 0.55, 0], [0, 0.52, 0.72]],
}
/** Facing north, feet on the ground, each in its own metres. own.x: which toy; own.y: its joint, or -1; own.z: how that moves it. */
export function orchestra(): Shape {
  const c = new Cut()
  ORCHESTRA.forEach(({ id }, i) => {
    const put = (joint: number, how: number, shine: number, glow: number, draw: (s: Sculpt) => void) => { c.add([i, joint, how, shine], glow, draw, true) }, still = (shine: number, draw: (s: Sculpt) => void) => put(-1, 0, shine, 0.05, draw)
    const fur = (color: Rgb) => (p: Vec3, n: Vec3) => times(mix(color, CREAM, 0.10) as Vec3, 0.80 + 0.22 * n[1] + 0.10 * noise([p[0] * 14, p[1] * 14, p[2] * 14], 7)), ball = (s: Sculpt, r: number | Vec3, at: Vec3, paint: Paint, fine = 0) => { s.ball(r, at, paint, 6 + fine, 10 + fine) }
    const eyes = (at: Vec3, apart: number, size = 0.034) => put(2, TIPS, 0.9, 0.05, s => { for (const k of [-1, 1]) ball(s, size, [k * apart, at[1], at[2]], INK, -1) }), glint = (at: Vec3, apart: number, size = 0.011) => put(2, TIPS, 0, 1, s => { for (const k of [-1, 1]) s.ball(size, [k * apart + 0.010, at[1] + 0.014, at[2] + 0.028], CREAM, 3, 5) })
    const limb = (s: Sculpt, points: readonly Vec3[], thick: number, paint: Paint) => { s.tube(points, thick, paint, 6) }
    // A gilt stand for each, with a key in its back.
    still(1, s => { s.lathe([[0.42, -0.12], [0.44, -0.07], [0.38, -0.03], [0.38, 0], [0, 0.002]], [0, 0, 0], p => Math.hypot(p[0], p[2]) < 0.37 ? VELVET : GILT, 18) })
    const key = (y: number, z: number) => still(1, s => { s.within({ at: [0, y, z], pitch: Math.PI / 2 }, () => { s.cylinder(0.018, 0.018, 0.14, [0, -0.05, 0], BRASS, 6) }); for (const k of [-1, 1]) s.within({ at: [k * 0.06, y, z - 0.13], pitch: Math.PI / 2 }, () => { s.torus(0.045, 0.016, [0, 0, 0], BRASS, 10, 4) }) })
    const body = (r: number, low: number, high: number, coat: Rgb, front: Rgb | null) => still(0.05, s => { const mid = (low + high) / 2; ball(s, [r, (high - low) / 2, r * 0.86], [0, mid, 0], fur(coat), 1); if (front) ball(s, [r * 0.72, (high - low) * 0.40, r * 0.5], [0, mid - 0.02, r * 0.44], fur(front)) })
    const feet = (apart: number, color: Rgb, long = 0.13) => still(0.1, s => { for (const k of [-1, 1]) ball(s, [0.07, 0.05, long], [k * apart, 0.05, long * 0.5], fur(color), -1) }), tie = (y: number, z: number, color: Rgb) => still(0.1, s => { for (const k of [-1, 1]) s.within({ at: [k * 0.045, y, z], roll: k * 0.2 }, () => { s.box([0.075, 0.06, 0.03], [0, 0, 0], color, { round: 0.012 }) }); s.ball(0.02, [0, y, z + 0.01], PALE, 3, 6) })
    const hat = (at: Vec3, r: number, color: Rgb) => put(2, TIPS, 0.3, 0.05, s => { s.lathe([[r * 1.5, 0], [r * 1.5, 0.012], [r, 0.018], [r * 1.05, r * 1.6], [0, r * 1.6]], at, color, 12); s.lathe([[r * 1.03, 0.02], [r * 1.03, 0.045]], at, GILT, 12) })
    if (id === 'bass') {
      const brown = hex('#8a5230'), tan = hex('#d8a878')
      body(0.28, 0.08, 0.92, brown, tan); feet(0.15, brown); tie(0.86, 0.2, hex('#2f7f86')); key(0.5, -0.24)
      put(2, TIPS, 0.05, 0.05, s => { ball(s, [0.21, 0.19, 0.19], [0, 1.08, 0.02], fur(brown), 2); ball(s, [0.09, 0.07, 0.08], [0, 1.03, 0.2], fur(tan)); ball(s, 0.028, [0, 1.06, 0.275], INK, -2); for (const k of [-1, 1]) { ball(s, 0.075, [k * 0.16, 1.23, 0], fur(brown)); ball(s, [0.045, 0.045, 0.03], [k * 0.155, 1.225, 0.05], fur(tan), -1) } })
      eyes([0, 1.12, 0.185], 0.075); glint([0, 1.12, 0.185], 0.075); hat([0.05, 1.25, -0.02], 0.075, hex('#5a1a3a'))
      // The double bass, taller than he is.
      put(3, SWELLS, 0.6, 0.12, s => { s.within({ at: [-0.10, 0, 0.36], roll: 0.10 }, () => { const grain = wood(hex('#a8552a'), 1); ball(s, [0.21, 0.24, 0.085], [0, 0.30, 0], grain, 2); ball(s, [0.155, 0.18, 0.075], [0, 0.62, 0], grain, 1); s.box([0.05, 0.62, 0.035], [0, 1.02, 0.02], hex('#2f1a1c')); ball(s, 0.05, [0, 1.36, 0.02], OLD, -1) }) })
      put(3, SWELLS, 1, 0.3, s => { s.within({ at: [-0.10, 0, 0.36], roll: 0.10 }, () => { for (const k of [-1.5, -0.5, 0.5, 1.5]) s.box([0.004, 1.0, 0.004], [k * 0.012, 0.82, 0.10], CREAM); for (const k of [-1, 1]) s.box([0.012, 0.16, 0.008], [k * 0.08, 0.44, 0.086], INK) }) })
      put(0, TURNS, 0.05, 0.05, s => { limb(s, [[0.24, 0.74, 0.02], [0.32, 0.58, 0.20], [0.20, 0.50, 0.42]], 0.062, fur(brown)) }); put(0, TURNS, 0.6, 0.1, s => { limb(s, [[0.34, 0.50, 0.49], [-0.38, 0.46, 0.50]], 0.011, wood(WALNUT)); s.box([0.70, 0.006, 0.02], [-0.02, 0.455, 0.495], CREAM) })
      put(1, LEANS, 0.05, 0.05, s => { limb(s, [[-0.24, 0.80, 0.02], [-0.34, 0.86, 0.22], [-0.20, 1.06, 0.36]], 0.06, fur(brown)) })
    } else if (id === 'drums') {
      const grey = hex('#6a6478'), white = hex('#f0e8e0')
      body(0.23, 0.08, 0.74, grey, white); feet(0.13, INK); tie(0.70, 0.19, hex('#d8902e')); key(0.42, -0.2)
      put(2, TIPS, 0.05, 0.05, s => { ball(s, [0.17, 0.155, 0.17], [0, 0.88, 0.02], fur(white), 2); for (const k of [-1, 1]) { ball(s, [0.048, 0.13, 0.155], [k * 0.085, 0.90, 0.045], fur(hex('#2c2838')), 0); ball(s, 0.048, [k * 0.13, 1.02, -0.01], fur(grey), -1) } ball(s, [0.055, 0.05, 0.08], [0, 0.83, 0.19], fur(white)); ball(s, 0.026, [0, 0.845, 0.265], INK, -2) })
      eyes([0, 0.91, 0.19], 0.075, 0.028); glint([0, 0.91, 0.192], 0.075, 0.010); hat([0, 1.02, -0.01], 0.07, hex('#a8202e'))
      // A big drum before him, a small one on either side.
      still(0.6, s => { s.within({ at: [0, 0.36, 0.38], pitch: Math.PI / 2 }, () => { s.lathe([[0.29, -0.11], [0.30, -0.11], [0.30, 0.10], [0.29, 0.10]], [0, 0, 0], p => Math.floor((Math.atan2(p[0], p[2]) + 9) * 3.2) % 2 ? hex('#c8303e') : CREAM, 22); for (const y of [-0.11, 0.10]) s.torus(0.30, 0.014, [0, y, 0], GILT, 22, 4) }); for (const k of [-1, 1]) { s.cylinder(0.12, 0.12, 0.13, [k * 0.38, 0.52, 0.24], hex('#2f7f86'), 14); s.torus(0.12, 0.010, [k * 0.38, 0.585, 0.24], GILT, 14, 4); s.tube([[k * 0.38, 0.46, 0.24], [k * 0.40, 0, 0.26]], 0.012, OLD, 4) } })
      put(-1, 0, 0, 0.35, s => { for (const k of [-1, 1]) s.disc(0.115, [k * 0.38, 0.587, 0.24], CREAM, { segments: 14 }) })
      put(3, SWELLS, 0.1, 0.55, s => { s.within({ at: [0, 0.36, 0.485], pitch: Math.PI / 2 }, () => { s.disc(0.285, [0, 0, 0], CREAM, { segments: 22 }) }); s.sheet([0, 1], Array.from({ length: 11 }, (_, k) => k), (u, k) => { const a = k * Math.PI / 5, r = (k % 2 ? 0.08 : 0.19) * u; return [Math.sin(a) * r, 0.36 + Math.cos(a) * r, 0.492] }, hex('#d8302e'), { flat: [0, 0, 1] }) })
      for (const [joint, k] of [[0, 1], [1, -1]] as const) { put(joint, TIPS, 0.05, 0.05, s => { limb(s, [[k * 0.2, 0.62, 0.02], [k * 0.31, 0.56, 0.10], [k * 0.31, 0.64, 0.20]], 0.048, fur(grey)) }); put(joint, TIPS, 0.5, 0.15, s => { limb(s, [[k * 0.31, 0.64, 0.16], [k * (joint ? 0.36 : 0.12), 0.61, 0.40]], 0.011, wood(PALE)); s.ball(joint ? 0.018 : 0.042, [k * (joint ? 0.36 : 0.12), 0.61, 0.41], CREAM, 4, 7) }) }
    } else if (id === 'squeezebox') {
      const green = hex('#5a9a4a'), pale = hex('#e0e8a0')
      body(0.24, 0.06, 0.56, green, pale); feet(0.17, green, 0.17); tie(0.52, 0.2, hex('#c8303e')); key(0.32, -0.2)
      put(2, TIPS, 0.15, 0.05, s => { ball(s, [0.23, 0.14, 0.18], [0, 0.66, 0.03], fur(green), 2); ball(s, [0.20, 0.06, 0.155], [0, 0.60, 0.06], fur(pale)); for (const k of [-1, 1]) ball(s, 0.075, [k * 0.13, 0.80, 0.03], fur(green)) })
      put(2, TIPS, 0.3, 0.1, s => { for (const k of [-1, 1]) ball(s, 0.055, [k * 0.135, 0.815, 0.06], hex('#ffe9a0'), -1) }); eyes([0, 0.82, 0.108], 0.138, 0.026); glint([0, 0.82, 0.104], 0.138, 0.009); hat([0, 0.80, -0.03], 0.055, hex('#2f2a52'))
      // The bellows between two boxes that his hands hold.
      put(3, OPENS, 0.1, 0.25, s => { const folds = 14; s.sheet(Array.from({ length: folds + 1 }, (_, k) => k / folds * 2 - 1), Array.from({ length: 9 }, (_, k) => k / 8), (u, v) => { const a = v * TAU + Math.PI / 4, r = Math.round((u + 1) * folds / 2) % 2 ? 0.118 : 0.150; return [u * 0.10, 0.42 + Math.cos(a) * r, 0.33 + Math.sin(a) * r * 0.8] }, p => Math.round((p[0] / 0.10 + 1) * folds / 2) % 2 ? hex('#7a1a34') : hex('#ff9a7a'), { out: p => [0, p[1] - 0.42, p[2] - 0.33] }) })
      for (const [joint, k] of [[0, 1], [1, -1]] as const) { put(joint, TURNS, 0.05, 0.05, s => { limb(s, [[k * 0.16, 0.42, 0.04], [k * 0.27, 0.36, 0.14], [k * 0.19, 0.40, 0.33]], 0.045, fur(green)) }); put(joint, TURNS, 0.8, 0.08, s => { s.box([0.055, 0.25, 0.2], [k * 0.13, 0.42, 0.33], hex('#c8303e'), { round: 0.015 }); for (let n = 0; n < 4; n++) s.ball(0.014, [k * 0.162, 0.34 + n * 0.052, 0.37], CREAM, 3, 5) }) }
    } else if (id === 'conductor') {
      const blue = hex('#5a7a9a'), white = hex('#f0ece8'), black = hex('#241c34')
      still(0.1, s => { for (const k of [-1, 1]) { limb(s, [[k * 0.07, 0.40, 0], [k * 0.075, 0.20, -0.02], [k * 0.07, 0.01, 0.01]], 0.018, hex('#e89a3a')); s.box([0.05, 0.015, 0.14], [k * 0.07, 0.012, 0.05], hex('#e89a3a')) } })
      body(0.18, 0.34, 0.90, black, white); tie(0.84, 0.145, white); key(0.62, -0.15)
      still(0.05, s => { for (const k of [-1, 1]) s.sheet([-1, 0, 1], [0, 0.5, 1], (u, v) => [k * 0.06 + u * 0.05 * (1 - 0.6 * v), 0.60 - v * 0.42, -0.13 - 0.10 * v], black, { out: () => [0, 0, -1] }) })
      put(2, TIPS, 0.05, 0.05, s => { limb(s, [[0, 0.84, 0.0], [0, 0.98, -0.05], [0, 1.12, 0.0], [0, 1.18, 0.04]], 0.048, fur(blue)); ball(s, [0.085, 0.08, 0.10], [0, 1.21, 0.05], fur(blue), 1); for (const k of [-1, 0, 1]) limb(s, [[k * 0.02, 1.26, 0.0], [k * 0.05, 1.32, -0.12], [k * 0.07, 1.28, -0.22]], 0.010, black) })
      put(2, TIPS, 0.4, 0.08, s => { s.within({ at: [0, 1.20, 0.13], pitch: Math.PI / 2 }, () => { s.lathe([[0.03, 0], [0, 0.2]], [0, 0, 0], hex('#f0a83a'), 8) }) }); eyes([0, 1.235, 0.105], 0.058, 0.018); glint([0, 1.232, 0.092], 0.058, 0.007)
      for (const [joint, k] of [[0, 1], [1, -1]] as const) { put(joint, joint ? LEANS : TIPS, 0.05, 0.05, s => { limb(s, [[k * 0.15, 0.78, 0], [k * 0.27, 0.72, 0.10], [k * 0.26, 0.86, 0.26]], 0.042, fur(black)); ball(s, 0.042, [k * 0.26, 0.88, 0.28], white, -1) }); if (!joint) put(0, TIPS, 0.4, 0.8, s => { limb(s, [[0.26, 0.88, 0.28], [0.20, 1.10, 0.52]], 0.009, CREAM) }) }
      // His desk, with the score on it.
      still(0.9, s => { s.tube([[0, 0, 0.62], [0, 0.55, 0.62]], 0.014, GILT, 5); s.lathe([[0.14, 0], [0.02, 0.05]], [0, 0, 0.62], GILT, 10) }); put(-1, 0, 0, 0.4, s => { s.within({ at: [0, 0.62, 0.60], pitch: -0.9 }, () => { for (const k of [-1, 1]) s.box([0.19, 0.008, 0.25], [k * 0.098, 0, 0], CREAM) }) })
    } else if (id === 'cymbals') {
      const sand = hex('#c8a07a'), cream = hex('#f4e4d0')
      body(0.2, 0.06, 0.74, sand, cream); feet(0.12, sand, 0.18); tie(0.69, 0.165, hex('#5a2f7c')); key(0.4, -0.17)
      put(2, TIPS, 0.05, 0.05, s => { ball(s, [0.15, 0.145, 0.15], [0, 0.86, 0.02], fur(sand), 2); ball(s, [0.08, 0.055, 0.06], [0, 0.82, 0.135], fur(cream)); ball(s, 0.02, [0, 0.845, 0.19], hex('#e87a8a'), -2); for (const k of [-1, 1]) { s.within({ at: [k * 0.065, 0.96, -0.01], roll: -k * 0.16 }, () => { ball(s, [0.047, 0.20, 0.028], [0, 0.17, 0], fur(sand), 1); ball(s, [0.028, 0.15, 0.018], [0, 0.17, 0.017], fur(hex('#f0a8a0')), 0) }) } })
      eyes([0, 0.89, 0.142], 0.07, 0.03); glint([0, 0.89, 0.14], 0.07, 0.010)
      for (const [joint, k] of [[0, 1], [1, -1]] as const) {
        put(joint, TURNS, 0.05, 0.05, s => { limb(s, [[k * 0.16, 0.62, 0.02], [k * 0.22, 0.58, 0.16], [k * 0.08, 0.66, 0.34]], 0.042, fur(sand)) })
        // The plates lie together when his arms do.
        put(joint, TURNS, 1, 0.22, s => { s.within({ at: [k * 0.03, 0.66, 0.36], roll: -k * Math.PI / 2 }, () => { s.lathe([[0.20, 0], [0.07, 0.022], [0.06, 0.05], [0, 0.055]], [0, 0, 0], p => mix(BRASS, PALE, 0.5 + 0.5 * Math.sin(Math.hypot(p[0], p[2]) * 160)), 20); s.lathe([[0, 0.001], [0.20, 0]], [0, 0, 0], BRASS, 20) }) })
      }
      // What flies off them.
      put(3, SWELLS, 0, 1, s => { for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; s.within({ at: [0, 0.66 + Math.sin(a) * 0.27, 0.36 + Math.cos(a) * 0.27], pitch: -a }, () => { s.box([0.008, 0.012, 0.07], [0, 0, 0], PALE) }) } })
    } else if (id === 'fiddle') {
      const red = hex('#d0682e'), white = hex('#f8ead8')
      body(0.19, 0.06, 0.73, red, white); feet(0.11, hex('#3a2420')); tie(0.68, 0.16, hex('#2f7f86')); key(0.4, -0.16)
      still(0.05, s => { s.tube([[0, 0.2, -0.14], [0.10, 0.16, -0.32], [0.26, 0.30, -0.36], [0.30, 0.50, -0.28]], t => 0.035 + 0.075 * Math.sin(Math.min(1, t * 1.15) * Math.PI), p => p[1] > 0.42 ? white : fur(red)(p, [0, 0.4, 0]), 8) })
      put(2, TIPS, 0.05, 0.05, s => { ball(s, [0.155, 0.135, 0.145], [0, 0.85, 0.01], fur(red), 2); s.within({ at: [0, 0.82, 0.10], pitch: Math.PI / 2 }, () => { s.lathe([[0.085, 0], [0.028, 0.14], [0, 0.155]], [0, 0, 0], fur(white), 10) }); ball(s, 0.022, [0, 0.825, 0.258], INK, -2); for (const k of [-1, 1]) s.within({ at: [k * 0.095, 0.93, -0.005], roll: -k * 0.22 }, () => { s.lathe([[0.058, 0], [0, 0.17]], [0, 0, 0], p => p[1] > 0.10 ? hex('#3a2420') : fur(red)(p, [0, 0.5, 0]), 7) }) })
      eyes([0, 0.88, 0.132], 0.068, 0.026); glint([0, 0.88, 0.128], 0.068, 0.009); hat([0, 0.965, -0.01], 0.06, hex('#5a1a3a'))
      put(3, SWELLS, 0.7, 0.12, s => { s.within({ at: [-0.14, 0.68, 0.18], yaw: -0.55, pitch: -0.10 }, () => { const grain = wood(hex('#c8662e'), 2); ball(s, [0.075, 0.026, 0.09], [0, 0, 0.0], grain); ball(s, [0.058, 0.024, 0.07], [0, 0, 0.12], grain); s.box([0.022, 0.014, 0.20], [0, 0.012, 0.25], hex('#2f1a1c')); ball(s, 0.022, [0, 0.01, 0.36], OLD, -2) }) })
      put(1, TIPS, 0.05, 0.05, s => { limb(s, [[-0.17, 0.60, 0.02], [-0.30, 0.52, 0.14], [-0.29, 0.66, 0.40]], 0.038, fur(red)) })
      put(0, TURNS, 0.05, 0.05, s => { limb(s, [[0.17, 0.60, 0.02], [0.26, 0.60, 0.18], [0.12, 0.74, 0.28]], 0.038, fur(red)) }); put(0, TURNS, 0.5, 0.2, s => { limb(s, [[0.18, 0.75, 0.24], [-0.34, 0.715, 0.36]], 0.008, wood(WALNUT)); s.box([0.46, 0.005, 0.014], [-0.08, 0.722, 0.30], CREAM) })
    } else {
      const olive = hex('#8a8a3a'), sand = hex('#e8d8a0')
      body(0.25, 0.05, 0.56, olive, sand); feet(0.18, olive, 0.16); tie(0.51, 0.21, hex('#5a2f7c')); key(0.32, -0.21)
      put(2, TIPS, 0.1, 0.05, s => { ball(s, [0.24, 0.15, 0.19], [0, 0.66, 0.02], fur(olive), 2); ball(s, [0.21, 0.07, 0.165], [0, 0.60, 0.05], fur(sand)); for (const k of [-1, 1]) { ball(s, 0.066, [k * 0.125, 0.78, 0.04], fur(olive)); ball(s, [0.07, 0.06, 0.05], [k * 0.17, 0.62, 0.13], fur(hex('#e8a080')), -1) } })
      put(2, TIPS, 0.3, 0.1, s => { for (const k of [-1, 1]) ball(s, 0.048, [k * 0.13, 0.79, 0.07], hex('#ffd070'), -1) }); eyes([0, 0.795, 0.112], 0.132, 0.023); glint([0, 0.795, 0.106], 0.132, 0.008); hat([0, 0.79, -0.03], 0.06, hex('#a8202e'))
      for (const k of [1, -1]) put(0, TIPS, 0.05, 0.05, s => { limb(s, [[k * 0.19, 0.42, 0.02], [k * 0.24, 0.42, 0.18], [k * 0.03, 0.52, 0.34]], 0.045, fur(olive)) })
      put(0, TIPS, 1, 0.12, s => { limb(s, [[0, 0.58, 0.20], [0, 0.55, 0.60]], 0.017, BRASS); s.within({ at: [0, 0.50, 0.40], yaw: Math.PI / 2 }, () => { s.within({ pitch: Math.PI / 2 }, () => { s.torus(0.055, 0.014, [0, 0, 0], BRASS, 14, 5) }) }); for (let n = 0; n < 3; n++) s.cylinder(0.012, 0.012, 0.09, [0, 0.60, 0.34 + n * 0.045], BRASS, 6); s.within({ at: [0, 0.545, 0.60], pitch: Math.PI / 2 + 0.07 }, () => { s.lathe([[0.018, 0], [0.035, 0.09], [0.11, 0.16]], [0, 0, 0], BRASS, 16); s.lathe([[0.106, 0.158], [0.02, 0.05]], [0, 0, 0], hex('#8a4a1a'), 16) }) })
    }
  })
  return c.shape
}
/** Where a toy's joints are, for the shader: four of them for each, one after another. */
export const pivots = (): number[] => ORCHESTRA.flatMap(({ id }) => PIVOTS[id].flat())

// ----- light and flowers -----
/** Bulbs to a string. */
export const BULBS = 13
/** The strings of bulbs, the masts that hold them, and the crystals of the chandelier. own.x: the note that lights it, or -1; own.y: 1 for a crystal; own.z: a phase. */
export function festoons(): Shape {
  const c = new Cut(), any = seeded(41)
  for (const f of FESTOONS) {
    c.add(DULL, 0.1, s => { s.tube(Array.from({ length: 7 }, (_, i) => alongString(f, i / 6)), 0.018, OLD, 3) }, true)
    for (let i = 0; i < BULBS; i++) { const [x, y, z] = alongString(f, (i + 0.7) / (BULBS + 0.4)); c.add([f.note, 0, i / BULBS, 0], 1, s => { s.ball([0.095, 0.13, 0.095], [x, y - 0.15, z], CREAM, 4, 6) }, true) }
  }
  for (const [x, top, z] of MASTS) {
    c.add(GILDED, 0, s => { s.lathe([[0.2, -0.3], [0.2, 0.05], [0.10, 0.16], [0.065, 0.3], [0.05, top], [0, top]], [x, 0, z], GILT, 8); for (const y of [2.6, 5.2]) s.torus(0.10, 0.03, [x, y, z], PALE, 10, 4); s.ball(0.17, [x, top + 0.14, z], PALE, 6, 9) })
    // A long pennant in the colours of the house.
    c.add(DULL, 0.05, s => { const out = Math.hypot(x, z), side: Vec3 = [z / out, 0, -x / out]; s.sheet([-1, 0, 1], [0, 0.3, 0.6, 1], (u, v) => [x + side[0] * u * 0.34 * (1 - 0.1 * v) - x / out * 0.12, top - 0.5 - v * 2.5 + (u === 0 && v === 1 ? 0.35 : 0), z + side[2] * u * 0.34 * (1 - 0.1 * v) - z / out * 0.12], p => Math.abs((top - p[1]) % 0.9) < 0.12 ? GILT : times(VELVET as Vec3, 0.9), { out: () => [-x, 0, -z] }) }, true)
  }
  // Three rings of cut glass under the chandelier.
  for (const [r, y, many] of [[5.55, -0.24, 40], [3.0, -0.5, 24], [1.0, -0.85, 12]] as const) for (let i = 0; i < many; i++) {
    const a = i / many * TAU, at: Vec3 = [ORRERY[0] + Math.sin(a) * r, ORRERY[1] + y - 0.05 * (i % 3), ORRERY[2] + Math.cos(a) * r], long = 0.13 + 0.06 * (i % 3)
    c.add([-1, 1, any(), 0.6], 0.5, s => { s.lathe([[0, -long], [0.036, -long * 0.25], [0, long * 0.6]], at, mix(hex('#cfe0ff'), hex('#ffd8f0'), any()), 4) }, true)
  }
  return c.shape
}
/** Where a light has a halo round it: the bulbs, the lamps on the rail and the footlights. Four corners to each. own.xy: which corner; own.z: its note, or -1; own.w: how large, and above 10 for a footlight. */
export function halos(): Shape {
  const s: Shape = { positions: [], normals: [], colors: [], own: [], indices: [] }, one = ([x, y, z]: Vec3, note: number, size: number) => { const first = s.positions.length / 3; for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) { s.positions.push(x, y, z); s.own.push(u, v, note, size) } s.indices.push(first, first + 1, first + 2, first, first + 2, first + 3) }
  for (const f of FESTOONS) for (let i = 0; i < BULBS; i++) { const [x, y, z] = alongString(f, (i + 0.7) / (BULBS + 0.4)); one([x, y - 0.15, z], f.note, 0.55) }
  for (const { note, at: [x, y, z] } of FOOTLIGHTS) one([x, y + 0.05, z - 0.12], note, 11.15)
  for (const [x, top, z] of MASTS) one([x, top + 0.14, z], -1, 0.8)
  return s
}
/** One rose about its own middle, its face up. own.x: how far out a petal is, 0 the heart to 1; own.y: 1 for a leaf. */
export function rose(): Shape {
  const c = new Cut(), petal = (r: number, high: number, turn: number, k: number) => c.add([k, 0, 0, 0.05], 0.12, s => {
    s.sheet([0, 0.55, 1], [-1, 0, 1], (u, v) => { const a = turn + v * 0.62 * (1 - 0.35 * u * u), far = r * (0.16 + 0.84 * u); return [Math.sin(a) * far, high * u * u - 0.05 * (1 - Math.abs(v)) * u, Math.cos(a) * far] }, p => times([1, 1, 1], 0.55 + 0.5 * Math.hypot(p[0], p[2]) / r), { out: () => [0, 1, 0] })
  })
  for (let i = 0; i < 5; i++) petal(1, 0.18, i / 5 * TAU, 1); for (let i = 0; i < 4; i++) petal(0.72, 0.42, i / 4 * TAU + 0.5, 0.6)
  c.add([0, 0, 0, 0.05], 0.12, s => { s.lathe([[0.30, 0.02], [0.34, 0.34], [0.16, 0.56], [0, 0.5]], [0, 0, 0], p => times([1, 1, 1], 0.55 + 0.7 * p[1]), 6) }, true)
  return c.shape
}
/** A sprig of six leaves, its foot at the bottom. own.x: how far out. */
export function sprig(): Shape {
  const c = new Cut(), any = seeded(5)
  for (let i = 0; i < 6; i++) { const a = i * 2.4, up = 0.15 + i * 0.13, long = 0.42 + 0.16 * any(); c.add([0.5, 1, 0, 0.12], 0.05, s => { s.sheet([0, 0.5, 1], [-1, 1], (u, v) => [Math.sin(a) * u * long + Math.cos(a) * v * 0.13 * Math.sin(Math.min(1, u * 1.1 + 0.08) * Math.PI), up + 0.24 * u - 0.12 * u * u, Math.cos(a) * u * long - Math.sin(a) * v * 0.13 * Math.sin(Math.min(1, u * 1.1 + 0.08) * Math.PI)], [1, 1, 1], { out: () => [0, 1, 0] }) }) }
  return c.shape
}
export type Planted = { at: Vec3; up: Vec3; turn: number; size: number; tone: Rgb; note: number }
/** Roses and leaves: along the rail, up the masts and the legs of the arch, along the lip of the stage and on the trees. Nearest to the seats first. */
export function garden(): { roses: Planted[]; leaves: Planted[] } {
  const any = seeded(1911), roses: Planted[] = [], leaves: Planted[] = [], reds = ['#d8203e', '#ff5a7a', '#ffb0a0', '#ffe0c0', '#ff8a4a', '#c83a8a'].map(hex)
  const put = (list: Planted[], at: Vec3, up: Vec3, size: number, note: number, tone: Rgb) => { const long = Math.hypot(...up); list.push({ at, up: up.map(v => v / long) as Vec3, turn: any() * TAU, size, note, tone }) }
  const green = () => mix(LEAF, hex('#7aa84a'), any()), red = () => reds[Math.floor(any() * reds.length)]!
  // The rail, but not where the doors are, nor the stage.
  for (let i = 0; i < 118; i++) {
    const a = 0.20 + (TAU - 0.40) * i / 117, x = -Math.sin(a) * (DECK.radius - 0.14), z = -Math.cos(a) * (DECK.radius - 0.14); if (z > 8.2 && Math.abs(x) < STAGE.half) continue
    const sag = 0.10 * Math.abs(Math.sin(i * 0.53)), inward: Vec3 = [-x / 12, 0.75, -z / 12], jitter = () => (any() - 0.5) * 0.12
    for (let k = 0; k < 2; k++) put(leaves, [x + jitter(), 0.90 - sag + jitter(), z + jitter()], [inward[0] + jitter() * 8, 0.35 + any(), inward[2] + jitter() * 8], 0.30 + 0.12 * any(), 0, green())
    if (i % 2) put(roses, [x * 0.985, 1.0 - sag, z * 0.985], inward, 0.13 + 0.05 * any(), i % 12, red())
  }
  // Round the masts, up as far as the first ring; and the legs of the arch.
  for (const [m, [x, , z]] of MASTS.entries()) for (let i = 0; i < 16; i++) { const a = i * 0.9 + m, y = 0.3 + i * 0.17, out: Vec3 = [Math.sin(a), 0.4, Math.cos(a)]; put(leaves, [x + out[0] * 0.09, y, z + out[2] * 0.09], out, 0.28, 0, green()); if (i % 3 === 0) put(roses, [x + out[0] * 0.16, y, z + out[2] * 0.16], out, 0.12 + 0.04 * any(), (i + m * 5) % 12, red()) }
  for (const side of [-1, 1]) for (let i = 0; i < 24; i++) { const y = 0.7 + i * 0.36, x = side * (ARCH.half - 0.9 + 0.5 * Math.sin(i * 0.7)), z = ARCH.z - 0.72; put(leaves, [x, y, z], [0.5 * Math.sin(i * 2.1), 0.3, -1], 0.62, 0, green()); if (i % 2) put(roses, [x + 0.2 * Math.sin(i * 3), y, z - 0.12], [0.3 * Math.sin(i * 2.1), 0.35, -1], 0.30 + 0.10 * any(), (i * 5 + (side > 0 ? 3 : 0)) % 12, red()) }
  // The trees: a ball of leaves, with roses all over it.
  TREES.forEach(({ at: [x, , z], size }, t) => { for (let i = 0; i < 26; i++) { const y = 1 - 2 * (i + 0.5) / 26, r = Math.sqrt(1 - y * y), a = i * 2.4 + t, out: Vec3 = [Math.sin(a) * r, y, Math.cos(a) * r], on = (k: number): Vec3 => [x + out[0] * k * size, (1.35 + out[1] * k) * size, z + out[2] * k * size]; put(leaves, on(0.32), out, 0.36 * size, 0, green()); if (i % 3 === t % 3) put(roses, on(0.47), out, 0.135 * size, (i + t) % 12, reds[t % reds.length]!) } })
  const near = (p: Planted, q: Planted) => Math.hypot(p.at[0], p.at[2] + 2) - Math.hypot(q.at[0], q.at[2] + 2)
  return { roses: roses.sort(near), leaves: leaves.sort(near) }
}

// ----- furniture of the stage -----
/** The desk, its brass and its dials, the cannons, and the pots of the trees. own as in shapes.house: -1 for what only stands there. */
export function props(): Shape {
  const c = new Cut(), { at: [x, , z], yaw, width, deep, high } = DESK, place = { at: [x, 0, z] as Vec3, yaw }
  c.add(POLISHED, 0, s => { s.within(place, () => { s.box([width, high - 0.16, deep], [0, (high - 0.16) / 2 + 0.08, 0.02], wood(WALNUT), { round: 0.05, steps: 3 }); s.within({ at: [0, high - 0.03, 0], pitch: -0.10 }, () => { s.box([width + 0.08, 0.05, deep + 0.10], [0, 0, 0], wood(hex('#7a4422')), { round: 0.02 }) }); s.box([width, 0.38, 0.09], [0, high + 0.46, deep / 2 - 0.03], wood(WALNUT), { round: 0.04 }); for (const k of [-1, 1]) s.box([0.08, 0.32, 0.06], [k * 0.7, high + 0.14, deep / 2 - 0.03], WALNUT) }) })
  c.add(GILDED, 0, s => { s.within(place, () => {
    for (const y of [0.10, high - 0.10]) s.box([width + 0.03, 0.03, deep + 0.03], [0, y, 0.02], GILT, { round: 0.01 }); for (let i = 0; i < 5; i++) s.box([0.09, 0.03, 0.30], [(i - 2) * 0.3, high + 0.005, -0.03], BRASS, { round: 0.01 })
    for (const k of [-1, 1]) { s.ball(0.055, [k * (width / 2 - 0.05), high + 0.69, deep / 2 - 0.03], PALE, 5, 8); s.lathe([[0.05, 0], [0.03, 0.08]], [k * (width / 2 - 0.10), 0, -deep / 2 + 0.06], OLD, 7) }
  }) })
  // The cannons, each with its mouth over the hall.
  CANNONS.forEach(([cx, cy, cz], i) => { const lean = { at: [cx, cy, cz] as Vec3, yaw: Math.PI + (i ? 0.35 : -0.35), pitch: 0.55 }; c.add(GILDED, 0, s => { s.within(lean, () => { s.lathe([[0, -0.42], [0.17, -0.38], [0.20, -0.2], [0.15, 0.25], [0.19, 0.34], [0.13, 0.36], [0.12, 0.1]], [0, 0, 0], BRASS, 14); for (const y of [-0.2, 0.05]) s.torus(0.19 - y * 0.1, 0.018, [0, y, 0], PALE, 14, 4) }) }); c.add(POLISHED, 0, s => { for (const k of [-1, 1]) s.within({ at: [cx + k * 0.24, cy - 0.22, cz], roll: Math.PI / 2 }, () => { s.cylinder(0.24, 0.24, 0.05, [0, 0, 0], p => Math.floor((Math.atan2(p[0], p[2]) + 9) * 3.8) % 2 ? VELVET : GILT, 14) }) }) })
  TREES.forEach(({ at, size }) => { c.add(GILDED, 0, s => { s.within({ at, scale: size }, () => { s.lathe([[0.16, 0], [0.27, 0.36], [0.31, 0.40], [0.29, 0.44], [0.24, 0.40]], [0, 0, 0], p => Math.floor((Math.atan2(p[0], p[2]) + 9) * 2.6) % 2 ? GILT : OLD, 14) }) }); c.add(DULL, 0, s => { s.within({ at, scale: size }, () => { s.disc(0.25, [0, 0.40, 0], hex('#3a2418'), { segments: 10 }); s.tube([[0, 0.38, 0], [0.02, 0.7, 0], [0, 1.1, 0]], 0.035, wood(OLD, 1), 6); s.ball(0.36, [0, 1.35, 0], (p, n) => times(LEAF as Vec3, 0.45 + 0.3 * n[1] + 0.3 * noise([p[0] * 9, p[1] * 9, p[2] * 9], 3)), 8, 12, { bump: d => 0.16 * noise([d[0] * 4 + 3, d[1] * 4, d[2] * 4], 6) }) }) }) })
  return c.shape
}
/** The five levers. own.x: which, and it tips about own.y (up), own.z (away); its yaw is the desk's. The shader has the place of each. */
export function levers(): Shape {
  const c = new Cut(), knobs = ['#dff0ff', '#ff5a7a', '#ffc040', '#8a7aff', '#ff3a2a'].map(hex)
  LEVERS.forEach((_, i) => { c.add([i, 0, 0, 1], 0, s => { s.tube([[0, 0, 0], [0, 0.30, 0]], 0.016, BRASS, 7) }); c.add([i, 0, 0, 0.6], 0.45, s => { s.ball(0.052, [0, 0.33, 0], knobs[i]!, 7, 10) }) })
  return c.shape
}
export const leverPlaces = (): number[] => LEVERS.flatMap((_, i) => [...leverAt(i), DESK.yaw])

// ----- round about -----
/** Houses cut from paper on the clouds behind the hall. own.x: -1, or a window's octave, 0 to 5; own.y: how high in its house, 0 to 1; own.z: a number of its own. */
export function town(): Shape {
  const c = new Cut(), any = seeded(1899), papers = ['#6a4a9a', '#8a5aa0', '#a8688e', '#5a4a8e', '#c07a8a', '#7a5aa8'].map(hex), roofs = ['#d8505a', '#e88a4a', '#3a5a8a', '#8a2f5a', '#d8a040'].map(hex), many = 46
  for (let row = 0; row < 2; row++) for (let i = 0; i < many / 2; i++) {
    const u = (i + 0.5 * row + 0.5 * any()) / (many / 2), a = TOWN.from + (TOWN.to - TOWN.from) * u, far = TOWN.near + row * 7 + any() * 3, x = Math.sin(a) * far, z = Math.cos(a) * far
    // Lower where the rail seat looks out, and highest behind the doors.
    const middle = 1 - Math.abs(u * 2 - 1), wide = 2.0 + 1.6 * any(), high = 6.5 + 5 * any() * (0.4 + middle) + row * 3.5, paper = papers[Math.floor(any() * papers.length)]!, roof = roofs[Math.floor(any() * roofs.length)]!, place = { at: [x, TOWN.foot, z] as Vec3, yaw: a + Math.PI + (any() - 0.5) * 0.5 }, kind = Math.floor(any() * 4), octave = Math.min(5, Math.floor(u * 6))
    c.add([-1, 0, 0, 0], 0.10, s => { s.within(place, () => {
      s.box([wide, high, wide * 0.8], [0, high / 2, 0], p => mix(paper, INK, 0.45 * smooth(high * 0.7, 0, p[1])))
      if (kind === 0) s.lathe([[wide * 0.78, 0], [0, wide * 1.7]], [0, high, 0], roof, 4); else if (kind === 1) s.lathe([[wide * 0.62, 0], [wide * 0.70, wide * 0.30], [wide * 0.36, wide * 0.75], [0.05, wide * 1.35], [0, wide * 1.7]], [0, high, 0], roof, 10); else if (kind === 2) { s.lathe([[wide * 0.72, 0], [wide * 0.60, wide * 0.4], [0, wide * 0.52]], [0, high, 0], roof, 4); s.lathe([[wide * 0.2, 0], [wide * 0.2, wide * 0.5], [0, wide * 1.1]], [0, high + wide * 0.45, 0], GILT, 6) } else s.lathe([[wide * 0.60, 0], [0, wide * 2.4]], [0, high, 0], roof, 8)
      s.box([wide * 1.08, 0.14, wide * 0.86], [0, high, 0], PALE)
    }) }, true)
    const floors = Math.max(3, Math.floor(high / 1.25)), across = wide > 2.7 ? 3 : 2
    for (let f = 1; f < floors; f++) for (let k = 0; k < across; k++) { if (any() < 0.12) continue; const wx = (k - (across - 1) / 2) * wide / across, wy = f * high / floors, arch = any() < 0.4; c.add([octave, f / floors, any(), 0], 1, s => { s.within(place, () => { s.sheet([-1, 0, 1], [0, 1], (u, v) => [wx + u * wide * 0.10, wy + v * 0.62 + (arch && v ? 0.16 * (1 - u * u) : 0), wide * 0.4 + 0.12], CREAM, { flat: [0, 0, 1] }) }) }) }
  }
  return c.shape
}
/** A balloon with its basket, about the middle of the basket's floor. own.x: 0 the bag, 1 the basket, 2 the flame; own.y: how far round, in gores. */
export function airship(): Shape {
  const c = new Cut(), bag: [number, number][] = [[0.34, 1.25], [0.95, 1.95], [1.45, 2.8], [1.62, 3.6], [1.45, 4.35], [0.95, 4.95], [0.35, 5.22], [0, 5.25]], gores = 16
  for (let g = 0; g < gores; g++) c.add([0, g, 0, 0.15], 0.16, s => { s.sheet(Array.from({ length: bag.length }, (_, i) => i), [0, 1], (u, v) => { const [r, y] = bag[Math.max(0, Math.min(bag.length - 1, Math.round(u)))]!, a = (g + v) / gores * TAU; return [Math.sin(a) * r, y, Math.cos(a) * r] }, [1, 1, 1], { out: p => [p[0], (p[1] - 3.4) * 0.6, p[2]] }) })
  c.add([1, 0, 0, 0.3], 0.05, s => { s.lathe([[0, 0], [0.30, 0], [0.36, 0.44], [0.32, 0.44], [0.27, 0.05]], [0, 0, 0], p => mix(hex('#b8783a'), hex('#6a3a1a'), Math.floor(p[1] * 14 + Math.atan2(p[0], p[2]) * 3) % 2 ? 1 : 0), 10); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; s.tube([[Math.sin(a) * 0.33, 0.44, Math.cos(a) * 0.33], [Math.sin(a) * 0.36, 1.3, Math.cos(a) * 0.36]], 0.012, OLD, 3) } s.torus(0.35, 0.03, [0, 0.45, 0], GILT, 12, 4) })
  c.add([2, 0, 0, 0], 1, s => { s.lathe([[0.02, 0.75], [0.10, 0.9], [0.05, 1.12], [0, 1.3]], [0, 0, 0], hex('#ffd27a'), 7) })
  return c.shape
}
/** What the bags are striped with, by twos. */
export const AIRSHIP_LOOKS: readonly (readonly [Rgb, Rgb])[] = [['#d8304a', '#ffe9c4'], ['#2f7f9a', '#ffd070'], ['#8a4ab0', '#ffb0c0'], ['#e8883a', '#fff0d0'], ['#3a5ab0', '#ff8a7a']].map(([a, b]) => [hex(a!), hex(b!)] as const)
/** Folded of paper, nose to the north, seven metres and a half long. own.x: how far along, 0 the nose to 1 the tail; own.y: the note of a lamp, or -1; own.z: 1 for a fin, 2 for the tail. */
export function whale(): Shape {
  const c = new Cut(), long = 7.5, back = hex('#3f5fa8'), belly = hex('#ffe4c8'), us = Array.from({ length: 19 }, (_, i) => i / 18), girth = (u: number) => 1.18 * Math.sin(Math.min(1, u * 1.9 + 0.10) * Math.PI / 2) * (1 - smooth(0.30, 1.0, u) * 0.90), rise = (u: number) => 0.55 * smooth(0.55, 1, u)
  const patch = ['#6a8ad0', '#c85a7a', '#e8a050', '#4a9a9a'].map(hex), skin: Paint = p => { const under = smooth(-0.15, -0.35, p[1] - rise(0.5 - p[2] / long)); return mix(noise([p[0] * 1.6, p[1] * 1.6, p[2] * 1.1], 12) > 0.60 ? patch[Math.floor(noise([p[0], p[1], p[2] * 0.6], 5) * 3.99)]! : back, Math.sin(p[0] * 26) > 0.4 && under > 0.5 ? hex('#e0a898') : belly, under) }
  // Folds run along him, so that he is a paper whale and no other.
  for (let i = 0; i + 1 < us.length; i++) { const u = us[i]!, w = us[i + 1]!; c.add([(u + w) / 2, -1, 0, 0.10], 0.22, s => { s.sheet([u, w], Array.from({ length: 13 }, (_, k) => k / 12), (t, v) => { const a = v * TAU, r = girth(t) * (Math.round(v * 12) % 2 ? 0.94 : 1.03); return [Math.sin(a) * r * 1.02, rise(t) + Math.cos(a) * r * 0.80, (0.5 - t) * long] }, skin, { out: p => [p[0], p[1] - rise(0.5 - p[2] / long), 0] }) }) }
  for (const k of [-1, 1]) {
    c.add([0.36, -1, 1, 0.10], 0.22, s => { for (const face of [-1, 1]) s.sheet([0, 0.35, 0.7, 1], [0, 1], (u, v) => [k * (0.95 + u * 2.1), -0.35 - u * 0.35, 1.5 - u * 0.95 - v * (0.95 - 0.7 * u)], back, { out: () => [0, face, 0] }) })
    c.add([1, -1, 2, 0.10], 0.22, s => { for (const face of [-1, 1]) s.sheet([0, 0.5, 1], [0, 1], (u, v) => [k * (0.05 + u * 1.65), 0.56, -3.55 - u * 0.75 - v * (0.75 - 0.5 * u)], patch[0]!, { out: () => [0, face, 0] }) })
    c.add([0.12, -1, 0, 0.9], 0.1, s => { s.ball(0.085, [k * 0.92, 0.10, 2.72], INK, 5, 8) }); c.add([0.12, -1, 0, 0], 1, s => { s.ball(0.028, [k * 0.985, 0.14, 2.76], CREAM, 3, 5) })
  }
  // Six lamps to a side, a note each.
  for (let i = 0; i < 12; i++) { const u = 0.18 + Math.floor(i / 2) * 0.115, k = i % 2 ? 1 : -1; c.add([u, i, 0, 0], 1, s => { s.ball(0.125, [k * girth(u) * 1.0, rise(u) + 0.16, (0.5 - u) * long], CREAM, 5, 7) }) }
  // He wears a small hat.
  c.add([0.14, -1, 0, 0.3], 0.2, s => { s.within({ at: [0.1, 0.80, 2.5], roll: -0.16 }, () => { s.lathe([[0.42, 0], [0.42, 0.03], [0.26, 0.05], [0.28, 0.46], [0, 0.46]], [0, 0, 0], hex('#8f1431'), 14); s.lathe([[0.275, 0.06], [0.275, 0.14]], [0, 0, 0], GILT, 14) }) })
  return c.shape
}
/** Two of the audience in each box: an owl and a cat, in paper. The boxes' own numbers: own.x the box, own.y 3, own.z which of the two. */
function guest(c: Cut, box: number, which: number, place: { at: Vec3; yaw: number; scale: number }) {
  const own: Own = [box, 3, which, 0.05], k = which ? 0.48 : -0.48, coat = hex(['#8a5a3a', '#5a5a7a', '#c88a4a', '#7a4a6a', '#4a6a7a', '#a86a5a'][(box * 2 + which) % 6]!), pale = mix(coat, CREAM, 0.7)
  c.add(own, 0.16, s => { s.within(place, () => {
    s.ball([0.27, 0.36, 0.2], [k, 1.02, 0.42], coat, 6, 9); s.ball(0.225, [k, 1.45, 0.45], coat, 7, 10); s.ball([0.15, 0.13, 0.06], [k, 1.42, 0.63], pale, 4, 8)
    for (const e of [-1, 1]) { s.lathe([[0.075, 0], [0, 0.19]], [k + e * 0.13, 1.58, 0.44], coat, 5); s.ball(which ? 0.03 : 0.055, [k + e * 0.075, 1.49, 0.66], which ? hex('#7affa0') : hex('#ffe08a'), 4, 6); s.ball(0.022, [k + e * 0.075, 1.49, 0.70], INK, 3, 5); s.ball([0.07, 0.06, 0.07], [k + e * 0.17, 1.04, 0.62], pale, 4, 6) }
    s.box([0.26, 0.05, 0.02], [k, 1.20, 0.62], which ? hex('#c8202e') : GILT)
  }) }, true)
}
export function guests(): Shape { const c = new Cut(); BOXES.forEach(({ at, yaw, size }, i) => { for (const which of [0, 1]) guest(c, i, which, { at, yaw, scale: size }) }); return c.shape }
/** What to bump into, as shapes.walls has it: the middle, how wide, high and deep, and which way round. */
export const walls = (): (readonly [number, number, number, number, number, number, number])[] => [
  ...ORCHESTRA.map(({ at: [x, , z] }) => [x, 0.55, z, 0.75, 1.1, 0.75, 0] as const), ...TREES.map(({ at: [x, , z], size }) => [x, 0.7 * size, z, 0.6 * size, 1.4 * size, 0.6 * size, 0] as const),
  [DESK.at[0], 0.6, DESK.at[2], DESK.width, 1.2, DESK.deep, DESK.yaw],
]
/** Where the doors' runner lies: from the doors to the sofa. */
export const RUNNER = { half: 1.0, from: DOORS.at[2], to: -5.35 }
