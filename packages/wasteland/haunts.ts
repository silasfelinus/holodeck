// What is wrong with the place (owner direction 2026-12-23: "there are sounds, and
// shadows, and things just out of sight. Things should disappear sometimes when you
// look away. Scarecrows might change direction, or follow you as you move."): one
// rule, that nothing is ever caught at it. Whatever moves here moves while it is
// not being looked at. Pure, and tested; the client draws it.
import type { Part, Vec3 } from './cast.ts'
import { lose } from './cast.ts'

const SACK = '#a8946c', STRAW = '#b09a5c', POLE = '#4a3c38', INKY = '#17121a'
/** People made them, to frighten animals. Animals make them now, and there is only one thing they were ever afraid of. */
export type Dummy = 'clerk' | 'builder' | 'driver' | 'mourner'
export const DUMMIES: readonly Dummy[] = ['clerk', 'builder', 'driver', 'mourner']
export function scarecrow(kind: Dummy): Part[] {
  const parts: Part[] = [], put = (shape: Part['shape'], at: Vec3, size: Vec3, color: string, look: Part['look'] = 'cloth', more: Partial<Part> = {}) => { parts.push({ shape, at, size, color, look, seed: parts.length * 7 % 97, ...more }) }
  const stick = (a: Vec3, b: Vec3, wide: number, end: number, color: string, look: Part['look'] = 'cloth') => { const d: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], long = Math.hypot(...d); put('tube', [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - long / 2, (a[2] + b[2]) / 2], [wide, long * 1.03, wide], color, look, { yaw: Math.atan2(d[0], d[2]), tip: Math.acos(d[1] / long), top: Math.max(0.03, end / wide) }) }
  const coat = { clerk: '#3b3840', builder: '#4c4038', driver: '#363c46', mourner: '#262029' }[kind]
  put('tube', [0, 0, 0], [0.11, 2.5, 0.11], POLE, 'plank'); put('box', [0, 1.93, -0.03], [1.9, 0.09, 0.09], POLE, 'plank', { roll: 0.05 })
  // A coat with nobody in it, longer at the back, and in ribbons at the hem.
  put('tube', [0, 1.05, 0], [0.62, 0.98, 0.4], coat, 'cloth', { top: 0.82 }); const long = kind === 'mourner' ? 0.95 : 0.55
  for (let i = 0; i < 11; i++) { const a = i / 11 * Math.PI * 2, x = Math.sin(a) * 0.27, z = Math.cos(a) * 0.17, l = long * (0.55 + 0.6 * lose(i * 3.3 + coat.length)); stick([x, 1.12, z], [x * 1.35 + (lose(i) - 0.5) * 0.1, 1.1 - l, z * 1.5], 0.19, 0.05, coat) }
  for (const s of [-1, 1]) {
    stick([s * 0.2, 1.93, 0], [s * 0.66, 1.88 + s * 0.02, 0.02], 0.27, 0.21, coat); stick([s * 0.64, 1.88 + s * 0.02, 0.02], [s * 0.9, 1.72 + s * 0.05, 0.09], 0.23, 0.2, coat); for (let i = 0; i < 3; i++) stick([s * (0.45 + i * 0.16), 1.83, 0], [s * (0.46 + i * 0.17), 1.5 - lose(i + s) * 0.18, 0], 0.13, 0.02, coat)
    // Fingers. Too many of them.
    for (let i = 0; i < 6; i++) { const a = (i - 2.5) * 0.3; stick([s * 0.88, 1.71 + s * 0.05, 0.09], [s * (0.98 + 0.12 * Math.cos(a)), 1.45 + s * 0.05 + 0.06 * Math.abs(i - 2.5), 0.1 + Math.sin(a) * 0.2], 0.035, 0.01, STRAW, 'plain') }
  }
  // A sack for a head, tied off, with a face drawn by somebody who had seen one once.
  put('ball', [0.02, 2.02, 0.02], [0.4, 0.5, 0.4], SACK, 'cloth', { roll: 0.2 }); put('ring', [0, 1.99, 0], [0.2, 0.05, 0.2], '#6a5638', 'cloth'); for (let i = 0; i < 7; i++) stick([0, 2.02, 0], [Math.sin(i * 0.9) * 0.2, 1.86, Math.cos(i * 0.9) * 0.18], 0.05, 0.01, STRAW, 'plain')
  for (const s of [-1, 1]) { put('tube', [s * 0.085 - 0.03, 2.27 + s * 0.02, 0.185], [0.1, 0.035, 0.1], INKY, 'plain', { tip: Math.PI / 2 }); put('box', [s * 0.085 - 0.03, 2.285 + s * 0.02, 0.21], [0.02, 0.012, 0.02], '#d8ccb0') }
  put('box', [-0.02, 2.13, 0.2], [0.23, 0.014, 0.02], INKY, 'plain', { roll: 0.14 }); for (let i = 0; i < 6; i++) put('box', [-0.12 + i * 0.042, 2.108 + i * 0.006, 0.202], [0.011, 0.055, 0.02], INKY, 'plain', { roll: 0.14 })
  if (kind === 'clerk') { put('box', [0, 1.5, 0.19], [0.09, 0.46, 0.03], '#8a2c26', 'cloth', { tip: -0.1 }); put('tube', [0, 2.43, 0.01], [0.56, 0.03, 0.56], '#2a2430'); put('tube', [0, 2.45, 0.01], [0.36, 0.26, 0.36], '#2a2430', 'cloth', { top: 0.86 }) }
  if (kind === 'builder') { for (const s of [-1, 1]) { put('box', [s * 0.13, 1.2, 0.2], [0.1, 0.8, 0.03], '#c9d23e', 'cloth', { tip: -0.09 }); put('box', [s * 0.13, 1.2, -0.2], [0.1, 0.8, 0.03], '#c9d23e', 'cloth', { tip: 0.09 }) } put('box', [0, 1.32, 0.212], [0.5, 0.1, 0.02], '#c8c4b8', 'cloth', { tip: -0.09 }); put('ball', [0.02, 2.24, 0], [0.5, 0.42, 0.52], '#d8a42c', 'plain', { roll: 0.16 }); put('box', [0.0, 2.41, 0.24], [0.36, 0.03, 0.2], '#d8a42c', 'plain', { roll: 0.16 }) }
  if (kind === 'driver') { put('ball', [0.02, 2.26, 0], [0.44, 0.34, 0.44], '#8a2c26'); put('box', [0, 2.38, 0.25], [0.3, 0.03, 0.26], '#8a2c26', 'cloth', { tip: 0.15 }); put('ring', [0, 1.2, 0.27], [0.44, 0.045, 0.44], INKY, 'plain', { tip: 1.2 }) }
  if (kind === 'mourner') { put('tube', [0, 2.4, 0], [0.86, 0.03, 0.86], '#1c1720'); put('tube', [0, 2.42, 0], [0.4, 0.2, 0.4], '#1c1720', 'cloth', { top: 0.7 }); for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 2.6; stick([Math.sin(a) * 0.38, 2.41, Math.cos(a) * 0.38], [Math.sin(a) * 0.4, 1.98, Math.cos(a) * 0.4], 0.14, 0.12, '#2c2632') } }
  return parts
}
/** Where they stand when somebody arrives. */
export const SCARECROWS: readonly { kind: Dummy; at: Vec3; yaw: number }[] = [
  { kind: 'clerk', at: [-5.2, 0, -37.6], yaw: 2.6 }, { kind: 'builder', at: [6.6, 0, -30.4], yaw: 3.6 }, { kind: 'mourner', at: [-5.6, 0, -25.2], yaw: 1.2 }, { kind: 'driver', at: [10.8, 0, -42.8], yaw: 4.4 },
  { kind: 'mourner', at: [12.6, 0, -30.2], yaw: 2.8 }, { kind: 'clerk', at: [-13, 0, -29.5], yaw: 0.6 }, { kind: 'builder', at: [-33, 0, -14.4], yaw: 2 }, { kind: 'driver', at: [-36, 0, 12.4], yaw: 1.4 },
]
