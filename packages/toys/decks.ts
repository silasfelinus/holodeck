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

/** A snapshot of the chosen recipe. Never reshuffles or silently replenishes an empty pile. */
export class DeckTable {
  deck: Deck = PLAYING_DECKS[0]!
  #pile: Card[] = [...this.deck.cards]
  #hand: Card[] = []
  #table: Card[] = []
  get pile(): readonly Card[] { return this.#pile.slice() }
  get hand(): readonly Card[] { return this.#hand.slice() }
  get table(): readonly Card[] { return this.#table.slice() }
  get left() { return this.#pile.length }

  deal(deck: Deck = this.deck) {
    if (!deck.cards.length || deck.cards.length > MAX_CARDS) throw new RangeError('Deck size')
    this.deck = { ...deck, cards: [...deck.cards] }
    this.#pile = [...this.deck.cards]
    this.#hand = []
    this.#table = []
  }

  draw(random = Math.random): Card | undefined {
    if (!this.#pile.length) return
    const value = random()
    if (!Number.isFinite(value) || value < 0 || value >= 1) throw new RangeError('Random draw')
    const [card] = this.#pile.splice(Math.floor(value * this.#pile.length), 1)
    this.#hand.push(card!)
    return card
  }

  takeAll() { this.#hand.push(...this.#pile.splice(0)) }
  layOut() { this.#table.push(...this.#hand.splice(0), ...this.#pile.splice(0)) }
}

export function customDeck(pool: readonly Card[], selected: ReadonlySet<string>): Deck | undefined {
  const cards = [...new Map(pool.filter(card => selected.has(card.id)).map(card => [card.id, card])).values()]
  return cards.length > 0 && cards.length <= MAX_CARDS ? { id: 'custom', name: 'My custom deck', cards } : undefined
}
