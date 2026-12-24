import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cowBody, farm } from '../apps/client/src/huntFarm.ts'
import { HUNT_SPACE, spaceZone } from '../apps/client/src/spaceLayout.ts'
import { checkRoom, PROFILES } from '../packages/finders-keepers/contract.ts'
import type { Vec3 } from '../packages/finders-keepers/contract.ts'
import { problems, sweep } from '../packages/finders-keepers/check.ts'
import { FLIGHT, Loose } from '../packages/finders-keepers/loose.ts'
import { over, populate, takeOut } from '../packages/finders-keepers/place.ts'
import { answerOf, better, medalFor, Run } from '../packages/finders-keepers/run.ts'
import { HAYSTACK } from '../packages/finders-keepers/rooms/haystack.ts'
import { dice } from '../packages/finders-keepers/seed.ts'
import { build, reach, triangles } from '../packages/finders-keepers/shape.ts'
import { armsLength, clearHalf, facing, playSpace, reachable, ringDepth, SIZES, squareIn } from '../packages/finders-keepers/space.ts'
import { STRAIGHT, turned } from '../packages/finders-keepers/turn.ts'
import { briefing, Lines, lower, remark } from '../packages/finders-keepers/words.ts'

const SPACES = [
  ...SIZES.flatMap(size => [1.0, 1.35, 1.6, 1.85].map(eye => playSpace({ stance: 'walk', size, eye }))), playSpace({ stance: 'walk', size: 2, crouch: false }),
  playSpace({ stance: 'stand', eye: 1.0 }), playSpace({ stance: 'stand' }), playSpace({ stance: 'stand', eye: 1.9 }), playSpace({ stance: 'sit' }), playSpace({ stance: 'sit', eye: 0.95 }),
]
const [tutorial, easy, normal, hard] = HAYSTACK.challenges as [typeof HAYSTACK.challenges[0], typeof HAYSTACK.challenges[0], typeof HAYSTACK.challenges[0], typeof HAYSTACK.challenges[0]]

test('the haystack keeps the rules of a location', () => {
  assert.deepEqual(checkRoom(HAYSTACK), [])
  const broken = { ...HAYSTACK, challenges: [{ ...easy, targets: [9, 9] as const, window: 20, want: { item: 'unicorn' } }] }
  assert.equal(checkRoom(broken).length, 3)
})
for (const challenge of HAYSTACK.challenges) test(`${challenge.id}: everything asked for can be found, on every floor and at every height`, () => {
  for (const space of SPACES) assert.deepEqual(sweep(HAYSTACK, challenge, space, 1, 40), [], JSON.stringify(space))
})
test('one seed is one room, and another is another', () => {
  const space = playSpace(), a = populate(HAYSTACK, normal, space, 7), b = populate(HAYSTACK, normal, space, 7), c = populate(HAYSTACK, normal, space, 8)
  assert.deepEqual(a.things, b.things); assert.notDeepEqual(a.things, c.things)
  assert.ok(problems({ ...a, things: a.things.map(t => t.wanted ? { ...t, at: [0, 5, 0] as Vec3 } : t) }).length, 'the checker sees one hung from the sky')
})
test('the floor under somebody\'s feet is theirs, and an arm reaches the ring round it', () => {
  for (const size of SIZES) { const space = playSpace({ size }); assert.ok(clearHalf(space) * 2 >= 1); assert.ok(ringDepth(space) <= 0.65); assert.equal(armsLength(space, 0.2, -0.3), 0) }
  assert.equal(playSpace({ size: 900 }).size, 3); assert.equal(playSpace({ size: 'x', stance: 'fly' }).size, 2)
})
test('a square is found in the headset\'s own boundary, or honestly is not', () => {
  const room = squareIn([[-1.6, -1.3], [1.6, -1.3], [1.6, 1.3], [-1.6, 1.3]])!
  assert.ok(room.size > 2.45 && room.size <= 2.55); assert.ok(Math.hypot(room.x, room.z) < 0.6)
  assert.equal(squareIn([[-0.8, -2], [0.8, -2], [0.8, 2], [-0.8, 2]]), null)
  // An L-shaped room, and one that lies askew.
  const bent = squareIn([[0, 0], [4, 0], [4, 1.2], [2.3, 1.2], [2.3, 3], [0, 3]])!
  assert.ok(bent.size >= 2 && bent.x < 1.4)
  const c = Math.cos(0.5), s = Math.sin(0.5), askew = squareIn(([[-1.1, -1.1], [1.1, -1.1], [1.1, 1.1], [-1.1, 1.1]] as const).map(([x, z]) => [x * c + z * s, -x * s + z * c] as const))!
  assert.ok(askew.size > 2.03, String(askew.size))
  assert.ok(Math.abs(facing({ x: 0, z: 0, yaw: 0.1, size: 2 }, 1.5) - (0.1 + Math.PI / 2)) < 1e-9)
})

test('a run counts what is right, what is wrong and the time', () => {
  const run = new Run({ answers: ['1', '2', '3'], window: 100, mistakes: null })
  assert.equal(run.answer('1'), 'closed'); run.start()
  assert.equal(run.answer('1'), 'right'); assert.equal(run.answer('1'), 'again'); assert.equal(run.answer('9'), 'wrong')
  for (let i = 0; i < 40; i++) run.tick(0.25)
  run.paused = true; run.tick(0.25); assert.equal(run.seconds, 10); assert.equal(run.answer('2'), 'closed'); run.paused = false
  assert.equal(run.answer('2'), 'right'); assert.equal(run.streak, 1); assert.equal(run.answer('3'), 'right'); assert.equal(run.streak, 2)
  assert.equal(run.outcome, 'complete'); run.tick(0.25); assert.equal(run.seconds, 10)
})
test('time runs out, and mistakes do where an assignment counts them', () => {
  const late = new Run({ answers: ['1'], window: 2, mistakes: null }); late.start()
  // One long sleep is not two seconds of play.
  late.tick(60); assert.equal(late.outcome, null)
  for (let i = 0; i < 8; i++) late.tick(0.25)
  assert.equal(late.outcome, 'expired')
  const clumsy = new Run({ answers: ['1'], window: null, mistakes: 2 }); clumsy.start()
  clumsy.answer('7'); assert.equal(clumsy.chances, 1); clumsy.answer('8'); assert.equal(clumsy.outcome, 'struck-out')
})
test('a line between two stars is an answer like any other, whichever star comes first', () => {
  const run = new Run({ answers: [answerOf('spatula-3', 'spatula-7')], window: null, mistakes: 3 }); run.start()
  assert.equal(run.answer(answerOf('spatula-3', 'gary-1')), 'wrong'); assert.equal(run.answer(answerOf('spatula-7', 'spatula-3')), 'right'); assert.equal(run.outcome, 'complete')
})
test('medals', () => {
  const at = (more: object) => medalFor({ classification: 'normal', outcome: 'complete', found: 6, wrong: 0, seconds: 60, window: 180, ...more })
  assert.equal(at({}), 'platinum'); assert.equal(at({ classification: 'easy' }), 'gold'); assert.equal(at({ wrong: 1 }), 'gold'); assert.equal(at({ seconds: 140 }), 'silver')
  assert.equal(at({ wrong: 20 }), 'bronze'); assert.equal(at({ outcome: 'expired' }), null); assert.equal(at({ window: null }), 'bronze')
  assert.ok(better({ medal: 'gold', found: 6, seconds: 90 }, { medal: 'silver', found: 6, seconds: 20 })); assert.ok(!better({ medal: null, found: 2, seconds: 9 }, { medal: null, found: 3, seconds: 99 }))
})

const settle = (loose: Loose) => { const events = []; for (let i = 0; i < 1200 && loose.flying.length; i++) events.push(...loose.step(1 / 72)); return events }
test('a thing thrown at CHOMP goes in; one thrown anywhere else comes down where it can be had again', () => {
  for (const space of SPACES) {
    const pop = populate(HAYSTACK, normal, space, 3), roll = dice('throws', space.size, space.eye), things = pop.things.filter(t => !t.cover)
    let fed = 0
    for (let i = 0; i < 120; i++) {
      const loose = new Loose(pop), thing = things[i % things.length]!, from: Vec3 = [roll.between(-0.2, 0.2), space.eye * 0.75, roll.between(-0.2, 0.2)], { at } = pop.mouth
      const to: Vec3 = i % 2 ? [at[0] + roll.between(-0.25, 0.25), at[1] + roll.between(-0.2, 0.4), at[2] + roll.between(-0.25, 0.25)] : [roll.between(-4, 4), roll.between(0, 3), roll.between(-4, 4)]
      const far = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]), speed = roll.between(1.5, i % 2 ? 5 : 9)
      loose.let(thing, from, STRAIGHT, [(to[0] - from[0]) / far * speed, (to[1] - from[1]) / far * speed + 1, (to[2] - from[2]) / far * speed], [roll.between(-9, 9), 3, 2])
      const events = settle(loose), last = events.at(-1)
      assert.ok(last && (last.kind === 'fed' || last.kind === 'settled'), 'it ends somewhere')
      if (last.kind === 'settled') { assert.ok(reachable(space, thing.at) || (space.stance !== 'walk' || !space.crouch), `${space.stance} ${space.size}: ${thing.at}`); assert.ok(thing.at.every(Number.isFinite)) }
      if (i % 2 && last.kind === 'fed') fed++
    }
    assert.ok(fed >= 57, `${fed} of 60 aimed throws went in`)
  }
})
test('a throw is the same at 72 pictures a second as at 30', () => {
  const pop = populate(HAYSTACK, easy, playSpace(), 5), thing = pop.things.find(t => !t.cover)!, ends = [72, 30].map(rate => {
    const loose = new Loose(pop); loose.let(thing, [0, 1.2, 0], STRAIGHT, [-1.5, 1, -2])
    for (let i = 0; i < rate * 10 && loose.flying.length; i++) loose.step(1 / rate)
    return [...thing.at]
  })
  assert.deepEqual(ends[0], ends[1])
})
test('what CHOMP spits out can be picked up again', () => {
  for (const space of SPACES) for (let i = 0; i < 25; i++) {
    const pop = populate(HAYSTACK, normal, space, i + 1), loose = new Loose(pop), thing = pop.things.find(t => !t.cover && !t.wanted)!
    loose.spit(thing, i / 25)
    const last = settle(loose).at(-1)!
    assert.equal(last.kind, 'settled'); assert.ok(Math.hypot(thing.at[0] - pop.mouth.at[0], thing.at[2] - pop.mouth.at[2]) > FLIGHT.capture)
  }
})
test('hay taken from the bottom lets the rest down', () => {
  const pop = populate(HAYSTACK, normal, playSpace(), 2), low = pop.things.find(t => t.cell >= 0 && over(pop.things, t).length > 1)!, above = over(pop.things, low), was = above.map(t => t.layer)
  assert.deepEqual(takeOut(pop, low).map(t => t.layer), was.map(n => n - 1)); assert.equal(low.cell, -1)
})

test('a memo says what is really asked for', () => {
  for (const challenge of HAYSTACK.challenges) for (let seed = 1; seed < 60; seed++) {
    const pop = populate(HAYSTACK, challenge, playSpace(), seed), { text, order, incident } = briefing(pop)
    assert.ok(!/[{}]|undefined/.test(text + order), text); assert.match(incident, /^INCIDENT #\d{5}/); assert.match(text, /^[A-Z]/)
    if (pop.things.filter(t => t.wanted).length === 1) assert.ok(!/\bthem\b/i.test(order), order)
  }
  assert.equal(lower('Needle, ceremonial'), 'ceremonial needle')
  assert.ok(remark({ outcome: 'expired', found: 2, wanted: 5, wrong: 0, cleared: 0, seconds: 180, longest: 1 }, null, HAYSTACK.words).startsWith('Three'))
})
test('nobody says the same thing twice before everything has been said', () => {
  const lines = new Lines(4), all = HAYSTACK.words.right
  for (let round = 0; round < 5; round++) assert.equal(new Set(all.map(() => lines.next(all))).size, all.length)
})
test('every model is as large as its data says, faces outward and is cheap enough for a headset', () => {
  let all = 0
  for (const item of HAYSTACK.items) {
    assert.ok(Array.isArray(item.model))
    const g = build(item.model), count = triangles(g); all += count
    assert.ok(count < 1300, `${item.id}: ${count}`); assert.ok(g.positions.every(Number.isFinite)); assert.ok(reach(g) <= Math.hypot(item.long, item.round) * 1.35, `${item.id} reaches ${reach(g)}`)
    if (item.cover) assert.ok(count <= 200)
    // A closed skin wound one way has a volume of one sign, its inside-out line the other.
    const body = build(item.model.filter(s => s.form !== 'tube' || s.size[0] > 0.0045), undefined, undefined, false)
    let volume = 0
    for (let i = 0; i < body.indices.length; i += 3) { const [a, b, c] = [0, 1, 2].map(k => body.positions.slice(body.indices[i + k]! * 3, body.indices[i + k]! * 3 + 3)) as [Vec3, Vec3, Vec3]; volume += a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0]) }
    assert.ok(volume < 0, `${item.id} is inside out`)
  }
  // The largest assignment: one of everything twice over, and all its hay.
  assert.ok(all * 2 + 160 * 170 < 60_000, String(all))
  assert.ok(Math.abs(turned([0, 0, Math.SQRT1_2, Math.SQRT1_2], [0, 1, 0])[0] + 1) < 1e-9); assert.ok(PROFILES.normal.targets[1] <= 8)
  assert.ok(tutorial.lessons && hard.mistakes)
})
test('the field stands clear of the largest floor, and is light enough for a headset', () => {
  const shapes = farm(1.5), corner = Math.hypot(1.5, 1.5)
  for (const shape of shapes) {
    const [x, y, z] = shape.at, wide = Math.max(shape.size[0], shape.form === 'ring' ? shape.size[0] * shape.size[2] : shape.size[2]) / 2
    // What lies flat underfoot is ground.
    if (y + shape.size[1] / 2 < 0.05) continue
    if (Math.hypot(x, z) < 6) assert.ok(Math.hypot(x, z) - Math.min(wide, 0.5) > corner + 0.3, `${shape.form} at ${shape.at}`)
  }
  assert.ok(triangles(build(shapes)) + triangles(build(cowBody)) < 40_000, String(triangles(build(shapes))))
  assert.equal(spaceZone([HUNT_SPACE.origin[0], 1.6, HUNT_SPACE.origin[2]]), 'finders-keepers')
})
