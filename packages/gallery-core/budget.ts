// Live video decoders are the scarce resource (t-032: "explicit video
// concurrency budget, prioritize visible/near/large screens"). A synchronized
// group shows one video on all its screens through one decoder; every other
// video screen needs its own. Screens over budget fall back to a still and
// say so. Pure: the client measures visibility and distance each few frames.
export type DecoderCandidate = {
  screen: string
  /** Decoder key: 'group:<id>' for a synchronized group, 'screen:<id>' otherwise. */
  key: string
  area: number
  distance: number
  visible: boolean
  /** Tier offered video first (giant, midsize, small). */
  videoFirst: boolean
}
export type DecoderPlan = { live: string[]; suspended: string[]; requested: number }
/** A screen already playing keeps its decoder unless a newcomer matters this much more, so playback does not flicker between screens. */
const HOLD = 1.5

/**
 * Which players' pictures to copy to their screens in this frame. Players that started together come due together:
 * all of them copied at once is one frame far too long and then two with nothing to do, every time. So each frame takes
 * its share of the work, the most overdue first.
 */
export function videosDue<T extends { drawnAt: number; rate: number }>(players: readonly T[], now: number, frameMs: number): T[] {
  const share = Math.max(1, Math.ceil(players.reduce((sum, p) => sum + p.rate, 0) * frameMs / 1000 - 0.01))
  return players.filter(p => now - p.drawnAt >= 1000 / p.rate - frameMs / 2)
    .sort((a, b) => (now - b.drawnAt) * b.rate - (now - a.drawnAt) * a.rate).slice(0, share)
}

export function decoderKey(groupId: string, synchronized: boolean, screen: string) {
  return synchronized ? 'group:' + groupId : 'screen:' + screen
}

export function planDecoders(candidates: readonly DecoderCandidate[], budget: number, previous: ReadonlySet<string> = new Set()): DecoderPlan {
  if (!Number.isInteger(budget) || budget < 0) throw Error('Invalid video budget')
  const score = new Map<string, number>()
  for (const c of candidates) {
    if (!Number.isFinite(c.area) || !Number.isFinite(c.distance) || c.area < 0 || c.distance < 0) throw Error('Invalid decoder candidate')
    // Apparent size: area over distance squared; off-screen and later tiers count for less.
    const s = (c.area / Math.max(1, c.distance) ** 2) * (c.visible ? 1 : 0.05) * (c.videoFirst ? 1 : 0.3)
    score.set(c.key, (score.get(c.key) ?? 0) + s)
  }
  const keys = [...score.keys()]
  const ranked = (held: boolean) => keys.map(key => ({ key, value: score.get(key)! * (held && previous.has(key) ? HOLD : 1) }))
    .sort((a, b) => b.value - a.value || (a.key < b.key ? -1 : 1))
  const live = ranked(true).slice(0, budget).map(r => r.key)
  const chosen = new Set(live)
  return { live, suspended: keys.filter(k => !chosen.has(k)).sort(), requested: keys.length }
}
