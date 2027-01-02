import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CARD, Hand, Shake, Tops, below, covers, dealt, fan, fling, rest, sail, spread } from '../packages/toys/cards.ts'
import { DeckTable, PLAYING_DECKS } from '../packages/toys/decks.ts'
import type { Lying } from '../packages/toys/cards.ts'
import { chances } from '../packages/toys/world.ts'
import type { Vec3, World } from '../packages/toys/world.ts'

/** A floor at 0, and a table 0.74 high round x 0, z 1. */
const room = (table = true): World => {
  const on = (x: number, z: number) => table && Math.abs(x) < 0.5 && Math.abs(z - 1) < 0.4
  return {
    under: (x, z, y) => on(x, z) && y > 0.73 ? 0.74 : 0,
    trace(a, b, radius) {
      for (const [y, here] of [[0.74, on], [0, () => true]] as const) {
        if (a[1] < y + radius || b[1] >= y + radius) continue
        const at = (a[1] - y - radius) / (a[1] - b[1]), point = a.map((v, i) => v + (b[i]! - v) * at) as Vec3
        if (here(point[0], point[2])) return { at, point, normal: [0, 1, 0] }
      }
      return null
    },
  }
}

test('the deck keeps every copy through drawing, dealing, shuffling and gathering', () => {
  const deck = { ...PLAYING_DECKS[0]!, cards: [PLAYING_DECKS[0]!.cards[0]!, ...PLAYING_DECKS[0]!.cards] }, table = new DeckTable(deck)
  assert.equal(table.left, 53, 'the same card twice is two cards')
  const order = table.pile.map(card => card.id)
  table.shuffle(chances(7))
  assert.notDeepEqual(table.pile.map(card => card.id), order)
  assert.deepEqual(table.pile.map(card => card.id).sort(), [...order].sort())
  const top = table.slots('pile').at(-1)
  assert.equal(table.top('hand'), top)
  table.top('table'); table.move(top!, 'table')
  assert.deepEqual([table.left, table.hand.length, table.table.length], [51, 0, 2])
  table.shuffle(chances(8)); assert.equal(table.table.length, 2, 'a shuffle leaves what lies on the table')
  table.gather()
  assert.deepEqual([table.left, table.hand.length, table.table.length], [53, 0, 0])
  assert.equal(new Set(table.slots('pile').map(slot => slot.key)).size, 53)
})

test('a fan shows a corner of every card, however many there are', () => {
  for (const many of [1, 2, 5, 13, 54]) {
    const spots = fan(many)
    assert.equal(spots.length, many)
    assert.ok(Math.abs(spots[0]!.turn + spots.at(-1)!.turn) < 1e-9, 'it is the same on both sides')
    spots.slice(1).forEach((spot, i) => { assert.ok(spot.turn > spots[i]!.turn && spot.near > spots[i]!.near, 'the later card is in front') })
    assert.ok(spots.at(-1)!.turn <= 1.11)
  }
  assert.ok(fan(5, 2)[2]!.y > fan(5)[2]!.y, 'a chosen card stands out')
})

test('cards on top of each other lie on each other, and side by side on the table', () => {
  const first = rest([0, 0.74, 1], 0, []), second = rest([0.02, 0.74, 1], 0.4, [first]), aside = rest([0.2, 0.74, 1], 0, [first, second]), third = rest([0.03, 0.74, 1.02], -0.2, [first, second, aside])
  assert.deepEqual([first.level, second.level, aside.level, third.level], [0, 1, 0, 2])
  assert.ok(second.at[1] > first.at[1] && third.at[1] > second.at[1])
  assert.equal(rest([0, 0, 1], 0, [first, second]).level, 0, 'the floor under a table is another place')
  const at = (x: number, z: number, yaw = 0): Lying => ({ at: [x, 0, z], yaw, level: 0 })
  assert.ok(!covers(at(0, 0), at(CARD.w + 0.002, 0)))
  assert.ok(covers(at(0, 0), at(CARD.w - 0.01, 0)))
  // Turned on its side it reaches further.
  assert.ok(covers(at(0, 0), at(CARD.w + 0.005, 0, Math.PI / 2)))
})

test('a whole deck laid out covers nothing', () => {
  for (const many of [1, 7, 20, 52, 54]) {
    const spots = spread(many).map(({ x, z }): Lying => ({ at: [x, 0, z], yaw: 0, level: 0 }))
    spots.forEach((a, i) => spots.slice(i + 1).forEach(b => assert.ok(!covers(a, b), many + ' cards')))
    assert.ok(Math.max(...spots.map(spot => Math.abs(spot.at[0]))) < 0.55, 'within reach')
  }
})

test('a dealt card comes to lie where it is pointed', () => {
  const from: Vec3 = [0, 1.2, 0.3], down: Vec3 = [0, -0.55, 0.835]
  const on = dealt(room(), from, down, 0)
  assert.ok(Math.abs(on[1] - 0.74) < 0.002 && on[2] > 0.7 && on[2] < 1.4)
  assert.ok(Math.abs(dealt(room(false), from, down, 0)[1]) < 0.002)
  const ahead = dealt(room(false), from, [0, 0.6, 0.8], 0)
  assert.ok(ahead[1] === 0 && Math.hypot(ahead[0], ahead[2] - 0.3) < 2, 'pointed at the sky it is an easy throw')
  assert.ok(dealt({ trace: () => null, under: () => NaN }, from, down, 0.1).every(Number.isFinite), 'a floor that is not known yet is where they stand')
})

test('a thrown card sails and comes down; a faster one goes further', () => {
  const lands = (v: Vec3) => { const card = fling([0, 1.3, 2], v, 0); let n = 0; while (!sail(card, 1 / 72, room(false)) && n++ < 2000); assert.ok(n < 2000); assert.ok(Math.abs(card.at[1]) < 0.001); return card }
  const slow = lands([0, 0.5, 2]), fast = lands([0, 0.5, 6])
  assert.ok(fast.at[2] > slow.at[2] + 1)
  const wall: World = { under: () => 0, trace: (a, b, r) => b[2] > 3 ? { at: 0.5, point: [b[0], b[1], 3], normal: [0, 0, -1] } : room(false).trace(a, b, r) }, card = fling([0, 1.3, 2], [0, 0.5, 6], 0)
  let n = 0; while (!sail(card, 1 / 72, wall) && n++ < 2000);
  assert.ok(n < 2000 && card.at[2] < 3.01, 'a wall stops it')
})

test('a table that AR does not know is there once a card is laid on it', () => {
  const tops = new Tops(), bare = room(false), known = tops.over(bare)
  assert.equal(below(known, [0, 0.8, 1]), null, 'too far down to be laid on the floor')
  assert.equal(tops.teach([0, 0.77, 1]), 0.77)
  assert.equal(tops.teach([0.2, 0.79, 1.1]), 0.77, 'the same table, not a second one on top of it')
  assert.equal(below(known, [0.1, 0.85, 1]), 0.77)
  assert.equal(known.under(2, 2, 1), 0, 'only as wide as an arm reaches')
  const hit = known.trace([0, 1.2, 0.8], [0, 0.2, 1], 0.004)
  assert.ok(hit && Math.abs(hit.point[1] - 0.774) < 1e-9 && hit.normal[1] === 1)
  assert.equal(known.trace([3, 1.2, 0.8], [3, 0.2, 1], 0.004), null)
  tops.clear(); assert.equal(known.under(0, 1, 1), 0)
})

test('a hand that taps keeps its cards, and a hand that shakes is told from one that waves once', () => {
  const hand = new Hand()
  assert.deepEqual(hand.step(true, 1), { edge: 'close', tap: false })
  assert.deepEqual(hand.step(true, 1.1), { edge: null, tap: false })
  assert.deepEqual(hand.step(false, 1.2), { edge: 'open', tap: true })
  hand.step(true, 2); assert.deepEqual(hand.step(false, 3), { edge: 'open', tap: false })
  const shake = new Shake(), wave = new Shake()
  let shook = false
  for (let i = 0; i < 90; i++) shook = shake.step([Math.sin(i / 72 * 26) * 1.6, 0, 0], i / 72) || shook
  assert.ok(shook)
  for (let i = 0; i < 90; i++) assert.ok(!wave.step([Math.sin(i / 72 * 5) * 2.4, 0, 0], i / 72))
})
