import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ADS, BLADES, SHOPS, STAR_ADS } from '../packages/superfamous/brands.ts'
import { BILLS, CIVIC } from '../packages/superfamous/civic.ts'
import { TURF_IDS } from '../packages/superfamous/turf.ts'
import { CAFE, CITY, HEIGHTS, HILL_SIGN, LIFT, cityPlan, liftAt } from '../packages/superfamous/plan.ts'
import type { Vec3 } from '../packages/superfamous/plan.ts'
import { Solids } from '../packages/superfamous/solids.ts'
import { FLY, fistWish, glide, reachOf, reachesOut, stickWish, tunnel } from '../packages/superfamous/flight.ts'
import { FIRE, FireField, Palm, airshipAt } from '../packages/superfamous/fire.ts'
import { GRAB, HUNT_KEY, Hunt } from '../packages/superfamous/hunt.ts'
import { BLOCK, BREATH, CRITICS, Critics, Kit, KIT_KEY, Quarry, atMouth, breathInto } from '../packages/superfamous/powers.ts'
import { Body } from '../packages/superfamous/moves.ts'
import { planMark, readSquares } from '../packages/superfamous/set.ts'
import { castCity, castGround } from '../packages/superfamous/shape.ts'

const plan = cityPlan(), solids = new Solids(plan.solids)
const eyes: Vec3 = [CAFE.arrival[0], 1.65, CAFE.arrival[2]]

test('six crews hold the city: each has its own shops, windows and blade signs, and no name is used twice', () => {
  for (const turf of TURF_IDS) { assert.ok(plan.signs.filter(s => SHOPS[s.shop]!.turf === turf).length >= 8, turf); assert.equal(SHOPS.filter(s => s.turf === turf).length, 8); assert.ok(plan.fronts.some(f => f.turf === turf), turf); assert.ok(BLADES.some(b => b.turf === turf), turf) }
  assert.equal(SHOPS.length, 48); assert.equal(BLADES.length, 16)
  assert.ok(plan.screens.length >= 45, 'screens ' + plan.screens.length)
  assert.ok(plan.screens.filter(s => s.giant).length >= 5)
  assert.equal(new Set([...SHOPS.map(s => s.name), ...ADS.map(a => a.art + '!'), ...STAR_ADS.map(a => a.scene)]).size, SHOPS.length + ADS.length + STAR_ADS.length)
})

test('every sign the council put up said Slim City, and somebody has seen to every one', () => {
  assert.equal(CIVIC.length, 24)
  // No two were done by the same hand: each has its own E.
  assert.equal(new Set(CIVIC.map(sign => sign.mark)).size, CIVIC.length)
  for (const sign of CIVIC) for (const text of [sign.line, sign.reply ?? '']) assert.ok(!/slim city/i.test(text), text)
  const hung = new Set(plan.civic.map(panel => panel.sign))
  assert.ok(hung.size === CIVIC.length, 'every one hangs somewhere')
  assert.equal(HILL_SIGN.letters, 'SLIME CITY')
  assert.ok(plan.bills.length > 100 && new Set(plan.bills.map(panel => panel.bill)).size === BILLS.length, 'every poster is up somewhere')
})

test('Superfamous is above the smog, and the lift goes there and back', () => {
  const { smog, at, terrace, arrival, hatch, table } = HEIGHTS
  assert.ok(at[1] > smog + 40 && terrace.at[1] > smog + 8 && arrival[1] + 1.65 < CITY.ceiling, 'over the smog, and under the sky\'s edge')
  const stands = ([x, y, z]: Vec3) => solids.free([x, y + 0.62, z], 0.34) && solids.free([x, y + 1.6, z], 0.2) && Math.abs(solids.under(x, z, y + 0.5) - y) < 0.05
  assert.ok(stands(arrival) && stands(hatch), 'something is in the way up there')
  assert.ok(Math.hypot(table[0] - arrival[0], table[2] - arrival[2]) < 7)
  const [x, , z] = LIFT.at
  assert.ok(stands([x, 0, z]) && stands([x, 0, z + 1.5]) && stands([x, 0, z + 3]), 'its door is open')
  assert.deepEqual([liftAt([x, 0, z]), liftAt(hatch), liftAt(arrival), liftAt([x, 0, z + 3]), liftAt([x, 9, z])], ['up', 'down', null, null, null])
})

test('all of it fits a Quest 2: triangles by the square, and in all', () => {
  let all = 0
  for (const cast of castCity(plan)) {
    const triangles = cast.indices.length / 3
    all += triangles
    assert.ok(cast.positions.every(Number.isFinite) && cast.colors.every(v => v >= 0 && v <= 1), cast.name)
    assert.ok(cast.indices.every(i => i < cast.positions.length / 3), cast.name)
    assert.ok(triangles < (cast.name === 'far' ? 27_000 : 20_000), cast.name + ' ' + triangles)
    assert.ok(cast.lights.length === cast.colors.length && cast.rims.length / 2 === cast.positions.length / 3 && cast.lights.every(v => v >= 0 && v <= 1), cast.name)
  }
  assert.ok(all < 142_000, 'triangles ' + all)
  assert.equal(castGround(plan, 300, 10).indices.length / 3, 200)
})

test('whoever arrives stands clear, on the terrace, and sees a giant screen', () => {
  assert.ok(solids.free([eyes[0], 1, eyes[2]], 0.6))
  assert.equal(solids.under(eyes[0], eyes[2], 0), 0)
  const seen = plan.screens.filter(s => s.giant && (eyes[0] - s.at[0]) * Math.sin(s.yaw) + (eyes[2] - s.at[2]) * Math.cos(s.yaw) > 0 && !solids.trace(eyes, s.at))
  assert.ok(seen.length >= 2, 'giant screens in view: ' + seen.length)
})

test('twelve balls: each can be flown to, and none is in sight from the terrace', () => {
  assert.equal(plan.orbs.length, 12)
  // Flood the air from the terrace on a two-metre grid.
  const step = 2, side = Math.ceil((CITY.edge + 14) / step), up = Math.floor(CITY.ceiling / step), wide = side * 2 + 1
  const seen = new Uint8Array(wide * wide * (up + 1)), key = (i: number, y: number, k: number) => (i + side) + (k + side) * wide + y * wide * wide
  const start: Vec3 = [Math.round(eyes[0] / step), 1, Math.round(eyes[2] / step)], queue: Vec3[] = [start]
  seen[key(...start)] = 1
  while (queue.length) {
    const [i, y, k] = queue.pop()!
    for (const [a, b, c] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] as const) {
      const n: Vec3 = [i + a, y + b, k + c]
      if (Math.abs(n[0]) > side || Math.abs(n[2]) > side || n[1] < 1 || n[1] > up || seen[key(...n)]) continue
      if (Math.hypot(n[0], n[2]) * step > CITY.edge + 12) continue
      seen[key(...n)] = 1
      if (solids.free([n[0] * step, n[1] * step, n[2] * step], 0.5)) queue.push(n); else seen[key(...n)] = 2
    }
  }
  plan.orbs.forEach((orb, i) => {
    assert.ok(solids.free(orb, 0.45), 'ball ' + i + ' is in a wall')
    let near = false
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
      const n: Vec3 = [Math.round(orb[0] / step) + a, Math.round(orb[1] / step) + b, Math.round(orb[2] / step) + c]
      if (n[1] >= 1 && seen[key(...n)] === 1 && !solids.trace([n[0] * step, n[1] * step, n[2] * step], orb)) near = true
    }
    assert.ok(near, 'ball ' + i + ' cannot be reached')
    assert.ok(solids.trace(eyes, orb), 'ball ' + i + ' can be seen from the terrace')
    for (let j = 0; j < i; j++) assert.ok(Math.hypot(...orb.map((v, n) => v - plan.orbs[j]![n]!)) > 12, 'balls ' + j + ' and ' + i + ' are together')
  })
})

test('finding: near is enough, each once, remembered, and a damaged list is no trouble', () => {
  const kept = new Map<string, string>(), store = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v) } }
  const hunt = new Hunt(plan.orbs, store), [x, y, z] = plan.orbs[4]!
  assert.equal(hunt.reach([eyes]), null)
  assert.equal(hunt.hum([x + 5, y, z])?.orb, 4)
  assert.equal(hunt.reach([[x + 1, y, z]]), 4)
  assert.equal(hunt.reach([[x + 1, y, z]]), null)
  assert.equal(new Hunt(plan.orbs, store).found.size, 1)
  kept.set(HUNT_KEY, '[1,99,"2",3.5')
  assert.equal(new Hunt(plan.orbs, store).found.size, 0)
  for (const orb of plan.orbs) hunt.reach([orb])
  assert.ok(hunt.done); assert.equal(hunt.hum(plan.orbs[0]!), null)
})

test('flying: a reaching fist pulls, two pull harder, a hand at rest does nothing', () => {
  const head: Vec3 = [0, 1.65, 0]
  assert.equal(reachOf(head, [0.1, 1.3, 0.15]), null)
  // The tablet's squeeze, a hand at the hip or in front of the belt, stays the tablet's.
  for (const near of [[0.25, 0.85, 0.05], [0.2, 1.05, 0.3]] as Vec3[]) assert.equal(reachesOut(head, near), false)
  for (const out of [[0.1, 1.5, 0.55], [0.2, 2, 0.1], [0.3, 0.95, 0.4]] as Vec3[]) assert.equal(reachesOut(head, out), true)
  const ahead = reachOf(head, [0, 1.5, 0.6])!, wish = fistWish([ahead]), both = fistWish([ahead, ahead])
  assert.ok(wish[2] > 10 && Math.hypot(...wish) <= FLY.cruise + 1e-9)
  assert.ok(Math.hypot(...both) > Math.hypot(...wish) * 1.6 && Math.hypot(...both) <= FLY.boost + 1e-9)
  assert.ok(fistWish([reachOf(head, [0, 2.2, 0.1])!])[1] > 8, 'a raised fist goes up')
  assert.deepEqual(fistWish([reachOf(head, [0.7, 1.39, 0])!, reachOf(head, [-0.7, 1.39, 0])!]), [0, 0, 0])
  let speed: Vec3 = [0, 0, 0]
  for (let i = 0; i < 90; i++) speed = glide(speed, wish, 1 / 72)
  assert.ok(speed[2] > wish[2] * 0.95); assert.ok(tunnel(speed) > 0.3 && tunnel([0, 0, 0]) === 0)
  for (let i = 0; i < 144; i++) speed = glide(speed, [0, 0, 0], 1 / 72)
  assert.deepEqual(speed, [0, 0, 0], 'letting go is hanging still')
  assert.ok(stickWish({ x: 0, y: -1 }, [0, 0.6, 0.8], 10)[1] > 5)
  assert.ok(stickWish({ x: 1, y: 0 }, [0, 0, 1], 10)[0] > 9)
})

test('nothing is flown through, roofs are stood on, and the city has an edge', () => {
  let at: Vec3 = [0, 20, 0]
  for (let i = 0; i < 400; i++) { at = solids.slide(at, [-26 / 72, 0, 26 / 72], 1.65); assert.ok(solids.free([at[0], at[1] - 0.8, at[2]], 0.3), 'inside something at ' + at) }
  at = [-23, 60, -23]
  for (let i = 0; i < 400; i++) at = solids.slide(at, [0, -0.3, 0], 1.65)
  assert.ok(at[1] > 20, 'landed on the way down at ' + at[1])
  at = [0, 100, 0]
  for (let i = 0; i < 900; i++) at = solids.slide(at, [0.4, 0.4, 0], 1.65)
  assert.ok(at[0] <= CITY.edge + 1e-6 && at[1] <= CITY.ceiling)
})

test('fire: hold to light, throw or point to send, and it stops at the first thing in the way', () => {
  const palm = new Palm()
  assert.equal(palm.feed(0, false, [0, 1, 0], [0, 0, 1]), null)
  for (let t = 0.02; t < 0.6; t += 0.02) assert.equal(palm.feed(t, true, [0, 1, 0], [0, 0, 1]), null)
  assert.equal(palm.heat(0.6), 1)
  const shot = palm.feed(0.62, false, [0, 1, 0], [0, 0, 1])!
  assert.ok(!shot.thrown && shot.way[2] > 0.99 && shot.size === 1)
  for (let t = 1; t < 1.3; t += 0.02) palm.feed(t, true, [(t - 1) * 3, 1, 0], [0, 0, 1])
  const thrown = palm.feed(1.32, false, [0.96, 1, 0], [0, 0, 1])!
  assert.ok(thrown.thrown && thrown.way[0] > 0.7, 'a sideways throw goes sideways')
  const field = new FireField(solids)
  field.cast([0, 12, 0], [-Math.SQRT1_2, 0, Math.SQRT1_2], 1, 0)
  let events: ReturnType<FireField['step']> = [], now = 0
  while (!events.length && now < 4) events = field.step(now += 1 / 72, 1 / 72)
  assert.equal(events[0]!.kind, 'wall'); assert.ok(Math.hypot(events[0]!.at[0], events[0]!.at[2]) < 25)
  const drone = field.drones[0]!, [x, y, z] = drone.at
  field.cast([x, y + 6, z], [0, -1, 0], 1, now)
  for (events = []; !events.length;) events = field.step(now += 1 / 72, 1 / 72)
  assert.equal(events[0]!.kind, 'drone'); assert.equal(field.hits, 1)
  for (let i = 0; i < 30; i++) field.cast([0, 50, 0], [0, 1, 0], 1, now)
  assert.ok(field.balls.length <= FIRE.most)
  assert.ok(Math.abs(airshipAt(12).at[1] - 84) < 2)
})

const still = { walk: [0, 0, 0] as Vec3, force: [0, 0, 0] as Vec3, ropes: [], look: [0, 0, 1] as Vec3, jump: false, drag: 0, most: 40 }
/** Everywhere someone gets to on foot, with or without stone, with these gates still shut: standing places as [x, feet, z]. */
function walked(shut: readonly string[], stone: boolean): Vec3[] {
  const here = new Solids([...plan.solids, ...plan.gates.filter(g => shut.includes(g.id)).map(g => g.solid)]), seen = new Set<number>(), found: Vec3[] = [], queue: Vec3[] = []
  const stands = (x: number, h: number, z: number) => here.free([x, h + 0.62, z], 0.34) && here.free([x, h + 1.2, z], 0.34) && here.free([x, h + 1.6, z], 0.2)
  const visit = (x: number, h: number, z: number) => {
    const key = (Math.round(x) + 200) * 400_000 + (Math.round(z) + 200) * 400 + Math.round(h * 3)
    if (seen.has(key)) return
    seen.add(key)
    if (!stands(x, h, z)) return
    found.push([x, h, z]); queue.push([x, h, z])
  }
  visit(CAFE.arrival[0], 0, Math.round(CAFE.arrival[2]))
  while (queue.length) {
    const [x, h, z] = queue.pop()!
    // From the top of a stone, whose edge is over a metre out, two metres is one step.
    const around = (from: number, far = 1) => { for (const [a, c] of [[far, 0], [-far, 0], [0, far], [0, -far]] as const) if (Math.abs(x + a) < 112 && Math.abs(z + c) < 112 && stands(x + a / 2, from + 0.05, z + c / 2) && here.free([x + a, from + 1.2, z + c], 0.3)) visit(x + a, here.under(x + a, z + c, from), z + c) }
    around(h)
    if (stone && h < 0.3) for (let up = 1; up <= BLOCK.high && here.free([x, up + 1, z], 0.9); up++) { found.push([x, up, z]); around(up); around(up, 2) }
  }
  return found
}
const grabs = (places: readonly Vec3[], at: Vec3, near = GRAB) => places.some(([x, h, z]) => Math.min(Math.hypot(x - at[0], h + 1.65 - at[1], z - at[2]), Math.hypot(x - at[0], h + 0.85 - at[1], z - at[2])) < near)

test('some of the twelve are a walk away, some wait behind paper or need lifting to, and true flight is up where only heroes go', () => {
  const paper = plan.gates.filter(g => g.kind === 'paper').map(g => g.id), flames = plan.gates.filter(g => g.kind === 'flames').map(g => g.id)
  const all = [...paper, ...flames], foot = walked(all, false), lit = walked(flames, false), lifted = walked(flames, true), lane = plan.critics[0]!
  const guarded = (o: Vec3) => Math.hypot(o[0] - lane[0], o[2] - lane[2]) < 4, count = (places: Vec3[], braves = false) => plan.orbs.filter(o => grabs(places, o) && (braves || !guarded(o))).length
  assert.deepEqual([count(foot), count(lit), count(lifted, true)], [2, 3, 6])
  assert.ok(count(foot, true) === 3, 'the critics have only their tomatoes to stop anybody')
  const soar = plan.shrines.find(s => s.power === 'soar')!.at
  assert.ok(!grabs(lifted, soar, 1.6) && soar[1] > 70 && solids.free([soar[0], soar[1] + 1, soar[2]], 0.6))
})

test('flames keep even a flyer out, and frozen or burnt gates are gone', () => {
  const behind = plan.orbs.filter(o => plan.gates.some(g => g.kind === 'flames' && Math.hypot(o[0] - g.at[0], o[2] - g.at[2]) < 6))
  assert.equal(behind.length, 2)
  const shut = new Solids([...plan.solids, ...plan.gates.map(g => g.solid)])
  for (const orb of behind) {
    const get = (here: Solids) => { let best = Infinity; for (let i = 0; i < 400; i++) { const a = i * 2.399, up = 1 - 2 * (i + 0.5) / 400, r = Math.sqrt(1 - up * up) * 14; let at: Vec3 = [orb[0] + Math.cos(a) * r, orb[1] + up * 14 + 0.4, orb[2] + Math.sin(a) * r]; if (!here.free([at[0], at[1] - 0.8, at[2]], 0.7)) continue; for (let k = 0; k < 90; k++) { const d = Math.hypot(orb[0] - at[0], orb[1] - at[1], orb[2] - at[2]); best = Math.min(best, d); if (d < 0.4) break; at = here.slide(at, [(orb[0] - at[0]) / d * 0.3, (orb[1] - at[1]) / d * 0.3, (orb[2] - at[2]) / d * 0.3], 1.65) } } return best }
    assert.ok(get(shut) > GRAB, 'the flames let someone by'); assert.ok(get(solids) < GRAB, 'and then nobody')
  }
  const gate = plan.gates.find(g => g.kind === 'paper')!; shut.remove(gate.solid)
  assert.ok(shut.free([gate.at[0], 1.5, gate.at[2]], 0.5))
})

test('stone: a lifting hand raises the street, and whoever stands there goes up with it', () => {
  const here = new Solids(plan.solids), quarry = new Quarry(here), body = new Body(), dough: Vec3 = [-59, 10.1, -65.4]
  let at: Vec3 = [dough[0], 1.65, dough[2] - 4]
  const spot = quarry.aim([at[0], 1, at[2] + 0.4], [0, -0.98, 0.2], [at[0], 0, at[2]])!
  assert.deepEqual(spot, [at[0], at[2]], 'under your own feet')
  const block = quarry.raise(spot)!
  for (let i = 0; i < 150; i++) { quarry.lift(block, i / 100); quarry.step(1 / 72); at = body.move(here, at, 1.65, 1 / 72, still) }
  assert.ok(Math.abs(at[1] - 1.65 - BLOCK.high) < 0.1, 'stands at ' + at[1])
  for (let i = 0; i < 160; i++) at = body.move(here, at, 1.65, 1 / 72, { ...still, walk: [0, 0, 2.2] })
  assert.ok(Math.hypot(at[0] - dough[0], at[2] - dough[2]) < 1.6 && at[1] > 10, 'on the roof at ' + at)
  assert.equal(quarry.aim([at[0], at[1] - 0.6, at[2]], [0, -1, 0], [at[0], at[1] - 1.65, at[2]]), null, 'roofs do not rise')
  for (let i = 0; i < 8; i++) quarry.raise([-41, -100 + i * 6])
  for (let i = 0; i < 200; i++) quarry.step(1 / 72)
  assert.ok(quarry.blocks.length <= BLOCK.most)
})

test('the critics turn back anyone who just walks in, and stone gets past them', () => {
  const prize = plan.orbs.find(o => Math.hypot(o[0] - plan.critics[0]![0], o[2] - plan.critics[0]![2]) < 4)!
  const go = (stone: boolean) => {
    const here = new Solids(plan.solids), critics = new Critics(plan.critics, here), quarry = new Quarry(here), body = new Body()
    let at: Vec3 = [prize[0] - 26, 1.65, prize[2]], shove = 0, best = Infinity, next = 0
    for (let now = 0; now < 60; now += 1 / 60) {
      // Up the lane behind one stone after another: a new one ahead, then round it.
      const goal = quarry.blocks.at(-1)?.at
      if (stone && now >= next) { const x = at[0] + 3.4; if (prize[0] - x > 1.6 && (!goal || at[0] > goal[0] + 0.9)) { const b = quarry.raise([x, prize[2] + (quarry.blocks.length % 2 ? 1.3 : -1.3)]); if (b) quarry.lift(b, 0.4) } next = now + 0.35 }
      quarry.step(1 / 60)
      const aim = goal ? (at[0] < goal[0] + 1.5 ? goal[1] - Math.sign(goal[1] - prize[2]) * 2.5 : at[2]) : prize[2]
      const walk: Vec3 = [shove > 0 ? -7.5 : 3.2, 0, stone ? Math.max(-3, Math.min(3, (aim - at[2]) * 12)) : 0]
      at = body.move(here, at, 1.65, 1 / 60, { ...still, walk }); shove -= 1 / 60
      for (const e of critics.step(now, 1 / 60, [at[0], at[1] - 0.4, at[2]])) if (e.kind === 'you') shove = CRITICS.shove / 7.5
      best = Math.min(best, Math.hypot(at[0] - prize[0], at[1] - prize[1], at[2] - prize[2]))
    }
    return best
  }
  assert.ok(go(false) > 6, 'walked straight past: ' + go(false))
  assert.ok(go(true) < GRAB, 'stone does not help: ' + go(true))
})

test('powers are remembered, the admin switch marks nothing as found, and breath comes from the mouth', () => {
  const kept = new Map<string, string>(), store = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v) } }
  const kit = new Kit(store, plan.gates)
  assert.ok(kit.has('fire') && kit.has('ice') && !kit.has('soar') && kit.open('crater'))
  kit.all = true
  assert.ok(kit.has('soar') && !kit.found.size); kit.all = false; assert.ok(!kit.has('soar'))
  assert.ok(kit.take('soar') && !kit.take('soar'))
  const later = new Kit(store, plan.gates)
  assert.ok(later.has('soar') && later.opened.has('crater'))
  kept.set(KIT_KEY, '{"found":["soar","teleport"],"opened":[7,"nowhere"]'); assert.equal(new Kit(store, plan.gates).found.size, 0)
  kept.set(KIT_KEY, '{"found":["teleport"],"opened":["nowhere"]}'); assert.equal(new Kit(store, plan.gates).opened.size, 0)
  assert.ok(atMouth([0, 1.65, 0], [0, 0, 1], [0.05, 1.5, 0.15])); assert.ok(!atMouth([0, 1.65, 0], [0, 0, 1], [0.2, 1.2, 0.4]))
  const crater = plan.gates.find(g => g.id === 'crater')!, [x, y, z] = crater.at
  assert.ok(breathInto([x, y + 7, z], [0, -1, 0], crater.solid)); assert.ok(!breathInto([x, y + 7, z], [0, 1, 0], crater.solid)); assert.ok(BREATH.seconds < 2)
})

test('a set from Blender is read whole, and only when it was built from this plan', () => {
  const positions = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), colors = new Uint8Array([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255]), on = new Float32Array([0, 0, 1, 0, 0, 1]), kind = new Float32Array([4, 7, 4, 7, 4, 7]), corners = new Uint32Array([0, 1, 2]), lights = new Uint8Array([9, 9, 9, 255, 8, 8, 8, 255, 7, 7, 7, 255]), rims = new Float32Array([3, 2, 3, 2, 3, 2])
  const file = (indices: Uint32Array, mark: string) => {
    const parts = [positions, colors, on, kind, indices, lights, rims], views: { byteOffset: number; byteLength: number }[] = []
    let at = 0; for (const part of parts) { views.push({ byteOffset: at, byteLength: part.byteLength }); at += part.byteLength }
    const accessors = [[5126, 3], [5121, 3], [5126, 3], [5126, 3], [5125, 3], [5121, 3], [5126, 3]].map(([componentType, count], bufferView) => ({ bufferView, componentType, count, type: '' }))
    let head = JSON.stringify({ asset: { version: '2.0', extras: { plan: mark } }, accessors, bufferViews: views, meshes: [{ name: '0-0', primitives: [{ attributes: { POSITION: 0, COLOR_0: 1, TEXCOORD_0: 2, TEXCOORD_1: 3, COLOR_1: 5, TEXCOORD_2: 6 }, indices: 4 }] }] })
    head += ' '.repeat((4 - head.length % 4) % 4)
    const bytes = new Uint8Array(28 + head.length + at), view = new DataView(bytes.buffer)
    view.setUint32(0, 0x46546c67, true); view.setUint32(4, 2, true); view.setUint32(8, bytes.length, true); view.setUint32(12, head.length, true); view.setUint32(16, 0x4e4f534a, true)
    bytes.set(new TextEncoder().encode(head), 20); view.setUint32(20 + head.length, at, true); view.setUint32(24 + head.length, 0x004e4942, true)
    parts.forEach((part, i) => bytes.set(new Uint8Array(part.buffer), 28 + head.length + views[i]!.byteOffset))
    return bytes.buffer
  }
  const mark = planMark(plan), [square] = readSquares(file(corners, mark), mark)!
  assert.match(mark, /^[0-9a-f]{8}$/); assert.equal(mark, planMark(cityPlan()))
  assert.deepEqual([square!.name, [...square!.faces.slice(0, 8)], [...square!.indices], square!.lights[4], square!.rims[1]], ['0-0', [0, 0, 4, 7, 1, 0, 4, 7], [0, 1, 2], 8, 2])
  assert.equal(readSquares(file(corners, 'deadbeef'), mark), null, 'another plan'); assert.equal(readSquares(file(new Uint32Array([0, 1, 3]), mark), mark), null, 'a corner that is not there')
  assert.equal(readSquares(new ArrayBuffer(64), mark), null)
})
