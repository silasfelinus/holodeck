// The laboratory without a headset: what the cauldron says, the globes at hand, and the grimoire
// as an ordinary panel. Every one of the three hundred can be read about, brewed and broken from
// here with a keyboard or a screen reader, without ever aiming at anything.
import { BENCH } from '../../../packages/alchemy-lab/plan.ts'
import { answerWords, roomWords } from '../../../packages/alchemy-lab/pages.ts'
import type { Grimoire, Key, Line, Wish } from '../../../packages/alchemy-lab/pages.ts'
import { elementOf } from '../../../packages/alchemy-lab/rules/engine.ts'
import { lookOf } from '../../../packages/alchemy-lab/rules/looks.ts'
import type { LabSound } from '../../../packages/alchemy-lab/rules/sound.ts'

type Acts = { wish(wish: Wish): void; sound(sound: LabSound): void; go(alcove: number): void; painting(id: string): string | null }
const make = <K extends keyof HTMLElementTagNameMap>(tag: K, name = '', text = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); if (name) e.className = name; if (text) e.textContent = text; return e }

export class LabPage {
  private readonly hud = make('div', 'lab-hud'); private readonly words = make('p', 'lab-words'); private readonly more = make('p', 'lab-more'); private readonly bench = make('div', 'lab-bench'); private readonly panel = make('section', 'lab-book')
  private readonly leaves: [HTMLDivElement, HTMLDivElement] = [make('div', 'lab-leaf'), make('div', 'lab-leaf')]; private readonly find = make('input', 'lab-find'); private readonly opener = make('button', 'lab-key', 'Grimoire'); private readonly closer = make('button', 'lab-key lab-close', 'Close')
  private mode: 'shut' | 'book' | 'card' = 'shut'; private shown = false; private told = ''; private at = -1; private benchTold = ''; private badge = ''; private badgeMore = ''; private badgeFor = 0
  private readonly quiet: HTMLButtonElement; private readonly canvas: HTMLCanvasElement; private readonly book: Grimoire; private readonly acts: Acts

  constructor(canvas: HTMLCanvasElement, book: Grimoire, acts: Acts) {
    this.canvas = canvas; this.book = book; this.acts = acts; const { hud, panel, find } = this
    hud.hidden = true; const say = make('div', 'lab-say'); say.setAttribute('role', 'status'); say.append(this.words, this.more)
    const turn = make('div', 'lab-turn'); turn.setAttribute('role', 'group'); turn.setAttribute('aria-label', 'Around the room')
    const key = (label: string, text: string, run: () => void) => { const b = make('button', 'lab-key', text); b.type = 'button'; b.setAttribute('aria-label', label); b.title = label; b.addEventListener('click', run); turn.append(b); return b }
    key('Previous collection', '‹', () => { this.walk(-1) }); key('Back to the cauldron', 'Cauldron', () => { this.at = -1; this.acts.wish({ kind: 'go', alcove: -1 }) }); key('Next collection', '›', () => { this.walk(1) })
    this.quiet = key('Mute the laboratory', 'Mute', () => { this.press('mute') })
    this.opener.type = this.closer.type = 'button'; this.opener.setAttribute('aria-expanded', 'false'); this.opener.addEventListener('click', () => { this.open(this.mode !== 'book') }); turn.append(this.opener)
    this.bench.setAttribute('role', 'group'); this.bench.setAttribute('aria-label', 'Workbench')
    panel.hidden = true; panel.setAttribute('aria-label', 'Grimoire'); find.type = 'search'; find.placeholder = 'Search names, notes and riddles'; find.setAttribute('aria-label', 'Search the grimoire'); find.addEventListener('input', () => { this.book.search(find.value) })
    this.closer.addEventListener('click', () => { this.open(false) }); const top = make('div', 'lab-top'); top.append(find, this.closer); panel.append(top, ...this.leaves)
    panel.addEventListener('click', event => { const b = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-key]'); if (b) this.press(b.dataset.key!) })
    // The room's keys are not the page's while somebody types or steps through the book.
    hud.addEventListener('keydown', event => { if (event.key === 'Escape' && this.mode !== 'shut') { event.preventDefault(); this.open(false); this.opener.focus() } event.stopPropagation() }); for (const kind of ['pointerdown', 'wheel'] as const) hud.addEventListener(kind, event => { event.stopPropagation() }, { passive: true })
    hud.append(say, this.bench, turn, panel); canvas.parentElement?.append(hud)
  }
  private walk(by: number) { this.at = this.at < 0 ? by > 0 ? 0 : 9 : (this.at + by + 10) % 10; this.acts.go(this.at) }
  show(on: boolean) { if (on === this.shown) return; this.shown = on; this.hud.hidden = !on; if (!on) this.open(false) }
  open(on: boolean) { this.mode = on ? 'book' : 'shut'; this.turn() }
  /** The riddle of one empty place, or one globe, by itself. */
  read(id: string) { void id; if (this.mode !== 'book') this.mode = 'card'; this.turn() }
  private turn() { this.panel.hidden = this.mode === 'shut'; this.panel.classList.toggle('lab-card', this.mode === 'card'); this.opener.setAttribute('aria-expanded', String(this.mode === 'book')); this.told = '' }
  tell(line: string, more = '') { this.badge = line; this.badgeMore = more; this.badgeFor = 330 }
  private press(key: string) {
    const wish = this.book.press(key); this.acts.sound(key.startsWith('hint') ? 'hint' : 'page'); if (key.startsWith('tab') || key.startsWith('list')) this.find.value = ''
    if (wish) { if (wish.kind === 'go' || wish.kind === 'leave') { if (wish.kind === 'go') this.at = wish.alcove; this.open(false) } this.acts.wish(wish) }
  }

  private button(key: Key): HTMLButtonElement { const b = make('button', 'lab-key', key.label); b.type = 'button'; b.dataset.key = key.id; if (key.say) b.setAttribute('aria-label', key.say); if (key.on !== undefined) b.setAttribute('aria-pressed', String(key.on)); b.disabled = !!key.off; return b }
  private orb(id: string, found: boolean): HTMLSpanElement { const s = make('span', 'lab-orb'), own = lookOf(id), painting = found ? this.acts.painting(id) : null; s.setAttribute('aria-hidden', 'true'); s.style.background = !found ? '#1c1420' : (painting ? `center/cover url("${painting}"), ` : '') + `radial-gradient(circle at 38% 32%, ${own.bright}, ${own.deep})`; if (!found) s.textContent = '?'; return s }
  private line(line: Line): HTMLElement | null {
    if (line.t === 'head') return make('h2', '', line.text)
    if (line.t === 'say') return make('p', 'lab-' + line.look, line.text)
    if (line.t === 'picture') { const o = this.orb(line.element, line.found); o.classList.add('lab-big'); return o }
    if (line.t === 'entry') { const b = this.button(line.key); b.className = 'lab-entry'; b.prepend(this.orb(line.element, line.found)); return b }
    if (line.t === 'bar') { const d = make('div', 'lab-bar'), bar = make('progress'); bar.max = line.of; bar.value = line.value; bar.setAttribute('aria-label', line.label); d.append(make('strong', '', line.label), make('span', '', line.value + ' of ' + line.of)); if (line.detail) d.append(make('small', '', line.detail)); d.append(bar); return d }
    // The page has a search field of its own.
    const keys = line.keys.filter(k => k.id !== 'spell' && !k.id.startsWith('letter:')); if (!keys.length) return null
    const row = make('div', 'lab-keys'); row.append(...keys.map(k => this.button(k))); return row
  }
  /** Every frame; writes only what has changed. */
  update() {
    if (!this.shown) return
    const { book } = this, { lab } = book, { now } = lab.pot, say = now.stage === 'showing' ? answerWords(now.result) : now.stage !== 'brewing' && this.badgeFor-- > 0 ? { line: this.badge, more: this.badgeMore } : roomWords(lab)
    if (this.words.textContent !== say.line) this.words.textContent = say.line; if (this.more.textContent !== say.more) this.more.textContent = say.more
    const at = lab.keeper.atHand(BENCH.length + 6).filter(id => lab.known(id)), bench = at.map(id => id + !!this.acts.painting(id)).join() + lab.pot.open
    if (bench !== this.benchTold) { this.benchTold = bench; const focused = (document.activeElement as HTMLElement | null)?.dataset.use; this.bench.replaceChildren(...at.map(id => { const b = make('button', 'lab-hand'), name = elementOf(id)!.name; b.type = 'button'; b.dataset.use = id; b.disabled = !lab.pot.open; b.setAttribute('aria-label', 'Put ' + name + ' in the cauldron'); b.append(this.orb(id, true), make('span', '', name)); b.addEventListener('click', () => { this.acts.wish({ kind: 'pot', element: id }) }); return b })); if (focused) this.bench.querySelector<HTMLElement>(`[data-use="${focused}"]`)?.focus() }
    const muted = String(lab.keeper.settings.muted); if (this.quiet.getAttribute('aria-pressed') !== muted) this.quiet.setAttribute('aria-pressed', muted)
    if (this.mode === 'shut') return
    const told = [book.turned, lab.keeper.version, lab.keeper.state, lab.pot.open, lab.secret, this.mode, book.tab === 'notes' ? book.wonders?.around().map(a => a.label).join() + lab.pot.now.stage : ''].join(); if (told === this.told) return; this.told = told
    const focused = this.panel.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.key : undefined, { left, right } = book.leaves(), look = lab.keeper.settings
    this.hud.dataset.size = look.textSize; this.hud.dataset.contrast = String(look.contrast); this.leaves[0].hidden = this.mode === 'card'; this.find.hidden = this.mode === 'card' || book.tab !== 'globes' && book.tab !== 'riddles'
    this.leaves[0].replaceChildren(...left.map(l => this.line(l)).filter(e => e !== null)); this.leaves[1].replaceChildren(...right.map(l => this.line(l)).filter(e => e !== null))
    if (focused) (this.panel.querySelector<HTMLElement>(`[data-key="${CSS.escape(focused)}"]:not(:disabled)`) ?? this.closer).focus()
  }
  dispose() { this.hud.remove() }
}
