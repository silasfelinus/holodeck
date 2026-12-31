import { test } from 'node:test'
import assert from 'node:assert/strict'
import { GripLatch, HandShare, SnapTurn, Steps, TOUCH, Touch, movement, nearestSpot, nextSpot, spotAt } from '../apps/client/src/tabletInput.ts'
import type { Spot } from '../apps/client/src/tabletInput.ts'
import { TABLET_TABS, TAB_WIDTH, TAB_X, tabOf, tabletActionAt } from '../apps/client/src/toolkitState.ts'

const pad = (x = 0, y = 0, face = false, trigger = false) => ({ x, y, face, trigger })

test('with the tablet out the free hand does the moving, whichever hand that is', () => {
  assert.deepEqual(movement('left', null), { walk: 'left', turns: false, teleport: 'right' })
  assert.deepEqual(movement('off', null), { walk: null, turns: false, teleport: 'both' })
  assert.deepEqual(movement('left', 'left'), { walk: 'right', turns: true, teleport: null })
  assert.deepEqual(movement('left', 'right'), { walk: 'left', turns: true, teleport: null })
  assert.deepEqual(movement('right', 'right'), { walk: 'left', turns: true, teleport: null })
  assert.deepEqual(movement('off', 'left'), { walk: null, turns: false, teleport: 'right' }, 'who never walks by stick still teleports, with the free hand')
})

test('the hand with the tablet moves nobody, and only a new push or press counts after it closes', () => {
  const hand = new HandShare()
  hand.step(pad(0, -1, true), 'away')
  assert.deepEqual(hand.yours, pad(0, -1, true))
  hand.step(pad(0, -1, true), 'holds')
  assert.deepEqual(hand.yours, pad(), 'opening it stops a walk at once')
  assert.equal(hand.tablet.face, false, 'a button already down as it opens presses nothing')
  hand.step(pad(), 'holds')
  hand.step(pad(1, 0, true, true), 'holds')
  assert.deepEqual(hand.tablet, pad(1, 0, true, true))
  hand.step(pad(1, 0, true, true), 'holds')
  assert.deepEqual(hand.tablet, pad(1, 0), 'one press is pressed once')
  hand.step(pad(1, 0, true, true), 'away')
  assert.deepEqual(hand.yours, pad(), 'still pushed over as it closes: nobody is moved')
  assert.equal(hand.hasStick, true)
  hand.step(pad(), 'away')
  assert.equal(hand.hasStick, false)
  hand.step(pad(1, 0, true, true), 'away')
  assert.deepEqual(hand.yours, pad(1, 0, true, true), 'the usual controls are back')
})

test('a pointing hand keeps what it began: a walk past the tablet, or a scroll that slips off it', () => {
  const hand = new HandShare()
  hand.step(pad(), 'away'); hand.step(pad(0, -1), 'away'); hand.step(pad(0, -1), 'points')
  assert.equal(hand.yours.y, -1); assert.equal(hand.tablet.y, 0)
  hand.step(pad(), 'points'); hand.step(pad(0, 1, true), 'points')
  assert.equal(hand.yours.y, 0); assert.equal(hand.tablet.y, 1); assert.equal(hand.tablet.face, true)
  hand.step(pad(0, 1, true), 'away')
  assert.deepEqual(hand.yours, pad()); assert.equal(hand.tablet.y, 1)
})

test('one turn for each push sideways, and none for a push ahead', () => {
  const turn = new SnapTurn()
  assert.equal(turn.step({ x: 0.9, y: 0 }), 1)
  assert.equal(turn.step({ x: 1, y: 0 }), 0)
  turn.step({ x: 0, y: 0 })
  assert.equal(turn.step({ x: -0.9, y: 0.1 }), -1)
  turn.step({ x: 0, y: 0 })
  assert.equal(turn.step({ x: 0.72, y: -0.9 }), 0)
})

test('the highlight takes one step for a push and more while it is kept there', () => {
  const steps = new Steps()
  assert.equal(steps.step({ x: 0.9, y: 0 }, 0), 'right')
  assert.equal(steps.step({ x: 0.9, y: 0 }, 200), null)
  assert.equal(steps.step({ x: 0.9, y: 0 }, 410), 'right')
  assert.equal(steps.step({ x: 0.9, y: 0 }, 545), 'right')
  assert.equal(steps.step({ x: 0, y: 0 }, 550), null)
  assert.equal(steps.step({ x: 0, y: -0.9 }, 560), 'up')
  assert.equal(steps.step({ x: 0, y: 0.4 }, 600), null)
  steps.step({ x: 0, y: 0 }, 610)
  assert.equal(steps.step({ x: 0.71, y: 0.7 }, 1000), 'right')
  for (let i = 1; i < 20; i++) assert.equal(steps.step({ x: 0.7, y: 0.7 + (i % 2) * 0.02 }, 1000 + i * 14), null, 'a corner does not run off')
  assert.equal(steps.step({ x: 0.1, y: 0.9 }, 1300), 'down', 'a plain change of way is taken at once')
})

test('the stick reaches every button of a page and every tab, and gets back', () => {
  for (const page of ['comfort', 'looks', 'sky', 'fit', 'media-3d', 'artwork'] as const) {
    // The page's own hit map, felt out on a fine grid: each answer's middle and size.
    const found = new Map<string, Spot>()
    for (let y = 2; y < 512; y += 4) for (let x = 2; x < 768; x += 4) {
      const key = tabletActionAt(page, x, y, { sorter: true, artwork: true })
      if (!key) continue
      const was = found.get(key) ?? { key, x, y, width: 0, height: 0 }
      found.set(key, { ...was, width: Math.max(was.width, x - was.x), height: Math.max(was.height, y - was.y) })
    }
    const spots = [...found.values()], seen = new Set([spots[0]!.key]), todo = [spots[0]!]
    while (todo.length) { const from = todo.pop()!; for (const way of ['up', 'down', 'left', 'right'] as const) { const to = nextSpot(spots, from, way); if (to && !seen.has(to.key)) { seen.add(to.key); todo.push(to) } } }
    assert.deepEqual([...seen].sort(), spots.map(s => s.key).sort(), page)
  }
  const tabs = TABLET_TABS.map(([key], i): Spot => ({ key, x: TAB_X(i), y: 85, width: TAB_WIDTH, height: 64 }))
  assert.equal(nextSpot(tabs, tabs[0]!, 'right')?.key, 'places')
  assert.equal(nextSpot(tabs, tabs[0]!, 'left'), undefined, 'the edge is the edge')
  assert.equal(spotAt(tabs, { x: TAB_X(2) + 5, y: 100 })?.key, 'items')
  assert.equal(nearestSpot(tabs, { x: 700, y: 400, width: 10, height: 10 })?.key, 'comfort')
})

test('every page knows its tab', () => {
  assert.equal(tabOf('vault-search'), 'items'); assert.equal(tabOf('fit'), 'comfort'); assert.equal(tabOf('ar-comfort'), 'comfort'); assert.equal(tabOf('effects-saved'), 'comfort'); assert.equal(tabOf('sky'), 'comfort'); assert.equal(tabOf('friends'), 'library-player')
  assert.equal(tabOf('powers'), 'powers'); assert.equal(tabOf('desktop'), undefined)
})

const tip = (front: number, x = 100, y = 100) => ({ x, y, front })
test('a fingertip presses as it lifts, like on a phone', () => {
  const touch = new Touch()
  assert.equal(touch.step(tip(0.03), false), null)
  assert.deepEqual(touch.step(tip(-0.002), false), { kind: 'down', at: { x: 100, y: 100 } })
  assert.equal(touch.step(tip(-0.01, 110), false)?.kind, 'move')
  assert.equal(touch.step(tip(0.005, 110), false)?.kind, 'move', 'a tremble at the glass is one touch')
  assert.deepEqual(touch.step(tip(0.02, 110), false), { kind: 'up', at: { x: 100, y: 100 } })
  assert.equal(touch.slid, false)
  assert.equal(touch.step(tip(-0.002), false)?.kind, 'down', 'and again')
  touch.step(tip(-0.002, 200), false)
  assert.equal(touch.slid, true)
})

test('a hand on its way through, from behind, or closing on the tablet presses nothing', () => {
  const touch = new Touch()
  assert.equal(touch.step(tip(-0.002), false), null, 'it was never in front')
  touch.step(tip(0.03), false); touch.step(tip(-0.002), false)
  assert.equal(touch.step(tip(TOUCH.through - 0.01), false)?.kind, 'cancel')
  assert.equal(touch.step(tip(-0.01), false), null, 'coming back out')
  touch.step(tip(0.03), false); touch.step(tip(-0.002), false)
  assert.equal(touch.step(tip(-0.002), true)?.kind, 'cancel', 'the grip takes the tablet across')
  touch.step(tip(0.03, 900), false)
  assert.equal(touch.step(tip(-0.002, 900), false), null, 'beside the screen')
  assert.equal(Touch.near(tip(0.04)), true); assert.equal(Touch.near(tip(0.2)), false); assert.equal(Touch.near(null), false)
})

test('a grip that took hold stays closed on it when the tablet opens in that hand', () => {
  const grip = new GripLatch()
  assert.equal(grip.step(true, false, false), true)
  assert.equal(grip.step(true, true, true), true, 'flying on while the tablet opens, and past a sign')
  assert.equal(grip.step(false, true, false), false)
  assert.equal(grip.step(true, true, false), false, 'a full hand takes hold of nothing new')
  assert.equal(grip.step(true, false, false), false, 'nor by the tablet closing under it')
  grip.step(false, false, false)
  assert.equal(grip.step(true, false, true), false, 'closed on a sign')
  assert.equal(grip.step(true, false, false), true, 'and past it, it takes off')
})

test('Media shelves share the main tabs and Settings no longer repeats Gallery destinations', () => {
  assert.equal(tabOf('library'), 'library-player')
  assert.equal(tabOf('artwork'), 'gallery-menu')
  assert.equal(tabletActionAt('library', TAB_X(0) + 2, 90), 'powers')
  assert.equal(tabletActionAt('comfort', 40, 414), 'effects')
  assert.equal(tabletActionAt('comfort', 400, 414), 'looks')
  assert.equal(tabletActionAt('comfort', 40, 470), 'ar-comfort')
  assert.equal(tabletActionAt('ar-comfort', 40, 170), 'ar-reduced')
  assert.equal(tabletActionAt('ar-comfort', 40, 230), 'ar-density')
  assert.equal(tabletActionAt('ar-comfort', 40, 290), 'ar-horror')
  assert.equal(tabletActionAt('ar-comfort', 40, 350), 'ar-flashes')
  assert.equal(tabletActionAt('ar-comfort', 40, 420), 'comfort')
  assert.equal(tabletActionAt('ar-comfort', 40, 476), 'ar-wall')
  assert.equal(tabletActionAt('comfort', 40, 508, { sorter: true, artwork: true }), null)
  assert.equal(tabletActionAt('gallery-menu', 40, 271, { artwork: true }), 'artwork')
  assert.equal(tabletActionAt('gallery-menu', 40, 361, { sorter: true }), 'art-sorter')
})
