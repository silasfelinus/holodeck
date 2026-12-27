import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BALL, BIG, Balls } from '../packages/toys/balls.ts'
import { FOES, HORDE, Horde, middle, waveOf } from '../packages/toys/horde.ts'
import type { HordeEvent } from '../packages/toys/horde.ts'
import { ITEMS, ITEM_ORDER, isItem } from '../packages/toys/items.ts'
import { CITY_SCORES_KEY, TOY_SCORES_KEY, ToyScores } from '../packages/toys/scores.ts'
import { boxWorld, chances, long, sub, unit } from '../packages/toys/world.ts'
import type { Vec3, World } from '../packages/toys/world.ts'
import { Grasp, LOOSE, Swing, fall, thrown } from '../packages/toys/hold.ts'
import { Solids } from '../packages/superfamous/solids.ts'

const DT = 1 / 72
/** A yard with walls all round and a crate in it, 600 metres off as the city is. */
const OFF: Vec3 = [600, 0, 0], yard = boxWorld(new Solids([
  { min: [-20, 0, -21], max: [20, 6, -20] }, { min: [-20, 0, 20], max: [20, 6, 21] }, { min: [-21, 0, -20], max: [-20, 6, 20] }, { min: [20, 0, -20], max: [21, 6, 20] }, { min: [-1.5, 0, 5], max: [1.5, 1.2, 6] },
]), OFF)
const at = (x: number, y: number, z: number): Vec3 => [600 + x, y, z]

test('a superball keeps its speed off walls, hits harder with every bounce and stays in the yard', () => {
  const balls = new Balls(3), events = []
  balls.shoot(at(0, 1.4, 0), [1, 0, 0.35])
  for (let t = 0; t < 2; t += DT) {
    events.push(...balls.step(DT, yard, []))
    for (const ball of balls.list) assert.ok(Math.abs(ball.at[0] - 600) < 20 && Math.abs(ball.at[2]) < 20 && ball.at[1] > 0, 'inside: ' + ball.at)
  }
  assert.ok(events.filter(e => e.kind === 'bounce').length >= 2)
  const [ball] = balls.list
  assert.ok(ball && ball.bounces >= 2 && long(ball.v) > BALL.speed * 0.8)
  // One off the wall behind somebody counts for more than a straight one.
  const straight = new Balls(1), banked = new Balls(1), foe = [{ id: 7, at: at(5, 1.4, 0), radius: 0.4 }], power = (b: Balls) => { for (let t = 0; t < 4; t += DT) for (const e of b.step(DT, yard, foe)) if (e.kind === 'hit') return e.power; return 0 }
  straight.shoot(at(0, 1.4, 0), [1, 0.02, 0]); banked.shoot(at(0, 1.4, 0), [-1, 0.1, 0])
  assert.equal(power(straight), 1); assert.ok(power(banked) >= 2)
})
test('the ball limit lets the oldest go, never brings one back, and refuses anything else', () => {
  const balls = new Balls()
  assert.equal(balls.limit, 24)
  for (let i = 0; i < 30; i++) balls.shoot(at(0, 1, 0), [0, 1, 0])
  assert.deepEqual([balls.list.length, balls.list[0]!.id], [24, 7])
  balls.setLimit(8); assert.deepEqual([balls.list.length, balls.list[0]!.id], [8, 23])
  balls.setLimit(48); assert.equal(balls.list.length, 8)
  balls.setLimit(500); assert.equal(balls.limit, 48)
})
test('the big one goes through everybody and ends as a dozen small ones', () => {
  const balls = new Balls(5), hit = new Set<number>(), foes = [2, 4, 6].map((z, id) => ({ id: id + 1, at: at(4, 0.6, z), radius: 0.3 }))
  balls.shoot(at(4, 1, 0), [0, 0, 1], [0, 0, 0], true)
  let pieces = 0
  for (let t = 0; t < BIG.seconds + 1 && !pieces; t += DT) for (const e of balls.step(DT, yard, foes)) { if (e.kind === 'hit') hit.add(e.target); if (e.kind === 'gone' && e.big) pieces = balls.list.length }
  assert.equal(hit.size, 3); assert.equal(pieces, BIG.pieces)
})
test('a long frame takes nobody and nothing through a wall', () => {
  const balls = new Balls(9)
  for (let i = 0; i < 40; i++) balls.shoot(at(0, 1.5, 0), [Math.sin(i), 0.2, Math.cos(i)])
  for (let i = 0; i < 60; i++) { balls.step(0.4, yard, []); for (const ball of balls.list) assert.ok(Math.abs(ball.at[0] - 600) < 20 && Math.abs(ball.at[2]) < 20) }
})

/** A round played by somebody who aims this well, this often. */
function round(seed: number, sure: number, every: number, seconds = 900) {
  const horde = new Horde(), balls = new Balls(seed), roll = chances(seed), eyes = at(0, 1.65, -4), seen: HordeEvent[] = []
  horde.start(seed, 0)
  let next = every < 60 ? 2 : Infinity, time = 0
  for (; time < seconds && horde.on; time += DT) {
    const near = [...horde.foes].sort((a, b) => long(sub(a.at, eyes)) - long(sub(b.at, eyes)))[0]
    if (near && time > next) { next = time + every; const to = unit(sub(middle(near), eyes)), off = roll() < sure ? 0.02 : 0.4; balls.shoot(eyes, [to[0] + (roll() - 0.5) * off, to[1] + 0.03 + (roll() - 0.5) * off, to[2] + (roll() - 0.5) * off]) }
    seen.push(...horde.step(DT, eyes, 1.65, yard))
    for (const e of balls.step(DT, yard, horde.targets())) if (e.kind === 'hit') seen.push(...horde.hit(e.target, e.power, e.way, 1 + e.ball.bounces))
    for (const foe of horde.foes) assert.ok(Math.abs(foe.at[0] - 600) < 20 && Math.abs(foe.at[2]) < 20 && foe.at[1] >= -0.01, foe.kind + ' ' + foe.at)
  }
  return { horde, seen, time }
}
const count = (seen: HordeEvent[], kind: HordeEvent['kind']) => seen.filter(e => e.kind === kind).length

test('nobody comes until they are asked for, and doing nothing ends it with the last heart', () => {
  const horde = new Horde()
  for (let i = 0; i < 500; i++) assert.deepEqual(horde.step(DT, at(0, 1.65, 0), 1.65, yard), [])
  const idle = round(2, 0, 1e9)
  assert.equal(count(idle.seen, 'bitten'), HORDE.hearts); assert.equal(count(idle.seen, 'over'), 1); assert.equal(idle.horde.score, 0)
  assert.ok(idle.time > 6 && idle.time < 60, 'lasted ' + idle.time)
})
test('a good shot sees further waves and scores more, and every kind turns up and can be beaten', () => {
  const seeds = [1, 2, 3, 4], good = seeds.map(seed => round(seed, 1, 0.2)), poor = seeds.map(seed => round(seed, 0.4, 0.7)), sum = (l: typeof good) => l.reduce((n, r) => n + r.horde.score, 0)
  assert.ok(sum(good) > sum(poor) * 2, `${sum(good)} and ${sum(poor)}`)
  assert.ok(good.every(r => r.horde.wave >= 4), 'waves ' + good.map(r => r.horde.wave)); assert.ok(poor.every(r => r.horde.wave >= 1), 'poor ' + poor.map(r => r.horde.wave))
  const beaten = new Set(good.flatMap(r => r.seen.flatMap(e => e.kind === 'done' ? [e.foe.kind] : [])))
  assert.deepEqual([...beaten].sort(), Object.keys(FOES).sort())
  // It gets the better of everybody in the end, or a leaderboard would only measure patience.
  assert.ok(good.every(r => !r.horde.on), 'ended after ' + good.map(r => [Math.round(r.time), r.horde.wave]))
})
test('waves grow, never crowd a headset, and calling it off keeps the score', () => {
  for (let wave = 1; wave < 40; wave++) { const list = waveOf(wave, chances(wave)); assert.ok(list.length <= 27); assert.equal(list.includes('boss'), wave % 4 === 0) }
  const horde = new Horde(); horde.start(4, 0)
  for (let i = 0; i < 3000 && !horde.foes.length; i++) horde.step(DT, at(0, 1.65, 0), 1.65, yard)
  horde.hit(horde.foes[0]!.id, 9, [0, 0, 1], 3)
  assert.equal(horde.score, 150); assert.deepEqual(horde.stop(), [{ kind: 'over', score: 150, wave: 1 }]); assert.deepEqual(horde.stop(), [])
})

test('each weapon has its own board, under the letters of the city, and a damaged one starts over', () => {
  const kept = new Map<string, string>([[CITY_SCORES_KEY, '{"who":"SIL"}']]), store = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v) } }
  const scores = new ToyScores(store)
  assert.equal(scores.who, 'SIL')
  assert.equal(scores.add('superball', 500, 3), 1); assert.equal(scores.add('superball', 900, 5), 1); assert.equal(scores.add('superball', 700, 4), 2)
  scores.letter(2, { id: 'superball', place: 2 })
  assert.deepEqual(new ToyScores(store).best('superball').map(r => [r.who, r.score]), [['SIL', 900], ['SIM', 700], ['SIL', 500]])
  for (let i = 0; i < 12; i++) scores.add('superball', 1000 + i, 6)
  assert.equal(scores.best('superball').length, 10); assert.equal(scores.add('superball', 10, 1), null); assert.equal(scores.add('superball', 0, 1), null)
  kept.set(TOY_SCORES_KEY, '{"who":"<b>","boards":{"superball":[{"who":"AAA","score":1e99,"wave":1},{"who":"BBB","score":5,"wave":1},null]}}')
  assert.deepEqual(new ToyScores(store).best('superball'), [{ who: 'BBB', score: 5, wave: 1 }])
  kept.set(TOY_SCORES_KEY, 'nonsense'); assert.deepEqual(new ToyScores(store).best('superball'), [])
})
test('the list says everything the tablet needs of each item', () => {
  assert.equal(ITEM_ORDER[0], 'superball', 'the owner: "Start with superball launcher"')
  for (const id of ITEM_ORDER) { const item = ITEMS[id]; assert.ok(isItem(id) && item.name.length <= 20 && item.line.length <= 40 && item.special.line.length <= 48 && item.every > 0, id); assert.ok(item.board || item.tips?.length, id + ' says something under its name'); for (const tip of item.tips ?? []) assert.ok(tip.length <= 46, tip) }
  assert.ok(!isItem('toString') && !isItem(null))
})

test('a hand that taps its grip keeps what it took, one that stays closed lets go by opening', () => {
  const quick = new Grasp()
  assert.equal(quick.step(true, 1, false), 'take')
  assert.equal(quick.step(false, 1.2, true), null, 'a tap keeps it')
  assert.equal(quick.step(true, 3, true), null)
  assert.equal(quick.step(false, 3.1, true), 'drop', 'the next one lets go')
  const natural = new Grasp()
  assert.equal(natural.step(true, 1, false), 'take')
  assert.equal(natural.step(true, 2, true), null)
  assert.equal(natural.step(false, 4, true), 'drop')
  assert.equal(natural.step(true, 5, false), 'take', 'an empty hand asks each time it closes')
  assert.equal(natural.step(false, 5.1, false), null)
})
test('what is thrown flies, bounces and comes to rest on the floor', () => {
  const floor: World = { trace: (from, to, radius) => { if (to[1] >= radius || to[1] >= from[1]) return null; const at = Math.max(0, (from[1] - radius) / (from[1] - to[1])); return { at, point: [from[0] + (to[0] - from[0]) * at, radius, from[2] + (to[2] - from[2]) * at], normal: [0, 1, 0] } }, under: () => 0 }
  const swing = new Swing()
  for (let i = 0; i < 8; i++) swing.add([0, 1.4, i * 0.05], i / 72)
  assert.ok(Math.abs(swing.v[2] - 3.6) < 0.01, 'a hand at 3.6 metres a second')
  const body = thrown([0, 1.4, 0], swing.v)
  let landings = 0, seconds = 0
  while (body.rest < 1 && seconds < 10) { if (fall(body, 1 / 72, floor)) landings++; seconds += 1 / 72 }
  assert.ok(landings >= 2 && seconds < 5, `${landings} landings in ${seconds.toFixed(1)} s`)
  assert.ok(body.at[2] > 1.2 && body.at[2] < 5 && Math.abs(body.at[1] - LOOSE.radius) < 0.02, body.at.join())
})
