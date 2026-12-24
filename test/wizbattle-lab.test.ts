import assert from 'node:assert/strict'
import test from 'node:test'
import { ARENAS, WALL, arenaOf } from '../packages/wizbattle/arena.ts'
import { LETTERS, STARTERS, codeOf, everything, lettersOf, nameOf, parseShelf, readCode } from '../packages/wizbattle/builds.ts'
import { LAB, Lab } from '../packages/wizbattle/lab.ts'
import { Lesson, STEPS } from '../packages/wizbattle/lesson.ts'
import { HZ, LIMITS, Match, still } from '../packages/wizbattle/match.ts'
import type { Input, WizEvent } from '../packages/wizbattle/match.ts'
import { COMBOS, GLOW_UP, MUTATIONS, comboOf, ranksOf } from '../packages/wizbattle/mutations.ts'

/** From where they stand, at the dummy that is nearest. */
function atDummy(lab: Lab, more: Partial<Input> = {}): Input {
  const { me } = lab, prey = lab.match.nearest([me.at[0], me.at[1] + 1.4, me.at[2]], me.id, 60)
  if (!prey) return { ...still(0), ...more }
  const x = prey.at[0] - me.at[0], y = prey.at[1] + 1 - me.at[1] - 1.4, z = prey.at[2] - me.at[2], l = Math.hypot(x, y, z)
  return { ...still(Math.atan2(x, z)), aim: [x / l, y / l, z / l], fire: true, ...more }
}
const run = (lab: Lab, steps: number, input: (lab: Lab) => Input = () => still()) => { const seen: WizEvent[] = []; for (let i = 0; i < steps; i++) seen.push(...lab.step(input(lab))); return seen }

test('the room: a place for its visitor, dummies on their feet, and a way from anywhere to anywhere', () => {
  const lab = new Lab(1), { arena, state } = lab.match
  assert.ok(!ARENAS.some(a => a.id === arena.plan.id), 'no match is fought in it')
  assert.ok(state.fighters.length >= 5 && state.fighters.length <= 8)
  const far = arena.distances(arena.column(lab.me.at[0]), arena.row(lab.me.at[2]))
  for (let r = 0; r < arena.rows; r++) for (let c = 0; c < arena.columns; c++) if (arena.height(c, r) < WALL) assert.notEqual(far[r * arena.columns + c], 255, `no way out of ${c}, ${r}`)
  for (let r = 0; r < arena.rows; r++) assert.equal(arena.isDrain(0, r), arena.isDrain(arena.columns - 1, r))
  assert.ok(state.fighters.slice(1).some(f => arena.sees([lab.me.at[0], 1.6, lab.me.at[2]], [f.at[0], 1, f.at[2]])), 'something to shoot at from the door')
})

test('nobody wins, no drain backs up and nobody is offered anything, however long it goes on', () => {
  const lab = new Lab(2)
  const seen = run(lab, HZ * 90, atDummy)
  assert.ok(!seen.some(e => ['round', 'over', 'offer', 'flood'].includes(e.type)))
  assert.equal(lab.match.state.phase, 'live'); assert.equal(lab.match.lit, false)
  assert.ok(seen.filter(e => e.type === 'fall').length > 10)
  assert.ok(seen.filter(e => e.type === 'back').length >= seen.filter(e => e.type === 'fall').length - 5, 'they come back')
  assert.ok(lab.best >= lab.rate && lab.best > 20)
  // A match is what it always was.
  const match = new Match({ seed: 2, arena: 'undergloop', target: 5, countdown: 0, fighters: [{ name: 'a', kind: 'bot' }, { name: 'b', kind: 'bot' }] })
  assert.ok(!('sandbox' in match.state))
})

test('any mutation, at any rank, there and then, and off again', () => {
  const lab = new Lab(3)
  for (const m of MUTATIONS) {
    lab.load([])
    for (let rank = 1; rank <= m.most; rank++) { assert.equal(lab.grow(m.id), true); assert.equal(ranksOf(lab.taken).get(m.id), rank) }
    assert.equal(lab.grow(m.id), false, 'as far as it goes')
    assert.equal(lab.me.health, lab.match.build(lab.me).health)
    if (m.weapon) assert.equal(lab.me.weapon, m.weapon, 'a new weapon is in the hand')
    run(lab, 20, atDummy)
    for (let rank = m.most; rank > 0; rank--) assert.equal(lab.lose(m.id), true)
    assert.equal(lab.lose(m.id), false)
    assert.equal(lab.me.weapon, 'gel')
  }
  // One for another is as many as before, and still another build.
  lab.load(['gigantigoo']); const tall = lab.match.build(lab.me).scale
  lab.load(['tiny-terror']); assert.ok(lab.match.build(lab.me).scale < 1 && tall > 1)
  assert.ok(lab.undo()); assert.deepEqual(lab.taken, ['gigantigoo'])
  lab.load([...Array(9).fill('rubber-riot'), 'multiball']); assert.equal(ranksOf(lab.taken).get('rubber-riot'), 4)
  for (let i = 0; i < 40; i++) { lab.surprise(); assert.ok(lab.taken.length >= 6); for (const [id, n] of ranksOf(lab.taken)) assert.ok(n <= MUTATIONS.find(m => m.id === id)!.most) }
})

test('a combination is called out when it is set off, once', () => {
  const lab = new Lab(4), [first] = COMBOS
  for (const id of first!.needs.flat()) lab.grow(id)
  assert.deepEqual(run(lab, 3).filter(e => e.type === 'combo'), [{ type: 'combo', who: lab.me.id, id: first!.id }])
  lab.grow('thick-skin'); assert.equal(run(lab, 3).filter(e => e.type === 'combo').length, 0)
})

test('the room is as it was at one press, and the build stays on', () => {
  const lab = new Lab(5, 0, STARTERS.find(s => s.name === 'Gone Fishing')!.taken)
  run(lab, HZ * 6, lab => atDummy(lab, { deploy: true, move: [0.4, 1] }))
  const { state } = lab.match, lies = () => state.turrets.length + state.cubes.length + state.traps.length + state.mines.length + state.shots.length
  assert.ok(lies() > 3 && lab.best > 0)
  const taken = [...lab.taken]
  lab.reset()
  assert.equal(lies(), 0); assert.equal(lab.best, 0); assert.equal(lab.rate, 0); assert.deepEqual(lab.taken, taken)
  assert.deepEqual(lab.me.at, lab.match.arena.spawns[0]); assert.ok(state.fighters.every(f => f.alive && f.health === lab.match.build(f).health))
})

test('whoever goes down in here is back in a moment, as they were', () => {
  const lab = new Lab(6, 0, ['thick-skin', 'rubber-riot'])
  run(lab, 1); lab.me.safeUntil = 0
  lab.match.hurt(lab.me, 999, 2, 'shot', [0, 0, 0])
  assert.equal(lab.me.alive, false)
  const seen = run(lab, LAB.back * HZ + 2)
  assert.ok(lab.me.alive && seen.some(e => e.type === 'back' && e.who === lab.me.id)); assert.deepEqual(lab.taken, ['thick-skin', 'rubber-riot'])
})

test('dummies stand, walk to and fro, or shoot back, and a tough one takes more', () => {
  const spread = (lab: Lab, steps: number) => { const from = lab.match.state.fighters.slice(1).map(f => [...f.at]); let most = 0; for (let i = 0; i < steps; i++) { lab.step(still()); lab.match.state.fighters.slice(1).forEach((f, n) => { most = Math.max(most, Math.hypot(f.at[0] - from[n]![0]!, f.at[2] - from[n]![2]!)) }) } return most }
  const lab = new Lab(7)
  assert.equal(spread(lab, HZ * 5), 0)
  lab.set('moving'); const walked = spread(lab, HZ * 10)
  assert.ok(walked > 1.5 && walked < 6.5, String(walked))
  assert.equal(lab.me.health, 100)
  lab.set('shooting')
  let hurt = false
  for (let i = 0; i < HZ * 12; i++) if (lab.step(still()).some(e => e.type === 'hit' && e.who === lab.me.id)) hurt = true
  assert.ok(hurt, 'they mean it')
  // Not at somebody who is reading what to grow.
  lab.reset(); lab.calm = true
  run(lab, 60); assert.ok(!run(lab, HZ * 4).some(e => e.type === 'shot')); lab.calm = false
  lab.set('still', true); const [, dummy] = lab.match.state.fighters
  assert.equal(dummy!.health, LAB.tough); lab.reset(); assert.equal(dummy!.health, LAB.tough)
  lab.set('still', false); assert.equal(dummy!.health, 100)
  // One that was thrown out of its place walks back.
  const post = [...dummy!.at]; dummy!.at = [0, 0, -3]; run(lab, HZ * 14)
  assert.ok(Math.hypot(dummy!.at[0] - post[0]!, dummy!.at[2] - post[2]!) < 0.8, JSON.stringify([dummy!.at, post]))
})

test('with everything on at once it stays within the limits, and still hits them', () => {
  const lab = new Lab(8, 0, everything())
  lab.set('shooting', true)
  let hits = 0
  for (let i = 0; i < HZ * 20; i++) {
    for (const e of lab.step(atDummy(lab, { deploy: true, jump: i % 50 < 3 }))) if (e.type === 'hit' && e.by === lab.me.id) hits++
    const { state } = lab.match
    assert.ok(state.shots.length <= LIMITS.shots && state.slabs.length <= LIMITS.slabs && state.puddles.length <= LIMITS.puddles)
    for (const f of state.fighters) assert.ok(f.at.every(Number.isFinite))
  }
  assert.ok(hits > 50, String(hits))
})

test('a code is the same for the same build, comes back whole, and is never trusted', () => {
  // Every mutation has letters of its own. If this ever fails, give the new one another id before anybody has a code with it.
  assert.equal(new Set(MUTATIONS.map(m => lettersOf(m.id))).size, MUTATIONS.length)
  const sorted = (list: readonly string[]) => [...list].sort()
  for (const taken of [[], ['rubber-riot'], ...STARTERS.map(s => s.taken)]) {
    const code = codeOf(taken), read = readCode(code)
    assert.match(code, /^WIZ(-[1-9][A-Z]+)*-[A-Z]{2}$/)
    assert.ok('taken' in read); assert.deepEqual(sorted(read.taken), sorted(taken)); assert.equal(codeOf([...taken].reverse()), code)
    assert.deepEqual(readCode(' ' + code.toLowerCase().replaceAll('-', '  ') + '\n'), read, 'however it was pasted')
  }
  // As it was when codes were first given out: a change here would spoil everybody's.
  assert.equal(codeOf(['rubber-riot', 'rubber-riot', 'snowballer']), 'WIZ-2FGB-1CBN-NT')
  const code = codeOf(STARTERS[0]!.taken), at = code.length - 6, other = LETTERS[(LETTERS.indexOf(code[at]!) + 1) % LETTERS.length]
  for (const part of [code.slice(0, -1), code.slice(0, 9), 'WIZ-0BBB-BB']) assert.deepEqual(readCode(part), { wrong: 'miscopied' })
  assert.deepEqual(readCode(code.slice(0, at) + other + code.slice(at + 1)), { wrong: 'miscopied' })
  for (const raw of [null, 7, '', 'WIZ', 'hello', '<script>', {}, 'WIZ-' + '1BBB'.repeat(5000)]) assert.deepEqual(readCode(raw), { wrong: 'not-one' })
  assert.equal(nameOf(STARTERS[1]!.taken), 'The Pollinator')
})

test('what the browser kept comes back as something usable', () => {
  assert.deepEqual(parseShelf('rubbish'), { last: codeOf([]), kept: [null, null, null, null, null], found: [], taught: false })
  const code = codeOf(['multiball', 'rubber-riot'])
  assert.deepEqual(parseShelf({ last: code.toLowerCase(), kept: [null, code, 'nonsense', 4, code, code, code], found: ['ball-pit', 'no-such', 'ball-pit'], taught: true }), { last: code, kept: [null, code, null, null, code], found: ['ball-pit'], taught: true })
})

test('the builds to begin with do what they are named for', () => {
  const ids = new Set(MUTATIONS.map(m => m.id))
  for (const { name, taken } of STARTERS) {
    for (const [id, rank] of ranksOf(taken)) assert.ok(ids.has(id) && rank <= MUTATIONS.find(m => m.id === id)!.most, name + ': ' + id)
    const lab = new Lab(9, 0, taken)
    lab.set('moving')
    const seen = run(lab, HZ * 12, lab => atDummy(lab, { deploy: true }))
    assert.ok(seen.some(e => e.type === 'fall' && e.by === lab.me.id), name + ' gets somebody')
  }
  for (const [name, id] of [['The Pinball Wizard', 'pinball-wizard'], ['The Pollinator', 'pollinator'], ['The Space Janitor', 'space-janitor'], ['The Terraformer', 'terraformer']] as const) assert.equal(comboOf(id).name, name)
  assert.equal(everything().length, MUTATIONS.reduce((sum, m) => sum + m.most, 0)); assert.ok(!everything().includes(GLOW_UP.id))
})

test('the first lesson can be done from the first line to the last, by the buttons alone', () => {
  const lab = new Lab(10), lesson = lab.lesson = new Lesson(lab), { me } = lab, { arena } = lab.match, said: string[] = []
  const toward = (goal: readonly [number, number, number]): Partial<Input> => { const to = arena.toward(me.at, [...goal]) ?? goal, x = to[0] - me.at[0], z = to[2] - me.at[2], l = Math.hypot(x, z) || 1; return { move: [x / l, z / l], jump: to[1] > me.at[1] + 0.4 && lab.match.state.tick % 20 < 3 } }
  for (let i = 0; i < HZ * 180 && !lesson.over; i++) {
    const { step } = lesson
    if (said.at(-1) !== step!.id) said.push(step!.id)
    if (step!.id === 'grow' && lesson.offer.length) { assert.equal(lesson.offer.length, 3); lesson.take(lab, 1) }
    if (step!.id === 'reset') { lab.reset(); lesson.resets++ }
    const goal = step!.goal
    // The drain is walked into, straight on west.
    lab.step(step!.id === 'drain' && me.at[0] < -14 && Math.abs(me.at[2] + 1) < 1 ? { ...still(), move: [-1, 0] } : goal ? { ...still(), ...toward(goal) } : step!.id === 'shoot' || step!.id === 'use' ? atDummy(lab) : still())
  }
  assert.ok(lesson.over, 'stopped at ' + lesson.step?.id); assert.deepEqual(said, STEPS.map(s => s.id)); assert.equal(lab.taken.length, 1)
})
