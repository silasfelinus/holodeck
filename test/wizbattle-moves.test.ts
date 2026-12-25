// WizBattle's ways to get about (packages/wizbattle/moves.ts): the jetpack, the
// leap, the tunnel, the tongue and the step through nothing, one at a time, the
// three combinations made of them, and that bots use all of it.
import assert from 'node:assert/strict'
import test from 'node:test'
import { CEILING, WALL } from '../packages/wizbattle/arena.ts'
import { HZ, LIMITS, Match, cleanInput, still } from '../packages/wizbattle/match.ts'
import type { Fighter, Input, WizEvent } from '../packages/wizbattle/match.ts'
import { BLINK, BURROW, JET, LEAP, TONGUE, blinkTo, crouched, fuelOf, way, wild } from '../packages/wizbattle/moves.ts'

type V = [number, number, number]
const none = new Map<number, Input>()
/** Two people in the long lane down the middle, `a` looking south at `b`. */
function duel(taken: string[] = [], theirs: string[] = [], from: V = [2, 0, 14], to: V = [2, 0, 6]) {
  const match = new Match({ seed: 3, arena: 'undergloop', target: 0, countdown: 0, fighters: [{ name: 'A', kind: 'human' }, { name: 'B', kind: 'human' }] }), [a, b] = match.state.fighters as [Fighter, Fighter]
  a.taken = [...taken]; b.taken = [...theirs]
  match.step(none)
  for (const [f, at] of [[a, from], [b, to]] as const) { f.at = [...at]; f.safeUntil = 0; f.health = match.build(f).health; f.fuel = fuelOf(match.build(f)) }
  return { match, a, b }
}
const south = (more: Partial<Input> = {}): Input => ({ ...still(Math.PI), aim: [0, 0, -1], ...more })
function run(match: Match, steps: number, input: (tick: number) => Map<number, Input>, each?: () => void) {
  const seen: WizEvent[] = []
  for (let i = 0; i < steps; i++) { seen.push(...match.step(input(i))); each?.() }
  return seen
}
const count = (events: WizEvent[], type: WizEvent['type']) => events.filter(e => e.type === type).length
const booms = (events: WizEvent[], cause: string) => events.filter(e => e.type === 'boom' && e.cause === cause).length

test('Rocket Butt: a tap is a jump, held it flies for as long as there is fuel, and only the ground fills it up', () => {
  const height = (taken: string[], hold: number) => { const { match, a } = duel(taken); let high = 0; const seen = run(match, HZ * 5, i => new Map([[a.id, { ...still(), jump: i < hold }]]), () => { high = Math.max(high, a.at[1]) }); return { high, seen, a, match } }
  const legs = height([], HZ * 5), tap = height(['rocket-butt'], 5), flown = height(['rocket-butt'], HZ * 5)
  assert.equal(tap.high, legs.high, 'a tap is what it was'); assert.equal(count(tap.seen, 'ignite'), 0)
  assert.ok(flown.high > WALL + 1 && flown.high <= CEILING - 1.75 + 0.001, `${flown.high}`)
  assert.equal(count(flown.seen, 'ignite'), 1, 'and comes down once it is empty')
  assert.ok(flown.a.grounded && !flown.a.jet)
  const { match, a } = flown
  run(match, HZ * 4, () => none)
  assert.equal(a.fuel, fuelOf(match.build(a)))
  assert.ok(fuelOf(duel(['rocket-butt', 'rocket-butt', 'rocket-butt']).match.build(a)) >= fuelOf(match.build(a)))
})

test('Rocket Butt cooks whoever is under it, and nobody beside it or behind a wall', () => {
  const over = (at: V) => { const { match, a, b } = duel(['rocket-butt'], [], [2, 0, 14], at); b.health = 1e6; run(match, 80, i => { a.at[0] = 2; a.at[2] = 14; return new Map([[a.id, { ...still(), jump: true }]]) }); return 1e6 - b.health }
  assert.ok(over([2.3, 0, 14.3]) > 25); assert.equal(over([2, 0, 9]), 0)
})

test('Frog Legs: a tap jumps as ever, a crouch leaps over a wall, and the second jump in the air is still there', () => {
  const leap = (hold: number, taken = ['frog-legs']) => { const { match, a } = duel(taken); let high = 0; const seen = run(match, hold + 40, i => new Map([[a.id, { ...still(), jump: i < hold }]]), () => { high = Math.max(high, a.at[1]) }); return { high, seen, a } }
  const tap = leap(3), half = leap(25), full = leap(LEAP.full), rank = leap(LEAP.full, ['frog-legs', 'frog-legs'])
  assert.ok(tap.high > 1.2 && tap.high < 2.2 && half.high > tap.high + 0.5 && full.high > WALL && rank.high > full.high, [tap.high, half.high, full.high, rank.high].join())
  assert.equal(full.seen.find(e => e.type === 'jump' && e.power === 1)?.type, 'jump')
  assert.ok(!tap.seen.some(e => e.type === 'jump' && e.power))
  const { match, a } = duel(['frog-legs'])
  const twice = run(match, 60, i => new Map([[a.id, { ...still(), jump: i < 2 || (i > 14 && i < 17) }]]))
  assert.deepEqual(twice.filter(e => e.type === 'jump').map(e => e.type === 'jump' && e.again), [false, true])
  // Whoever walks off a ledge crouching goes from there.
  assert.equal(crouched({ charge: LEAP.tap }), 0); assert.equal(crouched({ charge: LEAP.full }), 1)
})

test('a leap comes off walls and floors so many times and then is over, and holding the button lands it', () => {
  const go = (land: boolean, taken = ['frog-legs']) => { const { match, a } = duel(taken); const seen = run(match, HZ * 6, i => new Map([[a.id, { ...still(), move: [1, 0] as [number, number], jump: i < LEAP.full || (land && i > LEAP.full + 20) }]])); return { seen, a } }
  const free = go(false), bounds = free.seen.filter(e => e.type === 'bound')
  assert.equal(bounds.length, LEAP.bounces + LEAP.rank); assert.equal(free.a.leap, -1)
  assert.ok(bounds.some(e => e.type === 'bound' && e.normal[1] === 0), 'off a wall as well')
  assert.ok(!go(true).seen.some(e => e.type === 'bound' && e.normal[1] === 1), 'whoever holds the button lands')
  // Straight up and down it is the floor, and more of it for whoever has more of the legs.
  const hops = (taken: string[]) => { const { match, a } = duel(taken); return count(run(match, HZ * 6, i => new Map([[a.id, { ...still(), jump: i < LEAP.full }]])), 'bound') }
  assert.ok(hops(['frog-legs']) >= 2 && hops(['frog-legs', 'frog-legs']) > hops(['frog-legs']))
})

test('down on a head, and off it again', () => {
  const { match, a, b } = duel(['frog-legs'])
  a.at = [2, 5, 6]; a.velocity = [0, -4, 0]; a.grounded = false; a.leap = 0
  const seen = run(match, 40, () => none)
  assert.equal(count(seen, 'stomp'), 1); assert.ok(b.health < 70 && b.health > 0 && a.health === 100)
  assert.ok(a.at[1] > 2.5)
})

test('Burrow: a tap is a dash, held it digs in, goes under walls and comes up under somebody', () => {
  const tap = duel(['burrow'])
  assert.deepEqual([count(run(tap.match, 60, i => new Map([[tap.a.id, { ...still(), dash: i < 6 }]])), 'dive'), tap.a.under], [0, 0])
  const { match, a, b } = duel(['burrow']), { arena } = match
  // From the lane straight west, through whatever is there, until it is over.
  let walls = 0
  const seen = run(match, HZ * 4, () => new Map([[a.id, { ...still(), move: [-1, 0] as [number, number], dash: true, fire: true }]]), () => { if (a.under && arena.solid(a.at[0], 0.5, a.at[2])) walls++ })
  assert.equal(count(seen, 'dive'), 1); assert.equal(count(seen, 'surface'), 1); assert.ok(walls > 5, 'under a wall')
  assert.ok(!arena.blocked(a.at[0], a.at[2], 0.42, a.at[1]))
  const first = seen.findIndex(e => e.type === 'dive'), last = seen.findIndex(e => e.type === 'surface')
  assert.ok(!seen.slice(first, last).some(e => e.type === 'shot'), 'nobody shoots from down there')
  // Up under somebody, by letting go.
  run(match, 5, () => none); a.at = [2, 0, 14]; a.velocity = [0, 0, 0]; a.grounded = true; a.diveAt = 0; b.at = [2, 0, 6]; b.health = 100
  let out = false
  const up = run(match, 120, i => { out ||= i > 10 && a.under > 0 && Math.abs(a.at[2] - 6) < 0.6; return new Map([[a.id, south({ move: [0, a.under ? -1 : 0], dash: i > 0 && !out })]]) })
  assert.equal(booms(up, 'burrow'), 1); assert.ok(b.health < 70 && a.health === 100, `${b.health}`)
})

test('under the floor nothing that lies about counts, but a shot at the heap or a blast on it has them out', () => {
  const under = () => { const d = duel(['burrow']); run(d.match, BURROW.after + 6, () => new Map([[d.a.id, { ...still(), dash: true }]])); assert.ok(d.a.under > 0); d.a.at = [2, 0, 14]; d.a.velocity = [0, 0, 0]; return d }
  const keep = (d: ReturnType<typeof under>, more: Partial<Input> | null, steps = 30) => run(d.match, steps, () => new Map<number, Input>([[d.a.id, { ...still(), dash: true }], ...(more ? [[d.b.id, { ...still(0), ...more }] as const] : [])]))
  const straight = under()
  assert.equal(count(keep(straight, { aim: [0, 0, 1], muzzle: [0, 1.3, 0.4], fire: true }), 'unearth'), 0, 'over their heads')
  const low = under(), l = Math.hypot(1.2, 8)
  assert.equal(count(keep(low, { aim: [0, -1.2 / l, 8 / l], muzzle: [0, 1.3, 0], fire: true }), 'unearth'), 1)
  assert.ok(low.a.health < 100 && !low.a.under && low.a.diveAt > low.match.state.tick + HZ * 3)
  const gas = under()
  gas.match.soak(gas.b, gas.a.at, 2, 3, { gas: 2, fire: 2, acid: 2 }, 2.3)
  keep(gas, null); assert.equal(gas.a.health, 100)
  const blast = under()
  blast.match.explode([blast.a.at[0] + 1, 0.4, blast.a.at[2]], 3, 40, blast.b.id, 'blast', [], {}, 0)
  assert.equal(blast.a.under, 0); assert.ok(blast.a.health < 80)
})

test('there is a way up from under every wall there is', () => {
  const { match: { arena } } = duel()
  for (let c = 1; c < arena.columns - 1; c++) for (let r = 1; r < arena.rows - 1; r++) for (const off of [-0.7, 0, 0.7]) {
    const [x, , z] = arena.middle(c, r), out = way(arena, [x + off, 0, z - off])
    assert.ok(out && !arena.blocked(out[0], out[2], 0.42, out[1]) && Math.hypot(out[0] - x, out[2] - z) < 5, [c, r].join())
  }
})

test('Grapple Tongue pulls its owner to a wall and over it, and somebody else to its owner', () => {
  const { match, a, b } = duel(['grapple-tongue']), { arena } = match
  b.at = [18, 0, 14]
  // At a wall in the way, near its top.
  const way: V = [0.35, 0.28, -0.894], hit = arena.trace([2, 1.35, 14], way, TONGUE.reach)
  assert.ok(hit.hit)
  const from = Math.hypot(hit.at[0] - 2, hit.at[2] - 14), seen = run(match, 45, i => new Map([[a.id, south({ aim: way, tongue: i < 2 })]]))
  assert.equal(count(seen, 'tongue'), 1); assert.ok(from < 3 || Math.hypot(a.at[0] - 2, a.at[2] - 14) > from * 0.6)
  assert.equal(a.tongue, null)
  // It is not ready again at once.
  assert.equal(count(run(match, 20, i => new Map([[a.id, south({ tongue: i % 4 < 2 })]])), 'tongue'), 0)
  const catches = (theirs: string[]) => { const d = duel(['grapple-tongue'], theirs); d.b.size = d.match.build(d.b).scale; const seen = run(d.match, 60, i => new Map([[d.a.id, south({ tongue: i < 2 })]])); return { ...d, seen } }
  const got = catches([])
  assert.equal(count(got.seen, 'lick'), 1); assert.ok(got.b.at[2] > 11 && got.b.health < 100 && Math.abs(got.a.at[2] - 14) < 0.5, `${got.b.at}`)
  assert.equal(got.b.hauled, null)
  // A giant stays put, and it is the other one who comes.
  const giant = catches(['gigantigoo', 'gigantigoo', 'gigantigoo'])
  assert.ok(giant.a.at[2] < 10 && Math.abs(giant.b.at[2] - 6) < 1, `${giant.a.at}`)
})

test('Blink: the dash skips the way there, never through a wall, and what stays behind goes off', () => {
  const { match, a, b } = duel(['blink'], [], [2, 0, 14], [2.4, 0, 13])
  const seen = run(match, 50, i => new Map([[a.id, south({ move: [0, i < 2 ? -1 : 0], dash: i < 2 })]])), went = seen.find(e => e.type === 'blink')
  assert.ok(went?.type === 'blink' && Math.abs(went.from[2] - went.to[2] - BLINK.far) < 0.5, JSON.stringify(went))
  assert.equal(count(seen, 'dash'), 0); assert.equal(booms(seen, 'echo'), 1); assert.ok(b.health < 75 && a.health === 100)
  assert.equal(match.state.echoes.length, 0)
  const { arena } = match
  for (const [x, , z] of arena.spawns) for (let i = 0; i < 16; i++) { const t = i / 8 * Math.PI, to = blinkTo(arena, [x, 0, z], [Math.sin(t), Math.cos(t)], 8.4); assert.ok(!arena.blocked(to[0], to[2], 0.42, to[1])); assert.ok(arena.sees([x, 1.9, z], [to[0], Math.max(1.9, to[1] + 0.9), to[2]]) || Math.hypot(to[0] - x, to[2] - z) < 1, 'not through a wall') }
})

test('Living Artillery, Aerial Bomber and Ambush Engineer', () => {
  const shell = duel(['frog-legs', 'belly-flop'])
  const fired = run(shell.match, HZ * 5, i => new Map([[shell.a.id, { ...still(), move: [1, 0] as [number, number], jump: i < LEAP.full }]]))
  assert.ok(booms(fired, 'leap') >= 3 && booms(fired, 'flop') >= 1); assert.equal(shell.a.health, 125)
  const bomber = duel(['rocket-butt', 'rocket-butt', 'mine-clutch']); bomber.b.at = [18, 0, 14]
  const dropped = run(bomber.match, HZ * 3, () => new Map([[bomber.a.id, { ...still(), jump: true }]]))
  assert.ok(dropped.filter(e => e.type === 'boom' && e.by === bomber.a.id && e.cause !== 'jet').length >= 2, JSON.stringify(dropped.filter(e => e.type === 'boom')))
  const engineer = duel(['burrow', 'spore-turret'])
  assert.equal(count(run(engineer.match, 60, i => new Map([[engineer.a.id, { ...still(), dash: i < 30 }]])), 'turret'), 1)
  assert.equal(engineer.match.state.turrets.length, 1)
})

test('a button more is only a button, and whoever has not grown it gets nothing for pressing it', () => {
  assert.equal(cleanInput({ ...still(), tongue: 1 } as unknown as Input).tongue, false); assert.equal(cleanInput({ ...still(), tongue: true }).tongue, true)
  const { match, a } = duel()
  const seen = run(match, HZ * 3, i => new Map([[a.id, south({ jump: i % 90 > 5, dash: i % 80 > 4, tongue: i % 7 < 3 })]]))
  for (const type of ['tongue', 'dive', 'ignite', 'blink', 'bound'] as const) assert.equal(count(seen, type), 0, type)
  assert.equal(wild(a), false)
})

test('bots of every skill fly, leap, dig, lick and blink, and rounds still end about as soon as they did', () => {
  const taken = ['rocket-butt', 'frog-legs', 'burrow', 'grapple-tongue', 'blink'], seen = new Set<string>()
  const match = new Match({ seed: 9, arena: 'undergloop', target: 0, countdown: 0, fighters: Array.from({ length: 6 }, (_, i) => ({ name: 'Bot ' + i, kind: 'bot' as const, skill: (['easy', 'normal', 'hard'] as const)[i % 3]! })) })
  for (const f of match.state.fighters) f.taken = [...taken]
  for (let i = 0; i < HZ * 150; i++) {
    for (const e of match.step(none)) seen.add(e.type === 'boom' || e.type === 'fall' ? e.type + ' ' + e.cause : e.type)
    assert.ok(match.state.echoes.length <= LIMITS.echoes)
    for (const f of match.state.fighters) if (f.alive) assert.ok(f.at.every(Number.isFinite) && f.velocity.every(Number.isFinite) && f.at[1] >= 0 && f.at[1] < CEILING && (f.under > 0 || !match.arena.solid(f.at[0], f.at[1] + 0.4, f.at[2])), JSON.stringify([f.at, f.under]))
  }
  for (const what of ['ignite', 'boom jet', 'bound', 'dive', 'surface', 'unearth', 'boom burrow', 'tongue', 'lick', 'blink', 'boom echo']) assert.ok(seen.has(what), what + ' of ' + [...seen].join())
  assert.ok(match.state.round >= 5, match.state.round + ' rounds')
})
