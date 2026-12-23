import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Solids } from '../packages/superfamous/solids.ts'
import type { Vec3 } from '../packages/wasteland/cast.ts'
import { FOE_IDS, JOINTS } from '../packages/wasteland/figures.ts'
import { COVER, GULCH, STRETCHES } from '../packages/wasteland/gulch.ts'
import { wastePlan } from '../packages/wasteland/plan.ts'
import { DRAW, Shootout, meets, plateOf } from '../packages/wasteland/shootout.ts'
import type { ShootEvent } from '../packages/wasteland/shootout.ts'

const solids = new Solids(wastePlan().solids), NONE = { left: false, right: false }, DT = 1 / 40
const aimed = (from: Vec3, to: Vec3): Vec3 => [to[0] - from[0], to[1] - from[1], to[2] - from[2]]

/** Somebody who knows what cover is for. `sure` is how often they hit what they aim at. */
function play(seed: number, sure: number, most = 600) {
  const game = new Shootout(solids, seed), seen: ShootEvent[] = []
  let eyes: Vec3 = [GULCH.line + 0.3, 1.65, GULCH.mid], wait = 0, still = 0, downs = 0, n = seed, time = 0
  const roll = () => (n = (n * 16807) % 2147483647) / 2147483647, mine = COVER.filter(c => c.kind !== 'tonic')
  for (; time < most; time += DT) {
    const events = game.step(DT, eyes, NONE); seen.push(...events)
    downs += events.filter(e => e.kind === 'down').length
    if (game.phase === 'won') return { game, seen, downs, time }
    const stretch = STRETCHES[game.stretch]!, shelter = mine.filter(c => c.at[0] > stretch.from && c.at[0] < stretch.from + 9).sort((a, b) => a.at[0] - b.at[0])[0]!, goal: Vec3 = [shelter.at[0] - shelter.size[0] / 2 - 0.6, 0, shelter.at[2] + (still > 7 ? Math.sin(still) * 3 : 0)]
    const gx = goal[0] - eyes[0], gz = goal[2] - eyes[2], gone = Math.hypot(gx, gz), go = Math.min(gone, 2.6 * DT)
    const danger = game.slugs.some(s => !s.lands && Math.hypot(s.at[0] - eyes[0], s.at[2] - eyes[2]) < 5), empty = game.rounds.right === 0 || (game.rounds.right < DRAW.rounds && eyes[1] < 1)
    const thrown = game.slugs.find(s => s.lands && Math.hypot(s.lands[0] - eyes[0], s.lands[2] - eyes[2]) < 1.4)
    eyes = [eyes[0] + (gone > 0.05 ? gx / gone * go : 0), danger || empty ? 0.85 : 1.65, eyes[2] + (thrown ? 2.6 * DT : gone > 0.05 ? gz / gone * go : 0)]
    wait -= DT; still += DT
    if (wait > 0 || eyes[1] < 1) continue
    const foe = game.foes.filter(f => f.mood !== 'fall' && f.mood !== 'rise' && f.low < 0.4).sort((a, b) => Math.hypot(a.at[0] - eyes[0], a.at[2] - eyes[2]) - Math.hypot(b.at[0] - eyes[0], b.at[2] - eyes[2]))[0]
    if (!foe) continue
    const way = aimed(eyes, [foe.at[0], foe.at[1] + JOINTS[foe.kind].head - 0.5 * JOINTS[foe.kind].head / 1.6, foe.at[2]])
    if (roll() > sure) way[2] += 2 + way[2] * 0.2
    const shot = game.fire('right', eyes, way); wait = 0.45; if (shot?.hit) still = 0
  }
  return { game, seen, downs, time }
}

test('Boot Hill can be cleared by somebody who uses the cover, and there is a boss at the end of it', () => {
  const runs = [3, 7, 11, 19, 31].map(seed => play(seed, 0.8))
  for (const { game, seen, time } of runs) {
    assert.equal(game.phase, 'won', `after ${time.toFixed(0)} s: ${plateOf(game).head}, stretch ${game.stretch}`)
    assert.equal(seen.filter(e => e.kind === 'clear').length >= 3, true)
    assert.ok(seen.some(e => e.kind === 'falls' && e.foe.kind === 'marshal'))
    assert.ok(time > 60 && time < 600)
  }
  assert.ok(runs.reduce((n, r) => n + r.downs, 0) <= 10, 'it is hard, not hopeless: ' + runs.map(r => r.downs))
  assert.deepEqual(new Set(runs.flatMap(r => r.seen).flatMap(e => e.kind === 'comes' ? [e.foe.kind] : [])), new Set(FOE_IDS))
})
test('somebody who only stands there is shot, and is on their feet again before long', () => {
  const game = new Shootout(solids, 5), eyes: Vec3 = [22, 1.65, GULCH.mid + 0.8], seen: ShootEvent[] = []
  for (let t = 0; t < 90; t += DT) seen.push(...game.step(DT, eyes, NONE))
  assert.ok(seen.some(e => e.kind === 'down'))
  const at = seen.findIndex(e => e.kind === 'down')
  assert.ok(seen.slice(at).some(e => e.kind === 'stretch'), 'and it goes on by itself')
  assert.equal(seen.slice(0, at).filter(e => e.kind === 'hurt').length, DRAW.hearts)
})
test('nothing straight reaches whoever is down behind something, and the guns fill up there', () => {
  const game = new Shootout(solids, 9), crate = COVER[2]!, eyes: Vec3 = [crate.at[0] - crate.size[0] / 2 - 0.55, 0.85, crate.at[2]]
  game.fire('left', eyes, [0, 1, 0.01]); game.fire('right', eyes, [0, 1, 0.01])
  let hurt = 0
  for (let t = 0; t < 40; t += DT) for (const e of game.step(DT, eyes, NONE)) if (e.kind === 'hurt') hurt++
  assert.ok(game.behind(eyes)); assert.equal(hurt, 0); assert.deepEqual(game.rounds, { left: DRAW.rounds, right: DRAW.rounds })
})
test('six and no more; a gun held to the ground fills, and an empty one does in the end', () => {
  const game = new Shootout(solids, 2), eyes: Vec3 = [10, 1.65, 39]
  for (let i = 0; i < 6; i++) assert.ok(game.fire('right', eyes, [0, 1, 0.01]))
  assert.equal(game.fire('right', eyes, [0, 1, 0.01]), null)
  for (let t = 0; t < 0.5; t += DT) game.step(DT, eyes, NONE)
  assert.equal(game.rounds.right, 0)
  for (let t = 0; t < 1.6; t += DT) game.step(DT, eyes, NONE)
  assert.equal(game.rounds.right, 6)
  game.fire('left', eyes, [0, 1, 0.01])
  for (let t = 0; t < 1; t += DT) game.step(DT, eyes, NONE)
  assert.equal(game.rounds.left, 5, 'nothing fills by itself while there is something in it')
  for (let t = 0; t < 0.6; t += DT) game.step(DT, eyes, { left: true, right: false })
  assert.equal(game.rounds.left, 6)
})
test('cover stops a bullet, and the tonic does not', () => {
  const game = new Shootout(solids, 4), rock = COVER[4]!, tonic = COVER[3]!
  const over = game.fire('right', [20, 0.7, rock.at[2]], [1, 0, 0])!
  assert.ok(!over.hit && over.to[0] < rock.at[0])
  const from: Vec3 = [20, 1.5, tonic.at[2] - 1]
  assert.ok(game.fire('right', from, aimed(from, [tonic.at[0], 0.5, tonic.at[2]]))!.hit)
  assert.ok(!game.tonic.has(tonic.id))
  assert.ok(game.step(DT, [10, 1.65, 39], NONE).some(e => e.kind === 'boom'))
})
test('walking away ends it, puts the barricades back and keeps the score', () => {
  const game = new Shootout(solids, 6); let last: ShootEvent[] = []
  for (let t = 0; t < 8; t += DT) game.step(DT, [19, 1.65, 39], NONE)
  assert.equal(game.phase, 'on'); assert.ok(game.foes.length)
  for (let t = 0; t < 3; t += DT) last = [...last, ...game.step(DT, [2, 1.65, 20], NONE)]
  assert.ok(last.some(e => e.kind === 'reset')); assert.equal(game.phase, 'quiet'); assert.equal(game.open, 0); assert.equal(game.foes.length, 0)
})
test('a ray and an upright thing', () => {
  assert.equal(meets([0, 1, -5], [0, 0, 1], [0, 0, 0], 2, 0.5), 4.5)
  assert.equal(meets([0, 3, -5], [0, 0, 1], [0, 0, 0], 2, 0.5), null)
  assert.equal(meets([0, 1, 5], [0, 0, 1], [0, 0, 0], 2, 0.5), null)
  assert.ok(meets([0, 5, -2], [0, -0.8, 0.6], [0, 0, 0], 2, 0.5) !== null, 'down through the top')
})
