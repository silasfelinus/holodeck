import assert from 'node:assert/strict'
import test from 'node:test'
import { POWER_TABS, POWERS_GO, drawPowers, powerAt, powerLayout, powersSignature, powersSpots } from '../apps/client/src/powersTablet.ts'
import type { PowerCard, PowersView } from '../apps/client/src/powersTablet.ts'
import { MOVE_ORDER } from '../packages/superfamous/moves.ts'
import { ACT_ORDER, SLOTS, SLOT_OF } from '../packages/superfamous/slots.ts'
import { TABLET_TABS, TAB_WIDTH, TAB_X } from '../apps/client/src/toolkitState.ts'

const cards: PowerCard[] = [...MOVE_ORDER.map(id => ({ id, slot: 'mobility' as const })), ...ACT_ORDER.map(id => ({ id, slot: SLOT_OF[id] }))]
  .map(card => ({ ...card, name: card.id, color: '#ffffff', picked: false, hidden: false }))
const by = (slot: keyof typeof SLOTS) => ({ name: SLOTS[slot].name, by: SLOTS[slot].hands })
const view = (change: Partial<PowersView> = {}): PowersView => ({ cards, slots: { mobility: by('mobility'), attack: by('attack'), utility: by('utility'), big: by('big') }, how: 'Squeeze.', works: true, ...change })

test('each equipped power has its own tab, and only visible cards can be chosen', () => {
  const hidden = cards.map(card => ({ ...card, hidden: card.id === 'soar' }))
  assert.deepEqual(POWER_TABS.flatMap(tab => powerLayout(cards, tab).map(p => p.card.id)).sort(), [...MOVE_ORDER, ...ACT_ORDER].sort())
  for (const tab of POWER_TABS) {
    for (const spot of powersSpots(view({ cards: hidden }), tab)) assert.equal(powerAt(view({ cards: hidden }), tab, spot.x + 1, spot.y + 1), spot.key)
    for (const { card, rect } of powerLayout(hidden, tab)) {
      assert.ok(rect.width > 85 && rect.y + rect.height < POWERS_GO.y)
      assert.equal(powerAt(view({ cards: hidden }), tab, rect.x + 1, rect.y + 1), card.hidden ? null : card.id)
    }
  }
  assert.equal(powerAt(view(), 'lab', 64, 280), null)
  assert.ok(TAB_X(TABLET_TABS.length - 1) + TAB_WIDTH <= 736)
})
test('the shortcut and redraw track location, tutorials, tabs and device', () => {
  assert.equal(powerAt(view({ works: false }), 'big', POWERS_GO.x + 1, POWERS_GO.y + 1), 'go')
  assert.equal(powerAt(view(), 'big', POWERS_GO.x + 1, POWERS_GO.y + 1), null)
  const identity = powersSignature(view(), 'mobility', 0)
  assert.notEqual(identity, powersSignature(view(), 'attack', 0))
  assert.notEqual(identity, powersSignature(view(), 'mobility', 1))
  assert.notEqual(identity, powersSignature(view({ controller: true }), 'mobility', 0))
  assert.notEqual(identity, powersSignature(view({ cards: cards.map(card => ({ ...card, tutorial: 'Updated tutorial' })) }), 'mobility', 0))
})

test('synthetic XR draw identifies the controller hand, while the flat tablet keeps flat labels', () => {
  const words: string[] = []
  const ctx = new Proxy({}, {
    get: (_, key) => key === 'fillText' ? (word: string) => words.push(word)
      : key === 'measureText' ? (word: string) => ({ width: word.length * 10 })
      : key === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => undefined,
  }) as CanvasRenderingContext2D
  const equipped = cards.map(card => ({ ...card, picked: card.id === 'slow', tutorial: 'Hold the trigger. You stay quick.' }))
  drawPowers(ctx, view({ controller: true, cards: equipped }), 'utility', () => null)
  for (const label of ['L Trigger', 'R Trigger', 'R B / Wrist', 'Stick + A', 'Left trigger', 'Hold the trigger. You stay quick.']) assert.ok(words.includes(label), label)
  words.length = 0
  drawPowers(ctx, view({ cards: equipped }), 'utility', () => null)
  assert.ok(words.includes('Utility'))
  assert.ok(!words.includes('L Trigger'))
})