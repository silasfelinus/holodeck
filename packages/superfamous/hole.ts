// A black hole small enough to throw (owner direction 2026-12-24: "beast mode is boring
// and needs to be replaced", "The cat summoning power is silly but we need something
// else"). It hangs where it was thrown, drags in whatever is loose, and has had too much
// in a few seconds. People and animals are too well rooted for it: whoever asks what to
// pull leaves them out. Pure numbers in the city's metres and seconds.
import type { Vec3 } from './plan.ts'
import type { Solids } from './solids.ts'

/** `grows`: seconds in the hand until it is as large as it gets. `eats`: how near is gone. `merges`: how near two are one. */
export const HOLE = { most: 2, least: 0.4, grows: 1.1, reach: 13, eats: 0.75, flies: 0.8, lasts: 5, herd: 3.4, burps: 0.55, merges: 5, largest: 1.7, spits: 18 }
export type Hole = { id: number; at: Vec3; way: Vec3; size: number; mood: 'flies' | 'open' | 'burps'; since: number; until: number; eaten: number }
export type HoleEvent = { kind: 'opens' | 'merges' | 'burps' | 'bursts'; hole: Hole }
export const sizeOf = (held: number) => HOLE.least + (1 - HOLE.least) * Math.min(1, held / HOLE.grows)
/** How large it looks: it snaps open, wobbles, and swells before it bursts. */
export function widthOf(hole: Hole, now: number): number {
  const t = now - hole.since
  if (hole.mood === 'flies') return hole.size * 0.3
  if (hole.mood === 'burps') return hole.size * (1 + Math.sin(t * 40) * 0.08 + t / HOLE.burps * 0.55)
  return hole.size * (0.3 + 0.7 * Math.min(1, t * 4)) * (1 + Math.sin(now * 5) * 0.04 + Math.min(0.3, hole.eaten * 0.03))
}
export class Holes {
  readonly holes: Hole[] = []
  private nextId = 1
  private clock = 0
  /** Leaves a hand: `way` is how fast, in metres a second. */
  throw(at: Vec3, way: Vec3, size: number, now: number, lasts = HOLE.lasts): Hole {
    const hole: Hole = { id: this.nextId++, at: [...at], way: [...way], size, mood: 'flies', since: now, until: lasts, eaten: 0 }
    this.holes.push(hole)
    return hole
  }
  step(now: number, seconds: number, solids: Solids): HoleEvent[] {
    const dt = Math.min(0.05, seconds), events: HoleEvent[] = []
    this.clock = now
    for (const hole of [...this.holes]) {
      if (hole.mood === 'flies') {
        const slow = Math.exp(-dt * 1.4), to = hole.at.map((v, i) => v + hole.way[i]! * dt) as Vec3, hit = solids.trace(hole.at, to, 0.9)
        hole.way = hole.way.map(v => v * slow) as Vec3
        if (!hit) hole.at = to
        if (hit || now - hole.since > HOLE.flies) { hole.at[1] = Math.max(1.1, hole.at[1]); hole.mood = 'open'; hole.since = now; hole.until += now; events.push({ kind: 'opens', hole }) }
        continue
      }
      if (hole.mood === 'open') {
        // Two of them were never going to keep apart.
        const other = this.holes.find(o => o !== hole && o.mood === 'open' && Math.hypot(o.at[0] - hole.at[0], o.at[1] - hole.at[1], o.at[2] - hole.at[2]) < HOLE.merges * Math.max(1, hole.size))
        if (other) {
          const share = other.size / (other.size + hole.size)
          hole.at = hole.at.map((v, i) => v + (other.at[i]! - v) * share) as Vec3
          hole.size = Math.min(HOLE.largest, Math.hypot(hole.size, other.size) * 1.15); hole.eaten += other.eaten; hole.until = Math.max(hole.until, other.until) + 1
          this.holes.splice(this.holes.indexOf(other), 1)
          events.push({ kind: 'merges', hole })
          break
        }
        if (now > hole.until) { hole.mood = 'burps'; hole.since = now; events.push({ kind: 'burps', hole }) }
      } else if (now - hole.since > HOLE.burps) { this.holes.splice(this.holes.indexOf(hole), 1); events.push({ kind: 'bursts', hole }) }
    }
    // One more than it can keep up with: the oldest has had enough.
    const open = this.holes.filter(h => h.mood !== 'burps')
    if (open.length > HOLE.most) open[0]!.until = open[0]!.mood === 'open' ? Math.min(open[0]!.until, now) : 0
    return events
  }
  /** Which hole has hold of something here, nearest first for its size. */
  over(at: Vec3): Hole | null {
    let best: Hole | null = null, most = 1
    for (const hole of this.holes) { if (hole.mood !== 'open') continue; const far = Math.hypot(hole.at[0] - at[0], hole.at[1] - at[1], hole.at[2] - at[2]) / (HOLE.reach * hole.size); if (far < most) { most = far; best = hole } }
    return best
  }
  /** Drags something that is at `at` round and in, for `seconds`. Moves `at`; true once it is gone. */
  drag(hole: Hole, at: Vec3, seconds: number, heavy = 1): boolean {
    const dt = Math.min(0.05, seconds), d = hole.at.map((v, i) => v - at[i]!) as Vec3, far = Math.hypot(...d) || 1e-3, near = Math.max(0, 1 - far / (HOLE.reach * hole.size)), pace = (2.5 + 26 * near * near) / heavy
    if (far < HOLE.eats * hole.size + pace * dt) { at[0] = hole.at[0]; at[1] = hole.at[1]; at[2] = hole.at[2]; return true }
    // Round it as it goes in, as water goes down a drain.
    const flat = Math.hypot(d[0], d[2]) || 1, round = pace * 0.75 * Math.min(1, far / 2)
    at[0] += (d[0] / far * pace + d[2] / flat * round) * dt; at[1] += d[1] / far * pace * dt; at[2] += (d[2] / far * pace - d[0] / flat * round) * dt
    return false
  }
  clear() { this.holes.length = 0 }
}
/** Where the `n`th of `all` that come out of it again go, and how fast. */
export function spat(n: number, all: number): Vec3 {
  const a = n / Math.max(1, all) * Math.PI * 2 + n * 0.7
  return [Math.sin(a) * HOLE.spits, 7 + (n * 5) % 6, Math.cos(a) * HOLE.spits]
}
