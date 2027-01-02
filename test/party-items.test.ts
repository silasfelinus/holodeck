import assert from 'node:assert/strict'
import { test } from 'node:test'
import { MAX_FLASHES_PER_SECOND } from '../packages/resonance/flash.ts'
import { BUBBLES, Bubbles } from '../packages/toys/bubbles.ts'
import { DanceFloor, FLOOR, Mirrors } from '../packages/toys/dancefloor.ts'
import { ITEMS, ITEM_ORDER, SHELVES, shelfOf } from '../packages/toys/items.ts'
import { POI, Poi, roundAxis, spinRate } from '../packages/toys/poi.ts'
import { PAINT, PIECE, Ribbons, across, arch } from '../packages/toys/ribbons.ts'
import { PICTURED, SHAPES } from '../packages/toys/shapes.ts'
import { bandsOf, fits, pitchOf, quiet } from '../packages/toys/song.ts'
import { boxWorld, long, sub } from '../packages/toys/world.ts'
import type { Vec3 } from '../packages/toys/world.ts'
import { Solids } from '../packages/superfamous/solids.ts'

const DT = 1 / 72
const room = boxWorld(new Solids([
  { min: [-5, 0, 5], max: [5, 4, 6] }, { min: [-5, 0, -6], max: [5, 4, -5] }, { min: [5, 0, -6], max: [6, 4, 6] }, { min: [-6, 0, -6], max: [-5, 4, 6] }, { min: [-6, 4, -6], max: [6, 5, 6] }, { min: [1, 0, 1], max: [2, 0.9, 2] },
] as never))

test('every item is on one shelf, and what is for a party is counted by nobody', () => {
  assert.deepEqual(SHELVES.flatMap(({ id }) => shelfOf(id)), ITEM_ORDER.filter(id => id !== 'plunger' && !ITEMS[id].hidden))
  for (const id of shelfOf('party')) { assert.equal(ITEMS[id].board, null); assert.equal(ITEMS[id].weapon, false); assert.ok(PICTURED[id]!.every(({ shape }) => SHAPES().includes(shape)), id) }
})
test('paint stays where the hand was, keeps its width through a turn of the wrist, and comes to an end', () => {
  const air = new Ribbons(100), stroke = air.begin('paint', [0, 1, 0], [0, 1, 0], 10)
  assert.equal(air.draw(stroke, [0.01, 1, 0], [0, 1, 0], 10), false, 'a hand that rests paints nothing')
  for (let i = 1; i <= 40; i++) air.draw(stroke, [i * 0.05, 1, 0], [0, i % 2 ? 1 : -1, 0], 10 + i * DT)
  assert.equal(air.filled, 40); assert.deepEqual(air.changed(), [0, 40]); assert.equal(air.changed(), null)
  for (let i = 0; i < 40; i++) assert.ok(air.data[i * PIECE + 9]! * air.data[i * PIECE + 13]! > 0, 'no knot')
  assert.ok(air.busy(10 + PAINT.stays - 1) && !air.busy(12 + PAINT.stays))
  // A hand that comes near it strikes one of its bands: red above, violet below.
  assert.equal(air.near([1, 0.93, 0.01], 0.06, 12)?.band, 6); assert.equal(air.near([1, 1.07, 0.01], 0.06, 12)?.band, 0); assert.equal(air.near([1, 1.3, 0], 0.06, 12), null); assert.equal(air.near([1, 1, 0], 0.06, 12 + PAINT.stays), null, 'not once it is gone')
  // However long somebody paints there is no more of it.
  for (let i = 0; i < 1000; i++) air.draw(stroke, [2 + Math.sin(i / 9), 1 + Math.cos(i / 9), i * 0.05], [0, 1, 0], 11 + i * DT)
  assert.equal(air.filled, 100); assert.ok(air.data.every(Number.isFinite))
  // Somebody who is sent elsewhere draws no line from here to there.
  assert.equal(air.draw(stroke, [500, 1, 0], [0, 1, 0], 30), false)
  assert.equal(air.draw(stroke, [500.1, 1, 0], [0, 1, 0], 30), true)
})
test('a rainbow stands on both its feet', () => {
  const from: Vec3 = [1, 1.2, 2], to: Vec3 = [9, 0, 2]
  assert.ok(long(sub(arch(from, to, 0).at, from)) < 1e-6 && long(sub(arch(from, to, 1).at, to)) < 1e-6)
  assert.ok(arch(from, to, 0.5).at[1] > 3.5); for (let k = 0; k <= 1; k += 0.1) assert.ok(Math.abs(long(arch(from, to, k).side) - 1) < 1e-6)
  assert.ok(arch(from, to, 0.5).side[1] < -0.9, 'red outside, violet inside')
  // A stroke is as wide as the brush whichever way it goes, and whatever the wrist does.
  for (const way of [[1, 0, 0], [0, 1, 0], [-1, 1, 0.2], [0, 0, 1], [0.1, 0, 1]] as Vec3[]) { const side = across(way, [0, 0, 1], [1, 0, 0]), go = long(way); assert.ok(Math.abs(long(side) - 1) < 1e-6 && Math.abs((side[0] * way[0] + side[1] * way[1] + side[2] * way[2]) / go) < 0.2, way.join()) }
})
test('a poi hangs, swings with the hand, and goes round by itself in time for whoever asks', () => {
  const hand: Vec3 = [0, 1.3, 0], poi = new Poi(hand)
  for (let t = 0; t < 1; t += DT) poi.step(DT, hand)
  assert.ok(long(sub(poi.at, [0, 1.3 - POI.cord, 0])) < 0.01, 'at rest')
  // A hand that goes to and fro as slowly as it swings sets it going, on a cord that never gets longer.
  let high = 0
  for (let t = 0; t < 8; t += DT) { const at: Vec3 = [0.12 * Math.sin(t * 3.8), 1.3, 0]; poi.step(DT, at); assert.ok(long(sub(poi.at, at)) <= POI.cord + 1e-6); high = Math.max(high, poi.at[1]) }
  assert.ok(high > 1.05, 'it swings up to ' + high)
  // Let go of the trigger, it goes on over the top by itself for a while, and hangs still in the end.
  const free = new Poi(hand); for (let t = 0; t < 2; t += DT) free.step(DT, hand, [0, 0, 1], 1.75)
  let top = 0; for (let t = 0; t < 1.5; t += DT) { free.step(DT, hand); top = Math.max(top, free.at[1]) }
  assert.ok(top > 1.8, 'over the top: ' + top); for (let t = 0; t < 25; t += DT) free.step(DT, hand); assert.ok(free.fast < 0.3, 'and hangs: ' + free.fast)
  // By itself: so many times round in so many seconds, in the plane it was asked for, at any frame rate.
  for (const dt of [1 / 120, 1 / 72, 1 / 20]) {
    const spun = new Poi(hand), rate = spinRate(120); let round = 0, was = 0, off = 0
    for (let t = 0; t < 5; t += dt) { spun.step(dt, hand, [0, 0, 1], rate); const a = Math.atan2(spun.at[1] - hand[1], spun.at[0]); if (t > 1) { round += Math.abs(((a - was + Math.PI * 3) % (Math.PI * 2)) - Math.PI); off = Math.max(off, Math.abs(spun.at[2])) } was = a }
    assert.ok(Math.abs(round / (Math.PI * 2) / 4 - rate) < rate * 0.1, `${(round / Math.PI / 8).toFixed(2)} turns a second for ${rate}`); assert.ok(off < 0.05)
  }
  for (const bpm of [null, 40, 60, 90, 128, 174, 200]) { const rate = spinRate(bpm); assert.ok(rate >= 0.8 && rate <= 1.75); if (bpm) assert.ok(Number.isInteger(Math.log2(rate * 60 / bpm)), 'a whole number of beats to a turn, or of turns to a beat') }
  assert.ok(long(sub(roundAxis([1, 0, 0], [0, 0, 1], Math.PI / 2), [0, 1, 0])) < 1e-9)
})
test('bubbles stay in the room, burst at a touch or by themselves, and never crowd it', () => {
  const bubbles = new Bubbles(3); let own = 0, most = 0
  for (let t = 0; t < 40; t += DT) {
    if (t < 10 && Math.floor(t / 0.15) !== Math.floor((t - DT) / 0.15)) bubbles.blow([0, 1.4, 0], [Math.sin(t), 0.2, Math.cos(t)], Math.floor(t) % 12)
    for (const event of bubbles.step(DT, room, [])) { assert.equal(event.touched, false); own++ }
    for (const { at, radius } of bubbles.list) assert.ok(Math.abs(at[0]) < 5 && Math.abs(at[2]) < 5 && at[1] > 0 && at[1] < 4 + radius, at.join())
    most = Math.max(most, bubbles.list.length)
  }
  assert.ok(own > 5 && most <= BUBBLES.most && !bubbles.list.length)
  const whale = bubbles.blow([0, 1.4, 0], [0, 0, 1], 4, true)
  for (let t = 0; t < 0.4; t += DT) assert.deepEqual(bubbles.step(DT, room, [{ at: whale.at, reach: 0.1 }]), [], 'not in the face of who blew it')
  assert.equal(bubbles.step(0.05, room, [{ at: whale.at, reach: 0.1 }])[0]?.touched ?? bubbles.step(0.05, room, [{ at: whale.at, reach: 0.1 }])[0]?.touched, true)
  const one = bubbles.blow([0, 1.4, 0], [0, 0, 1], 2); for (let t = 0; t < 1.5; t += DT) bubbles.step(DT, room, [])
  assert.equal(bubbles.step(DT, room, [], { from: [0, 1.4, -3], way: unitTo([0, 1.4, -3], one.at) }).length, 1, 'the pointer of a page')
})
const unitTo = (from: Vec3, to: Vec3): Vec3 => { const d = sub(to, from), l = long(d); return [d[0] / l, d[1] / l, d[2] / l] }
test('a dance floor lies on the ground there is, plays under feet and leaves out what stands in its way', () => {
  const floor = new DanceFloor([0, 0, 0], room), song = quiet()
  for (let t = 0; t < 1.5; t += DT) floor.step(DT, room, song, null)
  assert.ok(floor.open && floor.squares.every(s => s.y !== undefined))
  assert.ok(floor.squares.some(s => s.y === null), 'none on top of the crate'); assert.ok(floor.squares.filter(s => s.y !== null).every(s => Math.abs(s.y!) < 1e-6))
  assert.ok(floor.squares.length <= FLOOR.across ** 2 && floor.squares.length >= 48)
  const a = floor.step(DT, room, song, [-0.8, 0, -0.8]), again = floor.step(DT, room, song, [-0.8, 0, -0.8]), b = floor.step(DT, room, song, [-0.3, 0, -0.8])
  assert.ok(a && a.heat > 0.9); assert.equal(again, null, 'once for each step'); assert.ok(b && b !== a)
  assert.equal(floor.step(DT, room, song, [-0.8, 1.2, -0.8]), null, 'not from the air')
})
test('no square of it flashes more than the limit, whatever is played and however it is stepped on', () => {
  for (const soft of [false, true]) {
    const floor = new DanceFloor([0, 0, 0], room), song = { ...quiet(), on: 1, big: 1, soft, notes: new Float32Array(12) }, was = floor.squares.map(() => 0.3), low = floor.squares.map(() => 0.3), rises = floor.squares.map((): number[] => [])
    let worst = 0
    for (let i = 0; i < 72 * 14; i++) {
      for (let n = 0; n < 12; n++) song.notes[n] = Math.sin(i * 0.9 + n * 2) > 0 ? 1 : 0
      song.moment = i % 300 === 0
      floor.step(DT, room, song, [Math.sin(i * 0.7) * 1.2, 0, Math.cos(i * 0.4) * 1.2])
      floor.squares.forEach((square, k) => {
        if (square.level < was[k]!) low[k] = square.level
        else if (square.level > low[k]! + 0.1) { rises[k]!.push(i * DT); low[k] = Infinity }
        was[k] = square.level; while (rises[k]!.length && i * DT - rises[k]![0]! >= 1) rises[k]!.shift(); worst = Math.max(worst, rises[k]!.length)
      })
    }
    assert.ok(worst <= MAX_FLASHES_PER_SECOND, worst + ' in a second'); if (soft) assert.ok(worst <= 2)
  }
})
test('a mirror ball puts its lights on the walls, and they go along them', () => {
  const mirrors = new Mirrors(); let seen = 0
  for (let i = 0; i < 400; i++) { mirrors.step([0, 2.35, 0], i * DT * 0.3, room); seen = Math.max(seen, mirrors.seen) }
  assert.ok(seen > FLOOR.lights * 0.7, seen + ' seen')
  for (const { at } of mirrors.spots) if (at) assert.ok(Math.abs(at[0]) < 5.6 && Math.abs(at[2]) < 5.6 && at[1] > -0.1 && at[1] < 4.1, at.join())
})
test('seven bands hold the twelve notes in order, and what is struck fits the song', () => {
  const bands = new Float32Array(7), notes = new Float32Array(12); notes[0] = 1; notes[11] = 0.5; bandsOf(notes, bands)
  assert.deepEqual([...bands], [1, 0, 0, 0, 0, 0, 0.5]); assert.ok(Math.abs(pitchOf(9) - 440) < 0.01)
  const song = { ...quiet(), on: 1, harmony: Float32Array.from([0, 0, 1, 0, 0, 0, 0.8, 0, 0, 0.7, 0, 0]) }
  assert.deepEqual([...new Set([0, 1, 2, 3, 4, 5].map(turn => fits(song, turn)))].sort((a, b) => a - b), [2, 6, 9])
})
