// One seed, one room, on every device: every choice a hunt leaves to chance is
// drawn from here, in named streams, so that adding a draw to one part of a room
// does not move everything in another. Whole numbers only until the last step.

export type Seed = number
export type Dice = {
  /** 0 up to, never reaching, 1. */
  (): number
  between(low: number, high: number): number
  /** A whole number, both ends included. */
  whole(low: number, high: number): number
  pick<T>(list: readonly T[]): T
  shuffle<T>(list: readonly T[]): T[]
}

/** Any text or number to 32 bits. */
export function hash(...parts: readonly (string | number)[]): number {
  let h = 2166136261
  for (const part of parts) {
    const text = String(part) + '|'
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  }
  h = Math.imul(h ^ h >>> 15, 2246822507); h = Math.imul(h ^ h >>> 13, 3266489909)
  return (h ^ h >>> 16) >>> 0
}

export function dice(...parts: readonly (string | number)[]): Dice {
  let state = hash(...parts)
  const roll = (() => {
    state = state + 0x6d2b79f5 | 0
    let t = Math.imul(state ^ state >>> 15, 1 | state)
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
    return ((t ^ t >>> 14) >>> 0) / 4294967296
  }) as Dice
  roll.between = (low, high) => low + (high - low) * roll()
  roll.whole = (low, high) => low + Math.floor(roll() * (high - low + 1))
  roll.pick = list => list[Math.floor(roll() * list.length)]!
  roll.shuffle = <T>(list: readonly T[]) => {
    const out = [...list]
    for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(roll() * (i + 1)); [out[i], out[j]] = [out[j]!, out[i]!] }
    return out
  }
  return roll
}
/** A seed for whoever does not bring one. Short enough to read out to a friend. */
export const freshSeed = (random: () => number = Math.random): Seed => 1 + Math.floor(random() * 99999)
