import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cityPlan } from '../packages/superfamous/plan.ts'
import type { Vec3 } from '../packages/superfamous/plan.ts'
import { Solids } from '../packages/superfamous/solids.ts'
import { Body } from '../packages/superfamous/moves.ts'
import type { Push } from '../packages/superfamous/moves.ts'
import { LEAP, PADS, Pads, Steady, bow, clear, perch, spring } from '../packages/superfamous/leap.ts'
import { ACT_ORDER, FAME, Fame, Loadout, SLOT_OF, inSlot } from '../packages/superfamous/slots.ts'

const plan = cityPlan(), solids = new Solids(plan.solids), tall = 1.65
const air: Push = { walk: [0, 0, 0], force: [0, 0, 0], ropes: [], look: [0, 0, 1], jump: false, drag: 0, most: 90, weight: LEAP.weight }
/** Springs a body from here to there, as the city does. */
function leap(from: Vec3, to: Vec3, over?: number): { at: Vec3; seconds: number; grounded: boolean } {
  const body = new Body(), { speed, seconds } = spring(from, to, over)
  body.speed = [...speed]; body.grounded = false
  let at = from, took = 0
  while (!body.grounded && took < seconds + 3) { at = body.move(solids, at, tall, 1 / 72, air); took += 1 / 72 }
  return { at, seconds: took, grounded: body.grounded }
}

test('a leap lands where it was aimed, near, far and up on a roof', () => {
  const from: Vec3 = [0, tall, -34]
  for (const to of [[0, tall, -28], [0, tall, 5], [2, tall, -70]] as Vec3[]) {
    const { at, seconds } = leap(from, to)
    assert.ok(Math.hypot(at[0] - to[0], at[2] - to[2]) < 0.5, `${at} for ${to}`)
    assert.ok(seconds < 1.9, seconds + ' s')
  }
  const roof = solids.under(23, -22, 14)
  assert.ok(bow(from, [0, tall, 5], 0.5)[1] > tall + 3)
  assert.ok(roof >= 0)
})

test('a leap goes under or over what is in its way, and a hand that trembles or opens still means what it meant', () => {
  // From all over the middle of town to wherever a hand points: most of what is shown is what happens.
  let good = 0, all = 0
  for (let i = 0; i < 240; i++) {
    const a = i * 2.39996, from: Vec3 = [(i % 5 - 2) * 2.5, tall, -60 + i % 9 * 12], way: Vec3 = [Math.sin(a) * 0.93, i % 3 * 0.18 - 0.05, Math.cos(a) * 0.93], { at, wall } = perch(solids, from, from, way, tall)
    if (wall || Math.hypot(at[0] - from[0], at[2] - from[2]) < 4) continue
    const there = leap(from, at, clear(solids, from, at, tall))
    all++; if (Math.hypot(there.at[0] - at[0], there.at[1] - at[1], there.at[2] - at[2]) < 1) good++
  }
  assert.ok(all > 60 && good / all > 0.93, `${good} of ${all}`)
  const steady = new Steady<Vec3>(), still: Vec3 = [0, 0, 1]
  let way = still, sway = 0
  for (let i = 0; i < 72; i++) { way = steady.ease([Math.sin(i * 1.7) * 0.02, Math.cos(i * 2.3) * 0.02, 1], 1 / 72); if (i > 20) sway = Math.max(sway, Math.hypot(way[0], way[1])); steady.keep(way, i / 72) }
  assert.ok(sway < 0.012, 'sways ' + sway)
  // It opens, and jerks up as it does.
  for (let i = 72; i < 76; i++) { way = steady.ease([0, 0.15 * (i - 71), 1], 1 / 72); steady.keep(way, i / 72) }
  assert.ok(Math.abs(steady.take()![1]) < 0.012); assert.equal(steady.take(), null)
  // A real turn is followed at once.
  for (let i = 0; i < 9; i++) way = steady.ease(i < 2 ? still : [1, 0, 0], 1 / 72)
  assert.ok(way[0] > 0.95)
})

test('pointed at a wall a frog hangs on it, and pointed near a pad it lands on the pad', () => {
  let wall: Vec3 | null = null
  for (let a = 0; a < 6.28 && !wall; a += 0.1) { const eyes: Vec3 = [0, tall, -34], to = perch(solids, eyes, eyes, [Math.sin(a) * 0.95, 0.3, Math.cos(a) * 0.95], tall); if (to.wall) { wall = to.wall; assert.ok(to.at[1] > tall + 0.8); assert.ok(Math.hypot(to.at[0] - eyes[0], to.at[1] - eyes[1], to.at[2] - eyes[2]) <= LEAP.reach) } }
  assert.ok(wall, 'no wall anywhere')
  const to = perch(solids, [0, tall, -34], [0, tall, -34], [0.05, -0.1, 0.99], tall, [[0, 0, -20]])
  assert.deepEqual(to, { at: [0, tall, -20], wall: null })
})

test('lily pads can be reached from one another, and standing still loses', () => {
  for (const seed of [1, 2, 3, 4]) {
    const run = new Pads(solids, seed)
    let feet: Vec3 = [0, 0, -34], landed = false
    for (let clock = 0; clock < 400 && run.score < 15 && !run.over; clock++) {
      run.step(1 / 72, feet, landed); landed = false
      const next = run.pads.filter(p => !p.mine).sort((a, b) => Math.hypot(a.at[0] - feet[0], a.at[2] - feet[2]) - Math.hypot(b.at[0] - feet[0], b.at[2] - feet[2]))
      for (const pad of next) {
        const { at, seconds, grounded } = leap([feet[0], feet[1] + tall, feet[2]], [pad.at[0], pad.at[1] + tall, pad.at[2]])
        if (!grounded || Math.hypot(at[0] - pad.at[0], at[2] - pad.at[2]) > PADS.wide * 0.9 || Math.abs(at[1] - tall - pad.at[1]) > 0.5 || seconds + 0.7 > pad.fuse) continue
        for (let t = 0; t < seconds + 0.7; t += 1 / 72) run.step(1 / 72, [0, 40, 0], false)
        feet = [at[0], at[1] - tall, at[2]]; landed = true
        break
      }
    }
    assert.ok(run.score >= 15, `seed ${seed}: ${run.score}, ${run.lives} left`)
  }
  const idle = new Pads(solids, 9), feet: Vec3 = [0, 0, -34]
  for (let i = 0; i < 72 * 14; i++) idle.step(1 / 72, feet, false)
  assert.equal(idle.lives, PADS.lives, 'a pad nobody reached costs nothing')
  for (let i = 0; i < 72 * 40; i++) idle.step(1 / 72, feet, false)
  assert.ok(idle.over)
})

test('every power sits in one slot, a hand uses its own, and the choice is remembered', () => {
  assert.deepEqual(inSlot('attack'), ['magic', 'shout']); assert.deepEqual(inSlot('utility'), ['grip', 'slow']); assert.deepEqual(inSlot('big'), ['size', 'claws', 'cats'])
  assert.equal(new Set(ACT_ORDER).size, Object.keys(SLOT_OF).length)
  const kept = new Map<string, string>(), store = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v) } }
  const load = new Loadout(store)
  assert.deepEqual([load.of('right'), load.of('left'), load.of('page')], ['magic', 'grip', 'magic'])
  load.choose('slow'); load.choose('cats'); load.choose('shout')
  assert.deepEqual([load.of('right'), load.of('left'), load.of('page'), load.picks.big], ['shout', 'slow', 'shout', 'cats'])
  assert.deepEqual(new Loadout(store).picks, load.picks)
  kept.set([...kept.keys()][0]!, '{"broken')
  assert.equal(new Loadout(store).picks.attack, 'magic')
})

test('a big power is charged, used up, and charged again by being seen', () => {
  const fame = new Fame()
  assert.equal(fame.toggle(), 'on')
  let ran = 0
  while (fame.step(0.05) !== 'over') ran += 0.05
  assert.ok(Math.abs(ran - FAME.lasts) < 0.2)
  assert.equal(fame.toggle(), 'empty')
  assert.equal(fame.add(FAME.game), false)
  assert.equal(fame.add(1), true)
  assert.equal(fame.add(1), false, 'full is said once')
  assert.equal(fame.toggle(), 'on'); fame.step(5)
  assert.equal(fame.toggle(), 'off')
  assert.equal(fame.toggle(), 'empty', 'half a charge is not enough to start')
  fame.endless = true
  assert.equal(fame.toggle(), 'on'); fame.refund(); assert.ok(!fame.on && fame.charge === 1)
  assert.equal(fame.toggle(), 'on')
  for (let i = 0; i < 100; i++) assert.equal(fame.step(1), null)
})
