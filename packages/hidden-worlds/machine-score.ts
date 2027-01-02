// Machine tricks go through the game's one score engine, on the run's own clock.
import { StuntEventJournal } from './stunt-events.ts'
import { StuntScore } from './stunt-score.ts'
import type { MachineRun } from './machine-run.ts'

export class MachineTally {
  private readonly journal = new StuntEventJournal()
  private readonly score = new StuntScore()
  private attempt = 0
  constructor() { this.reset() }
  /** A retry is a new run: late reports from the old one are refused by the engine. */
  reset() { this.attempt = 0; this.score.reset(this.journal.reset()) }
  take(run: MachineRun) {
    const tick = run.tick, round = this.journal.run
    for (const move of run.earned()) {
      const attempt = this.attempt++
      for (const signal of [
        { type: 'attempt', origin: 'gameplay', accepted: true, run: round, tick, attempt, move },
        { type: 'complete', origin: 'gameplay', run: round, tick, attempt },
      ] as const) {
        const event = this.journal.record(signal)
        if (event) this.score.record(event)
      }
    }
  }
  snapshot() { return this.score.snapshot() }
}
