// The Employee Performance Records: what a hunt is worth, which board it goes on,
// and whether it can have gone the way a page says it went. Pure, and used by the
// page and the room service alike.
import type { Challenge, HuntRoom, Medal, Outcome } from './contract.ts'
import { populate } from './place.ts'
import { ROOMS } from './rooms/index.ts'
import { Run, answerOf, medalFor } from './run.ts'
import { answersOf } from './shift.ts'
import { lineOf } from './sky.ts'
import type { PlaySpace, Stance } from './space.ts'

/** Kept apart, because a hand has to walk to a thing that a mouse only points at, and two people have four hands. */
export const BOARDS = ['headset', 'page', 'pair'] as const
export type BoardKind = typeof BOARDS[number]
export type Device = 'headset' | 'page'
export const POINTS = { found: 200, second: 10, wrong: 50 } as const
/** Rows on one board that anybody gets to see. */
export const SHOWN = 8

export type Ended = { outcome: Outcome; found: number; wrong: number; seconds: number; window: number | null }
/** Two hundred for each thing found, ten for each second left once all of them are, fifty off for each thing sent back. */
export function pointsFor({ outcome, found, wrong, seconds, window }: Ended): number {
  const left = outcome === 'complete' && window !== null ? Math.floor(Math.max(0, window - seconds)) : 0
  return Math.max(0, found * POINTS.found + left * POINTS.second - wrong * POINTS.wrong)
}
/** A run that is over, as it is written down. */
export const endedOf = (run: Run): Ended => ({ outcome: run.outcome ?? 'left', found: run.found.size, wrong: run.wrong, seconds: Math.round(Math.min(run.seconds, run.rules.window ?? Infinity) * 10) / 10, window: run.rules.window })
/** A lesson has no clock and no board, and somebody who walks out has nothing to show for it. */
export const counts = ({ outcome, found, window }: Ended) => window !== null && found > 0 && (outcome === 'complete' || outcome === 'expired')

export type Job = { room: string; job: string }
export function jobOf({ room, job }: Job): { room: HuntRoom; challenge: Challenge } | null {
  const found = ROOMS.find(r => r.id === room), challenge = found?.challenges.find(c => c.id === job)
  return found && challenge ? { room: found, challenge } : null
}
/** One row, as the board has it. `mine`: this account is one of them. */
export type RecordRow = { rank: number; names: string[]; mine: boolean; points: number; found: number; wrong: number; seconds: number; medal: Medal | null; seed: number; stance: Stance; at: number }
/** What became of a hunt that was handed in. `rank` is where that person or pair stands now; `best`: this was their best yet. */
export type Filed = Job & { board: BoardKind; points: number; rank: number; of: number; best: boolean }

/** What a page hands in after a hunt it ran by itself: when CHOMP was given what, in seconds on the clock. A line between two stars is one number (`lineCode`). */
export type Receipt = Job & { seed: number; space: PlaySpace; device: Device; seconds: number; outcome: 'complete' | 'expired'; fed: [number, number][] }
/** Two hands can hand over two things at once, but not a third in the same moment. */
const QUICKEST = 0.1
/**
 * Plays a receipt again: the same room from its seed, the same things at the same
 * times. Answers with what it really came to, or null when it cannot have been so.
 * `lasted` is how long the hunt took by somebody else's clock.
 */
export function replay(receipt: Receipt, lasted: number): (Ended & { medal: Medal | null }) | null {
  const job = jobOf(receipt), { fed, seconds, outcome } = receipt
  if (!job || job.challenge.window === null || lasted < seconds - 1.5) return null
  const { room, challenge } = job, pop = populate(room, challenge, receipt.space, receipt.seed), window = challenge.window!
  const kinds = new Map(room.items.map(item => [item.id, item]))
  const run = new Run({ answers: answersOf(pop), window, mistakes: challenge.mistakes })
  run.start()
  const until = (time: number) => { while (run.live && run.seconds < time - 1e-6) run.tick(Math.min(0.2, time - run.seconds)) }
  for (const [i, [time, id]] of fed.entries()) {
    const thing = pop.things[id], line = pop.sky && lineOf(id)
    if ((line ? line[0] === line[1] || line.some(star => !pop.sky!.stars[star]) : !thing || kinds.get(thing.item)!.cover) || time < (fed[i - 1]?.[0] ?? 0) || time < (fed[i - 2]?.[0] ?? -1) + QUICKEST || time > window) return null
    until(time)
    // Nothing is handed in twice, and nothing after it was over.
    if (run.answer(line ? answerOf(...line) : String(id)) === 'closed' || run.found.size + run.wrong !== i + 1) return null
  }
  until(outcome === 'expired' ? window + 0.2 : seconds)
  if (run.outcome !== outcome || Math.abs(run.seconds - seconds) > 0.5) return null
  const ended = endedOf(run)
  return { ...ended, medal: medalFor({ ...ended, classification: challenge.classification }) }
}
