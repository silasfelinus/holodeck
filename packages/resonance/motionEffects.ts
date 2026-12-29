// The light that hands and bodies make (Conductor resonance-worlds t-006,
// t-008), declared for the registry like everything that follows music. Any
// world can mount them; motionMagic.ts draws them. The sums that decide how
// bright and how long are here, so that they can be tested.
import { RAINBOW, WORLD_PALETTES, mixColors, noteColor } from './color.ts'
import type { Palette, Rgb } from './color.ts'
import { defineEffect } from './effects.ts'
import type { BodyMotion, MotionMark, V3 } from './motion.ts'
import { PITCHES } from './pitch.ts'
import type { EffectWorld, HandColor, HandMirror } from './profiles.ts'
import { clamp, smooth, unit } from './spectrum.ts'
import type { WorldColor } from './worldColor.ts'

/** The most there ever is of each. */
export const MAGIC = {
  /** Points of the visitor's own two ribbons, and of anybody else's or a carried thing's. */
  ownPoints: 150, otherPoints: 40, otherRibbons: 9,
  /** Loose sparks and footprints, spirals that stand at once with their sparks, and lights that follow a finger. */
  loose: 320, spirals: 4, spiralSparks: 40, guides: 26,
  /** The visitor and the others who are followed: each has a light between the hands. */
  bodies: 4,
  fields: 4, fieldEdges: 270,
  tileRings: 9, waves: 4,
  /** The most copies of it all, for whoever mirrors what they draw: as many triangles, but no more draws. */
  copies: 8,
} as const
export const MOTES = MAGIC.loose + MAGIC.spirals * MAGIC.spiralSparks + MAGIC.guides + MAGIC.bodies
export const TILES = 1 + 3 * MAGIC.tileRings * (MAGIC.tileRings + 1)
const RIBBON_TRIANGLES = 2 * MAGIC.copies * (2 * MAGIC.ownPoints + MAGIC.otherRibbons * MAGIC.otherPoints)

export const HAND_RIBBONS = defineEffect({
  id: 'hand-ribbons', label: 'Ribbons of light behind a sweeping hand', follows: 'Arms that sweep, each hand by itself; wider on the beat.',
  channels: { glow: { mix: { sweep: 1 }, down: 300 } },
  cost: { draws: 1, triangles: RIBBON_TRIANGLES, particles: 0 },
})
export const GATHERING_SPARKS = defineEffect({
  id: 'gathering-sparks', label: 'Sparks gather between two hands', follows: 'Hands brought together before the chest, and how long they stay so.',
  channels: { pull: { mix: { gather: 1 }, up: 120, down: 300 } },
  // All sparks, spirals, guide lights and footprints are one draw; it is counted here.
  cost: { draws: 1, triangles: 2 * MAGIC.copies * MOTES, particles: MOTES },
})
export const FIELDS_OF_LIGHT = defineEffect({
  id: 'fields-of-light', label: 'A lattice of light flies outwards', follows: 'Hands thrown apart; the longer they gathered, the farther it goes.',
  channels: { flare: { mix: { spread: 1 }, down: 500 } }, fires: { on: ['apart'] },
  cost: { draws: 1, triangles: 2 * MAGIC.copies * MAGIC.fields * MAGIC.fieldEdges, particles: 0 },
})
export const SPIRALS = defineEffect({
  id: 'spirals', label: 'A spiral of sparks turns on where a circle was drawn', follows: 'Circles drawn in the air, in any direction; drawn again, it grows.',
  channels: { calm: { mix: { still: 1 } } }, fires: { on: ['circle'] },
  cost: { draws: 0, triangles: 0, particles: 0 },
})
export const DANCING_FLOOR = defineEffect({
  id: 'dancing-floor', label: 'Tiles of light run out over the floor from a dancer', follows: 'Steady steps, nods and arms; a wave for each one.',
  channels: { glow: { mix: { dance: 1 }, up: 300, down: 900 } }, fires: { on: ['dance-step'], gapMs: 330 },
  cost: { draws: 1, triangles: 6 * TILES, particles: 0 },
})
export const GUIDE_LIGHTS = defineEffect({
  id: 'guide-lights', label: 'A shoal of small lights goes where a finger points', follows: 'A pointed finger; left alone, they wander off and go out.',
  channels: { here: { mix: { point: 1 }, up: 300, down: 2600 } },
  cost: { draws: 0, triangles: 0, particles: 0 },
})
export const FOOTPRINTS = defineEffect({
  id: 'footprints', label: 'Footprints that glow for a while', follows: 'Every step of a walk.',
  channels: { glow: { mix: { walk: 1 }, up: 100, down: 600 } }, fires: { on: ['step'] },
  cost: { draws: 0, triangles: 0, particles: 0 },
})
export const MOTION_EFFECTS = [HAND_RIBBONS, GATHERING_SPARKS, FIELDS_OF_LIGHT, SPIRALS, DANCING_FLOOR, GUIDE_LIGHTS, FOOTPRINTS] as const

/** How long light stays, in ms, from a person's own setting: a flick at 0, about two seconds in the middle, ten at most. */
export const trailMs = (trail: number, lingers = 1) => (350 + 9650 * unit(trail) ** 2.5) * lingers
/** And a spiral, which nobody has to keep drawing. */
export const spiralMs = (trail: number) => 5000 + 40000 * unit(trail) ** 1.6
/** Half as large at 0, twice at 1. */
export const sizeOf = (size: number) => 2 ** (2 * unit(size) - 1)

/** How light behaves in one world. In water it hangs longer, sways and rises. */
export type MotionStyle = { palette: Palette; lingers: number; rises: number; sways: number }
const AIR: MotionStyle = { palette: RAINBOW, lingers: 1, rises: 0.05, sways: 0.02 }
const STYLES: Readonly<Record<string, MotionStyle>> = {
  abyssal: { palette: WORLD_PALETTES.abyssal, lingers: 1.5, rises: 0.11, sways: 0.07 },
  faerie: { palette: WORLD_PALETTES.faerie, lingers: 1.1, rises: 0.08, sways: 0.04 },
  neon: { palette: WORLD_PALETTES.neon, lingers: 0.9, rises: 0, sways: 0 },
  theatre: { palette: WORLD_PALETTES.theatre, lingers: 1, rises: 0.03, sways: 0.02 },
  sunset: { palette: WORLD_PALETTES.sunset, lingers: 1.1, rises: 0.09, sways: 0.05 },
}
export const motionStyle = (world: Pick<EffectWorld, 'id'>): MotionStyle => STYLES[world.id] ?? AIR

/** The note at a hand's place, 0 to 12: C at the far left through to B at the far right, seen by the visitor. */
export function placeNote(at: V3, eyes: V3, yaw: number): number {
  const angle = Math.atan2(at[0] - eyes[0], at[2] - eyes[2]) - yaw, ahead = Math.atan2(Math.sin(angle), Math.cos(angle))
  return clamp((ahead / (Math.PI * 0.8) + 0.5) * PITCHES, 0, PITCHES - 0.001)
}
/** 0 at the hip, 1 over the head: high notes are brighter. */
export const placeHeight = (at: V3, eyes: V3) => unit((at[1] - eyes[1] + 0.75) / 1.15)
/** The colour between two notes; it never jumps from one to the next. */
export function betweenNotes(note: number, palette: Palette, height: number): Rgb {
  const low = Math.floor(note), part = note - low
  if (part < 0.02) return noteColor(low, palette, height)
  return mixColors([{ color: noteColor(low, palette, height), share: Math.sqrt(1 - part) }, { color: noteColor(low + 1, palette, height), share: Math.sqrt(part) }])!
}
/** One hand's colour now. */
export function handColor(from: HandColor, side: 'left' | 'right', at: V3, eyes: V3, yaw: number, colors: Pick<WorldColor, 'voices' | 'amount'>, palette: Palette, nowMs: number): Rgb {
  if (from === 'music' && colors.amount > 0.05) {
    const voice = colors.voices[side === 'left' ? 0 : 1]!
    return [...(voice.pitch === null ? colors.voices[0]!.color : voice.color)]
  }
  if (from === 'drift') return betweenNotes((nowMs / 2400 + (side === 'left' ? 4 : 0)) % PITCHES, palette, 0.6)
  return betweenNotes(placeNote(at, eyes, yaw), palette, placeHeight(at, eyes))
}

/** Reduced flashing lets light only swell. */
export const SOFT_RISE_MS = 600
export const WAVE_MS = 1300
/** How far a wave over the floor has run, and how wide it is, in metres. */
export const waveReach = (ageMs: number) => 3.4 * (1 - (1 - unit(ageMs / WAVE_MS)) ** 1.7)
export const WAVE_WIDE = 0.34
/** How bright one tile is, `far` metres from where the wave began: a narrow band that runs outwards, so the floor as a whole never flashes. */
export function tileGlow(far: number, ageMs: number, strength: number, soft = false): number {
  if (!(ageMs >= 0 && ageMs < WAVE_MS)) return 0
  const off = (far - waveReach(ageMs)) / WAVE_WIDE
  return Math.exp(-off * off) * strength * (1 - smooth(ageMs / WAVE_MS)) * unit(ageMs / (soft ? SOFT_RISE_MS : 90))
}
export const FIELD_MS = 1600
/** A field's radius, from its strength; it slows as it goes. */
export const fieldReach = (ageMs: number, strength: number) => 0.12 + (1 + 2.6 * unit(strength)) * (1 - (1 - unit(ageMs / FIELD_MS)) ** 2.2)
/** And its light, gone before it stands still. */
export const fieldGlow = (ageMs: number, strength: number, soft = false) => ageMs >= FIELD_MS || ageMs < 0 ? 0 : (0.45 + 0.4 * unit(strength)) * unit(ageMs / (soft ? SOFT_RISE_MS : 80)) * (1 - smooth(ageMs / FIELD_MS))

export type Spiral = { center: V3; normal: V3; radius: number; strength: number; left: number; turn: number; age: number; color: Rgb; who: string }
/** The spirals that stand in the air. Pure, so that how they live can be tested. */
export class SpiralBook {
  readonly list: (Spiral | null)[] = Array.from({ length: MAGIC.spirals }, () => null)
  /** Drawn where one already turns, it feeds that one; otherwise it takes a free place, or that of the one nearest its end. The answer is its place. */
  draw(mark: MotionMark, trail: number, color: Rgb): { place: number; fresh: boolean } {
    const ms = spiralMs(trail), near = this.list.findIndex(s => s && Math.hypot(s.center[0] - mark.at[0], s.center[1] - mark.at[1], s.center[2] - mark.at[2]) < Math.max(s.radius, mark.radius) * 1.1)
    if (near >= 0) {
      const s = this.list[near]!
      for (let k = 0; k < 3; k++) { s.center[k] = (s.center[k]! + mark.at[k]!) / 2; s.color[k] = (s.color[k]! + color[k]!) / 2 }
      const along = s.normal[0] * mark.normal[0] + s.normal[1] * mark.normal[1] + s.normal[2] * mark.normal[2]
      // Round again the same way it grows; the other way about, it turns over.
      if (along < 0) s.turn = -s.turn
      s.radius = Math.min(1.3, Math.max(s.radius, mark.radius) * 1.12); s.strength = Math.min(1, s.strength + 0.25); s.left = Math.min(ms * 1.5, s.left + ms * 0.5)
      return { place: near, fresh: false }
    }
    let place = this.list.indexOf(null)
    if (place < 0) place = this.list.reduce((best, s, i) => s!.left < this.list[best]!.left ? i : best, 0)
    this.list[place] = { center: [...mark.at], normal: [...mark.normal], radius: Math.max(0.12, mark.radius), strength: 0.45 + 0.3 * mark.strength, left: ms, turn: 1, age: 0, color: [...color], who: mark.who }
    return { place, fresh: true }
  }
  /** `still` hurries their end: somebody who stands quietly gets the world back. */
  update(deltaMs: number, still: number) {
    this.list.forEach((s, i) => { if (!s) return; s.age += deltaMs; s.left -= deltaMs * (1 + 5 * unit(still)); if (s.left <= 0) this.list[i] = null })
  }
  /** How strongly one shows now. */
  glow(place: number) { const s = this.list[place]; return s ? s.strength * unit(s.age / 500) * smooth(s.left / 1800) : 0 }
  clear() { this.list.fill(null) }
}
/** Turns of the copies round the visitor, in radians. */
export const mirrorTurns = (mirror: HandMirror) => Array.from({ length: mirror }, (_, i) => i / mirror * Math.PI * 2)
/** Where a pointed finger leads, for guide lights here and for a world's own fish, fairies or holograms. */
export function aimPoint(me: Pick<BodyMotion, 'hands' | 'pointing' | 'floor'>, metres = 2.6): V3 | null {
  if (!me.pointing) return null
  const { at, way } = me.hands[me.pointing]
  return [at[0] + way[0] * metres, Math.max((me.floor ?? -Infinity) + 0.15, at[1] + way[1] * metres), at[2] + way[2] * metres]
}

// ----- shapes -----
/** From the middle of a floor tile to its corner, in metres. */
export const TILE = 0.2
/** The corners of a round lattice, twelve faces split in three each way, and its edges. */
export function lattice(split = 3): { ends: [V3, V3][] } {
  const g = (1 + Math.sqrt(5)) / 2, corners: V3[] = [[-1, g, 0], [1, g, 0], [-1, -g, 0], [1, -g, 0], [0, -1, g], [0, 1, g], [0, -1, -g], [0, 1, -g], [g, 0, -1], [g, 0, 1], [-g, 0, -1], [-g, 0, 1]]
  const faces = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]]
  const met = new Map<string, V3>(), edges = new Map<string, [V3, V3]>()
  const point = (a: V3, b: V3, c: V3, i: number, j: number): [string, V3] => {
    const p = [0, 1, 2].map(k => a[k]! + (b[k]! - a[k]!) * i / split + (c[k]! - a[k]!) * j / split) as V3, long = Math.hypot(...p), at = p.map(v => v / long) as V3, name = at.map(v => (Math.round(v * 1e4) / 1e4 + 0).toFixed(3)).join()
    if (!met.has(name)) met.set(name, at)
    return [name, met.get(name)!]
  }
  for (const [ia, ib, ic] of faces) {
    const a = corners[ia!]!, b = corners[ib!]!, c = corners[ic!]!
    const join = (p: [string, V3], q: [string, V3]) => { const name = [p[0], q[0]].sort().join('|'); if (!edges.has(name)) edges.set(name, [p[1], q[1]]) }
    for (let i = 0; i < split; i++) for (let j = 0; j < split - i; j++) { const p = point(a, b, c, i, j), q = point(a, b, c, i + 1, j), r = point(a, b, c, i, j + 1); join(p, q); join(q, r); join(r, p) }
  }
  return { ends: [...edges.values()] }
}
/** The middles of six-sided tiles in rings round one, in metres. */
export function tileMiddles(rings: number, step = TILE * Math.sqrt(3)): [number, number][] {
  const found: [number, number][] = []
  for (let q = -rings; q <= rings; q++) for (let r = Math.max(-rings, -q - rings); r <= Math.min(rings, -q + rings); r++) found.push([step * (q + r / 2), step * r * Math.sqrt(3) / 2])
  return found
}
/** The tile somebody stands on, so that the pattern stays where it is while they move over it. */
export function nearestTile(x: number, z: number, step = TILE * Math.sqrt(3)): [number, number] {
  const r = Math.round(z / (step * Math.sqrt(3) / 2)), q = Math.round(x / step - r / 2)
  return [step * (q + r / 2), step * r * Math.sqrt(3) / 2]
}
