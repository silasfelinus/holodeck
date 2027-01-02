// What is in the magic top hat (Conductor holodeck/t-245): two dozen things, each with one
// trick of its own. Most come round in turn. Some are rare, some have their season or come
// out only at night, and two wait for something else to have happened first. Nothing on the
// tablet says which; that is for whoever reaches in to find out. Pure: what each of them
// does is in hatLives.ts, and what they look like in hatShapes.ts.
import type { Voice } from './stuff.ts'
import { odds, RARITY } from '../resonance/rarity.ts'
import type { Rarity } from '../resonance/rarity.ts'

/** When one may come. `after`: once that has happened, and then it comes next. */
type When = 'always' | 'rare' | 'night' | { months: readonly number[] } | { after: Deed }
/** What somebody can have done with the hat that lets something else out of it. */
export type Deed = 'rabbit-home' | 'crowded'
export type Surprise = {
  name: string
  /** What its trigger does, for the plate over it. */
  does: string
  color: string
  when: When
  /** `plain`: paint, light, rope, a ball or a card, and as good as done. `mesh`: an approved model. `code`: a stand-in until it has one. */
  body: 'plain' | 'mesh' | 'code'
  /** Half its height when it lies about, in metres: it rests and is caught by this. */
  radius: number
  /** How tall a model of it is drawn. */
  tall: number
  /** The middle of it, from the hand that holds it. */
  grip: readonly [number, number, number]
  /** Kilograms, how much of a knock comes back, and what it sounds like when another toy runs into it. */
  weight: number; springs?: number; voice?: Voice
  /** An approved public model in Kind Robots' catalog, and how far round it has to be turned to look ahead. One that is approved later with the key `hat-` and the name here goes before it, and before the shapes in hatShapes.ts. */
  model?: { id: number; sha256: string; turn: number }
}
const WINTER = [12, 1, 2], SPRING = [3, 4, 5], SUMMER = [6, 7, 8], AUTUMN = [9, 10, 11]
const all = {
  rabbit: { name: 'The rabbit', does: 'somersault', color: '#f9ead4', when: 'always', body: 'code', radius: 0.11, tall: 0.27, grip: [0, 0.1, 0.02], weight: 0.5, voice: 'soft' },
  moon: { name: 'The moon', does: 'next phase', color: '#f4dc8c', when: 'always', body: 'plain', radius: 0.085, tall: 0.17, grip: [0, 0.07, 0.07], weight: 0.3, springs: 0.5, voice: 'metal' },
  flowers: { name: 'Flowers for somebody', does: 'sniff', color: '#ef78a1', when: 'always', body: 'code', radius: 0.09, tall: 0.3, grip: [0, 0.07, 0], weight: 0.1, springs: 0.1, voice: 'soft' },
  silks: { name: 'The last silk', does: 'one more', color: '#ff5d8f', when: 'always', body: 'plain', radius: 0.03, tall: 0.1, grip: [0, 0, 0.03], weight: 0.05, springs: 0, voice: 'soft' },
  duck: { name: 'Rubber duck', does: 'quack', color: '#ffc629', when: 'always', body: 'mesh', radius: 0.075, tall: 0.15, grip: [0, 0.07, 0.06], weight: 0.12, springs: 0.6, voice: 'rubber',
    model: { id: 85731, sha256: '43b335051a036e14160445515e0dbae4bb2aee7b75d8959930bb79199784ec34', turn: 0 } },
  chicken: { name: 'Rubber chicken', does: 'squeeze', color: '#f6c33a', when: 'always', body: 'code', radius: 0.06, tall: 0.42, grip: [0, -0.02, 0.02], weight: 0.2, springs: 0.6, voice: 'rubber' },
  teeth: { name: 'Chattering teeth', does: 'wind them up', color: '#e8455a', when: 'always', body: 'code', radius: 0.06, tall: 0.12, grip: [0, 0.05, 0.05], weight: 0.25, springs: 0.5 },
  cloud: { name: 'Your own weather', does: 'grumble', color: '#8fb7d9', when: 'always', body: 'plain', radius: 0.14, tall: 0.2, grip: [0, 0.13, 0.08], weight: 0.01, springs: 0, voice: 'soft' },
  dog: { name: 'Invisible dog', does: 'speak', color: '#d64b3c', when: 'always', body: 'plain', radius: 0.05, tall: 0.3, grip: [0, 0, 0], weight: 0.1, springs: 0, voice: 'soft' },
  'pointed-hat': { name: 'Another hat', does: 'look under it', color: '#8b4bb0', when: 'always', body: 'mesh', radius: 0.07, tall: 0.14, grip: [0, 0.06, 0.07], weight: 0.12, springs: 0.2, voice: 'soft',
    model: { id: 85737, sha256: '0aba20c2e5d11da943ea4eb1019c13fed49284146aced9c6943096e3f0180ace', turn: Math.PI / 2 } },
  gloves: { name: 'Your audience', does: 'take a bow', color: '#ffffff', when: 'always', body: 'code', radius: 0.09, tall: 0.18, grip: [0, 0.1, 0.03], weight: 0.1, springs: 0.3, voice: 'soft' },
  card: { name: 'Is this your card?', does: 'change it', color: '#f4f1e8', when: 'always', body: 'plain', radius: 0.012, tall: 0.2, grip: [0, 0.08, 0.02], weight: 0.01, springs: 0.1, voice: 'soft' },
  whale: { name: 'A very small whale', does: 'thar she blows', color: '#4f86b8', when: 'rare', body: 'mesh', radius: 0.1, tall: 0.14, grip: [0, 0.05, 0.1], weight: 0.6, springs: 0.4, voice: 'rubber',
    model: { id: 85123, sha256: 'd0c26e7d059c7825f8497b35d196ac05b29af3919383a4750fa4484d00a61ec6', turn: Math.PI / 2 } },
  bear: { name: 'Bear, professional', does: 'one more ball', color: '#a86b3c', when: 'rare', body: 'mesh', radius: 0.19, tall: 0.38, grip: [0, 0.12, 0.05], weight: 1.5, springs: 0.2, voice: 'soft',
    model: { id: 85121, sha256: 'c53ba567380377c4cfb40836e5cddb335d90c9332c90c2ab45ac91b975ebde26', turn: 0 } },
  hole: { name: 'A hole', does: 'shake it out', color: '#2a1638', when: 'rare', body: 'plain', radius: 0.02, tall: 0.5, grip: [0, 0.02, 0.1], weight: 0.01, springs: 0, voice: 'soft' },
  star: { name: 'A fallen star', does: 'twinkle', color: '#ffe67a', when: 'rare', body: 'plain', radius: 0.07, tall: 0.14, grip: [0, 0.06, 0.05], weight: 0.2, springs: 0.6, voice: 'metal' },
  snowball: { name: 'Snowball', does: 'make it snow', color: '#e8f6ff', when: { months: WINTER }, body: 'plain', radius: 0.05, tall: 0.1, grip: [0, 0.02, 0.05], weight: 0.3, springs: 0.2, voice: 'soft' },
  umbrella: { name: 'Umbrella', does: 'open or close', color: '#e0529c', when: { months: SPRING }, body: 'code', radius: 0.05, tall: 0.6, grip: [0, 0, 0], weight: 0.3, springs: 0.3, voice: 'wood' },
  beachball: { name: 'Beach ball', does: 'serve', color: '#ff7a59', when: { months: SUMMER }, body: 'plain', radius: 0.19, tall: 0.38, grip: [0, 0.04, 0.2], weight: 0.09, springs: 0.85, voice: 'rubber' },
  pumpkin: { name: 'Hungry pumpkin', does: 'burp', color: '#ff8a1f', when: { months: AUTUMN }, body: 'code', radius: 0.12, tall: 0.24, grip: [0, 0.1, 0.07], weight: 1.6, springs: 0.2, voice: 'wood' },
  fireflies: { name: 'Fireflies', does: 'all together now', color: '#c9ff6b', when: 'night', body: 'plain', radius: 0.05, tall: 0.3, grip: [0, 0.12, 0.08], weight: 0.01, springs: 0, voice: 'soft' },
  owl: { name: 'The owl', does: 'ask it something', color: '#a9825a', when: 'night', body: 'code', radius: 0.12, tall: 0.25, grip: [0, 0.14, 0.04], weight: 0.6, springs: 0.2, voice: 'soft' },
  chest: { name: 'Chest, no key', does: 'knock', color: '#3b6ad0', when: { after: 'rabbit-home' }, body: 'mesh', radius: 0.09, tall: 0.18, grip: [0, 0.07, 0.1], weight: 1.4, springs: 0.25, voice: 'wood',
    model: { id: 85735, sha256: 'b3acc59f52c9b6bf1efcfe9d180a998ad651514e207333b420129bd28f32c677', turn: 0 } },
  robot: { name: 'Small tidy robot', does: 'beep', color: '#8fd6c0', when: { after: 'crowded' }, body: 'mesh', radius: 0.13, tall: 0.26, grip: [0, 0.08, 0.05], weight: 1, springs: 0.3, voice: 'metal',
    model: { id: 85740, sha256: 'c68338a93f680a2b36a68194d88c94046c665d0509dbbc062682a02a8f4ec16c', turn: 0 } },
} as const satisfies Record<string, Surprise>
export type SurpriseId = keyof typeof all
export const SURPRISES: Readonly<Record<SurpriseId, Surprise>> = all
export const SURPRISE_IDS = Object.keys(all) as SurpriseId[]
export const isSurprise = (id: unknown): id is SurpriseId => typeof id === 'string' && Object.hasOwn(all, id)
/** The most that are out at once. */
export const MOST_OUT = 6
export const isNight = (when: Date) => when.getHours() >= 20 || when.getHours() < 6

/** How likely something rare is on one pull, and how much likelier each pull without one makes the next. */
const RARE = { chance: 0.03, more: 0.012 }
export const HAT_KEY = 'holodeck.hat.v1'
type Store = Pick<Storage, 'getItem' | 'setItem'>

/** What comes next. Everything that may come does, in a shuffled round, before anything comes again. */
export class HatDeck {
  private bag: SurpriseId[] = []
  private last: SurpriseId | null = null
  private missed = 0
  /** A star was caught, and a wish is a wish. */
  private wished = false
  private readonly next: SurpriseId[] = []
  /** Everything that ever came out here, and what was done: kept on this device. */
  readonly seen = new Set<SurpriseId>()
  private readonly done = new Set<Deed>()
  private readonly rand: () => number
  private readonly clock: () => Date
  private readonly store: Store | undefined
  rarity: Rarity = 'sometimes'
  constructor(rand = Math.random, clock = () => new Date(), store?: Store) {
    this.rand = rand; this.clock = clock; this.store = store
    try {
      const kept = JSON.parse(store?.getItem(HAT_KEY) ?? 'null') as { seen?: unknown; done?: unknown } | null
      if (Array.isArray(kept?.seen)) for (const id of kept.seen) if (isSurprise(id)) this.seen.add(id)
      if (Array.isArray(kept?.done)) for (const deed of kept.done) if (deed === 'rabbit-home' || deed === 'crowded') this.done.add(deed)
    } catch { /* a damaged note is no note */ }
  }
  private keep() { try { this.store?.setItem(HAT_KEY, JSON.stringify({ seen: [...this.seen], done: [...this.done] })) } catch { /* kept for this visit */ } }
  /** Whether this one comes round just now without luck. */
  private due(id: SurpriseId, now: Date) {
    const { when } = SURPRISES[id]
    if (when === 'always') return true
    if (when === 'rare') return false
    if (when === 'night') return isNight(now)
    return 'months' in when ? when.months.includes(now.getMonth() + 1) : this.done.has(when.after)
  }
  /** Something was done that lets another one out. It comes with the very next pull. */
  did(deed: Deed) {
    if (this.done.has(deed)) return
    this.done.add(deed); this.keep()
    for (const id of SURPRISE_IDS) { const { when } = SURPRISES[id]; if (typeof when === 'object' && 'after' in when && when.after === deed) this.next.push(id) }
  }
  wish() { this.wished = true }
  /** `out`: what is out already, and so is not in the hat. */
  draw(out: ReadonlySet<SurpriseId> = new Set()): SurpriseId {
    const now = this.clock(), id = this.pick(out, now)
    this.last = id; this.seen.add(id); this.keep()
    return id
  }
  private pick(out: ReadonlySet<SurpriseId>, now: Date): SurpriseId {
    const at = this.next.findIndex(id => !out.has(id))
    if (at >= 0) return this.next.splice(at, 1)[0]!
    const rare = SURPRISE_IDS.filter(id => SURPRISES[id].when === 'rare' && !out.has(id)), fresh = rare.filter(id => !this.seen.has(id)), from = fresh.length ? fresh : rare
    if (from.length && (this.wished || this.rand() < odds(RARE.chance, this.missed, RARITY[this.rarity].luck, RARE.more))) { this.missed = 0; this.wished = false; return from[Math.floor(this.rand() * from.length)]! }
    this.missed++
    for (let round = 0; round < 2; round++) {
      const i = this.bag.findIndex(id => !out.has(id) && this.due(id, now))
      if (i >= 0) return this.bag.splice(i, 1)[0]!
      this.bag = SURPRISE_IDS.filter(id => this.due(id, now))
      for (let i = this.bag.length - 1; i > 0; i--) { const j = Math.floor(this.rand() * (i + 1)); [this.bag[i], this.bag[j]] = [this.bag[j]!, this.bag[i]!] }
      // Never the same twice running, over the end of a round as well.
      if (this.bag[0] === this.last) this.bag.push(this.bag.shift()!)
    }
    return 'rabbit'
  }
}
