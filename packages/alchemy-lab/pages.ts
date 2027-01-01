// The grimoire: two open leaves and what is on them. It is written once and shown twice, drawn
// on the book on the lectern and set out as ordinary page elements for a mouse, a thumb, a
// keyboard or a screen reader. A leaf is a list of lines; anything with a key in it can be pressed.
import type { Laboratory } from './lab.ts'
import { LAB_ACHIEVEMENTS } from './rules/achievements.ts'
import { COLLECTIONS, ELEMENTS } from './rules/catalog/index.ts'
import { elementOf, pairKey } from './rules/engine.ts'
import type { MixResult } from './rules/engine.ts'
import { SECRETS, secretsFound } from './rules/secrets.ts'
import type { Element } from './rules/types.ts'
import type { Curio, Wonders } from './wonders.ts'

export type Key = { id: string; label: string; /** Pressed in. */ on?: boolean; off?: boolean; /** In full, for a voice. */ say?: string }
export type Line =
  | { t: 'head'; text: string }
  | { t: 'say'; text: string; look: 'note' | 'riddle' | 'small' | 'recipe' }
  | { t: 'keys'; keys: Key[]; across?: number }
  | { t: 'entry'; key: Key; element: string; found: boolean }
  | { t: 'picture'; element: string; found: boolean }
  | { t: 'bar'; label: string; value: number; of: number; detail?: string }
export type Leaves = { left: Line[]; right: Line[] }
/** What only the room can do. */
export type Wish = { kind: 'pot' | 'hand' | 'smash' | 'shake'; element: string } | { kind: 'touch'; curio: Curio } | { kind: 'stir' } | { kind: 'go'; alcove: number } | { kind: 'leave' } | null
export type Tab = 'globes' | 'riddles' | 'shelves' | 'honors' | 'notes' | 'settings'

export const PER_LEAF = 7
export const HINTS = ['Give me a hint', 'Name one ingredient', 'Tell me the recipe']
/** What the last globe says, once it has been made. */
export const ENDING = [
  'The last globe holds this room. It holds the shelves, the cauldron and the candles, and somebody small bent over the pot with a globe in each hand.',
  'You always wondered who left the first four globes out for you, and who wrote the riddles in handwriting so much like your own.',
  'You built this. You are going to build it. Four globes ought to be enough to start with.',
]
const TABS: Record<Tab, string> = { globes: 'Globes', riddles: 'Riddles', shelves: 'Shelves', honors: 'Honors', notes: 'Notes', settings: 'Settings' }
const SAVES = { guest: 'Kept on this device. Sign in to take them everywhere.', saving: 'Saving to your account', saved: 'Saved to your account', away: 'Your account is out of reach. Everything is safe here and will be sent later.' }
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
const nameOf = (id: string) => elementOf(id)?.name ?? id
const some = (n: number, one: string, more = one + 's') => n + ' ' + (n === 1 ? one : more)

/** What the room says over the cauldron: the answer, and a second line. */
export function answerWords(result: MixResult): { line: string; more: string } {
  if (result.kind === 'nothing') return { line: 'Nothing happens.', more: result.line }
  if (result.kind === 'refused') return { line: 'The cauldron does not know that one.', more: '' }
  const element = elementOf(result.element)!
  if (result.kind === 'discovery') return { line: element.name + '!', more: element.note }
  return { line: element.name + (result.kind === 'recipe' ? ', another way.' : ', again.'), more: result.kind === 'recipe' ? 'A new recipe for the grimoire.' : 'It is on its shelf already.' }
}
/** What the room has to say when nobody is pointing at anything. */
export function roomWords(lab: Laboratory): { line: string; more: string } {
  const { now } = lab.pot, { keeper } = lab
  if (now.stage === 'one') return { line: nameOf(now.first) + ', and…', more: '' }
  if (now.stage === 'brewing') return { line: nameOf(now.first) + ' and ' + nameOf(now.second) + '…', more: '' }
  if (now.stage === 'showing') return answerWords(now.result)
  if (keeper.newest.length === 0) return { line: 'Four globes were waiting for you.', more: 'Put two of them in the cauldron.' }
  if (keeper.newest.length < 3) return { line: 'Every empty place has a riddle.', more: 'Point at one to read it.' }
  if (keeper.found.size === ELEMENTS.length) return { line: 'Every place on every shelf is full.', more: '' }
  return { line: 'Two globes, one cauldron.', more: some(lab.count(), 'globe') + ' of ' + ELEMENTS.length + ' found' }
}

export class Grimoire {
  readonly lab: Laboratory
  tab: Tab = 'globes'
  /** Collection to show, or all of them. */
  alcove: number | null = null
  show: 'all' | 'near' | 'new' = 'all'
  query = ''; spelling = false
  leaf = 0
  open: string | null = null
  /** Which page of the owner's notes lies open. */
  note: string | null = null
  /** What the room around it has to touch; a book without a room has none. */
  wonders: Wonders | null = null
  private sure = false
  /** Goes up whenever the leaves have changed for a reason of the book's own. */
  turned = 0

  constructor(lab: Laboratory) { this.lab = lab }
  /** Opens it at one element, found or not. */
  at(element: string) { const e = elementOf(element); if (!e) return; this.tab = this.lab.known(element) ? 'globes' : 'riddles'; this.alcove = e.alcove; this.show = 'all'; this.query = ''; this.spelling = false; this.open = element; this.leaf = Math.max(0, Math.floor(this.entries().findIndex(o => o.id === element) / PER_LEAF)); this.turned++ }
  search(query: string) { this.query = query.slice(0, 40); this.leaf = 0; this.turned++ }

  /** What the left leaf lists. */
  entries(): Element[] {
    const { lab } = this, { keeper } = lab, query = this.query.trim().toLowerCase(), found = this.tab !== 'riddles'
    let rows: Element[] = ELEMENTS.filter(e => lab.known(e.id) === found)
    if (found && this.show !== 'all') rows = (this.show === 'near' ? keeper.favorites : keeper.newest).map(id => elementOf(id)!).filter(e => lab.known(e.id))
    if (this.alcove !== null && !(found && this.show !== 'all')) rows = rows.filter(e => e.alcove === this.alcove)
    if (query) {
      const words = (e: Element) => (found ? e.name + ' ' + e.note : e.riddle).toLowerCase(), first = (e: Element) => found && e.name.toLowerCase().startsWith(query) ? 0 : 1
      rows = rows.filter(e => this.spelling ? (found ? e.name : e.riddle).toLowerCase().split(/[\s-]+/).some(w => w.startsWith(query)) || (found ? e.name : e.riddle).toLowerCase().startsWith(query) : words(e).includes(query)).sort((a, b) => first(a) - first(b))
    }
    return rows
  }

  leaves(): Leaves {
    const left: Line[] = [{ t: 'keys', keys: (Object.keys(TABS) as Tab[]).map(tab => ({ id: 'tab:' + tab, label: TABS[tab], on: this.tab === tab })) }]
    if (this.tab === 'globes' || this.tab === 'riddles') { this.list(left); return { left, right: this.spelling ? this.letters() : this.open && this.lab.known(this.open) === (this.tab === 'globes') ? this.element(elementOf(this.open)!) : this.welcome() } }
    if (this.tab === 'shelves') return { left: [...left, ...this.shelves(0, 5)], right: this.shelves(5, 10) }
    if (this.tab === 'honors') { const lines = this.honors(); return { left: [...left, ...lines.slice(0, 6)], right: lines.slice(6) } }
    if (this.tab === 'notes') return { left: [...left, ...this.notes()], right: this.page() }
    return { left: [...left, ...this.settings()], right: this.saves() }
  }
  private list(out: Line[]) {
    const rows = this.entries(), found = this.tab === 'globes', leaves = Math.max(1, Math.ceil(rows.length / PER_LEAF)); this.leaf = Math.min(this.leaf, leaves - 1)
    const place = this.alcove === null ? 'Every shelf' : COLLECTIONS[this.alcove]!.name
    out.push({ t: 'keys', keys: [{ id: 'alcove:-1', label: '‹', say: 'Previous collection' }, { id: 'alcove:0', label: place, on: this.alcove !== null, say: place + (this.alcove === null ? '' : '. Show every shelf') }, { id: 'alcove:1', label: '›', say: 'Next collection' }] })
    out.push({ t: 'keys', keys: [...found ? [{ id: 'show:near', label: 'Kept close', on: this.show === 'near' }, { id: 'show:new', label: 'Newest', on: this.show === 'new' }] : [], { id: 'spell', label: this.query ? 'Find: ' + this.query : 'Find', on: this.spelling, say: this.query ? 'Finding ' + this.query : 'Find by letters' }] })
    if (!rows.length) out.push({ t: 'say', look: 'note', text: this.query ? 'Nothing here matches that.' : this.show === 'near' && found ? 'Globes you keep close will be here.' : found ? 'Nothing on these shelves yet.' : 'Every riddle here is solved.' })
    for (const e of rows.slice(this.leaf * PER_LEAF, (this.leaf + 1) * PER_LEAF)) out.push({ t: 'entry', key: { id: 'open:' + e.id, label: found ? e.name : e.riddle, on: this.open === e.id }, element: e.id, found })
    if (leaves > 1) out.push({ t: 'keys', keys: [{ id: 'leaf:-1', label: '‹', off: this.leaf === 0, say: 'Previous leaf' }, { id: 'leaf:0', label: this.leaf + 1 + ' of ' + leaves, off: true }, { id: 'leaf:1', label: '›', off: this.leaf === leaves - 1, say: 'Next leaf' }] })
  }
  private element(e: Element): Line[] {
    const { keeper } = this.lab
    if (!this.lab.known(e.id)) {
      const hints = keeper.hints(e.id), out: Line[] = [{ t: 'picture', element: e.id, found: false }, { t: 'say', look: 'riddle', text: e.riddle }, { t: 'say', look: 'small', text: COLLECTIONS[e.alcove]!.name }, ...hints.map((h): Line => ({ t: 'say', look: 'recipe', text: h.text }))]
      if (hints.length < 3) out.push({ t: 'keys', keys: [{ id: 'hint:' + e.id, label: HINTS[hints.length]! }] })
      out.push({ t: 'keys', keys: [{ id: 'go:' + e.alcove, label: 'Go to its place' }] })
      return out
    }
    const known = e.recipes.filter(pair => pairKey(...pair) in keeper.progress.recipes), more = e.recipes.length - known.length
    return [
      { t: 'picture', element: e.id, found: true }, { t: 'head', text: e.name }, { t: 'say', look: 'note', text: e.note },
      ...known.slice(0, 4).map(([a, b]): Line => ({ t: 'say', look: 'recipe', text: nameOf(a) + ' and ' + nameOf(b) })),
      { t: 'say', look: 'small', text: e.starter && !e.recipes.length ? 'It was here before you were.' : more ? some(more, 'more way', 'more ways') + ' to make it' : 'Every way to make it is written down.' },
      { t: 'keys', keys: [{ id: 'pot:' + e.id, label: 'Into the cauldron', off: !this.lab.pot.open }, { id: 'hand:' + e.id, label: 'Bring it here' }] },
      { t: 'keys', keys: [{ id: 'near:' + e.id, label: keeper.isFavorite(e.id) ? 'Kept close' : 'Keep close', on: keeper.isFavorite(e.id) }, ...this.wonders ? [{ id: 'shake:' + e.id, label: 'Shake it' }] : [], { id: 'smash:' + e.id, label: 'Smash it' }, { id: 'go:' + e.alcove, label: 'Its shelf' }] },
    ]
  }
  private welcome(): Line[] {
    const { keeper } = this.lab, out: Line[] = [{ t: 'head', text: 'Alchemy Lab' }]
    if (keeper.found.size === ELEMENTS.length) return [...out, ...ENDING.map((text): Line => ({ t: 'say', look: 'note', text }))]
    out.push({ t: 'say', look: 'note', text: this.tab === 'riddles' ? 'Every empty place on the shelves has a riddle. Choose one to think about it.' : 'Two globes go into the cauldron. Most pairs make nothing, and nothing is ever used up.' }, { t: 'bar', label: 'Found', value: this.lab.count(), of: ELEMENTS.length })
    const last = keeper.newest.find(id => this.lab.known(id)); if (last) out.push({ t: 'say', look: 'small', text: 'Last found: ' + nameOf(last) })
    return out
  }
  private letters(): Line[] {
    const out: Line[] = [{ t: 'head', text: this.query || 'Find' }]
    for (let i = 0; i < 26; i += 6) out.push({ t: 'keys', across: 6, keys: [...LETTERS.slice(i, i + 6)].map(l => ({ id: 'letter:' + l.toLowerCase(), label: l })) })
    out.push({ t: 'keys', keys: [{ id: 'letter:back', label: 'Rub out', off: !this.query }, { id: 'letter:clear', label: 'Clear', off: !this.query }, { id: 'spell', label: 'Done' }] })
    return out
  }
  private shelves(from: number, to: number): Line[] { return COLLECTIONS.slice(from, to).flatMap((c): Line[] => [{ t: 'bar', label: c.name, value: c.elementIds.filter(id => this.lab.known(id)).length, of: c.elementIds.length }, { t: 'keys', keys: [{ id: 'go:' + c.alcove, label: 'Go there', say: 'Go to ' + c.name }, { id: 'list:' + c.alcove, label: 'Read', say: 'Read ' + c.name }] }]) }
  private honors(): Line[] { const { progress } = this.lab.keeper; return LAB_ACHIEVEMENTS.map((a): Line => ({ t: 'bar', label: a.name, value: Math.min(a.goal, a.progress(progress)), of: a.goal, detail: a.requirement })) }
  private notes(): Line[] { const have = new Set(secretsFound(this.lab.keeper.progress).map(s => s.id)); return SECRETS.map((s, i): Line => ({ t: 'keys', keys: [{ id: 'note:' + s.id, label: i + 1 + '. ' + (have.has(s.id) ? s.name : 'Not found yet'), on: this.note === s.id }] })) }
  private page(): Line[] {
    const found = secretsFound(this.lab.keeper.progress), at = SECRETS.find(s => s.id === this.note), has = found.some(s => s.id === at?.id)
    if (at) return [{ t: 'head', text: has ? at.name : 'Not found yet' }, { t: 'say', look: has ? 'riddle' : 'note', text: has ? at.note : at.clue }, { t: 'keys', keys: [{ id: 'note:', label: 'Close the page' }] }]
    const around = this.wonders?.around() ?? [], out: Line[] = [{ t: 'head', text: 'The owner\'s notes' }, { t: 'say', look: 'small', text: found.length + ' of ' + SECRETS.length + ' pages found' }, { t: 'say', look: 'note', text: 'Somebody hid these around the laboratory. None of them needs a recipe.' }]
    if (this.wonders) out.push({ t: 'say', look: 'small', text: 'In the room' }, { t: 'keys', keys: [{ id: 'stir', label: 'Stir the cauldron', off: this.lab.pot.now.stage !== 'empty' }] }, ...around.map((a): Line => ({ t: 'keys', keys: [{ id: 'touch:' + a.id, label: a.label }] })))
    return out
  }
  private settings(): Line[] {
    const { settings } = this.lab.keeper, sound = (key: 'music' | 'effects', label: string): Line[] => [{ t: 'say', look: 'small', text: label }, { t: 'keys', keys: [0, 0.25, 0.5, 0.75, 1].map((v, i) => ({ id: key + ':' + v, label: i ? String(i) : 'Off', on: Math.abs(settings[key] - v) < 0.13, say: label + ' ' + (i ? i + ' of 4' : 'off') })) }]
    return [
      ...sound('music', 'Music'), ...sound('effects', 'Sounds'),
      { t: 'say', look: 'small', text: 'Text size' }, { t: 'keys', keys: (['normal', 'large', 'huge'] as const).map(size => ({ id: 'size:' + size, label: { normal: 'Normal', large: 'Large', huge: 'Huge' }[size], on: settings.textSize === size })) },
      { t: 'say', look: 'small', text: 'Movement' }, { t: 'keys', keys: (['system', 'reduced', 'full'] as const).map(motion => ({ id: 'motion:' + motion, label: { system: 'As my device', reduced: 'Calm', full: 'All of it' }[motion], on: settings.motion === motion })) },
      { t: 'keys', keys: [{ id: 'mute', label: 'Mute everything', on: settings.muted }, { id: 'contrast', label: 'Stronger contrast', on: settings.contrast }] },
    ]
  }
  private saves(): Line[] {
    const { keeper } = this.lab, guests = keeper.guestFinds, out: Line[] = [{ t: 'head', text: 'Your globes' }, { t: 'say', look: 'note', text: SAVES[keeper.state] }]
    if (guests) out.push({ t: 'keys', keys: [{ id: 'bring', label: 'Bring ' + some(guests, 'globe') + ' found before signing in' }] })
    if (!this.sure) return [...out, { t: 'keys', keys: [{ id: 'over:ask', label: 'Start over' }] }, { t: 'keys', keys: [{ id: 'leave', label: 'Leave the laboratory' }] }]
    return [...out, { t: 'say', look: 'note', text: 'Every globe but the first four leaves the shelves, on every device you play on. This cannot be undone.' }, { t: 'keys', keys: [{ id: 'over:no', label: 'Keep my globes' }, { id: 'over:yes', label: 'Empty the shelves' }] }]
  }

  /** Presses a key. Whatever the book cannot do itself comes back as a wish. */
  press(id: string): Wish {
    const cut = id.indexOf(':'), word = cut < 0 ? id : id.slice(0, cut), rest = cut < 0 ? '' : id.slice(cut + 1), { keeper } = this.lab
    if (word !== 'over') this.sure = false
    this.turned++
    switch (word) {
      case 'tab': if (rest in TABS) { this.tab = rest as Tab; this.leaf = 0; this.spelling = false; this.query = ''; this.open = null; this.note = null } break
      case 'alcove': this.show = 'all'; this.leaf = 0; this.alcove = rest === '0' ? null : this.alcove === null ? (rest === '1' ? 0 : 9) : (this.alcove + Number(rest) + 10) % 10; break
      case 'list': this.tab = 'globes'; this.alcove = Number(rest); this.show = 'all'; this.leaf = 0; this.open = null; this.query = ''; break
      case 'show': this.query = ''; this.show = this.show === rest ? 'all' : rest as 'near' | 'new'; this.leaf = 0; break
      case 'spell': this.spelling = !this.spelling; break
      case 'letter': this.search(rest === 'clear' ? '' : rest === 'back' ? this.query.slice(0, -1) : this.query + rest); break
      case 'leaf': this.leaf = Math.max(0, this.leaf + Number(rest)); break
      case 'open': this.spelling = false; this.open = this.open === rest ? null : rest; break
      case 'hint': keeper.hint(rest); break
      case 'near': keeper.favorite(rest); break
      case 'music': case 'effects': { const v = Number(rest); if (v >= 0 && v <= 1) keeper.set({ [word]: v }) } break
      case 'size': if (rest === 'normal' || rest === 'large' || rest === 'huge') keeper.set({ textSize: rest }); break
      case 'motion': if (rest === 'system' || rest === 'reduced' || rest === 'full') keeper.set({ motion: rest }); break
      case 'mute': keeper.set({ muted: !keeper.settings.muted }); break
      case 'note': this.note = this.note === rest || !SECRETS.some(s => s.id === rest) ? null : rest; break
      case 'stir': return { kind: 'stir' }
      case 'touch': { const at = this.wonders?.around().find(a => a.id === rest); return at ? { kind: 'touch', curio: at.curio } : null }
      case 'contrast': keeper.set({ contrast: !keeper.settings.contrast }); break
      case 'bring': keeper.bringGuest(); break
      case 'over': this.sure = rest === 'ask'; if (rest === 'yes') { this.lab.leave(); keeper.startOver(); this.open = null; this.tab = 'globes' } break
      case 'pot': case 'hand': case 'smash': case 'shake': return this.lab.known(rest) ? { kind: word, element: rest } : null
      case 'go': return { kind: 'go', alcove: Number(rest) }
      case 'leave': return { kind: 'leave' }
    }
    return null
  }
}

// ---- Where everything on a leaf goes
export type Spot = { line: Line; key?: Key; x: number; y: number; w: number; h: number }
/** How tall each kind of line is, as a share of its leaf. */
const TALL = { head: 0.09, note: 0.062, riddle: 0.075, small: 0.05, recipe: 0.056, keys: 0.085, entry: 0.088, picture: 0.33, bar: 0.1 } as const
export const LEAF = { left: { x: 0.045, w: 0.425 }, right: { x: 0.53, w: 0.425 }, top: 0.06, high: 0.88 } as const
/** Lines a text takes at a size, by a plain count of letters. */
export function wrap(text: string, letters: number): string[] { const out: string[] = []; let row = ''; for (const word of text.split(' ')) { if (row && (row + ' ' + word).length > letters) { out.push(row); row = word } else row = row ? row + ' ' + word : word } if (row) out.push(row); return out }
export const LETTERS_ACROSS = { note: 42, riddle: 34, small: 50, recipe: 46 } as const
/** Both leaves set out on the unit square of the open book, x to the right and y down. */
export function setOut(leaves: Leaves): Spot[] {
  const out: Spot[] = []
  for (const side of ['left', 'right'] as const) {
    const { x, w } = LEAF[side], lines = leaves[side]
    const tall = lines.map(line => line.t === 'say' ? TALL[line.look] * wrap(line.text, LETTERS_ACROSS[line.look]).length + 0.012 : TALL[line.t] + (line.t === 'bar' && line.detail ? 0.03 : 0))
    const all = tall.reduce((a, b) => a + b, 0), fit = Math.min(1, LEAF.high / all); let y: number = LEAF.top
    lines.forEach((line, i) => {
      const h = tall[i]! * fit
      if (line.t === 'keys') {
        const gap = 0.007, n = line.across ?? line.keys.length, weight = (k: Key) => line.across ? 1 : k.label.length <= 1 ? 3 : Math.max(5, k.label.length + 2), sum = line.across ? n : line.keys.reduce((a, k) => a + weight(k), 0); let at = x
        for (const key of line.keys) { const wide = (w - gap * (n - 1)) * weight(key) / sum; out.push({ line, key, x: at, y: y + h * 0.07, w: wide, h: h * 0.86 }); at += wide + gap }
      } else out.push({ line, ...line.t === 'entry' ? { key: line.key } : {}, x, y, w, h: h * (line.t === 'entry' ? 0.93 : 1) })
      y += h
    })
  }
  return out
}
/** The key under a point on the open book. */
export const keyAt = (spots: readonly Spot[], u: number, v: number): Key | null => spots.find(s => s.key && !s.key.off && u >= s.x && u <= s.x + s.w && v >= s.y && v <= s.y + s.h)?.key ?? null
