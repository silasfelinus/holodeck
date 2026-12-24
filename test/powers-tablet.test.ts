import assert from 'node:assert/strict'
import test from 'node:test'
import { POWERS_GO, powerAt, powerLayout, powersSignature } from '../apps/client/src/powersTablet.ts'
import type { PowerCard, PowersView } from '../apps/client/src/powersTablet.ts'
import { MOVE_ORDER } from '../packages/superfamous/moves.ts'
import { ACT_ORDER, SLOTS, SLOT_OF } from '../packages/superfamous/slots.ts'
import { TABLET_TABS, TAB_WIDTH, TAB_X } from '../apps/client/src/toolkitState.ts'

const cards: PowerCard[] = [...MOVE_ORDER.map(id => ({ id, slot: 'mobility' as const })), ...ACT_ORDER.map(id => ({ id, slot: SLOT_OF[id] }))]
  .map(card => ({ ...card, name: card.id, color: '#ffffff', picked: false, hidden: false }))
const by = (slot: keyof typeof SLOTS) => ({ name: SLOTS[slot].name, by: SLOTS[slot].hands })
const view = (change: Partial<PowersView> = {}): PowersView => ({ cards, slots: { mobility: by('mobility'), attack: by('attack'), utility: by('utility'), big: by('big') }, how: 'Squeeze.', works: true, ...change })

test('the Powers tab shows every power once, on the face, below the tabs and touching nothing else', () => {
  const { cards: placed, labels } = powerLayout(cards)
  assert.deepEqual(placed.map(p => p.card.id).sort(), [...MOVE_ORDER, ...ACT_ORDER].sort())
  assert.deepEqual(labels.map(l => l.slot), ['mobility', 'attack', 'utility', 'big'])
  placed.forEach(({ rect: a }, i) => {
    assert.ok(a.width > 85 && a.x >= 32 && a.x + a.width <= 736.01 && a.y >= 149 && a.y + a.height < POWERS_GO.y, JSON.stringify(a))
    for (const { rect: b } of placed.slice(i + 1)) assert.ok(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y)
  })
  assert.ok(TAB_X(TABLET_TABS.length - 1) + TAB_WIDTH <= 736, 'every tab fits')
})

test('a press chooses the power under it; one still hidden and the gaps answer nothing', () => {
  for (const { card, rect } of powerLayout(cards).cards) assert.equal(powerAt(view(), rect.x + rect.width / 2, rect.y + rect.height / 2), card.id)
  assert.equal(powerAt(view(), 10, 10), null)
  const hidden = cards.map(card => ({ ...card, hidden: card.id === 'soar' })), soar = powerLayout(hidden).cards.find(p => p.card.id === 'soar')!.rect
  assert.equal(powerAt(view({ cards: hidden }), soar.x + 5, soar.y + 5), null)
})

test('the way to the city is there only where powers do not work', () => {
  const at = [POWERS_GO.x + 5, POWERS_GO.y + 5] as const
  assert.equal(powerAt(view(), ...at), null)
  assert.equal(powerAt(view({ works: false }), ...at), 'go')
})

test('the tab is drawn again when a choice, a place or a picture changes, and not otherwise', () => {
  const first = powersSignature(view(), 0)
  assert.equal(powersSignature(view(), 0), first)
  for (const [other, pictures] of [[view({ works: false }), 0], [view(), 1], [view({ how: 'Push.' }), 0], [view({ cards: cards.map((card, i) => ({ ...card, picked: !i })) }), 0]] as const) assert.notEqual(powersSignature(other, pictures), first)
  assert.equal(powersSignature(undefined, 3), '')
})
