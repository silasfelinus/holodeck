// One player's laboratory on this device, and keeping the account up to date. The record and
// how two of them are put together are Kind Robots' (rules/progress.ts), so the phone, the
// browser and the headset can never disagree about what has been found. Nothing here knows
// where the account is: `ask` sends a record and answers with everything the account holds.
import { earnedAchievements } from './rules/achievements.ts'
import { ELEMENTS } from './rules/catalog/index.ts'
import { elementOf, mix, pairKey, splitPair } from './rules/engine.ts'
import type { MixResult } from './rules/engine.ts'
import { hintedRecipe, hintsFor } from './rules/hints.ts'
import type { Hint, HintLevel } from './rules/hints.ts'
import { covers, foundSet, freshProgress, mergeProgress, readProgress, recipeSet, recordMix, recordSmash } from './rules/progress.ts'
import type { LabProgress, LabSettings } from './rules/progress.ts'

export const KEPT = 'holodeck.alchemy-lab.v1', DEVICE = 'holodeck.alchemy-lab.device'
/** guest: kept on this device only; saving, saved and away: what the account last said. */
export type SaveState = 'guest' | 'saving' | 'saved' | 'away'
export type Store = Pick<Storage, 'getItem' | 'setItem'>
export type Account = { actorId: number; progress: unknown }
export type Ask = (progress: LabProgress | null) => Promise<Account>
const DELAY = 1500, RETRY = 20_000
type Clock = { now: () => number; later: (run: () => void, ms: number) => unknown; never: (timer: unknown) => void }
const CLOCK: Clock = { now: () => Date.now(), later: (run, ms) => setTimeout(run, ms), never: timer => clearTimeout(timer as ReturnType<typeof setTimeout>) }

export class Keeper {
  progress: LabProgress = freshProgress()
  state: SaveState = 'guest'
  found: ReadonlySet<string> = new Set()
  /** Goes up whenever anything about the record has changed. */
  version = 0
  /** Achievements earned since somebody last took them. */
  readonly earned: string[] = []
  readonly device: string
  /** Whose record this is. Nobody's: a guest's. */
  private who: number | null = null
  private ask: Ask | null = null
  private visit = 0; private timer: unknown = null; private sending: Promise<void> | null = null; private again = false
  private readonly store: Store | null; private readonly clock: Clock

  constructor(store: Store | null, clock: Clock = CLOCK) {
    this.store = store; this.clock = clock
    const kept = this.read(DEVICE)
    this.device = kept && /^[a-z0-9-]{1,40}$/.test(kept) ? kept : 'holodeck-' + Math.random().toString(36).slice(2, 12)
    if (kept !== this.device) this.write(DEVICE, this.device)
    this.take(this.stored() ?? freshProgress())
  }
  private read(key: string) { try { return this.store?.getItem(key) ?? null } catch { return null } }
  private write(key: string, value: string) { try { this.store?.setItem(key, value) } catch { /* a private window keeps it for the visit */ } }
  private get key() { return this.who === null ? KEPT : KEPT + '.' + this.who }
  private stored(key = this.key): LabProgress | null { try { const raw = this.read(key); return raw ? readProgress(JSON.parse(raw), this.clock.now()) : null } catch { return null } }
  private take(progress: LabProgress) { this.progress = progress; this.found = foundSet(progress); this.version++ }
  private keep(next: LabProgress) {
    const before = new Set(earnedAchievements(this.progress)), stored = this.stored()
    // Another tab may have written since: its globes go in as well.
    this.take(stored ? mergeProgress(next, stored) : next); this.write(this.key, JSON.stringify(this.progress))
    this.earned.push(...earnedAchievements(this.progress).filter(id => !before.has(id)))
  }
  private change(next: LabProgress) { if (next === this.progress) return; this.keep(next); this.schedule(DELAY) }

  // ---- What a player does
  brew(first: string, second: string): MixResult {
    const result = mix(first, second, this.found, recipeSet(this.progress))
    this.change(recordMix(this.progress, result, this.device, this.clock.now()))
    return result
  }
  smash() { this.change(recordSmash(this.progress, this.device)) }
  isFavorite(id: string) { return this.progress.favorites[id]?.on === true }
  favorite(id: string) { if (this.found.has(id)) this.change({ ...this.progress, favorites: { ...this.progress.favorites, [id]: { on: !this.isFavorite(id), at: this.clock.now() } } }) }
  hintLevel(id: string): HintLevel { return this.progress.hints[id]?.level ?? 0 }
  hints(id: string): Hint[] { const entry = this.progress.hints[id], recipe = entry && splitPair(entry.pair); return recipe ? hintsFor(recipe, entry.level) : [] }
  hint(id: string) {
    const entry = this.progress.hints[id], recipe = hintedRecipe(id, this.found)
    if (this.found.has(id) || !recipe || entry?.level === 3) return
    this.change({ ...this.progress, hints: { ...this.progress.hints, [id]: entry ? { ...entry, level: entry.level === 1 ? 2 : 3 } : { level: 1, pair: pairKey(...recipe) } } })
  }
  /** True the first time. */
  secret(id: string): boolean { if (id in this.progress.secrets) return false; this.change({ ...this.progress, secrets: { ...this.progress.secrets, [id]: this.clock.now() } }); return true }
  get settings(): LabSettings { return this.progress.settings.value }
  set(patch: Partial<LabSettings>) { this.change({ ...this.progress, settings: { value: { ...this.settings, ...patch }, at: this.clock.now() } }) }
  /** Every shelf empty again but for the four that everything begins with, on every device. */
  startOver() { const fresh = freshProgress(this.progress.era + 1); fresh.settings = { value: this.settings, at: this.clock.now() }; this.change(fresh); this.earned.length = 0 }

  // ---- What is close at hand
  private byTime(rows: Record<string, number>) { return Object.entries(rows).sort(([, a], [, b]) => b - a).map(([id]) => id) }
  get newest() { return this.byTime(Object.fromEntries(Object.entries(this.progress.found).filter(([, f]) => f.by !== null).map(([id, f]) => [id, f.at]))) }
  get recent() { return this.byTime(this.progress.used) }
  get favorites() { return Object.entries(this.progress.favorites).filter(([id, { on }]) => on && this.found.has(id)).sort(([, a], [, b]) => a.at - b.at).map(([id]) => id) }
  /** What lies on the workbench: favorites, then what was used or found last, then the four beginnings. */
  atHand(places: number): string[] {
    const { favorites, recent, newest } = this, mixed: string[] = []
    for (let i = 0; i < Math.max(recent.length, newest.length); i++) mixed.push(...newest.slice(i, i + 1), ...recent.slice(i, i + 1))
    return [...new Set([...favorites.slice(0, places - 4), ...mixed.slice(0, places * 2), ...ELEMENTS.filter(e => e.starter).map(e => e.id)])].filter(id => this.found.has(id) && elementOf(id)).slice(0, places)
  }

  // ---- The account
  /** Somebody signed in: their own shelves come out, and what this device already has of theirs goes along. */
  connect(ask: Ask): Promise<void> { this.disconnect(); this.ask = ask; this.state = 'saving'; this.version++; return this.save() }
  disconnect() {
    this.visit++; if (this.timer !== null) this.clock.never(this.timer); this.timer = null; this.sending = null; this.again = false; this.ask = null
    if (this.who !== null) { this.who = null; this.take(this.stored() ?? freshProgress()); this.earned.length = 0 }
    this.state = 'guest'; this.version++
  }
  private schedule(ms: number) { if (!this.ask) return; if (this.timer !== null) this.clock.never(this.timer); this.timer = this.clock.later(() => { this.timer = null; void this.save() }, ms) }
  save(): Promise<void> {
    if (!this.ask) return Promise.resolve()
    if (this.timer !== null) { this.clock.never(this.timer); this.timer = null }
    if (this.sending) { this.again = true; return this.sending }
    const mine = this.visit, run: Promise<void> = (async () => { do { this.again = false; await this.send(mine) } while (this.again && mine === this.visit && this.state !== 'away') })().finally(() => { if (this.sending === run) this.sending = null })
    return this.sending = run
  }
  private async send(mine: number) {
    const ask = this.ask!
    this.state = 'saving'; this.version++
    try {
      // Who it is comes first: nothing made here by somebody else is ever sent to this account.
      const answer = await ask(this.who === null ? null : this.progress)
      if (mine !== this.visit) return
      if (!Number.isSafeInteger(answer.actorId) || answer.actorId <= 0 || (this.who !== null && this.who !== answer.actorId)) throw new Error('Not this account')
      const first = this.who === null
      if (first) { this.who = answer.actorId; this.take(this.stored() ?? freshProgress()) }
      const account = readProgress(answer.progress, this.clock.now())
      if (!covers(this.progress, account)) this.keep(mergeProgress(this.progress, account))
      if (first) this.earned.length = 0
      this.state = 'saved'; this.version++
      if (!covers(account, this.progress)) { if (first) this.again = true; else this.schedule(DELAY) }
    } catch {
      if (mine !== this.visit) return
      this.state = 'away'; this.version++; this.schedule(RETRY)
    }
  }
  /** What a guest found on this device before signing in, and this account has not. */
  get guestFinds(): number { if (this.who === null) return 0; const guest = this.stored(KEPT); return guest ? [...foundSet(guest)].filter(id => !this.found.has(id)).length : 0 }
  bringGuest() { const guest = this.who === null ? null : this.stored(KEPT); if (guest) this.change(mergeProgress(this.progress, { ...guest, era: this.progress.era })) }
}
