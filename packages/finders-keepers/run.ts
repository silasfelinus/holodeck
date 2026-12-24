// One run at an assignment: the time, what has been answered and how it ends. It
// does not know what an answer is made of. A thing given to CHOMP is one ID; a line
// between two stars is two. So hunts with nothing to pick up are scored by the same rules.
import type { Classification, Medal, Outcome } from './contract.ts'

export type Rules = { answers: readonly string[]; /** Seconds, or null. */ window: number | null; /** Wrong answers that end it, or null. */ mistakes: number | null }
/** One name for an answer made of several parts, whichever comes first. */
export const answerOf = (...parts: readonly (string | number)[]) => parts.map(String).sort().join('+')
export type Verdict = 'right' | 'wrong' | 'again' | 'closed'
/** Seconds after the last right answer in which the next one still adds to the streak. */
export const STREAK = 14

export class Run {
  phase: 'ready' | 'running' | 'over' = 'ready'
  paused = false
  seconds = 0
  wrong = 0; cleared = 0; streak = 0; longest = 0
  outcome: Outcome | null = null
  /** Since anything happened, for whoever gets impatient. */
  idle = 0
  readonly found = new Set<string>()
  readonly rules: Rules
  private readonly answers: ReadonlySet<string>
  private since = Infinity
  constructor(rules: Rules) { this.rules = rules; this.answers = new Set(rules.answers) }

  get wanted() { return this.answers.size }
  /** Seconds left, or null when there is no hurry. */
  get left() { return this.rules.window === null ? null : Math.max(0, this.rules.window - this.seconds) }
  /** Wrong answers still allowed, or null. */
  get chances() { return this.rules.mistakes === null ? null : Math.max(0, this.rules.mistakes - this.wrong) }
  get live() { return this.phase === 'running' && !this.paused }

  start() { if (this.phase === 'ready') this.phase = 'running' }
  tick(seconds: number) {
    // A page that slept does not lose the time it slept.
    const dt = Math.min(0.25, Math.max(0, seconds))
    if (!this.live) return
    this.seconds += dt; this.idle += dt; this.since += dt
    if (this.left === 0) this.end('expired')
  }
  /** The clock of a hunt that is run elsewhere: it goes on by itself, and never decides that time is up. */
  follow(seconds: number) {
    if (!this.live) return
    const dt = Math.max(0, seconds)
    this.idle += dt; this.seconds = Math.min(this.seconds + dt, this.rules.window === null ? Infinity : this.rules.window - 0.01)
  }
  answer(answer: string): Verdict {
    if (!this.live) return 'closed'
    if (this.found.has(answer)) return 'again'
    this.idle = 0
    if (!this.answers.has(answer)) {
      this.wrong++; this.streak = 0
      if (this.chances === 0) this.end('struck-out')
      return 'wrong'
    }
    this.found.add(answer)
    this.streak = this.since <= STREAK ? this.streak + 1 : 1
    this.since = 0; this.longest = Math.max(this.longest, this.streak)
    if (this.found.size === this.answers.size) this.end('complete')
    return 'right'
  }
  /** Something that was only in the way is out of it. */
  clear() { if (this.live) { this.cleared++; this.idle = 0 } }
  stirred() { this.idle = 0 }
  end(outcome: Outcome) { if (this.phase !== 'over') { this.phase = 'over'; this.outcome = outcome } }
}

export type Score = { classification: Classification; outcome: Outcome | null; found: number; wrong: number; seconds: number; window: number | null }
const ORDER: readonly Classification[] = ['tutorial', 'easy', 'normal', 'hard', 'expert', 'unreasonable']
/** From time, accuracy and how hard it was. Without a clock there is one medal, for turning up. */
export function medalFor({ classification, outcome, found, wrong, seconds, window }: Score): Medal | null {
  if (outcome !== 'complete' || !found) return null
  if (window === null) return 'bronze'
  const accuracy = found / (found + wrong), share = seconds / window
  if (accuracy === 1 && share <= 0.4 && ORDER.indexOf(classification) >= 2) return 'platinum'
  if (accuracy >= 0.85 && share <= 0.6) return 'gold'
  if (accuracy >= 0.6 && share <= 0.85) return 'silver'
  return 'bronze'
}
export const MEDALS: readonly Medal[] = ['bronze', 'silver', 'gold', 'platinum']
/** The better of two finished runs: medal, then found, then time. */
export function better(a: { medal: Medal | null; found: number; seconds: number }, b: typeof a | null): boolean {
  if (!b) return true
  const rank = (r: typeof a) => r.medal ? MEDALS.indexOf(r.medal) + 1 : 0
  return rank(a) !== rank(b) ? rank(a) > rank(b) : a.found !== b.found ? a.found > b.found : a.seconds < b.seconds
}
