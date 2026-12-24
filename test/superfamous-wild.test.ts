import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cityPlan } from '../packages/superfamous/plan.ts'
import type { Vec3 } from '../packages/superfamous/plan.ts'
import { Solids } from '../packages/superfamous/solids.ts'
import { Body } from '../packages/superfamous/moves.ts'
import { paceOf } from '../packages/superfamous/giant.ts'
import { BLINK, GNAT, Press, Prowl, SIZE, Stretch, blinkBeside, blinkTo, dash, dashOf } from '../packages/superfamous/wild.ts'

const plan = cityPlan(), solids = new Solids(plan.solids), dt = 1 / 72, still = { walk: [0, 0, 0] as Vec3, force: [0, 0, 0] as Vec3, ropes: [], look: [0, 0, 1] as Vec3, jump: false, drag: 0, most: 40 }

test('size: hands apart grow, together shrink, within bounds, and nearly your own size is your own size', () => {
  const stretch = new Stretch()
  let size = 1
  for (let i = 0; i <= 40; i++) size = stretch.step(size, 0.3 + i * 0.02)
  assert.ok(size > 3); size = stretch.step(size, null)
  for (let i = 0; i <= 40; i++) size = stretch.step(size, 0.3 + i * 0.03)
  assert.equal(size, SIZE.most); size = stretch.step(size, null)
  for (let pull = 0; pull < 6; pull++) { for (let i = 0; i <= 40; i++) size = stretch.step(size, 1.1 - i * 0.025); size = stretch.step(size, null) }
  assert.equal(size, SIZE.least); assert.equal(new Stretch().step(1.09, null), 1); assert.equal(new Stretch().step(1.4, null), 1.4)
})

test('a giant walks the avenues and is stopped by towers; someone tiny walks under a table', () => {
  const giant = new Body(), size = 6
  let at: Vec3 = [0, 1.65 * size, -80]
  // Heavy things take their time: longer steps, and fewer.
  for (let i = 0; i < 72 * 10; i++) at = giant.move(solids, at, 1.65 * size, dt, { ...still, walk: [0, 0, 3.2] }, size)
  assert.ok(at[2] > 0, 'got to ' + at); at = [0, 1.65 * size, 59]
  for (let i = 0; i < 72 * 6; i++) at = giant.move(solids, at, 1.65 * size, dt, { ...still, walk: [3.2, 0, 0] }, size)
  assert.ok(at[0] < 14, 'walked through a block: ' + at)
  const tiny = new Body(), small = 1 / 6
  at = [2, 1.65 * small, -4]
  for (let i = 0; i < 72 * 3; i++) at = tiny.move(solids, at, 1.65 * small, dt, { ...still, walk: [0, 0, 3.2] }, small)
  assert.ok(Math.abs(at[2] + 4 - 3.2 * 3 / 6 * paceOf(small)) < 0.4 && Math.abs(at[1] - 1.65 * small) < 0.01)
  at = tiny.move(solids, at, 1.65 * small, dt, { ...still, jump: true }, small)
  let top = 0
  for (let i = 0; i < 200 && !tiny.grounded; i++) { at = tiny.move(solids, at, 1.65 * small, dt, still, small); top = Math.max(top, at[1] - 1.65 * small) }
  assert.ok(top > 0.3 && top < 0.8, 'jumped ' + top)
})

test('bad press: drones are swatted by a moving hand only, and the story ends', () => {
  const play = (speed: number) => {
    const press = new Press(3)
    for (let i = 0; i < 72 * 50 && !press.over; i++) { const g = press.gnats.find(g => g.at[1] > -5); press.step(dt, [0, 0, 1], g && i % 24 === 0 ? [{ at: g.at, speed }] : []) }
    return press
  }
  const good = play(2)
  assert.ok(good.over && good.score > 40, 'swatted ' + good.score); assert.equal(play(0.1).score, 0); assert.ok(good.gnats.length > 4)
  const press = new Press(5)
  for (let i = 0; i < 700; i++) { press.step(dt, [1, 0, 0], []); for (const g of press.gnats) assert.ok(g.at[1] < -5 || Math.hypot(...g.at) < 1.3, 'out of reach'); }
  assert.ok(GNAT.seconds > 30)
})

test('blinking: onto a street, up on a roof past its edge, beside a wall, and never inside anything', () => {
  const eyes: Vec3 = [0, 1.65, -20], fits = (at: Vec3) => solids.free([at[0], at[1] - 0.8, at[2]], 0.35)
  let there = blinkTo(solids, eyes, [0, 1.4, -20], [0, -0.05, 1], 1.65)
  assert.ok(there[2] > 5 && Math.abs(there[1] - 1.65) < 0.05, 'street: ' + there)
  let wrong = 0, roofs = 0
  for (let i = 0; i < 900; i++) {
    const a = i * 2.39996, up = 1 - 2 * (i + 0.5) / 900, k = Math.sqrt(1 - up * up), from: Vec3 = i % 2 ? eyes : [-41, 26, -10], at = blinkTo(solids, from, from, [Math.sin(a) * k, up, Math.cos(a) * k], 1.65)
    if (!fits(at)) wrong++
    if (at[1] > 6) roofs++
    assert.ok(Math.hypot(at[0] - from[0], at[2] - from[2]) < BLINK.reach + 2)
  }
  assert.ok(wrong <= 4, wrong + ' of 900 ended in a wall'); assert.ok(roofs > 100)
  there = blinkTo(solids, eyes, eyes, [0, 1, 0], 1.65); assert.ok(there[1] > 30)
})

test('a zip gets there in under a quarter of a second, never backwards, and ends where it was aimed', () => {
  assert.ok(dashOf(3) > 0.05 && dashOf(BLINK.reach) < 0.25)
  const from: Vec3 = [0, 1.65, 0], to: Vec3 = [12, 9, 30]
  let far = Infinity
  for (let i = 0; i <= 20; i++) { const at = dash(from, to, i / 20), left = Math.hypot(at[0] - to[0], at[2] - to[2]); assert.ok(left <= far); far = left }
  assert.deepEqual(dash(from, to, 0), from); assert.ok(Math.hypot(...dash(from, to, 1).map((v, i) => v - to[i]!)) < 1e-9)
})

test('nine lives: whoever turns up can be reached in time, and whoever is left shoots', () => {
  const game = new Prowl(solids, 6)
  let eyes: Vec3 = [0, 1.65, -10], since = 0
  for (let i = 0; i < 72 * 240 && !game.over && game.score < 25; i++) {
    const mark = [...game.marks].sort((a, b) => a.fuse - b.fuse)[0]
    let swipe = 0
    // Half a second to look round, and a zip that finds them by itself.
    if (mark && ++since > 40) { const d = mark.at.map((v, k) => v - eyes[k]!) as Vec3, long = Math.hypot(...d); if (long > 2) eyes = blinkBeside(solids, eyes, d.map(v => v / long) as Vec3, game.marks.map(m => m.at), 1.65) ?? eyes; swipe = 1; if (Math.hypot(...mark.at.map((v, k) => v - eyes[k]!)) < 2.5) since = 10 }
    game.step(dt, eyes, swipe)
  }
  assert.ok(game.score >= 15, 'caught ' + game.score)
  const idle = new Prowl(solids, 6)
  for (let i = 0; i < 72 * 60 && !idle.over; i++) idle.step(dt, [0, 1.65, -10], 0)
  assert.ok(idle.over && !idle.score)
})

