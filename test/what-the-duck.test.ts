import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BATH, BIG_ONE, FAR_DUCK, NEAR_DUCK, bath, side, sticks, tub, water } from '../apps/client/src/huntBath.ts'
import { SKINS, skinAt } from '../apps/client/src/huntSkins.ts'
import { problems, sweep } from '../packages/finders-keepers/check.ts'
import { checkRoom, describe, wanted } from '../packages/finders-keepers/contract.ts'
import type { Vec3 } from '../packages/finders-keepers/contract.ts'
import { Loose } from '../packages/finders-keepers/loose.ts'
import { populate } from '../packages/finders-keepers/place.ts'
import type { Population, Thing } from '../packages/finders-keepers/place.ts'
import { DUCKS } from '../packages/finders-keepers/rooms/ducks.ts'
import { build, reach, triangles } from '../packages/finders-keepers/shape.ts'
import { playSpace, reachable, SIZES } from '../packages/finders-keepers/space.ts'
import { STRAIGHT } from '../packages/finders-keepers/turn.ts'
import { briefing } from '../packages/finders-keepers/words.ts'

const SPACES = [
  ...SIZES.flatMap(size => [1.0, 1.35, 1.6, 1.85].map(eye => playSpace({ stance: 'walk', size, eye }))), playSpace({ stance: 'walk', size: 2, crouch: false }),
  playSpace({ stance: 'stand', eye: 1.0 }), playSpace({ stance: 'stand' }), playSpace({ stance: 'stand', eye: 1.9 }), playSpace({ stance: 'sit' }), playSpace({ stance: 'sit', eye: 0.95 }),
]
const job = (id: string) => DUCKS.challenges.find(c => c.id === id)!, duck = DUCKS.items.find(i => i.id === 'duck')!, real = DUCKS.items.find(i => i.alive)!
const looks = (pop: Population, t: Thing) => ({ item: pop.room.items.find(i => i.id === t.item)!, tint: pop.room.items.find(i => i.id === t.item)!.tints?.[t.tint]?.name })

test('the ducks keep the rules of a location', () => {
  assert.deepEqual(checkRoom(DUCKS), [])
  const eleven = job('eleven')
  assert.ok(checkRoom({ ...DUCKS, challenges: [{ ...eleven, asks: { ...eleven.asks!, by: [['tint', 'smell']] } }] }).length, 'nobody can be asked for a trait that no duck has')
  assert.ok(checkRoom({ ...DUCKS, challenges: [{ ...eleven, only: { coat: ['tartan'] } }] }).length)
})
for (const challenge of DUCKS.challenges) test(`${challenge.id}: everything asked for can be found, on every floor and at every height`, () => {
  for (const space of SPACES) assert.deepEqual(sweep(DUCKS, challenge, space, 1, 12), [], JSON.stringify(space))
})
test('one seed is one bath, and another is another', () => {
  const [a, b, c] = [7, 7, 8].map(seed => populate(DUCKS, job('monocle'), playSpace(), seed)) as [Population, Population, Population]
  assert.deepEqual(a.things, b.things); assert.deepEqual(a.orders, b.orders); assert.notDeepEqual(a.things, c.things)
})
test('every duck asked for answers one line of the manifest, and no other duck answers any', () => {
  for (const challenge of DUCKS.challenges) for (let seed = 1; seed <= 12; seed++) {
    const pop = populate(DUCKS, challenge, playSpace(), seed)
    for (const t of pop.things) { const { item, tint } = looks(pop, t); assert.equal(pop.wants.filter(w => wanted(item, w, tint, t.traits)).length, t.wanted ? 1 : 0, challenge.id + ' ' + seed) }
    assert.equal(new Set(pop.orders.map(o => o.name)).size, pop.orders.length, 'two lines that say the same')
    assert.equal(pop.orders.reduce((n, o) => n + o.count, 0), pop.things.filter(t => t.wanted).length)
  }
})
test('among the eleven are ducks that are nearly right, which is the joke', () => {
  const pop = populate(DUCKS, job('eleven'), playSpace(), 3), blue = pop.things.filter(t => !t.wanted && looks(pop, t).tint === 'blue')
  assert.ok(blue.length > 25, String(blue.length))
  assert.equal(populate(DUCKS, job('actual-duck'), playSpace(), 5).things.filter(t => t.item === real.id).length, 1)
  assert.ok(populate(DUCKS, job('unlicensed'), playSpace(), 5).things.every(t => t.wanted === (looks(pop, t).tint === 'blue')))
})
test('a memo says what is really asked for', () => {
  for (const challenge of DUCKS.challenges) for (let seed = 1; seed < 40; seed++) {
    const { text, order } = briefing(populate(DUCKS, challenge, playSpace(), seed))
    assert.ok(!/[{}]|undefined/.test(text + order), text); assert.match(text, /^[A-Z]/)
  }
  // What a duck wears is said after it, everything else before.
  const said = describe(duck, { item: 'duck', tint: 'blue', traits: { face: 'furious', wears: 'top-hat' } }).toLowerCase().split(' '), at = (word: string) => said.findIndex(w => w.includes(word))
  assert.ok(at('furious') < at('blue') && at('blue') < at('duck') && at('duck') < at('hat'))
})
const settle = (loose: Loose) => { const events = []; for (let i = 0; i < 1500 && loose.flying.length; i++) events.push(...loose.step(1 / 72)); return events }
test('a duck thrown in the bath is gone, unless somebody asked for it', () => {
  for (const space of SPACES) {
    const pop = populate(DUCKS, job('eleven'), space, 4)
    for (const [i, thing] of [...pop.things.filter(t => !t.wanted).slice(0, 8), ...pop.things.filter(t => t.wanted)].entries()) {
      const loose = new Loose(pop); loose.overboard(thing, [0.1, space.eye * 0.7, 0], STRAIGHT, (i * 0.618) % 1)
      const events = settle(loose), splash = events.find(e => e.kind === 'splash')
      assert.ok(splash?.kind === 'splash' && splash.gone === !thing.wanted, `${space.stance} ${space.size}`)
      assert.ok(Math.hypot(splash.at[0], splash.at[2]) > (space.stance === 'walk' ? space.size / 2 : 1.5), 'it went in beside somebody\'s feet')
      if (thing.wanted) { assert.equal(events.at(-1)!.kind, 'settled'); assert.ok(reachable(space, thing.at) || space.stance !== 'walk' || !space.crouch, `${space.stance} ${space.size}: ${thing.at}`) }
    }
  }
})
test('one duck is cheap, and the largest job is within what a headset can be expected to draw', () => {
  const top = triangles(build(duck.model as never)), under = triangles(build(duck.coarse!)), worn = duck.traits!.find(t => t.id === 'wears')!.options.map(o => o.model ? triangles(build(o.model)) : 0)
  assert.ok(top < 560 && under < 130 && Math.max(...worn) < 340, [top, under, ...worn].join())
  assert.ok(reach(build(duck.model as never)) <= Math.hypot(duck.long, duck.round) * 1.35); assert.ok(triangles(build(real.model as never)) < 2_400)
  const scenery = [build(bath()), build(sticks()), tub(), water(), build(BIG_ONE)].reduce((n, g) => n + triangles(g), 0) + 64 * triangles(build(NEAR_DUCK)) + 150 * triangles(build(FAR_DUCK))
  assert.ok(scenery < 90_000, String(scenery))
  let most = 0
  for (let seed = 1; seed < 9; seed++) most = Math.max(most, populate(DUCKS, job('monocle'), playSpace(), seed).things.reduce((n, t) => n + (t.item === 'duck' ? top + worn[t.traits[2]!]! : 0), 0))
  // Every last one on top, which never happens.
  assert.ok(most + scenery < 400_000, String(most + scenery))
})
test('what is painted on a duck is on its own cell of the sheet', () => {
  const cells = duck.traits!.flatMap(t => t.options.flatMap(o => o.cell ?? []))
  assert.equal(new Set(cells).size, cells.length); assert.ok(cells.every(c => c >= 0 && c < SKINS.across ** 2))
  for (const part of ['coat', 'face'] as const) { const { at, size } = duck.skin![part]; for (const k of [-0.9, 0, 0.9]) { const on = skinAt(duck, part, [at[0] + size[0] / 2 * k * 0.6, at[1], at[2] + size[2] * 0.4] as Vec3); assert.ok(on && on.every(v => v >= 0 && v <= 1), part) } }
  assert.equal(skinAt(duck, 'face', [duck.skin!.face.at[0], duck.skin!.face.at[1], duck.skin!.face.at[2] - 0.04]), null, 'nobody has a face on the back of the head')
})
test('the bath stands clear of the largest floor, and is as big as it says', () => {
  const corner = Math.hypot(1.5, 1.5)
  for (const shape of [...bath(), ...sticks()]) {
    const [x, y, z] = shape.at, wide = Math.max(shape.size[0], shape.size[2]) / 2
    // The sponge, and the foam that lies lower than it.
    if (y + shape.size[1] / 2 < 0.32 || Math.hypot(x, z) > 6) continue
    assert.ok(Math.hypot(x, z) - Math.min(wide, 0.5) > corner + 0.3, `${shape.form} at ${shape.at}`)
  }
  for (let b = 0; b < 360; b += 15) assert.ok(side(b) >= BATH.wide - 1e-9 && side(b) <= BATH.long + 1e-9)
  assert.ok(problems(populate(DUCKS, job('unlicensed'), playSpace(), 1)).length === 0)
})
