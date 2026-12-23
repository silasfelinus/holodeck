import assert from 'node:assert/strict'
import { test } from 'node:test'
import { campMesh, craftMesh, CREATURE_MAKERS, creatureMesh, depositMesh, IONE_EYES, ioneEyeMesh, ioneMesh, ottomanMesh } from '../packages/space-couch/cast.ts'
import { deal, dieWins, hit, payout, roll, shoe, stand, total } from '../packages/space-couch/casino.ts'
import type { Card } from '../packages/space-couch/casino.ts'
import { apply, inReach, landed, newCosmos, panelOf, press, prompt, shakeOff, stepCosmos } from '../packages/space-couch/cosmos.ts'
import type { Cosmos } from '../packages/space-couch/cosmos.ts'
import { ENCOUNTERS } from '../packages/space-couch/encounters.ts'
import { CREATURES, DEPOSITS, IONE, PLACES, place, stopFor } from '../packages/space-couch/finds.ts'
import { affords, carried, give, has, MINERALS, NEW_LEDGER, readLedger, room, speedOf, UPGRADES, writeLedger } from '../packages/space-couch/ledger.ts'
import type { Ledger, Mineral } from '../packages/space-couch/ledger.ts'
import { FIRST_FLIGHT, WORLDS } from '../packages/space-couch/places.ts'
import { met, offered, quest, QUESTS, questTarget } from '../packages/space-couch/quests.ts'
import { seeded } from '../packages/space-couch/sculpt.ts'
import type { MeshData, Vec3 } from '../packages/space-couch/sculpt.ts'
import { autopilot, flyStep } from '../packages/space-couch/voyage.ts'
import { VISITS } from '../packages/space-couch/wander.ts'

const gap = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
const FAR: Vec3 = [150, 20, -200]
const bodies = [...WORLDS, ...IONE.bodies]
const say = (c: Cosmos, label: string, luck = 0.4): Cosmos => {
  const rows = panelOf(c)?.rows ?? [], i = rows.findIndex(r => r.label.startsWith(label))
  assert.ok(i >= 0, `no "${label}" among ${rows.map(r => r.label).join(' / ')}`)
  assert.ok(!rows[i]!.off, label + ' can be pressed')
  return press(c, i, () => luck)
}
const wait = (c: Cosmos, at: Vec3, seconds: number, more: { busy?: boolean; using?: boolean; luck?: () => number } = {}) => {
  const happened: string[] = []
  for (let t = 0; t < seconds; t += 0.05) { const step = stepCosmos(c, { at, busy: more.busy ?? false, using: more.using ?? false, seconds: 0.05, luck: more.luck ?? (() => 0.3) }); c = step.cosmos; happened.push(...step.happened) }
  return { c, happened }
}
const atBar = (ledger: Ledger) => wait(newCosmos(ledger), place('serendipity')!.at, 0.1).c
const rich = (over: Partial<Ledger> = {}): Ledger => ({ ...NEW_LEDGER, credits: 5000, cargo: { springsteel: 30, velvetite: 30, lumenite: 30, lint: 9, ice: 9 }, ...over })

test('the notebook survives a round trip, and nonsense in it never stops play', () => {
  const ledger = { ...rich(), scans: ['ibis'], flags: ['sign'], quests: { done: ['glass'], active: 'itch', count: 0 } }
  assert.deepEqual(readLedger(writeLedger(ledger)), ledger)
  for (const odd of [null, '', '{', '[]', '7', '{"credits":"lots","cargo":[1],"levels":{"springs":99,"autopilot":-4},"flags":[3,"a"]}']) {
    const read = readLedger(odd)
    assert.ok(read.credits >= 0); assert.ok(read.levels.springs <= 3 && read.levels.autopilot >= 0)
  }
})

test('minerals and shy creatures are where a couch can get at them', () => {
  for (const it of [...DEPOSITS, ...CREATURES]) {
    for (const w of bodies) assert.ok(gap(it.at, w.at) > w.radius + 0.6, `${it.id} is clear of ${JSON.stringify(w.at)}`)
    for (const other of [...ENCOUNTERS, ...PLACES]) assert.ok(gap(it.at, other.at) > 3, `${it.id} is not on top of ${other.id}`)
  }
  assert.equal(new Set([...DEPOSITS, ...CREATURES].map(x => x.id)).size, DEPOSITS.length + CREATURES.length)
  for (const mineral of Object.keys(MINERALS) as Mineral[]) if (mineral !== 'ice') assert.ok(DEPOSITS.some(d => d.mineral === mineral))
})

test('the autopilot reaches everywhere worth going, round Ione and the planets', () => {
  for (const pace of [1, 2]) for (const stop of [...ENCOUNTERS, ...PLACES, ...DEPOSITS.map(d => ({ ...d, reach: 11 }))]) {
    const to = stopFor(stop)
    let flight = FIRST_FLIGHT, there = false
    for (let t = 0; t < 60 && !there; t += 1 / 30) { const pilot = autopilot(flight, [to.at[0], to.at[1] - 1.6, to.at[2]], to.reach * 0.75, bodies); there = pilot.there; flight = flyStep(flight, pilot, 1 / 30, bodies, pace) }
    assert.ok(there, stop.id)
    assert.ok(gap(flight.at, stop.at) < stop.reach, stop.id + ' speaks up when the couch stops')
  }
})

test('holding on mines a seam once, fills the hold no further than it goes, and it grows back at home', () => {
  const seam = DEPOSITS[0]!
  assert.equal(inReach(newCosmos(), seam.at)?.it.id, seam.id)
  assert.match(prompt(newCosmos(), seam.at, 'Hold F') ?? '', /Hold F to mine Springsteel/)
  let { c, happened } = wait(newCosmos(), seam.at, 1, { using: true })
  assert.equal(happened.length, 0); assert.ok(c.work!.done > 0.3)
  c = wait(c, seam.at, 0.1).c
  assert.equal(c.work, null, 'letting go starts again')
  ;({ c, happened } = wait(c, seam.at, 3, { using: true }))
  assert.deepEqual(happened, ['mined']); assert.equal(c.ledger.cargo.springsteel, 2); assert.deepEqual(c.mined, [seam.id])
  assert.deepEqual(landed(c).mined, []); assert.equal(landed(c).ledger, c.ledger)
  const full = wait(newCosmos(give(NEW_LEDGER, { springsteel: 8 })), seam.at, 2.4, { using: true })
  assert.ok(full.happened.includes('full')); assert.equal(carried(full.c.ledger), room(full.c.ledger)); assert.deepEqual(full.c.mined, [])
})

test('scanning a shy creature pays once and counts towards the job in hand', () => {
  const [first, second] = CREATURES
  let c = say(say(say(atBar(give(NEW_LEDGER, {})), 'Ask Vox'), 'The regulars'), 'I will do it')
  assert.equal(c.ledger.quests.active, 'regulars'); assert.equal(questTarget(c.ledger, []), null)
  c = say(c, 'Fly on')
  for (const it of [first!, second!]) { const step = wait(c, it.at, 3, { using: true }); assert.ok(step.happened.includes('scanned'), it.id); c = step.c }
  assert.equal(c.ledger.scans.length, 2); assert.equal(c.ledger.credits, NEW_LEDGER.credits + first!.pays + second!.pays)
  assert.ok(met(c.ledger, quest('regulars')!)); assert.equal(inReach(c, first!.at), null)
  c = wait(c, place('serendipity')!.at, 0.1).c
  c = say(c, 'Finish: The regulars')
  assert.deepEqual(c.ledger.quests, { done: ['regulars'], active: null, count: 0 })
})

test('a visitor turns up after some quiet flying, waits for an answer, and does not chase', () => {
  let { c, happened } = wait(newCosmos(), FAR, 40)
  assert.deepEqual(happened, ['coming', 'arrived']); assert.equal(c.visitor?.stage, 'here')
  assert.ok(panelOf(c)!.rows.length === 3)
  const gone = wait(shakeOff(c), FAR, 5).c
  assert.equal(gone.visitor, null); assert.equal(gone.ledger, c.ledger, 'flying off costs nothing')
  c = press(c, panelOf(c)!.rows.findIndex(r => !r.off), () => 0.2)
  assert.equal(panelOf(c)!.rows.length, 1); c = say(c, 'Fly on')
  assert.equal(c.visitor?.stage, 'going')
  assert.equal(wait(newCosmos(), FAR, 60, { busy: true }).c.visitor, null, 'nobody interrupts')
})

test('every visit can be answered by anyone, and every answer leaves a sound ledger', () => {
  for (const v of VISITS) for (const ledger of [NEW_LEDGER, { ...NEW_LEDGER, credits: 0 }, rich({ flags: ['medicine', 'deed'] })]) {
    assert.ok(v.answers.some(a => !a.bar?.(ledger)), v.id + ' always has a way out')
    for (const a of v.answers) if (!a.bar?.(ledger)) for (const luck of [0, 0.35, 0.7, 0.99]) {
      const o = a.does(ledger, luck), after = apply(ledger, o)
      assert.ok(o.reply.length > 10 && o.reply.length < 230, v.id); assert.ok(after.credits >= 0, `${v.id}: ${a.label}`)
      assert.ok(Object.values(after.cargo).every(n => n >= 0)); assert.ok(Object.values(after.standing).every(n => Math.abs(n) <= 5))
    }
  }
})

test('the medicine can be brought home to the camp', () => {
  let c = newCosmos(apply(NEW_LEDGER, { reply: '', flag: 'medicine' }))
  assert.equal(questTarget(c.ledger, []), place('camp'))
  c = wait(c, place('camp')!.at, 0.1).c
  c = say(c, 'Hand over the medicine')
  assert.ok(has(c.ledger, 'medicine-home') && !has(c.ledger, 'medicine')); assert.ok(c.ledger.standing.refugees >= 3)
})

test('every upgrade can be bought to its last level, and never for less than it costs', () => {
  let c = say(atBar(rich({ cargo: { springsteel: 99, velvetite: 99, lumenite: 99, lint: 99, ice: 99 } })), 'Upgrades')
  for (let page = 0; page < Math.ceil(UPGRADES.length / 3); page++) {
    for (let row = 0; row < panelOf(c)!.rows.length - 2; row++) for (let i = 0; i < 4; i++) { const before = c.ledger; c = press(c, row, () => 0); assert.ok(c.ledger === before || c.ledger.credits < before.credits) }
    c = say(c, 'More')
  }
  for (const u of UPGRADES) assert.equal(c.ledger.levels[u.id], u.levels.length, u.name)
  assert.equal(speedOf(c.ledger), 2)
  const poor = press(say(atBar(NEW_LEDGER), 'Upgrades'), 0, () => 0)
  assert.equal(poor.ledger.levels.autopilot, 0); assert.match(poor.word ?? '', /It costs/)
})

test('all the jobs can be done in turn, and the deed is a real choice', () => {
  const play = (last: string) => {
    let c = newCosmos(rich())
    for (let turn = 0; turn < 12 && QUESTS.some(q => !c.ledger.quests.done.includes(q.id)); turn++) {
      c = atBar({ ...c.ledger, credits: 5000 })
      const q = offered(c.ledger).filter(x => x.by === 'Vox')[0] ?? offered(c.ledger)[0]!
      if (q.by === 'Vox') c = say(say(say(c, 'Ask Vox'), q.title), 'I will do it')
      else c = say(say(carried(c.ledger) ? { ...c, menu: 'ione' } : say(c, 'Talk to Ione'), 'Ask'), 'I will do it')
      assert.equal(c.ledger.quests.active, q.id)
      if (q.goal.kind === 'scan') c = { ...c, ledger: { ...c.ledger, quests: { ...c.ledger.quests, count: q.goal.count } } }
      if (q.goal.kind === 'win') { const goal = q.goal.count; c = { ...c, menu: 'tables' }; for (let i = 0; i < 60 && c.ledger.quests.count < goal; i++) { c = say(c, 'Blackjack, 5', (i * 0.137) % 1); while (panelOf(c)!.rows[0]!.label === 'Hit') c = say(c, 'Stand'); c = say(c, 'Leave the table') } assert.ok(met(c.ledger, q)) }
      if (q.goal.kind === 'go') { c = { ...c, menu: null }; const to = questTarget(c.ledger, [])!; c = wait(c, to.at, 0.2, { busy: true }).c; assert.deepEqual(questTarget(c.ledger, []), place('serendipity')) }
      c = atBar(c.ledger)
      if (q.id === 'deed') c = say({ ...c, menu: 'ione' }, last)
      else c = say(q.by === 'Ione' ? { ...c, menu: 'ione' } : c, 'Finish')
      assert.ok(c.ledger.quests.done.includes(q.id), q.id)
    }
    assert.equal(c.ledger.quests.done.length, QUESTS.length)
    return c.ledger
  }
  assert.ok(has(play('Give it to Ione'), 'ione-free')); assert.ok(has(play('Read it out'), 'ione-free'))
  const sold = play('Take the envelope')
  assert.ok(has(sold, 'deed-sold') && !has(sold, 'ione-free'))
})

test('blackjack is played by the usual rules', () => {
  const cards = (...ranks: number[]): Card[] => [...ranks.map(rank => ({ rank, suit: 0 })), ...Array.from({ length: 20 }, () => ({ rank: 1, suit: 1 }))]
  assert.deepEqual(total(cards(0, 12).slice(0, 2)), { points: 21, soft: true })
  assert.deepEqual(total([{ rank: 0, suit: 0 }, { rank: 0, suit: 1 }, { rank: 9, suit: 2 }]), { points: 12, soft: false })
  const natural = deal(20, cards(0, 5, 12, 5)); assert.equal(natural.over, 'blackjack'); assert.equal(payout(natural), 50)
  assert.equal(deal(20, cards(0, 0, 12, 12)).over, 'push')
  const bust = hit(deal(10, cards(9, 5, 9, 5, 9))); assert.equal(bust.over, 'bust'); assert.equal(payout(bust), 0)
  const stood = stand(deal(10, cards(9, 9, 9, 6))); assert.equal(stood.dealer.length, 2, 'stands on seventeen'); assert.equal(stood.over, 'won'); assert.equal(payout(stood), 20)
  assert.equal(new Set(shoe(seeded(4)).map(c => c.rank + '/' + c.suit)).size, 52)
  const random = seeded(9); let up = 0; for (let i = 0; i < 6000; i++) if (dieWins(roll(random))) up++
  assert.ok(Math.abs(up / 6000 - 0.5) < 0.03)
})

test('whatever is pressed, in any order, nobody is stuck, in debt, or shown more than the card holds', () => {
  const random = seeded(2026)
  for (let game = 0; game < 40; game++) {
    let c = newCosmos(game % 2 ? rich() : NEW_LEDGER)
    for (let i = 0; i < 250; i++) {
      const spot = PLACES[Math.floor(random() * 3)]?.at ?? FAR
      if (!panelOf(c)) c = wait({ ...c, shy: null }, random() < 0.6 ? spot : FAR, random() < 0.3 ? 30 : 0.1, { luck: random }).c
      const panel = panelOf(c)
      if (!panel) continue
      assert.ok(panel.rows.length <= 8 && panel.rows.some(r => !r.off), panel.key)
      assert.ok(panel.text.length < (panel.rows.length > 4 ? 240 : 260), `${panel.key}: ${panel.text.length} "${panel.text}"`)
      for (const r of panel.rows) assert.ok(r.label.length <= 34, r.label)
      c = press(c, Math.floor(random() * panel.rows.length), random)
      assert.ok(c.ledger.credits >= 0 && carried(c.ledger) <= Math.max(room(c.ledger), 120)); assert.deepEqual(readLedger(writeLedger(c.ledger)), c.ledger)
    }
  }
  assert.ok(affords(NEW_LEDGER, { credits: 20 }))
})

test('everyone out there is whole, and light enough for a headset', () => {
  const sound = (name: string, mesh: MeshData, most: number) => {
    assert.ok([mesh.positions, mesh.normals, mesh.colors].every(list => list.every(Number.isFinite)), name + ' is finite')
    assert.ok(mesh.indices.length / 3 <= most, `${name}: ${mesh.indices.length / 3} triangles`)
  }
  sound('Ione', ioneMesh(), 40000); sound('an eye', ioneEyeMesh(), 3000); sound('the camp', campMesh(), 28000); sound('ottoman', ottomanMesh(), 3000)
  for (const c of CREATURES) { assert.ok(CREATURE_MAKERS[c.id], c.id); sound(c.id, creatureMesh(c.id), 4500) }
  for (const craft of ['loveseat', 'cruiser', 'shuttle', 'vending'] as const) sound(craft, craftMesh(craft), 12000)
  for (const mineral of Object.keys(MINERALS) as Mineral[]) if (mineral !== 'ice') sound(mineral, depositMesh(mineral), 8000)
  assert.equal(IONE_EYES.length, 2)
})
