import { DeckTable, PLAYING_DECKS, customDeck } from '../../../packages/toys/decks.ts'
import type { Card } from '../../../packages/toys/decks.ts'
import { FRONT, tabletSurface } from './tabletFront'

type Button = (label: string, x: number, y: number, w: number, h: number, active?: boolean, disabled?: boolean, size?: number) => void
type Control = { label: string; x: number; y: number; w: number; h: number; action: () => void; active?: boolean; disabled?: boolean }
const PAGE_SIZE = 12
export const DECK_ENTRY = { x: 578, y: 456, w: 158, h: 46 } // Beside the existing Models shortcut.

export class DeckTablet {
  table = new DeckTable()
  #page = 0
  #mode: 'hand' | 'table' | 'build' = 'hand'
  #selected = new Set<string>()
  #pool = PLAYING_DECKS.flatMap(deck => deck.cards)

  #controls(back: () => void): Control[] {
    const table = this.table, custom = customDeck(this.#pool, this.#selected)
    const showing = this.#mode === 'build' ? this.#pool : this.#mode === 'hand' ? table.hand : table.table
    const max = Math.max(0, Math.ceil(showing.length / PAGE_SIZE) - 1)
    const mode = (m: 'hand' | 'table' | 'build') => { this.#mode = m; this.#page = 0 }
    const deal = (deck: typeof table.deck) => { table.deal(deck); mode('hand') }
    return [
      { label: '‹ Assets', x: 32, y: 154, w: 120, h: 42, action: back },
      { label: 'Classic', x: 160, y: 154, w: 130, h: 42, action: () => deal(PLAYING_DECKS[0]!), active: this.#mode !== 'build' && table.deck.id === 'classic' },
      { label: 'Kind Robots', x: 298, y: 154, w: 150, h: 42, action: () => deal(PLAYING_DECKS[1]!), active: this.#mode !== 'build' && table.deck.id === 'robots' },
      { label: this.#mode === 'build' ? 'Use selected' : 'Build a deck', x: 456, y: 154, w: 170, h: 42, active: this.#mode === 'build', disabled: this.#mode === 'build' && !custom, action: () => { if (this.#mode === 'build') { if (custom) deal(custom) } else mode('build') } },
      ...(this.#mode === 'build' ? [
        { label: 'Cancel', x: 634, y: 154, w: 102, h: 42, action: () => mode('hand') },
        ...showing.slice(this.#page * PAGE_SIZE, (this.#page + 1) * PAGE_SIZE).map((card, i) => ({
          label: (this.#selected.has(card.id) ? '✓ ' : '') + card.rank + ' ' + card.suit + (card.theme ? ' · KR' : ''),
          ...this.#cardRect(i), active: this.#selected.has(card.id),
          action: () => { if (!this.#selected.delete(card.id)) this.#selected.add(card.id) },
        })),
      ] : [
        { label: 'Reset', x: 634, y: 154, w: 102, h: 42, action: () => deal(table.deck) },
        ...[
          ['Draw random', () => { table.draw(); mode('hand'); this.#page = Math.max(0, Math.ceil(table.hand.length / PAGE_SIZE) - 1) }, table.left === 0],
          ['Take all', () => { table.takeAll(); mode('hand') }, table.left === 0],
          ['Lay all out', () => { table.layOut(); mode('table') }, !table.left && !table.hand.length],
          ['Hand (' + table.hand.length + ')', () => mode('hand'), false],
          ['Table (' + table.table.length + ')', () => mode('table'), false],
        ].map(([label, action, disabled], i) => ({ label: label as string, action: action as () => void, disabled: disabled as boolean, x: 32 + i * 142, y: 244, w: 136, h: 42, active: i === (this.#mode === 'hand' ? 3 : 4) })),
      ]),
      { label: '‹ Previous', x: 32, y: 458, w: 136, h: 42, disabled: this.#page === 0, action: () => { this.#page-- } },
      { label: 'Next ›', x: 600, y: 458, w: 136, h: 42, disabled: this.#page >= max, action: () => { this.#page++ } },
    ]
  }

  #cardRect(i: number) { return { x: 32 + (i % 6) * 118, y: 293 + Math.floor(i / 6) * 81, w: 112, h: 74 } }

  draw(c: CanvasRenderingContext2D, button: Button) {
    for (const item of this.#controls(() => {})) button(item.label, item.x, item.y, item.w, item.h, item.active, item.disabled, 19)
    const showing = this.#mode === 'build' ? this.#pool : this.#mode === 'hand' ? this.table.hand : this.table.table
    c.fillStyle = FRONT.ink; c.font = 'bold 21px system-ui'
    c.fillText(this.#mode === 'build' ? this.#selected.size + ' selected • choose cards, then Use selected' : this.table.deck.name + '  /  ' + this.table.left + ' in the deck', 32, 226, 704)
    if (this.#mode !== 'build') {
      for (const [i, card] of showing.slice(this.#page * PAGE_SIZE, (this.#page + 1) * PAGE_SIZE).entries()) {
        const { x, y, w, h } = this.#cardRect(i)
        tabletSurface(c, x, y, w, h, card.theme ? '#17292a' : '#fcf3e1', card.theme ? '#ecbf73' : '#d6b889', 10)
        c.fillStyle = card.theme ? (card.red ? '#ffab98' : '#f6d38d') : card.red ? '#8b2020' : '#20202b'
        c.font = 'bold 24px system-ui'; c.fillText(card.rank + ' ' + card.suit, x + 9, y + 28, w - 18)
        c.font = '600 12px system-ui'; c.fillText(card.label, x + 9, y + 54, w - 18)
      }
      if (!showing.length) { c.fillStyle = FRONT.ink; c.font = '18px system-ui'; c.fillText(this.#mode === 'hand' ? 'Your hand is empty. Draw one or take the rest.' : 'No cards on the table yet.', 32, 337) }
    }
    c.fillStyle = FRONT.ink; c.font = '18px system-ui'
    c.fillText('Page ' + (this.#page + 1) + ' of ' + Math.max(1, Math.ceil(showing.length / PAGE_SIZE)), 334, 485)
  }

  press(x: number, y: number, back: () => void) {
    const hit = this.#controls(back).find(b => !b.disabled && x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h)
    if (!hit) return false
    hit.action()
    return true
  }
}
