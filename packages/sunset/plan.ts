// Nuclear Sunset (Conductor resonance-worlds t-033, owner design 2026-12-28: "a nuclear beach
// sunset in an irradiated world. Think 50's beach and monster movies, giant dancing sea monsters,
// a surf band, beach blanket bingo [...] Modeled after Trinidad's moonstone beach"). A cove under
// greenstone cliffs, with a slow river at its south end, a restaurant on the edge above, boulders
// and tide pools to the north, a rock with two humps out at sea, and a sun that never quite sets.
//
// Where everything stands. Pure: metres from the middle of the beach, x north, y up, z west, out
// to sea and into the sun. shapes.ts makes it, hearing.ts moves it, sunsetBeach.ts draws it.
export type Vec3 = [number, number, number]

/** On the map far to the north, past the theatre. `radius`: what is this world's. */
export const BEACH = { origin: [0, 0, 2520] as Vec3, radius: 60, arrival: [0, 1.65, -17.5] as Vec3, look: [0, 3.4, 30] as Vec3 }
/** The light that stands at the far end of the drain: Slime City is on the other side of it. */
export const BEACH_TEAR = { at: [0, 1.32, -22.6] as Vec3, yaw: 0, half: [1.7, 1.55] as const }
/** The water, where it meets the sand. */
export const SEA = { level: -0.24, line: 19.5 }
/** What people can walk on. The drain is the way between here and Slime City. */
export const WALK = { west: 23.5, east: -16.6, south: -31, north: 23 }
export const DRAIN = { at: [0, 0, -19.4] as Vec3, half: 1.75, high: 2.45, deep: 4.2, /** Where one place becomes the other. */ tear: -22.6 }

export const noise = (x: number, z: number): number => {
  const i = Math.floor(x), k = Math.floor(z), u = x - i, v = z - k, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), lose = (m: number, n: number) => { const s = Math.sin(m * 127.1 + n * 311.7) * 43758.5453; return s - Math.floor(s) }
  return (lose(i, k) * (1 - a) + lose(i + 1, k) * a) * (1 - b) + (lose(i, k + 1) * (1 - a) + lose(i + 1, k + 1) * a) * b
}
const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
/** The middle of the river on its way to the sea, and how wide it is there. */
export const RIVER = { at: (z: number) => -42 + 5.5 * Math.sin(z * 0.11 + 0.6), half: 4.2 }
/** The sand. Level wherever somebody stands on it, so that a headset's floor is this floor. */
export function ground(x: number, z: number): number {
  const wet = -0.034 * Math.max(0, z - 12) - 0.10 * Math.max(0, z - 21), dune = smooth(17, 30, Math.abs(x + 2)) * smooth(18, 6, z), river = Math.exp(-(((x - RIVER.at(z)) / RIVER.half) ** 2))
  const far = smooth(-58, -120, x) * smooth(16, -14, z) * (2.4 + 2.2 * noise(x * 0.05, z * 0.09))
  return wet + (noise(x * 0.31, z * 0.31) - 0.5) * 0.07 * smooth(16, 8, z) + dune * (noise(x * 0.16 + 7, z * 0.2) - 0.35) * 0.45 - river * 1.15 + far
}

// --- the music ------------------------------------------------------------
/** A transistor radio the size of a car door has washed up: that is the player. */
export const RADIO = { at: [2.9, 0, -9.4] as Vec3, yaw: 0.30 }
/** The band's stand of driftwood and tiki poles, with the sisters' desk in front (packages/choreography/booth.ts). */
export const BOOTH = { at: [-13.4, 0, 5.2] as Vec3, yaw: 1.98 }
export const boothPoint = ([x, y, z]: Vec3): Vec3 => { const s = Math.sin(BOOTH.yaw), c = Math.cos(BOOTH.yaw); return [BOOTH.at[0] + x * c + z * s, BOOTH.at[1] + y, BOOTH.at[2] - x * s + z * c] }
/** Who else is in The Half-Lifes: their places on the stand, beside the sisters. */
export const BAND: Record<'drums' | 'guitar' | 'bass' | 'sax', { at: Vec3; yaw: number }> = {
  drums: { at: [0, 0.42, -3.2], yaw: 0 }, guitar: { at: [-4.9, 0.2, 0.1], yaw: 0.35 }, bass: { at: [4.9, 0.2, 0], yaw: -0.35 }, sax: { at: [-6.8, 0.2, 1.3], yaw: 0.6 },
}
/** Twelve surfboards stood in the sand on the way to the band, one for each note. */
export const BOARDS: readonly { note: number; at: Vec3; yaw: number; lean: number }[] = Array.from({ length: 12 }, (_, note) => {
  const t = note / 11, x = -6.4 - 3.0 * Math.sin(t * 1.5), z = -12.6 + 10.2 * t
  return { note, at: [x, 0, z], yaw: Math.PI / 2 + 0.75 - 0.75 * t + 0.10 * Math.sin(note * 2.7), lean: 0.05 * Math.sin(note * 1.9) }
})
/** Oil drums with their lids beaten into steel pans. */
export const DRUMS: readonly { at: Vec3; note: number }[] = ([[5.9, -5.6, 0], [7.0, -5.0, 4], [8.1, -5.1, 7], [9.1, -5.7, 9]] as const).map(([x, z, note]) => ({ at: [x, 0, z], note }))
export const DRUM = { radius: 0.40, high: 0.88 }
/** A sandcastle: twelve towers, each as high as its note. */
export const CASTLE = { at: [-2.4, 0, 9.4] as Vec3, towers: Array.from({ length: 12 }, (_, note) => { const a = note / 12 * Math.PI * 2; return { note, at: [Math.sin(a) * 0.95, 0, Math.cos(a) * 0.95] as Vec3 } }) }

// --- the beach ------------------------------------------------------------
export const BINGO = { at: [10.4, 0, 3.6] as Vec3, half: 2.1, squares: 5, /** The caller, and his board. */ caller: [10.4, 0, 7.4] as Vec3 }
/** Changing cabanas, each named for what the sunset burns like when somebody changes in it. */
export const CABANAS: readonly { id: string; at: Vec3; yaw: number }[] = (['fission', 'cobalt', 'radium', 'strontium', 'neon'] as const).map((id, i) => ({ id, at: [8.4 + i * 2.75, 0, -13.6 + 0.10 * i * i], yaw: -0.08 * i }))
export const CABANA = { half: 0.95, high: 2.15, peak: 3.0, deep: 1.7 }
export const TOWER = { at: [5.6, 0, 13.6] as Vec3, high: 2.45, half: 1.35 }
export const FIRE: Vec3 = [-7.2, 0, 13.2]
export const POOLS: readonly { at: Vec3; radius: number }[] = [{ at: [16.6, 0, 12.6], radius: 1.25 }, { at: [19.1, 0, 10.6], radius: 0.9 }, { at: [18.9, 0, 14.6], radius: 0.75 }]
export const ANEMONES: readonly { note: number; at: Vec3; size: number }[] = Array.from({ length: 12 }, (_, note) => { const p = POOLS[note % 3]!, a = note * 2.4, r = p.radius * (0.35 + 0.5 * ((note * 0.618) % 1)); return { note, at: [p.at[0] + Math.sin(a) * r, 0.02, p.at[2] + Math.cos(a) * r], size: 0.15 + 0.05 * Math.sin(note * 1.7) } })
export const WAGON = { at: [-10.6, 0, -13.6] as Vec3, yaw: 0.62 }
export const UMBRELLAS: readonly { at: Vec3; tone: number; lean: number }[] = [{ at: [2.6, 0, 6.6], tone: 0, lean: 0.16 }, { at: [13.6, 0, -2.6], tone: 1, lean: -0.14 }, { at: [-20.5, 0, 12.4], tone: 2, lean: 0.12 }, { at: [18.5, 0, 1.4], tone: 3, lean: -0.1 }, { at: [-22.5, 0, -5.5], tone: 0, lean: 0.1 }]
export const BLANKETS: readonly { at: Vec3; yaw: number; tone: number }[] = [{ at: [1.4, 0, 6.2], yaw: 0.08, tone: 0 }, { at: [14.6, 0, -1.7], yaw: -0.3, tone: 1 }, { at: [-20.0, 0, 13.6], yaw: 0.2, tone: 2 }, { at: [19.4, 0, 2.6], yaw: -0.4, tone: 3 }, { at: [-22.0, 0, -4.3], yaw: 0.5, tone: 4 }]
export type Seat = { id: string; at: Vec3; look: Vec3; /** How high the floor is there. */ up?: number }
/** Local anchors shared by the lounge scenery, its media controls and its optional cinema. */
export const RESORT_CONSOLE = { at: [-24.1, 0, 14.4] as Vec3, yaw: Math.PI / 2 }
export const RESORT_CINEMA: Vec3 = [-27, 2.65, 20.65]
/** Hysteresis near the pavilion keeps the two desks from trading focus on an edge. */
export function resortControlsAt([x, , z]: Vec3, wasHere = false) {
  const extra = wasHere ? 0.65 : 0
  return x >= -31 - extra && x <= -21.4 + extra && z >= 10.1 - extra && z <= 19 + extra
}
export const RESORT_SEATS: readonly Vec3[] = [[-28.1, 0, 13.1], [-25.9, 0, 13.1]]
export const SEATS: readonly Seat[] = [
  ...RESORT_SEATS.map((at, i): Seat => ({ id: 'last-resort-' + i, at, look: [...RESORT_CINEMA] })),
  { id: 'blanket', at: [1.3, 0, 6.0], look: [0, 4.5, 40] },
  { id: 'fire', at: [-6.6, 0, 10.9], look: [-3, 4.5, 40] },
  { id: 'tower', at: [6.15, 0, 13.5], look: [2, 6, 44], up: TOWER.high },
  { id: 'bingo', at: [10.4, 0, -0.1], look: [10.4, 1.6, 7] },
]
export type Television = { at: Vec3; yaw: number; /** Back, and to one side. */ tilt: number; roll: number; /** How wide its cabinet is. */ size: number; channel: 0 | 1 | 2; kind: number }
/** Televisions, sunk in the sand where the tide has left them. Every one still works, which is more than anybody can explain. */
export const TELEVISIONS: readonly Television[] = ([
  [-1.75, 0.02, -8.2, 2.98, -0.16, 0.13, 0.92, 0, 0], [5.4, -0.08, -11.6, -2.72, -0.22, -0.10, 0.72, 1, 1], [-4.4, -0.05, -3.4, 2.62, -0.26, -0.16, 0.80, 2, 2], [4.9, -0.02, 0.8, -2.82, -0.12, 0.08, 1.20, 1, 0],
  [-0.6, -0.14, 12.6, 3.3, -0.30, 0.22, 0.86, 2, 1], [13.6, 0.0, 6.6, -2.25, -0.08, 0, 1.05, 0, 0], [14.75, 0.0, 5.55, -2.25, -0.08, 0, 1.0, 2, 1], [14.05, 0.80, 6.0, -2.2, -0.04, 0.05, 0.92, 1, 2],
  [-8.6, -0.06, 9.8, 2.30, -0.18, -0.2, 0.7, 1, 2], [20.4, -0.10, -6.4, -1.98, -0.24, 0.12, 0.95, 2, 0], [-18.6, -0.08, -2.4, 1.75, -0.2, -0.12, 0.88, 0, 1], [2.2, -0.22, 17.2, 3.5, -0.34, -0.26, 0.8, 0, 2],
] as const).map(([x, y, z, yaw, tilt, roll, size, channel, kind]) => ({ at: [x, y, z], yaw, tilt, roll, size, channel, kind }))

// --- the rocks ------------------------------------------------------------
export const ROCKS: readonly { at: Vec3; size: Vec3; seed: number }[] = [
  { at: [24.5, 0.6, 7.5], size: [5.2, 5.6, 4.6], seed: 1 }, { at: [27.5, 0.2, 16], size: [3.7, 4.2, 3.4], seed: 2 }, { at: [21.4, -0.6, 16.4], size: [2.2, 1.7, 1.9], seed: 3 }, { at: [16.4, -0.5, 15.1], size: [1.0, 0.95, 0.8], seed: 4 },
  { at: [31, 0, -3], size: [4.6, 7, 4.8], seed: 5 }, { at: [-25.5, -0.7, -13.5], size: [2.6, 2.2, 2.2], seed: 6 }, { at: [21.2, -0.4, 11.4], size: [1.1, 0.8, 0.9], seed: 7 }, { at: [13.6, -0.4, 24.5], size: [1.6, 1.5, 1.3], seed: 8 }, { at: [-18, -0.6, 27], size: [1.9, 1.5, 1.6], seed: 9 },
]
/** Stacks out at sea. The one with two humps is what everybody photographs. */
export const STACKS: readonly { at: Vec3; size: Vec3; seed: number; trees?: number }[] = [
  { at: [74, -3, 150], size: [17, 25, 13], seed: 11 }, { at: [97, -3, 158], size: [15, 32, 14], seed: 12, trees: 5 }, { at: [46, -1, 92], size: [6.4, 13, 6], seed: 13 }, { at: [-66, -2, 138], size: [9, 12, 8], seed: 14 }, { at: [66, -1, 60], size: [9, 17, 9], seed: 15, trees: 3 }, { at: [-104, -3, 210], size: [20, 17, 14], seed: 16, trees: 4 }, { at: [36, -1, 58], size: [2.6, 4.4, 2.6], seed: 17 }, { at: [132, -4, 120], size: [30, 40, 26], seed: 18, trees: 9 },
]
/** The foot of the cliff, from the south round to the north: where, and how high it stands there. */
export const CLIFF: readonly (readonly [x: number, z: number, high: number])[] = [[-86, -34, 3], [-64, -31, 7], [-48, -27, 9.5], [-34, -23, 11], [-20, -21, 12.5], [-9, -19.8, 12.5], [0, -19.4, 11.5], [9, -19.2, 13], [20, -17.6, 14], [29, -13, 15.5], [36, -4, 17], [41, 8, 18.5], [45, 22, 20], [52, 40, 19], [66, 58, 15]]
/** The restaurant on the edge above. */
export const GRILL = { at: [-19, 12.6, -25.5] as Vec3, yaw: 0.16 }

// --- the show at sea ------------------------------------------------------
/** The monsters, where they stand in the water, and how tall they are. All of them our own. */
export const MONSTERS = {
  tsunamona: { at: [21, -1.4, 50] as Vec3, high: 17, size: 1.45, yaw: Math.PI + 0.36 },
  pompadorsal: { at: [-25, -1.4, 52] as Vec3, high: 19, size: 1.4, yaw: Math.PI - 0.40 },
  crabigail: { at: [37.5, 0, 37] as Vec3, high: 9, size: 1.1, yaw: Math.PI + 0.75 },
  kickline: { at: [-2.5, 0.2, 49] as Vec3, high: 7.5, size: 1.3, yaw: Math.PI },
} as const
export type MonsterId = keyof typeof MONSTERS
/** Beach balls, for batting about. */
export const BALLS = { ring: [3, 12] as [number, number], middle: [2, 2] as [number, number] }
/** Whether somebody can stand here: on the sand, or in the drain. */
export const canStand = (x: number, z: number) => (x > WALK.south && x < WALK.north && z > WALK.east && z < WALK.west) || (Math.abs(x) < DRAIN.half - 0.25 && z > DRAIN.tear - 0.6 && z <= WALK.east)
