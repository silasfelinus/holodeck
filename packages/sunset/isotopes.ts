// What the sunset burns like (Conductor resonance-worlds t-033): five bands of sky from the water
// to overhead, the sun, and the colour of the shadows. Each of the changing cabanas has one, and
// whoever changes in it changes that.
import type { Vec3 } from './plan.ts'

export type Light = { bands: readonly [Vec3, Vec3, Vec3, Vec3, Vec3]; sun: Vec3; shade: Vec3 }
export type IsotopeId = 'fission' | 'cobalt' | 'radium' | 'strontium' | 'neon'
export const ISOTOPES: Readonly<Record<IsotopeId, Light & { label: string }>> = {
  fission: { label: 'Fission', bands: [[1, 0.80, 0.34], [1, 0.42, 0.13], [0.97, 0.13, 0.42], [0.40, 0.09, 0.60], [0.05, 0.36, 0.42]], sun: [1, 0.74, 0.34], shade: [0.66, 0.50, 0.90] },
  cobalt: { label: 'Cobalt', bands: [[1, 0.74, 0.62], [0.98, 0.40, 0.55], [0.55, 0.24, 0.92], [0.12, 0.20, 0.78], [0.04, 0.50, 0.66]], sun: [1, 0.70, 0.56], shade: [0.50, 0.54, 1] },
  radium: { label: 'Radium', bands: [[0.94, 1, 0.42], [0.62, 0.94, 0.24], [0.08, 0.76, 0.48], [0.05, 0.30, 0.50], [0.30, 0.08, 0.46]], sun: [0.90, 1, 0.42], shade: [0.46, 0.66, 0.84] },
  strontium: { label: 'Strontium', bands: [[1, 0.66, 0.24], [1, 0.26, 0.12], [0.80, 0.05, 0.20], [0.36, 0.04, 0.30], [0.12, 0.10, 0.34]], sun: [1, 0.58, 0.26], shade: [0.78, 0.42, 0.66] },
  neon: { label: 'Neon', bands: [[1, 0.70, 0.78], [1, 0.30, 0.70], [0.76, 0.12, 0.90], [0.22, 0.10, 0.74], [0.02, 0.58, 0.72]], sun: [1, 0.62, 0.72], shade: [0.62, 0.52, 1] },
}
export const mixLight = (a: Light, b: Light, t: number): Light => { const m = (p: Vec3, q: Vec3): Vec3 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t]; return { bands: a.bands.map((c, i) => m(c, b.bands[i]!)) as unknown as Light['bands'], sun: m(a.sun, b.sun), shade: m(a.shade, b.shade) } }
