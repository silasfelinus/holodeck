import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bountyOf, bountyTarget, bountyTodo, offers, paid, take } from '../packages/space-couch/bounties.ts'
import { newCosmos, panelOf, press, stepCosmos, wonFight, lostFight } from '../packages/space-couch/cosmos.ts'
import type { Cosmos } from '../packages/space-couch/cosmos.ts'
import { fightStep, startFight } from '../packages/space-couch/dogfight.ts'
import type { Fight, Gun, Squadron } from '../packages/space-couch/dogfight.ts'
import { THING_NAMES } from '../packages/space-couch/fleet.ts'
import { IONE, PLACES, place, stopFor } from '../packages/space-couch/finds.ts'
import { armsOf, carried, NEW_LEDGER, readLedger, room, writeLedger } from '../packages/space-couch/ledger.ts'
import type { Ledger } from '../packages/space-couch/ledger.ts'
import { WORLDS } from '../packages/space-couch/places.ts'
import { PORTS } from '../packages/space-couch/ports.ts'
import { SKY_MAKERS } from '../packages/space-couch/sky.ts'
import { unit } from '../packages/space-couch/sculpt.ts'
import type { Vec3 } from '../packages/space-couch/sculpt.ts'

const gap = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
const stay = (c: Cosmos, at: Vec3, seconds: number, using = false) => { const happened: string[] = []; for (let t = 0; t < seconds; t += 0.05) { const step = stepCosmos(c, { at, busy: false, using, seconds: 0.05, luck: () => 0.4 }); c = step.cosmos; happened.push(...step.happened) } return { c, happened } }
const row = (c: Cosmos, label: string) => { const rows = panelOf(c)?.rows ?? [], i = rows.findIndex(r => r.label.startsWith(label)); assert.ok(i >= 0 && !rows[i]!.off, `"${label}" among ${rows.map(r => r.label).join(' / ')}`); return press(c, i, () => 0.4) }
const on = (ledger: Ledger, kind: string) => { for (let board = 0; board < 40; board++) { const i = offers(board, ledger.bounty.done).findIndex(o => o.kind === kind); if (i >= 0) return take({ ...ledger, bounty: { ...ledger.bounty, board } }, i) } throw Error(kind) }

test('every board has work that can be found, read and done', () => {
  for (let board = 0; board < 120; board++) for (const done of [0, 3, 9]) {
    const list = offers(board, done)
    assert.deepEqual(list, offers(board, done), 'the board stays as it was')
    for (const o of list) {
      assert.ok(o.pay >= 40 && o.pay <= 420, o.title + ' pays ' + o.pay); assert.ok(o.title.length <= 34, o.title); assert.ok(o.ask.length <= (o.kind === 'raid' ? 215 : 180), o.ask)
      if (o.kind === 'haul') { assert.notEqual(o.from, o.to); assert.ok(o.crates <= 60); if (!done) assert.ok(o.crates <= 8, 'a new couch can carry it') }
      else if (o.kind !== 'raid') for (const w of [...WORLDS, ...IONE.bodies]) assert.ok(gap(o.at, w.at) > w.radius + 8, o.title)
      if (o.kind === 'fetch') assert.ok(THING_NAMES.includes(o.thing), o.thing)
    }
  }
})

test('crates are loaded at one port, take up the hold, and are paid for at the other', () => {
  let c = newCosmos(on(NEW_LEDGER, 'haul'))
  const b = bountyOf(c.ledger)!
  assert.ok(b.kind === 'haul')
  assert.equal(bountyTarget(c.ledger), place(b.from))
  c = row(stay(c, place(b.from)!.at, 0.1).c, 'Load')
  assert.equal(carried(c.ledger), b.crates); assert.equal(bountyTarget(c.ledger), place(b.to)); assert.match(bountyTodo(c.ledger), /Take the crates/)
  assert.deepEqual(readLedger(writeLedger(c.ledger)), c.ledger)
  c = row(stay({ ...c, menu: null, shy: null }, place(b.to)!.at, 0.1).c, 'Unload')
  assert.equal(c.ledger.credits, NEW_LEDGER.credits + b.pay); assert.equal(carried(c.ledger), 0); assert.equal(c.ledger.bounty.done, 1); assert.equal(bountyOf(c.ledger), null)
  const full = { ...on(NEW_LEDGER, 'haul'), cargo: { ...NEW_LEDGER.cargo, springsteel: 8 } }, stuck = stay(newCosmos(full), place((bountyOf(full) as { from: string }).from)!.at, 0.1).c
  assert.ok(panelOf(stuck)!.rows.some(r => r.label.startsWith('Load') && r.off), 'a full hold is a full hold')
  assert.equal(room({ ...NEW_LEDGER, levels: { ...NEW_LEDGER.levels, ottoman: 3 } }), 60)
})

test('something lost is found, hooked and handed over', () => {
  let c = newCosmos(on(NEW_LEDGER, 'fetch'))
  const b = bountyOf(c.ledger)!
  assert.ok(b.kind === 'fetch')
  const hooked = stay(c, b.at, 3, true)
  assert.ok(hooked.happened.includes('hooked')); c = hooked.c
  c = row(stay(c, place(b.to)!.at, 0.1).c, 'Hand it over')
  assert.equal(c.ledger.credits, NEW_LEDGER.credits + b.pay)
})

test('the board is read, taken from and given back at the bar', () => {
  let c = row(stay(newCosmos(), place('serendipity')!.at, 0.1).c, 'Bounty board')
  c = press(c, 1, () => 0); assert.match(panelOf(c)!.key, /^offer-/)
  c = row(c, 'Take it'); assert.equal(c.ledger.bounty.taken, 1); assert.ok(panelOf(c)!.rows.some(r => r.label === 'The bounty'))
  c = row(row(c, 'The bounty'), 'Give it up'); assert.equal(c.ledger.bounty.taken, null)
})

const couch: Vec3 = [0, 0, 0]
/** Someone who points at whatever is nearest, with hands that shake. */
function duel(squadron: Squadron, skill: number, arms = armsOf(NEW_LEDGER), seed = 5) {
  let f: Fight = startFight(squadron, couch, arms.shield, seed), t = 0, worst = 0, front = 0, all = 0
  for (; !f.over && t < 240; t += 1 / 60) {
    const foe = [...f.foes].sort((a, b) => gap(a.at, couch) - gap(b.at, couch))[0], shake = (k: number) => Math.sin(t * 3.1 + k) * (1 - skill) * 0.3
    const guns: Gun[] = [-1.3, 1.3].map(x => { const aim = foe ? unit([foe.at[0] - x, foe.at[1], foe.at[2]]) : [0, 0, 1] as Vec3; return { from: [x, 0, 0], aim: unit([aim[0] + shake(x), aim[1] + shake(x + 2), aim[2] + shake(x + 4)]), held: skill > 0 && !!foe } })
    f = fightStep(f, { couch, moving: [0, 0, 0], guns, rate: arms.rate, power: arms.power, seconds: 1 / 60 }).fight
    worst = Math.max(worst, f.shots.length, f.bolts.length)
    for (const x of f.foes) { assert.ok(x.at.every(Number.isFinite) && gap(x.at, couch) < 130, 'nobody wanders off'); all++; if (x.at[2] > 0) front++ }
  }
  return { f, t, worst, front: front / all }
}
test('a dogfight is won by someone who aims, lost by someone who sits there, and over in a few minutes', () => {
  for (const [squadron, arms] of [[{ fighters: [3, 3], boss: false }, armsOf(NEW_LEDGER)], [{ fighters: [4, 4, 5], boss: false }, { ...armsOf(NEW_LEDGER), shield: 12 }], [{ fighters: [4, 5, 3], boss: true }, { rate: 6, power: 2, shield: 15 }]] as const) {
    let won = 0
    for (let seed = 1; seed <= 6; seed++) { const { f, t, worst, front } = duel(squadron, 0.7, arms, seed); assert.ok(front > 0.6, 'mostly in front: ' + front.toFixed(2)); if (f.over === 'won') won++; assert.ok(t < 240, 'it ends'); assert.ok(worst <= 36) }
    assert.ok(won >= 5, JSON.stringify(squadron) + ' won ' + won + ' of 6')
    assert.equal(duel(squadron, 0, arms).f.over, 'lost')
  }
})
test('both arms fire, each on its own trigger', () => {
  const f = startFight({ fighters: [3], boss: false }, couch, 6, 1), left: Gun = { from: [-1.3, 0, 0], aim: [0, 1, 0], held: true }, right: Gun = { from: [1.3, 0, 0], aim: [0, 1, 0], held: false }
  const one = fightStep(f, { couch, moving: [0, 0, 0], guns: [left, right], rate: 4, power: 1, seconds: 0.016 })
  assert.deepEqual(one.fight.shots.map(s => Math.sign(s.at[0])), [-1])
  assert.equal(fightStep(f, { couch, moving: [0, 0, 0], guns: [left, { ...right, held: true }], rate: 4, power: 1, seconds: 0.016 }).fight.shots.length, 2)
})

test('a hunt starts a fight when they are found; winning pays, losing keeps the job open', () => {
  const c = newCosmos({ ...on(NEW_LEDGER, 'hunt'), cargo: { ...NEW_LEDGER.cargo, springsteel: 4 } }), b = bountyOf(c.ledger)!
  assert.ok(b.kind === 'hunt')
  assert.ok(stay(c, [b.at[0] + 20, b.at[1], b.at[2]], 0.1).happened.includes('fight'))
  assert.equal(wonFight(c).ledger.credits, NEW_LEDGER.credits + b.pay)
  const lost = lostFight(c); assert.equal(lost.ledger.cargo.springsteel, 2); assert.ok(bountyOf(lost.ledger))
  assert.equal(paid(NEW_LEDGER), NEW_LEDGER)
})

test('the outer ports have a berth in the open, something to say, and a shape', () => {
  for (const id of ['oasis', 'zoo', 'velvet'] as const) {
    const p = place(id)!, to = stopFor(p)
    assert.ok(gap(to.at, p.at) < p.reach - 1.5 && gap(to.at, p.at) > 10, id)
    const c = stay(newCosmos(), p.at, 0.1).c
    assert.equal(c.where, id); assert.equal(panelOf(c)!.title, PORTS[id].title); assert.ok(PORTS[id].text.length < 180)
    for (const r of PORTS[id].rows) for (const reply of r.replies) assert.ok(reply.length < 190, reply)
    const mesh = SKY_MAKERS[id]!()
    assert.ok(mesh.positions.every(Number.isFinite) && mesh.normals.every(Number.isFinite) && mesh.indices.length / 3 < 28000, id)
  }
  for (const [name, make] of Object.entries(SKY_MAKERS)) if (/^(thing|recliner|chester|blaster|shot|bolt|crates)/.test(name)) assert.ok(make().normals.every(Number.isFinite), name)
  assert.equal(PLACES.length, 5)
})
