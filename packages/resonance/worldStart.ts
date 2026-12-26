// What a device begins with in the music worlds (Conductor resonance-worlds t-025):
// how much drifts and grows, how the corners of the view are drawn, and the headset's
// rate. It comes from the speed test and from nowhere else. A device goes by its own
// test once somebody has said "use what it held", and until then by DEVICE_STARTS.
import type { SpeedResult } from '../gallery-core/speedTest.ts'
import { FLOOR_RATE } from './worldSpeed.ts'
import type { WorldStart } from './worldSpeed.ts'

export const WORLD_START_KEY = 'holodeck.world-start'
/**
 * What a headset begins with that has not been tested itself. Each row is copied from a test on a real one:
 * `node tools/speed-results.mjs` prints it ready to paste. There has been none yet, so what the worlds
 * were built with still holds: on a Quest 2 a step less of what drifts and grows, and softer corners in the ocean and the club.
 */
export const DEVICE_STARTS: Partial<Record<SpeedResult['device'], WorldStart>> = {}

export function parseWorldStart(value: unknown): WorldStart | null {
  const row = value as WorldStart | null
  if (!row || typeof row !== 'object' || !row.detail || typeof row.detail !== 'object' || !Array.isArray(row.corners) || !(row.rate === null || row.rate === FLOOR_RATE)) return null
  const id = (v: unknown): v is string => typeof v === 'string' && /^[a-z][a-z0-9-]{1,31}$/.test(v), detail = Object.entries(row.detail)
  if (detail.some(([world, level]) => !id(world) || ![0, 1, 2, 3].includes(level)) || !row.corners.every(id)) return null
  return { detail: Object.fromEntries(detail), corners: [...row.corners], rate: row.rate }
}
