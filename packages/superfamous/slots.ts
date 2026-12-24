// What a hero carries (owner direction 2026-12-22, "Yes, those four"): one way to
// move, one attack, one utility and one big power that has to be charged first.
// Which power sits in which slot, and which hand uses a slot, are the two tables
// here, so that a slot can be added or split without touching the city.

export type Act = 'magic' | 'shout' | 'grip' | 'slow' | 'size' | 'claws' | 'cats'
export type Trigger = 'attack' | 'utility'
export type Slot = 'mobility' | Trigger | 'big'
export const SLOTS: Record<Slot, { name: string; hands: string; page: string }> = {
  mobility: { name: 'Move', hands: 'Grip', page: 'Keys 1 to 6' },
  attack: { name: 'Attack', hands: 'Right trigger', page: 'Keys 7 and 8' },
  utility: { name: 'Utility', hands: 'Left trigger', page: 'Keys 9 and 0' },
  big: { name: 'Big power', hands: 'Left wrist, or hold X', page: 'Keys -, = and \\, then B' },
}
export const SLOT_OF: Record<Act, Exclude<Slot, 'mobility'>> = { magic: 'attack', shout: 'attack', grip: 'utility', slow: 'utility', size: 'big', claws: 'big', cats: 'big' }
/** Which trigger uses which slot. */
export const TRIGGERS: Record<'left' | 'right', Trigger> = { left: 'utility', right: 'attack' }
export const ACT_ORDER: readonly Act[] = ['magic', 'shout', 'grip', 'slow', 'size', 'claws', 'cats']
export const inSlot = (slot: Slot) => ACT_ORDER.filter(act => SLOT_OF[act] === slot)

type Store = Pick<Storage, 'getItem' | 'setItem'>
const KEY = 'holodeck.superfamous.loadout.v1'
/** One power for each slot, remembered on the device. */
export class Loadout {
  readonly picks: Record<Exclude<Slot, 'mobility'>, Act> = { attack: 'magic', utility: 'grip', big: 'claws' }
  /** A page has one button: it uses whichever of the two was chosen last. */
  click: Trigger = 'attack'
  private readonly store: Store | undefined
  constructor(store?: Store) {
    this.store = store
    try { for (const act of JSON.parse(store?.getItem(KEY) ?? '[]') as unknown[]) if (ACT_ORDER.includes(act as Act)) this.picks[SLOT_OF[act as Act]] = act as Act } catch { /* the usual three */ }
  }
  choose(act: Act): Slot {
    const slot = SLOT_OF[act]
    this.picks[slot] = act
    if (slot !== 'big') this.click = slot
    try { this.store?.setItem(KEY, JSON.stringify(Object.values(this.picks))) } catch { /* for this visit */ }
    return slot
  }
  of(side: 'left' | 'right' | 'page'): Act { return this.picks[side === 'page' ? this.click : TRIGGERS[side]] }
}

export const FAME = { lasts: 35, rests: 110, drone: 0.09, foe: 0.05, ad: 0.06, ring: 0.07, metres: 0.2, leap: 0.03, orb: 0.5, game: 0.35 }
/** What charges a big power: being seen. It comes back slowly by itself, and quickly by showing off. */
export class Fame {
  charge = 1
  on = false
  /** With every power switched on by an admin it never runs out. */
  endless = false
  /** True when this filled it. */
  add(much: number): boolean {
    if (this.on || this.charge >= 1) return false
    this.charge = Math.min(1, this.charge + much)
    return this.charge >= 1
  }
  /** Put away for something else before it was used up: nothing is lost. */
  refund() { if (this.on) { this.on = false; this.charge = 1 } }
  get ready() { return this.endless || this.charge >= 1 }
  toggle(): 'on' | 'off' | 'empty' {
    if (this.on) { this.on = false; return 'off' }
    if (!this.ready) return 'empty'
    this.on = true
    return 'on'
  }
  step(seconds: number): 'over' | 'full' | null {
    if (!this.on) return this.add(seconds / FAME.rests) ? 'full' : null
    if (this.endless) return null
    this.charge = Math.max(0, this.charge - seconds / FAME.lasts)
    if (this.charge) return null
    this.on = false
    return 'over'
  }
}
