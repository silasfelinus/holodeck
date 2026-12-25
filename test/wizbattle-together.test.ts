// WizBattle among people: the room service's side (wiz-hall.ts), the page's side
// (mirror.ts) and a line between them that is as slow, uneven and stubborn as
// asked, all on one clock that belongs to the test.
import assert from 'node:assert/strict'
import test from 'node:test'
import { AWAY_MS, MOST_TABLES, WIZ_BACKLOG, WizHall } from '../apps/room-service/wiz-hall.ts'
import type { WizLine } from '../apps/room-service/wiz-hall.ts'
import type { WizRoundReward } from '../apps/room-service/wiz-rewards.ts'
import { newBrain, think } from '../packages/wizbattle/bots.ts'
import type { Brain } from '../packages/wizbattle/bots.ts'
import { DT, HZ, Match, REWIND, still } from '../packages/wizbattle/match.ts'
import type { Input, WizEvent } from '../packages/wizbattle/match.ts'
import { Mirror } from '../packages/wizbattle/mirror.ts'
import { offerFor } from '../packages/wizbattle/mutations.ts'
import { dice, roll } from '../packages/wizbattle/random.ts'
import { TABLE_SETUP, follow, frameOf, packInput, parseWizSend, parseWizTell, sightOf, unpackInput } from '../packages/wizbattle/wire.ts'
import type { TableCard, TableSetup, TableView, WizTell } from '../packages/wizbattle/wire.ts'

const ROOM = 'room-a'
/** One way, in milliseconds: always, at most on top of that, and now and then a hold-up of everything behind it. */
type Road = { slow: number; uneven: number; stuck: number }
const NEAR: Road = { slow: 4, uneven: 3, stuck: 0 }, FAR: Road = { slow: 45, uneven: 25, stuck: 220 }

class World {
  time = 0
  readonly hall: WizHall
  readonly pages: Page[] = []
  private readonly d = dice(11)
  constructor() { this.hall = new WizHall(() => this.time, () => Math.floor(roll(this.d) * 2 ** 31)) }
  page(name: string, road = NEAR, more: Partial<WizLine> = {}) { const page = new Page(this, name, road, more); this.pages.push(page); return page }
  /** Every page at its own pace of pictures; the room service every four milliseconds. */
  run(ms: number, until?: () => boolean) {
    for (const end = this.time + ms; this.time < end; ) {
      this.time += 4
      this.hall.advance(4)
      for (const page of this.pages) page.tick(this.time)
      if (until?.()) return true
    }
    return !until
  }
}
class Page {
  hall: TableCard[] = []; table: TableView | null = null; refused: string[] = []; mirror: Mirror | null = null; events: WizEvent[] = []; starts = 0; heard = 0; bytes = 0
  play: (page: Page) => Input = page => still(page.me?.yaw)
  picks = true
  backlog = 0
  line: WizLine | null = null
  private readonly in: { at: number; text: string }[] = []
  private readonly out: { at: number; text: string }[] = []
  private readonly d: ReturnType<typeof dice>
  private drawn = 0
  readonly every: number
  readonly world: World; readonly name: string; readonly road: Road; readonly more: Partial<WizLine>
  brain: Brain
  constructor(world: World, name: string, road: Road, more: Partial<WizLine>) {
    this.world = world; this.name = name; this.road = road; this.more = more
    this.d = dice(name.length * 77 + name.charCodeAt(0)); this.brain = newBrain(name.charCodeAt(0), 1)
    this.every = name.length % 2 ? 1000 / 72 : 1000 / 60
    this.connect()
  }
  get me() { return this.mirror?.match.fighter(this.mirror.me) }
  connect() {
    const line: WizLine = { roomId: ROOM, actorId: this.name.charCodeAt(0), key: this.name, name: this.name, may: () => true, ...this.more, send: text => { this.bytes += text.length; this.post(this.in, text) }, buffered: () => this.backlog, close: () => { if (this.line === line) this.line = null } }
    this.line = line
    this.world.hall.enter(line)
  }
  drop() { const { line } = this; this.line = null; this.in.length = this.out.length = 0; this.mirror = null; if (line) this.world.hall.leave(line) }
  /** In order, always: what is behind something that is held up waits for it. */
  private post(queue: { at: number; text: string }[], text: string) {
    const { slow, uneven, stuck } = this.road, held = stuck && roll(this.d) < 0.004 ? stuck : 0
    queue.push({ text, at: Math.max(queue.at(-1)?.at ?? 0, this.world.time + slow + roll(this.d) * uneven + held) })
  }
  send(message: unknown) { this.post(this.out, JSON.stringify(message)) }
  tick(now: number) {
    while (this.out.length && this.out[0]!.at <= now) { const { text } = this.out.shift()!; if (this.line) this.world.hall.receive(this.line, text) }
    while (this.in.length && this.in[0]!.at <= now) this.hear(parseWizTell(JSON.parse(this.in.shift()!.text)))
    if (now - this.drawn < this.every) return
    const seconds = (now - this.drawn) / 1000
    this.drawn = now
    const { mirror } = this
    if (!mirror) return
    this.events.push(...mirror.advance(seconds, () => this.play(this)))
    const steps = mirror.steps()
    if (steps) this.send(steps)
    const f = this.me
    if (this.picks && f?.offer.length) this.send({ type: 'pick', round: mirror.match.state.round, choice: f.offer.length - 1 })
  }
  private hear(m: WizTell) {
    if (m.type === 'hall') this.hall = m.tables
    else if (m.type === 'table') { this.table = m.table; if (!m.table) this.mirror = null }
    else if (m.type === 'match') { this.mirror = new Mirror(m); this.starts++ }
    else if (m.type === 'no') this.refused.push(m.why)
    else { this.heard++; this.mirror?.hear(m) }
  }
}
/** Plays as a bot would, from nothing but what the page shows. */
const cunning = (skill: 'normal' | 'hard' = 'normal') => (page: Page): Input => { const f = page.me!; f.skill = skill; return think(page.mirror!.match, f, page.brain) }
const setup = (more: Partial<TableSetup> = {}): TableSetup => ({ ...TABLE_SETUP, ...more })
function together(names: [string, Road?][], more: Partial<TableSetup> = {}) {
  const world = new World(), pages = names.map(([name, road]) => world.page(name, road))
  pages[0]!.send({ type: 'open', setup: setup(more), coat: 0, device: 'screen' })
  world.run(200, () => pages.every(p => p.hall.length === 1))
  for (const p of pages.slice(1)) p.send({ type: 'join', table: p.hall[0]!.id, coat: 0, device: 'screen' })
  assert.ok(world.run(2000, () => pages.every(p => p.table?.people.length === pages.length)), 'everybody is at the table')
  return { world, pages, table: () => (world.hall as unknown as { tables: { match?: Match; phase: string }[] }).tables[0]! }
}

test('people on bad lines and bots play a whole match, every page sees it end the same, and everybody but the survivor grows each round', () => {
  const { world, pages, table } = together([['Ada', FAR], ['Bobby', NEAR], ['Cy', FAR]], { bots: 2, target: 5 })
  const rewards: WizRoundReward[] = []
  world.hall.onRoundReward = reward => { rewards.push(reward) }
  for (const p of pages) p.play = cunning('hard')
  assert.deepEqual(pages[0]!.table!.people.map(p => p.coat), [0, 1, 2], 'nobody looks like anybody else')
  pages[1]!.send({ type: 'start' })
  world.run(300)
  assert.deepEqual(pages[1]!.refused, ['host-only']); assert.equal(table().phase, 'lobby')
  pages[0]!.send({ type: 'start' })
  assert.ok(world.run(2000, () => pages.every(p => p.me?.alive)))
  const { match } = table() as { match: Match }
  assert.equal(match.state.fighters.length, 5)
  let furthest = 0, rounds = 0
  assert.ok(world.run(20 * 60_000, () => {
    if (match.state.round !== rounds) { rounds = match.state.round; for (const f of match.state.fighters) assert.equal(f.taken.length + f.score, rounds - 1, 'one for every round lost, none for one won') }
    for (const p of pages) if (p.me?.alive) { assert.ok(p.me.at.every(Number.isFinite)); furthest = Math.max(furthest, p.mirror!.lag) }
    return table().phase === 'over'
  }), 'it ends')
  world.run(1500)
  const [first] = match.standings()
  assert.equal(first!.score, 5)
  assert.ok(rewards.some(reward => reward.round < rounds && !reward.final), 'earlier rounds were awarded')
  assert.ok(rewards.some(reward => reward.round === rounds && reward.final), 'only a natural final qualifies for the bonus')
  assert.ok(rewards.every(reward => reward.final === (reward.round === rounds)))
  assert.ok(rewards.every(reward => !reward.champion || (reward.final && reward.wonRound && reward.roundWins === 5)))
  assert.ok(rewards.every(reward => reward.opponents >= 2 && reward.opponents <= 4), 'counted opponents are real bots or active humans')
  assert.equal(new Set(rewards.map(r => [r.userId, r.matchId, r.round].join('/'))).size, rewards.length)
  assert.ok(rewards.every(reward => pages.some(p => p.line?.actorId === reward.userId)), 'only participating humans earn packs')
  for (const p of pages) {
    assert.equal(p.table!.phase, 'over')
    assert.deepEqual(p.mirror!.match.standings().map(f => [f.name, f.score, f.splats, f.taken]), match.standings().map(f => [f.name, f.score, f.splats, f.taken]))
    assert.equal(p.mirror!.match.state.winner, first!.id)
    const count = (type: WizEvent['type']) => p.events.filter(e => e.type === type).length
    assert.equal(count('round'), rounds); assert.equal(count('over'), 1); assert.equal(count('fall'), match.state.fighters.reduce((n, f) => n + f.falls, 0))
    assert.ok(p.events.some(e => e.type === 'shot' && e.by === p.mirror!.me) && p.events.some(e => e.type === 'hit'))
  }
  assert.ok(match.state.fighters.filter(f => f.kind === 'human').reduce((n, f) => n + f.splats, 0) > 0, 'shots of people far away do hit')
  assert.ok(furthest < 60, 'nobody is a second ahead of what they see: ' + furthest)
})

/** Where two people stand for the next test: one shoots down a lane that the other runs across. */
function lane(match: Match) { for (const [i, f] of match.state.fighters.entries()) { f.health = 100; f.at = i ? [2, 0, 6] : [2, 0, 15]; f.velocity = [0, 0, 0]; f.safeUntil = 0 } }
const across = (step: number): Input => ({ ...still(0), move: [Math.floor(step / 55) % 2 ? 1 : -1, 0] })
/** Shoots at where the other will be, going by what is on show. */
function lead(match: Match, id: number): Input {
  const me = match.fighter(id)!, prey = match.state.fighters.find(f => f.id !== id)!, from = [me.at[0], me.at[1] + 1.35, me.at[2]] as const
  let soon = 0, way = [0, 0, 1]
  for (let i = 0; i < 4; i++) { way = [prey.at[0] + prey.velocity[0] * soon - from[0], prey.at[1] + 1 - from[1], prey.at[2] + prey.velocity[2] * soon - from[2]]; soon = Math.hypot(...way) / 44 }
  const far = Math.hypot(...way), aim = way.map(v => v / far) as [number, number, number]
  return { ...still(Math.atan2(aim[0], aim[2])), aim, muzzle: [0, 1.35, 0], fire: true }
}
test('a shot meets what its owner saw, however far away they play', () => {
  // The clock of the round stands still, and nobody runs out of health.
  const keep = (match: Match) => { match.state.startsAt = match.state.tick; for (const f of match.state.fighters) f.health = 100 }
  const alone = new Match({ seed: 5, arena: 'undergloop', target: 0, countdown: 0, fighters: [{ name: 'A', kind: 'human' }, { name: 'B', kind: 'human' }] }), [a, b] = alone.state.fighters
  alone.step(new Map()); lane(alone)
  let hits = 0, shots = 0
  for (let i = 0; i < HZ * 30; i++) { keep(alone); for (const e of alone.step(new Map([[a!.id, lead(alone, a!.id)], [b!.id, across(i)]]))) { if (e.type === 'hit') hits++; if (e.type === 'shot') shots++ } }
  const fair = hits / shots
  assert.ok(fair > 0.1)
  const from = (road: Road, distant = true) => {
    const { world, pages, table } = together([['Ada', road], ['Bobby', road]], { bots: 0, target: 0 })
    pages[0]!.send({ type: 'start' }); world.run(4000)
    const match = table().match!
    assert.ok(match.state.trail && match.state.trail.length <= REWIND)
    if (!distant) match.state.trail = null
    lane(match)
    let step = 0
    pages[0]!.play = p => lead(p.mirror!.match, p.mirror!.me); pages[1]!.play = () => across(step++)
    world.run(500)
    for (const p of pages) p.events = []
    world.run(30_000, () => { keep(match); return false })
    const count = (type: WizEvent['type']) => pages[1]!.events.filter(e => e.type === type).length
    // One press, one shot: what the page showed at once is not shown again when word of it comes.
    assert.ok(Math.abs(pages[0]!.events.filter(e => e.type === 'shot').length - count('shot')) < count('shot') * 0.08)
    return count('hit') / count('shot')
  }
  assert.ok(from(NEAR) > fair * 0.7); assert.ok(from({ slow: 60, uneven: 0, stuck: 0 }) > fair * 0.7); assert.ok(from(FAR) > fair * 0.4)
  assert.ok(from({ slow: 60, uneven: 0, stuck: 0 }, false) < fair * 0.3, 'without it they would have to guess')
})

test('somebody\'s own body answers at once and hardly ever has to be put right', () => {
  const { world, pages, table } = together([['Ada', { slow: 60, uneven: 10, stuck: 0 }], ['Bobby']], { bots: 0, target: 0 }), [ada] = pages as [Page]
  ada.send({ type: 'open', setup: setup(), coat: 0, device: 'screen' })
  pages[0]!.send({ type: 'start' }); world.run(4500)
  const match = table().match!, start = [...ada.me!.at], truth = match.fighter(ada.mirror!.me)!
  ada.play = () => ({ ...still(0.7), move: [0.6, 0.8] })
  world.run(60)
  assert.ok(Math.hypot(ada.me!.at[0] - start[0]!, ada.me!.at[2] - start[2]!) > 0.1 && Math.hypot(truth.at[0] - start[0]!, truth.at[2] - start[2]!) < 0.01, 'moving before the room service has heard of it')
  let worst = 0, step = 0
  ada.play = () => { step++; return { ...still(step / 40), move: [Math.sin(step / 40), Math.cos(step / 40)], jump: step % 90 < 5, dash: step % 200 < 5 } }
  world.run(20_000, () => { match.state.startsAt = match.state.tick; worst = Math.max(worst, Math.hypot(...(ada.mirror as unknown as { slip: number[] }).slip)); return false })
  assert.ok(worst < 0.4, 'put right by ' + worst)
  ada.play = () => still(0)
  world.run(1500)
  assert.ok(Math.hypot(ada.me!.at[0] - truth.at[0], ada.me!.at[1] - truth.at[1], ada.me!.at[2] - truth.at[2]) < 0.02, 'and both agree in the end')
})

test('a pushcart is on its owner\'s page where it is in the match', () => {
  const { world, pages, table } = together([['Ada', { slow: 60, uneven: 10, stuck: 0 }], ['Bobby']], { bots: 0, target: 0 }), [ada] = pages as [Page]
  ada.send({ type: 'open', setup: setup(), coat: 0, device: 'screen' })
  pages[0]!.send({ type: 'start' }); world.run(4500)
  const match = table().match!, truth = match.fighter(ada.mirror!.me)!
  truth.taken.push('pushcart'); truth.weapon = 'cart'
  let step = 0, worst = 0
  // Round and round and back and forth, pushing it all the while.
  ada.play = () => { const yaw = 2.4 * Math.sin(step++ / 70); return { ...still(yaw), aim: [Math.sin(yaw), 0, Math.cos(yaw)], move: [Math.sin(yaw), Math.cos(yaw)], fire: step % 90 < 60 } }
  world.run(1000)
  world.run(15_000, () => { match.state.startsAt = match.state.tick; for (const f of match.state.fighters) f.health = 100; worst = Math.max(worst, Math.hypot(...(ada.mirror as unknown as { slip: number[] }).slip)); return false })
  assert.ok(ada.me!.cartYaw !== null && worst < 0.4, 'put right by ' + worst)
  ada.play = () => still(1)
  world.run(5000)
  assert.ok(Math.abs(ada.me!.cartYaw! - truth.cartYaw!) < 0.01 && Math.abs(truth.cartYaw! - 1) < 0.02)
})

test('whoever flies, leaps, digs, licks or blinks does so at once on their own page, and is there in the match too', () => {
  const each: [string, (step: number) => Partial<Input>, string[]][] = [
    ['rocket-butt', step => ({ jump: step % 160 < 100 }), ['ignite']],
    ['frog-legs', step => ({ jump: step % 170 < 34 }), ['jump', 'bound']],
    ['burrow', step => ({ dash: step % 300 < 110 }), ['dive', 'surface']],
    ['grapple-tongue', step => ({ tongue: step % 200 < 4 }), ['tongue']],
    ['blink', step => ({ dash: step % 150 < 4 }), ['blink']],
  ]
  for (const [id, does, told] of each) {
    const { world, pages, table } = together([['Ada', { slow: 60, uneven: 10, stuck: 0 }], ['Bobby']], { bots: 0, target: 0 }), [ada, bobby] = pages as [Page, Page]
    pages[0]!.send({ type: 'start' }); world.run(4500)
    const match = table().match!, truth = match.fighter(ada.mirror!.me)!
    truth.taken.push(id)
    world.run(1500); ada.events.length = bobby.events.length = 0
    let step = 0, worst = 0
    ada.play = () => { const yaw = ++step / 90; return { ...still(yaw), aim: [Math.sin(yaw) * 0.94, 0.34, Math.cos(yaw) * 0.94], move: [Math.sin(yaw), Math.cos(yaw)], ...does(step) } }
    world.run(20_000, () => { match.state.startsAt = match.state.tick; for (const f of match.state.fighters) f.health = 100; worst = Math.max(worst, Math.hypot(...(ada.mirror as unknown as { slip: number[] }).slip)); return false })
    ada.play = () => still(1)
    world.run(4000)
    assert.ok(worst < 0.4, id + ' was put right by ' + worst)
    assert.ok(Math.hypot(...ada.me!.at.map((v, i) => v - truth.at[i]!)) < 0.02, id + ' ends where it ended')
    // Told once on either page, and as often on the one as on the other.
    for (const type of told) { const [mine, theirs] = [ada, bobby].map(p => p.events.filter(e => e.type === type && 'who' in e && e.who === truth.id).length) as [number, number]; assert.ok(theirs >= 3 && Math.abs(mine - theirs) <= 1, `${id} ${type}: ${mine} and ${theirs}`) }
  }
})

test('with the wildest powers up, everybody is still where they seem and as big as they seem', () => {
  const { world, pages, table } = together([['Ada', FAR], ['Bobby', NEAR]], { bots: 6, target: 0, patience: 10 })
  for (const p of pages) p.play = cunning('hard')
  pages[0]!.send({ type: 'start' }); world.run(1000)
  const { match } = table() as { match: Match }, d = dice(3), off: number[] = [], sizes = new Set<number>()
  for (const f of match.state.fighters) while (f.taken.length < 14) f.taken.push(offerFor(f.taken, d)[0]!)
  for (const p of pages) {
    const mirror = p.mirror as unknown as { self: { at: number[] } | null; round: number; correct: (...said: unknown[]) => void }, correct = mirror.correct.bind(mirror)
    mirror.correct = (...said) => { const was = mirror.self && [...mirror.self.at], { round } = mirror; correct(...said); if (was && mirror.self && mirror.round === round) off.push(Math.hypot(...was.map((v, i) => v - mirror.self!.at[i]!))) }
    p.bytes = 0
  }
  let holes = 0
  world.run(40_000, () => { for (const f of pages[0]!.mirror!.match.state.fighters) if (f.alive) sizes.add(Math.round(f.size * 10)); holes = Math.max(holes, pages[1]!.mirror!.match.state.holes.length); return false })
  off.sort((a, b) => a - b)
  // (One time in a hundred is somebody else's boot, drain or trapdoor, which no page can know of beforehand.)
  assert.ok(off.length > 500 && off[Math.floor(off.length * 0.95)]! < 0.1 && off[Math.floor(off.length * 0.99)]! < 0.7, 'put right by ' + off[Math.floor(off.length * 0.99)])
  assert.ok(sizes.size > 3 && holes > 0)
  for (const p of pages) assert.ok(p.bytes / 40 < 80_000, 'bytes a second: ' + p.bytes / 40)
})
test('nobody runs faster, shoots oftener or acts twice by sending more', () => {
  const { world, pages, table } = together([['Ada'], ['Bobby']], { bots: 0, target: 0 }), [ada] = pages as [Page]
  ada.send({ type: 'start' }); world.run(4500)
  const match = table().match!, me = match.fighter(ada.mirror!.me)!, line = ada.line!
  // By hand from here: far more steps than there is time for, many of them twice.
  ada.mirror!.steps = () => null
  world.run(400)
  const { hall } = world, step = packInput({ ...still(0), move: [0, 1], fire: true }), ticks = match.state.tick
  let seq = 10_000, moved = 0, was = [...me.at], fired = me.shots
  for (let i = 0; i < 100; i++) {
    const steps = Array(12).fill(step), message = JSON.stringify({ type: 'in', round: match.state.round, seq: seq += 12, view: 0, steps })
    hall.receive(line, message)
    if (i % 10 === 0) hall.receive(line, message)
    world.run(12); me.health = 100
    const go = Math.hypot(me.at[0] - was[0]!, me.at[2] - was[2]!)
    if (go < 5) moved += go
    was = [...me.at]
  }
  const seconds = (match.state.tick - ticks) * DT
  assert.ok(moved <= 8.6 * (seconds + 0.3), `${moved} m in ${seconds} s`)
  assert.ok(me.shots - fired <= 5.5 * seconds + 2)
  assert.throws(() => { for (let i = 0; i < 400; i++) hall.receive(line, '{"type":"coat","coat":1}') }, /Too many/)
  for (const bad of ['{', '{"type":"win"}', '{"type":"start","now":true}', '{"type":"pick","round":1,"choice":3}', '{"type":"in","round":1,"seq":1,"view":0,"steps":[[1,2]]}', JSON.stringify({ type: 'open', setup: { ...TABLE_SETUP, bots: 40 }, coat: 0 })]) assert.throws(() => parseWizSend(JSON.parse(bad)))
})

test('a choice counts once, for its own round, and somebody who does not choose has the first taken for them', () => {
  const { world, pages, table } = together([['Ada'], ['Bobby']], { bots: 0, target: 0, patience: 10 }), [ada, bobby] = pages as [Page, Page]
  ada.picks = bobby.picks = false
  ada.send({ type: 'start' }); world.run(4500)
  const match = table().match!, b = match.fighter(bobby.mirror!.me)!
  const out = () => { b.safeUntil = 0; b.health = 0.01; b.burnUntil = match.state.tick + 30; b.burnRate = 60; b.burnBy = ada.mirror!.me; world.run(400) }
  out()
  assert.equal(match.state.phase, 'won'); assert.equal(b.offer.length, 3); assert.deepEqual(match.fighter(ada.mirror!.me)!.offer, [])
  assert.deepEqual(bobby.me!.offer, b.offer)
  const wanted = b.offer[1]!, pick = { type: 'pick', round: 1, choice: 1 }
  bobby.send(pick); bobby.send(pick); bobby.send({ type: 'pick', round: 1, choice: 0 })
  ada.send(pick)
  assert.ok(world.run(4000, () => match.state.round === 2))
  assert.deepEqual(b.taken, [wanted]); assert.deepEqual(match.fighter(ada.mirror!.me)!.taken, [])
  world.run(2500); out()
  // Word of the last round's choice comes again, late.
  bobby.send(pick); world.run(3000)
  assert.equal(b.offer.length, 3)
  const first = b.offer[0]!
  assert.ok(bobby.mirror!.match.hurry < 8 && bobby.mirror!.match.hurry > 5, 'the page can say how long is left: ' + bobby.mirror!.match.hurry)
  assert.ok(!world.run(5000, () => match.state.round === 3)); assert.ok(world.run(4000, () => match.state.round === 3))
  assert.deepEqual(b.taken, [wanted, first])
})

test('a dropped line: a bot carries on in their body, and they have it back when they return', () => {
  const { world, pages, table } = together([['Ada'], ['Bobby', FAR]], { bots: 1, target: 0 }), [ada, bobby] = pages as [Page, Page]
  for (const p of pages) p.play = cunning()
  ada.send({ type: 'start' }); world.run(20_000)
  const match = table().match!, id = bobby.mirror!.me
  bobby.drop(); world.run(100)
  assert.equal(match.fighter(id)!.kind, 'bot'); assert.equal(match.fighter(id)!.here, true)
  assert.deepEqual(ada.table!.people.map(p => p.here), [true, false])
  world.run(30_000)
  const { taken, score } = match.fighter(id)!
  bobby.connect(); world.run(600)
  assert.equal(bobby.mirror!.me, id); assert.equal(match.fighter(id)!.kind, 'human')
  assert.ok(bobby.me!.taken.length >= taken.length && bobby.me!.score >= score)
  assert.equal(bobby.table!.you, 2)
  const rounds = match.state.round
  assert.ok(world.run(200_000, () => match.state.round > rounds + 1), 'and play on')
  assert.equal(bobby.mirror!.match.state.round >= rounds, true)
  // The one who opened it drops for good: the other runs it now, and in the end nobody keeps the place.
  ada.drop(); world.run(1000)
  assert.equal(bobby.table!.host, bobby.table!.you)
  world.run(AWAY_MS + 1000)
  assert.deepEqual(bobby.table!.people.map(p => p.name), ['Bobby']); assert.equal(match.fighter(1)!.here, false)
  bobby.send({ type: 'leave' }); world.run(300)
  assert.equal(bobby.table, null); assert.equal(world.hall.busy, false)
})

test('coming to a match under way, and leaving one', () => {
  const { world, pages, table } = together([['Ada'], ['Bobby']], { bots: 6, target: 0, skill: 'hard' }), [ada, bobby] = pages as [Page, Page]
  for (const p of pages) p.play = cunning()
  ada.send({ type: 'start' }); world.run(1000)
  const match = table().match!, here = () => match.state.fighters.filter(f => f.here)
  assert.equal(here().length, 8)
  assert.ok(world.run(600_000, () => match.state.round === 6 && match.state.phase === 'live'))
  const cy = world.page('Cy'); cy.play = cunning(); world.run(100)
  assert.deepEqual(cy.hall.map(t => [t.host, t.people, t.phase, t.full]), [['Ada', 2, 'match', false]])
  cy.send({ type: 'join', table: cy.hall[0]!.id, coat: 0, device: 'screen' }); world.run(400)
  const f = match.fighter(cy.mirror!.me)!, middle = here().filter(o => o !== f).map(o => o.taken.length).sort((a, b) => a - b)
  assert.equal(here().length, 8, 'a bot gave up its place')
  assert.ok(!f.alive && !f.offer.length && cy.me!.alive === false && f.taken.length >= middle[0]! && f.taken.length <= middle.at(-1)! && f.taken.length > 0, 'grown about as much as the others')
  assert.ok(world.run(200_000, () => match.state.round === 7 && match.state.phase === 'live')); world.run(300)
  assert.ok(f.alive || f.falls > 0)
  // Gone in the middle of it: what they won stands, and they may come back to it.
  bobby.send({ type: 'leave' }); world.run(300)
  const left = match.state.fighters[1]!, { taken, score } = left
  assert.equal(left.here, false); assert.equal(bobby.table, null); assert.equal(here().length, 7)
  bobby.send({ type: 'join', table: bobby.hall[0]!.id, coat: 3, device: 'screen' }); world.run(300)
  assert.equal(bobby.mirror!.me, left.id); assert.deepEqual([left.here, left.kind, left.taken, left.score], [true, 'human', taken, score])
  ada.send({ type: 'end' }); world.run(1000)
  for (const p of [ada, bobby, cy]) { assert.equal(p.table!.phase, 'over'); assert.equal(p.mirror!.match.state.phase, 'over'); assert.equal(p.events.filter(e => e.type === 'over').length, 1) }
  // Again, with everybody equal.
  ada.send({ type: 'start' }); world.run(2000)
  assert.ok([ada, bobby, cy].every(p => p.me!.alive && !p.me!.taken.length && p.table!.phase === 'match'))
  assert.equal(cy.starts, 2)
})

test('matches are only seen and joined from their own room, and no more are opened than this machine can run', () => {
  const world = new World(), ada = world.page('Ada'), other = world.page('Eve', NEAR, { roomId: 'room-b' }), told: [string, number][] = []
  world.hall.onChange = (room, tables) => told.push([room, tables.length])
  ada.send({ type: 'open', setup: setup({ bots: 0 }), coat: 2, device: 'screen' }); world.run(100)
  assert.deepEqual(told, [['room-a', 1]]); assert.deepEqual(other.hall, [])
  other.send({ type: 'join', table: ada.hall[0]!.id, coat: 0, device: 'screen' }); world.run(100)
  assert.deepEqual(other.refused, ['gone']); assert.equal(other.table, null)
  ada.send({ type: 'start' }); world.run(100)
  assert.deepEqual(ada.refused, ['lonely'], 'nobody to fight')
  const more = ['Fay', 'Gus', 'Hal', 'Ida'].map(name => { const p = world.page(name); p.send({ type: 'open', setup: setup(), coat: 0, device: 'screen' }); return p })
  world.run(200)
  assert.equal(ada.hall.length, MOST_TABLES); assert.deepEqual(more.at(-1)!.refused, ['busy'])
  // The same account on two devices is two contestants; the same page twice is one.
  const twin = world.page('Ada', NEAR, { key: 'another' }); world.run(50)
  twin.send({ type: 'join', table: ada.table!.id, coat: 2, device: 'screen' }); world.run(100)
  assert.deepEqual(ada.table!.people.map(p => [p.name, p.coat]), [['Ada', 2], ['Ada 2', 3]])
  const again = world.page('Ada', NEAR, { key: 'another' }); world.run(100)
  assert.equal(twin.line, null); assert.deepEqual(ada.table!.people.map(p => p.name), ['Ada'], 'nobody waits for a page that is gone before a match has begun')
  world.hall.deny(ada.line!); world.run(100)
  assert.equal(again.hall.length, MOST_TABLES - 1)
})

test('a page that cannot keep up is left out and shown everything afresh, and only what changed is sent to the others', () => {
  const { world, pages, table } = together([['Ada'], ['Bobby']], { bots: 6, target: 0, skill: 'hard' }), [ada, bobby] = pages as [Page, Page]
  for (const p of pages) p.play = cunning()
  ada.send({ type: 'start' }); world.run(6000)
  bobby.backlog = WIZ_BACKLOG + 1
  const had = bobby.heard, sent = ada.bytes
  world.run(3000)
  assert.ok(bobby.heard - had <= 1); assert.ok((ada.bytes - sent) / 3 < 120_000, `${(ada.bytes - sent) / 3} bytes a second`)
  bobby.backlog = 0; world.run(500)
  const { match } = table() as { match: Match }
  assert.deepEqual(bobby.mirror!.match.state.fighters.map(f => [f.id, f.taken]), match.state.fighters.map(f => [f.id, f.taken])); assert.ok(bobby.mirror!.fresh)
  assert.ok(!('seed' in bobby.mirror!.match.state) || bobby.mirror!.match.state.seed === 0); assert.deepEqual(bobby.mirror!.match.state.brains, {})
})

test('what is sent is what is seen: frames add up to the match, and an input survives its packing', () => {
  const match = new Match({ seed: 9, arena: 'undergloop', target: 0, countdown: 0, fighters: Array.from({ length: 6 }, (_, i) => ({ name: 'Bot ' + i, kind: 'bot' as const, skill: 'hard' as const })) })
  for (const f of match.state.fighters) f.taken = ['gelatinous-cube', 'mouth-trap']
  let planted = 0
  let was = sightOf(match), seen = follow(null, JSON.parse(JSON.stringify(frameOf(null, was, 0, []))))
  for (let i = 1; i <= 3600; i++) {
    match.step(new Map())
    if (i % 2) continue
    const now = sightOf(match)
    seen = follow(seen, JSON.parse(JSON.stringify(frameOf(was, now, i, []))))
    was = now
    planted = Math.max(planted, now.cubes.size && now.traps.size)
    const all = (sight: typeof now) => JSON.parse(JSON.stringify([sight.all, ...(['fighters', 'shots', 'mines', 'turrets', 'puddles', 'holes', 'cubes', 'traps'] as const).map(list => [...sight[list]])]))
    if (i % 100 === 0) assert.deepEqual(all(seen!), all(now))
  }
  assert.ok(planted > 0)
  assert.ok(!JSON.stringify(frameOf(null, was, 0, [])).includes('"dice"'))
  const input: Input = { ...still(9), move: [0.6, -0.8], pitch: -0.4, aim: [0.36, 0.48, 0.8], muzzle: [0.2, 1.4, -0.3], fire: true, dash: true, weapon: 'needle', nudge: [0.02, -0.01] }, back = unpackInput(JSON.parse(JSON.stringify(packInput(input))))
  assert.ok(Math.abs(Math.sin(back.yaw) - Math.sin(9)) < 1e-3); assert.deepEqual({ ...back, yaw: 9 }, input)
})

test('a match can be for headsets only or for screens only, and whoever changes over is told', () => {
  const world = new World(), ada = world.page('Ada'), bobby = world.page('Bobby'), cy = world.page('Cy')
  ada.send({ type: 'open', setup: setup({ open: 'headset' }), coat: 0, device: 'headset' }); world.run(200)
  assert.equal(bobby.hall[0]!.open, 'headset')
  bobby.send({ type: 'join', table: bobby.hall[0]!.id, coat: 1, device: 'screen' }); cy.send({ type: 'join', table: cy.hall[0]!.id, coat: 2, device: 'headset' }); world.run(200)
  assert.deepEqual([bobby.refused, bobby.table, ada.table!.people.map(p => [p.name, p.device])], [['headset-only'], null, [['Ada', 'headset'], ['Cy', 'headset']]])
  // Nobody shuts themselves out.
  ada.send({ type: 'set', setup: setup({ open: 'screen' }) }); world.run(200)
  assert.deepEqual([ada.refused, ada.table!.setup.open], [['screen-only'], 'headset'])
  // A headset taken off, in a match for headsets.
  cy.send({ type: 'device', device: 'screen' }); world.run(200)
  assert.deepEqual([cy.table, cy.refused, ada.table!.people.length], [null, ['headset-only'], 1])
  // Open to everybody, everybody comes in; and out again once it is not.
  ada.send({ type: 'set', setup: setup({ open: 'any' }) }); world.run(100)
  bobby.send({ type: 'join', table: bobby.hall[0]!.id, coat: 1, device: 'screen' }); world.run(200)
  assert.equal(ada.table!.people.length, 2)
  ada.send({ type: 'set', setup: setup({ open: 'headset' }) }); world.run(200)
  assert.deepEqual([bobby.table, ada.table!.people.length], [null, 1])
})

test('somebody in a headset, somebody at a desk, somebody with thumbs and bots fight it out by one set of rules', () => {
  const { world, pages, table } = together([['Ada'], ['Bobby', FAR], ['Cy']], { bots: 2, target: 5, skill: 'hard', patience: 10 }), [ada, bobby, cy] = pages as [Page, Page, Page]
  for (const p of pages) p.play = cunning('hard')
  // The headset leans and steps and holds its hand out; the thumbs push half way. Both as far as any page could say.
  const { play } = ada, thumbs = cy.play
  ada.play = page => { const i = play(page); return { ...i, muzzle: [i.aim[0] * 9, 40, i.aim[2] * 9], nudge: [9, -9] } }
  cy.play = page => { const i = thumbs(page); return { ...i, move: [i.move[0] * 0.6, i.move[1] * 0.6] } }
  ada.send({ type: 'start' })
  let furthest = 0
  const { match } = (world.run(300), table() as { match: Match }), me = match.fighter(ada.mirror!.me)!
  for (let i = 0; i < 900 && match.state.phase !== 'over'; i++) {
    world.run(1000)
    for (const s of match.state.shots) if (s.owner === me.id && s.born >= match.state.tick - 1) furthest = Math.max(furthest, Math.hypot(s.at[0] - me.at[0], s.at[2] - me.at[2]))
  }
  assert.equal(match.state.phase, 'over', 'a whole match'); assert.ok(match.state.winner !== null)
  assert.ok(furthest < 6, `a shot began ${furthest} m from its owner`)
  world.run(500)
  for (const p of [ada, bobby, cy]) assert.equal(p.mirror!.match.state.winner, match.state.winner, p.name + ' saw the same end')
})

test('only active signed-in seats get a round receipt, and host End Match grants no final bonus', () => {
  const { world, pages, table } = together([['Ada', NEAR], ['Idle', NEAR]], { bots: 0, target: 5 })
  const rewards: WizRoundReward[] = []
  world.hall.onRoundReward = row => { rewards.push(row) }
  pages[0]!.play = cunning('hard')
  pages[0]!.send({ type: 'start' })
  assert.ok(world.run(60_000, () => rewards.length > 0), 'active fighter completed a round')
  assert.ok(rewards.every(row => row.userId === pages[0]!.line!.actorId && !row.final))
  const counted = rewards.length
  pages[0]!.send({ type: 'end' })
  assert.ok(world.run(1500, () => table().phase === 'over'))
  assert.equal(rewards.length, counted)
})
