// The tables on Ione's shoulder (t-139): blackjack and one die. In-game
// credits only, never money, and the odds are on the card. Pure: the shuffle
// comes from the caller.
import type { Ledger } from './ledger.ts'

export type Card = { rank: number; suit: number }
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'], SUITS = ['♠', '♥', '♦', '♣']
export const face = (card: Card) => RANKS[card.rank]! + SUITS[card.suit]!
export const red = (card: Card) => card.suit === 1 || card.suit === 2
/** Best total, and whether an ace still counts as eleven in it. */
export function total(cards: readonly Card[]): { points: number; soft: boolean } {
  const low = cards.reduce((n, c) => n + Math.min(10, c.rank + 1), 0), soft = low <= 11 && cards.some(c => c.rank === 0)
  return { points: low + (soft ? 10 : 0), soft }
}
export type Hand = { bet: number; shoe: readonly Card[]; you: readonly Card[]; dealer: readonly Card[]; over: null | 'blackjack' | 'won' | 'lost' | 'push' | 'bust'; doubled: boolean }

export function shoe(random: () => number): Card[] {
  const cards = Array.from({ length: 52 }, (_, i) => ({ rank: i % 13, suit: Math.floor(i / 13) }))
  for (let i = cards.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [cards[i], cards[j]] = [cards[j]!, cards[i]!] }
  return cards
}
const natural = (cards: readonly Card[]) => cards.length === 2 && total(cards).points === 21
export function deal(bet: number, cards: readonly Card[]): Hand {
  const you = [cards[0]!, cards[2]!], dealer = [cards[1]!, cards[3]!], hand: Hand = { bet, shoe: cards.slice(4), you, dealer, over: null, doubled: false }
  if (natural(you)) return { ...hand, over: natural(dealer) ? 'push' : 'blackjack' }
  return natural(dealer) ? { ...hand, over: 'lost' } : hand
}
export function hit(hand: Hand): Hand {
  if (hand.over) return hand
  const you = [...hand.you, hand.shoe[0]!], next = { ...hand, you, shoe: hand.shoe.slice(1) }, points = total(you).points
  return points > 21 ? { ...next, over: 'bust' } : points === 21 ? stand(next) : next
}
/** The dealer draws to sixteen and stands on every seventeen. */
export function stand(hand: Hand): Hand {
  if (hand.over) return hand
  let dealer = hand.dealer, cards = hand.shoe
  while (total(dealer).points < 17) { dealer = [...dealer, cards[0]!]; cards = cards.slice(1) }
  const you = total(hand.you).points, them = total(dealer).points
  return { ...hand, dealer, shoe: cards, over: them > 21 || you > them ? 'won' : you === them ? 'push' : 'lost' }
}
export function double(hand: Hand): Hand {
  if (hand.over || hand.you.length !== 2) return hand
  const next = hit({ ...hand, bet: hand.bet * 2, doubled: true })
  return next.over ? next : stand(next)
}
/** What comes back across the table, stake included. The stake went over when the cards were dealt. Blackjack pays three to two. */
export function payout(hand: Hand): number {
  if (hand.over === 'blackjack') return Math.floor(hand.bet * 2.5)
  return hand.over === 'won' ? hand.bet * 2 : hand.over === 'push' ? hand.bet : 0
}
export const BETS = [5, 20, 50] as const
export const canBet = (ledger: Ledger, bet: number) => ledger.credits >= bet
/** Four, five or six doubles it: an honest coin with extra corners. */
export const roll = (random: () => number) => 1 + Math.floor(random() * 6)
export const dieWins = (n: number) => n >= 4
