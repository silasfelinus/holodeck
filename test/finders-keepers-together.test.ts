import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { GameRecords } from '../apps/room-service/game-records.ts'
import { AWAY_MS, HuntHall } from '../apps/room-service/hunt-hall.ts'
import type { HuntDetail } from '../apps/room-service/hunt-hall.ts'
import type { LiveLine } from '../apps/room-service/live-games.ts'
import type { Vec3 } from '../packages/finders-keepers/contract.ts'
import { over, populate } from '../packages/finders-keepers/place.ts'
import { counts, jobOf, pointsFor, replay } from '../packages/finders-keepers/records.ts'
import type { Job, Receipt } from '../packages/finders-keepers/records.ts'
import { dice } from '../packages/finders-keepers/seed.ts'
import { Shift } from '../packages/finders-keepers/shift.ts'
import { playSpace, together, walks } from '../packages/finders-keepers/space.ts'
import type { PlaySpace } from '../packages/finders-keepers/space.ts'
import type { Turn } from '../packages/finders-keepers/turn.ts'
import { inRange, parseHuntSend, parseHuntTell } from '../packages/finders-keepers/wire.ts'
import type { HuntSend, HuntTell, TableView } from '../packages/finders-keepers/wire.ts'

const NEEDLES: Job = { room: 'haystack', job: 'needles' }, BLUE: Job = { room: 'ducks', job: 'unlicensed' }, TOO_MUCH: Job = { room: 'haystack', job: 'legal-limit' }
const ROOM = '11111111-1111-4111-8111-111111111111', STRAIGHT: Turn = [0, 0, 0, 1], NONE: Vec3 = [0, 0, 0]
const folders: string[] = []
const store = async () => { const root = await mkdtemp(join(tmpdir(), 'hunt-records-')); folders.push(root); return { root, records: new GameRecords<HuntDetail>(root, 'finders-keepers') } }
after(async () => { for (const root of folders) await rm(root, { recursive: true, force: true }) })
const fresh = (job: Job, seed = 7, mirror = false) => { const { room, challenge } = jobOf(job)!; return new Shift(populate(room, challenge, playSpace(), seed), { mirror, random: () => 0.4 }) }
const wantedOf = (shift: Shift) => shift.pop.things.filter(t => t.wanted)
/** Everything two pages have to agree on in the end. */
const facts = (shift: Shift) => { const { state } = { state: shift.state() }; return { phase: state.phase, outcome: state.outcome, out: [...state.out].sort((a, b) => a - b), held: [...state.held].sort((a, b) => a[0] - b[0]), found: [...state.found].sort((a, b) => a[0] - b[0]), chewing: state.chewing, things: state.things.map(t => [t.id, t.cell, t.layer, ...(shift.held.has(t.id) ? ['in a hand'] : t.at.map(n => Math.round(n * 500)))]) } }
/** Says what differs, and not everything that does not. */
const same = (a: ReturnType<typeof facts>, b: ReturnType<typeof facts>) => { for (const key of Object.keys(a) as (keyof typeof a)[]) assert.deepEqual((Array.isArray(a[key]) ? a[key] as unknown[] : [a[key]]).filter((x, i) => JSON.stringify(x) !== JSON.stringify(Array.isArray(b[key]) ? (b[key] as unknown[])[i] : b[key])), [], key) }

test('a thing is in one hand at a time, and is found once, by whoever hands it in', () => {
  const shift = fresh(BLUE), [duck, other] = wantedOf(shift) as [ReturnType<typeof wantedOf>[0], ReturnType<typeof wantedOf>[0]]
  assert.ok(shift.take(1, duck.id, 'point')); assert.equal(shift.run.phase, 'running', 'the first one picked up starts the clock')
  assert.ok(!shift.take(2, duck.id, 'point'), 'nobody points something out of a hand')
  assert.ok(shift.take(2, duck.id, 'reach'), 'but it can be taken over'); assert.equal(shift.held.get(duck.id), 2)
  assert.ok(!shift.feed(1, duck.id)); assert.ok(shift.feed(2, duck.id))
  assert.ok(!shift.take(1, duck.id, 'reach')); assert.deepEqual([...shift.found], [[duck.id, 2]]); assert.equal(shift.run.found.size, 1)
  assert.ok(shift.take(1, other.id, 'point')); shift.leave(1); shift.advance(3); for (let i = 0; i < 300; i++) shift.advance(1 / 60)
  assert.equal(shift.held.size, 0); assert.ok(shift.free(other), 'what somebody held when they went lies there for the other')
})
test('hay under a hand settles, a wrong thing comes back, and a hold stops it all', () => {
  const shift = fresh(NEEDLES), stray = shift.pop.things.find(t => !t.wanted && !t.cover)!
  shift.take(1, stray.id, 'reach'); shift.feed(1, stray.id)
  assert.equal(shift.run.wrong, 1); assert.ok(shift.chewing.has(stray.id)); assert.ok(!shift.take(1, stray.id, 'reach'))
  for (let i = 0; i < 180; i++) shift.advance(1 / 60)
  assert.ok(shift.free(stray)); assert.ok(shift.drain().some(h => h.kind === 'flew' && h.why === 'spat'))
  shift.take(2, stray.id, 'reach'); shift.hold(true)
  assert.equal(shift.held.size, 0); const { seconds } = shift.run; shift.advance(0.2); assert.equal(shift.run.seconds, seconds)
  assert.ok(!shift.take(2, stray.id, 'reach')); shift.hold(false); assert.ok(shift.free(stray))
})
test('one floor for two: the smaller, for the lower eyes, and no walking for somebody who sits', () => {
  assert.deepEqual(together([]), playSpace())
  const adult = playSpace({ size: 3, eye: 1.75 }), child = playSpace({ size: 2, eye: 1.3, crouch: true })
  assert.deepEqual(together([adult, child]), playSpace({ size: 2, eye: 1.3 }))
  assert.equal(together([adult, playSpace({ stance: 'sit', eye: 1.1 })]).stance, 'sit')
  assert.ok(walks(adult, together([adult, child]))); assert.ok(!walks(child, adult))
})
test('points, and what is worth a place on a board', () => {
  const run = { outcome: 'complete' as const, found: 5, wrong: 2, seconds: 100.4, window: 180 }
  assert.equal(pointsFor(run), 5 * 200 + 79 * 10 - 100); assert.equal(pointsFor({ ...run, outcome: 'expired', found: 3 }), 500); assert.equal(pointsFor({ ...run, outcome: 'expired', found: 0, wrong: 9 }), 0)
  assert.ok(counts(run)); assert.ok(counts({ ...run, outcome: 'expired' })); assert.ok(!counts({ ...run, outcome: 'left' })); assert.ok(!counts({ ...run, outcome: 'struck-out' })); assert.ok(!counts({ ...run, window: null }))
})
test('a receipt is played again, and one that cannot be true is not taken', () => {
  const { room, challenge } = jobOf(BLUE)!, pop = populate(room, challenge, playSpace(), 11), blue = pop.things.filter(t => t.wanted), yellow = pop.things.findLast(t => !t.wanted)!
  const fed: [number, number][] = blue.map((t, i) => [8 + i * 7.5, t.id]); fed.splice(1, 0, [9.2, yellow.id])
  const receipt: Receipt = { ...BLUE, seed: 11, space: playSpace(), device: 'page', seconds: fed.at(-1)![0], outcome: 'complete', fed }, seconds = receipt.seconds
  const good = replay(receipt, seconds + 4)!
  assert.deepEqual([good.found, good.wrong, good.outcome, good.medal], [blue.length, 1, 'complete', 'silver']); assert.ok(Math.abs(good.seconds - seconds) < 0.1)
  const never = (more: Partial<Receipt>, lasted = 999) => assert.equal(replay({ ...receipt, ...more }, lasted), null, JSON.stringify(more))
  const other = [12, 13, 14, 15, 16, 17, 18, 19].find(seed => populate(room, challenge, playSpace(), seed).things.filter(t => t.wanted).length !== blue.length)!
  never({}, seconds - 5); never({ seed: other }); never({ fed: fed.slice(0, -1) }); never({ seconds: 5 }); never({ fed: [...fed, [seconds + 1, yellow.id]] }); never({ fed: fed.map(([, id]) => [1, id]) }); never({ outcome: 'expired' }); never({ job: 'orientation' }); never({ fed: [[2, 9999]] })
  const late = replay({ ...receipt, fed: fed.slice(0, 2), outcome: 'expired', seconds: 180 }, 181)!
  assert.deepEqual([late.found, late.wrong, late.medal, late.seconds], [1, 1, null, 180])
})
test('messages that are not of the protocol are turned away', () => {
  const act = { type: 'let', round: 1, n: 1, id: 3, at: NONE, turn: STRAIGHT, push: NONE, spin: NONE, help: 0.8 }
  assert.deepEqual(parseHuntSend(act), act)
  assert.deepEqual(parseHuntSend({ ...act, at: inRange([0, 99, 0]) }), { ...act, at: [0, 12, 0] }, 'a hand seen where it cannot be ends no line')
  for (const wrong of [null, [], {}, { type: 'win' }, { ...act, extra: 1 }, { ...act, at: [0, NaN, 0] }, { ...act, at: [0, 99, 0] }, { ...act, turn: [1, 1, 1, 1] }, { ...act, id: -1 }, { type: 'open', job: { room: 'haystack', job: 'nope' }, seed: 1, space: playSpace(), device: 'page' }, { type: 'me', pose: { head: [NONE, STRAIGHT], left: null, right: null, carries: [[1, NONE, STRAIGHT], [2, NONE, STRAIGHT], [3, NONE, STRAIGHT]] } }]) assert.throws(() => parseHuntSend(wrong))
  assert.throws(() => parseHuntTell({ type: 'hello' }))
})

// ---- Pages, a wire between them and the hall that takes its time, and a clock.
class World {
  now = 0
  readonly post: { at: number; do: () => void }[] = []
  readonly hall: HuntHall
  readonly pages: Page[] = []
  private readonly roll = dice('wire', 1)
  constructor(records: GameRecords<HuntDetail>) { this.hall = new HuntHall(records, () => this.now, () => 4242) }
  send(delay: number, act: () => void, line: { last: number }) { line.last = Math.max(line.last, this.now + delay * (0.7 + this.roll() * 0.6)); this.post.push({ at: line.last, do: act }) }
  pass(ms: number) {
    for (const end = this.now + ms; this.now < end;) {
      this.now += 10
      const due = this.post.filter(p => p.at <= this.now); for (const p of due) this.post.splice(this.post.indexOf(p), 1); for (const p of due) p.do()
      this.hall.advance(10); for (const page of this.pages) page.shift?.advance(0.01)
    }
  }
}
class Page {
  shift: Shift | null = null; table: TableView | null = null; n = 0
  readonly heard: HuntTell[] = []
  private line: LiveLine | null = null
  private readonly out = { last: 0 }; private readonly in = { last: 0 }; private readonly mine = new Map<number, number>()
  readonly world: World; readonly name: string; readonly actorId: number; readonly delay: number
  constructor(world: World, name: string, actorId: number, delay = 40) { this.world = world; this.name = name; this.actorId = actorId; this.delay = delay; world.pages.push(this); this.call() }
  call() {
    const line: LiveLine = { roomId: ROOM, actorId: this.actorId, key: 'page-' + this.name, name: this.name, may: id => id < 90, buffered: () => 0, close: () => { if (this.line === line) this.line = null }, send: text => this.world.send(this.delay, () => { if (this.line === line) this.hear(parseHuntTell(JSON.parse(text))) }, this.in) }
    this.line = line; this.world.hall.enter(line)
  }
  cut() { const { line } = this; this.line = null; if (line) this.world.hall.leave(line) }
  say(message: HuntSend) { const { line } = this; if (line) this.world.send(this.delay, () => { if (this.line === line) this.world.hall.receive(line, JSON.stringify(message)) }, this.out) }
  get me() { return this.table!.you }
  /** Does it here at once, and says so. */
  private act(id: number, done: boolean | undefined, message: object) { if (!done) return false; this.mine.set(id, ++this.n); this.say({ round: this.table!.round, n: this.n, id, ...message } as HuntSend); return true }
  take(id: number, how: 'reach' | 'point' = 'point') { return this.act(id, this.shift?.take(this.me, id, how), { type: 'take', how }) }
  fling(id: number) { return this.act(id, this.shift?.fling(id), { type: 'fling' }) }
  feed(id: number) { return this.act(id, this.shift?.feed(this.me, id), { type: 'feed' }) }
  let(id: number, push: Vec3) { const at: Vec3 = [0.1, 1.2, 0.1]; return this.act(id, this.shift?.let(this.me, id, at, STRAIGHT, push, NONE, 0.8), { type: 'let', at, turn: STRAIGHT, push, spin: NONE, help: 0.8 }) }
  home(id: number) { const at: Vec3 = [0.1, 1.2, 0.1]; return this.act(id, this.shift?.home(this.me, id, at, STRAIGHT), { type: 'home', at, turn: STRAIGHT }) }
  pull(id: number) { const done = this.shift?.pull(this.me, id); if (done) this.say({ type: 'pull', round: this.table!.round, n: ++this.n, id }); return done }
  hear(message: HuntTell) {
    this.heard.push(message)
    if (message.type === 'table') { this.table = message.table; if (!message.table) this.shift = null }
    if (message.type === 'state') { const { room, challenge } = jobOf(this.table!)!; this.shift = new Shift(populate(room, challenge, this.table!.space, this.table!.seed), { mirror: true }); this.shift.become(message.state); this.mine.clear() }
    if (message.type === 'did' && message.round === this.table?.round) for (const h of message.did) {
      if ('id' in h && (message.ack < (this.mine.get(h.id) ?? 0) || h.kind === 'flew' && h.why === 'let' && h.who === this.me)) continue
      this.shift!.told(h)
    }
  }
  last<T extends HuntTell['type']>(type: T) { return this.heard.filter(m => m.type === type).at(-1) as Extract<HuntTell, { type: T }> | undefined }
}
const until = async (what: () => unknown) => { for (let i = 0; i < 200; i++) { if (what()) return; await new Promise(resolve => setTimeout(resolve, 5)) } assert.fail('never: ' + what) }
const pair = async (job = NEEDLES, floors: [PlaySpace, PlaySpace] = [playSpace(), playSpace()]) => {
  const { records, root } = await store(), world = new World(records), one = new Page(world, 'Robin', 1), two = new Page(world, 'Sam', 2, 70)
  world.pass(200); one.say({ type: 'open', job, seed: 9, space: floors[0], device: 'headset' }); world.pass(300)
  two.say({ type: 'join', table: two.last('hall')!.tables[0]!.id, space: floors[1], device: 'headset' }); world.pass(400)
  return { records, root, world, one, two }
}

test('a drawer one of them opens stands open for both, and what is put back stands where it stood', async () => {
  const { world, one, two } = await pair({ room: 'curios', job: 'itemized' }), { pop } = one.shift!, nook = pop.nooks.find(n => pop.things.some(t => t.nook === n.id))!, inside = pop.things.find(t => t.nook === nook.id)!
  assert.ok(!two.take(inside.id)); one.pull(nook.id); world.pass(400)
  assert.ok(two.shift!.open.has(nook.id)); assert.ok(two.take(inside.id)); world.pass(300); assert.equal(one.shift!.held.get(inside.id), two.me)
  two.pull(nook.id); world.pass(400); assert.ok(!one.shift!.open.has(nook.id))
  const cat = pop.things.find(t => t.nook < 0 && !t.wanted)!, at = [...cat.at]; assert.ok(one.take(cat.id)); world.pass(200); assert.ok(one.home(cat.id)); world.pass(1500)
  for (const page of [one, two]) assert.deepEqual(page.shift!.pop.things[cat.id]!.at, at)
  // The line goes, and comes back: the shop is as it was left.
  one.pull(nook.id); world.pass(300); two.cut(); world.pass(200); two.call(); world.pass(600); assert.deepEqual([...two.shift!.open], [...one.shift!.open]); same(facts(one.shift!), facts(two.shift!))
  assert.throws(() => parseHuntSend({ type: 'pull', round: 1, n: 1, id: 2, at: NONE })); assert.throws(() => parseHuntSend({ type: 'home', round: 1, n: 1, id: 2 }))
})
test('somebody opens a hunt, the room hears of it, and another joins the same one', async () => {
  const { world, one, two } = await pair(NEEDLES, [playSpace({ size: 3, eye: 1.7 }), playSpace({ size: 2, eye: 1.3 })])
  assert.deepEqual(two.table!.people.map(p => [p.name, p.here]), [['Robin', true], ['Sam', true]]); assert.notEqual(one.me, two.me)
  assert.deepEqual(one.table!.space, playSpace({ size: 2, eye: 1.3 }), 'laid out again for both of them')
  assert.equal(one.table!.seed, 9); assert.deepEqual(facts(one.shift!), facts(two.shift!)); assert.ok(one.shift!.pop.things.every((t, i) => t.item === two.shift!.pop.things[i]!.item))
  assert.equal(two.last('hall')!.tables[0]!.full, true)
  const third = new Page(world, 'Alex', 3); world.pass(200)
  third.say({ type: 'join', table: one.table!.id, space: playSpace(), device: 'page' }); world.pass(200); assert.equal(third.last('no')!.why, 'full')
  two.say({ type: 'job', job: BLUE, seed: null }); world.pass(300)
  assert.equal(one.table!.job, 'unlicensed'); assert.equal(one.table!.seed, 4242); assert.deepEqual(facts(one.shift!), facts(two.shift!))
})
for (const seed of [1, 2, 3, 4, 5, 6]) test('two people grabbing at the same things see the same room in the end, seed ' + seed, async () => {
  const { world, one, two } = await pair(seed % 2 ? TOO_MUCH : BLUE), roll = dice('greedy', seed)
  one.say({ type: 'start' }); world.pass(200)
  const things = one.shift!.pop.things, few = things.filter(t => !t.cover).slice(0, 14).concat(things.filter(t => t.cover).slice(0, 20)).map(t => t.id)
  for (let i = 0; i < 700 && one.shift!.run.phase !== 'over'; i++) {
    const page = roll() < 0.5 ? one : two, shift = page.shift!, mine = [...shift.held].filter(([, who]) => who === page.me).map(([id]) => id)
    // Two hands at most, and mostly at the same few things.
    if (mine.length && roll() < 0.55) { const id = roll.pick(mine); if (roll() < 0.5) page.let(id, [roll.between(-3, 3), roll.between(-1, 3), roll.between(-3, 3)]); else page.feed(id) }
    else if (mine.length < 2) { const id = roll.pick(few); if (shift.item(shift.pop.things[id]!).cover && roll() < 0.5) page.fling(id); else page.take(id, roll() < 0.5 ? 'reach' : 'point') }
    world.pass(roll() < 0.6 ? 10 : 90)
  }
  world.pass(9000)
  const [a, b] = [facts(one.shift!), facts(two.shift!)]; same(a, b)
  // And as the hall has it: somebody who comes in new is shown the same.
  one.say({ type: 'state' }); world.pass(300); same(facts(one.shift!), b)
})
test('a line that drops: what they held falls, the hunt goes on, and they come back into it', async () => {
  const { world, one, two } = await pair(BLUE), [first, second] = wantedOf(one.shift!).map(t => t.id) as [number, number]
  two.take(first); world.pass(300); assert.equal(one.shift!.held.get(first), two.me)
  const { you } = two.table!
  two.cut(); world.pass(3000)
  assert.equal(one.shift!.held.size, 0); assert.equal(one.table!.people[1]!.here, false); assert.ok(one.take(first), 'it lies there for the other'); one.feed(first); world.pass(500)
  two.shift = null; two.call(); world.pass(300)
  assert.equal(two.me, you); assert.ok(two.shift!.out.has(first)); assert.deepEqual([...two.shift!.found], [[first, one.me]]); assert.deepEqual(facts(one.shift!), facts(two.shift!))
  assert.ok(two.take(second)); two.feed(second); world.pass(300); assert.equal(one.shift!.found.get(second), you)
  two.cut(); world.pass(AWAY_MS + 100); assert.equal(one.table!.people.length, 1, 'and nobody waits for ever'); assert.equal(one.last('hall')!.tables[0]!.full, false)
  one.cut(); world.pass(AWAY_MS + 100); assert.ok(!world.hall.busy)
})
test('what a pair does is on the pairs\' board, also when one of them had to go', async () => {
  const { world, one, two, records, root } = await pair(BLUE), [first, ...rest] = wantedOf(one.shift!).map(t => t.id) as [number, ...number[]]
  two.take(first); two.feed(first); world.pass(500); two.say({ type: 'leave' }); world.pass(300); assert.equal(two.table, null)
  for (const id of rest) { one.take(id); one.feed(id); world.pass(400) }
  await until(() => { world.pass(50); return one.last('filed') })
  const { filed } = one.last('filed')!
  assert.deepEqual([filed!.board, filed!.rank, filed!.of, filed!.best], ['pair', 1, 1, true])
  two.say({ type: 'records', job: BLUE, board: 'pair' }); world.pass(200); await until(() => { world.pass(50); return two.last('records') })
  const [row] = two.last('records')!.rows; assert.deepEqual([row!.names, row!.mine, row!.points], [['Robin', 'Sam'], true, filed!.points])
  // It is still there for a service that starts afresh, and only for people of the room.
  const again = new GameRecords<HuntDetail>(root, 'finders-keepers')
  assert.equal((await again.board(ROOM, 'ducks.unlicensed.pair', () => true)).length, 1); assert.equal((await again.board(ROOM, 'ducks.unlicensed.pair', id => id !== 2)).length, 0)
  assert.ok(!(await readFile(join(root, ROOM, 'records-finders-keepers.json'), 'utf8')).includes('page-'), 'nothing about anybody\'s page is kept')
  await records.list(ROOM, 2, false); assert.equal((await records.board(ROOM, 'ducks.unlicensed.pair', () => true)).length, 0); assert.equal(await records.listed(ROOM, 2), false)
  assert.equal(await records.add(ROOM, 'ducks.unlicensed.pair', { who: [2, 1], names: ['Sam', 'Robin'], points: 9, at: 1, detail: {} as HuntDetail }), null)
})
test('a hunt alone is handed in, and only one that was begun', async () => {
  const { records } = await store(), world = new World(records), one = new Page(world, 'Robin', 1), { room, challenge } = jobOf(BLUE)!, blue = populate(room, challenge, playSpace(), 11).things.filter(t => t.wanted)
  const receipt: Receipt = { ...BLUE, seed: 11, space: playSpace(), device: 'page', seconds: 3 * blue.length, outcome: 'complete', fed: blue.map((t, i) => [3 * (i + 1), t.id]) }
  world.pass(200); one.say({ type: 'file', receipt }); world.pass(200); assert.equal(one.last('no')!.why, 'unfiled')
  // The line drops on the way: that takes nothing away.
  one.say({ type: 'alone' }); world.pass(5000); one.cut(); world.pass(1000); one.call(); world.pass(receipt.seconds * 1000); one.say({ type: 'file', receipt })
  world.pass(200); await until(() => { world.pass(50); return one.last('filed') })
  assert.deepEqual({ ...one.last('filed')!.filed, points: 0 }, { ...BLUE, board: 'page', points: 0, rank: 1, of: 1, best: true })
  one.heard.length = 0; one.say({ type: 'file', receipt }); world.pass(200); assert.equal(one.last('no')!.why, 'unfiled', 'once is enough')
})
test('a board keeps the best of each, in order, with whoever is level sharing a rank', async () => {
  const { records } = await store(), add = (id: number, points: number, at = points) => records.add(ROOM, 'a', { who: [id], names: ['n' + id], points, at, detail: {} as HuntDetail })
  await Promise.all([add(1, 50), add(2, 90), add(3, 50, 1), add(1, 70), add(4, 10), add(1, 60)])
  assert.deepEqual((await records.board(ROOM, 'a', () => true)).map(r => [r.who[0], r.points, r.rank]), [[2, 90, 1], [1, 70, 2], [3, 50, 3], [4, 10, 4]])
  assert.deepEqual(await add(4, 50, 99), { best: true }); assert.deepEqual((await records.board(ROOM, 'a', id => id !== 2)).map(r => r.rank), [1, 2, 2])
  assert.deepEqual(await records.board(ROOM, '__proto__', () => true), [])
})
