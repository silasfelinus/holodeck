import assert from 'node:assert/strict'
import test from 'node:test'
import { CART, COMBOS, MUTATIONS, buildOf, makes, partsOfCombo } from '../packages/wizbattle/mutations.ts'
import type { Mutation } from '../packages/wizbattle/mutations.ts'
import { PARTS, PART_IDS } from '../packages/wizbattle/parts.ts'
import type { Group, Rule } from '../packages/wizbattle/parts.ts'
import { HZ, LIMITS, Match, WIDEST, still } from '../packages/wizbattle/match.ts'
import type { Input, Shot, WizEvent } from '../packages/wizbattle/match.ts'
import { frameOf, sightOf } from '../packages/wizbattle/wire.ts'
import type { Sight } from '../packages/wizbattle/wire.ts'

const none = new Map<number, Input>()
/** Two people down an open stretch, and as many bots with the same powers as anybody wants. */
function duel(taken: string[] = [], theirs: string[] = []) {
  const match = new Match({ seed: 3, arena: 'undergloop', target: 0, countdown: 0, fighters: [{ name: 'A', kind: 'human' }, { name: 'B', kind: 'human' }] })
  const [a, b] = match.state.fighters as [typeof match.state.fighters[0], typeof match.state.fighters[0]]
  a.taken = [...taken]; b.taken = [...theirs]
  for (const [f, z] of [[a, 14], [b, 6]] as const) { f.at = [2, 0, z]; f.safeUntil = 0; f.health = 1e6; f.plates = match.build(f).plates }
  return { match, a, b }
}
const south = (more: Partial<Input> = {}): Input => ({ ...still(Math.PI), aim: [0, 0, -1], muzzle: [0, 1.3, -0.4], fire: true, ...more })
const aimed = (x: number, y: number, z: number): Partial<Input> => { const l = Math.hypot(x, y, z); return { aim: [x / l, y / l, z / l] } }
function run(match: Match, steps: number, input: (tick: number) => Map<number, Input> = () => none, look?: () => void) {
  const seen: WizEvent[] = []
  for (let i = 0; i < steps; i++) { seen.push(...match.step(input(i))); look?.() }
  return seen
}
const count = (events: WizEvent[], type: WizEvent['type']) => events.filter(e => e.type === type).length
/** One shot, or as many as fit in that long. */
const shoot = (taken: string[], seconds: number, more: Partial<Input> = {}, held = 1, away = false) => { const d = duel(taken); if (away) d.b.at = [18, 0, 14]; const most = { shots: 0, size: 0, gen: 0 }; const seen = run(d.match, HZ * seconds, tick => new Map([[d.a.id, south({ fire: tick < held, ...more })]]), () => { for (const s of d.match.state.shots) { most.size = Math.max(most.size, s.size); most.gen = Math.max(most.gen, s.gen) } most.shots = Math.max(most.shots, d.match.state.shots.length) }); return { ...d, seen, most } }
const steep: Partial<Input> = aimed(0, -0.35, -0.94)

test('a mutation is plain data, and every kind of part can be had', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(MUTATIONS)), MUTATIONS)
  assert.deepEqual(JSON.parse(JSON.stringify(COMBOS)), COMBOS)
  const had = new Set([...MUTATIONS, ...COMBOS].flatMap(m => Object.keys(m.adds)))
  // (What hunts by itself is only ever hatched.)
  for (const id of PART_IDS) if (id !== 'hunt') assert.ok(had.has(id), id + ' is in nobody\'s hands')
  const groups = new Set<Group>(MUTATIONS.flatMap(m => Object.keys(m.adds)).filter(id => id in PARTS).map(id => PARTS[id as keyof typeof PARTS].group))
  assert.equal(groups.size, 7)
  // One nobody has thought of yet: three parts and a look, and the match has never heard of it.
  const made: Mutation = { id: 'test-only', name: 'Test Only', family: 'splice', line: 'x', most: 1, adds: { homing: 1, sticky: 1, chill: 1.4 } }
  const { match, a } = duel(), build = match.build(a)
  Object.assign(build, made.adds)
  run(match, 50, tick => new Map([[a.id, south({ fire: tick < 1, ...steep })]]))
  assert.ok(match.state.shots.some(s => s.mode === 'stuck' && s.parts.chill === 1.4))
})

test('any two powers go together', () => {
  const ids = MUTATIONS.map(m => m.id), wild = (s: Shot) => s.at.every(Number.isFinite) && s.velocity.every(Number.isFinite) && Number.isFinite(s.damage) && s.size > 0
  for (let i = 0; i < ids.length; i++) for (let j = i; j < ids.length; j++) {
    const { match, a, b } = duel([ids[i]!, ids[j]!])
    a.weapon = match.build(a).weapons.at(-1)!
    run(match, 45, tick => new Map([[a.id, south({ deploy: tick === 5, ...aimed(0.25, tick < 20 ? 0.05 : -0.3, -1) })]]), () => { if (!match.state.shots.every(wild) || !b.at.every(Number.isFinite)) assert.fail(ids[i] + ' with ' + ids[j]) })
  }
})

test('the four builds that Silas drew up', () => {
  // The Pinball Wizard: round the room, bigger at every wall, and then it goes off.
  const wizard = shoot(['rubber-riot', 'rubber-riot', 'rubber-riot', 'snowballer', 'short-fuse'], 6, aimed(0.6, 0, 0.8), 1, true)
  assert.ok(wizard.match.build(wizard.a).combos.includes('pinball-wizard'))
  assert.ok(count(wizard.seen, 'bounce') >= 10, 'bounces ' + count(wizard.seen, 'bounce'))
  const sizes = wizard.seen.filter(e => e.type === 'bounce').map(e => e.size)
  assert.ok(sizes.at(-1)! > sizes[0]! * 1.5, 'grows')
  const boom = wizard.seen.find(e => e.type === 'boom')
  assert.ok(boom?.type === 'boom' && boom.size > 2.5, 'goes off')

  // The Pollinator: one becomes many, they lean toward people, and those that miss hatch and hunt.
  const pollen = shoot(['nosy-goo', 'family-tree', 'family-tree', 'fruit-flies'], 5, aimed(0.3, 0.2, -1), 40)
  assert.ok(pollen.most.shots >= 6 && count(pollen.seen, 'hatch') >= 2)
  assert.ok(pollen.seen.filter(e => e.type === 'hit' && e.who === pollen.b.id).length >= 3, 'what hatches bites')

  // The Space Janitor: whoever is near it comes along, toward whoever threw it, and so does what lies about.
  const janitor = duel(['event-horizon', 'homesick', 'big-boot'], ['mine-clutch'])
  run(janitor.match, 1, () => new Map([[janitor.b.id, { ...still(), deploy: true }]]))
  const mine = janitor.match.state.mines[0]!, from = mine.at[2]
  janitor.b.at = [2.6, 0, 5]
  let near = 0
  run(janitor.match, HZ * 3, tick => new Map([[janitor.a.id, south({ fire: tick % 40 === 0 })]]), () => { near = Math.max(near, janitor.b.at[2]) })
  assert.ok(near > 8, 'dragged up the lane, to ' + near); assert.notEqual(janitor.match.state.mines.find(m => m.id === mine.id)?.at[2] ?? 99, from)

  // The Terraformer: jelly to stand on where there was none, that holds on to everybody else.
  const terra = shoot(['slime-mould', 'jelly-floor', 'big-glob'], 4, steep, 100), { match, a, b } = terra
  assert.ok(match.state.slabs.length >= 1 && match.build(a).combos.includes('terraformer'))
  const slab = match.state.slabs[0]!
  assert.ok(slab.at[1] > 0.3); slab.until = 1e9
  for (const f of [a, b]) { f.at = [slab.at[0], slab.at[1] + 0.5, slab.at[2]]; f.velocity = [0, 0, 0] }
  run(match, 40)
  assert.ok(Math.abs(a.at[1] - slab.at[1]) < 0.02, 'it carries'); assert.ok(b.slimedUntil > match.state.tick && a.slimedUntil === 0, 'it holds the others')
})

test('every part does what its card says', () => {
  // Home again, through everybody, on the way there and on the way back.
  const home = shoot(['homesick'], 2), twice = home.seen.filter(e => e.type === 'hit' && e.who === home.b.id).length
  assert.equal(twice, 2)
  assert.ok(shoot(['merry-go-round'], 1.6, {}, 60).match.state.shots.some(s => s.mode === 'orbit'))
  // Stops, waits, and leaves for whoever comes round the corner.
  const fright = duel(['stage-fright']); fright.b.at = [18, 0, 14]
  run(fright.match, 70, tick => new Map([[fright.a.id, south({ fire: tick < 1 })]]))
  assert.equal(fright.match.state.shots[0]?.mode, 'hang')
  fright.b.at = [2, 0, 5]
  assert.ok(run(fright.match, 40).some(e => e.type === 'hit' && e.who === fright.b.id))
  // Gum waits for somebody, and never for its owner.
  const gum = duel(['chewing-gum']); gum.b.at = [18, 0, 14]
  run(gum.match, 60, tick => new Map([[gum.a.id, south({ fire: tick < 1, ...steep })]]))
  const [stuck] = gum.match.state.shots
  assert.equal(stuck?.mode, 'stuck'); gum.a.at = [stuck!.at[0], 0, stuck!.at[2]]
  assert.equal(count(run(gum.match, 30), 'boom'), 0); gum.a.at = [2, 0, 14]; gum.b.at = [stuck!.at[0], 0, stuck!.at[2] + 0.5]
  assert.ok(count(run(gum.match, 30), 'boom') === 1 && gum.b.health < 1e6)
  // What a hit does to somebody.
  const hit = (id: string) => shoot([id], 1).seen, { b: flung } = shoot(['big-boot'], 0.5)
  assert.ok(flung.at[2] < 5.4 && count(hit('elsewhere'), 'warp') === 1 && count(hit('pocket-sand'), 'blind') === 1)
  const acid = duel(['acid-reflux'], ['thick-skin']), plates = acid.b.plates
  run(acid.match, HZ, tick => new Map([[acid.a.id, south({ fire: tick < 1 })]]))
  assert.ok(acid.b.plates < plates - 15 && acid.b.acidUntil > acid.match.state.tick)
  // A cloud is made of what was in the shot.
  const fog = shoot(['bad-breath', 'cold-snot'], 1, steep).match.state.puddles.find(p => p.tall)
  assert.ok(fog?.load.chill && fog.load.gas)
  assert.ok(shoot(['baby-teeth'], 1, steep).match.state.traps.some(t => t.small))
  // Blind, a bot loses whoever it had.
  const bubble = shoot(['soap-gland'], 0.5), plain = shoot([], 0.5)
  assert.ok(bubble.most.size > plain.most.size * 1.7)
})

test('whatever is piled up, there is never too much of it, and never too little either', () => {
  const everything = MUTATIONS.filter(m => m.id !== 'tiny-terror').flatMap(m => Array<string>(m.most).fill(m.id))
  for (const weapon of ['gel', 'scatter', 'needle'] as const) {
    const match = new Match({ seed: 9, arena: 'undergloop', target: 0, countdown: 0, fighters: Array.from({ length: 8 }, (_, i) => ({ name: 'B' + i, kind: 'bot' as const, skill: 'hard' as const })) }), { state } = match
    for (const f of state.fighters) { f.taken = [...everything]; f.weapon = weapon }
    let was: Sight | null = null, bytes = 0, booms = 0, worst = 0, hits = 0
    const told: [number, WizEvent][] = [], seconds = 8
    for (let i = 0; i < HZ * seconds; i++) {
      const events = match.step(none), here = events.filter(e => e.type === 'boom').length
      for (const e of events) { told.push([state.tick, e]); if (e.type === 'hit') hits++; if (e.type === 'boom') assert.ok(e.size <= WIDEST) }
      booms += here; worst = Math.max(worst, here)
      assert.ok(state.shots.length <= LIMITS.shots && state.puddles.length <= LIMITS.puddles && state.slabs.length <= LIMITS.slabs && state.traps.length <= LIMITS.traps && state.late.length <= LIMITS.late)
      for (const f of state.fighters) assert.ok(state.shots.filter(s => s.owner === f.id && s.until > state.tick).length <= LIMITS.each)
      assert.ok(state.shots.every(s => s.gen <= LIMITS.gens + 1))
      if (i % 2) { const now = sightOf(match); bytes += JSON.stringify(frameOf(was, now, state.tick, told.splice(0))).length; was = now }
    }
    // A line to a headset carries all of it, and nobody is short of explosions.
    assert.ok(bytes / seconds < 260_000, weapon + ' sends ' + Math.round(bytes / seconds / 1000) + ' kB a second')
    assert.ok(worst <= LIMITS.booms && booms > seconds * 8 && hits > seconds * 4, `${booms} booms, ${worst} at once, ${hits} hits`)
  }
  // Where there is no room for more of them, what there is hits as hard as all of them would have.
  const { match, a } = duel(['family-tree', 'family-tree', 'family-tree']), full = duel(['family-tree', 'family-tree', 'family-tree'])
  const worth = (m: Match) => m.state.shots.filter(s => s.kind === 'gel').reduce((sum, s) => sum + s.damage, 0)
  run(match, 30, tick => new Map([[a.id, south({ fire: tick < 1, ...aimed(0, 0, 1) })]]))
  for (let i = 0; i < LIMITS.each; i++) full.match.launch(full.a, 'bit', [2, 3, 14], [0, 1, 0], 0.01, { size: 0.1, damage: 0, gravity: 0, life: 99, bounces: 0, pierce: 0, blast: 0, fire: false, gen: 0 })
  run(full.match, 30, tick => new Map([[full.a.id, south({ fire: tick < 1, ...aimed(0, 0, 1) })]]))
  assert.ok(worth(full.match) > worth(match) * 0.6, `${worth(full.match)} of ${worth(match)}`)
})

test('combinations are found in what somebody has, whatever they are made of', () => {
  for (const combo of COMBOS) {
    const needs = combo.needs.map(need => typeof need === 'string' ? need : need[0]!)
    assert.ok(needs.length >= 2 && combo.line.length < 78 && combo.name.length < 24, combo.name)
    for (const id of partsOfCombo(combo)) assert.ok(MUTATIONS.some(m => m.id === id), combo.name + ' wants ' + id)
    assert.ok(!makes(combo, id => id === needs[0]))
    const build = buildOf(needs), before = buildOf(needs.slice(1))
    assert.ok(build.combos.includes(combo.id) && !before.combos.includes(combo.id))
  }
  for (const id of PART_IDS) assert.ok((PARTS[id] as Rule).most > 0)
})

test('what comes home goes through somebody, turns round behind them, and goes through them again', () => {
  const { match, a, b } = duel(['homesick']), at: number[] = []
  let last = b.health, home = false
  run(match, HZ * 3, tick => new Map([[a.id, south({ fire: tick < 1 })]]), () => {
    if (b.health < last) at.push(match.state.tick)
    last = b.health; home ||= match.state.shots.some(s => s.mode === 'back' && Math.hypot(s.at[0] - a.at[0], s.at[2] - a.at[2]) < 2)
  })
  assert.equal(at.length, 2)
  assert.ok(at[1]! - at[0]! > 5 && home, 'once each way, and home')
})

test('the pushcart: the gun is slow to come round, its owner never is, and behind it is the place to be', () => {
  const facing = (yaw: number, more: Partial<Input> = {}): Input => ({ ...still(yaw), aim: [Math.sin(yaw), 0, Math.cos(yaw)], muzzle: [0, 1.3, 0], ...more })
  const cart = (taken: string[] = [], theirs: string[] = []) => { const d = duel(['pushcart', ...taken], theirs); d.a.weapon = 'cart'; run(d.match, 1, () => new Map([[d.a.id, facing(0)]])); return d }
  const off = (f: { cartYaw: number | null }, yaw: number) => Math.abs(Math.atan2(Math.sin(f.cartYaw! - yaw), Math.cos(f.cartYaw! - yaw)))
  /** Seconds until it points the other way. */
  const about = (taken: string[]) => { const { match, a } = cart(taken); let steps = 0; while (off(a, Math.PI) > 0.05 && steps < 999) { run(match, 1, () => new Map([[a.id, facing(Math.PI)]])); steps++; assert.equal(a.yaw, Math.PI, 'nobody\'s view waits for it') } return steps / HZ }
  const slow = about([])
  assert.ok(slow > 2 && slow < 4, slow + ' s to turn round')
  assert.ok(about(['twitch-gland']) < slow * 0.8, 'the combination helps')

  // Putting it away and getting it out again is no way of turning it.
  const swap = cart(); swap.a.taken.push('needle-gland')
  for (const weapon of ['needle', 'cart'] as const) run(swap.match, 2, () => new Map([[swap.a.id, facing(Math.PI, { weapon })]]))
  assert.ok(off(swap.a, 0) < 0.2)

  // What leaves it goes where it points, not where its owner looks by now.
  const early = cart(); run(early.match, 60, () => new Map([[early.a.id, facing(Math.PI / 2, { fire: true })]]))
  const shot = early.match.state.shots[0]!
  assert.ok(off(early.a, Math.atan2(shot.velocity[0], shot.velocity[2])) < 0.3 && off(early.a, Math.PI / 2) > 0.3)

  // It rolls ahead better than anywhere else, and not as fast as legs.
  const pace = (yaw: number, taken = true) => { const { match, a } = taken ? cart() : duel(); a.at = [2, 0, 10]; let most = 0; if (taken) a.cartYaw = yaw; run(match, 45, () => new Map([[a.id, facing(yaw, { move: [0, -1] })]]), () => { most = Math.max(most, Math.hypot(a.velocity[0], a.velocity[2])) }); return most }
  assert.ok(pace(Math.PI) > pace(0) * 1.3 && pace(0) > pace(Math.PI / 2) * 1.1 && pace(Math.PI) < pace(Math.PI, false) * 0.9)

  // The shield is at the front, and nowhere else.
  const hurt = (yaw: number) => { const d = duel([], ['pushcart']); d.b.weapon = 'cart'; run(d.match, 1, () => new Map([[d.b.id, facing(yaw)]])); const was = d.b.health; run(d.match, 20, t => new Map([[d.a.id, south({ fire: t < 1 })], [d.b.id, facing(yaw)]])); return was - d.b.health }
  assert.ok(hurt(Math.PI) > 10 && Math.abs(hurt(0) / hurt(Math.PI) - CART.through) < 0.05)

  // More powers than there are steps to fire them in are not lost: as many shots, each of them worse.
  const fast = (taken: string[]) => { const d = cart(taken); d.a.cartYaw = Math.PI; const { health } = d.b, seen = run(d.match, HZ * 3, () => { d.b.at = [2, 0, 6]; d.b.velocity = [0, 0, 0]; return new Map([[d.a.id, facing(Math.PI, { fire: true })]]) }, () => assert.ok(d.match.state.shots.length <= LIMITS.each)); return { shots: count(seen, 'shot'), hurt: health - d.b.health } }
  const one = fast([]), wild = fast(['twitch-gland', 'twitch-gland', 'twitch-gland', 'overtime'])
  assert.ok(one.shots > 45 && wild.shots <= HZ * 1.5 + 1 && wild.hurt > one.hurt * 1.4, JSON.stringify([one, wild]))
})
