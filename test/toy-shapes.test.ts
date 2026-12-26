import assert from 'node:assert/strict'
import { test } from 'node:test'
import { SHAPES, shape } from '../packages/toys/shapes.ts'
import { toyAt, toyCards, toyLine, toyRow, toySpots } from '../apps/client/src/toyTablet.ts'
import type { ToyView } from '../apps/client/src/toyTablet.ts'

test('every toy is right side out, painted, and light enough for a headset', () => {
  for (const name of SHAPES()) {
    const { positions: p, normals: n, colors, indices } = shape(name), points = p.length / 3
    assert.ok(points < 3200 && indices.length % 3 === 0 && indices.every(i => i < points), name)
    assert.ok(n.length === p.length && colors.length === points * 4 && [...p, ...n, ...colors].every(Number.isFinite), name)
    let inward = 0
    for (let i = 0; i < indices.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map(k => indices[i + k]! * 3) as [number, number, number], u = [0, 1, 2].map(k => p[a + k]! - p[b + k]!), v = [0, 1, 2].map(k => p[c + k]! - p[b + k]!)
      const f = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!], own = [0, 1, 2].map(k => n[a + k]! + n[b + k]! + n[c + k]!)
      if (Math.hypot(...f) > 1e-9 && f[0]! * own[0]! + f[1]! * own[1]! + f[2]! * own[2]! < 0) inward++
    }
    assert.equal(inward, 0, name + ' has faces that look inward')
  }
})
const view = (more: Partial<ToyView> = {}): ToyView => ({
  shelves: [{ id: 'toys', name: 'Toys', open: true }, { id: 'party', name: 'Party', open: false }], does: 'fire', wand: false, tips: [],
  cards: [{ id: 'superball', name: 'Superball launcher', color: '#ff4fa3', chosen: true, hands: [] }], name: 'Superball launcher', line: '', special: { name: 'The Big One', line: '' },
  side: 'right', headset: true, away: false, horde: { on: false, wave: 0, score: 0 }, board: { kind: 'horde', room: false, rows: [] }, who: 'CAT', fresh: null, limit: 24, out: 0, ...more,
})
test('the Assets tab begins with the items: a press on one asks for it, and the 3D models are behind a button', () => {
  const [card] = toyCards(view())
  assert.equal(toyAt(view(), false, card!.rect.x + 20, card!.rect.y + 20), 'superball')
  for (const many of [1, 2, 4, 6]) {
    const cards = Array.from({ length: many }, (_, i) => ({ ...view().cards[0]!, chosen: !i })), spots = toySpots(view({ cards, out: 1 }), true)
    for (const [i, a] of spots.entries()) {
      assert.ok(a.x >= 32 && a.y >= 158 && a.x + a.width <= 736.01 && a.y + a.height <= 504, a.key)
      for (const b of spots.slice(i + 1)) assert.ok(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y, `${a.key} lies over ${b.key}`)
    }
  }
  const press = (key: string, models = true, of = view({ out: 1 })) => { const spot = toySpots(of, models).find(one => one.key === key); return spot ? toyAt(of, models, spot.x + 2, spot.y + 2) : null }
  assert.equal(press('models'), 'models'); assert.equal(press('models', false), null, 'only for whoever may place them')
  assert.equal(press('shelf-party'), 'party'); assert.equal(press('letter-0', true, view({ horde: null, board: null })), null, 'no letters where nobody counts')
  assert.equal(press('left'), 'left'); assert.equal(press('horde'), 'horde'); assert.deepEqual(press('letter-2'), { letter: 2 })
  assert.equal(press('away', true, view()), null, 'nothing out, nothing to put away')
  assert.equal(press('horde', true, view({ horde: null })), null, 'no horde for what is no weapon')
  assert.deepEqual(press('letter-0', true, view({ horde: null })), { letter: 0 }, 'but it has a board')
  assert.deepEqual(toyRow('height', { score: 1240, wave: 7 }), { much: '12.4 m', how: '7 bounces' }); assert.deepEqual(toyRow('horde', { score: 23400, wave: 7 }), { much: '23,400', how: 'wave 7' })
})
test('the tab says where an item is', () => {
  assert.match(toyLine(view()), /right hand/)
  assert.match(toyLine(view({ cards: [{ ...view().cards[0]!, hands: ['left'] }] })), /In your left hand/)
  assert.match(toyLine(view({ away: true })), /toys of its own|its own toys/)
})
