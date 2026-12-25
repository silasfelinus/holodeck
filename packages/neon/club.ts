import { defineEffect } from '../resonance/effects.ts'
import type { EffectFrame, Signal } from '../resonance/effects.ts'
import { unit } from '../resonance/spectrum.ts'

export const CLUB = { origin: [0, 0, 1900], radius: 35, arrival: [0, 1.65, -11], decks: [0, 0, 6] } as const
export const CLUB_DOOR = { at: [7.7, 0, 42], approach: [4.5, 0, 42] } as const
const follows = (signal: Signal, up = 460, down = 1200) => ({ mix: { [signal]: 1 }, up, down, light: false as const })

export const CLUB_FX = defineEffect({
  id: 'neon-neko', label: 'Neon Neko Underground',
  follows: 'Frequency bands, melody, phrases and drops',
  fullField: true,
  channels: {
    floor: follows('beat', 420, 950), roof: follows('height'), facades: follows('energy'),
    holoCats: follows('beatSure', 700, 1400), dancers: follows('build', 650, 1500),
    lasers: follows('surge', 850, 1700), flock: follows('surge', 700, 1700),
    rings: follows('noteSure'), skyline: follows('intensity'),
    runway: follows('calm'), decks: follows('active'), canopy: follows('height'),
  },
  fires: { on: ['drop'], gapMs: 2500 },
  cost: { draws: 72, triangles: 12_000, particles: 24 },
})
export type ClubValues = EffectFrame<typeof CLUB_FX>['values']
export const CLUB_REST = Object.fromEntries(Object.keys(CLUB_FX.channels).map(key => [key, 0])) as ClubValues
export const CLUB_PRESETS = {
  lounge: { power: .25, speed: .45, swarm: 8 },
  groove: { power: .55, speed: .75, swarm: 16 },
  midnight: { power: 1, speed: 1, swarm: 24 },
} as const
export type ClubPreset = keyof typeof CLUB_PRESETS

/** Only a modest, bounded light change; punch comes from geometry, not exposure. */
export const clubGlow = (strength: number, power: number) => .25 + .16 * unit(strength) * unit(power)
export const cityBar = (strength: number, power: number) => .18 + .82 * unit(strength) * unit(power)
export function crossesClubDoor(before: readonly number[] | null, after: readonly number[] | null) {
  if (!before || !after || after[1]! < .25 || after[1]! > 2.6 || before[1]! > 2.6) return false
  const [x, , z] = CLUB_DOOR.at
  const prior = Math.hypot(before[0]! - x, before[2]! - z)
  return prior >= 1 && prior < 3 && Math.hypot(after[0]! - x, after[2]! - z) < 1
}
