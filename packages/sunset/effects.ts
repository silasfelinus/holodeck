// The ways this beach hears music (Conductor resonance-worlds t-033), declared for the Resonance
// Engine (docs/resonance-engine.md): `label` is what somebody watching sees, `follows` what in the
// music does it. hearing.ts is what each one does; what hands do is in play.ts, and the rare
// events in wonders.ts bring their own.
import { WORLD_PALETTES } from '../resonance/color.ts'
import { defineEffect } from '../resonance/effects.ts'
import { MAX_BRIGHTNESS_SWING } from '../resonance/flash.ts'

export const SUNSET_PALETTE = WORLD_PALETTES.sunset
const nothing = { draws: 0, triangles: 0, particles: 0 }

// ---- the sky
export const SKY_BURNS = defineEffect({
  id: 'sunset-sky-burns', label: 'The whole sky burns brighter, and more of it is cloud', follows: 'How big the music is, over the last seconds.',
  channels: { bright: { mix: { energy: 0.7, intensity: 0.4 }, peak: MAX_BRIGHTNESS_SWING, up: 900, down: 2600 }, cover: { mix: { intensity: 1 }, up: 1500, down: 4000, light: false }, sunk: { mix: { calm: 1 }, up: 6000, down: 3500, light: false } }, fullField: true, cost: { draws: 1, triangles: 900, particles: 0 },
})
export const CORONA = defineEffect({
  id: 'sunset-corona', label: 'Twelve tongues of fire leap from the sun, and every bank of cloud lights from below: one for each note', follows: 'The chord, note by note.',
  channels: { much: { mix: { active: 0.55, noteSure: 0.45, intensity: 0.25 }, up: 110, down: 620 } }, cost: nothing,
})
export const SHOCK_RINGS = defineEffect({
  id: 'sunset-shock-rings', label: 'Rings of pressure go out from the sun and light the clouds they cross', follows: 'Every kick drum: a ring goes out from the sun.',
  channels: { strength: { mix: { low: 0.6, intensity: 0.5 }, up: 20, down: 420 } }, fires: { on: ['hit-low'], gapMs: 400, when: { low: 0.2 } }, cost: nothing,
})
export const SUN_SLITS = defineEffect({
  id: 'sunset-sun-slits', label: 'The slits in the sun run down through it in step, and it glows on the beat', follows: 'The beat.',
  channels: { glow: { mix: { beat: 0.7, low: 0.3 }, up: 60, down: 380 }, sure: { mix: { beatSure: 1 }, up: 1500, down: 2500 } }, cost: nothing,
})
export const PLUMES = defineEffect({
  id: 'sunset-plumes', label: 'Mushroom clouds go up on the horizon, and the old warning sign comes out in the sun', follows: 'A long rise in the music, for as long as it climbs; they hang there after the top of it.',
  channels: { climb: { mix: { build: 1, surge: 0.8 }, up: 700, down: 6500 }, hot: { mix: { build: 0.6, surge: 0.7 }, up: 200, down: 2200 } }, fires: { on: ['crescendo', 'drop'], gapMs: 8000 }, cost: nothing,
})
export const FALLOUT_VEILS = defineEffect({
  id: 'sunset-veils', label: 'Green curtains of radiation hang from overhead, higher and lower', follows: 'How high the tune lies, and how sure it is.',
  channels: { much: { mix: { noteSure: 0.55, active: 0.35, treble: 0.2 }, rest: 0.14, up: 500, down: 1800 } }, cost: nothing,
})
export const GREEN_BOLTS = defineEffect({
  id: 'sunset-bolts', label: 'One crooked line of green lightning, in one place', follows: 'Snares and claps, no more than two in a second.',
  channels: { much: { mix: { hitMid: 0.6, intensity: 0.5 }, up: 0, down: 300 } }, fires: { on: ['hit-mid'], gapMs: 520, when: { intensity: 0.3 } }, cost: nothing,
})
export const FALLOUT = defineEffect({
  id: 'sunset-fallout', label: 'Fallout glitters as it comes down, each flake in the colour of a note', follows: 'Cymbals, strings and everything high.',
  channels: { spark: { mix: { treble: 0.65, hitHigh: 0.55 }, up: 20, down: 260 } }, cost: { draws: 1, triangles: 1300, particles: 650 },
})
// ---- the sea and the sand
export const SWELL = defineEffect({
  id: 'sunset-swell', label: 'The swell gets up, and the light in it with it', follows: 'Sub-bass and bass.',
  channels: { high: { mix: { sub: 0.55, bass: 0.35, energy: 0.3 }, rest: 0.18, up: 500, down: 1800 } }, cost: { draws: 1, triangles: 9000, particles: 0 },
})
export const BREAKERS_ROLL = defineEffect({
  id: 'sunset-breakers', label: 'A wave stands up, turns green with the sun behind it, and breaks', follows: 'Every other bar; it is as high as the bass is loud.',
  channels: { high: { mix: { low: 0.55, intensity: 0.5 }, up: 80, down: 900 } }, fires: { on: ['beat'], gapMs: 2400 }, cost: { draws: 0, triangles: 480, particles: 240 },
})
export const GLITTER_ROAD = defineEffect({
  id: 'sunset-glitter-road', label: 'The road of light to the sun gets wider, and the colours of the chord lie on the water beside it', follows: 'How big the music is, and which notes are in it.',
  channels: { wide: { mix: { intensity: 0.8, mid: 0.3 }, up: 500, down: 1600 } }, cost: nothing,
})
export const KICK_RINGS = defineEffect({
  id: 'sunset-kick-rings', label: 'A ring of light runs out over the sand from the radio, and on into the sea', follows: 'Every kick drum: a ring runs over the sand from the radio.',
  channels: { strength: { mix: { low: 0.6, intensity: 0.5 }, up: 20, down: 420 } }, fires: { on: ['hit-low'], gapMs: 430, when: { low: 0.2 } }, cost: nothing,
})
export const SAND_IS_GLASS = defineEffect({
  id: 'sunset-glass', label: 'Where the sand has melted to glass, light runs through its cracks', follows: 'The bass line.',
  channels: { glow: { mix: { bass: 0.75, sub: 0.35 }, up: 50, down: 340 } }, cost: nothing,
})
export const GRAINS = defineEffect({
  id: 'sunset-grains', label: 'Grains of sand glitter, other ones each time', follows: 'Hi-hats, shakers and everything that is brushed.',
  channels: { glint: { mix: { hitHigh: 0.7, treble: 0.5 }, up: 15, down: 200 } }, cost: nothing,
})
// ---- what stands about
export const BOARDS_LIGHT = defineEffect({
  id: 'sunset-boards', label: 'Twelve surfboards light up from the foot, each as high as its note is loud', follows: 'The notes sounding now.',
  channels: { glow: { mix: { active: 0.6, noteSure: 0.6 }, up: 100, down: 650 } }, cost: { draws: 1, triangles: 4800, particles: 0 },
})
export const CASTLE_CLIMBS = defineEffect({
  id: 'sunset-castle', label: 'The twelve towers of a sandcastle go up and down like a graph', follows: 'The notes of the chord.',
  channels: { high: { mix: { active: 0.6, mid: 0.35, intensity: 0.3 }, up: 140, down: 700 } }, cost: { draws: 1, triangles: 1300, particles: 0 },
})
export const ANEMONES_OPEN = defineEffect({
  id: 'sunset-anemones', label: 'Anemones open in the tide pools', follows: 'Voices, guitars and everything in the middle; each for one note.',
  channels: { open: { mix: { mid: 0.8, active: 0.35 }, up: 260, down: 1200 } }, cost: { draws: 1, triangles: 7900, particles: 0 },
})
export const LAMPS_LIGHT = defineEffect({
  id: 'sunset-lamps', label: 'Neon, tubes and lamps come up, the towers of Slime City count along behind the hill, and the fire stands higher', follows: 'Four bands of the music, from sub-bass to cymbals, and how full it is.',
  channels: { neon: { mix: { treble: 0.45, mid: 0.35, active: 0.25 }, up: 60, down: 420 }, fire: { mix: { energy: 0.7, intensity: 0.4 }, rest: 0.18, up: 400, down: 1500 }, tubes: { mix: { mid: 0.5, beat: 0.35 }, up: 50, down: 320 } }, cost: nothing,
})
// ---- who dances
export const MONSTERS_DANCE = defineEffect({
  id: 'sunset-monsters-dance', label: 'Tsunamona dances the hula, thigh deep, and the tentacles kick in a line before the sun', follows: 'The beat and the bar; a new figure for each part of the song.',
  channels: { sure: { mix: { beatSure: 1 }, up: 1500, down: 2500 }, lively: { mix: { intensity: 0.7, low: 0.35 }, rest: 0.12, up: 500, down: 1500 } }, fires: { on: ['section', 'drop'], gapMs: 7000 }, cost: { draws: 2, triangles: 22000, particles: 0 },
})
export const SERPENT_SINGS = defineEffect({
  id: 'sunset-serpent-sings', label: 'Pompadorsal rises and sinks with the tune and opens his mouth for every new note of it', follows: 'The melody.',
  channels: { sings: { mix: { noteSure: 0.8, mid: 0.2 }, up: 90, down: 420 } }, fires: { on: ['note'], gapMs: 170, when: { noteSure: 0.12 } }, cost: { draws: 1, triangles: 9000, particles: 0 },
})
export const CLAWS_CLAP = defineEffect({
  id: 'sunset-claws', label: 'Crabigail snaps her claws like castanets, and the lighthouse on her back goes round', follows: 'Snares and claps.',
  channels: { snap: { mix: { hitMid: 1 }, up: 0, down: 260 } }, fires: { on: ['hit-mid'], gapMs: 180 }, cost: { draws: 1, triangles: 8000, particles: 0 },
})
export const BAND_PLAYS = defineEffect({
  id: 'sunset-band', label: 'The Half-Lifes play it: drums on the beat, bass, guitar and saxophone each by its own part', follows: 'The kick, the snare and the cymbals; the bass line; the tune and the chords.',
  channels: { bass: { mix: { bass: 0.8, low: 0.3 }, up: 40, down: 260 }, plays: { mix: { active: 0.8, mid: 0.3 }, up: 300, down: 900 }, sax: { mix: { noteSure: 0.7, treble: 0.25 }, up: 80, down: 400 } }, cost: { draws: 5, triangles: 26000, particles: 0 },
})
export const BEACH_AT_REST = defineEffect({
  id: 'sunset-at-rest', label: 'The beach goes back to its own evening: long slow waves, everybody rocks a little, and the sun waits', follows: 'Silence.',
  channels: { awake: { mix: { active: 1 }, up: 1500, down: 4500 } }, cost: nothing,
})
export const BEACH_EFFECTS = [SKY_BURNS, CORONA, SHOCK_RINGS, SUN_SLITS, PLUMES, FALLOUT_VEILS, GREEN_BOLTS, FALLOUT, SWELL, BREAKERS_ROLL, GLITTER_ROAD, KICK_RINGS, SAND_IS_GLASS, GRAINS, BOARDS_LIGHT, CASTLE_CLIMBS, ANEMONES_OPEN, LAMPS_LIGHT, MONSTERS_DANCE, SERPENT_SINGS, CLAWS_CLAP, BAND_PLAYS, BEACH_AT_REST] as const
