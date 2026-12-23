import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Vec3 } from '../packages/wasteland/cast.ts'
import { CUTOUT, Gallery, PAINTED } from '../packages/wasteland/gallery.ts'
import type { GalleryEvent } from '../packages/wasteland/gallery.ts'
import { wastePlan } from '../packages/wasteland/plan.ts'
import { RANGE, SLOTS } from '../packages/wasteland/range.ts'
import { Solids } from '../packages/superfamous/solids.ts'

const DT = 1 / 40, eyes: Vec3 = [RANGE.stand[0], 1.65, RANGE.stand[2]], NONE = { left: false, right: false }
const aimed = (to: Vec3): Vec3 => [to[0] - eyes[0], to[1] - eyes[1], to[2] - eyes[2]]
const begin = (game: Gallery) => { assert.ok(game.fire('right', eyes, aimed(RANGE.board.at))); assert.equal(game.phase, 'on') }
/** Somebody who takes this long to make up their mind, and is right this often. */
function play(seed: number, slow: number, right: number) {
  const game = new Gallery(seed), seen: GalleryEvent[] = []; let n = seed, time = 0
  const roll = () => (n = (n * 16807) % 2147483647) / 2147483647, judged = new Map<number, boolean>()
  begin(game)
  for (; time < 400 && game.phase === 'on'; time += DT) {
    for (const one of game.up) {
      if (one.t < slow || one.state !== 'up') continue
      if (!judged.has(one.id)) judged.set(one.id, roll() < right ? one.crooked : !one.crooked)
      if (judged.get(one.id)) { const [x, y, z] = SLOTS[one.slot]!.at; game.fire(game.rounds.right ? 'right' : 'left', eyes, aimed([x, y + 1, z])); judged.set(one.id, false) }
    }
    seen.push(...game.step(DT, eyes, NONE))
  }
  return { game, seen, time }
}
test('a shot at the board begins it, and three mistakes end it', () => {
  const game = new Gallery(3), seen: GalleryEvent[] = []
  begin(game)
  for (let t = 0; t < 60 && game.phase === 'on'; t += DT) seen.push(...game.step(DT, eyes, NONE))
  assert.equal(game.phase, 'over'); assert.equal(seen.filter(e => e.kind === 'bang').length, CUTOUT.strikes)
  begin(game); assert.equal(game.strikes, 0)
})
test('it gets harder, and good shots last longer', () => {
  const good = [2, 5, 9, 14].map(seed => play(seed, 0.55, 0.985)), poor = [2, 5, 9, 14].map(seed => play(seed, 1, 0.8)), sum = (l: typeof good) => l.reduce((n, r) => n + r.game.score, 0)
  assert.ok(sum(good) > sum(poor) * 2, `${sum(good)} and ${sum(poor)}`)
  for (const { time } of good) assert.ok(time > 25, 'over in ' + time)
  assert.ok(good.some(r => r.game.wave > 8))
})
test('every kind of animal is painted both ways, and the koala is never a target', () => {
  const both = new Map<string, Set<boolean>>()
  for (let seed = 1; seed < 30; seed++) for (const e of play(seed, 0.4, 1).seen) if (e.kind === 'flips') both.set(e.one.who, (both.get(e.one.who) ?? new Set()).add(e.one.crooked))
  for (const who of PAINTED) assert.deepEqual([...both.get(who)!].sort(), who === 'koala' ? [false] : [false, true], who)
})
test('nobody honest is worth shooting', () => {
  let game = new Gallery(1), one = undefined as (typeof game.up)[number] | undefined
  for (let seed = 1; !one; seed++) { game = new Gallery(seed); begin(game); for (let t = 0; t < 12 && !one && game.phase === 'on'; t += DT) { game.step(DT, eyes, NONE); one = game.up.find(o => !o.crooked && o.t > 0.3) } }
  const before = game.score, strikes = game.strikes, [x, y, z] = SLOTS[one.slot]!.at
  game.fire('left', eyes, aimed([x, y + 1, z]))
  assert.equal(game.score, before); assert.equal(game.strikes, strikes + 1)
})
test('every place in the alley can be seen from the counter, and the board from the floor', () => {
  const solids = new Solids(wastePlan().solids)
  for (const [i, { at: [x, y, z] }] of SLOTS.entries()) for (const dz of [-1.5, 0, 1.5]) { const hit = solids.trace([eyes[0], eyes[1], eyes[2] + dz], [x - 0.3, y + 1.2, z]); assert.ok(!hit, `${i} from ${dz}: ${JSON.stringify(hit)}`) }
  assert.ok(Gallery.inside(eyes)); assert.ok(!Gallery.inside([4, 1.65, -1.5]))
})
test('walking off keeps what was scored', () => {
  const game = new Gallery(8), seen: GalleryEvent[] = []; begin(game)
  for (let t = 0; t < 4; t += DT) seen.push(...game.step(DT, [0, 1.65, 0], NONE))
  assert.ok(seen.some(e => e.kind === 'left')); assert.equal(game.phase, 'waits')
})
