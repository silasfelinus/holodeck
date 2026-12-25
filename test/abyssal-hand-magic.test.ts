import { test } from 'node:test'
import assert from 'node:assert/strict'
import { HandMagic } from '../packages/abyssal/handMagic.ts'
import type { HandMagicEvent } from '../packages/abyssal/handMagic.ts'
import { BACK, BURST_LIFE, RING_LIFE, SEA_FOLLOWS_HANDS, SeaHands, WHIRL_LIFE, drifting, flungAt, flungLit, ringLit } from '../packages/abyssal/seaHands.ts'
import { ABYSS_PALETTE } from '../packages/abyssal/effects.ts'
import type { Vec3 } from '../packages/abyssal/plan.ts'
import { ABYSSAL, EffectRack, FULL_PROFILE, MotionField, PRESETS, SILENCE, WorldColor, controlsOf, offersPreset } from '../packages/resonance/index.ts'
import type { BodySample, EffectProfile } from '../packages/resonance/index.ts'

const EYES: Vec3 = [0, 1.6, 0], hand = (at: Vec3) => [{ side: 'left' as const, at }]

test('a push away from the chest sends one ring; a sweep to the side, a hand drawn back and swimming send none', () => {
  const along = (from: Vec3, step: Vec3, eyes = (_: number) => EYES) => { const sea = new HandMagic(), said: HandMagicEvent[] = []; for (let i = 0; i < 9; i++) said.push(...sea.hands(hand([0, 1, 2].map(k => from[k]! + step[k]! * i) as Vec3), eyes(i), i * 0.04)); return said }
  const pushed = along([0.1, 1.3, 0.2], [0, 0, 0.08])
  assert.deepEqual(pushed.map(e => e.kind), ['ring']); assert.ok(pushed[0]!.direction[2] > 0.99)
  assert.deepEqual(along([-0.4, 1.3, 0.3], [0.1, 0, 0]), [], 'a sweep before the chest')
  assert.deepEqual(along([0.1, 1.3, 0.8], [0, 0, -0.08]), [], 'drawn back')
  assert.deepEqual(along([0.1, 1.3, 0.4], [0, 0, 0.12], i => [0, 1.6, 0.12 * i]), [], 'the stick takes hand and eyes along')
})

test('pointing emits a normalized school cue with a cooldown', () => {
  const sea = new HandMagic()
  assert.equal(sea.point([0, 0, 0], [0, 0, 0], 0), null)
  assert.deepEqual(sea.point([1, 2, 3], [0, 0, 2], 0), { kind: 'fish', at: [1, 2, 3], direction: [0, 0, 1] })
  assert.equal(sea.point([1, 2, 3], [0, 0, 2], 0.5), null)
})

test('steady gaze invites creatures once, but movement or stale eyes cannot', () => {
  const sea = new HandMagic(), watch = (x: number, now: number) => sea.watch([x, 0, 0], [0, 0, 1], now)
  assert.equal(Array.from({ length: 45 }, (_, i) => watch(i / 10, i * 0.1)).flat().length, 0)
  sea.reset()
  assert.deepEqual(Array.from({ length: 45 }, (_, i) => watch(0.01 * Math.sin(i), i * 0.1)).flat().map(e => e.kind), ['still'])
  sea.reset()
  assert.equal(watch(0, 0).length, 0)
  assert.equal(watch(0, 5).length, 0)
})

test('tracking breaks and teleports do not become a push', () => {
  const sea = new HandMagic()
  sea.hands(hand([0, 1.3, 0.2]), EYES, 0)
  sea.hands(hand([0, 1.3, 0.28]), EYES, 0.04)
  sea.hands([], EYES, 0.08)
  assert.deepEqual(sea.hands(hand([0, 1.3, 0.6]), EYES, 0.12), [])
  assert.deepEqual(sea.hands(hand([4, 1.3, 0.6]), EYES, 0.18), [])
  assert.deepEqual(sea.hands(hand([4.2, 1.3, 0.8]), EYES, 0.8), [])
})

/** The plankton with somebody in it, a frame at a time, 1500 m from where the page's own middle is. */
class Water {
  readonly field = new MotionField(); readonly rack = new EffectRack(); readonly hands = new SeaHands([0, 0, 1500], new WorldColor(ABYSS_PALETTE), () => ABYSS_PALETTE)
  profile: EffectProfile
  constructor(profile: Partial<EffectProfile['settings']> = {}, reacting = true) { this.profile = { ...FULL_PROFILE, reacting, settings: { ...FULL_PROFILE.settings, motion: 0.6, handTiming: 'free', ...profile } }; this.hands.listen(this.rack, true) }
  run(seconds: number, hands: (t: number) => { left?: Vec3; right?: Vec3; points?: boolean }) {
    const at = ([x, y, z]: Vec3): Vec3 => [x, y, z + 1500]
    for (let t = 0; t < seconds; t += 1 / 72) {
      const { left, right, points } = hands(t), me: BodySample = { eyes: at(EYES), yaw: 0, floor: null, left: left ? { at: at(left), way: [0, 0, 1] } : null, right: right ? { at: at(right), way: [0, 0, 1], points: !!points } : null }
      this.rack.update(SILENCE, this.profile, 1000 / 72, this.profile.reacting ? this.field.update({ me }, this.profile.settings.motion, 1000 / 72) : undefined)
    }
    return this.hands
  }
  close() { return this.run(0.5, t => { const d = Math.max(0.07, 0.45 - t); return { left: [-d, 1.35, 0.5], right: [d, 1.35, 0.5] } }) }
  hold(seconds: number) { return this.run(seconds, () => ({ left: [-0.07, 1.35, 0.5], right: [0.07, 1.35, 0.5] })) }
  open() { return this.run(0.35, t => { const d = 0.07 + t * 2.4; return { left: [-d, 1.4, 0.5], right: [d, 1.4, 0.5] } }) }
}

test('plankton streams to two hands held together, the longer the more, and bursts when they fly apart', () => {
  const water = new Water(), little = water.close().pull.amount, more = water.hold(2.5).pull.amount
  assert.ok(more > 0.7 && more > little * 1.5, `${little} then ${more}`)
  assert.ok(Math.hypot(...water.hands.pull.at.map((v, i) => v - [0, 1.35, 0.5][i]!)) < 0.05, 'between the hands, in the metres of the sanctuary: ' + water.hands.pull.at)
  const { burst, pull, did } = water.open(); assert.ok(burst.age < 0.35 && burst.strength > 0.5 && pull.amount === 0, JSON.stringify({ burst, pull })); assert.deepEqual(did, { gather: 1, burst: 1 })
  // Hands let down without a throw let everything drift off by itself.
  const calm = new Water(); calm.close(); calm.hold(1); calm.run(6, () => ({})); assert.equal(calm.hands.pull.amount, 0); assert.equal(calm.hands.did.burst, undefined)
})

test('a circle leaves a whirl before whoever drew it, open toward them, and it goes out by itself', () => {
  for (const way of [1, -1]) {
    const water = new Water(), { whirl } = water.run(1.4, t => ({ right: [0.3 + 0.2 * Math.cos(t * 7 * way), 1.5 + 0.2 * Math.sin(t * 7 * way), 0.55] }))
    assert.equal(water.hands.did.whirl, 1); assert.ok(whirl.amount > 0.05 && whirl.at[2] > 1.2 && whirl.radius < 2.6, JSON.stringify(whirl)); assert.ok(whirl.way[2] < -0.8, 'open toward them, whichever way about it was drawn: ' + whirl.way)
    assert.equal(water.run(WHIRL_LIFE + 5, () => ({})).whirl.amount, 0)
  }
})

test('a finger leads while it points, and a push goes only where hands may do something', () => {
  const water = new Water(), { lead } = water.run(1, () => ({ right: [0.2, 1.4, 0.5], points: true })); assert.ok(lead && lead[2] > 5 && lead[2] < 8, String(lead)); assert.equal(water.run(1, () => ({ right: [0.2, 1.4, 0.5] })).lead, null)
  water.hands.push([0, 1.4, 0.6], [0, 0, 1]); assert.equal(water.hands.ring.age, 0); assert.ok(water.hands.ring.strength > 0.5)
  for (const none of [new Water({ motion: 0 }), new Water({}, false)]) { none.close(); none.hold(1); none.open(); none.hands.push([0, 1, 0], [0, 0, 1]); assert.deepEqual(none.hands.did, {}); assert.equal(none.hands.pull.amount, 0) }
  const some = new Water({ sparks: false, fields: false }); some.close(); some.hold(1); some.open(); assert.deepEqual(some.hands.did, {}, 'each of them can be switched off')
  water.hands.listen(water.rack, false); assert.equal(water.rack.list().length, 0); assert.equal(water.hands.ring.strength, 0)
})

test('what hands do in the water costs no drawing, never begins at once with reduced flashing, and gives every speck back', () => {
  assert.deepEqual(SEA_FOLLOWS_HANDS.cost, { draws: 0, triangles: 0, particles: 0 })
  assert.ok(flungLit(0.1, true) < 0.12 && flungLit(0.1) > 0.7 && ringLit(0.1, true) < 0.12); assert.ok(flungAt(2) > flungAt(0.5) && flungAt(9) < 4.5)
  for (const life of [BURST_LIFE, RING_LIFE]) { assert.equal(drifting(0, life), 0); assert.equal(drifting(life + BACK + 0.01, life), 1); assert.equal(drifting(Infinity, life), 1) }
  for (const t of [0, 0.4, 1, 2, 9]) assert.ok(flungLit(t) <= 1 && ringLit(t) <= 1)
})

test('hands have a page of their own in the sea, and all four presets', () => {
  assert.ok(controlsOf(ABYSSAL).includes('motion') && controlsOf(ABYSSAL).includes('dance'))
  for (const id of Object.keys(PRESETS) as (keyof typeof PRESETS)[]) assert.ok(offersPreset(ABYSSAL, id), id)
})
