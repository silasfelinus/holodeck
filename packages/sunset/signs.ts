// The beach's signs (Conductor resonance-worlds t-033): where each stands, which way it looks and
// what it says, and the wood they are nailed to. sunsetSigns.ts paints them.
import { Kit, LIT, NONE, TONES, blend, paint } from './kit.ts'
import type { Kitted } from './kit.ts'
import { RESORT_CONSOLE, BINGO, BOOTH, CABANA, CABANAS, DRAIN, GRILL, RADIO, TOWER, boothPoint } from './plan.ts'
import type { Vec3 } from './plan.ts'

/** `yaw`: which way it looks. `ground`, `ink` and `edge` are its colours; `lines` are drawn as large as they fit, the first the largest. */
export type Sign = { id: string; at: Vec3; yaw: number; wide: number; high: number; lines: readonly string[]; ground: string; ink: string; edge: string; neon?: boolean }
const T = TONES, S = Math.PI
const fromGrill = ([x, y, z]: Vec3): Vec3 => { const s = Math.sin(GRILL.yaw), c = Math.cos(GRILL.yaw); return [GRILL.at[0] + x * c + z * s, GRILL.at[1] + y, GRILL.at[2] - x * s + z * c] }
export const ARCH = { z: -12.9, half: 3.45, high: 3.45 }
export const RULES = { at: [-4.7, 1.42, -13.3] as Vec3, yaw: S - 0.42 }
/** Three ways to have the place, and two things to ask of it. */
export const POST = { at: [RADIO.at[0] + 1.75, 1.2, RADIO.at[2] + 0.35] as Vec3, yaw: S + 0.62, width: 0.92, high: 1.24 }
/** What the caller has drawn, over his head. */
export const CALLS = { at: [BINGO.caller[0], 2.52, BINGO.caller[2] + 0.95] as Vec3, yaw: S, width: 2.9, high: 1.45 }
export const LAST_SONG = { at: [RESORT_CONSOLE.at[0] - 0.15, 1.75, RESORT_CONSOLE.at[2]] as Vec3, yaw: -Math.PI / 2, width: 1.36, high: 0.49 }
export const OUT = { at: [0, DRAIN.high + 1.62, DRAIN.at[2] + 1.5] as Vec3, yaw: 0, width: 2.7, high: 0.52 }
export const SIGNS: readonly Sign[] = [
  { id: 'title', at: [0, ARCH.high, ARCH.z - 0.07], yaw: S, wide: 6.5, high: 1.16, lines: ['NUCLEAR SUNSET', 'A STATE BEACH. ASK IT WHICH STATE.'], ground: '#0d6d78', ink: '#fff1cf', edge: '#ff5a7d', neon: true },
  { id: 'rules', at: RULES.at, yaw: RULES.yaw, wide: 1.5, high: 1.75, lines: ['BEACH RULES', '1. No running.', '2. No running FROM them.', '3. Glowing is free. Dimming is $2.', '4. Extra arms must be supervised.', '5. After eating, wait one half-life.'], ground: '#fff1cf', ink: '#a3231a', edge: '#0d6d78' },
  { id: 'clam', at: fromGrill([-0.6, 4.75, 4.3]), yaw: GRILL.yaw, wide: 6.4, high: 1.35, lines: ['THE GLOWING CLAM', 'CHOWDER. IT GLOWS BECAUSE IT CARES.'], ground: '#2a1240', ink: '#ff9ac0', edge: '#46e6c8', neon: true },
  { id: 'band', at: boothPoint([0, 3.85, -4.6]), yaw: BOOTH.yaw, wide: 4.6, high: 0.85, lines: ['THE HALF-LIFES'], ground: '#1a1030', ink: '#ffd23f', edge: '#ff3f86', neon: true },
  { id: 'tower', at: [TOWER.at[0], TOWER.high - 0.24, TOWER.at[2] - TOWER.half - 0.10], yaw: S, wide: 2.3, high: 0.46, lines: ['LIFEGUARD. MOSTLY ON DUTY.'], ground: '#d8324f', ink: '#fff', edge: '#fff' },
  { id: 'televisions', at: [15.7, 0.86, 7.4], yaw: S + 0.75, wide: 1.25, high: 0.62, lines: ['DO NOT FEED', 'THE TELEVISIONS'], ground: '#ffd23f', ink: '#2b1330', edge: '#2b1330' },
  ...CABANAS.map(({ id, at, yaw }, i): Sign => ({ id, at: [at[0] + Math.sin(yaw) * 0.08, CABANA.high + 0.18, at[2] + 0.08], yaw, wide: 1.25, high: 0.30, lines: [id.toUpperCase()], ground: ['#d8481f', '#2f52c4', '#4f9f22', '#a3202c', '#c42c86'][i]!, ink: '#fff6d8', edge: '#fff6d8' })),
  { id: 'garden', at: [-30.1, 1.65, -8.5], yaw: Math.PI / 2, wide: 1.8, high: 0.65, lines: ['ISOTOPE GARDEN', 'TOUCH OR SELECT A BLOOM TO PLAY'], ground: '#24143f', ink: '#d0ff73', edge: '#ff5a7d', neon: true },
  { id: 'last-resort', at: [-27, 3.08, 11.62], yaw: Math.PI, wide: 3.6, high: 0.55, lines: ['THE LAST RESORT', 'MUSIC CONSOLE  ·  CINEMA IN SCREEN SETTINGS'], ground: '#172747', ink: '#ffe6af', edge: '#ff5a7d', neon: true },
  { id: 'out', at: OUT.at, yaw: OUT.yaw, wide: OUT.width, high: OUT.high, lines: ['SLIME CITY THIS WAY'], ground: '#2f9f4a', ink: '#eaffc4', edge: '#eaffc4' },
]
/** Posts, an arch over the path with a bulb for every note, and boards to paint on. */
export function signposts(): Kitted {
  const m = new Kit(), wood = paint(T.drift, 0, 0.9)
  for (const s of SIGNS) { m.at(s.at, s.yaw); if (s.id !== 'out' || true) m.block([s.wide + 0.10, s.high + 0.10, 0.06], [0, 0, -0.045], n => paint(blend(T.wood, T.drift, 0.5), 0, n[2] > 0 ? 1 : 0.7)) }
  m.at([-30.1 - 0.13, 0, -8.5]).rod([0, 0, 0], [0, 1.9, 0], 0.055, 7, wood)
  // The arch: two palms' worth of pole, and an arrow that has been pointing at the sun since 1954.
  for (const s of [-1, 1]) { m.at([s * ARCH.half, 0, ARCH.z]).lathe([[0.13, 0], [0.11, 1.4], [0.10, ARCH.high + 0.75]], 9, r => paint(r % 2 ? T.teal : T.cream), () => NONE); m.ball([0, ARCH.high + 0.86, 0], [0.16, 0.16, 0.16], 10, 7, () => paint(T.sunny, 1), () => [LIT.beacon, 0]) }
  for (let i = 0; i < 24; i++) { const x = -3.2 + i * 6.4 / 23; for (const up of [-1, 1]) m.at([x, ARCH.high + up * 0.66, ARCH.z - 0.10]).ball([0, 0, 0], [0.045, 0.045, 0.045], 6, 4, () => paint(i % 2 ? T.sunny : T.cream, 1), () => [(i + (up > 0 ? 0 : 6)) % 12, 0]) }
  m.at([0, 0, 0]).rod([RULES.at[0] - Math.cos(RULES.yaw) * 0.55, 0, RULES.at[2] + Math.sin(RULES.yaw) * 0.55 + 0.08], [RULES.at[0] - Math.cos(RULES.yaw) * 0.55, 2.2, RULES.at[2] + Math.sin(RULES.yaw) * 0.55 + 0.08], 0.06, 7, wood); m.rod([RULES.at[0] + Math.cos(RULES.yaw) * 0.55, 0, RULES.at[2] - Math.sin(RULES.yaw) * 0.55 + 0.08], [RULES.at[0] + Math.cos(RULES.yaw) * 0.55, 2.2, RULES.at[2] - Math.sin(RULES.yaw) * 0.55 + 0.08], 0.06, 7, wood)
  m.at(LAST_SONG.at, LAST_SONG.yaw).block([LAST_SONG.width + 0.05, LAST_SONG.high + 0.05, 0.05], [0, 0, -0.04], () => paint(T.teal))
  // The board of presets, on the end of an old surfboard; and the caller's, on two oars.
  m.at([POST.at[0], 0, POST.at[2]], POST.yaw); m.block([POST.width + 0.12, POST.high + 0.12, 0.05], [0, POST.at[1], -0.05], () => paint(T.teal)); m.rod([0, 0, -0.09], [0, 2.0, -0.09], 0.055, 7, wood)
  m.at([CALLS.at[0], 0, CALLS.at[2]], CALLS.yaw); m.block([CALLS.width + 0.14, CALLS.high + 0.14, 0.06], [0, CALLS.at[1], -0.06], () => paint(T.hot)); for (const s of [-1, 1]) m.rod([s * 1.25, 0, -0.12], [s * 1.25, CALLS.at[1] + 0.95, -0.12], 0.05, 7, wood)
  for (let i = 0; i < 16; i++) m.ball([-1.45 + i * 2.9 / 15, CALLS.at[1] + CALLS.high / 2 + 0.10, 0], [0.04, 0.04, 0.04], 6, 4, () => paint(T.sunny, 1), () => [LIT.bingo, 0])
  { const s = SIGNS.find(q => q.id === 'televisions')!; m.at([s.at[0], 0, s.at[2]], s.yaw).rod([0, 0, -0.1], [0, s.at[1] + 0.2, -0.1], 0.04, 6, wood) }
  for (const s of [-1, 1]) m.at(boothPoint([s * 1.9, 0, -4.72])).rod([0, 0, 0], [0, 4.3, 0], 0.07, 7, wood)
  return m.done()
}
