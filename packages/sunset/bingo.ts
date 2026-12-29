// Beach blanket bingo (Conductor resonance-worlds t-033). A card of twenty-five squares lies on
// the sand; a hermit crab who lives in the machine draws the balls. Whoever stands on a square
// that has been called, or presses it, has marked it. Five in a row, and the whole beach hears.
// Pure, and in no hurry: nothing is lost by walking away.
import { BINGO } from './plan.ts'
import type { Vec3 } from './plan.ts'

export const LETTERS = ['B', 'I', 'N', 'G', 'O'] as const
export const FREE = 12
/** What he says with a ball. The number is in his hand; the rest is his own. */
const CALLS: Readonly<Record<number, string>> = {
  1: 'One sun. Last time I counted', 2: 'Two heads are better', 3: 'Three-eyed gull', 4: 'Before the blast', 5: 'Five arms, high five', 6: 'Six-legged race', 7: 'Lucky, for a mutant', 8: 'Ate the caterer', 9: 'Doctor says benign', 10: 'Ten toes, not each',
  11: 'Legs eleven, thousand', 13: 'We are not superstitious, we are radioactive', 15: 'Minutes of fame', 16: 'Sweet and glowing', 18: 'Holes, one swimsuit', 21: 'Key of the bunker', 22: 'Two little ducks. One of them talks', 25: 'Quarter of a century, half of a life', 29: 'Rise and shine. Mostly shine',
  30: 'Dirty Gertie, decontaminated', 33: 'All the threes, all the knees', 38: 'Atomic weight of my lunch', 40: 'Life begins, again and again', 42: 'The answer. Nobody recalls the question', 44: 'Droopy drawers', 45: 'Records per minute', 50: 'Half a hundred, half a crab', 51: 'Nothing to see in that hangar', 54: 'Clean the floor, it is moving',
  57: 'Varieties of jellyfish', 60: 'Minutes to cool off', 66: 'Clickety click. That is the counter', 69: 'Dude. Nice, and even', 70: 'Three score and tentacle', 75: 'Top of the shop, bottom of the sea',
}
const MORE = ['Hot off the reactor', 'Fresh from the deep', 'Warm to the touch', 'It bounced off a whale', 'Do not lick this one', 'It has your eyes. All three', 'Still ticking', 'Slippery when lit', 'A little more salt', 'Mother would be proud', 'From the bottom of my shell', 'Catch it while it floats'] as const
export const callOf = (ball: number) => CALLS[ball] ?? MORE[ball % MORE.length]!
export const letterOf = (ball: number) => LETTERS[Math.floor((ball - 1) / 15)]!

export type BingoEvent = { kind: 'ball'; ball: number } | { kind: 'stamp'; square: number } | { kind: 'not-yet'; square: number } | { kind: 'bingo'; row: readonly number[] } | { kind: 'card' }
const LINES: readonly (readonly number[])[] = [...[0, 1, 2, 3, 4].map(r => [0, 1, 2, 3, 4].map(c => r * 5 + c)), ...[0, 1, 2, 3, 4].map(c => [0, 1, 2, 3, 4].map(r => r * 5 + c)), [0, 6, 12, 18, 24], [4, 8, 12, 16, 20]]
/** Seconds between two balls while somebody plays, how long a win is feasted, and seconds a called square waits lit. */
export const DRAWS = 4.2, FEAST = 9
export class Bingo {
  readonly card = new Array<number>(25).fill(0)
  readonly called: number[] = []
  readonly stamped = new Array<boolean>(25).fill(false)
  won: readonly number[] | null = null
  /** Games won since somebody came. */
  wins = 0
  /** Goes up whenever a picture of it has to be drawn again. */
  version = 0
  private wait = 1.5; private feast = 0; private on = -1
  private readonly random: () => number
  constructor(random: () => number = Math.random) { this.random = random; this.deal() }
  /** A new card, letters in columns as they should be, and the middle one for nothing. */
  deal() {
    for (let c = 0; c < 5; c++) { const pool = Array.from({ length: 15 }, (_, i) => c * 15 + i + 1); for (let r = 0; r < 5; r++) this.card[r * 5 + c] = pool.splice(Math.floor(this.random() * pool.length), 1)[0]! }
    this.card[FREE] = 0; this.stamped.fill(false); this.stamped[FREE] = true; this.called.length = 0; this.won = null; this.feast = 0; this.wait = 1.5; this.version++
  }
  get last() { return this.called.at(-1) ?? null }
  /** Whether a square is waiting for somebody. */
  waits(square: number) { return !this.stamped[square] && this.called.includes(this.card[square]!) }
  /** The next ball. He is a kind crab: more of them than chance would have are on the card. */
  draw(): BingoEvent[] {
    if (this.won) return []
    const left = Array.from({ length: 75 }, (_, i) => i + 1).filter(n => !this.called.includes(n)), wanted = left.filter(n => this.card.includes(n)), pool = wanted.length && this.random() < 0.72 ? wanted : left
    if (!pool.length) { this.deal(); return [{ kind: 'card' }] }
    const ball = pool[Math.floor(this.random() * pool.length)]!; this.called.push(ball); this.wait = DRAWS; this.version++; return [{ kind: 'ball', ball }]
  }
  /** Somebody marks a square, with a foot, a hand or a click. */
  stamp(square: number): BingoEvent[] {
    if (this.won || this.stamped[square] || square < 0 || square > 24) return []
    if (!this.waits(square)) return [{ kind: 'not-yet', square }]
    this.stamped[square] = true; this.version++; const events: BingoEvent[] = [{ kind: 'stamp', square }], row = LINES.find(l => l.every(i => this.stamped[i]))
    if (row) { this.won = row; this.wins++; this.feast = FEAST; events.push({ kind: 'bingo', row }) }
    return events
  }
  /** Which square is at a place on the beach, or -1. */
  static at(x: number, z: number) { const { half, at } = BINGO, u = (x - at[0] + half) / (half * 2) * 5, v = (at[2] + half - z) / (half * 2) * 5; return u >= 0 && u < 5 && v >= 0 && v < 5 ? Math.floor(v) * 5 + Math.floor(u) : -1 }
  /** The middle of a square. The first row is the one nearest the caller. */
  static square(i: number): Vec3 { const { half, at } = BINGO, w = half * 2 / 5; return [at[0] - half + (i % 5 + 0.5) * w, 0.03, at[2] + half - (Math.floor(i / 5) + 0.5) * w] }
  /** Once a frame. He draws by himself while somebody is by the blanket, and a foot on a square that waits marks it. */
  step(here: Vec3, dt: number): BingoEvent[] {
    if (this.won) { this.feast -= dt; if (this.feast > 0) return []; this.deal(); return [{ kind: 'card' }] }
    const near = Math.hypot(here[0] - BINGO.at[0], here[2] - BINGO.at[2]) < 5, events: BingoEvent[] = []
    if (near && (this.wait -= dt) <= 0) events.push(...this.draw())
    const on = Bingo.at(here[0], here[2]); if (on !== this.on || (on >= 0 && this.waits(on))) { this.on = on; if (on >= 0 && this.waits(on)) events.push(...this.stamp(on)) }
    return events
  }
}
