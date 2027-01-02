import assert from 'node:assert/strict'
import test from 'node:test'
import { FACE, paintFace, paintSheet, planSheet } from '../apps/client/src/cardArt.ts'
import { PLAYING_DECKS, type Card, type Deck } from '../packages/toys/decks.ts'

function canvas() {
  const text: string[] = []
  const paths: string[] = []
  const context = new Proxy({
    canvas: { width: FACE.w, height: FACE.h },
    fillText: (word: string) => text.push(word),
    measureText: (word: string) => ({ width: word.length * 12 }),
    createLinearGradient: () => ({ addColorStop: () => {} }),
    createRadialGradient: () => ({ addColorStop: () => {} }),
    moveTo: () => paths.push('point'),
    lineTo: () => paths.push('edge'),
  }, { get: (target, key) => Reflect.get(target, key) ?? (() => {}) })
  return { context: context as unknown as CanvasRenderingContext2D, text, paths }
}

test('named cards paint the identified deck/category and readable title rather than a shared fallback star', () => {
  const cards: [Card, string][] = [
    [{ id: 'tarot:kind-robots:the-fool', label: 'The Fool' }, 'KIND ROBOTS TAROT'],
    [{ id: 'tarot:superkate:the-world', label: 'The World' }, 'SUPERKATE TAROT'],
    [{ id: 'tarot:zuzu:the-empress', label: 'The Empress' }, 'ZUZU TAROT'],
    [{ id: 'kind-robots:character:4', label: 'Capable Captain' }, 'CHARACTER'],
    [{ id: 'kind-robots:facet:5', label: 'Twilight Orchard' }, 'FACET'],
  ]
  for (const [card, header] of cards) {
    const { context, paths, text } = canvas()
    paintFace(context, card)
    assert.equal(text[0], header)
    assert.equal(text.slice(1).join(' '), card.label)
    // Borders and emblems here have no more than two straight edges. The old
    // fallback star alone needed nine.
    assert.ok(paths.filter(x => x === 'edge').length < 9)
  }
})

test('the physical card atlas puts ordinary and named faces in distinct real cells', () => {
  const classic = PLAYING_DECKS[0]!.cards.find(c => c.rank === '7' && c.suit === '♥')!
  const robots = PLAYING_DECKS[1]!.cards.find(c => c.rank === '3' && c.suit === '♣')!
  const tarot = { id: 'tarot:zuzu:the-fool', label: 'The Fool' }
  const deck: Deck = { id: 'custom', name: 'Mixed', cards: [classic, robots, tarot, classic] }
  const sheet = planSheet(deck)
  assert.deepEqual([...sheet.cell.values()], [0, 1, 2])
  assert.equal(sheet.back, 3)
  const { context, text } = canvas()
  context.canvas.width = sheet.width
  context.canvas.height = sheet.height
  paintSheet(deck, sheet, context)
  assert.deepEqual(text, ['7', '7', '3', '3', 'ZUZU TAROT', 'The Fool'])
})
