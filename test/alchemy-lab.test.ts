import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { Cauldron, BREWING, SHOWING } from '../packages/alchemy-lab/brew.ts'
import { BREAKS, Globes, MOST } from '../packages/alchemy-lab/globes.ts'
import type { Hand, News } from '../packages/alchemy-lab/globes.ts'
import { DEVICE, KEPT, Keeper } from '../packages/alchemy-lab/keep.ts'
import type { Account } from '../packages/alchemy-lab/keep.ts'
import { Laboratory, PAGE, inView } from '../packages/alchemy-lab/lab.ts'
import { Grimoire, PER_LEAF, answerWords, keyAt, roomWords, setOut } from '../packages/alchemy-lab/pages.ts'
import { BENCH, BOOK, CAULDRON, LAB, PLAN, SHELVES, STATION, alcoveAt, alcoveSide, alcoveStand, along, nearestSide, walkable } from '../packages/alchemy-lab/plan.ts'
import type { Vec3 } from '../packages/alchemy-lab/plan.ts'
import { ELEMENTS } from '../packages/alchemy-lab/rules/catalog/index.ts'
import { elementOf, mix } from '../packages/alchemy-lab/rules/engine.ts'
import { freshProgress, mergeProgress, recordMix } from '../packages/alchemy-lab/rules/progress.ts'
import type { LabProgress } from '../packages/alchemy-lab/rules/progress.ts'
import { FIGURES, SECRETS, secretProblems, secretsFound } from '../packages/alchemy-lab/rules/secrets.ts'
import { PERCHES, PORTRAIT, SKY, Wonders } from '../packages/alchemy-lab/wonders.ts'
import { RULES, digestOf } from '../tools/alchemy-lab-rules.mjs'

const paper = () => { const rows = new Map<string, string>(); return { rows, getItem: (k: string) => rows.get(k) ?? null, setItem: (k: string, v: string) => { rows.set(k, v) } } }
/** A clock that only moves when told to. */
const clock = () => { let now = 1_800_000_000_000, next = 1; const timers = new Map<number, { at: number; run: () => void }>(); return { now: () => ++now, later: (run: () => void, ms: number) => { timers.set(next, { at: now + ms, run }); return next++ }, never: (id: unknown) => { timers.delete(id as number) }, timers, async pass(ms: number) { now += ms; for (const [id, t] of [...timers]) if (t.at <= now) { timers.delete(id); t.run() } for (let i = 0; i < 20; i++) await null } } }
const apart = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
const FLAT: [number, number, number, number] = [0, 0, 0, 1]
const hand = (at: Vec3, grip = false, side: 'left' | 'right' = 'right'): Hand => ({ side, at, turn: FLAT, grip, busy: false })
const run = (lab: Laboratory, seconds: number, hands: Hand[] = []) => { for (let t = 0; t < seconds; t += 1 / 60) lab.update(1 / 60, hands) }
const everything = (): LabProgress => { const p = freshProgress(); for (const e of ELEMENTS) p.found[e.id] ??= { at: 5, by: e.recipes[0] ? [...e.recipes[0]].sort().join('+') : null }; return p }

test('the rules are Kind Robots\' own, unedited', async () => {
  const { sha256 } = JSON.parse(await readFile(new URL('../packages/alchemy-lab/rules/digest.json', import.meta.url), 'utf8'))
  assert.equal(await digestOf(), sha256); assert.ok(RULES.length > 5)
  assert.equal(ELEMENTS.length, 300)
})

test('three hundred permanent places, thirty to a side, none in another\'s way or out of reach', () => {
  assert.equal(SHELVES.length, 300)
  for (const e of ELEMENTS) {
    const { at } = SHELVES[e.slot]!, { side } = nearestSide(at[0], at[2]), stand = alcoveStand(e.alcove)
    assert.equal(alcoveAt(side), e.alcove); assert.equal(side, alcoveSide(e.alcove))
    // From a chair in front of its shelves every plaque is between the knees and just over the eyes, and near.
    assert.ok(at[1] >= 0.3 && at[1] <= 1.7 && apart([stand.at[0], 1.15, stand.at[2]], at) < 1.35, e.id)
  }
  for (let a = 0; a < 300; a++) for (let b = a + 1; b < 300; b++) assert.ok(apart(SHELVES[a]!.at, SHELVES[b]!.at) > 2 * PLAN.globe.base + 0.02)
  // Left to right the way the browser has them, seen by whoever faces the shelf.
  const face = alcoveStand(3), first = ELEMENTS.find(e => e.alcove === 3 && e.row === 0 && e.column === 0)!, last = ELEMENTS.find(e => e.alcove === 3 && e.row === 0 && e.column === 5)!, right = [Math.cos(face.yaw), -Math.sin(face.yaw)]
  const x = (slot: number) => SHELVES[slot]!.at[0] * right[0]! + SHELVES[slot]!.at[2] * right[1]!
  assert.ok(x(first.slot) < x(last.slot)); assert.ok(SHELVES[first.slot]!.at[1] > 1.5)
})

test('one can stand at the cauldron and at every collection, and sit within reach of all the work', () => {
  assert.ok(walkable(STATION.at[0], STATION.at[2]))
  for (let a = 0; a < 10; a++) { const { at } = alcoveStand(a); assert.ok(walkable(at[0], at[2]), 'collection ' + a) }
  const shoulder: Vec3 = [STATION.at[0], 1.0, STATION.at[2]]
  for (const { at } of BENCH) assert.ok(apart(shoulder, at) < 0.95)
  assert.ok(apart(shoulder, BOOK.at) < 0.85); assert.ok(Math.hypot(STATION.at[0], STATION.at[2]) - CAULDRON.rim < 0.95)
  assert.ok(!walkable(0, 0)); assert.ok(!walkable(0, LAB.apothem))
  for (let a = 0; a < BENCH.length; a++) for (let b = a + 1; b < BENCH.length; b++) assert.ok(apart(BENCH[a]!.at, BENCH[b]!.at) > 2 * PLAN.globe.base)
})

test('the cauldron takes exactly two, and answers once', () => {
  const pot = new Cauldron(), asked: string[] = [], ask = (a: string, b: string) => { asked.push(a + b); return mix(a, b, new Set(['earth', 'air', 'fire', 'water'])) }
  assert.ok(pot.add('fire', ask)); assert.equal(asked.length, 0); assert.equal(pot.takeBack(), 'fire'); assert.equal(pot.takeBack(), null)
  assert.ok(pot.add('fire', ask) && pot.add('water', ask)); assert.deepEqual(asked, ['firewater'])
  assert.ok(!pot.open && !pot.add('earth', ask)); assert.equal(asked.length, 1)
  assert.equal(pot.update(BREWING - 0.1), null); assert.equal(pot.update(0.2), 'answer'); assert.equal(pot.update(0.1), null)
  assert.ok(pot.now.stage === 'showing' && pot.now.result.kind === 'discovery'); assert.equal(pot.update(SHOWING), 'done'); assert.equal(pot.now.stage, 'empty')
})

test('two globes make a third, which shows itself before it is on its shelf', () => {
  const keeper = new Keeper(paper(), clock()), lab = new Laboratory(keeper), steam = elementOf('steam')!
  assert.equal(lab.globes.standing.filter(Boolean).length, 8, 'four on the shelves and four on the bench')
  assert.ok(lab.toPot({ kind: 'place', place: elementOf('fire')!.slot }) && lab.brewByName('water'))
  run(lab, 1.7); assert.ok(keeper.found.has('steam'), 'written down as soon as the second is in'); assert.ok(!lab.known('steam')); assert.equal(lab.globes.standing[steam.slot], null); assert.equal(lab.count(), 4)
  run(lab, 1.6); assert.ok(lab.known('steam')); assert.ok(lab.globes.loose.some(g => g.element === 'steam' && g.going === 'rise')); assert.ok(!lab.globes.has(steam.slot), 'it is over the cauldron, so not on its shelf')
  const answer = lab.haps.find(h => h.kind === 'answer'); assert.ok(answer?.kind === 'answer' && answer.fresh)
  run(lab, SHOWING + 2); assert.ok(lab.globes.has(steam.slot)); assert.equal(lab.globes.loose.length, 0)
  assert.ok(lab.globes.has(elementOf('fire')!.slot), 'the ingredients are back as well'); assert.ok(lab.globes.standing.slice(300).includes('steam'), 'and the new one is at hand')
  // Known pairs and pairs that make nothing leave everything as it was.
  for (const [a, b, kind] of [['fire', 'water', 'repeat'], ['fire', 'fire', null], ['air', 'steam', null]] as const) { assert.ok(lab.brewByName(a)); run(lab, 1.5); assert.ok(lab.brewByName(b)); run(lab, 12); const last = lab.haps.filter(h => h.kind === 'answer').at(-1)!; if (kind) assert.ok(last.kind === 'answer' && last.result.kind === kind); assert.ok(lab.globes.standing.every((id, i) => !id || lab.globes.has(i))) }
})

test('a third globe while two are boiling comes back out', () => {
  const lab = new Laboratory(new Keeper(null, clock())), slot = (id: string) => elementOf(id)!.slot
  // Three thrown in at the same moment.
  for (const id of ['fire', 'water', 'earth']) assert.ok(lab.toPot({ kind: 'place', place: slot(id) }))
  run(lab, 2); assert.equal(lab.haps.filter(h => h.kind === 'splash').length, 2); assert.equal(lab.haps.filter(h => h.kind === 'full').length, 1)
  run(lab, 14); assert.equal(lab.haps.filter(h => h.kind === 'answer').length, 1); for (const id of ['fire', 'water', 'earth']) assert.ok(lab.globes.has(slot(id)), id)
  assert.equal(lab.globes.loose.length, 0)
})

test('a globe taken in the hand is carried, let go of and home again', () => {
  const lab = new Laboratory(new Keeper(null, clock())), slot = elementOf('earth')!.slot, at: Vec3 = [SHELVES[slot]!.at[0], SHELVES[slot]!.at[1] + 0.1, SHELVES[slot]!.at[2]]
  const target = lab.near(at); assert.ok(target?.kind === 'place' && target.place === slot); assert.ok(lab.grab(target, 'right')); assert.ok(!lab.globes.has(slot)); assert.ok(!lab.grab({ kind: 'place', place: slot }, 'left'), 'there is one, not two')
  run(lab, 0.5, [hand(at, true)]); assert.equal(lab.globes.heldBy('right')?.going, 'hand')
  // The other hand takes it over.
  const globe = lab.globes.heldBy('right')!; assert.ok(lab.grab({ kind: 'loose', globe }, 'left')); assert.equal(lab.globes.heldBy('right'), null); run(lab, 0.5, [hand(at, true, 'left')])
  lab.letGo('left'); assert.equal(globe.going, 'home'); run(lab, 1.5); assert.ok(lab.globes.has(slot))
  // A hand that is out of sight for good does not keep it.
  assert.ok(lab.grab({ kind: 'place', place: slot }, 'right')); run(lab, 0.5, [hand(at, true)]); run(lab, 3); assert.ok(lab.globes.has(slot)); assert.equal(lab.globes.loose.length, 0)
})

test('a dropped globe rolls, a thrown one breaks, and both grow back', () => {
  const lab = new Laboratory(new Keeper(null, clock())), slot = elementOf('earth')!.slot, start: Vec3 = [1.2, 0.35, 1.2]
  lab.globes.take(slot, 'right'); run(lab, 1, [hand(start, true)]); lab.letGo('right'); run(lab, 2)
  assert.equal(lab.globes.loose[0]?.going, 'rest'); assert.equal(lab.keeper.earned.length, 0); assert.equal(lab.haps.filter(h => h.kind === 'break').length, 0); run(lab, 9); assert.ok(lab.globes.has(slot))
  // A swing of the arm at the far wall.
  lab.globes.take(slot, 'right'); run(lab, 1, [hand([1, 1.4, -1], true)])
  for (let i = 0; i < 12; i++) lab.update(1 / 60, [hand([1, 1.4, -1 - i * 0.09], true)])
  lab.letGo('right'); const flying = lab.globes.loose[0]!; assert.ok(Math.hypot(...flying.v) > BREAKS); run(lab, 2)
  const broken = lab.haps.find(h => h.kind === 'break'); assert.ok(broken?.kind === 'break' && nearestSide(broken.at[0], broken.at[2]).left < 0.5)
  assert.equal(Object.values(lab.keeper.progress.counters)[0]?.smashes, 1); run(lab, 2); assert.ok(lab.globes.has(slot), 'the next one has grown')
  assert.ok(lab.keeper.found.has('earth'))
})

test('a throw into the cauldron counts, however hard', () => {
  for (const [from, v] of [[[0, 1.5, -1.3], [0, 1.6, 2.1]], [[0, 1.9, 0], [0, -6, 0]]] as [Vec3, Vec3][]) {
    const lab = new Laboratory(new Keeper(null, clock())); lab.globes.take(elementOf('fire')!.slot, 'right'); run(lab, 1, [hand(from, true)])
    const globe = lab.globes.loose[0]!; globe.going = 'fall'; globe.side = null; globe.at = [...from]; globe.v = [...v]; run(lab, 1.5)
    assert.equal(lab.pot.now.stage, 'one', JSON.stringify(from)); assert.equal(lab.globes.loose.length, 0)
  }
})

test('whatever hands do, each found globe is in exactly one place and nothing is ever lost', () => {
  let seed = 7; const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const kept = paper(); kept.setItem(KEPT, JSON.stringify(everything())); const keeper = new Keeper(kept, clock()), lab = new Laboratory(keeper)
  assert.equal(keeper.found.size, 300)
  const at = { left: [0, 1.2, -1] as Vec3, right: [0.3, 1.2, -1] as Vec3 }
  for (let step = 0; step < 6000; step++) {
    const side = chance() < 0.5 ? 'left' : 'right', roll = chance()
    if (roll < 0.05) lab.grab(chance() < 0.7 ? { kind: 'place', place: Math.floor(chance() * lab.globes.places.length) } : lab.near(at[side], 9), side)
    else if (roll < 0.08) lab.letGo(side)
    else if (roll < 0.1) lab.toPot({ kind: 'place', place: Math.floor(chance() * 300) })
    else if (roll < 0.11) lab.smashByName(ELEMENTS[Math.floor(chance() * 300)]!.id)
    else if (roll < 0.115) lab.summon(ELEMENTS[Math.floor(chance() * 300)]!.id, side)
    else if (roll < 0.1155) lab.leave()
    for (const s of ['left', 'right'] as const) at[s] = at[s].map((v, i) => Math.max(i === 1 ? 0.2 : -2.6, Math.min(i === 1 ? 2.2 : 2.6, v + (chance() - 0.5) * 0.2))) as Vec3
    lab.update(1 / 60, chance() < 0.97 ? [hand(at.left, true, 'left'), hand(at.right, true)] : [])
    assert.ok(lab.globes.loose.length <= MOST)
    for (let i = 0; i < 300; i++) if (lab.globes.has(i)) assert.ok(!lab.globes.isOut(i), 'on the shelf and off it')
    const from = lab.globes.loose.map(g => g.from).filter(f => f !== null); assert.equal(new Set(from).size, from.length)
    for (const g of lab.globes.loose) assert.ok(g.at.every(Number.isFinite) && Math.abs(Math.hypot(...g.turn) - 1) < 0.01)
  }
  run(lab, 25); assert.equal(lab.globes.loose.length, 0); for (let i = 0; i < 300; i++) assert.ok(lab.globes.has(i)); assert.equal(keeper.found.size, 300)
  assert.ok(lab.haps.filter(h => h.kind === 'break').length > 5 && lab.haps.filter(h => h.kind === 'answer').length > 5)
})

test('leaving in the middle loses nothing', () => {
  const kept = paper(), lab = new Laboratory(new Keeper(kept, clock())); lab.brewByName('fire'); lab.brewByName('water'); run(lab, 1.7); lab.leave()
  const again = new Laboratory(new Keeper(kept, clock())); assert.ok(again.known('steam') && again.globes.has(elementOf('steam')!.slot)); assert.ok(lab.globes.standing.every((id, i) => !id || lab.globes.grown[i] === 1))
})

test('a guest\'s globes stay on the device, and an account\'s go to the account alone', async () => {
  const kept = paper(), time = clock(), keeper = new Keeper(kept, time); keeper.brew('fire', 'water'); assert.equal(keeper.state, 'guest'); assert.equal(time.timers.size, 0)
  let account: LabProgress = recordMix(freshProgress(), mix('earth', 'water', new Set(['earth', 'water'])), 'phone', 9); const asked: (LabProgress | null)[] = []
  const ask = (who = 4) => async (progress: LabProgress | null): Promise<Account> => { asked.push(progress); if (progress) account = mergeProgress(account, progress); return { actorId: who, progress: account } }
  await keeper.connect(ask()); assert.deepEqual(asked, [null], 'it asks who it is before it sends anything'); assert.equal(keeper.state, 'saved')
  assert.ok(keeper.found.has('mud') && !keeper.found.has('steam'), 'the account\'s shelves, not the guest\'s'); assert.equal(keeper.guestFinds, 1)
  keeper.brew('earth', 'air'); assert.equal(asked.length, 1); await time.pass(2000); assert.equal(asked.length, 2); assert.ok('dust' in account.found); assert.ok(!('steam' in account.found))
  keeper.bringGuest(); await time.pass(2000); assert.ok('steam' in account.found); assert.equal(keeper.guestFinds, 0)
  keeper.disconnect(); assert.deepEqual([...keeper.found].sort(), ['air', 'earth', 'fire', 'steam', 'water']); assert.equal(keeper.state, 'guest')
  assert.ok(kept.rows.has(KEPT + '.4') && kept.rows.has(DEVICE))
})

test('two devices at once and a lost connection end with every globe on both', async () => {
  let account = freshProgress(), away = false
  const ask = async (progress: LabProgress | null): Promise<Account> => { if (away) throw new Error('offline'); if (progress) account = mergeProgress(account, progress); return { actorId: 4, progress: structuredClone(account) } }
  const time = clock(), a = new Keeper(paper(), time), b = new Keeper(paper(), time); await a.connect(ask); await b.connect(ask)
  a.brew('fire', 'water'); b.brew('earth', 'water'); a.smash(); b.smash(); await time.pass(2000)
  away = true; a.brew('earth', 'air'); await time.pass(2000); assert.equal(a.state, 'away'); assert.ok(a.found.has('dust'), 'play goes on'); assert.ok(!('dust' in account.found))
  await time.pass(21_000); assert.equal(a.state, 'away'); away = false; await time.pass(21_000); assert.equal(a.state, 'saved'); assert.ok('dust' in account.found && 'mud' in account.found && 'steam' in account.found)
  await a.save(); await b.save(); assert.deepEqual([...a.found].sort(), [...b.found].sort()); assert.equal(Object.values(account.counters).reduce((n, c) => n + c.smashes, 0), 2)
  // An answer about somebody else changes nothing here.
  const before = a.progress; await a.save(); a.disconnect(); await a.connect(async () => ({ actorId: 9, progress: freshProgress() })); assert.equal(a.found.size, 4); assert.ok(before.found['dust'])
  // Starting over reaches the account.
  b.startOver(); await time.pass(2000); assert.equal(Object.keys(account.found).length, 4); assert.equal(account.era, 1)
})

test('two tabs of one browser keep each other\'s globes', () => {
  const kept = paper(), time = clock(), a = new Keeper(kept, time), b = new Keeper(kept, time); a.brew('fire', 'water'); b.brew('earth', 'water')
  assert.ok(b.found.has('steam') && b.found.has('mud')); assert.ok(new Keeper(kept, time).found.has('steam'))
  kept.setItem(KEPT, '{broken'); assert.equal(new Keeper(kept, time).found.size, 4)
})

test('every element can be read about, brought and brewed from the book alone, by keys', () => {
  const kept = paper(); kept.setItem(KEPT, JSON.stringify(everything())); const lab = new Laboratory(new Keeper(kept, clock())), book = new Grimoire(lab), seen = new Set<string>()
  for (let a = 0; a < 10; a++) { book.press('alcove:1'); for (let leaf = 0; leaf < 6; leaf++) { const { left } = book.leaves(); for (const line of left) if (line.t === 'entry') seen.add(line.element); book.press('leaf:1') } }
  assert.equal(seen.size, 300)
  book.press('open:cat'); const keys = book.leaves().right.flatMap(l => l.t === 'keys' ? l.keys : []); assert.deepEqual(book.press(keys[0]!.id), { kind: 'pot', element: 'cat' }); assert.deepEqual(book.press('go:4'), { kind: 'go', alcove: 4 })
  book.press('near:cat'); assert.ok(lab.keeper.isFavorite('cat')); book.press('alcove:0'); book.press('show:near'); assert.deepEqual(book.entries().map(e => e.id), ['cat'])
  book.press('show:near'); book.press('spell'); for (const l of 'phil') book.press('letter:' + l); assert.deepEqual(book.entries().map(e => e.name).sort(), ["Philosopher's Stone", 'Philosophy']); book.press('letter:clear'); assert.equal(book.entries().length, 300)
})

test('riddles give their answer away one step at a time, and only when asked', () => {
  const lab = new Laboratory(new Keeper(paper(), clock())), book = new Grimoire(lab); book.at('steam'); assert.equal(book.tab, 'riddles')
  const said = () => JSON.stringify(book.leaves().right); assert.ok(said().includes(elementOf('steam')!.riddle.slice(0, 10))); assert.ok(!/"Steam"/.test(said()))
  for (const label of ['Give me a hint', 'Name one ingredient', 'Tell me the recipe']) { const key = book.leaves().right.flatMap(l => l.t === 'keys' ? l.keys : []).find(k => k.id.startsWith('hint:'))!; assert.equal(key.label, label); book.press(key.id) }
  assert.ok(!said().includes('hint:')); assert.equal(book.press('pot:steam'), null, 'what has not been found cannot be used')
  book.press('tab:settings'); book.press('over:ask'); book.press('tab:honors'); book.press('tab:settings'); assert.ok(!JSON.stringify(book.leaves()).includes('over:yes'), 'the question is asked again each time')
})

test('nothing on the open book lies over anything else, and every key is big enough to hit', () => {
  for (const full of [false, true]) {
    const kept = paper(); if (full) kept.setItem(KEPT, JSON.stringify(everything())); const lab = new Laboratory(new Keeper(kept, clock())), book = new Grimoire(lab)
    const states = [...(['globes', 'riddles', 'shelves', 'honors', 'settings'] as const).map(tab => () => { book.press('tab:' + tab) }), ...ELEMENTS.map(e => () => book.at(e.id)), () => { book.press('tab:globes'); book.press('spell') }]
    for (const set of states) {
      set(); const spots = setOut(book.leaves()), keys = spots.filter(s => s.key)
      for (const s of spots) assert.ok(s.x >= 0.03 && s.x + s.w <= 0.97 && s.y >= 0.05 && s.y + s.h <= 0.945, JSON.stringify(s))
      for (const s of keys) { assert.ok(s.h * BOOK.height > 0.02 && s.w * BOOK.width > 0.02, s.key!.label + ' ' + s.h); if (!s.key!.off) assert.equal(keyAt(spots, s.x + s.w / 2, s.y + s.h / 2)?.id, s.key!.id) }
      assert.ok(book.leaves().left.filter(l => l.t === 'entry').length <= PER_LEAF)
    }
  }
})

test('pointing finds what is in front, from the stool and from every collection', () => {
  const kept = paper(); kept.setItem(KEPT, JSON.stringify(everything())); const lab = new Laboratory(new Keeper(kept, clock()))
  const aim = (from: Vec3, to: Vec3) => { const d = to.map((v, i) => v - from[i]!) as Vec3, l = Math.hypot(...d); return lab.aim(from, d.map(v => v / l) as Vec3)?.target }
  for (const e of ELEMENTS) { const { at } = alcoveStand(e.alcove), to = SHELVES[e.slot]!.at, hit = aim([at[0], 1.15, at[2]], [to[0], to[1] + PLAN.globe.middle, to[2]]); assert.ok(hit?.kind === 'place' && hit.place === e.slot, e.id) }
  const eye: Vec3 = [STATION.at[0], 1.35, STATION.at[2]]; assert.equal(aim(eye, [0, 0.8, 0])?.kind, 'pot'); const page = aim(eye, PAGE.at); assert.ok(page?.kind === 'book' && Math.abs(page.u - 0.5) < 0.02 && Math.abs(page.v - 0.5) < 0.02)
  const right = aim(eye, PAGE.at.map((v, i) => v + PAGE.right[i]! * 0.2 + PAGE.up[i]! * 0.1) as Vec3); assert.ok(right?.kind === 'book' && right.u > 0.7 && right.v < 0.4)
  for (let a = 0; a < 10; a++) { const { at } = alcoveStand(a), wall = SHELVES[a * 30 + 2]!.at, sign = aim([at[0], 1.5, at[2]], [(wall[0] + SHELVES[a * 30 + 3]!.at[0]) / 2 * 0.96, 1.925, (wall[2] + SHELVES[a * 30 + 3]!.at[2]) / 2 * 0.96]); assert.ok(sign?.kind === 'sign' && sign.alcove === a, 'sign ' + a) }
})

test('the room has something to say at every step', () => {
  const lab = new Laboratory(new Keeper(null, clock())); assert.match(roomWords(lab).line, /Four globes/); lab.brewByName('fire'); run(lab, 1.7); assert.match(roomWords(lab).line, /^Fire, and/)
  assert.match(answerWords(mix('cat', 'cat', new Set(['cat']))).more, /cats/); assert.equal(answerWords({ kind: 'refused', reason: 'locked', ingredient: 'cat' }).more, '')
})

test('globes stand in any room that has places for them', () => {
  const table = new Globes([{ at: [10, 0.7, 10], yaw: 0 }], { floor: at => Math.abs(at[0] - 10) < 0.5 ? 0.7 : 0, wall: () => null }); table.stand(0, 'cat', true); assert.ok(table.take(0, 'left')); const seen: News[] = []
  for (let i = 0; i < 60; i++) { table.update(1 / 60, [hand([10.2, 0.75, 10], true, 'left')]); seen.push(...table.news.splice(0)) }
  table.letGo('left'); for (let i = 0; i < 900; i++) { table.update(1 / 60, []); seen.push(...table.news.splice(0)) }
  assert.ok(table.has(0)); assert.ok(!seen.some(n => n.kind === 'break'))
})

test('only the shelves somebody could see are drawn, and never fewer', () => {
  const count = (mask: number) => mask.toString(2).replaceAll('0', '').length
  for (const [x, z] of [[0, -1.3], [-0.3, -2.4], [1.6, 1.2], [-2.2, 0.4], [0, 2.2]] as const) for (let turn = 0; turn < 72; turn++) for (const down of [0, 0.35, 0.8]) {
    const yaw = turn * Math.PI / 36, at: Vec3 = [x, 1.6, z], ahead: Vec3 = [Math.sin(yaw) * Math.cos(down), -Math.sin(down), Math.cos(yaw) * Math.cos(down)], mask = inView(at, ahead)
    // Every place within 55 degrees of straight ahead, which is all that either eye of a Quest 2 shows, is drawn.
    for (let alcove = 0; alcove < 10; alcove++) for (const right of [-0.75, -0.4, 0, 0.4, 0.75]) {
      const p = along(alcoveSide(alcove), LAB.apothem - 0.2, right, 0), dx = p[0] - x, dz = p[2] - z
      if (Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - yaw), Math.cos(Math.atan2(dx, dz) - yaw))) < 55 * Math.PI / 180) assert.ok(mask >> alcove & 1, `${alcove} from ${x}, ${z} at ${turn * 5}`)
    }
  }
  for (let turn = 0; turn < 72; turn++) assert.ok(count(inView(STATION.at, [Math.sin(turn * Math.PI / 36), 0, Math.cos(turn * Math.PI / 36)])) <= 7, 'at the pot, a third of them or more are behind')
  assert.equal(inView([0, 1.6, 0], [0, -1, 0]), 1023, 'straight down, no way to tell')
})

test('a globe that hits two things at once breaks once, and two of a kind are two', () => {
  const lab = new Laboratory(new Keeper(null, clock())), slot = elementOf('earth')!.slot, corner = LAB.apothem - 0.12
  // Down into the edge between the wall and the floor, very fast, in one long frame.
  lab.globes.take(slot, 'right'); run(lab, 1, [hand([1, 1.4, -1], true)]); const globe = lab.globes.loose[0]!, [x, , z] = along(6, corner, 0.4, 0), far = Math.hypot(x, z)
  globe.going = 'fall'; globe.side = null; globe.at = [x, 0.1, z]; globe.v = [x / far * 8, -8, z / far * 8]; lab.update(0.1, []); lab.update(0.1, []); run(lab, 3)
  assert.equal(lab.haps.filter(h => h.kind === 'break').length, 1); assert.equal(Object.values(lab.keeper.progress.counters)[0]?.smashes, 1); assert.ok(lab.globes.has(slot)); assert.equal(lab.globes.loose.length, 0)
  // The one from the shelf and the one from the workbench, landing in the pot in the same frame.
  const bench = lab.globes.standing.findIndex((id, i) => i >= 300 && id === 'earth'); for (const [i, side] of [[slot, 'left'], [bench, 'right']] as const) assert.ok(lab.globes.take(i, side)); run(lab, 1, [hand([0, 1.5, -1], true, 'left'), hand([0.3, 1.5, -1], true)])
  for (const g of lab.globes.loose) { g.going = 'fall'; g.side = null; g.at = [0, 1.2, 0]; g.v = [0, -3, 0] } run(lab, 0.5)
  assert.equal(lab.haps.filter(h => h.kind === 'splash').length, 2); assert.ok(lab.pot.now.stage === 'brewing' && lab.pot.now.first === 'earth' && lab.pot.now.second === 'earth'); run(lab, 12); assert.equal(lab.haps.filter(h => h.kind === 'answer').length, 1)
  assert.ok(lab.globes.standing.every((id, i) => !id || lab.globes.has(i)))
})

test('stopped at any moment, the room is whole the next time', () => {
  for (let tenths = 0; tenths < 90; tenths += 3) {
    const kept = paper(), lab = new Laboratory(new Keeper(kept, clock())), fire = elementOf('fire')!.slot
    lab.toPot({ kind: 'place', place: fire }); lab.toPot({ kind: 'place', place: elementOf('water')!.slot }); lab.smashByName('air'); lab.grab({ kind: 'place', place: elementOf('earth')!.slot }, 'right')
    const inPot = () => lab.pot.now.stage !== 'empty' && lab.pot.now.stage !== 'one'
    let both = false; for (let i = 0; i < tenths * 6; i++) { lab.update(1 / 60, [hand([0.2, 1.2, -1], true)]); both ||= inPot() }
    // Half the time by walking out, half by the page being closed.
    if (tenths % 2) { lab.leave(); assert.equal(lab.globes.loose.length, 0); assert.equal(lab.pot.now.stage, 'empty'); assert.ok(lab.globes.standing.every((id, i) => !id || lab.globes.grown[i] === 1)) }
    const again = new Laboratory(new Keeper(kept, clock())); assert.equal(again.known('steam'), both, `after ${tenths / 10} s`); assert.equal(again.count(), both ? 5 : 4); assert.ok(again.globes.standing.every((id, i) => !id || again.globes.has(i)))
  }
})

test('eight in the air at once, with every shelf full, take next to no time', () => {
  const kept = paper(); kept.setItem(KEPT, JSON.stringify(everything())); const lab = new Laboratory(new Keeper(kept, clock()))
  const spent: number[] = []
  for (let round = 0; round < 40; round++) {
    for (let i = 0; i < MOST + 4; i++) { const g = lab.globes.summon(ELEMENTS[(round * 12 + i) % 300]!.id, 'right', [0, 1.5, -1.3]); if (g) { g.going = 'fall'; g.side = null; g.v = [Math.sin(i) * 6, 2, Math.cos(i) * 6] } }
    assert.ok(lab.globes.loose.length === MOST)
    for (let i = 0; i < 30; i++) { const from = performance.now(); lab.update(1 / 72, [hand([0, 1.4, -1], true)]); spent.push(performance.now() - from) }
    lab.haps.length = 0
  }
  // A Quest 2 has 13.9 ms for a frame. The middle one of these is about 0.01 ms here; a slow machine may take ten times that.
  const middle = spent.sort((a, b) => a - b)[spent.length >> 1]!; assert.ok(middle < 0.7, middle.toFixed(3) + ' ms')
})

// ---- What no recipe asks for
const AWAY: Vec3 = [0, 0, 1], TO_DOOR: Vec3 = [0, 0.3, -1], EYE: Vec3 = [0, 1.6, -1.3]
const wondering = (found: readonly string[] = [], kept = paper()) => { const p = freshProgress(), all = everything(); for (const id of found) p.found[id] = all.found[id]!; const keeper = new Keeper(kept, clock()); (keeper as unknown as { take(p: LabProgress): void }).take(p); const lab = new Laboratory(keeper), wonders = new Wonders(lab, () => 0.4); lab.extra = wonders; return { keeper, lab, wonders, pass: (seconds: number, ahead: Vec3 = AWAY, hour = 15) => { for (let t = 0; t < seconds; t += 0.1) wonders.update(0.1, EYE, ahead, hour) }, pages: () => wonders.news.splice(0).filter(n => n.kind === 'page').map(n => n.id) } }
const toward = (to: Vec3, from = EYE): Vec3 => { const d = to.map((v, i) => v - from[i]!), l = Math.hypot(...d); return d.map(v => v / l) as Vec3 }

test('everything hidden in the room points at something that exists, and can be found in it', () => {
  assert.deepEqual(secretProblems(), [])
  const all = wondering(ELEMENTS.map(e => e.id)), { wonders, keeper } = all
  for (let i = 0; i < 7; i++) wonders.stir(); wonders.update(0.1, EYE, AWAY, 0); all.pass(9, AWAY, 0); assert.ok(wonders.light !== null, 'always at midnight'); wonders.touch({ kind: 'wisp' }); assert.equal(wonders.light, null)
  wonders.touch({ kind: 'portrait' }); all.pass(40); wonders.touch({ kind: 'portrait' }); wonders.touch({ kind: 'portrait' })
  for (const pet of wonders.company) wonders.touch({ kind: 'pet', pet }); wonders.broken('philosophers-stone'); wonders.shake('snow-globe'); wonders.shake('disco-ball')
  assert.deepEqual(secretsFound(keeper.progress).map(s => s.id), SECRETS.map(s => s.id))
})

test('a page is found once, kept, and brought along by an account', () => {
  const kept = paper(), { keeper, wonders, pages } = wondering([], kept)
  for (let i = 0; i < 14; i++) wonders.stir(); assert.deepEqual(pages(), ['burp']); assert.ok(!keeper.secret('burp'))
  const again = new Keeper(kept, clock()); assert.ok('burp' in again.progress.secrets); const other = freshProgress(); assert.ok('burp' in mergeProgress(other, keeper.progress).secrets)
})

test('the portrait never moves while it is watched, and opens only for somebody who has caught it', () => {
  const { wonders, pass, pages } = wondering(); pass(60, TO_DOOR); assert.equal(wonders.pose, 0)
  wonders.touch({ kind: 'portrait' }); assert.deepEqual(pages(), []); pass(5); const moved = wonders.pose; assert.notEqual(moved, 0); pass(5, TO_DOOR); assert.equal(wonders.pose, moved); assert.equal(wonders.open, 0)
  wonders.touch({ kind: 'portrait' }); assert.deepEqual(pages(), ['portrait']); wonders.touch({ kind: 'portrait' }); assert.deepEqual(pages(), ['chamber']); pass(3, TO_DOOR); assert.equal(wonders.open, 1); pass(20, TO_DOOR); assert.equal(wonders.open, 0)
  wonders.touch({ kind: 'portrait' }); pass(3, TO_DOOR); assert.equal(wonders.open, 1, 'and again, for another look'); wonders.leave(); assert.equal(wonders.open, 0)
})

test('the animals come with their globes, sit where they can be reached, and mind nobody', () => {
  const { wonders, lab, pages } = wondering(['cat', 'bird']); assert.deepEqual(wonders.company, ['cat', 'bird'])
  const all = wondering(['cat', 'frog', 'bat', 'bird'])
  for (const pet of all.wonders.company) {
    const { at, reach } = PERCHES[pet], middle: Vec3 = [at[0], at[1] + (pet === 'bat' ? -reach * 0.7 : reach * 0.8), at[2]]
    const seen = all.lab.aim(EYE, toward(middle))?.target; assert.ok(seen?.kind === 'pet' && seen.pet === pet, pet + ' is in sight from the cauldron, not ' + JSON.stringify(seen)); const near = all.lab.near(middle); assert.ok(near?.kind === 'pet' && near.pet === pet)
    assert.ok(Math.hypot(at[0], at[2]) < LAB.apothem - PLAN.shelf.depth, pet + ' is clear of the shelves')
    // It looks at whoever works here.
    assert.ok(Math.sin(PERCHES[pet].yaw) * (EYE[0] - at[0]) + Math.cos(PERCHES[pet].yaw) * (EYE[2] - at[2]) > 0, pet)
  }
  assert.equal(lab.near([...PERCHES.frog.at]), null, 'nobody there yet')
  for (const pet of wonders.company) wonders.touch({ kind: 'pet', pet }); assert.deepEqual(pages(), []); for (const pet of all.wonders.company) all.wonders.touch({ kind: 'pet', pet }); assert.deepEqual(all.pages(), ['company'])
  const portrait = all.lab.aim(EYE, toward([...PORTRAIT.at]))?.target; assert.equal(portrait?.kind, 'portrait')
})

test('a globe that is still over the cauldron gives nothing away', () => {
  const { lab, wonders, keeper } = wondering(ELEMENTS.filter(e => e.id !== 'cat').map(e => e.id)), [a, b] = elementOf('cat')!.recipes[0]!
  lab.brewByName(a); run(lab, 1.7); lab.brewByName(b); run(lab, 2); assert.ok(keeper.found.has('cat') && lab.secret === 'cat'); assert.ok(!wonders.company.includes('cat')); run(lab, 3); assert.ok(wonders.company.includes('cat'))
})

test('three globes change the room for a while, by hand or by the book, and then it is itself again', () => {
  const { wonders, pass, pages } = wondering(['philosophers-stone', 'snow-globe', 'disco-ball']); wonders.broken('earth'); assert.deepEqual(pages(), [])
  wonders.broken('philosophers-stone'); pass(5); assert.equal(wonders.strength('gold'), 1); pass(30); assert.equal(wonders.strength('gold'), 0)
  for (let i = 0; i < 20; i++) wonders.held('snow-globe', 0.2, 0.1); assert.equal(wonders.strength('snow'), 0, 'carrying is not shaking')
  for (let i = 0; i < 20; i++) wonders.held('snow-globe', 0.9, 0.1); pass(3); assert.ok(wonders.strength('snow') > 0.9); assert.deepEqual(pages(), ['gold', 'snow'])
  wonders.shake('disco-ball'); wonders.shake('disco-ball'); assert.equal(wonders.news.filter(n => n.kind === 'spell').length, 1, 'once at a time'); wonders.shake('earth'); assert.deepEqual(pages(), ['disco'])
})

test('the ceiling has a place for every figure, and is whole only when all are found', () => {
  assert.equal(new Set(SKY.map(s => s.figure.id)).size, FIGURES.length); const ids = FIGURES.map(f => f.id), most = wondering(ids.slice(1)); most.pass(1); assert.deepEqual(most.pages(), []); assert.equal(most.wonders.sky.length, 13)
  const all = wondering(ids); all.pass(1); assert.deepEqual(all.pages(), ['sky'])
  // Under the boards, over every head, and none across another.
  for (const a of SKY) { assert.ok(a.out - a.size > 1 && a.out + a.size < LAB.apothem - 0.3); for (const b of SKY) if (a !== b && a.side === b.side) assert.ok(Math.abs(a.out - b.out) > a.size + b.size) }
})

test('the book has the notes, and everything that can be touched, without giving a place away', () => {
  const { lab, wonders, keeper } = wondering(['cat']), book = new Grimoire(lab), words = () => { const l = book.leaves(); return [...l.left, ...l.right].map(x => x.t === 'keys' ? x.keys.map(k => k.label).join(' ') : x.t === 'say' || x.t === 'head' ? x.text : '').join(' ') }
  book.press('tab:notes'); assert.ok(!words().includes('Stir'), 'a book by itself has no room'); book.wonders = wonders; assert.match(words(), /0 of 10 pages/); assert.ok(!SECRETS.some(s => words().includes(s.name)))
  assert.deepEqual(book.press('touch:cat'), { kind: 'touch', curio: { kind: 'pet', pet: 'cat' } }); assert.equal(book.press('touch:frog'), null); assert.deepEqual(book.press('stir'), { kind: 'stir' }); assert.deepEqual(book.press('shake:cat'), { kind: 'shake', element: 'cat' })
  book.press('note:burp'); assert.ok(words().includes(SECRETS[0]!.clue) && !words().includes(SECRETS[0]!.note)); keeper.secret('burp'); assert.ok(words().includes(SECRETS[0]!.note))
  // Nobody has to aim at anything small, on any page of it.
  const all = wondering(ELEMENTS.map(e => e.id)); const whole = new Grimoire(all.lab); whole.wonders = all.wonders; all.wonders.light = 0.5; whole.press('tab:notes')
  for (const note of ['', ...SECRETS.map(s => s.id)]) { whole.note = note || null; for (const s of setOut(whole.leaves())) { assert.ok(s.y + s.h <= 0.96); if (s.key) assert.ok(s.h * BOOK.height > 0.02 && s.w * BOOK.width > 0.02, s.key.id) } }
  whole.press('mute'); assert.equal(all.keeper.settings.muted, true); whole.press('mute'); assert.equal(all.keeper.settings.muted, false)
})
