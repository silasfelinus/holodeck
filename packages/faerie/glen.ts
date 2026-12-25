import { environmentProps, propPose } from '../gallery-core/environments.ts'
import { defineEffect } from '../resonance/effects.ts'
import type { EffectFrame } from '../resonance/effects.ts'

export const GLEN = { origin: [0, 0, 1750], radius: 44, floor: 0, arrival: [0, 1.65, -11], altar: [0, 0, 1] } as const
export const WOOD_GATE = { at: [-47, 0, -112], yaw: Math.PI } as const

const soft = (signal: keyof typeof weights, up: number, down: number) => ({
  mix: { [signal]: 1 }, up, down, light: false as const,
})
const weights = {
  noteSure: 1, mid: 1, treble: 1, hitHigh: 1, build: 1, calm: 1,
  height: 1, energy: 1, intensity: 1, bass: 1, low: 1, surge: 1,
}

export const GLEN_EFFECT = defineEffect({
  id: 'faerie-glen',
  label: 'The Faerie Frequency',
  follows: 'Notes, percussion, crescendos and the space between them',
  channels: {
    flower: soft('noteSure', 310, 1100),
    mushrooms: soft('mid', 280, 800),
    fairies: soft('treble', 650, 1350),
    spores: soft('hitHigh', 260, 950),
    ancient: soft('build', 1000, 2400),
    ferns: soft('calm', 900, 1800),
    canopy: soft('height', 900, 1250),
    pool: soft('bass', 500, 1300),
    mist: soft('energy', 950, 3000),
    crystals: soft('intensity', 330, 850),
    stepping: soft('low', 320, 1000),
    arch: soft('surge', 430, 2200),
  },
  cost: { draws: 34, triangles: 22_500, particles: 96 },
})

export const GLEN_PRESETS = {
  whisper: { strength: 0.38, drift: 0.76 },
  glow: { strength: 0.68, drift: 1 },
  revel: { strength: 0.9, drift: 1.28 },
} as const
export type GlenPreset = keyof typeof GLEN_PRESETS
export type GlenValues = EffectFrame<typeof GLEN_EFFECT>['values']
export const GLEN_REST = Object.fromEntries(
  Object.keys(GLEN_EFFECT.channels).map(key => [key, 0]),
) as GlenValues

export function glenScenery() {
  // The shared gallery's baked woodland meshes, kept on the outside of the walkable clearing.
  return environmentProps('bioluminescence')
}

export function glenPropPose(
  prop: ReturnType<typeof glenScenery>[number],
  time: number,
  glen: GlenValues,
  preset: GlenPreset,
) {
  const { strength, drift } = GLEN_PRESETS[preset]
  const pose = propPose(prop, time * drift)
  const [x, y, z] = pose.position
  if (prop.name.startsWith('mushrooms-')) {
    const pulse = 1 + 0.045 * glen.mushrooms * strength
    pose.scale = [pose.scale[0] * pulse, pose.scale[1] * pulse, pose.scale[2] * pulse]
  } else if (prop.name.startsWith('spores-')) {
    pose.position = [x, y + 3 * glen.spores * strength, z]
  } else if (prop.name.startsWith('fireflies-')) {
    pose.position = [x, y + 2 * glen.fairies * strength, z]
    pose.yaw += 0.16 * glen.fairies * strength
  } else if (prop.name === 'trunks') {
    pose.scale[1] *= 1 + 0.032 * glen.ancient * strength
  } else if (prop.name === 'ferns') {
    pose.scale[1] *= 1 + 0.08 * glen.ferns * strength
  } else if (prop.name === 'cap-lights') {
    pose.opacity = Math.min(1, pose.opacity * (0.76 + 0.24 * glen.mushrooms * strength))
  }
  pose.opacity = Math.max(0, Math.min(1, pose.opacity))
  return pose
}
