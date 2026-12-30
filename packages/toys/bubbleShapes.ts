import { Clay, ball, box, rod } from './clay.ts'
import type { Vec3 } from './world.ts'

export const BUBBLE_NOZZLE: Vec3 = [0, 0.09, 0.25]
export const BUBBLE_VENT: Vec3 = [0, 0.36, 0.19]
const aqua = '#25ceb8', coral = '#ff766a', purple = '#412763', cream = '#fff5cc'

function ring(clay: Clay, at: Vec3, radius: number) {
  const points = Array.from({ length: 17 }, (_, i): Vec3 => {
    const a = i * Math.PI / 8
    return [Math.cos(a) * radius, Math.sin(a) * radius, 0]
  })
  clay.add(rod(points, radius * 0.17, 5), cream, { at, look: 'shine' })
}

export function bubbleMachineShape() {
  const clay = new Clay()
  clay.add(box(0.3), purple, { at: [0, 0.065, 0], size: [0.25, 0.065, 0.17] })
  clay.add(box(0.6), aqua, { at: [0, 0.24, 0], size: [0.22, 0.15, 0.16], look: 'shine' })
  clay.add(rod([[-0.1, 0.37, 0], [-0.085, 0.47, 0], [0.085, 0.47, 0], [0.1, 0.37, 0]], 0.016, 6), coral)
  clay.add(ball(12, 7), purple, { at: [0, 0.30, 0.151], size: [0.126, 0.11, 0.031] })
  for (const [x, y] of [[-0.064, 0.29], [0, 0.35], [0.064, 0.29]] as const) ring(clay, [x, y, 0.18], 0.033)
  return clay.lump
}

export function bubbleGunShape() {
  const clay = new Clay()
  clay.add(box(0.5), purple, { at: [0, -0.018, 0], size: [0.032, 0.086, 0.037], turn: [0.25, 0, 0] })
  clay.add(ball(12, 8), coral, { at: [0, 0.089, 0.063], size: [0.063, 0.061, 0.143], look: 'shine' })
  clay.add(ball(12, 7), aqua, { at: [0, 0.15, -0.024], size: [0.048, 0.048, 0.065], look: 'shine' })
  clay.add(ball(9, 5), purple, { at: [0, 0.09, 0.208], size: [0.076, 0.075, 0.025] })
  for (const [x, y] of [[-0.035, 0.073], [0, 0.122], [0.035, 0.073]] as const) ring(clay, [x, y, 0.231], 0.023)
  return clay.lump
}
