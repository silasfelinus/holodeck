// The field round the haystack, as lists of simple solids like everything else in
// Finders Keepers. All of it stands beyond the player's own floor, so nothing here
// can be walked into; what moves is made apart, one mesh each.
import type { Shape, Vec3 } from '../../../packages/finders-keepers/contract.ts'

type More = Partial<Shape>
const box = (at: Vec3, size: Vec3, color: string, more: More = {}): Shape => ({ form: 'box', at, size, color, ...more })
const ball = (at: Vec3, size: Vec3, color: string, more: More = {}): Shape => ({ form: 'ball', at, size, color, ...more })
const tube = (at: Vec3, size: Vec3, color: string, more: More = {}): Shape => ({ form: 'tube', at, size, color, ...more })
const ring = (at: Vec3, size: Vec3, color: string, more: More = {}): Shape => ({ form: 'ring', at, size, color, ...more })
const INK = '#1c1026', CREAM = '#fff1cf', WOOD = '#a5673a', DARK = '#6d4030', RED = '#d8402f', HAY = '#f0bd45', GREEN = '#7fae45', LEAF = '#4f8f4a'
/** The same every time: a small wander for things set out by hand. */
const wander = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s) }
const at = (bearing: number, far: number, y = 0): Vec3 => [Math.sin(bearing * Math.PI / 180) * far, y, Math.cos(bearing * Math.PI / 180) * far]
/** Big cartoon eyes at a spot, looking along z. */
export const looks = (spot: Vec3, gap: number, size: number, look: [number, number] = [0, 0], lid?: string): Shape[] => [-1, 1].flatMap(k => [
  ball([spot[0] + k * gap, spot[1], spot[2]], [size, size * 1.3, size * 0.6], '#fff8e6', { sides: 10 }), ball([spot[0] + k * gap + look[0] * size * 0.22, spot[1] + look[1] * size * 0.25, spot[2] + size * 0.22], [size * 0.4, size * 0.55, size * 0.3], INK, { sides: 8, bare: true }),
  ...(lid ? [ball([spot[0] + k * gap, spot[1] + size * 0.3, spot[2] + size * 0.02], [size * 1.08, size * 0.85, size * 0.66], lid, { sides: 10, turn: [0, 0, k * -10] })] : []),
])

/** What stands still. Nothing nearer than `clear` metres. */
export function farm(clear: number): Shape[] {
  const out: Shape[] = [], F = Math.max(3.1, clear + 1.5)
  // Grass, the yard, and furrows out to the hills.
  out.push(tube([0, -0.06, 0], [150, 0.1, 150], '#9dbb55', { sides: 40, bare: true }), tube([0, -0.055, 0], [F * 2 + 1.1, 0.1, F * 2 + 1.1], '#d99a62', { sides: 26, bare: true }))
  for (let i = 0; i < 40; i++) { const b = i * 9 + (i % 3) * 2, d = 9 + (i * 7 % 11) * 2.4, [x, , z] = at(b, d); out.push(tube([x, 0.0, z], [0.9 + (i % 4) * 0.5, 0.03, 0.7], i % 2 ? '#86a94a' : '#b4c961', { sides: 9, bare: true }), ...[0, 1, 2].map(k => tube([x + k * 0.13 - 0.13, 0.16, z], [0.09, 0.34, 0.004], i % 2 ? '#6f9c4a' : '#86a94a', { turn: [0, i * 40, (k - 1) * 22], sides: 4 }))) }
  // The Department's idea of a field: rows, running out to hills.
  for (const [b, d, w, h, c] of [[-70, 62, 70, 16, '#6f9c4a'], [-28, 74, 80, 21, '#8bb253'], [14, 66, 64, 15, '#6f9c4a'], [52, 72, 84, 23, '#a3bd5c'], [98, 60, 60, 14, '#7fa94e'], [140, 74, 84, 20, '#6f9c4a'], [186, 64, 74, 15, '#93b655'], [232, 72, 80, 19, '#7fa94e']] as const) { const [x, , z] = at(b, d); out.push(ball([x, -2, z], [w, h, w * 0.7], c, { sides: 18, turn: [0, b, 0] })) }
  // The fence, which was put up by somebody in a hurry.
  const posts = 26
  for (let i = 0; i < posts; i++) {
    const a = i / posts * 360, [x, , z] = at(a, F), tip = (wander(i) - 0.5) * 16
    out.push(tube([x, 0.5, z], [0.13, 1.05 + wander(i + 40) * 0.22, 0.1], i % 3 ? WOOD : DARK, { turn: [tip * 0.5, a, tip], sides: 7 }))
    if (i === 6 || i === 17) continue
    const m = a + 180 / posts, [mx, , mz] = at(m, F * Math.cos(Math.PI / posts)), wide = 2 * F * Math.sin(Math.PI / posts)
    for (const y of [0.42, 0.78]) out.push(box([mx, y, mz], [wide * 1.06, 0.1, 0.045], (i + (y > 0.5 ? 1 : 0)) % 2 ? '#b97a48' : WOOD, { turn: [0, m, (wander(i * 3 + y) - 0.5) * 9] }))
  }
  // Barn, with a face it did not ask for.
  const [bx, , bz] = at(-37, 17)
  const barn = (s: Shape): Shape => { const c = Math.cos(143 * Math.PI / 180), n = Math.sin(143 * Math.PI / 180), [x, y, z] = s.at; return { ...s, at: [bx + x * c + z * n, y, bz - x * n + z * c], turn: [s.turn?.[0] ?? 0, (s.turn?.[1] ?? 0) + 143, s.turn?.[2] ?? 0] } }
  out.push(...[
    box([0, 2.2, 0], [7, 4.4, 8], RED), box([0, 5.6, 0], [4.9, 4.9, 7.9], RED, { turn: [0, 0, 45] }), box([-2.15, 6.25, 0], [6.1, 0.3, 8.7], '#5b3b56', { turn: [0, 0, 45] }), box([2.15, 6.25, 0], [6.1, 0.3, 8.7], '#6b4763', { turn: [0, 0, -45] }),
    box([0, 1.55, 4.02], [3.1, 3.1, 0.12], CREAM), box([0, 1.5, 4.08], [2.7, 2.75, 0.12], DARK), box([0, 1.5, 4.16], [3.5, 0.22, 0.06], CREAM, { turn: [0, 0, 45] }), box([0, 1.5, 4.16], [3.5, 0.22, 0.06], CREAM, { turn: [0, 0, -45] }),
    ...looks([0, 5.4, 4.05], 0.95, 1.25, [0.5, -0.5], '#b83228'),
  ].map(barn))
  // Silo, windmill tower.
  const [sx, , sz] = at(-58, 18.5); out.push(tube([sx, 4, sz], [3.4, 8, 3.4], '#d9cfc4', { sides: 14 }), ball([sx, 8, sz], [3.5, 3, 3.5], '#5b8f9a', { sides: 14 }), ...[1.6, 3.6, 5.6].map(y => tube([sx, y, sz], [3.48, 0.16, 3.48], '#a89bb0', { sides: 14 })))
  const [wx, , wz] = MILL.foot; out.push(tube([wx, 3, wz], [2.9, 6, 1.7], CREAM, { sides: 10 }), tube([wx, 6.5, wz], [2.1, 1.3, 0.1], RED, { sides: 10 }), box([wx - 0.55, 1, wz - 1.35], [0.9, 1.9, 0.2], '#3f78b8', { turn: [-6, MILL.yaw, 0] }))
  // The scarecrow, off duty.
  const [cx, , cz] = at(37, F + 1.6), turn = (s: Shape): Shape => { const a = 217 * Math.PI / 180, c = Math.cos(a), n = Math.sin(a), [x, y, z] = s.at; return { ...s, at: [cx + x * c + z * n, y, cz - x * n + z * c], turn: [s.turn?.[0] ?? 0, (s.turn?.[1] ?? 0) + 217, s.turn?.[2] ?? 0] } }
  out.push(...[
    tube([0, 0.85, 0], [0.1, 1.7, 0.08], WOOD, { sides: 6 }), tube([0, 1.42, 0], [0.07, 1.7, 0.07], WOOD, { sides: 6, turn: [0, 0, 86] }), tube([0, 1.25, 0.02], [0.52, 0.66, 0.34], '#3f78b8', { sides: 9 }), ...[-1, 1].flatMap(k => [tube([k * 0.45, 1.42, 0], [0.19, 0.55, 0.23], '#c65a86', { turn: [0, 0, k * 82], sides: 8 }), ball([k * 0.79, 1.4 + k * 0.05, 0], [0.2, 0.17, 0.12], HAY, { sides: 6 })]),
    ball([0, 1.86, 0.02], [0.44, 0.48, 0.42], '#e7c08a', { sides: 12 }), ...looks([0, 1.9, 0.19], 0.085, 0.13, [-0.6, 0.2], '#d3a566'), box([0, 1.74, 0.215], [0.17, 0.022, 0.03], INK, { turn: [0, 0, 7], bare: true }), tube([0, 2.06, 0], [0.82, 0.05, 0.8], HAY, { sides: 12 }), tube([0, 2.22, 0], [0.4, 0.3, 0.3], HAY, { sides: 10 }), tube([0, 2.1, 0], [0.42, 0.06, 0.41], RED, { sides: 10 }),
  ].map(turn))
  // Corn that has heard things, along the back of the fence.
  for (let i = 0; i < 34; i++) { const b = 112 + i * 4.3 + wander(i) * 2, d = F + 1.1 + (i % 3) * 0.95 + wander(i + 9) * 0.4, [x, , z] = at(b, d), h = 1.5 + wander(i + 5) * 0.7; out.push(tube([x, h / 2, z], [0.09, h, 0.04], LEAF, { sides: 5 }), ...[0, 1, 2].map(k => tube([x + Math.sin(k * 2.1 + i) * 0.17, h * (0.35 + k * 0.2), z + Math.cos(k * 2.1 + i) * 0.17], [0.13, 0.62, 0.005], k % 2 ? GREEN : LEAF, { turn: [38, (k * 2.1 + i) * 180 / Math.PI, 0], sides: 4 })), ball([x + 0.07, h * 0.72, z], [0.13, 0.3, 0.13], '#ffd84f', { sides: 7 })) }
  // Bales, a trough, pumpkins with opinions, a bucket.
  for (const [b, d, y, s] of [[66, F + 1.7, 0.42, 1], [73, F + 2.2, 0.42, 1], [70, F + 2, 1.22, 0.95], [-72, F + 2.4, 0.42, 1.05]] as const) { const [x, , z] = at(b, d); out.push(tube([x, y, z], [0.84 * s, 1.05 * s, 0.84 * s], HAY, { turn: [90, b + 30, 0], sides: 12 }), ...[-0.25, 0.25].map(k => ring([x + Math.sin((b + 30) * Math.PI / 180) * k, y, z + Math.cos((b + 30) * Math.PI / 180) * k], [0.88 * s, 0.03, 1], RED, { turn: [90, b + 30, 0], sides: 12, bare: true }))) }
  for (const [b, d, s] of [[-18, F + 0.9, 0.42], [-24, F + 1.3, 0.6], [20, F + 1, 0.36], [-100, F + 0.9, 0.5]] as const) { const [x, , z] = at(b, d), back = b + 180, r = back * Math.PI / 180; out.push(ball([x, s * 0.4, z], [s, s * 0.8, s], '#f0802c', { sides: 11 }), tube([x, s * 0.85, z], [0.08, 0.14, 0.05], LEAF, { turn: [0, 0, 18], sides: 5 }), ...[-1, 1].map(k => ball([x + Math.sin(r + k * 0.42) * s * 0.47, s * 0.5, z + Math.cos(r + k * 0.42) * s * 0.47], [s * 0.2, s * 0.26, s * 0.12], '#fff8e6', { turn: [0, back + k * 24, 0], sides: 8 })), ...[-1, 1].map(k => ball([x + Math.sin(r + k * 0.38) * s * 0.52, s * 0.48, z + Math.cos(r + k * 0.38) * s * 0.52], [s * 0.08, s * 0.12, s * 0.06], INK, { sides: 6, bare: true }))) }
  // Trees like green hands.
  for (const [b, d, s] of [[-8, 26, 1.2], [3, 30, 1.5], [62, 27, 1.3], [84, 22, 1], [-84, 24, 1.2], [128, 30, 1.5], [170, 26, 1.1], [205, 29, 1.4], [246, 25, 1.2]] as const) { const [x, , z] = at(b, d); out.push(tube([x, 1.6 * s, z], [0.9 * s, 3.4 * s, 0.5 * s], DARK, { sides: 7 }), ...[[0, 4.6, 0, 3.4], [-1.3, 3.7, 0.3, 2.3], [1.35, 3.9, -0.2, 2.5], [0.3, 5.9, 0.1, 2.1]].map(([dx, y, dz, w], i) => ball([x + dx! * s, y! * s, z + dz! * s], [w! * s, w! * 0.86 * s, w! * s], i % 2 ? '#a8bf4a' : '#6f9f45', { sides: 9 }))) }
  return out
}
export const MILL = { foot: at(58, 19), hub: [at(58, 19)[0] - Math.sin(58 * Math.PI / 180) * 1.45, 5.7, at(58, 19)[2] - Math.cos(58 * Math.PI / 180) * 1.45] as Vec3, yaw: 58 }
/** About its hub, turning round z. */
export const millSails: Shape[] = [ball([0, 0, 0], [0.6, 0.6, 0.6], RED, { sides: 8 }), ...[0, 90, 180, 270].flatMap(a => { const r = a * Math.PI / 180, p = (x: number, y: number): Vec3 => [x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r), 0]; return [box(p(0, 1.9), [0.16, 3.7, 0.12], WOOD, { turn: [0, 0, a] }), box(p(0.42, 2.3), [0.72, 2.6, 0.05], CREAM, { turn: [0, 0, a] }), ...[1.4, 2.3, 3.2].map(y => box([p(0.42, y)[0], p(0.42, y)[1], -0.04], [0.74, 0.06, 0.05], WOOD, { turn: [0, 0, a], bare: true }))] })]

/** The cow. It comes nearer when nobody looks. Feet at 0, facing z. */
export const cowBody: Shape[] = [
  ball([0, 0.95, -0.1], [0.82, 0.8, 1.35], '#fff6e6', { sides: 13 }), ball([0.27, 1.12, -0.2], [0.42, 0.45, 0.6], '#3a2740', { sides: 9 }), ball([-0.3, 0.95, 0.12], [0.34, 0.4, 0.42], '#3a2740', { sides: 9 }), ball([-0.1, 1.23, -0.5], [0.46, 0.28, 0.4], '#3a2740', { sides: 9 }),
  ...[[-0.24, 0.32], [0.24, 0.32], [-0.24, -0.52], [0.24, -0.52]].flatMap(([x, z]) => [tube([x!, 0.32, z!], [0.17, 0.62, 0.2], '#fff6e6', { sides: 8 }), tube([x!, 0.05, z!], [0.2, 0.1, 0.18], INK, { sides: 8 })]), ball([0, 0.62, -0.42], [0.36, 0.26, 0.36], '#f29ab0', { sides: 9 }), tube([0, 0.85, -0.82], [0.02, 0.6, 0.05], '#fff6e6', { turn: [14, 0, 0], sides: 5 }), ball([0, 0.55, -0.9], [0.12, 0.2, 0.12], '#3a2740', { sides: 6 }),
  tube([0, 1.2, 0.5], [0.46, 0.5, 0.34], '#fff6e6', { turn: [48, 0, 0], sides: 9 }), ring([0, 1.13, 0.52], [0.52, 0.05, 1], RED, { turn: [-42, 0, 0], sides: 12 }), tube([0, 0.92, 0.7], [0.19, 0.2, 0.12], '#f2c230', { sides: 8 }),
]
export const cowHead: Shape[] = [
  ball([0, 0.06, 0.02], [0.44, 0.48, 0.46], '#fff6e6', { sides: 11 }), ball([0, -0.12, 0.23], [0.42, 0.29, 0.32], '#f29ab0', { sides: 11 }), ...[-1, 1].flatMap(k => [ball([k * 0.09, -0.08, 0.38], [0.07, 0.09, 0.05], INK, { sides: 6, bare: true }), ball([k * 0.31, 0.12, -0.04], [0.28, 0.13, 0.1], k > 0 ? '#3a2740' : '#fff6e6', { turn: [0, 0, k * -18], sides: 8 }), tube([k * 0.15, 0.32, -0.02], [0.09, 0.2, 0.01], CREAM, { turn: [0, 0, k * -22], sides: 7 })]), ball([0.12, 0.17, 0.1], [0.24, 0.26, 0.3], '#3a2740', { sides: 9 }), ...looks([0, 0.15, 0.21], 0.1, 0.17, [0, 0], '#e8d8c8'), box([0, -0.21, 0.36], [0.2, 0.018, 0.03], INK, { bare: true }),
]
/** Somebody else's vehicle, which has an appointment with a cow. */
export const saucer: Shape[] = [
  tube([0, 0, 0], [1.1, 0.35, 3.4], '#8f7fb0', { sides: 16 }), tube([0, 0.3, 0], [3.4, 0.28, 1.5], '#b7a6d2', { sides: 16 }), ball([0, 0.5, 0], [1.4, 1.2, 1.4], '#8fd8d0', { sides: 12 }), ...Array.from({ length: 8 }, (_, i) => ball(at(i * 45, 1.42, 0.1), [0.24, 0.2, 0.24], i % 2 ? '#ffe14f' : '#ff7a9a', { sides: 6 })), ball([0, 0.55, -0.1], [0.5, 0.66, 0.5], '#9fd05a', { sides: 9 }), ...looks([0, 0.68, 0.14], 0.11, 0.2, [0, -0.8]),
]
export const saucerBeam: Shape[] = [tube([0, -2.6, 0], [3.2, 5, 0.9], '#fff0a0', { sides: 16, bare: true })]

/** Beside the haystack: what the zones of the room call bales and a crate, drawn to the height the player needs. `at` is the middle of its flat top. */
export function flat(id: string, width: number, deep: number, high: number): Shape[] {
  if (id === 'crate') return [box([0, -high / 2, 0], [width, high, deep], '#b97a48'), ...[-1, 1].flatMap(k => [box([k * (width / 2 - 0.04), -high / 2, deep / 2 + 0.008], [0.07, high * 0.98, 0.02], DARK), box([0, -high / 2 + k * (high / 2 - 0.05), deep / 2 + 0.01], [width * 0.99, 0.06, 0.02], DARK)]), ball([0, -high * 0.5, deep / 2 + 0.016], [0.2, 0.2, 0.02], CREAM, { sides: 10 }), box([0, -high * 0.5, deep / 2 + 0.03], [0.03, 0.12, 0.012], RED, { bare: true, turn: [0, 0, 20] })]
  return [box([0, -high / 2, 0], [width, high, deep], HAY), ...[-0.28, 0.28].map(k => box([k * width, -high / 2, 0], [0.028, high * 1.015, deep * 1.02], RED, { bare: true })), ...Array.from({ length: 12 }, (_, i) => tube([(wander(i) - 0.5) * width * 0.9, -wander(i + 3) * high * 0.8 - 0.06, deep / 2], [0.007, 0.16, 0.003], i % 2 ? '#ffe9a0' : '#c98524', { turn: [40 + wander(i + 7) * 60, wander(i + 5) * 50 - 25, 0], sides: 3, bare: true }))]
}
/** Legs and frame for the clerk's board, round a sheet this large. */
export const easel = (width: number, height: number, foot: number): Shape[] => [
  box([0, 0, -0.026], [width + 0.07, height + 0.07, 0.035], WOOD), ...[-1, 1].map(k => tube([k * width * 0.4, -foot / 2, -0.06], [0.05, foot + height * 0.4, 0.045], DARK, { turn: [3, 0, k * 4], sides: 7 })), tube([0, height / 2 + 0.05, -0.02], [0.16, 0.05, 0.1], '#c9922e', { sides: 10 }), ball([0, height / 2 + 0.085, -0.02], [0.05, 0.05, 0.05], RED, { sides: 7 }),
]
