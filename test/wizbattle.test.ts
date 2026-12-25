import assert from 'node:assert/strict'
import test from 'node:test'
import { CUBE_STAGE, CUBE_WING, WIZ_RETURN, WIZ_SPACE, spaceZone, wizGateLocal, wizGatePoint } from '../apps/client/src/spaceLayout.ts'
import { ARENAS, Arena, WALL, arenaOf } from '../packages/wizbattle/arena.ts'
import { BIGGEST, COMBOS, GLOW_UP, MUTATIONS, OFFERED, SMALLEST, TALLEST, buildOf, eligible, mutationOf, offerFor, ranksOf } from '../packages/wizbattle/mutations.ts'
import { dice } from '../packages/wizbattle/random.ts'
import { BODY, CUBE, FLOOD, HZ, LIMITS, ROUND, TRAP, Match, TARGETS, cleanInput, still } from '../packages/wizbattle/match.ts'
import type { Input, MatchSetup, WizEvent } from '../packages/wizbattle/match.ts'

const bots = (count: number, target: MatchSetup['target'] = 5, seed = 7): MatchSetup => ({ seed, arena: 'undergloop', target, countdown: 0, fighters: Array.from({ length: count }, (_, i) => ({ name: 'Bot ' + i, kind: 'bot' as const, skill: (['easy', 'normal', 'hard'] as const)[i % 3]! })) })
const none = new Map<number, Input>()
/** Two people, face to face down an open stretch, both past their first moments. */
function duel(taken: string[] = [], theirs: string[] = []) {
  const match = new Match({ seed: 3, arena: 'undergloop', target: 0, countdown: 0, fighters: [{ name: 'A', kind: 'human' }, { name: 'B', kind: 'human' }] })
  const [a, b] = match.state.fighters as [typeof match.state.fighters[0], typeof match.state.fighters[0]]
  a.taken = [...taken]; b.taken = [...theirs]
  for (const [f, z] of [[a, 14], [b, 6]] as const) { f.at = [2, 0, z]; f.safeUntil = 0; f.health = match.build(f).health; f.plates = match.build(f).plates }
  return { match, a, b }
}
const shootSouth = (more: Partial<Input> = {}): Input => ({ ...still(Math.PI), aim: [0, 0, -1], muzzle: [0, 1.3, -0.4], fire: true, ...more })
function run(match: Match, steps: number, input: (tick: number) => Map<number, Input>) {
  const seen: WizEvent[] = []
  for (let i = 0; i < steps; i++) seen.push(...match.step(input(i)))
  return seen
}

test('every arena is fair, whole and walkable', () => {
  for (const plan of ARENAS) {
    const arena = new Arena(plan), rows = plan.rows.map(row => row.replaceAll('S', '.'))
    // Turned round it is the same maze, so no side has the better half.
    assert.deepEqual(rows.map(row => [...row].reverse().join('')).reverse(), rows)
    assert.ok(arena.spawns.length >= 8 && arena.springs.length >= 2 && arena.jars.length >= 2)
    for (let c = 0; c < arena.columns; c++) assert.equal(arena.isDrain(c, 0), arena.isDrain(c, arena.rows - 1), 'drains have another end')
    for (let r = 0; r < arena.rows; r++) assert.equal(arena.isDrain(0, r), arena.isDrain(arena.columns - 1, r))
    const [first] = arena.spawns, far = arena.distances(arena.column(first![0]), arena.row(first![2]))
    for (let r = 0; r < arena.rows; r++) for (let c = 0; c < arena.columns; c++) if (arena.height(c, r) < WALL) {
      assert.notEqual(far[r * arena.columns + c], 255, `no way out of ${c}, ${r}`)
      // No dead ends to be cornered in: two ways on from everywhere.
      assert.ok(arena.next(c, r).length >= 2, `a dead end at ${c}, ${r}`)
    }
    for (const a of arena.spawns) for (const b of arena.spawns) if (a !== b) assert.ok(!arena.sees([a[0], 1.6, a[2]], [b[0], 1.6, b[2]]), 'nobody comes in looking at somebody else\'s way in')
  }
})

test('a drain leads out of the one across, facing the same way', () => {
  const { match, a } = duel(), { arena } = match
  a.at = [0, 0, arena.depth / 2 - 1.5]
  const seen = run(match, 40, () => new Map([[a.id, { ...still(0), move: [0, 1] as [number, number] }]]))
  const drain = seen.find(e => e.type === 'drain')
  assert.ok(drain && drain.type === 'drain')
  assert.ok(Math.abs(drain.from[2] - drain.to[2] - arena.depth) < 0.01)
  assert.ok(a.at[2] < -arena.depth / 2 + 6 && a.velocity[2] > 5 && a.yaw === 0)
})

test('the same seed and inputs play the same match, also when taken up halfway', () => {
  const play = (match: Match, steps: number) => { for (let i = 0; i < steps; i++) match.step(none); return JSON.stringify(match.state) }
  const whole = new Match(bots(5, 0)), half = new Match(bots(5, 0))
  play(half, 1800)
  assert.equal(play(whole, 3600), play(new Match(half.save()), 1800))
  assert.notEqual(play(new Match(bots(5, 0, 8)), 1800), play(new Match(bots(5, 0)), 1800))
})

test('whole matches of bots go round by round to 5, 10 and 20 won, and everything stays in the maze and under its limits', () => {
  for (const target of TARGETS) {
    const match = new Match(bots(target === 10 ? 8 : 4, target, 20 + target)), { arena } = match, size = match.state.fighters.length
    let falls = 0, over = 0, won = 0, grown = 0
    for (let i = 0; i < HZ * 60 * 30 && match.state.phase !== 'over'; i++) {
      for (const e of match.step(none)) {
        if (e.type === 'fall') falls++
        if (e.type === 'over') over++
        if (e.type === 'grow') grown++
        if (e.type !== 'round') continue
        // One is left, exactly, and it is the one who has the round. Everybody else is out, and has one thing to choose or has chosen it.
        won++
        assert.deepEqual(match.state.fighters.filter(f => f.alive).map(f => f.id), [e.winner])
        assert.equal(falls, won * (size - 1))
        assert.deepEqual(match.fighter(e.winner)!.offer, [])
        if (match.state.phase === 'won') for (const f of match.state.fighters) assert.equal(f.taken.length + (f.offer.length ? 1 : 0), f.falls, 'one for every round lost, none for a round won')
      }
      if (!target && match.state.tick >= HZ * 200 && match.state.phase === 'live') match.finish()
      assert.ok(match.state.shots.length <= LIMITS.shots && match.state.puddles.length <= LIMITS.puddles && match.state.turrets.length <= LIMITS.turrets)
      for (const f of match.state.fighters) if (f.alive) assert.ok(f.at.every(Number.isFinite) && f.at[1] >= 0 && (f.under > 0 || !arena.solid(f.at[0], f.at[1] + 0.5, f.at[2])), JSON.stringify(f.at))
    }
    assert.equal(match.state.phase, 'over')
    const [first] = match.standings()
    if (target) { assert.equal(first!.score, target); assert.equal(match.state.winner, first!.id); assert.equal(over, 1) }
    else { assert.deepEqual(match.step(none).map(e => e.type), ['over']); assert.deepEqual(match.step(none), []) }
    assert.equal(match.state.fighters.reduce((sum, f) => sum + f.score, 0), won)
    assert.ok(grown >= (won - 1) * (size - 1) && grown <= falls)
  }
})

test('whoever comes in looks down a lane and not at a wall', () => {
  const arena = arenaOf('undergloop')
  assert.equal(arena.views.length, arena.spawns.length)
  arena.spawns.forEach(([x, y, z], i) => { const yaw = arena.views[i]!; assert.ok(arena.trace([x, y + 1.6, z], [Math.sin(yaw), 0, Math.cos(yaw)], 40).distance > 6, 'spawn ' + i) })
})

test('whoever goes out must take one of three before the next round, and whoever wins the round gets nothing', () => {
  const { match, a, b } = duel()
  b.health = 5
  const seen = run(match, 40, () => new Map([[a.id, shootSouth()]]))
  assert.equal(seen.filter(e => e.type === 'fall').length, 1)
  assert.deepEqual(seen.filter(e => e.type === 'round'), [{ type: 'round', n: 1, winner: a.id }])
  assert.equal(a.score, 1); assert.equal(a.splats, 1); assert.equal(b.falls, 1); assert.equal(b.alive, false)
  assert.equal(new Set(b.offer).size, OFFERED); assert.deepEqual(a.offer, [])
  // There is no next round until they have chosen, however long that takes, and the winner cannot choose at all.
  run(match, HZ * 60, () => new Map([[a.id, { ...still(), pick: 0 }]]))
  assert.equal(match.state.phase, 'won'); assert.equal(b.alive, false); assert.deepEqual(a.taken, [])
  const wanted = b.offer[2]!
  run(match, 1, () => new Map([[b.id, { ...still(), pick: 2 }]]))
  assert.deepEqual(b.taken, [wanted])
  run(match, 2, () => new Map([[b.id, { ...still(), pick: 1 }]]))
  assert.deepEqual(b.taken, [wanted], 'one each time')
  assert.equal(match.state.round, 2); assert.ok(a.alive && b.alive); assert.equal(a.health, match.build(a).health)
  run(match, HZ * (ROUND.ready + ROUND.safe) + 2, () => none)
  assert.equal(match.state.phase, 'live')
  // Among people somebody may walk away from the buttons: with patience set, the first is taken for them in the end.
  match.state.patience = 10
  b.health = 5; b.plates = 0; b.at = [2, 0, 6]; a.at = [2, 0, 14]
  run(match, 60, () => new Map([[a.id, shootSouth()]]))
  const first = b.offer[0]
  assert.ok(first)
  run(match, HZ * 11, () => none)
  assert.deepEqual(b.taken, [wanted, first]); assert.equal(b.alive, true); assert.equal(match.state.round, 3)
})

test('a round always leaves exactly one, also when a blast would take everybody and when nobody comes out to fight', () => {
  // Whoever goes down under Pop Rocks goes off among the rest, and never takes the winner along.
  const { match, a, b } = duel(['pop-rocks', 'pop-rocks', 'pop-rocks'])
  a.health = 1; b.health = 5; b.at = [2, 0, 12]
  const seen = run(match, 40, () => new Map([[a.id, shootSouth()]]))
  assert.deepEqual(seen.filter(e => e.type === 'fall').map(e => e.type === 'fall' && e.who), [b.id])
  assert.ok(seen.some(e => e.type === 'boom' && e.cause === 'pop' && e.size > 3) && a.alive && a.score === 1)
  assert.equal(seen.filter(e => e.type === 'round').length, 1)
  assert.equal(match.state.fighters.filter(f => f.alive).length, 1)
  const hiding = duel()
  hiding.a.at = [-22, 0, 16]; hiding.b.at = [22, 0, -16]
  const waited = run(hiding.match, HZ * (FLOOD.after + 25), () => none)
  assert.equal(waited.filter(e => e.type === 'flood').length, 1); assert.equal(waited.filter(e => e.type === 'round').length, 1)
})

test('offers only hold what can still grow, from three families, with one weapon at most', () => {
  const d = dice(5)
  let taken: string[] = []
  for (let i = 0; i < 400; i++) {
    const offer = offerFor(taken, d), ranks = ranksOf(taken)
    assert.equal(new Set(offer).size, offer.length)
    if (offer[0] !== GLOW_UP.id) for (const id of offer) assert.ok(eligible(mutationOf(id), ranks), id + ' with ' + taken.join())
    assert.ok(offer.filter(id => mutationOf(id).family === 'weapon').length <= 1)
    if (taken.length < 12) assert.equal(new Set(offer.map(id => mutationOf(id).family)).size, 3)
    taken = [...taken, offer[i % offer.length]!]
  }
  assert.equal(taken[taken.length - 1], GLOW_UP.id, 'an endless match runs out of everything but sparkle')
  const build = buildOf(taken)
  for (const value of Object.values(build)) if (typeof value === 'number') assert.ok(Number.isFinite(value))
  assert.ok(build.damage <= 3 && build.rate <= 2.8 && build.health <= 300 && build.scale <= TALLEST && build.scale >= SMALLEST && build.bounces <= 12 && build.size <= 6)
  assert.ok(!(ranksOf(taken).has('gigantigoo') && ranksOf(taken).has('tiny-terror')), 'nobody is both')
})

test('the list of mutations holds together', () => {
  assert.ok(MUTATIONS.length >= 30)
  assert.equal(new Set(MUTATIONS.map(m => m.id)).size, MUTATIONS.length)
  const ids = new Set(MUTATIONS.map(m => m.id))
  for (const m of MUTATIONS) {
    for (const id of [...m.not ?? [], ...m.after ?? []]) assert.ok(ids.has(id), m.id + ' names ' + id)
    assert.ok(m.line.length < 78, m.id + ' fits its card')
    assert.notDeepEqual(buildOf([...m.after?.slice(0, 1) ?? [], m.id]), buildOf(m.after?.slice(0, 1) ?? []), m.id + ' does something')
  }
  for (const combo of COMBOS) assert.deepEqual(buildOf(combo.needs.map(need => typeof need === 'string' ? need : need[0]!)).combos.includes(combo.id), true, combo.id)
  // The order they were taken in changes nothing.
  const some = ['cinder-gland', 'rubber-riot', 'spare-arm', 'gigantigoo', 'cinder-gland', 'big-glob']
  assert.deepEqual(buildOf(some), buildOf([...some].reverse()))
})

test('superballs bounce, split and go off, and a fireball among them goes off at every wall', () => {
  const seen = (taken: string[]) => {
    const { match, a } = duel(taken)
    return run(match, 60, tick => new Map([[a.id, { ...still(0), aim: [0.6, 0, 0.8] as [number, number, number], muzzle: [0, 1.3, 0] as [number, number, number], fire: tick < 1 }]]))
  }
  const count = (events: WizEvent[], type: WizEvent['type']) => events.filter(e => e.type === type).length
  assert.equal(count(seen([]), 'bounce'), 0)
  assert.ok(count(seen(['rubber-riot', 'rubber-riot']), 'bounce') >= 3)
  assert.ok(count(seen(['rubber-riot', 'rubber-riot', 'multiball', 'multiball']), 'bounce') > count(seen(['rubber-riot', 'rubber-riot']), 'bounce'))
  const cinder = ['cinder-gland', 'cinder-gland', 'cinder-gland']
  assert.equal(count(seen(cinder), 'boom'), 1)
  assert.ok(count(seen(['rubber-riot', 'rubber-riot', ...cinder]), 'boom') >= 3)
})

test('mines, turrets and buddies fight for their owner, and a turret can be shot down', () => {
  const mine = duel(['mine-clutch'])
  run(mine.match, HZ, tick => new Map([[mine.a.id, { ...still(), deploy: tick < 1 }]]))
  assert.equal(mine.match.state.mines.length, 1)
  mine.a.at = [18, 0, 14]
  mine.b.at = [2, 0, 13]
  const boom = run(mine.match, 40, () => none)
  assert.ok(boom.some(e => e.type === 'armed') && boom.some(e => e.type === 'boom' && e.cause === 'mine') && mine.b.health < 60 && mine.a.health === 100)

  const turret = duel(['spore-turret'])
  const shots = run(turret.match, HZ * 3, tick => new Map([[turret.a.id, { ...still(Math.PI), deploy: tick < 1 }]]))
  assert.ok(shots.some(e => e.type === 'shot' && e.kind === 'spore' && e.by === turret.a.id) && turret.b.health < 100)
  assert.equal(turret.match.state.turrets.length, 1)
  turret.a.at = [18, 0, 14]; turret.b.at = [2, 0, 9]; turret.b.health = 100
  const down = run(turret.match, HZ * 2, () => new Map([[turret.b.id, { ...still(0), aim: [0, -0.2, 0.98] as [number, number, number], muzzle: [0, 1.3, 0.4] as [number, number, number], fire: true }]]))
  assert.ok(down.some(e => e.type === 'wilt'))

  const bud = duel(['buddy-bud', 'buddy-bud'])
  assert.ok(run(bud.match, HZ * 2, () => none).some(e => e.type === 'shot' && e.kind === 'bud') && bud.b.health < 100)
})

test('plates, buddies on guard, dashes and the first moments after coming back are what they say', () => {
  const plates = duel([], ['thick-skin'])
  run(plates.match, 25, () => new Map([[plates.a.id, shootSouth()]]))
  assert.ok(plates.b.plates < 30 && plates.b.health === 100)
  const guard = duel([], ['buddy-bud', 'bodyguard'])
  assert.equal(run(guard.match, 20, tick => new Map([[guard.a.id, shootSouth({ fire: tick < 1 })]])).filter(e => e.type === 'guard').length, 1)
  assert.equal(guard.b.health, 100)
  const safe = duel()
  safe.b.safeUntil = 9999
  run(safe.match, 60, () => new Map([[safe.a.id, shootSouth()]]))
  assert.equal(safe.b.health, 100)
})

test('sizes change what somebody is: how much of them there is to hit, how high they look and what they shoot', () => {
  const first = (taken: string[], from = 1) => { const { match, a } = duel(taken); a.size = from; run(match, HZ, () => none); run(match, 2, tick => new Map([[a.id, shootSouth({ fire: tick < 1 })]])); return { size: a.size, shot: match.state.shots[0]!.size } }
  const plain = first([]), giant = first(['gigantigoo', 'gigantigoo', 'gigantigoo']), tiny = first(['tiny-terror', 'tiny-terror'])
  assert.equal(plain.size, 1); assert.equal(giant.size, TALLEST); assert.ok(tiny.size < 0.45 && tiny.size >= SMALLEST)
  assert.ok(giant.shot > plain.shot * 1.9 && tiny.shot < plain.shot)
  assert.ok(first(['big-glob', 'big-glob', 'big-glob']).shot > plain.shot * 4 && first([...Array(9).fill('big-glob'), 'gigantigoo']).shot <= BIGGEST)
  // Over a small head, and into a big one.
  const high = (theirs: string[]) => { const { match, a, b } = duel([], theirs); b.size = match.build(b).scale; run(match, 30, () => new Map([[a.id, shootSouth({ muzzle: [0, 2.1, -0.4] })]])); return b.health < match.build(b).health }
  assert.equal(high(['tiny-terror', 'tiny-terror']), false); assert.equal(high([]), false); assert.equal(high(['gigantigoo', 'gigantigoo']), true)
})

test('growing by hits, being shrunk and trodden on, and climbing out of what is left', () => {
  const spurt = duel(['growth-spurt'], ['thick-skin', 'thick-skin', 'thick-skin'])
  run(spurt.match, HZ, () => new Map([[spurt.a.id, shootSouth()]]))
  assert.ok(spurt.a.size > 1.2 && spurt.b.size === 1)

  const shrink = duel(['shrink-spit', 'gigantigoo'])
  run(shrink.match, HZ, tick => new Map([[shrink.a.id, shootSouth({ fire: tick < 1 })]]))
  assert.ok(Math.abs(shrink.b.size - 0.5) < 0.01)
  shrink.b.health = 100; shrink.a.at = [2, 0, 6.6]
  const trodden = run(shrink.match, 2, () => none)
  assert.ok(trodden.some(e => e.type === 'tread') && trodden.some(e => e.type === 'fall'), 'Fee Fi Fo')
  const regrow = duel(['shrink-spit'])
  run(regrow.match, HZ * 5, tick => new Map([[regrow.a.id, shootSouth({ fire: tick < 1 })]]))
  assert.equal(regrow.b.size, 1)

  const doll = duel([], ['nesting-doll'])
  doll.b.health = 5
  const once = run(doll.match, 40, tick => new Map([[doll.a.id, shootSouth({ fire: tick < 1 })]]))
  assert.equal(once.filter(e => e.type === 'molt').length, 1); assert.equal(once.filter(e => e.type === 'fall').length, 0)
  assert.ok(doll.b.alive && doll.b.size < 0.7 && doll.b.health < 50)
  assert.equal(run(doll.match, HZ * 4, () => new Map([[doll.a.id, shootSouth({ aim: [0, -0.09, -0.995] })]])).filter(e => e.type === 'fall').length, 1, 'once a round')
})

test('a cube oozes after somebody, low and slow, and goes off when it is touched or shot', () => {
  const plant = (id: number) => (tick: number) => new Map([[id, { ...still(Math.PI), deploy: tick < 1 }]])
  const booms = (events: WizEvent[]) => events.filter(e => e.type === 'boom' && e.cause === 'cube').length
  const touch = duel(['gelatinous-cube'])
  run(touch.match, 1, plant(touch.a.id))
  const [cube] = touch.match.state.cubes, from = cube!.at[2]
  run(touch.match, HZ, () => none)
  const went = from - touch.match.state.cubes[0]!.at[2]
  assert.ok(went > 0.8 && went <= CUBE.pace && CUBE.pace < 8.6 / 3, 'toward them, much slower than anybody runs')
  const met = run(touch.match, HZ * 4, () => none)
  assert.equal(booms(met), 1); assert.ok(touch.b.health < 100 && touch.match.state.cubes.length === 0)
  assert.equal(touch.a.health, 100, 'never its owner')

  // Whoever it is after can shoot it from where it does not reach.
  const shot = duel(['gelatinous-cube']); shot.a.at = [2, 0, 16]
  run(shot.match, 20, plant(shot.a.id))
  const popped = run(shot.match, 40, () => new Map([[shot.b.id, { ...still(0), aim: [0, -0.08, 0.997] as [number, number, number], muzzle: [0, 1.2, 0.4] as [number, number, number], fire: true }]]))
  assert.equal(booms(popped), 1); assert.equal(shot.b.health, 100)

  // Its owner's shots go through it, until there is somebody beside it.
  const own = duel(['gelatinous-cube']), aim: [number, number, number] = [0, -0.25, -0.97]
  run(own.match, 40, plant(own.a.id))
  assert.equal(booms(run(own.match, 30, () => new Map([[own.a.id, shootSouth({ aim })]]))), 0)
  own.b.at = [2, 0, own.match.state.cubes[0]!.at[2] - 2]
  assert.equal(booms(run(own.match, 30, () => new Map([[own.a.id, shootSouth({ aim })]]))), 1); assert.ok(own.b.health < 100)

  // Over the ledges and through the drains, wherever they are.
  const far = duel(['gelatinous-cube']); far.b.health = 9999
  for (const [i, spawn] of far.match.arena.spawns.entries()) {
    far.a.at = [...spawn]; far.b.at = [...far.match.arena.spawns[(i + 3) % far.match.arena.spawns.length]!]; far.match.state.cubes = []; far.a.cubeAt = 0; far.a.health = far.b.health = 1e9
    run(far.match, 1, plant(far.a.id)); far.match.state.cubes[0]!.until = 1e9
    assert.equal(booms(run(far.match, HZ * 45, () => none)), 1, 'reached from way in ' + i)
  }
})

test('a trap on a wall or a floor bites whoever goes past, throws them, and bites again', () => {
  const set = (aim: [number, number, number], taken = ['mouth-trap']) => { const d = duel(taken, []); d.a.at = [2, 0, 10]; d.b.at = [2, 0, 6]; d.b.health = 9999; run(d.match, HZ, tick => new Map([[d.a.id, { ...still(Math.PI), aim, deploy: tick === 1 }]])); return d }
  const bites = (events: WizEvent[]) => events.filter(e => e.type === 'bite').length
  // Pointed at a wall close by it goes on that wall, and feels right across the lane.
  const wall = set([1, 0, 0]), [trap] = wall.match.state.traps
  assert.deepEqual(trap!.normal, [-1, 0, 0]); assert.ok(trap!.at[1] > 0.4 && trap!.line > 1.5)
  wall.a.at = [18, 0, 14]
  assert.equal(bites(run(wall.match, 60, () => none)), 0, 'nobody went past')
  const past = run(wall.match, 60, () => new Map([[wall.b.id, { ...still(0), move: [0, 1] as [number, number] }]]))
  assert.equal(bites(past), 1); assert.equal(wall.b.health, 9999 - TRAP.damage)
  const chew = () => run(wall.match, HZ * TRAP.chews, () => { wall.b.at = [2, 0, 6]; wall.b.velocity = [0, 0, 0]; return none })
  chew(); wall.b.at = [2, 0, trap!.at[2]]; wall.b.velocity = [0, 0, 0]
  assert.equal(bites(run(wall.match, 10, () => none)), 1, 'and again')
  // Over the line is past it.
  chew(); wall.b.at = [2, trap!.at[1] + 0.6, trap!.at[2]]; wall.b.velocity = [0, 2, 0]
  assert.equal(bites(run(wall.match, 3, () => none)), 0)

  // Pointed anywhere else it lies on the floor, and throws people into the air. Never its owner.
  const floor = set([0, -0.3, -0.95]), [mouth] = floor.match.state.traps
  assert.deepEqual(mouth!.normal, [0, 1, 0])
  floor.a.at = [...mouth!.at]; assert.equal(bites(run(floor.match, 5, () => none)), 0); floor.a.at = [18, 0, 14]
  floor.b.at = [...mouth!.at]; run(floor.match, 20, () => none)
  assert.ok(floor.b.at[1] > 2)
  // Shot at, it is gone; and with a Cinder Gland it breathes fire.
  floor.b.at = [2, 0, 5]; floor.b.velocity = [0, 0, 0]
  run(floor.match, HZ, () => { const [x, y, z] = [mouth!.at[0] - 2, 0.15 - 1.3, mouth!.at[2] - 5], l = Math.hypot(x, y, z); return new Map([[floor.b.id, { ...still(0), aim: [x / l, y / l, z / l] as [number, number, number], muzzle: [0, 1.3, 0] as [number, number, number], fire: true }]]) })
  assert.equal(floor.match.state.traps.length, 0)
  const hot = set([1, 0, 0], ['mouth-trap', 'cinder-gland']); hot.b.at = [2, 0, hot.match.state.traps[0]!.at[2]]
  assert.ok(run(hot.match, 5, () => none).some(e => e.type === 'boom' && e.cause === 'trap') && hot.b.burnUntil > hot.match.state.tick)
})

test('one button plants everything somebody has, one after another, and says beforehand which', () => {
  const { match, a, b } = duel(['gelatinous-cube', 'spore-turret', 'mouth-trap', 'mine-clutch']), planted: string[] = []
  b.health = 1e9; assert.equal(duel().match.plants(duel().a), null)
  for (let i = 0; i < HZ * 2; i++) {
    const next = match.plants(a)!
    for (const e of match.step(new Map([[a.id, { ...still(Math.PI), deploy: true }]]))) if (e.type === 'cube' || e.type === 'turret' || e.type === 'trap' || e.type === 'mine') { planted.push(e.type); assert.equal(e.type, next.kind) }
  }
  assert.deepEqual([...planted.slice(0, 4)].sort(), ['cube', 'mine', 'trap', 'turret'])
  const { cubes, turrets, traps, mines } = match.state
  assert.deepEqual([cubes.length, turrets.length], [1, 1]); assert.ok(traps.length >= 1 && mines.length >= 1)
  // Never more than somebody may have out.
  run(match, HZ * 12, () => new Map([[a.id, { ...still(Math.PI), deploy: true }]]))
  const build = match.build(a)
  for (const [list, most] of [[match.state.cubes, build.cubes], [match.state.turrets, build.turrets], [match.state.traps, build.traps], [match.state.mines, build.mines]] as const) assert.ok(list.length <= most)
  match.state.phase = 'won'; match.state.restUntil = match.state.tick; run(match, 2, () => none)
  assert.deepEqual([match.state.cubes.length, match.state.traps.length], [0, 0], 'a new round begins with nothing about')
})

test('the bigger powers do what their cards say', () => {
  const fired = (taken: string[], seconds: number, more: Partial<Input> = {}) => { const { match, a, b } = duel(taken); b.health = 9999; return { seen: run(match, HZ * seconds, () => new Map([[a.id, shootSouth(more)]])), match, a, b } }
  const booms = (events: WizEvent[], cause: string) => events.filter(e => e.type === 'boom' && e.cause === cause).length
  assert.ok(booms(fired(['bad-weather'], 5).seen, 'meteor') >= 2)
  assert.ok(booms(fired(['pop-rocks'], 1).seen, 'pop') >= 3)
  assert.ok(fired(['cold-snot'], 2).seen.some(e => e.type === 'frozen'))
  const chain = fired(['static-sac'], 1)
  assert.ok(chain.seen.some(e => e.type === 'hit' && e.cause === 'chain' && e.who === chain.b.id), 'with nobody else about it bites the same one')
  const hole = duel(['plughole']); hole.b.health = 9999
  const pulled = run(hole.match, HZ * 3, tick => new Map([[hole.a.id, { ...shootSouth({ fire: tick < 1 }), aim: [0, -0.18, -0.98] as [number, number, number] }]]))
  assert.equal(pulled.filter(e => e.type === 'hole').length, 1); assert.equal(booms(pulled, 'hole'), 1); assert.equal(hole.match.state.holes.length, 0)
  const flop = duel(['belly-flop']); flop.b.at = [2, 0, 12]
  assert.equal(booms(run(flop.match, HZ, tick => new Map([[flop.a.id, { ...still(), jump: tick < 2 }]])), 'flop'), 1); assert.ok(flop.b.health < 100 && flop.a.health === 125)
  // Shots swell on the way, and a wrecking ball at every wall.
  const snow = duel(['snowballer', 'rubber-riot']), size: number[] = []
  for (let i = 0; i < 80; i++) { snow.match.step(new Map([[snow.a.id, { ...still(0), aim: [0.6, 0, 0.8] as [number, number, number], muzzle: [0, 1.3, 0] as [number, number, number], fire: i < 1 }]])); const [s] = snow.match.state.shots; if (s) size.push(s.size) }
  assert.ok(size.every((s, i) => !i || s >= size[i - 1]!) && Math.max(...size) > size[0]! * 3 && Math.max(...size) <= BIGGEST)
  const burst = duel(['rubber-riot', 'pinata'])
  assert.ok(run(burst.match, HZ * 4, tick => new Map([[burst.a.id, { ...still(0), aim: [0.6, 0, 0.8] as [number, number, number], muzzle: [0, 1.3, 0] as [number, number, number], fire: tick < 1 }]])).some(e => e.type === 'burst'))
  // A bowling ball stays on the floor and comes back off the walls.
  const bowl = duel(['bowling-gland']); bowl.a.weapon = 'bowl'; bowl.b.at = [18, 0, 14]
  let high = 0
  const rolled = run(bowl.match, HZ * 3, tick => { if (tick > 40) for (const s of bowl.match.state.shots) high = Math.max(high, s.at[1]); return new Map([[bowl.a.id, shootSouth({ fire: tick < 1 })]]) })
  assert.ok(high > 0 && high < 0.7 && rolled.filter(e => e.type === 'bounce' && e.kind === 'bowl').length >= 2)
})

test('every mutation pays while its owner is still up, and the wildest pile of them stays in bounds', () => {
  // Somebody who has gone down for good leaves nothing that hurts anybody, whatever they had grown.
  for (const m of MUTATIONS) {
    const { match, a, b } = duel([], [...m.after?.slice(0, 1) ?? [], m.id]), dolls = match.build(b).dolls
    b.molts = dolls; b.health = 1; b.at = [2, 0, 12.5]; a.health = 100
    const seen = run(match, 30, () => new Map([[a.id, shootSouth()]]))
    assert.ok(seen.some(e => e.type === 'fall' && e.who === b.id), m.id)
    assert.ok(!seen.some(e => e.type === 'boom' && e.by === b.id), m.id + ' only goes off once it is too late')
  }
  const everything = MUTATIONS.filter(m => m.id !== 'tiny-terror').flatMap(m => Array<string>(m.most).fill(m.id)), match = new Match(bots(8, 0, 11))
  for (const f of match.state.fighters) f.taken = [...everything]
  let most = 0
  for (let i = 0; i < HZ * 40; i++) {
    match.step(none)
    const { shots, holes, puddles } = match.state
    most = Math.max(most, shots.length)
    assert.ok(shots.length <= LIMITS.shots && holes.length <= LIMITS.holes && match.state.cubes.length <= LIMITS.cubes && match.state.traps.length <= LIMITS.traps && puddles.length <= LIMITS.puddles && shots.every(s => s.size <= BIGGEST && Number.isFinite(s.damage) && s.at.every(Number.isFinite)))
    for (const f of match.state.fighters) if (f.alive) assert.ok(f.size >= SMALLEST && f.size <= TALLEST && f.at.every(Number.isFinite) && (f.under > 0 || !match.arena.solid(f.at[0], f.at[1] + 0.5, f.at[2])))
  }
  assert.ok(most > 40 && match.state.round > 1)
})

test('what people send is held to what a body can do', () => {
  const wild = { move: [90, NaN], yaw: Infinity, pitch: 9, aim: [0, 0, 0], muzzle: [40, 40, 40], fire: 1, jump: true, dash: 'yes', deploy: null, weapon: 'cannon', pick: 7, nudge: [5, 5] } as unknown as Input
  const input = cleanInput(wild)
  assert.deepEqual(input.move, [1, 0]); assert.equal(input.pick, null); assert.equal(input.weapon, null); assert.equal(input.fire, false); assert.equal(input.dash, false)
  assert.ok(Math.hypot(...input.muzzle) < 3 && Math.abs(Math.hypot(...input.aim) - 1) < 1e-9 && Math.hypot(...input.nudge) < 0.15)
  const { match, a } = duel()
  run(match, HZ * 2, () => new Map([[a.id, { ...wild, jump: false }]]))
  assert.ok(!match.arena.solid(a.at[0], 1, a.at[2]) && !match.arena.blocked(a.at[0], a.at[2], BODY.radius, a.at[1]))
  // A weapon nobody has grown stays out of reach.
  run(match, 1, () => new Map([[a.id, { ...still(), weapon: 'rail' as const }]]))
  assert.equal(a.weapon, 'gel')
})

test('people can come and go, and a bot can keep a place warm', () => {
  const match = new Match(bots(3, 0)), late = match.join('Late', 'human')
  assert.deepEqual(late.taken, [])
  match.handOver(late.id, 'bot')
  run(match, HZ * 20, () => none)
  match.handOver(late.id, 'human')
  match.leave(late.id)
  assert.equal(match.state.shots.some(s => s.owner === late.id), false)
  run(match, HZ, () => none)
  assert.notEqual(match.state.phase, 'over')
  for (const f of match.state.fighters.slice(0, 2)) match.leave(f.id)
  assert.equal(match.state.phase, 'over')
  assert.throws(() => new Match({ ...bots(9), target: 5 }))
  assert.equal(arenaOf('undergloop'), arenaOf('undergloop'))
})

test('better bots win more, and none of them sees through walls', () => {
  let easy = 0, hard = 0
  for (let seed = 0; seed < 6; seed++) {
    const match = new Match({ seed, arena: 'undergloop', target: 5, countdown: 0, fighters: [{ name: 'E', kind: 'bot', skill: 'easy' }, { name: 'H', kind: 'bot', skill: 'hard' }] })
    for (let i = 0; i < HZ * 600 && match.state.phase !== 'over'; i++) match.step(none)
    easy += match.state.fighters[0]!.score; hard += match.state.fighters[1]!.score
  }
  assert.ok(hard > easy * 1.6, `${hard} to ${easy}`)
  const { match, a, b } = duel()
  match.handOver(a.id, 'bot')
  a.at = [-22, 0, 16]; b.at = [22, 0, -16]
  match.step(none)
  for (let i = 0; i < 12; i++) match.step(none)
  assert.equal(match.state.brains[a.id]!.prey, -1)
})

test('the way in stands in the Cube World studio, clear of its doorway, its targets and its walls, and the way out does not lead straight back in', () => {
  const inside = (at: readonly number[]) => spaceZone([at[0]!, 1.65, at[2]!]) === 'cube-world'
  // Doormen and all, it fits between the walls.
  for (const [x, z] of [[-2.95, -1.3], [-2.95, -0.2], [2.8, -1.3], [2.8, -0.2], [-1.66, 0.75], [1.66, 0.75]] as const) { const at = wizGatePoint([x, 0, z]); assert.ok(at[0] > CUBE_WING.minX && at[0] < CUBE_WING.maxX && at[2] > CUBE_WING.minZ && at[2] < CUBE_WING.maxZ, 'corner ' + at) }
  // A visitor on the pad sees every target, 1.7 m to either side at most, past its near edge.
  const stage = ([x, , z]: readonly number[]) => { const dx = x! - CUBE_STAGE.pad[0], dz = z! - CUBE_STAGE.pad[2], s = Math.sin(CUBE_STAGE.yaw), c = Math.cos(CUBE_STAGE.yaw); return [c * dx - s * dz, s * dx + c * dz] }
  const [x, z] = stage(wizGatePoint([-2.95, 0, -0.75]))
  assert.ok(Math.atan2(x!, z!) > Math.atan2(1.7, 4.6), 'the doorman stands in the way of a target')
  const mouth = wizGatePoint([0.3, 1.65, -0.2]), local = wizGateLocal(mouth)
  assert.ok(Math.abs(local[0] - 0.3) < 0.01 && Math.abs(local[2] + 0.2) < 0.01)
  assert.ok(inside(mouth) && inside(WIZ_RETURN.position) && wizGateLocal(WIZ_RETURN.position)[2] < -1.2)
  assert.equal(spaceZone(WIZ_SPACE.origin), 'wizbattle')
  const { width, depth } = arenaOf('undergloop')
  for (const x of [-1, 1]) for (const z of [-1, 1]) assert.equal(spaceZone([WIZ_SPACE.origin[0] + x * width, 1.65, WIZ_SPACE.origin[2] + z * depth]), 'wizbattle')
})
