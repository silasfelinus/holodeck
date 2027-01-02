/** Local, rules-free card handling. Source cards are data; each listed slot is a physical copy. */
export type Card = Readonly<{ id: string; label: string; rank?: string; suit?: string; red?: boolean; theme?: 'robots' }>
export type Deck = Readonly<{ id: string; name: string; cards: readonly Card[] }>
const suits = [['Spades', '♠'], ['Hearts', '♥'], ['Clubs', '♣'], ['Diamonds', '♦']] as const
const ranks = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']
export const MAX_CARDS = 256
const makePlaying = (theme?: 'robots'): Deck => {
  const id = theme ?? 'classic'
  return {
    id, name: theme ? 'Kind Robots • 52 + 2 Jokers' : 'Classic • 52 cards',
    cards: [
      ...suits.flatMap(([name, suit], i) => ranks.map(rank => ({
        id: [id, name, rank].join(':'), label: rank + ' of ' + name, rank, suit, red: i % 2 === 1, theme,
      }))),
      ...(theme ? ['Gold', 'Coral'].map((color, i) => ({ id: id + ':joker:' + i, label: color + ' Joker', rank: 'Joker', suit: '★', red: !!i, theme })) : []),
    ],
  }
}
export const PLAYING_DECKS: readonly Deck[] = [makePlaying(), makePlaying('robots')]

/** One physical copy of a card. Two copies of the same card are two of these. */
export type Slot = Readonly<{ key: number; card: Card }>
export type Place = 'pile' | 'hand' | 'table'
const chance = (random: () => number) => {
  const value = random()
  if (!Number.isFinite(value) || value < 0 || value >= 1) throw new RangeError('Random draw')
  return value
}

/**
 * A snapshot of the chosen recipe: which card is in the pile, in a hand or on the table. The tablet and the
 * deck in the room (cards.ts) both work on this one. Never reshuffles or silently replenishes an empty pile.
 */
export class DeckTable {
  deck: Deck = PLAYING_DECKS[0]!
  /** A new one with every deal, so that whoever shows the cards knows they are others. */
  deals = 0
  #at: Record<Place, Slot[]> = { pile: [], hand: [], table: [] }
  constructor(deck = PLAYING_DECKS[0]!) { this.deal(deck) }
  get pile(): readonly Card[] { return this.#at.pile.map(slot => slot.card) }
  get hand(): readonly Card[] { return this.#at.hand.map(slot => slot.card) }
  get table(): readonly Card[] { return this.#at.table.map(slot => slot.card) }
  get left() { return this.#at.pile.length }
  /** The copies themselves. The last of the pile is its top, the last of the hand came last. */
  slots(place: Place): readonly Slot[] { return this.#at[place] }

  deal(deck: Deck = this.deck) {
    if (!deck.cards.length || deck.cards.length > MAX_CARDS) throw new RangeError('Deck size')
    this.deck = { ...deck, cards: [...deck.cards] }
    this.#at = { pile: this.deck.cards.map((card, key) => ({ key, card })), hand: [], table: [] }
    this.deals++
  }

  draw(random = Math.random): Card | undefined {
    const { pile } = this.#at
    if (!pile.length) return
    const slot = pile[Math.floor(chance(random) * pile.length)]!
    this.move(slot, 'hand')
    return slot.card
  }
  /** The top card, as a hand takes it. */
  top(to: 'hand' | 'table'): Slot | undefined {
    const slot = this.#at.pile.at(-1)
    if (slot) this.move(slot, to)
    return slot
  }
  /** Onto the end of wherever it goes: the top of the pile, the front of the hand. */
  move(slot: Slot, to: Place) {
    for (const list of Object.values(this.#at)) { const i = list.indexOf(slot); if (i >= 0) { list.splice(i, 1); this.#at[to].push(slot); return } }
  }
  /** Only what is in the pile: a card in a hand or on the table stays where it is. */
  shuffle(random = Math.random) {
    const { pile } = this.#at
    for (let i = pile.length - 1; i > 0; i--) { const j = Math.floor(chance(random) * (i + 1)); [pile[i], pile[j]] = [pile[j]!, pile[i]!] }
  }
  /** Every card back into the pile. */
  gather() { this.#at.pile.push(...this.#at.hand.splice(0), ...this.#at.table.splice(0)) }

  takeAll() { this.#at.hand.push(...this.#at.pile.splice(0)) }
  layOut() { this.#at.table.push(...this.#at.hand.splice(0), ...this.#at.pile.splice(0)) }
}

export function customDeck(pool: readonly Card[], selected: ReadonlySet<string>): Deck | undefined {
  const cards = [...new Map(pool.filter(card => selected.has(card.id)).map(card => [card.id, card])).values()]
  return cards.length > 0 && cards.length <= MAX_CARDS ? { id: 'custom', name: 'My custom deck', cards } : undefined
}
