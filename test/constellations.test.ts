import assert from 'node:assert/strict'
import { test } from 'node:test'
import { problems, sweep } from '../packages/finders-keepers/check.ts'
import { checkRoom } from '../packages/finders-keepers/contract.ts'
import { FIGURES, figureOf } from '../packages/finders-keepers/figures.ts'
import { populate } from '../packages/finders-keepers/place.ts'
import { replay } from '../packages/finders-keepers/records.ts'
import type { Receipt } from '../packages/finders-keepers/records.ts'
import { STARS } from '../packages/finders-keepers/rooms/stars.ts'
import { SHOW, Shift } from '../packages/finders-keepers/shift.ts'
import { SKY, apart, chartSky, lineCode, lineOf, lookalike, onSky, skyProblems } from '../packages/finders-keepers/sky.ts'
import { playSpace } from '../packages/finders-keepers/space.ts'
import { parseHuntSend } from '../packages/finders-keepers/wire.ts'
import { briefing } from '../packages/finders-keepers/words.ts'

const job = (id: string) => STARS.challenges.find(c => c.id === id)!, sky = (id: string, seed: number) => chartSky(STARS.id, job(id), seed), of = (id: string, seed = 3) => populate(STARS, job(id), playSpace(), seed)
const go = (id: string, seed = 3) => { const shift = new Shift(of(id, seed)); shift.start(); for (let i = 0; i < 200 && shift.show; i++) shift.advance(0.1); shift.drain(); return shift }

test('at least 24 constellations, each its own, with a picture and stars far enough apart to point at', () => {
  assert.ok(FIGURES.length >= 24); assert.equal(new Set(FIGURES.map(f => f.id)).size, FIGURES.length); assert.equal(new Set(FIGURES.map(f => f.name)).size, FIGURES.length)
  for (const { id, stars, lines, art, note } of FIGURES) {
    assert.ok(stars.length >= 6 && stars.length <= 8 && art.length >= 2 && note, id)
    for (const [i, a] of stars.entries()) { assert.ok(Math.hypot(...a) <= 122, id); for (const b of stars.slice(i + 1)) assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) >= 34, id) }
    // Every star is on a line, and from any of them there is a way along the lines to all others.
    const seen = new Set([0]); for (let i = 0; i < stars.length; i++) for (const [a, b] of lines) if (seen.has(a) || seen.has(b)) { seen.add(a); seen.add(b) }
    assert.equal(seen.size, stars.length, id)
  }
})
test('the night keeps the rules of a location', () => {
  assert.deepEqual(checkRoom(STARS), [])
  assert.deepEqual(STARS.challenges.map(c => c.sky!.view), ['open', 'open', 'open', 'earth', 'earth'], 'early jobs open on the sky')
  assert.deepEqual(STARS.challenges.map(c => c.mistakes), [null, null, null, null, 3], 'only the advanced one ends on wrong lines')
})
for (const challenge of STARS.challenges) test(`${challenge.id}: over hundreds of seeds every chart has its pair, and nothing else could be taken for it`, () => {
  assert.deepEqual(sweep(STARS, challenge, playSpace(), 1, 260), [])
})
test('one seed is one sky on every floor, and another is another', () => {
  assert.deepEqual(sky('dots', 7), sky('dots', 7)); assert.notDeepEqual(sky('dots', 7), sky('dots', 8))
  assert.deepEqual(populate(STARS, job('dots'), playSpace({ stance: 'sit' }), 7).sky, of('dots', 7).sky)
  assert.deepEqual(problems(of('advanced', 5)), []); assert.ok(briefing(of('refiled')).text && !/\{|undefined/.test(briefing(of('refiled')).text))
})
test('early on everything is ahead and above; once the Earth is gone there are stars in every direction', () => {
  for (let seed = 1; seed < 40; seed++) {
    const open = sky('refiled', seed); assert.ok(open.stars.every(s => s.at[1] > 0.1))
    const all = sky('in-the-way', seed); for (const axis of [0, 1, 2]) for (const way of [1, -1]) assert.ok(all.stars.some(s => s.at[axis]! * way > 0.8), `seed ${seed}: nothing at ${axis} ${way}`)
  }
})
test('the check does find a second right answer, however it is turned, and lets a mirrored one be', () => {
  for (const seed of [2, 9, 14]) {
    const own = sky('in-the-way', seed), { placed, stars } = own, first = placed.find(p => p.chart === 0)!, figure = figureOf(first.figure), other = placed.find(p => p.chart < 0)!
    assert.equal(lookalike(own, 0), null)
    const with_ = (mirror: number) => { const spare = stars.filter(s => s.of !== placed.indexOf(other)).map((s, id) => ({ ...s, id, was: s.id })), again = (id: number) => spare.findIndex(s => s.was === id); return { ...own, placed: placed.filter(p => p !== other).map(p => ({ ...p, stars: p.stars.map(again) })), stars: [...spare, ...figure.stars.map(([x, y], i) => ({ id: spare.length + i, at: onSky({ ...other, size: first.size * 1.15 }, x * mirror, y), size: 1, of: -1 }))] } }
    assert.ok(lookalike(with_(1), 0), figure.name + ' twice'); const symmetrical = ['belt', 'umbrella', 'moustache', 'cone', 'moose', 'cactus', 'fork', 'unicycle', 'teapot', 'gary', 'banana', 'chicken']; if (!symmetrical.includes(figure.id)) assert.equal(lookalike(with_(-1), 0), null, figure.name + ' in a mirror')
  }
})
test('a forgery has two stars out of place, by more than anybody would let pass', () => {
  for (let seed = 1; seed < 30; seed++) {
    const { placed, stars } = sky('advanced', seed), fakes = placed.filter(p => p.forged); assert.equal(fakes.length, 4)
    for (const fake of fakes) { assert.ok(placed.some(p => !p.forged && p.figure === fake.figure && p.chart >= 0)); const off = figureOf(fake.figure).stars.filter(([x, y], i) => apart(onSky(fake, x, y), stars[fake.stars[i]!]!.at) > fake.size * SKY.slack / 100 * 1.5); assert.equal(off.length, 2, fake.figure) }
  }
})
test('two stars joined in either order score once; any other two are wrong, and cost nothing but the count', () => {
  const shift = go('refiled'), { charts, stars } = shift.pop.sky!, [a, b] = charts[0]!.pair, [c, d] = charts[1]!.pair
  assert.ok(shift.line(1, b, a)); assert.equal(shift.run.found.size, 1); assert.ok(shift.line(1, a, b)); assert.equal(shift.run.found.size, 1); assert.equal(shift.run.wrong, 0)
  assert.ok(!shift.line(1, a, a) && !shift.line(1, a, stars.length)); for (let i = 0; i < 9; i++) shift.line(1, a, c); assert.equal(shift.run.wrong, 9); assert.equal(shift.run.phase, 'running')
  assert.ok(shift.line(2, c, d)); assert.deepEqual([...shift.found], [[0, 1], [1, 2]])
  assert.deepEqual(shift.drain().flatMap(h => h.kind === 'lined' ? [h.verdict] : []), ['right', 'again', ...Array(9).fill('wrong'), 'right'])
  for (const { pair } of charts.slice(2)) shift.line(1, ...pair); assert.equal(shift.run.outcome, 'complete'); assert.ok(!shift.line(1, a, c))
})
test('in the advanced job the third wrong line is the last', () => {
  const shift = go('advanced'), [a, b] = shift.pop.sky!.charts.map(c => c.pair[0]) as [number, number]
  shift.line(1, a, b); shift.line(1, b, a); assert.equal(shift.run.phase, 'running'); shift.line(1, a, b); assert.equal(shift.run.outcome, 'struck-out')
})
test('the clock waits until the Earth is out of the way, or somebody has seen enough', () => {
  const open = new Shift(of('refiled')); open.start(); assert.equal(open.run.phase, 'running')
  const shift = new Shift(of('in-the-way')); assert.ok(shift.start()); assert.ok(!shift.start()); assert.equal(shift.run.phase, 'ready'); assert.ok(shift.busy); assert.ok(!shift.line(1, ...shift.pop.sky!.charts[0]!.pair))
  // Somebody who comes in meanwhile sees the rest of it, and hears when it is over.
  const mirror = new Shift(of('in-the-way'), { mirror: true }); shift.advance(3); mirror.become(JSON.parse(JSON.stringify(shift.state()))); assert.equal(mirror.show, SHOW - 3)
  for (let i = 0; i < 200; i++) mirror.advance(0.1); assert.ok(mirror.show > 0 && mirror.run.phase === 'ready', 'a mirror waits to be told')
  shift.drain(); assert.ok(shift.skip()); assert.ok(!shift.skip()); assert.equal(shift.run.phase, 'running'); assert.equal(shift.run.seconds, 0); for (const h of shift.drain()) mirror.told(h); assert.equal(mirror.run.phase, 'running'); assert.equal(mirror.show, 0)
  shift.line(1, ...shift.pop.sky!.charts[2]!.pair); for (const h of shift.drain()) mirror.told(h); assert.deepEqual([...mirror.found], [[2, 1]]); assert.deepEqual([...mirror.run.found], [...shift.run.found])
  const late = new Shift(of('in-the-way'), { mirror: true }); late.become(JSON.parse(JSON.stringify(shift.state()))); assert.deepEqual([...late.run.found], [...shift.run.found])
  const whole = go('in-the-way'); assert.equal(whole.run.phase, 'running'); assert.equal(whole.show, 0)
})
test('a receipt of lines is played again', () => {
  const { sky: s } = of('advanced', 11), fed: [number, number][] = s!.charts.map(({ pair }, i) => [6 + i * 9, lineCode(...pair)]), wrong = lineCode(s!.charts[0]!.pair[0], s!.charts[1]!.pair[0]); fed.splice(2, 0, [20, wrong])
  const receipt: Receipt = { room: 'stars', job: 'advanced', seed: 11, space: playSpace(), device: 'page', seconds: fed.at(-1)![0], outcome: 'complete', fed }, good = replay(receipt, 200)!
  assert.deepEqual([good.found, good.wrong, good.outcome], [s!.charts.length, 1, 'complete']); assert.deepEqual(lineOf(lineCode(204, 7)), [7, 204])
  for (const fed_ of [fed.slice(1), [[1, 5005] as [number, number], ...fed], [[1, 7999] as [number, number], ...fed], [...fed, fed[0]!]]) assert.equal(replay({ ...receipt, fed: fed_ }, 200), null)
  assert.deepEqual((parseHuntSend({ type: 'file', receipt }) as { receipt: Receipt }).receipt, receipt); assert.deepEqual(parseHuntSend({ type: 'line', round: 1, n: 2, a: 3, b: 4 }), { type: 'line', round: 1, n: 2, a: 3, b: 4 }); assert.throws(() => parseHuntSend({ type: 'line', round: 1, n: 2, a: 3, b: -4 }))
  assert.deepEqual(skyProblems(s!, job('advanced')), [])
})
