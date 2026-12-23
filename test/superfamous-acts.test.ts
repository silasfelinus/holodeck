import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cityPlan, dice } from '../packages/superfamous/plan.ts'
import type { Vec3 } from '../packages/superfamous/plan.ts'
import { Solids } from '../packages/superfamous/solids.ts'
import { BEATEN_BY, RUNES, Stroke, readRune } from '../packages/superfamous/runes.ts'
import type { Spell } from '../packages/superfamous/runes.ts'
import { Duel, PARCEL, Pluck, Returns, SLOW, Slow } from '../packages/superfamous/bouts.ts'
import { Panes, SHOUT, Voice } from '../packages/superfamous/shout.ts'
import { GRIP, Grip } from '../packages/superfamous/loose.ts'

const plan = cityPlan(), solids = new Solids(plan.solids), dt = 1 / 72, SPELLS = Object.keys(RUNES) as Spell[]

/** A shape as a real arm draws it: any size, either way round, tilted, stretched and shaky. */
function scrawl(spell: Spell, roll: () => number): [number, number][] {
  let points = RUNES[spell].points.map(p => [...p] as [number, number])
  if (spell === 'fire') { const at = Math.floor(roll() * 24), more = Math.floor(roll() * 5) - 2; points = Array.from({ length: 25 + more }, (_, i) => points[(at + i) % 24]!) }
  if (roll() < 0.5) points.reverse()
  const size = 0.32 + roll() * 0.4, tilt = (roll() - 0.5) * 0.6, wide = 0.75 + roll() * 0.5, sway = roll() * 6, out: [number, number][] = []
  for (let i = 1; i < points.length; i++) for (let k = 0; k < (spell === 'fire' ? 3 : 24); k++) {
    const t = k / (spell === 'fire' ? 3 : 24), x = (points[i - 1]![0] * (1 - t) + points[i]![0] * t) * size * wide, y = (points[i - 1]![1] * (1 - t) + points[i]![1] * t) * size, n = out.length
    out.push([x * Math.cos(tilt) - y * Math.sin(tilt) + Math.sin(n * 0.2 + sway) * size * 0.03 + (roll() - 0.5) * 0.006, x * Math.sin(tilt) + y * Math.cos(tilt) + Math.cos(n * 0.17 + sway) * size * 0.03 + (roll() - 0.5) * 0.006])
  }
  return out
}
test('drawn spells: shaky rings, mountains and zigzags are read right, and throws and scribbles are not spells', () => {
  const roll = dice(4)
  for (const spell of SPELLS) {
    let right = 0
    const wrong: Record<string, number> = {}
    for (let i = 0; i < 300; i++) { const read = readRune(scrawl(spell, roll)); if (read === spell) right++; else wrong[read ?? 'nothing'] = (wrong[read ?? 'nothing'] ?? 0) + 1 }
    assert.ok(right >= 285, `${spell}: ${right} of 300, taken for ${JSON.stringify(wrong)}`)
  }
  assert.equal(readRune(Array.from({ length: 30 }, (_, i) => [i * 0.02, 0.003 * (i % 2)])), null, 'a straight wave')
  assert.equal(readRune(scrawl('fire', roll).map(([x, y]) => [x * 0.2, y * 0.2])), null, 'too small')
  // A throw: back past the ear, then away. Seen from the eyes it hardly moves across.
  const stroke = new Stroke()
  stroke.begin([0, 0, 1])
  for (let i = 0; i < 20; i++) stroke.add([0.25 + i * 0.003, -0.2 + Math.sin(i / 19 * Math.PI) * 0.25, 0.1 - i * 0.015])
  for (let i = 0; i < 20; i++) stroke.add([0.3 - i * 0.004, -0.2 + i * 0.004, -0.19 + i * 0.045])
  assert.equal(stroke.read(), null)
  // The same ring drawn while looking up and to the left is still a ring.
  const look: Vec3 = [-0.6, 0.35, 0.72], flat = Math.hypot(look[0], look[2]), side: Vec3 = [look[2] / flat, 0, -look[0] / flat], up: Vec3 = [-look[0] / flat * look[1], flat, -look[2] / flat * look[1]]
  stroke.begin(look)
  for (const [x, y] of scrawl('fire', roll)) stroke.add([0, 1, 2].map(i => side[i]! * x + up[i]! * y + look[i]! * 0.45) as Vec3)
  assert.equal(stroke.read(), 'fire')
})

test('the spell duel: the right answer wins and quickens him, a wrong one helps him, and three hits end it', () => {
  assert.deepEqual(new Set(Object.values(BEATEN_BY)).size, 3)
  const duel = new Duel(3), first = duel.pace
  let begun = 0
  for (let i = 0; i < 72 * 300 && duel.score < 25; i++) for (const e of duel.step(dt)) if (e.kind === 'begins') { begun++; assert.equal(duel.cast(BEATEN_BY[e.spell])!.kind, 'won') }
  assert.equal(duel.score, 25); assert.equal(begun, 25); assert.ok(duel.pace < first / 2 && duel.pace >= 1.35); assert.equal(duel.lives, 3)
  const idle = new Duel(5), said: string[] = []
  for (let i = 0; i < 72 * 60 && !idle.over; i++) for (const e of idle.step(dt)) { said.push(e.kind); if (e.kind === 'begins') { const before = idle.drawn; assert.equal(idle.cast(e.spell)!.kind, 'wrong'); assert.ok(idle.drawn > before) } }
  assert.ok(idle.over); assert.deepEqual(said.filter(s => s !== 'begins'), ['hit', 'hit', 'hit', 'over']); assert.equal(idle.cast('fire'), null)
})

test('return to sender: what is caught and thrown back lands, and what is let through hits', () => {
  const villain: Vec3 = [0, 6, 16], me: Vec3 = [0, 1.6, 0], hand: Vec3 = [0.3, 1.2, 0.2], game = new Returns(villain, 2)
  let held: ReturnType<Returns['aim']> = null, since = 0
  for (let i = 0; i < 72 * 120 && game.score < 15; i++) {
    game.step(dt, me)
    if (!held) { const next = game.parcels.find(p => p.state === 'coming'); if (next) { const d = next.at.map((v, k) => v - hand[k]!) as Vec3, long = Math.hypot(...d); if (long < 9) { held = game.aim(hand, d.map(v => v / long) as Vec3); if (held) { game.hold(held); since = 0 } } } }
    else if (++since > 20) { game.send(held, [0.08, 0.32, 0.94]); held = null }
  }
  assert.ok(game.score >= 15, 'only ' + game.score); assert.equal(game.lives, 3)
  const idle = new Returns(villain, 2)
  for (let i = 0; i < 72 * 30 && !idle.over; i++) idle.step(dt, me)
  assert.ok(idle.over && idle.score === 0); assert.ok(PARCEL.throw > 15)
})

test('slow time runs out and comes back, and what is shot can only be plucked because of it', () => {
  const slow = new Slow()
  let t = 0
  while (slow.step(dt, true) < 1) t += dt
  assert.ok(Math.abs(t - SLOW.lasts) < 0.1); assert.equal(slow.step(dt, true), 1, 'spent')
  for (let i = 0; i < 72 * SLOW.rests; i++) slow.step(dt, false)
  assert.ok(slow.left > 0.99)
  const play = (slowed: boolean) => {
    const game = new Pluck([[-5, 5, 15], [0, 7, 17], [6, 4, 14]], 8), time = new Slow(), head: Vec3 = [0, 1.65, 0]
    let hand: Vec3 = [0.3, 1.2, 0.3]
    for (let i = 0; i < 72 * 90 && !game.over && game.score < 25; i++) {
      // A hand that goes for the nearest shot no faster than an easy reach.
      const near = [...game.shots].sort((a, b) => a.at[2] - b.at[2])[0], share = time.step(dt, slowed && !!near && near.at[2] < 3.2)
      const goal: Vec3 = near && near.at[2] < 4 ? [near.at[0], near.at[1], Math.max(0.35, Math.min(0.6, near.at[2]))] : [0.3, 1.2, 0.4], d = goal.map((v, k) => v - hand[k]!) as Vec3, long = Math.hypot(...d), by = Math.min(long, 2.2 * dt)
      if (long > 1e-6) hand = hand.map((v, k) => v + d[k]! / long * by) as Vec3
      game.step(dt * share, head, [hand])
    }
    return game
  }
  const good = play(true), quick = play(false)
  assert.ok(good.score >= 20, 'slowed: ' + good.score); assert.ok(quick.score < good.score / 2, 'not slowed: ' + quick.score)
})

test('the shout: a voice is told from a room and a cough, and windows break where it goes, once', () => {
  const voice = new Voice(), heard: number[] = []
  const say = (level: number, seconds: number) => { for (let i = 0; i < seconds * 72; i++) { const s = voice.hear(level, dt); if (s !== null) heard.push(s) } }
  say(0.03, 3); assert.deepEqual(heard, []); say(0.4, 0.05); say(0.03, 1); assert.deepEqual(heard, [], 'a cough')
  say(0.5, 0.4); say(0.03, 1); assert.equal(heard.length, 1); say(0.2, 0.3); say(0.03, 1); assert.equal(heard.length, 2); assert.ok(heard[1]! < heard[0]! && heard[0]! <= 1)
  const panes = new Panes(plan), from: Vec3 = [0, 2, 0], way: Vec3 = [-0.6, 0.25, 0.76]
  assert.ok(panes.count > 5000, 'windows: ' + panes.count)
  const first = panes.shout(from, way, 1, 10, solids), again = panes.shout(from, way, 1, 11, solids)
  assert.ok(first.broken > 40 && first.some.length <= 40, 'broke ' + first.broken); assert.equal(again.broken, 0)
  assert.ok(panes.width(first.zone, 10.1) < panes.width(first.zone, 12)); assert.equal(panes.width(first.zone, 11 + SHOUT.heals), 0)
  assert.ok(panes.shout(from, way, 1, 12 + SHOUT.heals, solids).broken === first.broken, 'the glaziers have been')
})

test('telekinesis: takes what is pointed at and in sight, carries it, and flings it into something else', () => {
  const grip = new Grip(), hand: Vec3 = [0, 1.4, -20], cat = { kind: 'taxi', index: 3, at: [0.6, 1, -6] as Vec3, size: 1.6 }, far = { kind: 'drone', index: 1, at: [0, 6, 40] as Vec3, size: 0.8 }
  const behind = { kind: 'drone', index: 2, at: [-23, 5, 23] as Vec3, size: 0.8 }
  assert.equal(grip.aim(hand, [0, 0, -1], [cat, far], solids), null); assert.equal(grip.aim([-5, 1.4, 5], [-0.7, 0.1, 0.7], [behind], solids), null, 'inside a building')
  const thing = grip.take(grip.aim(hand, [0, 0, 1], [cat, far], solids)!)
  assert.equal(thing.index, 3); assert.equal(grip.aim(hand, [0, 0, 1], [cat], solids), null, 'already in hand')
  for (let i = 0; i < 72; i++) grip.carry(thing, hand, [0, 0, 1], dt)
  assert.ok(Math.hypot(thing.at[0], thing.at[2] + 20 - GRIP.near) < 0.2)
  const d: Vec3 = [far.at[0] - thing.at[0], far.at[1] + 9 - thing.at[1], far.at[2] - thing.at[2]], long = Math.hypot(...d)
  grip.release(thing, d.map(v => v / long) as Vec3, d.map(v => v / long * 2) as Vec3)
  const events = []
  for (let i = 0; i < 72 * 4 && !events.length; i++) events.push(...grip.step(i * dt, dt, solids, [far]))
  assert.equal(events[0]?.kind, 'hit'); assert.ok(grip.away('taxi', 3))
  grip.step(60, dt, solids, []); assert.equal(grip.away('taxi', 3), null, 'back to work')
})
