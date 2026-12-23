import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Vec3 } from '../packages/wasteland/cast.ts'
import { CARD, CREATURES, EXTRA, Gallery, ROUNDS } from '../packages/wasteland/gallery.ts'
import type { GalleryEvent, Target } from '../packages/wasteland/gallery.ts'
import { wastePlan } from '../packages/wasteland/plan.ts'
import { BOTTLES, RANGE, SLOTS } from '../packages/wasteland/range.ts'
import { Solids } from '../packages/superfamous/solids.ts'

const DT = 1 / 40, eyes: Vec3 = [RANGE.stand[0], 1.65, RANGE.stand[2]], NONE = { left: false, right: false }
const aimed = (to: Vec3): Vec3 => [to[0] - eyes[0], to[1] - eyes[1], to[2] - eyes[2]]
const begin = (game: Gallery, at: Vec3 = RANGE.start.at) => { assert.ok(game.fire('right', eyes, aimed(at))?.hit); assert.equal(game.phase, 'rest') }
const middle = (one: Target): Vec3 => { const [x, y, z] = Gallery.foot(one), { size } = SLOTS[one.slot]!; return [x, y + (one.who === 'mark' ? 0 : 0.55 * size), z] }
/** Somebody who takes this long to make up their mind, is right this often, and hits this often. */
function play(seed: number, slow: number, right: number, sure = 1) {
  const game = new Gallery(seed), seen: GalleryEvent[] = []; let n = seed, time = 0, next = 0
  const roll = () => (n = (n * 16807) % 2147483647) / 2147483647, judged = new Map<number, boolean>()
  begin(game)
  for (; time < 400 && game.playing; time += DT) {
    const shoot = (at: Vec3) => { next = time + 0.16; game.fire(game.rounds.right ? 'right' : 'left', eyes, aimed(roll() < sure ? at : [at[0], at[1] + 9, at[2]])) }
    if (time >= next) for (const one of game.up) {
      if (one.t < slow || one.state !== 'up') continue
      if (!judged.has(one.id)) judged.set(one.id, roll() < right ? one.mood !== 'honest' : one.mood === 'honest')
      if (judged.get(one.id)) { shoot(middle(one)); break }
    }
    if (time >= next) { const eye = game.thing.eyes.find(e => e.t > slow - 0.15); if (eye) shoot(game.eye(eye.n)) }
    seen.push(...game.step(DT, eyes, NONE))
  }
  return { game, seen, time }
}
const count = (seen: GalleryEvent[], kind: GalleryEvent['kind']) => seen.filter(e => e.kind === kind).length

test('the button, the target in the yard and the board over the gate all begin it; three mistakes end it', () => {
  for (const at of [RANGE.start.at, RANGE.button, RANGE.board.at]) { const game = new Gallery(3), seen: GalleryEvent[] = []; begin(game, at); assert.ok(!game.press()); for (let t = 0; t < 90 && game.playing; t += DT) seen.push(...game.step(DT, eyes, NONE)); assert.equal(game.phase, 'over'); assert.equal(count(seen, 'bitten'), CARD.hearts); assert.ok(game.press()); assert.equal(game.hearts, CARD.hearts) }
})
test('somebody quick and careful sees all five rounds, two bonus rounds and the end of what comes after', () => {
  const good = [2, 5, 9, 14, 21, 33].map(seed => play(seed, 0.42, 1, 0.94)), fair = [2, 5, 9, 14, 21, 33].map(seed => play(seed, 0.75, 0.93, 0.8)), sum = (l: typeof good) => l.reduce((n, r) => n + r.game.score, 0)
  assert.ok(good.filter(r => r.game.stars === ROUNDS).length >= 4, 'won: ' + good.map(r => r.game.stars)); assert.ok(sum(good) > sum(fair) * 1.8, `${sum(good)} and ${sum(fair)}`)
  assert.ok(fair.some(r => r.game.stars >= 1) && fair.some(r => r.game.stars < ROUNDS), 'fair: ' + fair.map(r => r.game.stars))
  const won = good.find(r => r.game.stars === ROUNDS)!; assert.equal(count(won.seen, 'round-starts'), ROUNDS); assert.equal(count(won.seen, 'bonus'), EXTRA.after.length); assert.equal(count(won.seen, 'thing'), 1); assert.equal(count(won.seen, 'banished'), 1)
  for (const { time } of good) assert.ok(time > 60 && time < 260, 'over in ' + time)
})
test('every sort of animal is there as both, two are only ever crooked, and the koala never is', () => {
  const both = new Map<string, Set<string>>()
  for (let seed = 1; seed < 40; seed++) for (const e of play(seed, 0.4, 1).seen) if (e.kind === 'pops') both.set(e.one.who, (both.get(e.one.who) ?? new Set()).add(e.one.mood))
  for (const who of CREATURES) assert.deepEqual([...both.get(who)!].sort(), who === 'koala' ? ['honest'] : who === 'ghoul' || who === 'maw' ? ['live', 'painted'] : ['honest', 'live', 'painted'], who)
  assert.ok(both.has('mark') && both.has('hand'))
})
test('a neighbour is worth a heart, and nothing in a bonus round is one', () => {
  for (let seed = 1; ; seed++) {
    const game = new Gallery(seed); begin(game); let one: Target | undefined
    for (let t = 0; t < 14 && !one && game.playing; t += DT) { game.step(DT, eyes, NONE); one = game.up.find(o => o.mood === 'honest' && o.t > 0.3) }
    if (!one) continue
    const { score, hearts } = game; game.fire('left', eyes, aimed(middle(one))); assert.equal(game.score, score); assert.equal(game.hearts, hearts - 1); break
  }
  for (const { seen } of [4, 8, 15].map(seed => play(seed, 0.4, 1))) { let bonus = false; for (const e of seen) { if (e.kind === 'bonus') bonus = true; if (e.kind === 'round-starts') bonus = false; if (bonus) assert.ok(e.kind !== 'bitten' && !(e.kind === 'pops' && e.one.mood === 'honest')) } }
})
test('a hand out of the ground takes everything crooked with it, and nobody else', () => {
  let tried = 0
  for (let seed = 1; seed < 60; seed++) {
    const game = new Gallery(seed); begin(game)
    const seen: GalleryEvent[] = []
    for (let t = 0; t < 200 && game.playing; t += DT) {
      for (const one of game.up) if (one.state === 'up' && one.t > 0.35 && one.mood !== 'honest') { if (one.who === 'hand') { const others = game.up.filter(o => o !== one && o.state === 'up'), before = others.filter(o => o.mood !== 'honest' && o.who !== 'mark').length; game.fire(game.rounds.right ? 'right' : 'left', eyes, aimed([one.who && middle(one)[0], middle(one)[1] + 0.6, middle(one)[2]])); if (one.state as string === 'hit') { tried++; assert.ok(game.magic > 0); assert.equal(others.filter(o => o.state === 'hit').length, before); assert.equal(game.times % 2, 0) } } else if (!game.up.some(o => o.who === 'hand') && one.t > 0.5) game.fire(game.rounds.right ? 'right' : 'left', eyes, aimed(middle(one))) }
      seen.push(...game.step(DT, eyes, NONE))
    }
  }
  assert.ok(tried > 6, tried + ' hands')
})
test('every place in the yard can be seen from the counter, and what stands before the moon', () => {
  const solids = new Solids(wastePlan().solids), clear = (to: Vec3, dz: number, what: string) => { const hit = solids.trace([eyes[0], eyes[1], eyes[2] + dz], to); assert.ok(!hit, `${what} from ${dz}: ${JSON.stringify(hit)}`) }
  for (const [i, { at: [x, y, z], run = 0 }] of SLOTS.entries()) for (const dz of [-1.5, 0, 1.5]) for (const k of run ? [-1, 1] : [0]) clear([x - 0.3, y + 1, z + k * run], dz, 'place ' + i)
  for (const at of [RANGE.start.at, RANGE.board.at, ...BOTTLES]) clear([at[0] - 0.2, at[1] + 0.1, at[2]], 0, 'what is shot at ' + at)
  // Over the fence at the end, and under the count.
  for (const [across, up] of RANGE.thing.eyes) { const { at } = RANGE.thing, k = (RANGE.board.at[0] - eyes[0]) / (at[0] - eyes[0]), y = eyes[1] + (at[1] + up - eyes[1]) * k; assert.ok(Math.abs(across) < 1.5 && y < RANGE.board.at[1] - RANGE.board.height / 2 - 0.15 && y > 2.5, 'an eye at ' + y) }
  assert.ok(Gallery.inside(eyes)); assert.ok(!Gallery.inside([4, 1.65, -1.5]))
})
test('walking off keeps what was scored', () => {
  const game = new Gallery(8), seen: GalleryEvent[] = []; begin(game)
  for (let t = 0; t < 4; t += DT) seen.push(...game.step(DT, [0, 1.65, 0], NONE))
  assert.ok(seen.some(e => e.kind === 'left')); assert.equal(game.phase, 'waits')
})
