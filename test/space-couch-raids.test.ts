import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ARENA_IDS, arenaMakers } from '../packages/space-couch/arenas.ts'
import { bountyOf, bountyTarget, offers, take } from '../packages/space-couch/bounties.ts'
import { lostRaid, newCosmos, panelOf, press, stepCosmos, wonRaid } from '../packages/space-couch/cosmos.ts'
import type { Cosmos } from '../packages/space-couch/cosmos.ts'
import { place } from '../packages/space-couch/finds.ts'
import { NEW_LEDGER, has } from '../packages/space-couch/ledger.ts'
import { RAIDS, raidPay } from '../packages/space-couch/raids.ts'
import { COVER, arena, callOut, canMoveUp, crown, moveUp, raidStep, startRaid, wall } from '../packages/space-couch/skirmish.ts'
import type { ArenaId, Raid } from '../packages/space-couch/skirmish.ts'
import { unit } from '../packages/space-couch/sculpt.ts'
import type { Vec3 } from '../packages/space-couch/sculpt.ts'

const row = (c: Cosmos, label: string) => { const rows = panelOf(c)?.rows ?? [], i = rows.findIndex(r => r.label.startsWith(label)); assert.ok(i >= 0 && !rows[i]!.off, `"${label}" among ${rows.map(r => r.label).join(' / ')}`); return press(c, i, () => 0.4) }
const arrive = (id: ArenaId) => stepCosmos(newCosmos(), { at: place(RAIDS[id].where)!.at, busy: false, using: false, seconds: 0.05, luck: () => 0.4 }).cosmos

/** Somebody who ducks when something is coming, and shoots a bit wide. */
function play(id: ArenaId, seed: number, how: 'duck' | 'hide' | 'stand', aim: number): { raid: Raid; seconds: number } {
  let r = startRaid(id, 6, seed), t = 0, duck = 0
  for (; !r.over && t < 400; t += 1 / 30) {
    const { stand } = r.arena.stages[r.stage]!, coming = r.bolts.some(b => b.whose === 'them' && b.at[2] - stand[2] < 7 && Math.abs(b.at[0] - stand[0]) < 2.5)
    duck = how === 'hide' || (how === 'duck' && coming) ? Math.min(1, duck + 0.18) : Math.max(0, duck - 0.18)
    const head: Vec3 = [stand[0], 1.5 - 0.74 * duck, stand[2]], from: Vec3 = [stand[0] + 0.2, head[1] - 0.12, stand[2] + 0.35], foe = r.foes.find(f => !f.asleep && f.up > 0.5), off = (k: number) => Math.sin(t * 2.7 + k) * (1 - aim) * 0.12
    const at = foe ? unit([foe.at[0] - from[0], crown(foe) - 0.35 - from[1], foe.at[2] - from[2]]) : [0, 0, 1]
    r = raidStep(r, { head, guns: [{ from, aim: unit([at[0]! + off(1), at[1]! + off(2), at[2]!]), held: aim > 0 && !!foe && duck < 0.3 }], rate: 3.6, power: 1, seconds: 1 / 30 }).raid
    if (canMoveUp(r)) r = moveUp(r)
  }
  return { raid: r, seconds: t }
}

test('every mission can be won by someone who ducks, and lost by someone who will not', () => {
  for (const id of ARENA_IDS) {
    for (const seed of [1, 2]) { const { raid, seconds } = play(id, seed, 'duck', 0.6); assert.equal(raid.over, 'won', id); assert.ok(seconds > 45 && seconds < 200, id + ' took ' + seconds) }
    assert.equal(play(id, 3, 'stand', 0).raid.over, 'lost', id)
  }
})
test('cover is cover: nothing reaches a head below the top of it', () => {
  for (const id of ARENA_IDS) { const { raid } = play(id, 4, 'hide', 0); assert.equal(raid.health, raid.most, id); assert.equal(raid.over, 'won', 'the squad manages, slowly') }
  const { blocks, stages } = arena('oasis'), [x, , z] = stages[0]!.stand
  assert.ok(wall(blocks, [x, 0.7, z], [x, 0.7, z + 3]) < 0.3)
  assert.equal(wall(blocks, [x, COVER.height + 0.2, z], [x, COVER.height + 0.2, z + 3]), 1)
})
test('everybody has something to hide behind, and room to stand', () => {
  for (const id of ARENA_IDS) {
    const { stages, blocks, half, long } = arena(id)
    for (const s of stages) for (const at of [s.stand, ...s.mates, ...s.spots]) {
      assert.ok(Math.abs(at[0]) < half - 1 && at[2] >= -1 && at[2] < long - 1, id + ' ' + at)
      for (const b of blocks) assert.ok(Math.abs(at[0] - b.at[0]) > b.size[0] / 2 + 0.1 || Math.abs(at[2] - b.at[2]) > b.size[2] / 2 + 0.1, id + ' stands in the furniture at ' + at)
    }
  }
})
test('the squad takes a word about who is next', () => {
  let r = startRaid('zoo', 6, 9)
  for (let t = 0; t < 3; t += 0.05) r = raidStep(r, { head: [0, 0.7, 0], guns: [], rate: 4, power: 1, seconds: 0.05 }).raid
  const foe = r.foes.find(f => !f.asleep)!, eye: Vec3 = [0, 1.5, 0]
  assert.equal(callOut(r, eye, unit([foe.at[0], crown(foe) * 0.7 - 1.5, foe.at[2]])).focus, foe.id)
  assert.equal(callOut(r, eye, [0, 0, -1]), r)
})
test('a mission starts from the card where the trouble is, and pays once in full', () => {
  for (const id of ARENA_IDS) {
    let c = arrive(id)
    if (id === 'casino') c = row(c, 'The casino')
    c = row(c, 'Help with the')
    assert.equal(panelOf(c)!.title, RAIDS[id].title); assert.ok(panelOf(c)!.text.length <= 230, id)
    const inside = row(c, 'Go in')
    assert.equal(inside.raiding, id); assert.equal(panelOf(inside), null)
    assert.equal(stepCosmos(inside, { at: [500, 0, 0], busy: false, using: true, seconds: 5, luck: () => 0 }).cosmos, inside, 'the sky waits')
    const lost = lostRaid(inside), won = wonRaid(inside)
    assert.equal(lost.ledger, inside.ledger); assert.equal(panelOf(lost)!.text, RAIDS[id].lost)
    assert.equal(won.ledger.credits, NEW_LEDGER.credits + RAIDS[id].pay); assert.ok(has(won.ledger, 'raid-' + id)); assert.ok(panelOf(won)!.text.startsWith(RAIDS[id].thanks)); assert.ok(panelOf(won)!.text.length <= 230, id)
    assert.ok(raidPay(id, true) < raidPay(id, false))
  }
})
test('a mission off the board is paid as a bounty', () => {
  for (let board = 0; board < 8; board++) {
    const i = offers(board, 0).findIndex(o => o.kind === 'raid')
    if (i < 0) continue
    const ledger = take({ ...NEW_LEDGER, bounty: { ...NEW_LEDGER.bounty, board } }, i), b = bountyOf(ledger)!
    assert.ok(b.kind === 'raid'); assert.equal(bountyTarget(ledger), place(RAIDS[b.arena].where))
    const won = wonRaid({ ...newCosmos(ledger), raiding: b.arena })
    assert.equal(won.ledger.credits, NEW_LEDGER.credits + b.pay); assert.equal(won.ledger.bounty.done, 1); assert.equal(bountyOf(won.ledger), null)
  }
})
test('every place and everyone in it is a sound mesh a Quest can draw', () => {
  for (const id of ARENA_IDS) for (const [name, make] of Object.entries(arenaMakers(id))) {
    const m = make()
    assert.ok(m.indices.length / 3 < (name === 'place' ? 110_000 : 5000), id + ' ' + name + ' ' + m.indices.length / 3)
    assert.ok([...m.positions, ...m.normals, ...m.colors].every(Number.isFinite), id + ' ' + name)
  }
})
