import test from 'node:test'
import assert from 'node:assert/strict'
import { HAT_KEY, HatDeck, MOST_OUT, SURPRISES, SURPRISE_IDS, isNight } from '../packages/toys/hatSurprises.ts'
import type { SurpriseId } from '../packages/toys/hatSurprises.ts'
import { HOLE, SILK, carry, cascade, freed, gift, homeward, live, radiusOf, taken, trick } from '../packages/toys/hatLives.ts'
import type { Gift, Say, Sense, Thing } from '../packages/toys/hatLives.ts'
import { LOOSE, thrown } from '../packages/toys/hold.ts'
import type { Body } from '../packages/toys/hold.ts'
import { ITEMS, REGISTER, shelfOf } from '../packages/toys/items.ts'
import { HAT_OPENING, MAGIC_TOYS, reachesHat } from '../packages/toys/magicProps.ts'
import { PICTURED, shape, SHAPES } from '../packages/toys/shapes.ts'
import { boxWorld, chances, long, sub } from '../packages/toys/world.ts'
import type { Vec3 } from '../packages/toys/world.ts'
import { Solids } from '../packages/superfamous/solids.ts'

const DT = 1 / 72, WINTER_NOON = new Date(2027, 0, 2, 12), ids = (when: (id: SurpriseId) => boolean) => SURPRISE_IDS.filter(when)
const usual = ids(id => SURPRISES[id].when === 'always'), rare = ids(id => SURPRISES[id].when === 'rare')
const room = boxWorld(new Solids([{ min: [-4, 0, 4], max: [4, 3, 5] }, { min: [-4, 0, -5], max: [4, 3, -4] }, { min: [4, 0, -5], max: [5, 3, 5] }, { min: [-5, 0, -5], max: [-4, 3, 5] }, { min: [-5, 3, -5], max: [5, 4, 5] }, { min: [1.5, 0, 1.5], max: [2.5, 0.75, 2.5] }]))
/** Somebody in a room, and everything out of their hat. */
class Scene {
  things: Thing[] = []; held: { gift: Gift; at: Vec3 }[] = []
  said: { what: Say; at: Vec3; k: number | undefined }[] = []
  deeds: string[] = []; wishes = 0; now = 0
  readonly roll: () => number
  about: Partial<Sense> = {}
  constructor(seed = 1) { this.roll = chances(seed) }
  sense(dt = DT): Sense { return { dt, now: this.now, world: room, eyes: [0, 1.6, 0], way: [0, 0, 1], floor: 0, hands: [], things: this.things, held: this.held, hats: [], friends: [], caught: false, missed: false, chance: this.roll, say: (what, at, k) => this.said.push({ what, at, k }), did: deed => this.deeds.push(deed), wish: () => { this.wishes++ }, ...this.about } }
  out(id: SurpriseId, at: Vec3 = [0, 1.1, 1], v: Vec3 = [0, 0, 0]): Thing & { gift: Gift } { const one = { gift: gift(id, this.roll), body: thrown(at, v) }; this.things.push(one); freed(one.gift, one.body, this.sense()); return one }
  run(seconds: number, each: () => void = () => {}) { for (let t = 0; t < seconds; t += DT) { this.now += DT; for (const { gift, body } of this.things) if (gift) live(gift, body, this.sense()); for (const { gift, at } of this.held) carry(gift, at, this.sense()); each() } return this }
  count(what: Say) { return this.said.filter(one => one.what === what).length }
}

test('the hat holds two dozen, each with a name, a trick and a body of its own, and the hat is one toy', () => {
  assert.equal(SURPRISE_IDS.length, 24); assert.equal(rare.length, 4)
  assert.ok(ids(id => SURPRISES[id].when === 'night').length >= 2); assert.ok(ids(id => typeof SURPRISES[id].when === 'object' && 'after' in (SURPRISES[id].when as object)).length === 2)
  assert.equal(new Set(SURPRISE_IDS.map(id => SURPRISES[id].name)).size, 24)
  for (const id of SURPRISE_IDS) { const { does, name, model, body } = SURPRISES[id]; assert.ok(does.length <= 20 && name.length <= 24, id); assert.equal(!!model, body === 'mesh', id) }
  for (const name of SHAPES().filter(name => name.startsWith('hat-'))) { const mesh = shape(name); assert.ok(mesh.indices.length > 0 && mesh.indices.length / 3 < 3600, name + ' ' + mesh.indices.length / 3); assert.ok(mesh.positions.every(Number.isFinite) && mesh.normals.every(Number.isFinite), name) }
  // The tablet and the count of a hundred know the hat, and not what is in it.
  assert.ok(!shelfOf('toys').includes('hat-surprise') && !shelfOf('toys', true).includes('hat-surprise')); assert.equal(REGISTER['hat-surprise'].sameAs, 'magic-hat')
  assert.ok(MAGIC_TOYS.every(id => shelfOf('toys', true).includes(id) && ITEMS[id].plain && !ITEMS[id].weapon && !ITEMS[id].board && PICTURED[id]?.[0]?.shape === id))
})
test('a hand gets in by the opening, and not across the room or through the crown', () => {
  const [x, y, z] = HAT_OPENING
  assert.ok(reachesHat([x + .03, y + .03, z - .04]))
  for (const at of [[x, y - .09, z], [x + .12, y, z], [x, y + .15, z], [x, NaN, z]] as Vec3[]) assert.ok(!reachesHat(at))
})
test('everything ordinary comes before anything comes twice, and never twice running', () => {
  const deck = new HatDeck(chances(2027), () => WINTER_NOON); deck.rarity = 'never'
  const all = Array.from({ length: 52 }, () => deck.draw()), round = usual.length + 1
  for (let i = 0; i < 4; i++) assert.equal(new Set(all.slice(i * round, (i + 1) * round)).size, round)
  all.slice(1).forEach((id, i) => assert.notEqual(id, all[i]))
  assert.ok(all.every(id => usual.includes(id) || id === 'snowball'))
  // What is out already is not in the hat.
  const out = new Set<SurpriseId>(['rabbit', 'moon', 'duck', 'teeth', 'card']); for (let i = 0; i < 40; i++) assert.ok(!out.has(deck.draw(out)))
})
test('each month and the night have something of their own, and every month has just one', () => {
  for (let month = 0; month < 12; month++) {
    const deck = new HatDeck(chances(month + 1), () => new Date(2027, month, 15, 12)); deck.rarity = 'never'
    const seen = new Set(Array.from({ length: 30 }, () => deck.draw())); assert.equal([...seen].filter(id => !usual.includes(id)).length, 1, 'month ' + month)
  }
  const deck = new HatDeck(chances(3), () => new Date(2027, 0, 2, 23)); deck.rarity = 'never'
  const seen = new Set(Array.from({ length: 40 }, () => deck.draw())); for (const id of ids(id => SURPRISES[id].when === 'night')) assert.ok(seen.has(id), id)
  assert.ok(isNight(new Date(2027, 0, 1, 3)) && !isNight(new Date(2027, 0, 1, 12)))
})
test('rare ones are rare, come all the same, new ones first, and not at all for whoever wants none', () => {
  const deck = new HatDeck(chances(8), () => WINTER_NOON), all = Array.from({ length: 2000 }, () => deck.draw()), came = all.filter(id => rare.includes(id))
  assert.ok(came.length > 120 && came.length < 300, came.length + ' in 2000'); assert.equal(new Set(came.slice(0, 4)).size, 4)
  const lucky = new HatDeck(chances(9), () => WINTER_NOON); lucky.wish(); assert.ok(rare.includes(lucky.draw()))
  const never = new HatDeck(chances(8), () => WINTER_NOON); never.rarity = 'never'; for (let i = 0; i < 400; i++) assert.ok(!rare.includes(never.draw()))
})
test('two wait for something to have happened, come next once it has, and are remembered on this device', () => {
  const kept = new Map<string, string>(), store = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v) } }
  const deck = new HatDeck(chances(5), () => WINTER_NOON, store); deck.rarity = 'never'
  for (let i = 0; i < 60; i++) assert.ok(!['chest', 'robot'].includes(deck.draw()))
  deck.did('rabbit-home'); assert.equal(deck.draw(), 'chest'); deck.did('crowded'); assert.equal(deck.draw(), 'robot')
  const later = new HatDeck(chances(6), () => WINTER_NOON, store); assert.ok(later.seen.has('chest')); assert.ok(Array.from({ length: 30 }, () => later.draw()).includes('chest'))
  for (const bad of ['nonsense', '{"seen":["toString",7],"done":["everything"]}', '[]']) { kept.set(HAT_KEY, bad); const deck = new HatDeck(chances(1), () => WINTER_NOON, store); assert.equal(deck.seen.size, 0); deck.draw() }
})
test('all of them stay, in the room and with numbers that are numbers, for a minute of being thrown about', () => {
  for (const id of SURPRISE_IDS) {
    const scene = new Scene(id.length + 3), one = scene.out(id, [0, 1.3, 0.5], [1.5, 2, 2.5]), other = scene.out('chicken', [0.4, 1, 0.8])
    for (let i = 0; i < 6; i++) {
      scene.run(5, () => { assert.ok(one.body.at.every(Number.isFinite), id); assert.ok(Math.abs(one.body.at[0]) < 4.1 && Math.abs(one.body.at[2]) < 4.1 && one.body.at[1] > -0.1 && one.body.at[1] < 3.05, `${id} at ${one.body.at} ${one.gift.mode}`) })
      // Up into a hand, a trick, and away again.
      taken(one.gift, [0, 1.2, 0.4], scene.sense()); scene.things = scene.things.filter(thing => thing !== one); scene.held = [{ gift: one.gift, at: [0, 1.2, 0.4] }]
      scene.run(1); const v = trick(one.gift, [0, 1.2, 0.4], scene.sense()); scene.run(0.5); scene.held = []
      one.body = thrown([0, 1.2, 0.4], v ?? [scene.roll() * 6 - 3, 2, scene.roll() * 6 - 3]); scene.things.push(one); one.gift.hid = false; freed(one.gift, one.body, scene.sense())
    }
    assert.ok(scene.said.length, id + ' makes some sound'); assert.ok(other.body.at.every(Number.isFinite))
  }
})
test('the rabbit hops about by itself, looks round, and likes a hand that is kept still', () => {
  const scene = new Scene(4), { gift: rabbit, body } = scene.out('rabbit'), been: Vec3[] = []
  scene.run(25, () => been.push([...body.at]))
  assert.ok(scene.count('hop') >= 4); assert.ok(Math.max(...been.map(at => Math.hypot(at[0], at[2] - 1))) > 0.4); assert.ok(been.at(-1)![1] < 0.13)
  scene.about = { hands: [{ at: [body.at[0], body.at[1] + 0.1, body.at[2]], speed: 0.1, empty: true }] }
  const modes = new Set<string>(); scene.run(6, () => { modes.add(rabbit.mode); scene.about.hands = [{ at: [body.at[0], body.at[1] + 0.1, body.at[2]], speed: 0.1, empty: true }] })
  assert.ok(modes.has('petted') && scene.count('hearts') >= 2)
})
test('the moon hangs where it is left, and near it things fall slowly', () => {
  const scene = new Scene(), moon = scene.out('moon', [0, 1.5, 1]), drop = (near: boolean) => { const one = scene.out('chicken', [near ? 0.2 : 3, 1.4, near ? 1 : -3]); let t = 0; while (one.body.rest < 1 && t < 6) { scene.run(DT); t += DT } scene.things = [moon]; return t }
  scene.run(8); assert.ok(long(sub(moon.body.at, [0, 1.5, 1])) < 0.05)
  assert.ok(drop(true) > drop(false) * 1.25)
})
test('flowers go to somebody who is near, and stay with them', () => {
  const scene = new Scene(2), rabbit = scene.out('rabbit', [0, 0.12, 1]); scene.run(0.5)
  const flowers = scene.out('flowers', [0.2, 0.25, 1]); assert.equal(flowers.gift.given, rabbit.gift.key); scene.run(12); assert.ok(long(sub(flowers.body.at, rabbit.body.at)) < 0.3)
  scene.about = { friends: [{ at: [1, 1.6, 2], reach: 0.2 }] }; const more = scene.out('flowers', [1, 1.3, 1.7]); assert.equal(more.gift.given, -1); scene.about = {}; scene.run(2); assert.equal(more.gift.given, null, 'whoever has gone has put them down')
})
test('the last silk is never the last one, until it is', () => {
  const scene = new Scene(), one = gift('silks', scene.roll), at: Vec3 = [0, 1, 0.5], hats = [{ at: [0, 1, 0.5] as Vec3, up: [0, 1, 0] as Vec3 }]
  scene.about = { hats }; scene.held = [{ gift: one, at }]
  scene.run(0.1); const before = one.line.length; scene.run(5, () => { at[0] = Math.min(3.4, at[0] + DT * 0.8) })
  assert.ok(before <= 3 && one.line.length === SILK.most + 1, `${before} then ${one.line.length}`); assert.equal(scene.count('silk-end'), 1)
  scene.run(3); for (let i = 1; i < one.line.length; i++) assert.ok(Math.abs(long(sub(one.line[i]!, one.line[i - 1]!)) - SILK.link) < 0.06); assert.ok(one.line.every(p => p[1] > -0.01))
  for (let i = 0; i < 12; i++) trick(one, at, scene.sense()); assert.ok(scene.count('pfft') >= 1)
})
test('the duck finds its water where it is set down, and the floor if it is dropped', () => {
  const scene = new Scene(), high = scene.out('duck', [0, 1.2, 1]), low = scene.out('duck', [2, 1.2, -1], [0, 3, 0]); scene.run(8)
  assert.ok(Math.abs(high.body.at[1] - 1.2) < 0.01); assert.ok(low.body.at[1] < 0.2); assert.ok(scene.count('ripple') > 4)
})
test('wound-up teeth go for what is near, and run down', () => {
  const scene = new Scene(6), teeth = scene.out('teeth', [0, 0.1, 1]), prey = scene.out('chicken', [0.9, 0.07, 1]); scene.run(9)
  assert.ok(scene.count('chomp') >= 1); assert.ok(teeth.gift.n <= 0); const at = [...teeth.body.at]; scene.run(3); assert.ok(long(sub(teeth.body.at, at as Vec3)) < 0.1); assert.ok(prey.body.at.every(Number.isFinite))
})
test('a cloud follows, and an umbrella under it keeps the floor dry', () => {
  const scene = new Scene(7), cloud = scene.out('cloud', [0, 1.5, 1]); scene.about = { eyes: [2, 1.6, -2], way: [0, 0, 1] }; scene.run(14)
  assert.ok(Math.hypot(cloud.body.at[0] - 2, cloud.body.at[2] + 1.25) < 0.3)
  const shade = scene.out('umbrella', [cloud.body.at[0], 0.9, cloud.body.at[2]]); shade.gift.mode = 'open'; shade.gift.k = 1; shade.body.rest = 1; scene.said = []; scene.run(1); const drops = scene.said.filter(one => one.what === 'drop'); assert.ok(drops.length > 10 && drops.every(one => one.k! > 0.5), 'on the cloth, not the floor')
})
test('nobody is at the end of the lead, and still it goes ahead, and after whatever flies past', () => {
  const scene = new Scene(3), dog = gift('dog', scene.roll), at: Vec3 = [0, 1, 0]; scene.held = [{ gift: dog, at }]; scene.run(6)
  const far = Math.hypot(dog.to![0], dog.to![2]); assert.ok(far > 0.5 && far < 1.3 && dog.to![2] > 0.3); assert.ok(scene.count('paw') > 5)
  scene.held = []; const loose = { gift: dog, body: thrown([0, 1, 0], [0, 0, 0]) }; scene.things = [loose]; const ball = scene.out('chicken', [0, 0.4, 0], [-2.5, 2, -2]); scene.run(3.5); assert.ok(Math.hypot(dog.to![0] - ball.body.at[0], dog.to![2] - ball.body.at[2]) < 0.7)
})
test('the other hat only goes anywhere while nobody is looking', () => {
  const scene = new Scene(5), hat = scene.out('pointed-hat', [0, 0.3, 2]); scene.about = { way: [0, -0.5, 0.85] }; scene.run(2); const at: Vec3 = [...hat.body.at]; scene.run(8); assert.ok(long(sub(hat.body.at, at)) < 0.01)
  scene.about = { way: [0, 0, -1] }; scene.run(6); assert.ok(long(sub(hat.body.at, at)) > 0.3)
})
test('the audience claps for a catch, and slowly for a drop', () => {
  const scene = new Scene(); scene.out('gloves', [0.6, 1.5, 1]); scene.run(1); scene.about = { caught: true }; scene.run(DT); scene.about = {}; scene.run(3); assert.equal(scene.count('clap'), 7)
  scene.about = { missed: true }; scene.run(DT); scene.about = {}; scene.run(4); assert.equal(scene.count('slow-clap'), 3)
})
test('a card thrown hard sticks in the wall, and one let go of takes its time', () => {
  const scene = new Scene(), fast = scene.out('card', [0, 1.5, 0], [0, 0.6, 7]), slow = scene.out('card', [1, 1.5, -1]); let t = 0; while (slow.body.rest < 1 && t < 9) { scene.run(DT); t += DT }
  assert.equal(fast.gift.mode, 'stuck'); assert.ok(fast.body.at[2] > 3.9); assert.ok(t > 1.6)
})
test('a bear drops everything at the eighth ball, and bows', () => {
  const scene = new Scene(), bear = gift('bear', scene.roll); scene.held = [{ gift: bear, at: [0, 1, 0.5] }]; scene.run(0.1); for (let i = 0; i < 5; i++) trick(bear, [0, 1, 0.5], scene.sense()); assert.equal(bear.mode, 'bow'); scene.run(2); assert.equal(bear.n, 3)
  for (let many = 3; many <= 7; many++) for (let t = 0; t < 5; t += 0.02) { const all = Array.from({ length: many }, (_, i) => cascade(many, i, t)); assert.ok(all.every(({ x, y }) => Math.abs(x) < 0.13 && y > -0.03 && y < 0.06 * many)) }
})
test('what goes down the hole comes out of a hat, or else back up', () => {
  const scene = new Scene(9), hole = scene.out('hole', [0, 0.3, 1]); scene.run(2); assert.equal(hole.gift.k, 1)
  const toy: Body = thrown([0, 0.9, 1], [0, 0, 0]); scene.things.push({ body: toy, gift: null }); const fall = () => { toy.v[1] -= 9 * DT; toy.at = [toy.at[0] + toy.v[0] * DT, toy.at[1] + toy.v[1] * DT, toy.at[2] + toy.v[2] * DT] }
  for (let i = 0; i < 60 && toy.v[1] <= 0; i++) scene.run(DT, fall); assert.ok(toy.v[1] > 3 && Math.hypot(toy.at[0], toy.at[2] - 1) < HOLE)
  const duck = scene.out('chicken', [0, 0.5, 1]); scene.about = { hats: [{ at: [2, 1, -2], up: [0, 1, 0] }] }; scene.run(0.5); assert.ok(Math.hypot(duck.body.at[0] - 2, duck.body.at[2] + 2) < 1)
})
test('a star thrown up comes down to whoever waits, and caught it is worth a wish', () => {
  const scene = new Scene(), star = scene.out('star', [0, 1.4, 0.5], [0, 3, 0]); let top = 0; scene.run(4, () => { top = Math.max(top, star.body.at[1]) })
  assert.ok(top > 2); assert.ok(long(sub(star.body.at, [0, 1.25, 0.55])) < 0.4); assert.ok(scene.count('trail') > 5)
  const again = scene.out('star', [0, 1.4, 0.5], [0, 3, 0]); while (again.gift.mode !== 'fall') scene.run(DT); taken(again.gift, [0, 1.2, 0.5], scene.sense()); assert.equal(scene.wishes, 1)
  const calm = scene.out('star', [0, 1.2, 0.5]); scene.run(1); taken(calm.gift, [0, 1.2, 0.5], scene.sense()); assert.equal(scene.wishes, 1)
})
test('a snowball grows as it rolls and starts small again when it hits something', () => {
  const scene = new Scene(), ball = scene.out('snowball', [0, 0.2, -3], [0, 0, 2.2]); scene.run(2); const big = radiusOf(ball.gift); assert.ok(big > 0.09, 'grown to ' + big); assert.ok(ball.body.at[1] > big - 0.02)
  const hard = scene.out('snowball', [0, 1, 0], [0, 0, 8]); hard.gift.k = 3; scene.run(1); assert.ok(scene.count('burst') >= 1 && hard.gift.k < 2)
})
test('a beach ball takes its time, and a hand sends it on', () => {
  const scene = new Scene(), ball = scene.out('beachball', [0, 1.2, 1]); scene.run(0.6); scene.about = { hands: [{ at: [ball.body.at[0], ball.body.at[1] - 0.2, ball.body.at[2] - 0.1], speed: 2, empty: true }] }; scene.run(DT * 2); scene.about = {}; assert.ok(ball.body.v[1] > 1)
})
test('an umbrella somebody lets go of comes down in its own time', () => {
  const time = (open: boolean) => { const scene = new Scene(), one = scene.out('umbrella', [0, 1.6, 1]); if (open) trick(one.gift, one.body.at, scene.sense()); let t = 0; while (one.body.rest < 1 && t < 20) { scene.run(DT); t += DT } return t }
  assert.ok(time(true) > 2.5 && time(false) < 1.8)
})
test('the pumpkin eats what is put before it, and gives it back', () => {
  const scene = new Scene(3), pumpkin = scene.out('pumpkin', [0, 0.13, 1.5]), chicken = scene.out('chicken', [0.3, 0.07, 1.3]); let gone = false; scene.run(8, () => { gone ||= !!chicken.gift.hid })
  assert.ok(gone && !chicken.gift.hid && scene.count('munch') >= 3 && scene.count('burp') === 1); assert.ok(long(sub(chicken.body.at, pumpkin.body.at)) > 0.2)
})
test('fireflies settle about a hand that keeps still, and leave one that does not', () => {
  const scene = new Scene(8), flies = scene.out('fireflies', [0, 1.2, 1]), hand = { at: [0.6, 1.1, 0.5] as Vec3, speed: 0.02, empty: true }; scene.about = { hands: [hand] }; scene.run(7); assert.ok(long(sub(flies.body.at, hand.at)) < 0.2 && flies.gift.k < 0.15)
  hand.speed = 2; scene.run(4); assert.ok(flies.gift.k > 0.3)
})
test('the owl has its eyes on you wherever you go, and answers', () => {
  const scene = new Scene(2), owl = scene.out('owl', [0, 0.2, 0]); scene.run(1); for (let a = 0; a < 15; a += 0.1) { scene.about = { eyes: [Math.sin(a) * 2, 1.6, Math.cos(a) * 2] }; scene.run(0.1) } assert.ok(Math.abs(owl.gift.look) > Math.PI * 2, 'all the way round')
  scene.said = []; trick(owl.gift, owl.body.at, scene.sense()); scene.run(1.5); assert.deepEqual(scene.said.filter(one => one.what === 'hoo').map(one => one.k), [0, 2])
})
test('whoever is in the chest knocks back once more than you did', () => {
  const scene = new Scene(), chest = gift('chest', scene.roll); scene.held = [{ gift: chest, at: [0, 1, 0.5] }]; for (let i = 0; i < 3; i++) { trick(chest, [0, 1, 0.5], scene.sense()); scene.run(0.2) } scene.run(3); assert.equal(scene.count('answer'), 4); scene.run(5); assert.equal(scene.count('answer'), 4)
})
test('the robot puts what lies about in a row, is pleased, and leaves it there', () => {
  const scene = new Scene(11), robot = scene.out('robot', [0, 0.2, 1]), mess = [scene.out('chicken', [1, 0.07, 1.5]), scene.out('flowers', [-1, 0.1, 0.5]), scene.out('chest', [0.5, 0.1, -1])]; scene.run(45)
  assert.ok(scene.count('proud') >= 1); const [a, b, c] = mess.map(one => one.body.at) as [Vec3, Vec3, Vec3], way = Math.atan2(c[0] - a[0], c[2] - a[2]), bend = Math.atan2(b[0] - a[0], b[2] - a[2]); assert.ok(Math.abs(Math.sin(way - bend)) < 0.05, 'a straight row'); assert.ok(Math.abs(Math.hypot(c[0] - a[0], c[2] - a[2]) - 0.72) < 0.02); assert.equal(robot.gift.prey, null)
})
test('the whale goes round whoever is there and keeps off the walls', () => {
  const scene = new Scene(), whale = scene.out('whale', [0, 1.4, 1]), went = new Set<number>(); scene.run(40, () => went.add(Math.floor(Math.atan2(whale.body.at[0], whale.body.at[2]) * 4 / Math.PI))); assert.ok(went.size >= 7, 'all the way round: ' + went.size)
})
test('thrown back into a hat it is put away, but not on its way out of it', () => {
  const hats = [{ at: [0, 0.3, 2] as Vec3, up: [0, 1, 0] as Vec3 }], one = gift('chicken'), body = thrown([0, 0.35, 2], [0.5, -2, 0])
  assert.equal(homeward(one, body, { hats }), null, 'it has only just come out'); one.age = 3; assert.ok(homeward(one, body, { hats })); body.v = [0, 3, 0]; assert.equal(homeward(one, body, { hats }), null); body.v = [0, -2, 0]; body.at = [0.4, 0.3, 2]; assert.equal(homeward(one, body, { hats }), null)
  assert.ok(MOST_OUT < LOOSE.most)
})
