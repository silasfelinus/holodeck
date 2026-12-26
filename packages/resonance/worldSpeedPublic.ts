// What of a speed test anybody may read (Conductor resonance-worlds t-025; the owner's
// yes, 2026-12-26: "headset model, frame rates and Holodeck version" on a public page of
// his site). Everything here is made anew from those three and nothing is passed on: no
// account, room, name, time, screen size, song or setting. test/speed-page.test.ts says so.
import type { SpeedResult } from '../gallery-core/speedTest.ts'
import { exact } from '../gallery-core/screens.ts'
import { FLOOR_RATE, SPEED_WORLDS, bothPlayed, stepOf, suggestedStart } from './worldSpeed.ts'
import type { WorldMeasure, WorldSpeedResult, WorldStart } from './worldSpeed.ts'

export const SPEED_PAGE = '/speed-results.json'
const HEADSETS = { quest2: 'Quest 2', quest3: 'Quest 3' } as const
type Known = keyof typeof HEADSETS
/** Frames a second: on average, and over the slowest frame in twenty. `step` is what they are of: a world, a preset, and what was turned down. */
export type PublicRate = { step: string; fps: number; slowest: number }
export type PublicSpeed = { headset: string; version: string; asked: number; own: number; rates: PublicRate[] }
const SHOWN = 10
const round = (v: number) => Math.round(v * 10) / 10
const knownStep = (id: string) => { const step = stepOf(id); return !!step && SPEED_WORLDS.some(w => w.id === step.world) }

/** Null for a test that says nothing of how fast a headset is: on a page, in silence, with less moving, or without both sisters. */
export function publicSpeed(result: WorldSpeedResult): PublicSpeed | null {
  if (!Object.hasOwn(HEADSETS, result.device) || !result.immersive || !result.song || result.reduced || !bothPlayed(result)) return null
  return {
    headset: HEADSETS[result.device as Known], version: /^[0-9a-f]{7,40}$/.test(result.build) ? result.build : 'unknown', asked: result.target, own: result.own,
    rates: result.steps.filter(m => knownStep(m.id)).map(({ id, fps, slow }) => ({ step: id, fps: round(fps), slowest: slow > 0 ? round(Math.min(fps, 1000 / slow)) : 0 })),
  }
}
/** The page: the newest first, and not when. */
export const speedPage = (results: readonly WorldSpeedResult[]) => ({ tests: [...results].sort((a, b) => a.at < b.at ? 1 : -1).flatMap(r => publicSpeed(r) ?? []).slice(0, SHOWN) })

export function parseSpeedPage(value: unknown): PublicSpeed[] {
  const { tests } = exact(value, ['tests'], 'speed page')
  if (!Array.isArray(tests) || tests.length > SHOWN) throw Error('Invalid speed page')
  const rate = (v: unknown) => { if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 1000) throw Error('Invalid speed page'); return v }
  return tests.map(raw => {
    const row = exact(raw, ['headset', 'version', 'asked', 'own', 'rates'], 'speed page')
    if (!Object.values(HEADSETS).includes(row.headset as never) || typeof row.version !== 'string' || !/^([0-9a-f]{7,40}|unknown)$/.test(row.version) || !Array.isArray(row.rates) || row.rates.length > 200) throw Error('Invalid speed page')
    return { headset: row.headset as string, version: row.version, asked: rate(row.asked), own: rate(row.own), rates: row.rates.map(r => {
      const { step, fps, slowest } = exact(r, ['step', 'fps', 'slowest'], 'speed page')
      if (typeof step !== 'string' || !knownStep(step)) throw Error('Invalid speed page')
      return { step, fps: rate(fps), slowest: rate(slowest) }
    }) }
  })
}
/**
 * What a kind of headset begins with, by the page alone. How many frames came late is not on it, so smooth is a little
 * stricter here than in the test itself: the average as there, and even the slowest one in twenty hardly late.
 */
export function startFromPage(test: PublicSpeed): { device: Known; start: WorldStart } | null {
  const device = (Object.keys(HEADSETS) as Known[]).find(id => HEADSETS[id] === test.headset)
  const steps = test.rates.map(({ step, fps, slowest }) => {
    const target = stepOf(step)!.kind === 'own' ? test.own : test.asked, verdict = fps >= target * 0.95 && slowest >= target * 0.8 ? 'smooth' : 'slow'
    return { id: step, fps, verdict } as WorldMeasure
  })
  const start = device && suggestedStart({ immersive: true, song: true, reduced: false, target: test.asked || FLOOR_RATE, own: test.own, steps } as unknown as WorldSpeedResult & { device: SpeedResult['device'] })
  return start ? { device, start } : null
}
