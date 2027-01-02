import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BREAKS } from '../packages/alchemy-lab/globes.ts'
import type { Hand } from '../packages/alchemy-lab/globes.ts'
import { HOME_POT, TRAY, UNIT, homeStage, pointPot, pointShelf, settle, wallsOf } from '../packages/alchemy-lab/home.ts'
import { KEPT, Keeper } from '../packages/alchemy-lab/keep.ts'
import { Laboratory } from '../packages/alchemy-lab/lab.ts'
import { PLAN } from '../packages/alchemy-lab/plan.ts'
import type { Vec3 } from '../packages/alchemy-lab/plan.ts'
import { ELEMENTS } from '../packages/alchemy-lab/rules/catalog/index.ts'
import { elementOf } from '../packages/alchemy-lab/rules/engine.ts'
import { freshProgress } from '../packages/alchemy-lab/rules/progress.ts'
import { Wonders } from '../packages/alchemy-lab/wonders.ts'
import { createRoomModel } from '../packages/hidden-worlds/room-model.ts'
import type { RoomInput, RoomPlane } from '../packages/hidden-worlds/room-model.ts'
import { ROOM_FIXTURES } from '../packages/hidden-worlds/room-fixtures.ts'

const SEATED = 1.15, STANDING = 1.65
const room = (name: string, more: RoomPlane[] = []) => { const r = ROOM_FIXTURES[name]!; return createRoomModel({ ...r, planes: [...r.planes ?? [], ...more] } as RoomInput) }
const paper = () => { const rows = new Map<string, string>(); return { rows, getItem: (k: string) => rows.get(k) ?? null, setItem: (k: string, v: string) => { rows.set(k, v) } } }
const clock = () => { let now = 1_800_000_000_000; return { now: () => ++now, later: () => 0, stop: () => { /* nothing waits */ } } }
const keeperWith = (ids: readonly string[], store = paper()) => { const p = freshProgress(); for (const id of ids) { const e = elementOf(id)!; p.found[id] ??= { at: 5, by: e.recipes[0] ? [...e.recipes[0]].sort().join('+') : null } } store.setItem(KEPT, JSON.stringify(p)); return new Keeper(store, clock() as never) }
const apart = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
const hand = (at: Vec3, grip = true): Hand => ({ side: 'right', at, turn: [0, 0, 0, 1], grip, busy: false })
const run = (lab: Laboratory, seconds: number, hands: Hand[] = []) => { for (let t = 0; t < seconds; t += 1 / 60) lab.update(1 / 60, hands) }
const AT: Vec3 = [0.1, SEATED, -1.1]
/** A lab at home on the made-up room's table. */
const visit = (name = 'tidy', keeper = keeperWith([])) => { const home = settle(room(name), AT, 0, 0), laid = homeStage(home, 0); return { home, laid, keeper, lab: new Laboratory(keeper, laid.stage) } }

test('on a real table the cauldron, its book and its box are all in reach of a chair', () => {
  for (const name of ['tidy', 'cluttered', 'narrow']) for (const tall of [SEATED, STANDING]) {
    const eyes: Vec3 = name === 'narrow' ? [0, tall, -0.9] : [0, tall, -1], look = name === 'narrow' ? Math.PI : 0, home = settle(room(name), eyes, look, 0), { origin, stage, box } = homeStage(home, 0), shoulder: Vec3 = [-origin[0] + eyes[0], eyes[1] - 0.2 - origin[1], eyes[2] - origin[2]]
    assert.equal(home.pot.on, 'table', name); assert.ok(Math.abs(home.pot.at[1] - 0.76) < 0.01)
    assert.ok(Math.hypot(...shoulder) < 1.15, name + ' pot'); assert.ok(apart(shoulder, stage.page.at) < 1.05 && apart(shoulder, box.at) < 1.05, name + ' book and box')
    assert.ok(stage.bench >= 4, 'somewhere to put things down'); for (const p of stage.places.slice(300, 300 + stage.bench)) assert.ok(Math.hypot(p.at[0], p.at[2]) > HOME_POT.body + PLAN.globe.base - 0.03, 'not inside the cauldron')
  }
})

test('shelves hang on a free stretch of a real wall, clear of doors, windows, furniture and ceiling', () => {
  const door: RoomPlane = { id: 'door', label: 'door', center: [0.9, 1, 1.99], normal: [0, 0, -1], width: 0.9, height: 2, u: [1, 0, 0] }, window: RoomPlane = { id: 'window', label: 'window', center: [-1.5, 1.5, 1.99], normal: [0, 0, -1], width: 1, height: 1.1, u: [1, 0, 0] }
  for (const name of ['tidy', 'cluttered', 'narrow', 'missedFurniture']) for (const extra of [[], [door, window]]) {
    const r = room(name, name === 'narrow' ? [] : extra), home = settle(r, AT, 0, 0), { shelf } = home; assert.equal(shelf.on, 'wall', name)
    const wall = wallsOf(r, AT, 0).find(w => w.id === shelf.id)!, x = (shelf.at[0] - wall.center[0]) * wall.right[0] + (shelf.at[2] - wall.center[2]) * wall.right[2], half = UNIT.wide * shelf.size / 2, top = shelf.at[1] + UNIT.high * shelf.size
    assert.ok(Math.abs(x) + half <= wall.half + 0.001 && top <= 2.5, name)
    for (const b of wall.blocked) assert.ok(b.x1 <= x - half + 1e-6 || b.x0 >= x + half - 1e-6 || b.y1 <= shelf.at[1] + 1e-6 || b.y0 >= top - 1e-6, name + ' hangs over something')
    if (home.portrait && home.portrait.id === shelf.id) assert.ok(apart(home.portrait.at, [shelf.at[0], home.portrait.at[1], shelf.at[2]]) > half + 0.2)
  }
})

test('with no room known everything stands in the air, in reach, and shelves a few steps away', () => {
  for (const r of [null, room('floorOnly')]) for (const look of [0, 2, -1.3]) {
    const home = settle(r, AT, look, 0), { laid, lab } = { laid: homeStage(home, 0), lab: new Laboratory(keeperWith([]), homeStage(home, 0).stage) }
    assert.equal(home.pot.on, 'air'); assert.equal(home.shelf.on, 'air'); assert.ok(laid.tray); assert.ok(apart(home.pot.at, AT) < 1.1)
    assert.ok(Math.abs(Math.atan2(home.pot.at[0] - AT[0], home.pot.at[2] - AT[2]) - look) < 0.01)
    assert.ok(laid.stage.bench >= 4); assert.equal(laid.stage.ground.floor([TRAY - 0.1, 0.3, 0]), 0, 'the board carries'); assert.ok(laid.stage.ground.floor([TRAY + 0.2, 0.3, 0]) < -0.3, 'and beside it is the floor')
    assert.ok(lab.brewByName('fire')); run(lab, 2); assert.equal(lab.pot.now.stage, 'one')
  }
})

test('the same rules and the same record: what is brewed at home is in the tower, and no part of a room is kept', () => {
  const store = paper(), keeper = new Keeper(store, clock() as never), { lab, laid, home } = visit('cluttered', keeper)
  assert.ok(lab.brewByName('fire')); run(lab, 1.5); assert.ok(lab.brewByName('water')); run(lab, 14); assert.ok(lab.known('steam')); assert.ok(new Laboratory(new Keeper(store, clock() as never)).known('steam'))
  // Put somewhere else, and played in some more.
  lab.move(homeStage(settle(room('cluttered'), AT, 1, 0, { pot: home.pot }), 3).stage); lab.brewByName('earth'); run(lab, 2)
  const kept = [...store.rows.entries()].map(([k, v]) => k + v).join('\n'); for (const word of ['wall', 'table', 'couch', 'pot', 'shelf', 'floor', 'room', 'origin']) assert.ok(!kept.includes('"' + word + '"'), word)
  const bare = paper(), tower = new Laboratory(new Keeper(bare, clock() as never)); tower.brewByName('fire'); run(tower, 1.5); tower.brewByName('water'); run(tower, 14)
  assert.deepEqual(Object.keys(JSON.parse(store.rows.get(KEPT)!)).sort(), Object.keys(JSON.parse(bare.rows.get(KEPT)!)).sort(), 'the record has the same parts either way'); assert.ok(laid.origin.every(Number.isFinite))
})

test('one collection is up at a time, and every globe of it can be pointed at and called from a chair', () => {
  const keeper = keeperWith(ELEMENTS.map(e => e.id)), { home, lab } = visit('tidy', keeper)
  for (const alcove of [0, 4, 9]) {
    const { stage, origin } = homeStage(home, alcove); lab.move(stage); const eyes: Vec3 = [AT[0] - origin[0], AT[1] - 0.15 - origin[1], AT[2] - origin[2]]; let met = 0
    for (const e of ELEMENTS.filter(x => x.alcove === alcove)) {
      assert.ok(lab.isUp(e.slot)); const at = stage.places[e.slot]!.at, to: Vec3 = [at[0], at[1] + PLAN.globe.middle * stage.places[e.slot]!.size!, at[2]], far = apart(eyes, to), hit = lab.aim(eyes, [(to[0] - eyes[0]) / far, (to[1] - eyes[1]) / far, (to[2] - eyes[2]) / far])
      if (hit?.target.kind === 'place' && hit.target.place === e.slot) met++
    }
    assert.ok(met >= 29, 'collection ' + alcove + ': ' + met); assert.ok(!lab.isUp(ELEMENTS.find(x => x.alcove === (alcove + 1) % 10)!.slot))
    // One of another collection still comes when it is asked for by name.
    const other = ELEMENTS.find(x => x.alcove === (alcove + 1) % 10)!.id; assert.ok(lab.summon(other, 'right')); run(lab, 1, [hand([0, 0.4, -0.5])]); assert.equal(lab.globes.heldBy('right')?.element, other); lab.letGo('right'); run(lab, 12); assert.equal(lab.globes.loose.filter(g => g.going !== 'rest').length, 0)
  }
})

test('a globe put down stays, a soft fall does no harm, and a smashed one comes back', () => {
  const { lab, laid } = visit(), slot = elementOf('earth')!.slot, spot = laid.stage.places[300]!.at
  // On the table beside the cauldron.
  lab.globes.take(slot, 'right'); run(lab, 1, [hand([spot[0] - 0.05, 0.09, spot[2]])]); lab.letGo('right'); run(lab, 40)
  assert.equal(lab.haps.filter(h => h.kind === 'break').length, 0); assert.ok(lab.globes.loose.some(g => g.element === 'earth' && g.going === 'rest') || lab.globes.standing.slice(300).includes('earth'), 'where it was put')
  // Thrown at the real wall.
  const again = visit().lab; again.globes.take(slot, 'right'); run(again, 1, [hand([0, 0.5, 0.4])])
  const globe = again.globes.loose[0]!; globe.going = 'fall'; globe.side = null; globe.at = [1.4, 0.7, 0.4]; globe.v = [0, 1.5, 7]; assert.ok(Math.hypot(...globe.v) > BREAKS); run(again, 2)
  const broke = again.haps.find(h => h.kind === 'break'); assert.ok(broke?.kind === 'break' && Math.abs(broke.at[2] + laid.origin[2] - 2) < 0.2, 'at the wall, not behind it'); run(again, 3); assert.ok(again.globes.has(slot), 'the next one has grown'); assert.ok(again.keeper.found.has('earth'))
  // Dropped on the couch, and the same drop on the floor.
  for (const [over, breaks] of [[[-1.2, -0.8], false], [[1.6, 1.4], true]] as const) {
    const soft = visit().lab; soft.globes.take(slot, 'right'); run(soft, 0.5, [hand([0, 0.6, -0.4])]); const g = soft.globes.loose[0]!; g.going = 'fall'; g.side = null; g.at = [over[0] - laid.origin[0], 1.4 - 0.76, over[1] - laid.origin[2]]; g.v = [0, -1.5, 0]; run(soft, 2)
    assert.equal(soft.haps.some(h => h.kind === 'break'), breaks, breaks ? 'the floor is hard' : 'cushions are soft')
  }
})

test('whatever is thrown about at home, nothing leaves the room for good or ends up nowhere', () => {
  let seed = 11; const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (const name of Object.keys(ROOM_FIXTURES)) {
    const { lab } = visit(name, keeperWith(ELEMENTS.map(e => e.id)))
    for (let n = 0; n < 60; n++) { lab.summon(ELEMENTS[Math.floor(chance() * 300)]!.id, 'right'); run(lab, 0.3, [hand([chance() - 0.5, 0.5, -0.5])]); const g = lab.globes.heldBy('right'); if (g) { g.going = 'fall'; g.side = null; g.v = [chance() * 10 - 5, chance() * 6 - 2, chance() * 10 - 5] } run(lab, 0.4); for (const l of lab.globes.loose) assert.ok(l.at.every(Number.isFinite) && Math.hypot(...l.at) < 20, name) }
    run(lab, 40); assert.ok(lab.globes.loose.every(g => g.going === 'rest'), name + JSON.stringify(lab.globes.loose.map(g => [g.going, g.at]))); for (let i = 0; i < 300; i++) assert.ok(lab.globes.has(i) || lab.globes.isOut(i) || lab.globes.standing.slice(300).includes(ELEMENTS[i]!.id), name)
  }
})

test('pointing puts the cauldron on any top or the floor, and the shelves on any wall', () => {
  const r = room('cluttered'), from: Vec3 = [0, 1.1, -1.5], to = (p: Vec3): Vec3 => { const l = apart(from, p); return [(p[0] - from[0]) / l, (p[1] - from[1]) / l, (p[2] - from[2]) / l] }
  const chest = pointPot(r, AT, 0, from, to([1.4, 0.9, -1.2])); assert.ok(chest && chest.on === 'table' && Math.abs(chest.at[1] - 0.9) < 0.01)
  const floor = pointPot(r, AT, 0, from, to([0.7, 0, -1.2])); assert.ok(floor && floor.at[1] === 0); assert.equal(pointPot(r, AT, 0, from, [0, 1, 0]), null, 'not on the ceiling')
  for (const [at, id] of [[[0, 1.4, 2], 'north'], [[2.25, 1.4, 0.4], 'east'], [[-2.25, 1.4, 0.6], 'west']] as const) { const hung = pointShelf(r, AT, 0, from, to([...at])); assert.ok(hung && hung.id === id && hung.size >= 0.3, id) }
  assert.equal(pointShelf(r, AT, 0, from, [0, -1, 0]), null); assert.equal(pointPot(null, AT, 0, from, [0, 0, 1])?.on, 'air'); assert.equal(pointShelf(null, AT, 0, from, to([0, 0, 0.5]))?.on, 'air')
})

test('whoever else lives in the laboratory finds a place at home, or goes without', () => {
  for (const name of Object.keys(ROOM_FIXTURES)) {
    const { laid, lab, home } = visit(name, keeperWith(ELEMENTS.map(e => e.id))), wonders = new Wonders(lab, () => 0.5, laid.nook), { nook } = laid, low = -laid.origin[1]
    for (const perch of Object.values(nook.perches)) assert.ok(perch.at.every(Number.isFinite) && perch.at[1] >= low - 0.01 && Math.hypot(...perch.at) < 5, name)
    for (let t = 0; t < 30; t += 1 / 30) wonders.update(1 / 30, [0, 0.4, -0.7], [0, 0, 1], 12); assert.equal(wonders.company.length, 4)
    nook.hidden = new Set(['bat', 'frog']); assert.equal(wonders.company.length, 2, 'fewer animals when fewer are wanted')
    for (let i = 0; i < 14; i++) assert.ok(nook.sky!(i, 0.5, 0.5).every(Number.isFinite)); for (let i = 0; i < 60; i++) { const spot = nook.mirror!(i, 3); if (spot) assert.ok(spot.every(Number.isFinite)) }
    assert.equal(!!nook.portrait, !!home.portrait)
  }
})
