// Toys that knock into each other (Conductor holodeck/t-243).
import assert from 'node:assert/strict'
import test from 'node:test'
import { createRoomModel } from '../packages/hidden-worlds/room-model.ts'
import { Balls } from '../packages/toys/balls.ts'
import { Cats } from '../packages/toys/cats.ts'
import { Contacts, round } from '../packages/toys/contact.ts'
import type { Solid, Touch } from '../packages/toys/contact.ts'
import { LOOSE } from '../packages/toys/hold.ts'
import { ITEM_ORDER } from '../packages/toys/items.ts'
import { lie, move, standUp, unprop, wayOf } from '../packages/toys/lying.ts'
import type { Lying } from '../packages/toys/lying.ts'
import { stuffOf } from '../packages/toys/stuff.ts'
import { long, sub } from '../packages/toys/world.ts'
import type { Vec3, World } from '../packages/toys/world.ts'

const DT = 1 / 72, floor = createRoomModel(), space: World = { trace: () => null, under: () => 0 }
const tray = (degrees: number, size = 1) => { const a = degrees * Math.PI / 180; return createRoomModel({ planes: [{ id: 'floor', label: 'floor', center: [0, 0, 0], normal: [0, 1, 0], width: 9, height: 9 }, { id: 'tray', label: 'table', center: [0, 1, 0], normal: [Math.sin(a), Math.cos(a), 0], u: [Math.cos(a), -Math.sin(a), 0], width: size, height: size }] }) }
const club = (at: Vec3, up: Vec3 = [1, 0, 0]) => lie('juggling-club', at, [0, 0, 0], 0.058, up)
const beanbag = (at: Vec3, v: Vec3 = [0, 0, 0]) => lie('juggling-ball', at, v, 0.057)
/** Everybody for this long: how the toy box does it. */
function play(seconds: number, loose: Lying[], world: World = floor, more: () => Solid[] = () => [], contacts = new Contacts(), each = () => {}) {
  const touches: Touch[] = []
  for (let t = 0; t < seconds; t += DT) { for (const one of loose) move(one, DT, world); unprop(loose); touches.push(...contacts.step(DT, [...loose.map(one => one.solid), ...more()], world)); each() }
  return touches
}
const energy = (one: Lying) => one.solid.ends.reduce((sum, end) => sum + end.weight * long(end.v) ** 2 / 2, 0)

test('speed is shared out by weight and none is made', () => {
  const heavy = round([0, 0, 0], [2, 0, 0], 0.1, 3, { springs: 1 }), light = round([0.5, 0, 0], [0, 0, 0], 0.1, 0.5, { springs: 1 }), contacts = new Contacts()
  let met = 0
  for (let i = 0; i < 40; i++) { for (const one of [heavy, light]) { const [end] = one.ends; end.at = [end.at[0] + end.v[0] * DT, end.at[1] + end.v[1] * DT, end.at[2] + end.v[2] * DT] } met += contacts.step(DT, [heavy, light], space).length }
  const [a] = heavy.ends, [b] = light.ends
  assert.equal(met, 1)
  assert.ok(Math.abs(3 * a.v[0] + 0.5 * b.v[0] - 6) < 1e-9, 'push in, push out')
  assert.ok(Math.abs(3 * a.v[0] ** 2 + 0.5 * b.v[0] ** 2 - 12) < 1e-9, 'nothing gained')
  assert.ok(b.v[0] > a.v[0] && a.v[0] > 1)
})
test('a superball knocks over a club that stands, and comes off it', () => {
  const pin = club([0, 0.2, 3], [0, 1, 0]), balls = new Balls(2), contacts = new Contacts(), sounds: Touch[] = []
  standUp(pin, 0)
  assert.ok(wayOf(pin)![1] > 0.999 && Math.abs(pin.at[1] - 0.166) < 0.002)
  play(1, [pin], floor, () => [], contacts)
  assert.equal(pin.rest, 1, 'it stands there')
  balls.shoot([0, 0.3, 0], [0, -0.02, 1])
  const shot = balls.list[0]!
  for (let t = 0; t < 2.5; t += DT) { balls.step(DT, floor, []); move(pin, DT, floor); sounds.push(...contacts.step(DT, [pin.solid, ...balls.solids()], floor).filter(one => one.fresh)) }
  assert.equal(sounds.length, 1, 'one touch, one sound')
  assert.deepEqual(new Set([sounds[0]!.a.voice, sounds[0]!.b.voice]), new Set(['rubber', 'wood']))
  assert.ok(Math.abs(wayOf(pin)![1]) < 0.3, 'down: ' + wayOf(pin))
  assert.ok(pin.at[2] > 3.3, 'and away: ' + pin.at)
  assert.ok(shot.v[2] < 0 && shot.bounces >= 1, 'the ball came back')
})
test('the fastest ball never steps over the thinnest club, from anywhere', () => {
  for (const speed of [5, 21, 34]) for (let i = 0; i < 40; i++) {
    const pin = club([0, 1, 0], [0, 1, 0]), contacts = new Contacts(), ball = round([-2 - i * 0.013, 0.9 + i * 0.004, 0.05], [speed, 0, 0], 0.085, 0.06)
    let met = 0
    for (let n = 0; n < 60; n++) { const [end] = ball.ends; end.at = [end.at[0] + end.v[0] * DT, end.at[1], end.at[2] + end.v[2] * DT]; met += contacts.step(DT, [ball, pin.solid], space).length }
    assert.ok(met, speed + ' from ' + i)
  }
})
test('one fired from close by, in a slow frame, still hits what is right in front of the barrel', () => {
  for (const seconds of [DT, 0.05]) for (const far of [0.3, 0.6, 1]) {
    const pin = club([0, 0.2, far], [0, 1, 0]), balls = new Balls(2), cats = new Cats(2), contacts = new Contacts(); standUp(pin, 0)
    balls.shoot([0, 0.25, 0], [0, 0, 1]); let met = 0
    for (let i = 0; i < 4; i++) { balls.step(seconds, floor, []); met += contacts.step(seconds, [pin.solid, ...balls.solids()], floor).length }
    assert.ok(met, 'ball ' + seconds + ' ' + far); standUp(pin, 0); met = 0
    cats.fire([0, 0.25, 0], [0, 0, 1]); for (let i = 0; i < 6; i++) { cats.step(seconds, floor, [], null, 0); met += contacts.step(seconds, [pin.solid, ...cats.solids()], floor).length }
    assert.ok(met, 'cat ' + seconds + ' ' + far)
  }
})
test('a nudge makes a club wobble and a knock makes it fall, and nothing else moves it', () => {
  const at = (push: number) => { const pin = club([0, 0.2, 0], [0, 1, 0]); standUp(pin, 0); pin.rest = pin.rod!.rest = 0; pin.rod!.ends[1].v = [push, 0, 0]; play(4, [pin]); return pin }
  assert.ok(wayOf(at(0.3))![1] > 0.99); assert.ok(Math.abs(wayOf(at(1.4))![1]) < 0.3)
  for (const push of [0.3, 1.4]) assert.equal(at(push).rest, 1)
})
test('a ball rolls off a tilted tray, and a heavy toy lies still on it', () => {
  const ball = beanbag([0, 1.2, 0]), gun = lie('laser', [0, 1.25, 0], [0, 0, 0], LOOSE.radius)
  play(0.6, [ball], tray(8)); assert.ok(ball.at[0] > 0.02 && ball.rest < 1, 'on its way: ' + ball.at)
  play(4, [ball], tray(8)); assert.ok(ball.at[1] < 0.07 && ball.at[0] > 0.5, 'over the edge: ' + ball.at)
  play(4, [gun], tray(8)); assert.ok(gun.rest === 1 && gun.at[1] > 1)
  const flat = beanbag([0, 1.2, 0]); play(4, [flat], tray(0)); assert.ok(flat.rest === 1 && flat.at[1] > 1, 'a level one keeps it')
})
test('a rolled ball goes on for a while and a launcher does not', () => {
  const ball = beanbag([0, 0.06, 0], [2, 0, 0]), gun = lie('superball', [0, 0.14, 1], [2, 0, 0], LOOSE.radius)
  play(12, [ball, gun]); assert.ok(ball.at[0] > 0.9 && ball.at[0] < 3, 'rolled ' + ball.at); assert.ok(gun.at[0] < 0.6)
  assert.deepEqual([ball.rest, gun.rest], [1, 1])
})
test('twelve toys and twenty four balls in a heap: nobody sinks, sticks together or shivers, and then it costs nothing', () => {
  const ids = ITEM_ORDER.filter(id => id !== 'bubble-machine'), loose = Array.from({ length: LOOSE.most }, (_, i) => i % 3 ? i % 3 === 1 ? club([Math.sin(i) * 0.1, 0.5 + i * 0.25, Math.cos(i) * 0.1], [Math.sin(i * 2), 0.3, Math.cos(i * 2)]) : beanbag([0.03 * i, 0.6 + i * 0.25, 0]) : lie(ids[i]!, [0, 0.5 + i * 0.25, 0.02 * i], [0, 0, 0], LOOSE.radius))
  const balls = new Balls(4), contacts = new Contacts(); let most = 0
  for (let i = 0; i < 24; i++) balls.shoot([Math.sin(i) * 2, 1, Math.cos(i) * 2], [-Math.sin(i), 0, -Math.cos(i)])
  play(14, loose, floor, () => { balls.step(DT, floor, []); return balls.solids() }, contacts, () => { for (const one of loose) { most = Math.max(most, energy(one)); for (const end of one.solid.ends) assert.ok(end.at.every(Number.isFinite) && end.at[1] > end.radius - 0.02, one.id + ' ' + end.at) } })
  assert.ok(most < 200, 'most energy ' + most)
  assert.deepEqual(loose.filter(one => one.rest < 1).map(one => one.id + ' ' + one.solid.ends.map(end => long(end.v).toFixed(2))), [])
  for (const a of loose) for (const b of loose) if (a !== b && !a.rod && !b.rod) assert.ok(long(sub(a.at, b.at)) > a.radius + b.radius - 0.02, a.id + ' in ' + b.id)
  contacts.step(DT, loose.map(one => one.solid), floor); assert.equal(contacts.looked, 0)
})
test('what lies on another toy falls when that one is taken away', () => {
  const under = lie('superball', [0, 0.14, 0], [0, 0, 0], LOOSE.radius), over = lie('laser', [0, 0.5, 0], [0, 0, 0], LOOSE.radius), both = [under, over], contacts = new Contacts()
  play(4, both, floor, () => [], contacts)
  assert.ok(over.rest === 1 && over.at[1] > 0.35, 'on top: ' + over.at)
  unprop([over], under); play(3, [over], floor, () => [], contacts)
  assert.ok(over.rest === 1 && over.at[1] < 0.14)
})
test('something held bats a ball away at once, feels it once, and is not moved', () => {
  const ball = beanbag([0, 1, 0]), bat = { ...round([-1, 1, 0], [0, 0, 0], 0.05, 0.24), firm: true, side: 'right' as const }, contacts = new Contacts(), felt: Touch[] = []
  for (let i = 0; i < 40; i++) { const [end] = bat.ends; end.at = [end.at[0] + 5 * DT, 1, 0]; end.v = [5, 0, 0]; const [at] = ball.solid.ends; at.at = [at.at[0] + at.v[0] * DT, 1, 0]; felt.push(...contacts.step(DT, [bat, ball.solid], space).filter(one => one.fresh)); if (felt.length) assert.ok(ball.solid.ends[0].at[0] > end.at[0], 'never behind it') }
  assert.equal(felt.length, 1); assert.ok([felt[0]!.a.side, felt[0]!.b.side].includes('right'))
  assert.ok(ball.solid.ends[0].v[0] > 5); assert.equal(bat.ends[0].v[0], 5)
})
test('whoever is fired from inside something is let out, and nobody is pushed through a wall', () => {
  const contacts = new Contacts(), gun = { ...round([0, 1, 0], [0, 0, 0], 0.13, 1), firm: true }, ball = round([0, 1, 0.05], [0, 0, 21], 0.085, 0.06)
  contacts.step(DT, [gun, ball], space); assert.deepEqual(ball.ends[0].v, [0, 0, 21])
  const room = createRoomModel({ planes: [{ id: 'w', label: 'wall', center: [1, 1, 0], normal: [-1, 0, 0], width: 4, height: 2 }] }), small = beanbag([0.93, 0.06, 0]), big = { ...round([0, 0.06, 0], [0, 0, 0], 0.13, 1), firm: true }
  for (let i = 0; i < 90; i++) { const [end] = big.ends; end.at = [Math.min(0.9, end.at[0] + 4 * DT), 0.06, 0]; move(small, DT, room); new Contacts().step(DT, [big, small.solid], room); assert.ok(small.at[0] <= 0.945, 'through at ' + small.at) }
})
test('a cat on its way home bats a ball along and gets home', () => {
  const cats = new Cats(3), ball = beanbag([0, 0.058, 2]), contacts = new Contacts(), cat = cats.list[0]!
  Object.assign(cat, { does: 'walk', at: [0, 0, 3], out: 1 })
  let home = false
  for (let t = 0; t < 12 && !home; t += DT) { home = cats.step(DT, floor, [], [0, 0.5, -3], 0).some(e => e.kind === 'home'); move(ball, DT, floor); contacts.step(DT, [ball.solid, ...cats.solids()], floor) }
  assert.ok(home); assert.ok(long(sub(ball.at, [0, 0.058, 2])) > 0.3, 'batted to ' + ball.at)
})
test('every item has a weight, and a new one is not forgotten', () => {
  for (const id of [...ITEM_ORDER, 'made up']) { const stuff = stuffOf(id); assert.ok(stuff.weight > 0.05 && stuff.weight < 10 && stuff.springs <= 1, id) }
})
