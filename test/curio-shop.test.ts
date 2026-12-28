import assert from 'node:assert/strict'
import { test } from 'node:test'
import { LID, SHOP, SHOP_NOTICES, TALL_CLOCK, curtain, drawer, lid, shelving, shop } from '../apps/client/src/huntShop.ts'
import { SKINS, skinAt } from '../apps/client/src/huntSkins.ts'
import { problems, sweep } from '../packages/finders-keepers/check.ts'
import { checkRoom, describe, riddle } from '../packages/finders-keepers/contract.ts'
import type { Shape, Vec3 } from '../packages/finders-keepers/contract.ts'
import { Loose, lob } from '../packages/finders-keepers/loose.ts'
import { populate } from '../packages/finders-keepers/place.ts'
import type { Population, Thing } from '../packages/finders-keepers/place.ts'
import { RACK, handleOf, inBay, ofBay } from '../packages/finders-keepers/rack.ts'
import { CURIOS } from '../packages/finders-keepers/rooms/curios.ts'
import { build, reach, triangles } from '../packages/finders-keepers/shape.ts'
import { Shift } from '../packages/finders-keepers/shift.ts'
import { SIZES, clearHalf, playSpace, reachable } from '../packages/finders-keepers/space.ts'
import type { Turn } from '../packages/finders-keepers/turn.ts'
import { briefing } from '../packages/finders-keepers/words.ts'

const SPACES = [
  ...SIZES.flatMap(size => [1.0, 1.35, 1.6, 1.85].map(eye => playSpace({ stance: 'walk', size, eye }))), playSpace({ stance: 'walk', size: 2, crouch: false }),
  playSpace({ stance: 'stand', eye: 1.0 }), playSpace({ stance: 'stand' }), playSpace({ stance: 'stand', eye: 1.9 }), playSpace({ stance: 'sit' }), playSpace({ stance: 'sit', eye: 0.95 }),
]
const STRAIGHT: Turn = [0, 0, 0, 1], job = (id: string) => CURIOS.challenges.find(c => c.id === id)!, items = new Map(CURIOS.items.map(item => [item.id, item]))
/** Whether a thing is what a line of the manifest asks for. */
const answers = (pop: Population, thing: Thing, line: number) => { const want = pop.wants[line]!, item = items.get(thing.item)!; return (!want.item || want.item === thing.item) && (!want.tag || item.tags.includes(want.tag)) && (!want.tint || item.tints![thing.tint]!.name === want.tint) && Object.entries(want.traits ?? {}).every(([id, value]) => { const i = item.traits!.findIndex(t => t.id === id); return item.traits![i]!.options[thing.traits[i]!]!.id === value }) }

test('the curio shop keeps the rules of a location', () => {
  assert.deepEqual(checkRoom(CURIOS), [])
  // Its flat furniture comes from a shop that does not exist.
  assert.ok(!/ikea/i.test(JSON.stringify(CURIOS)))
})
for (const challenge of CURIOS.challenges) test(`${challenge.id}: everything asked for can be found, on every floor and at every height`, () => {
  for (const space of SPACES) assert.deepEqual(sweep(CURIOS, challenge, space, 1, 30), [], JSON.stringify(space))
})
test('one seed is one shop, down to the curtains and the books, and another is another', () => {
  const [a, b, c] = [7, 7, 8].map(seed => populate(CURIOS, job('itemized'), playSpace(), seed)) as [Population, Population, Population], facts = (p: Population) => [p.things, p.nooks, p.books, p.orders]
  assert.deepEqual(facts(a), facts(b)); assert.notDeepEqual(facts(a), facts(c))
})
test('whatever is asked for answers one line, and nothing else in the shop answers any', () => {
  for (const challenge of CURIOS.challenges) for (let seed = 1; seed < 30; seed++) {
    const pop = populate(CURIOS, challenge, playSpace(), seed), wanted = pop.things.filter(t => t.wanted)
    assert.ok(wanted.length >= challenge.targets[0] && wanted.length <= challenge.targets[1])
    for (const thing of pop.things) { const fits = pop.wants.flatMap((_, i) => answers(pop, thing, i) ? [i] : []); assert.equal(fits.length, thing.wanted ? 1 : 0, `${challenge.id} ${seed}: ${thing.item}`) }
    const away = wanted.filter(t => t.nook >= 0).length, [least, most] = challenge.tucked!; assert.ok(away >= least && away <= most, `${challenge.id} ${seed}: ${away} put away`)
    assert.ok(briefing(pop).text && !/\{|undefined/.test(briefing(pop).text))
  }
})
test('a riddle is one, can be answered, and never says its own answer', () => {
  for (const [id, many] of [['stock-take', 0], ['itemized', 1], ['last-will', 4]] as const) for (let seed = 1; seed < 40; seed++) {
    const { orders } = populate(CURIOS, job(id), playSpace(), seed), clues = orders.flatMap(o => o.clue ?? [])
    assert.equal(clues.length, many); assert.equal(new Set(clues).size, many)
    for (const o of orders) if (o.clue) for (const word of [items.get(o.item)!.name.toLowerCase(), o.tint]) assert.ok(!word || !new RegExp('\\b' + word + '\\b', 'i').test(o.clue), `${o.clue} says ${word}`)
  }
  const lump = populate(CURIOS, job('suspiciously-normal'), playSpace(), 3).orders; assert.equal(lump.length, 1); assert.ok(lump[0]!.clue && lump[0]!.count >= 5)
  // No two things a riddle can be about are hinted at in the same words.
  for (const item of CURIOS.items) {
    const said = [...(item.tints ?? []).map(t => t.clue), ...(item.traits ?? []).flatMap(t => t.options.map(o => o.clue))].filter(c => c !== undefined)
    assert.equal(new Set(said).size, said.length, item.id)
    for (const trait of item.traits ?? []) for (const option of trait.options) if (option.clue) { const want = { item: item.id, traits: { [trait.id]: option.id } }; assert.ok(riddle(item, want).startsWith(item.clue!)); for (const word of option.name.split(/[ -]/).filter(w => w.length > 5)) assert.ok(!option.clue.toLowerCase().includes(word), `${describe(item, want)}: ${option.clue}`) }
  }
})
test('what is behind something is out of reach until that is opened, and one drawer of a chest shuts the other', () => {
  const pop = populate(CURIOS, job('last-will'), playSpace(), 5), shift = new Shift(pop), forms = new Set(pop.nooks.map(n => n.form)); assert.deepEqual([...forms].sort(), ['curtain', 'drawer', 'lid'])
  for (const nook of pop.nooks) {
    const inside = pop.things.filter(t => t.nook === nook.id)
    for (const thing of inside) assert.ok(!shift.free(thing) && !shift.take(1, thing.id, 'point'))
    assert.ok(shift.pull(1, nook.id)); assert.ok(shift.open.has(nook.id)); for (const thing of inside) assert.ok(shift.free(thing))
  }
  for (const nook of pop.nooks) if (nook.form === 'drawer') assert.equal(pop.nooks.filter(n => n.form === 'drawer' && n.zone === nook.zone && n.bay === nook.bay && shift.open.has(n.id)).length, 1)
  const nook = pop.nooks.find(n => shift.open.has(n.id) && pop.things.some(t => t.nook === n.id))!, thing = pop.things.find(t => t.nook === nook.id)!
  assert.ok(shift.take(1, thing.id, 'reach')); assert.ok(shift.pull(2, nook.id)); assert.ok(!shift.open.has(nook.id)); assert.equal(shift.held.get(thing.id), 1, 'what is in a hand stays there')
  assert.ok(shift.drain().some(h => h.kind === 'pulled' && !h.on && h.nook === nook.id)); assert.ok(!shift.pull(1, 999))
  shift.hold(true); assert.ok(!shift.pull(1, nook.id), 'nothing opens while the clock is held')
  // Somebody who comes in later finds it as it stands.
  shift.hold(false); const other = new Shift(populate(CURIOS, job('last-will'), playSpace(), 5), { mirror: true }); other.become(JSON.parse(JSON.stringify(shift.state()))); assert.deepEqual([...other.open].sort(), [...shift.open].sort())
})
const settle = (loose: Loose) => { const events = []; for (let i = 0; i < 1800 && loose.flying.length; i++) events.push(...loose.step(1 / 72)); return events }
test('no curtain, once drawn, hides from the middle of the floor what was behind it', () => {
  for (const space of SPACES.filter(s => s.eye >= 1.15)) for (let seed = 1; seed < 12; seed++) {
    const pop = populate(CURIOS, job('suspiciously-normal'), space, seed), eyes: Vec3 = [0, space.eye, 0]
    for (const thing of pop.things) {
      const nook = pop.nooks[thing.home?.nook ?? -1]; if (nook?.form !== 'curtain') continue
      const from = ofBay(nook, eyes), to = ofBay(nook, thing.at), k = from[2] / (from[2] - to[2]), across = from[0] + (to[0] - from[0]) * k
      assert.ok(Math.abs(across - ofBay(nook, handleOf(nook, true))[0]) > nook.width / 2 * RACK.gathered, `seed ${seed}: ${thing.item} ${thing.id}`)
    }
  }
})
test('put down, it goes back to its own place; and thrown, it comes down where it can be had again', () => {
  for (const space of SPACES) {
    const pop = populate(CURIOS, job('committee'), space, 4), loose = new Loose(pop), thing = pop.things.find(t => t.nook < 0)!, { at } = thing.home!, own: Vec3 = [...at], hand: Vec3 = [0.1, space.eye * 0.75, 0.1]
    thing.at = hand; assert.ok(loose.home(thing, hand, STRAIGHT)); assert.equal(settle(loose).at(-1)!.kind, 'settled'); assert.deepEqual(thing.at, own)
    for (let i = 0; i < 24; i++) {
      // At the shelves, over them and between them, from soft to silly.
      const one = pop.things.filter(t => t.nook < 0)[i * 3]!, a = i * 0.83, hard = 0.6 + (i % 6) * 1.1; one.at = [...hand]; one.nook = -1
      loose.let(one, hand, STRAIGHT, [Math.sin(a) * hard, 0.4 + (i % 4) * 0.8, Math.cos(a) * hard], [3, 1, 2], 0); settle(loose)
      assert.equal(loose.flying.length, 0, `${space.stance} ${space.size}: still up after 25 seconds`)
      if (space.stance === 'walk' && space.crouch) assert.ok(reachable(space, one.at), `${space.stance} ${space.size} ${space.eye}: ${one.at.map(n => n.toFixed(2))}`)
    }
  }
  // And something that was in a drawer has no place to go back to by itself.
  const pop = populate(CURIOS, job('committee'), playSpace(), 4), inside = pop.things.find(t => t.home!.nook >= 0)!; assert.equal(new Loose(pop).home(inside, [0, 1.2, 0], STRAIGHT), null)
  assert.ok(lob([0, 1, 0], [0, 1, 0.7], 0.5)[1] > 0)
})
test('a bay counts across, up and out from its own foot, both ways', () => {
  const { racks, nooks } = populate(CURIOS, job('itemized'), playSpace({ size: 2.5 }), 2)
  for (const rack of racks) for (const bay of rack.bays) for (const p of [[0.1, 0.5, 0.2], [-0.2, 1.1, -0.3]] as Vec3[]) ofBay(bay, inBay(bay, ...p)).forEach((v, i) => assert.ok(Math.abs(v - p[i]!) < 1e-9))
  for (const nook of nooks) { const [shut, open] = [handleOf(nook, false), handleOf(nook, true)]; if (nook.form === 'drawer') assert.ok(Math.abs(Math.hypot(shut[0] - open[0], shut[2] - open[2]) - RACK.slide) < 1e-9) }
})
test('every curio is cheap, and the fullest shop is within what a headset can be expected to draw', () => {
  const solid = (shapes: readonly Shape[]) => triangles(build(shapes)), cost = new Map(CURIOS.items.map(item => [item.id, solid(item.model as Shape[])]))
  for (const item of CURIOS.items) {
    const worn = (item.traits ?? []).map(t => Math.max(0, ...t.options.map(o => o.model ? solid(o.model) : 0))); assert.ok(cost.get(item.id)! + worn.reduce((a, b) => a + b, 0) < 1_900, `${item.id}: ${cost.get(item.id)} and ${worn}`)
    assert.ok(reach(build(item.model as Shape[])) <= Math.hypot(item.long, item.round) * 1.35, item.id)
  }
  let most = 0, shelves = 0
  for (let seed = 1; seed < 12; seed++) for (const size of SIZES) {
    const pop = populate(CURIOS, job('itemized'), playSpace({ size }), seed)
    most = Math.max(most, pop.things.reduce((n, t) => { const item = items.get(t.item)!; return n + cost.get(t.item)! + (item.traits ?? []).reduce((m, trait, i) => { const { model } = trait.options[t.traits[i]!]!; return m + (model ? solid(model) : 0) }, 0) }, 0))
    shelves = Math.max(shelves, pop.racks.reduce((n, rack) => n + solid(shelving(rack, pop.books.filter(b => rack.places.includes(b)))), 0) + pop.nooks.reduce((n, nook) => n + solid(nook.form === 'drawer' ? drawer(nook) : nook.form === 'lid' ? lid(nook) : curtain(nook)), 0))
  }
  const scenery = solid(shop()) + solid(TALL_CLOCK); assert.ok(scenery < 30_000, String(scenery)); assert.ok(shelves < 34_000, String(shelves))
  // With every drawer open at once, which its neighbours do not allow.
  if (process.env.SHOW) console.log({ most, shelves, scenery })
  assert.ok(most + shelves + scenery < 260_000, `${most} + ${shelves} + ${scenery}`)
})
test('cats and dolls have their faces on the front, each its own', () => {
  for (const item of CURIOS.items) {
    const cells = (item.traits ?? []).flatMap(t => t.options.flatMap(o => o.cell ?? [])); assert.equal(new Set(cells).size, cells.length); assert.equal(cells.length > 0, !!item.skin); assert.equal(!!item.sheet, !!item.skin)
    if (!item.skin) continue
    assert.ok(cells.every(c => c >= 0 && c < SKINS.across ** 2))
    for (const part of ['coat', 'face'] as const) { const { at, size } = item.skin[part]; assert.deepEqual(skinAt(item, part, [at[0], at[1], at[2] + size[2] / 2]), [0.5, 0.5]); assert.equal(skinAt(item, part, [at[0], at[1], at[2] - size[2] / 2]), null, 'nobody has one on the back') }
  }
})
test('the shop stands clear of the largest floor and of every shelf round it', () => {
  const half = 1.5, deepest = Math.max(...SIZES.map(size => clearHalf(playSpace({ size })) + RACK.face + RACK.deep)); assert.ok(deepest < 1.75)
  for (const shape of shop()) {
    const [x, y, z] = shape.at, low = y - shape.size[1] / 2, r = Math.max(shape.size[0], shape.size[2]) / 2
    if (y + shape.size[1] / 2 < 0.02 || low > 2.15) continue
    // Long panels lie along a wall: what counts is how near that wall is.
    const near = Math.max(Math.abs(x), Math.abs(z)) - Math.min(r, 0.3); assert.ok(near > half + 0.1 && Math.hypot(x, z) - Math.min(r, 0.3) > 1.75, `${shape.form} at ${shape.at}`)
    assert.ok(Math.abs(x) < SHOP.wide + 0.1 && Math.abs(z) < SHOP.long + 0.1, 'it stands in the street')
  }
  for (const b of SHOP_NOTICES) { const a = Math.abs(((b + 180) % 360 + 360) % 360 - 180); assert.ok(a > 55 && a < 160 && Math.abs(a - 92) > 20, `${b}: behind something`) }
  assert.ok(LID.round < RACK.deep && LID.turn > LID.to, 'an open lid is out of the way')
  assert.deepEqual(problems(populate(CURIOS, job('stock-take'), playSpace(), 1)), [])
})
