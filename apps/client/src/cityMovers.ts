// What moves through the streets of Slime City, as parts: the train is a worm, the
// cabs are hermit crabs, the blimp is somebody's bladder, the press is all eyes,
// and two buildings share a heart. Shapes only, so that a tool can draw them too.
import { AIRSHIP, EYE, HEART } from '../../../packages/superfamous/plan.ts'
import type { Part, Vec3 } from '../../../packages/superfamous/plan.ts'

const p = (shape: Part['shape'], at: Vec3, size: Vec3, color: string, look: Part['look'] = 'plain', more: Partial<Part> = {}): Part => ({ shape, at, size, color, look, seed: 5, ...more })
const sides = [-1, 1] as const
const INK = '#1d1226', BONE = '#f2e4c4', SLIME = '#a6dd18', GUM = '#e0607e', RUST = '#a5532e', BRASS = '#dba63a'
/** An eye that looks along z, its middle at `at`. */
const eye = ([x, y, z]: Vec3, size: number, color: string): Part[] => [
  p('ball', [x, y - size / 2, z], [size, size, size], BONE), p('ball', [x, y - size * 0.31, z + size * 0.3], [size * 0.62, size * 0.62, size * 0.46], color, 'glow'), p('ball', [x, y - size * 0.26, z + size * 0.5], [size * 0.2, size * 0.52, size * 0.12], INK),
]

/** One car of the worm. It has a mouth at each end, since nobody has found out which is the front. */
function worm(): Part[] {
  const parts: Part[] = [p('ball', [0, 0.15, 0], [2.7, 2.75, 9.4], '#c8628a', 'flesh')]
  for (const z of [-2.7, -1.35, 0, 1.35, 2.7]) { const k = Math.sqrt(1 - (z / 4.7) ** 2); parts.push(p('ring', [0, 1.52 - 0.13, z], [2.62 * k, 0.26, 0], '#8a3560', 'flesh', { tip: Math.PI / 2 })) }
  for (const s of sides) {
    // Windows, let into it by a surgeon who was paid by the pane.
    for (const z of [-2.02, -0.68, 0.68, 2.02]) { parts.push(p('box', [s * 1.28, 1.2, z], [0.16, 0.78, 0.98], BRASS, 'plate'), p('box', [s * 1.34, 1.28, z], [0.1, 0.62, 0.82], '#ffd060', 'glow')) }
    for (const z of [-2.4, -1.2, 0, 1.2, 2.4]) parts.push(p('cone', [s * 0.82, -0.25, z], [0.34, 0.75, 0.34], '#8a3560', 'plain', { top: 1.5, roll: s * 0.35 }))
    parts.push(p('drip', [s * 1.05, 0.72, 0], [5.4, 0.7, 0.25], SLIME, 'goo', { yaw: s * Math.PI / 2 }))
    // The mouth: a wet dark round, and teeth that point at what is next.
    parts.push(p('ball', [0, 0.7, s * 4.05], [1.7, 1.7, 1.1], '#3a0c26', 'flesh'), p('ring', [0, 1.36, s * 4.22], [1.75, 0.34, 0], GUM, 'flesh', { tip: Math.PI / 2 }))
    for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; parts.push(p('cone', [Math.sin(a) * 0.62, 1.55 + Math.cos(a) * 0.62 - 0.2, s * 4.5], [0.22, 0.42, 0.22], BONE, 'plain', { top: 0, roll: Math.PI - a })) }
  }
  parts.push(p('box', [0, 2.8, 0], [1.1, 0.16, 5.4], RUST, 'plate'))
  return parts
}
/** Yellow, as cabs are, with a meter running and somebody at home in it. */
function crab(): Part[] {
  const shell = '#f0b41e', parts: Part[] = [
    p('ball', [0, 0.2, 0.1], [1.9, 1.15, 3.9], shell, 'plate'), p('ball', [0, 0.75, -0.5], [1.55, 1.15, 2.1], shell), p('ring', [0, 1.3, -0.5], [1.3, 0.24, 0], '#c07a14', 'plain', { tip: 0.1 }), p('ring', [0, 1.62, -0.62], [0.85, 0.22, 0], '#c07a14', 'plain', { tip: 0.2 }),
    p('box', [0, 0.95, 0.52], [1.3, 0.42, 0.1], '#9ff0ff', 'glow', { tip: -0.5 }), p('box', [0, 1.98, -0.55], [0.8, 0.3, 0.3], '#fff2b0', 'glow'), p('box', [0, 0.16, 0], [1.2, 0.08, 3], SLIME, 'glow'),
  ]
  for (const s of sides) {
    parts.push(p('tube', [s * 0.42, 0.95, 1.35], [0.12, 0.72, 0.12], '#e07a2a', 'plain', { roll: -s * 0.25 }), ...eye([s * 0.52, 1.72, 1.38], 0.36, '#ff5a2a'))
    // Claws for bumpers.
    parts.push(p('ball', [s * 0.86, 0.22, 1.85], [0.55, 0.5, 0.95], '#e07a2a'), p('cone', [s * 0.72, 0.42, 2.3], [0.26, 0.5, 0.26], '#e07a2a', 'plain', { top: 0.1, tip: 1.3 }), p('ball', [s * 0.6, 0.45, -1.8], [0.3, 0.22, 0.14], '#ff2b3d', 'glow'))
    for (const z of [-0.9, -0.1, 0.7]) parts.push(p('cone', [s * 1.05, 0, z], [0.2, 0.62, 0.2], '#e07a2a', 'plain', { top: 1.6, roll: s * 0.55 }))
    for (let i = 0; i < 5; i++) parts.push(p('box', [s * 0.9, 0.62, -1.1 + i * 0.46], [0.1, 0.16, 0.23], INK))
  }
  return parts
}
/** Happy Gas, by the cubic metre. */
function bladder(): Part[] {
  const { length: long, width: wide } = AIRSHIP, parts: Part[] = [p('ball', [0, 0, 0], [wide, wide, long], '#d88a86', 'flesh'), p('ball', [0, wide * 0.18, -long * 0.42], [wide * 0.62, wide * 0.62, long * 0.3], '#c06a78', 'flesh'), p('cone', [0, wide * 0.3, -long * 0.6], [2.2, 3.4, 2.2], '#8a3560', 'flesh', { tip: -1.45, top: 0.4 })]
  for (const z of [-7.5, -2.6, 2.6, 7.5]) { const k = Math.sqrt(1 - (z / (long / 2)) ** 2); parts.push(p('ring', [0, wide / 2 - 0.12, z], [wide * k + 0.04, 0.24, 0], RUST, 'plate', { tip: Math.PI / 2 })) }
  parts.push(p('box', [0, -1.7, 1], [2.3, 1.9, 6], '#5a4a6a', 'plate'), p('box', [0, -1.05, 1], [2.36, 0.7, 5.4], '#ffd060', 'glow'), p('drip', [0, 0.3, 1], [7, 2.4, 1.3], SLIME, 'goo', { yaw: Math.PI / 2 }), p('drip', [0, 0.3, 1], [7, 2, 1.3], SLIME, 'goo', { yaw: -Math.PI / 2 }))
  for (const s of sides) {
    parts.push(...eye([s * 1.7, wide / 2 + 1.1, long * 0.43], 2.3, s > 0 ? '#c8ff3a' : '#ff5a8a'), p('ball', [s * 1.7, wide / 2 + 1.5, long * 0.41], [2.6, 1.4, 2.4], '#b86a74', 'flesh', { roll: s * 0.2 }))
    parts.push(p('cone', [s * 3.6, wide / 2 - 0.4, -long * 0.4], [4.6, 3.4, 0.5], '#8a3560', 'flesh', { top: 0.2, roll: -s * 1.45 }), p('box', [s * 3.2, wide * 0.72, 3], [0.2, 1.5, 1.5], '#e8c89a', 'plate', { roll: s * 0.7 }))
  }
  parts.push(p('box', [0, wide * 0.1, long * 0.455], [2.6, 0.24, 0.5], INK))
  return parts
}
/** A staring member of the press. */
const presseye = (): Part[] => [
  ...eye([0, 0, 0], 0.86, '#5fe0e6'), p('ball', [0, -0.06, -0.06], [0.95, 0.56, 0.86], '#c8628a', 'flesh', { tip: -0.35 }),
  p('cone', [0, -0.12, -0.72], [0.22, 0.8, 0.22], '#c0304a', 'flesh', { tip: -1.4, top: 0.4 }), p('box', [0.3, 0.32, 0.22], [0.24, 0.17, 0.2], '#ffffff', 'glow'), p('box', [0.3, 0.28, 0.12], [0.3, 0.25, 0.2], INK),
  ...sides.flatMap(s => [p('cone', [s * 0.78, 0.1, -0.12], [0.62, 0.95, 0.07], '#a86ad0', 'flesh', { top: 0.1, roll: -s * 1.15 }), p('cone', [s * 0.72, -0.18, -0.12], [0.4, 0.7, 0.06], '#8a4ab0', 'flesh', { top: 0.1, roll: -s * 1.7 })]),
]
/** The Eye's own iris, for a ball of EYE.radius: middle at its middle, looking along z. */
function iris(): Part[] {
  const r = EYE.radius, parts: Part[] = [p('ball', [0, -3.45, r - 1.65], [6.9, 6.9, 3.4], INK), p('ball', [0, -3.1, r - 1.42], [6.2, 6.2, 3.3], '#a6dd18', 'glow')]
  for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; parts.push(p('box', [Math.sin(a) * 2, Math.cos(a) * 2 - 0.75, r - 0.18], [0.16, 1.5, 0.14], '#5a8a12', 'glow', { roll: -a })) }
  parts.push(p('ball', [0, -2.35, r - 0.98], [1.5, 4.7, 2.7], INK), p('ball', [-1.35, 1, r - 0.2], [1.1, 1.3, 0.8], '#ffffff', 'glow'))
  for (let i = 0; i < 9; i++) { const a = 0.4 + i / 9 * Math.PI * 2; parts.push(p('tube', [Math.sin(a) * 4.5, Math.cos(a) * 4.5 - 1, r - 2.25], [0.12, 2, 0.12], '#d83a4a', 'plain', { roll: -a + (i % 2 ? 0.4 : -0.3), tip: -0.65 })) }
  return parts
}
/** Two chambers, a point, and plumbing. */
function heart(): Part[] {
  const h = HEART.height, red = '#d02a48', dark = '#9a1a3a', blue = '#6a5ac0'
  return [
    p('ball', [0.2, -h * 0.5, 0], [4.9, h * 0.78, 4.4], red, 'flesh', { roll: 0.22 }), p('ball', [-1.35, -h * 0.02, 0], [3.1, 3.2, 3.3], dark, 'flesh'), p('ball', [1.35, h * 0.02, 0], [3, 3, 3.2], red, 'flesh'),
    p('tube', [-0.5, h * 0.24, 0], [1.3, 2.7, 1.3], red, 'flesh', { roll: 0.35 }), p('tube', [0.9, h * 0.26, 0.2], [1.1, 2.4, 1.1], blue, 'flesh', { roll: -0.4 }), p('tube', [-1.9, h * 0.16, 0], [0.8, 2.2, 0.8], blue, 'flesh', { roll: 0.7 }),
    ...([[0.5, -2.2, 0.5], [-0.8, -1.6, -0.3], [1.5, -1.2, -0.5]] as const).flatMap(([x, y, roll]) => sides.map(s => p('tube', [x, y, s * 2.02], [0.2, 2.6, 0.2], dark, 'plain', { roll }))),
    p('drip', [0, 0.4, 1.9], [3.6, 2.2, 0.4], SLIME, 'goo'), p('drip', [0, 0.4, -1.9], [3.6, 1.8, 0.4], SLIME, 'goo', { yaw: Math.PI }),
  ]
}
export const cityMovers = () => ({ train: worm(), taxi: crab(), airship: bladder(), drone: presseye(), iris: iris(), heart: heart() })
