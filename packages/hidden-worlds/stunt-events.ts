// Canonical gameplay events for scoring and replay. Rendered pose names are
// intentionally not used as evidence that a move was attempted or completed.
export const STUNT_MOVES = {
  'jump': 'floor', 'double-jump': 'air', 'chain-jump': 'floor', 'triple-jump': 'air',
  'slide': 'floor', 'air-flip': 'air', 'crouch-backflip': 'floor',
  'somersault': 'floor', 'cartwheel': 'floor', 'front-handspring': 'floor', 'back-handspring': 'floor',
  'wall-bounce': 'wall', 'wall-run': 'wall', 'wall-kick-off': 'wall',
  'rope-balance': 'rope', 'rope-transfer-flip': 'rope',
  'trapeze-catch': 'trapeze', 'trapeze-swing': 'trapeze', 'trapeze-release': 'trapeze',
  'pole-grab': 'pole', 'pole-climb': 'pole', 'pole-slide': 'pole', 'pole-dismount': 'pole',
  'swim': 'water', 'dive': 'water', 'resurface': 'water',
  'spring-rebound': 'pad', 'cannon-launch': 'cannon',
  'machine-launch': 'machine', 'bumper-bounce': 'machine', 'flipper-shot': 'machine', 'target-hit': 'machine',
} as const

export type StuntMove = keyof typeof STUNT_MOVES
export type StuntSurface = 'floor' | 'platform' | 'ramp' | 'crash-pad' | 'spring-mat' | 'rope'
type Timeline = { run: number; tick: number }
type Attempt = Timeline & { attempt: number }
type MoveAction = Attempt & { move: StuntMove }
type InvalidReason = 'rejected' | 'interrupted' | 'lost-contact' | 'wipeout'
type Origin = 'player' | 'gameplay' | 'preview'
export type StuntEvent =
  | (MoveAction & { type: 'start' | 'complete' })
  | (MoveAction & { type: 'invalid'; reason: InvalidReason })
  | (Timeline & { type: 'landing'; contact: number; surface: StuntSurface })

export type StuntSignal =
  | (MoveAction & { type: 'attempt'; origin: Origin; accepted: boolean })
  | (Attempt & { type: 'complete'; origin: Origin })
  | (Attempt & { type: 'invalidate'; origin: Origin; reason: Exclude<InvalidReason, 'rejected'> })
  | (Timeline & { type: 'land'; origin: Origin; contact: number; surface: StuntSurface })

const validId = (n: number) => Number.isSafeInteger(n) && n >= 0
const SURFACES: ReadonlySet<StuntSurface> = new Set(['floor','platform','ramp','crash-pad','spring-mat','rope'])
const MAX_ACTIVE = 8

export class StuntEventJournal {
  private round = 0
  private lastTick = -1
  private lastAttempt = -1
  private lastContact = -1
  private landingTick = -1
  private readonly active = new Map<number, StuntMove>()

  get run() { return this.round }

  reset(): number {
    this.round++
    this.lastTick = this.lastAttempt = this.lastContact = this.landingTick = -1
    this.active.clear()
    return this.round
  }

  // One call per authoritative input or collision edge. No pose sampling or
  // wall-clock timestamps, so fixed input/contact replays produce equal receipts.
  record(signal: StuntSignal): StuntEvent | undefined {
    if ((signal.origin !== 'player' && signal.origin !== 'gameplay') ||
        signal.run !== this.round || !validId(signal.tick) || signal.tick < this.lastTick) return
    const { run, tick } = signal
    let event: StuntEvent
    switch (signal.type) {
      case 'attempt': {
        const { attempt, move } = signal
        if (!validId(attempt) || attempt <= this.lastAttempt || !Object.hasOwn(STUNT_MOVES, move)) return
        const accepted = signal.accepted && this.active.size < MAX_ACTIVE
        this.lastAttempt = attempt
        if (accepted) {
          this.active.set(attempt, move)
          event = {type:'start',run,tick,attempt,move}
        } else event = {type:'invalid',run,tick,attempt,move,reason:'rejected'}
        break
      }
      case 'complete':
      case 'invalidate': {
        const { attempt } = signal
        const move = this.active.get(attempt)
        if (!move) return
        this.active.delete(attempt)
        event = signal.type === 'complete'
          ? {type:'complete',run,tick,attempt,move}
          : {type:'invalid',run,tick,attempt,move,reason:signal.reason}
        break
      }
      case 'land': {
        const { contact, surface } = signal
        if (!validId(contact) || contact <= this.lastContact || tick === this.landingTick || !SURFACES.has(surface)) return
        this.lastContact = contact
        this.landingTick = tick
        event = {type:'landing',run,tick,contact,surface}
        break
      }
    }
    this.lastTick = tick
    return event
  }
}
