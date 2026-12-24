// WizBattle in third person: that the picture stays quiet whatever the body does, that shots go where the mark is, that
// nobody is shown whom the body could not see, and that it is remembered.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { arenaOf } from '../packages/wizbattle/arena.ts'
import type { Vec3 } from '../packages/wizbattle/arena.ts'
import { BODY, DT, Match, still } from '../packages/wizbattle/match.ts'
import { OPTIONS, actionOf, parseOptions } from '../apps/client/src/wizOptions.ts'
import { BACK, Follower, Sight, VIEWS, aimFrom, ease, eyesBehind, glimpsed, viewIn } from '../apps/client/src/wizThird.ts'

const arena = arenaOf('undergloop'), length = (v: readonly number[]) => Math.hypot(...v)
/** Every square somebody can stand on. */
const places: Vec3[] = []
for (let r = 1; r < arena.rows - 1; r++) for (let c = 1; c < arena.columns - 1; c++) if (arena.height(c, r) < 3) places.push(arena.middle(c, r))

test('third person is a choice that is kept, with a key of its own, and ranked play can do without it', () => {
  assert.equal(OPTIONS.view, 'first'); assert.equal(actionOf(OPTIONS, 'KeyV'), 'view')
  assert.deepEqual([parseOptions({ view: 'third', back: 9 }).view, parseOptions({ view: 'third', back: 9 }).back, parseOptions({ view: 'above' }).view], ['third', 1.7, 'first'])
  assert.equal(viewIn('casual', 'third'), 'third'); assert.equal(viewIn('ranked', 'third'), 'first')
  for (const views of Object.values(VIEWS)) assert.ok(views.includes('first'))
})

test('what eases gets there, never passes it, and does not start with a jerk', () => {
  let at = 0, speed = 0, last = 0
  for (let i = 0; i < 90; i++) { [at, speed] = ease(at, 1, speed, 0.2, DT); assert.ok(at >= last - 1e-9 && at <= 1.0001); last = at }
  assert.ok(at > 0.999); assert.ok(ease(0, 1, 0, 0.2, DT)[0] < 0.02)
})

test('an ordinary jump leaves the height of the picture nearly alone, and a small body changes nothing at once', () => {
  const match = new Match({ seed: 7, arena: 'laboratory', target: 0, countdown: 0, sandbox: true, fighters: [{ name: 'You', kind: 'human', coat: 0 }, { name: 'It', kind: 'dummy' as never, coat: 1 }] }), me = match.state.fighters[0]!, follower = new Follower()
  let high = 0, low = 0, top = 0, fastest = 0, was = 0
  for (let i = 0; i < 90; i++) {
    match.step(new Map([[me.id, { ...still(me.yaw), jump: i === 10 }]]))
    follower.step(me.at, me.grounded, me.size, DT)
    const y = follower.at![1]; if (i) fastest = Math.max(fastest, Math.abs(y - was)); was = y
    high = Math.max(high, me.at[1]); top = Math.max(top, y); low = Math.min(low, y)
  }
  assert.ok(high > 1.2, 'it did jump: ' + high)
  assert.ok(top < high * 0.45, `the picture went up ${top} of ${high}`); assert.ok(low > -0.05); assert.ok(fastest / DT < 2.5, 'and slowly: ' + fastest / DT)
  const size = follower.size; follower.step(me.at, true, 0.35, DT); assert.ok(size - follower.size < 0.03)
})

test('a dash is evened out, whoever is thrown stays on the picture, and a drain is a cut and not a flight', () => {
  const follower = new Follower()
  assert.equal(follower.step([0, 0, 0], true, 1, DT), true)
  let x = 0, was = 0, speed = 0, jerk = 0, behind = 0
  for (let i = 0; i < 40; i++) {
    x += (i < 10 ? 25 : 8.6) * DT
    assert.equal(follower.step([x, 0, 0], true, 1, DT), false)
    const now = (follower.at![0] - was) / DT; jerk = Math.max(jerk, Math.abs(now - speed)); speed = now; was = follower.at![0]; behind = Math.max(behind, x - was)
  }
  assert.ok(jerk < 9, 'the body goes from nought to 25 m/s in a step, the picture by at most ' + jerk); assert.ok(behind < 2.2, String(behind))
  assert.equal(follower.step([x - 40, 0, 0], true, 1, DT), true); assert.equal(follower.at![0], x - 40)
})

test('the eyes stay as far off as was asked, wherever the body stands, and never go under its floor', () => {
  for (const at of places) for (const yaw of [0, 0.8, 2.3, 4]) for (const pitch of [-1.4, -0.6, 0, 0.3]) assert.equal(eyesBehind(at, 1, yaw, pitch, 1).back === BACK || pitch > 0, true)
  let last = Infinity
  for (let pitch = -1.45; pitch <= 1.45; pitch += 0.01) {
    const { eyes, back } = eyesBehind([0, 0, 0], 1, 0.4, pitch, 1)
    assert.ok(eyes[1] > 0.25, `at ${pitch} they are ${eyes[1]} up`); assert.ok(last === Infinity || Math.abs(last - back) < 0.12, `no jump at ${pitch}: ${last} to ${back}`); last = back
  }
  assert.ok(eyesBehind([0, 0, 0], 2, 0, 0, 1).back > eyesBehind([0, 0, 0], 0.35, 0, 0, 1).back * 2)
})

test('a shot goes to whatever the mark lies on, though the eyes are not where the gun is', () => {
  let tried = 0, met = 0
  for (const me of places) for (const it of places) {
    const eyes: Vec3 = [me[0], me[1] + BODY.eyes, me[2]], body = { at: it, size: 1 }, far = Math.hypot(it[0] - me[0], it[2] - me[2])
    if (far < 3 || far > 22 || (Math.round(far * 13) % 3)) continue
    // Wherever somebody looking through its own eyes would have them under the mark.
    const own = [it[0] - me[0], it[1] + 1 - eyes[1], it[2] - me[2]] as const, off = length(own)
    if (arena.trace(eyes, [own[0] / off, own[1] / off, own[2] / off], off).distance < off - 0.5) continue
    // Turn until the mark is on their chest.
    let yaw = Math.atan2(it[0] - me[0], it[2] - me[2]), pitch = 0
    for (let i = 0; i < 12; i++) { const { over } = eyesBehind(me, 1, yaw, pitch, 1), d = [it[0] - over[0], it[1] + 1 - over[1], it[2] - over[2]] as const; yaw = Math.atan2(d[0], d[2]); pitch = Math.atan2(d[1], Math.hypot(d[0], d[2])) }
    tried++
    const view = eyesBehind(me, 1, yaw, pitch, 1), goal = aimFrom(arena, eyes, view, [body])
    if (Math.hypot(goal[0] - it[0], goal[2] - it[2]) < 0.7 && Math.abs(goal[1] - it[1] - 1) < 0.5) met++
  }
  assert.ok(tried > 300, String(tried)); assert.ok(met === tried, `${met} of ${tried}`)
  // With a wall between, it is the wall, and nobody behind it draws the shot.
  const view = eyesBehind([0, 0, 0], 1, 0, 0, 1), wall = aimFrom(arena, [0, 1.6, 0], view, [{ at: [0, 0, 60], size: 1 }])
  assert.ok(length([wall[0], 0, wall[2]]) < 40)
})

test('whoever the body could not see is not on the picture, and whoever it sees is', () => {
  let hidden = 0, shown = 0
  for (const me of places) for (const it of places) {
    if (me === it) continue
    const eyes: Vec3 = [me[0], me[1] + BODY.eyes, me[2]], sees = glimpsed(arena, eyes, { at: it, size: 1 })
    if (arena.sees(eyes, [it[0], it[1] + BODY.height * 0.55, it[2]])) assert.ok(sees)
    if (sees) shown++; else hidden++
  }
  assert.ok(hidden > shown, `${hidden} hidden, ${shown} shown: a maze hides most`)
  const sight = new Sight(), me: Vec3 = [...places[0]!], eyes: Vec3 = [me[0], me[1] + 1.6, me[2]], seen = places.find(p => p !== places[0] && glimpsed(arena, eyes, { at: p, size: 1 }) && Math.hypot(p[0] - me[0], p[2] - me[2]) > 3)!, not = places.find(p => !glimpsed(arena, eyes, { at: p, size: 1 }))!
  const look = (at: Vec3, now: number) => sight.of(arena, eyes, 1, { at, size: 1 }, now)
  assert.equal(look(not, 1), 0); assert.ok(look(seen, 1.1) > 0 && look(seen, 1.1) < 1); look(seen, 1.25); assert.equal(look(seen, 1.4), 1)
  assert.equal(look(not, 1.45), 1, 'a moment longer, so that a corner does not make them flicker'); assert.equal(look(not, 1.7), 0)
})
