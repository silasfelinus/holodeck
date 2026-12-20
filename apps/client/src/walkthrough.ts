// The Serendipity test walkthrough's state: which step the owner is on, their
// answers, and what still has to reach Kind Robots. No DOM and no renderer;
// the tablet page and the flat panel both draw `view()` and call `activate()`.
// Every answer is sent the moment it is given and kept in a queue until Kind
// Robots confirms it, so nothing waits on a separate save.
import { WALKTHROUGH_ID } from '../../../packages/scene-protocol/walkthrough.ts'
import type { WalkAnswer, WalkAnswerInput, WalkDevice, WalkReport, WalkStage, WalkStageInput, WalkState, WalkVerdict } from '../../../packages/scene-protocol/walkthrough.ts'
import { WALK_OTHER_REASON, WALK_PARTS, WALK_SCRIPT_VERSION, WALK_STEPS } from './walkthroughScript.ts'
import type { WalkGo, WalkStep } from './walkthroughScript.ts'

export type WalkTransport = {
  available(): boolean
  load(): Promise<WalkState>
  answer(input: WalkAnswerInput): Promise<WalkAnswer>
  stage(input: WalkStageInput): Promise<WalkStage | null>
  report(total: number): Promise<WalkReport>
}
/**
 * Why the walkthrough could not load, for the page's build stamp: `route` is
 * an address that does not reach a current room service (an old one, or a
 * proxy that leaves the path out), `service` is a room service that could not
 * get an answer from Kind Robots, `network` is no answer at all.
 */
export type WalkFault = 'route' | 'service' | 'network'
export const WALK_FAULT_NOTE: Record<WalkFault, string> = {
  route: 'walkthrough: not reachable at this address, rerun holodeck-up',
  service: 'walkthrough: Kind Robots did not answer',
  network: 'walkthrough: no answer from the room service',
}
/** `forbidden` means Kind Robots says this account is not the owner. */
export class WalkTransportError extends Error {
  readonly code: 'forbidden' | 'unavailable'
  readonly fault: WalkFault
  constructor(code: WalkTransportError['code'], fault: WalkFault = 'network') { super('Walkthrough ' + code); this.code = code; this.fault = fault }
}

export type WalkScreen = 'step' | 'reasons' | 'results'
export type WalkAction = 'walk-pass' | 'walk-problem' | 'walk-skip' | 'walk-back' | 'walk-next' | 'walk-go' | 'walk-results' |
  'walk-steps' | 'walk-first-open' | 'walk-send' | 'walk-cancel' | 'walk-reason-0' | 'walk-reason-1' | 'walk-reason-2' | 'walk-reason-3'
export function isWalkAction(action: unknown): action is WalkAction {
  return typeof action === 'string' && /^walk-(pass|problem|skip|back|next|go|results|steps|first-open|send|cancel|reason-[0-3])$/.test(action)
}

// Tablet layout, in the 768 x 512 texture's pixels. Drawing and hit testing share it.
export type WalkRect = { x: number; y: number; width: number; height: number }
export const WALK_ENTRY: WalkRect = { x: 32, y: 18, width: 330, height: 54 }
export const WALK_BUTTONS: Record<WalkScreen, Partial<Record<WalkAction, WalkRect>>> = {
  step: {
    'walk-pass': { x: 32, y: 376, width: 224, height: 54 },
    'walk-problem': { x: 272, y: 376, width: 224, height: 54 },
    'walk-skip': { x: 512, y: 376, width: 224, height: 54 },
    'walk-back': { x: 32, y: 440, width: 84, height: 46 },
    'walk-go': { x: 124, y: 440, width: 332, height: 46 },
    'walk-results': { x: 464, y: 440, width: 180, height: 46 },
    'walk-next': { x: 652, y: 440, width: 84, height: 46 },
  },
  reasons: {
    'walk-reason-0': { x: 32, y: 200, width: 704, height: 50 },
    'walk-reason-1': { x: 32, y: 258, width: 704, height: 50 },
    'walk-reason-2': { x: 32, y: 316, width: 704, height: 50 },
    'walk-reason-3': { x: 32, y: 374, width: 704, height: 50 },
    'walk-cancel': { x: 32, y: 440, width: 704, height: 46 },
  },
  results: {
    'walk-first-open': { x: 32, y: 376, width: 344, height: 54 },
    'walk-send': { x: 392, y: 376, width: 344, height: 54 },
    'walk-steps': { x: 32, y: 440, width: 704, height: 46 },
  },
}
export function walkActionAt(screen: WalkScreen, x: number, y: number): WalkAction | null {
  for (const [action, rect] of Object.entries(WALK_BUTTONS[screen]))
    if (x >= rect.x && x < rect.x + rect.width && y >= rect.y && y < rect.y + rect.height) return action as WalkAction
  return null
}

export type WalkSaved = { verdict: WalkVerdict; choice: string | null; note: string | null; saved: boolean }
export type WalkView = {
  /** Kind Robots has answered that this account is the owner. */
  available: boolean
  status: 'off' | 'loading' | 'ready' | 'denied' | 'unavailable'
  /** Set while `status` is `unavailable`: what stood in the way. */
  fault: WalkFault | null
  screen: WalkScreen
  index: number
  total: number
  step: WalkStep
  part: string
  answer: WalkSaved | null
  /** Answers given here that Kind Robots has not confirmed yet. */
  unsent: number
  message: string
  counts: { pass: number; problem: number; skip: number; left: number }
  problems: { title: string; choice: string | null }[]
  /** The second press of Send files the issue; the first only arms it. */
  sendArmed: boolean
  sending: boolean
  report: WalkReport | null
}
export type WalkHost = {
  build(): string
  device(): WalkDevice
  /** Set the stage inside the Holodeck for this step: open a page, or move the owner. */
  go(go: WalkGo): void
  now?(): number
}

const ARM_MS = 10000
// A load that fails is tried again by itself: Kind Robots can be slow to wake.
export const WALK_RETRY_MS = [5000, 15000, 45000] as const

export class Walkthrough {
  private readonly transport: WalkTransport
  private readonly host: WalkHost
  private readonly steps: readonly WalkStep[]
  private status: WalkView['status'] = 'off'
  private screen: WalkScreen = 'step'
  private index = 0
  private active = false
  private answers = new Map<string, WalkSaved>()
  private queue: WalkAnswerInput[] = []
  private flushing = false
  private message = ''
  private generation = 0
  private loading?: Promise<void>
  private wantStage: string | null | undefined
  private sentStage: string | null | undefined
  private staging = false
  private armedAt = 0
  private sending = false
  private report: WalkReport | null = null
  private fault: WalkFault | null = null
  private retries = 0
  private retry?: ReturnType<typeof setTimeout>
  private listeners = new Set<() => void>()
  constructor(transport: WalkTransport, host: WalkHost, steps: readonly WalkStep[] = WALK_STEPS) {
    if (!steps.length) throw Error('A walkthrough needs steps')
    this.transport = transport; this.host = host; this.steps = steps
  }
  listen(listener: () => void) { this.listeners.add(listener); return () => this.listeners.delete(listener) }
  private changed() { for (const listener of this.listeners) listener() }
  private now() { return this.host.now?.() ?? Date.now() }

  /** The room connection changed: forget what belonged to the last session. */
  reset() {
    this.generation++
    this.status = 'off'; this.screen = 'step'; this.index = 0; this.active = false
    this.answers.clear(); this.queue = []; this.flushing = false; this.message = ''
    this.loading = undefined; this.wantStage = this.sentStage = undefined; this.staging = false
    this.armedAt = 0; this.sending = false; this.report = null
    this.fault = null; this.retries = 0
    clearTimeout(this.retry); this.retry = undefined
    this.changed()
  }
  /** Ask Kind Robots for the saved answers. Safe to call on every connect. */
  refresh(): Promise<void> {
    if (this.loading) return this.loading
    const generation = this.generation
    if (!this.transport.available()) return Promise.resolve()
    if (this.status === 'off') { this.status = 'loading'; this.changed() }
    this.loading = this.transport.load().then(state => {
      if (generation !== this.generation) return
      const first = this.status !== 'ready'
      for (const answer of state.answers) {
        // An answer to an older script is history, not an answer to this step.
        if (answer.scriptVersion !== WALK_SCRIPT_VERSION || this.queue.some(q => q.stepId === answer.stepId)) continue
        this.answers.set(answer.stepId, { verdict: answer.verdict, choice: answer.choice, note: answer.note, saved: true })
      }
      this.status = 'ready'; this.fault = null; this.retries = 0
      if (first) this.resume()
      this.changed()
      void this.flush()
    }, error => {
      if (generation !== this.generation) return
      if (this.status !== 'ready') {
        const denied = error instanceof WalkTransportError && error.code === 'forbidden'
        this.status = denied ? 'denied' : 'unavailable'
        this.fault = denied ? null : error instanceof WalkTransportError ? error.fault : 'network'
        const wait = denied ? undefined : WALK_RETRY_MS[this.retries]
        if (wait !== undefined) {
          this.retries++
          clearTimeout(this.retry)
          this.retry = setTimeout(() => { if (generation === this.generation && this.status === 'unavailable') void this.refresh() }, wait)
          // A page that is closing, or a test, is not kept alive for a retry.
          ;(this.retry as { unref?: () => void }).unref?.()
        }
      }
      this.changed()
    }).finally(() => { if (generation === this.generation) this.loading = undefined })
    return this.loading
  }
  private firstOpen() { return this.steps.findIndex(step => !this.answers.has(step.id)) }
  private resume() {
    const open = this.firstOpen()
    if (open < 0) this.screen = 'results'
    else { this.index = open; this.screen = 'step' }
  }

  /** The owner opened the walkthrough: from now on the Serendipity page follows the step. */
  open() {
    this.active = true
    if (this.status === 'off' || this.status === 'unavailable') void this.refresh()
    this.follow()
    this.changed()
  }
  private get step() { return this.steps[this.index]! }
  private follow(force = false) {
    if (!this.active || this.status !== 'ready') return
    this.wantStage = this.screen === 'results' ? null : this.step.id
    if (force) this.sentStage = undefined
    void this.sendStage()
  }
  // Only the newest step matters; an unchanged step is never sent twice,
  // because each send makes the Serendipity page set its panel again.
  private async sendStage() {
    if (this.staging) return
    this.staging = true
    const generation = this.generation
    try {
      while (generation === this.generation && this.wantStage !== this.sentStage && this.transport.available()) {
        const want = this.wantStage
        const step = this.steps.find(candidate => candidate.id === want)
        const input: WalkStageInput = step
          ? { walkthrough: WALKTHROUGH_ID, stepId: step.id, title: step.title, instruction: step.text,
            panel: step.page?.panel ?? null, mode: step.page?.mode ?? null, voice: step.page?.voice === true }
          : { walkthrough: WALKTHROUGH_ID, stepId: null }
        try { await this.transport.stage(input) } catch { break }
        if (generation === this.generation) this.sentStage = want
      }
    } finally { if (generation === this.generation) this.staging = false }
  }

  private goTo(index: number) {
    this.index = Math.max(0, Math.min(this.steps.length - 1, index))
    this.screen = 'step'
    this.message = ''
    this.follow()
  }
  private record(verdict: WalkVerdict, choice: string | null, note: string | null) {
    if (this.status !== 'ready') return
    const step = this.step
    const text = note?.trim().slice(0, 500) || null
    this.answers.set(step.id, { verdict, choice, note: text, saved: false })
    this.queue = this.queue.filter(queued => queued.stepId !== step.id)
    this.queue.push({ walkthrough: WALKTHROUGH_ID, scriptVersion: WALK_SCRIPT_VERSION, stepId: step.id, title: step.title,
      verdict, choice, note: text, device: this.host.device(), build: this.host.build() })
    this.report = null
    if (this.index < this.steps.length - 1) this.goTo(this.index + 1)
    else { this.screen = 'results'; this.follow() }
    void this.flush()
  }
  /** Send queued answers in order. A failure keeps them queued for the next press or reconnect. */
  async flush() {
    if (this.flushing || this.status !== 'ready') return
    this.flushing = true
    const generation = this.generation
    try {
      while (generation === this.generation && this.queue.length && this.transport.available()) {
        const next = this.queue[0]!
        try { await this.transport.answer(next) }
        catch {
          if (generation === this.generation) { this.message = 'Not saved yet. It will try again on your next press.'; this.changed() }
          return
        }
        if (generation !== this.generation) return
        // A newer answer to the same step may have replaced this one while it was in flight.
        if (this.queue[0] === next) {
          this.queue.shift()
          const held = this.answers.get(next.stepId)
          if (held && !this.queue.some(queued => queued.stepId === next.stepId)) held.saved = true
        }
        if (!this.queue.length) this.message = ''
        this.changed()
      }
    } finally { if (generation === this.generation) this.flushing = false }
  }

  /** `note` is only offered where typing is easy (the flat page). */
  activate(action: WalkAction, note: string | null = null) {
    if (this.status !== 'ready') { if (this.status !== 'loading') void this.refresh(); return }
    if (action !== 'walk-send') this.armedAt = 0
    if (action === 'walk-pass') this.record('pass', null, note)
    else if (action === 'walk-skip') this.record('skip', null, note)
    else if (action === 'walk-problem') this.screen = 'reasons'
    else if (action === 'walk-cancel') this.screen = 'step'
    else if (action.startsWith('walk-reason-')) {
      if (this.screen !== 'reasons') return
      const choice = Number(action.slice(12))
      this.record('problem', choice < 3 ? this.step.problems[choice]! : WALK_OTHER_REASON, note)
    }
    else if (action === 'walk-back') this.goTo(this.index - 1)
    else if (action === 'walk-next') { if (this.index < this.steps.length - 1) this.goTo(this.index + 1); else { this.screen = 'results'; this.follow() } }
    else if (action === 'walk-results') { this.screen = 'results'; this.follow() }
    else if (action === 'walk-steps') this.goTo(this.index)
    else if (action === 'walk-first-open') { const open = this.firstOpen(); this.goTo(open < 0 ? 0 : open) }
    else if (action === 'walk-go') {
      // Send the step to the Serendipity page again, then set the Holodeck's own stage.
      this.follow(true)
      if (this.step.go && (this.step.go.open || this.step.go.spot)) this.host.go(this.step.go)
    }
    else if (action === 'walk-send') void this.send()
    void this.flush()
    this.changed()
  }
  // Filing the results is the one thing here other people can see (an issue
  // on the Kind Robots repository), so it takes a second, deliberate press.
  private async send() {
    if (this.sending || this.queue.length || !this.answers.size) return
    if (!this.armedAt || this.now() - this.armedAt > ARM_MS) { this.armedAt = this.now(); return }
    this.armedAt = 0
    this.sending = true
    this.message = ''
    this.changed()
    const generation = this.generation
    try {
      const report = await this.transport.report(this.steps.length)
      if (generation !== this.generation) return
      this.report = report
      this.message = 'Sent to the agents as issue #' + report.number + '.'
    } catch {
      if (generation === this.generation) this.message = 'Could not send the results. The answers themselves are saved.'
    } finally {
      if (generation === this.generation) { this.sending = false; this.changed() }
    }
  }

  view(): WalkView {
    const step = this.step
    const held = [...this.answers.entries()].filter(([id]) => this.steps.some(candidate => candidate.id === id))
    const count = (verdict: WalkVerdict) => held.filter(([, answer]) => answer.verdict === verdict).length
    return {
      available: this.status === 'ready', status: this.status, fault: this.status === 'unavailable' ? this.fault : null, screen: this.screen, index: this.index, total: this.steps.length,
      step, part: WALK_PARTS[step.part], answer: this.answers.get(step.id) ?? null, unsent: this.queue.length, message: this.message,
      counts: { pass: count('pass'), problem: count('problem'), skip: count('skip'), left: this.steps.length - held.length },
      problems: this.steps.flatMap(candidate => {
        const answer = this.answers.get(candidate.id)
        return answer?.verdict === 'problem' ? [{ title: candidate.title, choice: answer.choice }] : []
      }),
      sendArmed: this.armedAt > 0 && this.now() - this.armedAt <= ARM_MS, sending: this.sending, report: this.report,
    }
  }
}

/** One line for an answer, wherever it is shown. */
export function walkAnswerLabel(answer: WalkSaved | null): string {
  if (!answer) return 'Not answered yet'
  const what = answer.verdict === 'pass' ? 'Works' : answer.verdict === 'skip' ? 'Skipped' : 'Problem' + (answer.choice ? ': ' + answer.choice : '')
  return what + (answer.saved ? ' · saved' : ' · saving…')
}
