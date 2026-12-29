// Nuclear Sunset as numbers (Conductor resonance-worlds t-033): where everything stands and what
// it costs, what follows the music, what hands do, the bingo, the Half-Lifes' tune, the dances,
// the rare events, and that nothing broad can flash.
import assert from 'node:assert/strict'
import test from 'node:test'
import { spaceZone } from '../apps/client/src/spaceLayout.ts'
import { DESK } from '../packages/choreography/index.ts'
import { DEFAULT_SCREENS, EffectRack, FULL_PROFILE, MAX_BRIGHTNESS_SWING, RareDirector, SILENCE } from '../packages/resonance/index.ts'
import type { EffectProfile, Resonance } from '../packages/resonance/index.ts'
import { projectionScreens, spotFor } from '../packages/resonance/screens.ts'
import { WAY_WORLDS } from '../packages/resonance/wayfinding.ts'
import { Bingo, FREE, LETTERS, callOf, letterOf } from '../packages/sunset/bingo.ts'
import { boothControls, boothStill } from '../packages/sunset/booth.ts'
import { Cast, PERFORMERS, PLACES, PUPPETS } from '../packages/sunset/dance.ts'
import { BEACH_EFFECTS } from '../packages/sunset/effects.ts'
import { BREAKS_TO, BeachHearing } from '../packages/sunset/hearing.ts'
import { ISOTOPES, mixLight } from '../packages/sunset/isotopes.ts'
import { ANEMONES, BAND, BEACH, BEACH_TEAR, BINGO, BLANKETS, BOARDS, BOOTH, CABANAS, CASTLE, DRAIN, DRUMS, FIRE, MONSTERS, RADIO, RESORT_CINEMA, RESORT_CONSOLE, RESORT_SEATS, ROCKS, SEA, SEATS, TELEVISIONS, TOWER, WAGON, WALK, boothPoint, canStand, ground, resortControlsAt } from '../packages/sunset/plan.ts'
import type { Vec3 } from '../packages/sunset/plan.ts'
import { BeachPlay, SEA_MONSTERS, TARGETS, aimAt } from '../packages/sunset/play.ts'
import type { BeachBody } from '../packages/sunset/play.ts'
import { BONES } from '../packages/sunset/rig.ts'
import * as shapes from '../packages/sunset/shapes.ts'
import { GARDEN, RESORT, RESORT_POSTS, RUINS, atomicRuins, bloom, gardenCrystals, resort } from '../packages/sunset/waterfront.ts'
import { SUNSET_SCREENS } from '../packages/sunset/screens.ts'
import { ARCH, POST, SIGNS, signposts } from '../packages/sunset/signs.ts'
import { AGAIN, BEATS, LENGTH, SONG, TEMPO, score, seconds } from '../packages/sunset/tune.ts'
import { ATOMIC_BLOOM, BEACH_WONDERS, BeachWonders, CRYSTAL_RAIN, GRUNION_RUN, LAST_BROADCAST, MIGRATION, MONUMENT_AWAKENING, REVERSE_FALLOUT, SUPERNOVA_GARDEN, falloutStep } from '../packages/sunset/wonders.ts'
import { OUTFALL, OUTFALL_SPOT } from '../packages/superfamous/outfall.ts'
import { through } from '../packages/wasteland/rift.ts'

const far = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0]! - b[0]!, a[2]! - b[2]!), HERE: Vec3 = [0, 1.65, 0]
const song = (t: number, more: Partial<Resonance> = {}): Resonance => ({ ...SILENCE, active: 1, calm: 0, bpm: 120, beatSure: 0.9, beatPhase: (t * 2) % 1, beatCount: Math.floor(t * 2), beat: Math.exp(-((t * 2) % 1) * 4), sub: 0.7, bass: 0.7, low: 0.6, mid: 0.5, treble: 0.5, intensity: 0.7, energy: 0.7, events: [], ...more })
class Evening {
  readonly rack = new EffectRack(); readonly heard = new BeachHearing(); t = 0; f = 0; profile: EffectProfile = FULL_PROFILE
  constructor() { this.heard.mount(this.rack, () => {}) }
  go(time: number, sound: (t: number, f: number) => Resonance = song, each?: () => void) { for (let i = 0; i < time * 60; i++) { this.t += 1 / 60; this.f++; this.rack.update(sound(this.t, this.f), this.profile, 1000 / 60); this.heard.step(1 / 60, this.t); each?.() } return this }
}
/** Something of everything a song has. */
const full = (t: number, f: number) => { const note = [0, 4, 7, 11][Math.floor(t) % 4]!, chroma = Array.from({ length: 12 }, (_, n) => n === note ? 1 : n === (note + 4) % 12 || n === (note + 7) % 12 ? 0.7 : 0.05); return song(t, { note, noteSure: 0.8, chroma, harmony: chroma, signature: chroma, build: (t % 16) / 16, height: 0.5 + 0.4 * Math.sin(t), events: [...(f % 30 ? [] : ['beat', 'hit-low'] as const), ...(f % 60 === 30 ? ['hit-mid'] as const : []), ...(f % 20 ? [] : ['note', 'hit-high'] as const), ...(f % 480 === 7 ? ['section'] as const : []), ...(f % 700 === 9 ? ['drop'] as const : []), ...(f % 900 === 11 ? ['crescendo'] as const : [])] }) }

test('the beach has its own place, and whoever walks in at the causeway walks out of the drain, and back', () => {
  const [x, y, z] = BEACH.origin; assert.equal(spaceZone([x, y + 1.65, z]), 'sunset')
  for (const at of [BEACH.arrival, [WALK.south, 0, WALK.east], [WALK.north, 0, WALK.west], BEACH_TEAR.at]) assert.equal(spaceZone([x + at[0]!, 1.65, z + at[2]!]), 'sunset')
  assert.ok(canStand(BEACH.arrival[0], BEACH.arrival[2]) && canStand(0, DRAIN.tear + 0.3) && !canStand(3, DRAIN.tear + 1) && !canStand(0, WALK.west + 1))
  const inward = through(OUTFALL, BEACH_TEAR, [OUTFALL.at[0] + 0.3, 1.65, OUTFALL.at[2] + 0.4], [OUTFALL.at[0] - 0.3, 1.65, OUTFALL.at[2] + 0.4])!
  assert.ok(inward && canStand(inward.to[0], inward.to[2]) && inward.to[2] > BEACH_TEAR.at[2], 'out on the beach\'s side of it: ' + JSON.stringify(inward))
  const outward = through(BEACH_TEAR, OUTFALL, [0.4, 1.65, BEACH_TEAR.at[2] + 0.3], [0.4, 1.65, BEACH_TEAR.at[2] - 0.3])!
  assert.ok(outward && outward.to[0] > OUTFALL.at[0], 'out on the street\'s side of it: ' + JSON.stringify(outward)); assert.ok(Math.abs(Math.sin(inward.turn + outward.turn)) < 1e-9)
  assert.ok(Math.hypot(OUTFALL_SPOT.feet[0] - OUTFALL.at[0], OUTFALL_SPOT.feet[2] - OUTFALL.at[2]) > 2, 'whoever is sent back stands clear of it')
  const way = WAY_WORLDS.find(w => w.id === 'sunset')!; assert.deepEqual(way.player.at, RADIO.at); assert.deepEqual([way.arrival[0], way.arrival[2]], [BEACH.arrival[0], BEACH.arrival[2]])
})

test('there is a place for everything, on level sand, and nobody comes in on top of anything', () => {
  const things: [string, Vec3, number][] = [['radio', RADIO.at, 1.3], ['booth', BOOTH.at, 3.4], ['castle', CASTLE.at, 1.3], ['bingo', BINGO.at, 2.3], ['caller', BINGO.caller, 0.7], ['tower', TOWER.at, 1.5], ['fire', FIRE, 0.9], ['wagon', WAGON.at, 1.8], ...DRUMS.map((d, i): [string, Vec3, number] => ['drum ' + i, d.at, 0.42]), ...CABANAS.map((c): [string, Vec3, number] => [c.id, c.at, 1])]
  for (const [i, [a, at, r]] of things.entries()) {
    assert.ok(canStand(at[0], at[2]), a + ' can be walked to'); assert.ok(Math.abs(ground(at[0], at[2])) < 0.16, a + ' stands level: ' + ground(at[0], at[2])); assert.ok(far(at, BEACH.arrival) > r + 2, a)
    for (const [b, to, q] of things.slice(i + 1)) assert.ok(far(at, to) > r + q, a + ' and ' + b)
  }
  assert.ok(ground(0, SEA.line + 4) < SEA.level, 'and there it is under water'); assert.ok(ARCH.z > BEACH.arrival[2] + 2.5 && POST.at[1] < 1.5)
  for (const s of SEATS) assert.ok(canStand(s.at[0], s.at[2]), s.id); assert.deepEqual(BOARDS.map(b => b.note), Array.from({ length: 12 }, (_, i) => i)); assert.equal(new Set(ANEMONES.map(a => a.note)).size, 12); assert.ok(BLANKETS.length >= 5 && CABANAS.length === 5)
  for (const id of SEA_MONSTERS) assert.ok(MONSTERS[id].at[2] > SEA.line + 6, id + ' stays out at sea')
  assert.equal(TELEVISIONS.length, 12); assert.deepEqual([0, 1, 2].map(c => TELEVISIONS.filter(t => t.channel === c).length), [4, 4, 4]); assert.equal(new Set(SIGNS.map(s => s.id)).size, SIGNS.length)
  assert.ok(Object.values(BAND).every(b => Math.hypot(b.at[0], b.at[2]) > 2.8), 'the band leaves the sisters their desk'); assert.ok(DESK.half < 2.8)
})

test('it is made in code, whole, and light enough for a Quest 2', () => {
  const parts: Record<string, [ReturnType<typeof shapes.sand>, number]> = {
    garden: [bloom(), GARDEN.length], crystals: [gardenCrystals(), 1], resort: [resort(), 1], monuments: [atomicRuins(), 1], sand: [shapes.sand(), 1], sea: [shapes.sea(), 1], cliff: [shapes.cliff(), 1], rocks: [shapes.rocks(), 1], far: [shapes.far(), 1], grill: [shapes.grill(), 1], things: [shapes.things(), 1], boards: [shapes.boards(), 1], wagon: [shapes.wagon(), 1], televisions: [shapes.televisions(), 1], tubes: [shapes.tubes(), 1],
    castle: [shapes.castleTower(), 12], anemones: [shapes.anemone(), 12], shadows: [shapes.shadows(), 1], signposts: [signposts(), 1], booth: [boothStill(), 1], desk: [boothControls().shape, 1], ...Object.fromEntries(PERFORMERS.map(id => [id, [PUPPETS[id]().shape, 1]] as const)),
  }
  let sum = 0
  for (const [name, [s, many]] of Object.entries(parts)) {
    const n = s.positions.length / 3; assert.ok(n > 0 && n < 65536 && s.normals.length === n * 3 && s.colors.length === n * 4 && s.more.length === n * 2, name)
    for (const list of [s.positions, s.normals, s.colors, s.more]) for (let i = 0; i < list.length; i++) if (!Number.isFinite(list[i]!)) assert.fail(name + ' has a number that is none')
    for (let i = 0; i < s.indices.length; i++) if (!(s.indices[i]! >= 0 && s.indices[i]! < n)) assert.fail(name + ' has a corner that is none')
    sum += s.indices.length / 3 * many
  }
  // Both sisters in costume are about 71,000 of the 290,000 that a world may have.
  assert.ok(sum < 219_000, 'with nothing left out for being behind somebody: ' + sum); assert.ok(Object.keys(parts).length < 40)
  for (const id of PERFORMERS) { const { bones } = PUPPETS[id](); assert.ok(bones.length <= BONES, id); bones.forEach((b, i) => assert.ok(b.on < i, id + ': every bone hangs on one before it')) }
})

test('at least twelve things on the beach follow music, each something of its own, and in silence it keeps its own evening', () => {
  assert.ok(BEACH_EFFECTS.length >= 12); for (const what of ['id', 'follows'] as const) assert.equal(new Set(BEACH_EFFECTS.map(e => e[what])).size, BEACH_EFFECTS.length)
  const { heard, rack } = new Evening(); assert.equal(rack.list().length, BEACH_EFFECTS.length); heard.leave(); assert.equal(rack.list().length, 0)
  const quiet = new Evening().go(12, () => SILENCE); assert.ok(quiet.heard.now.awake < 0.05 && quiet.heard.now.glass < 0.1 && !quiet.heard.went.shock); assert.ok((quiet.heard.went.wave ?? 0) >= 1, 'waves come in all the same'); assert.ok(Math.max(...quiet.heard.lamps.subarray(0, 12)) > 0.2, 'and one light goes round')
  const most: Record<string, number> = {}
  const loud = new Evening(); loud.go(40, full, () => { const { now, towers, opens } = loud.heard; for (const [k, v] of Object.entries({ awake: now.awake, glass: now.glass, swell: now.swell, glitter: now.glitter, neon: now.neon, veil: now.veil[0], heat: now.heat[0], plays: now.band.plays, tower: Math.max(...towers), open: Math.max(...opens) })) most[k] = Math.max(most[k] ?? 0, v) })
  for (const [k, v] of Object.entries(most)) assert.ok(v > (k === 'heat' ? 0.1 : 0.25), k + ' ' + v); for (const what of ['shock', 'kick', 'plume', 'bolt', 'wave', 'figure', 'sung', 'snap']) assert.ok((loud.heard.went[what] ?? 0) > 0, what)
})

test('at the highest setting nothing broad flashes, and with reduced flashing there is no lightning', () => {
  const hard = (t: number, f: number) => song(t, { beat: (t * 8) % 1 < 0.3 ? 1 : 0, sub: (t * 8) % 1 < 0.5 ? 1 : 0, bass: (t * 8) % 1 < 0.5 ? 1 : 0, low: 1, mid: (t * 8) % 1 < 0.5 ? 1 : 0, treble: 1, hitHigh: (t * 8) % 1 < 0.5 ? 1 : 0, intensity: 1, events: [...(f % 8 ? [] : ['hit-low', 'hit-mid', 'hit-high'] as const), ...(f % 30 ? [] : ['beat'] as const), ...(f % 120 ? [] : ['drop'] as const)] })
  for (const soft of [false, true]) {
    const e = new Evening(); e.profile = { ...FULL_PROFILE, strength: 1, settings: { ...FULL_PROFILE.settings, soft } }
    // What fills a view: how the whole sky burns, the sand, the swell and the veils, weighed as the shaders do (sunsetShaders.ts).
    const kept: number[][] = []; e.go(12, hard, () => { const { now } = e.heard; kept.push([now.heat[0] * 0.5, now.glass * 0.3, now.veil[0] * 0.4, now.glitter * 0.3, now.bolt[3] * 0.1]) })
    for (let c = 0; c < 5; c++) { const turns: number[] = []; let low = kept[60]![c]!, high = low, way = 0; kept.slice(60).forEach((k, i) => { const v = k[c]!; high = Math.max(high, v); low = Math.min(low, v); if (way <= 0 && v - low >= MAX_BRIGHTNESS_SWING) { way = 1; high = v; turns.push(i) } else if (way >= 0 && high - v >= MAX_BRIGHTNESS_SWING) { way = -1; low = v; turns.push(i) } }); for (let i = 0; i + 6 < turns.length; i++) assert.ok(turns[i + 6]! - turns[i]! > 60, `${soft ? 'soft' : 'full'} ${c}: more than three flashes in a second`) }
    if (soft) assert.equal(e.heard.went.bolt ?? 0, 0); else assert.ok((e.heard.went.bolt ?? 0) > 0)
    assert.ok((e.heard.went.shock ?? 0) <= 12 * 3, 'rings from the sun, at most three a second')
  }
  for (const a of Object.values(ISOTOPES)) for (const v of [...a.bands.flat(), ...a.sun, ...a.shade]) assert.ok(v >= 0 && v <= 1.3, a.label)
  const half = mixLight(ISOTOPES.fission, ISOTOPES.cobalt, 0.5); assert.ok(Math.abs(half.sun[0] - (ISOTOPES.fission.sun[0] + ISOTOPES.cobalt.sun[0]) / 2) < 1e-9)
})

test('a hand, a ray and a pair of feet each find something, and one hand at waist height is enough', () => {
  const play = new BeachPlay(() => 0.3), hand = (at: Vec3, speed = 0.8, side: 'left' | 'right' = 'right'): BeachBody => ({ eyes: HERE, apart: false, hands: [{ side, at, speed }] })
  for (const kind of ['board', 'pan', 'tube', 'cabana', 'player', 'fire', 'tower', 'wagon', 'draw'] as const) {
    const t = TARGETS.find(q => q.kind === kind && q.hand)!, did = play.step(HERE, hand(t.at), 1 / 60); assert.ok(did.length > 0, kind); assert.equal(play.step(HERE, hand(t.at), 1 / 60).filter(e => e.kind === did[0]!.kind).length, 0, kind + ' answers once, until the hand has been away'); play.step(HERE, null, 1)
  }
  for (const kind of ['board', 'pan', 'tube', 'cabana', 'fire', 'draw', 'anemone'] as const) assert.ok(TARGETS.some(t => t.kind === kind && t.at[1] < 1.35), kind + ' is within reach from a chair')
  for (const kind of ['monster', 'clam', 'guard'] as const) { const t = TARGETS.find(q => q.kind === kind)!, d = t.at.map((v, i) => v - HERE[i]!) as Vec3, l = Math.hypot(...d); assert.equal(aimAt([t.at[0] - d[0] / l * Math.min(l, 20), t.at[1] - d[1] / l * Math.min(l, 20), t.at[2] - d[2] / l * Math.min(l, 20)], d.map(v => v / l) as Vec3)?.what.kind, kind) }
  const { channel } = TELEVISIONS[3]!; play.press(TARGETS.find(t => t.kind === 'tube' && t.index === 3)!); assert.equal(play.snow[3], 1); assert.ok(channel >= 0)
  const all = play.step(HERE, { eyes: HERE, apart: true, hands: [] }, 1 / 60); assert.equal(all[0]?.kind, 'wave-back'); for (let i = 0; i < 90; i++) play.step(HERE, null, 1 / 60); assert.ok(SEA_MONSTERS.every(id => play.asked.hello[id] > 0.3), 'thrown apart, two hands are answered from the sea')
  assert.equal(play.step([0, 1.65, SEA.line], null, 1 / 60)[0]?.kind, 'splash')
  play.reset(); assert.ok(PERFORMERS.every(id => play.asked.hello[id] === 0))
})

test('bingo: a fair card, every ball once, no stamp before its call, and a row wins', () => {
  let n = 0; const chance = () => { n = (n * 1103515245 + 12345) % 2147483648; return n / 2147483648 }
  for (let game = 0; game < 40; game++) {
    const b = new Bingo(chance), numbers = b.card.filter((_, i) => i !== FREE); assert.equal(new Set(numbers).size, 24); b.card.forEach((v, i) => { if (i !== FREE) assert.equal(letterOf(v), LETTERS[i % 5], 'a number stands under its letter') }); assert.ok(b.stamped[FREE])
    const early = b.card.findIndex((_, i) => i !== FREE); assert.equal(b.stamp(early)[0]?.kind, 'not-yet')
    let won = 0; for (let i = 0; i < 75 && !won; i++) { for (const e of b.draw()) assert.ok(e.kind !== 'ball' || callOf(e.ball).length > 3); for (let s = 0; s < 25; s++) if (b.waits(s)) won += b.stamp(s).filter(e => e.kind === 'bingo').length }
    assert.equal(won, 1); assert.equal(new Set(b.called).size, b.called.length); assert.equal(b.won?.length, 5)
  }
  for (let i = 0; i < 25; i++) { const [x, , z] = Bingo.square(i); assert.equal(Bingo.at(x, z), i); assert.ok(canStand(x, z)) } assert.equal(Bingo.at(BINGO.at[0] + 3, BINGO.at[2]), -1)
})

test('the Half-Lifes have a tune of their own, in time and in reach of their instruments, and it goes round', () => {
  const all = score(); assert.ok(all.length > 800 && SONG.length * BEATS === LENGTH && TEMPO > 120); assert.ok(seconds(LENGTH) > 45 && seconds(LENGTH) < 120); assert.ok(AGAIN > 0 && AGAIN < LENGTH)
  for (const p of all) { assert.ok(p.at >= -0.05 && p.at < LENGTH && p.long > 0 && p.loud > 0 && p.loud <= 1, JSON.stringify(p)); assert.ok(p.note === 0 || (p.note >= 28 && p.note <= 96), JSON.stringify(p)) }
  for (const voice of ['lead', 'chop', 'bass', 'sax', 'kick', 'snare', 'hat', 'tom', 'crash']) assert.ok(all.some(p => p.voice === voice), voice)
  assert.ok(all.filter(p => p.voice === 'bass').every(p => p.note < 60))
})

test('everybody dances, nobody comes apart, and the largest keep their feet in the sea', () => {
  const e = new Evening(), cast = new Cast(), play = new BeachPlay(), bones = Object.fromEntries(PERFORMERS.map(id => [id, PUPPETS[id]().bones])) as Record<typeof PERFORMERS[number], { at: Vec3 }[]>, was = new Map<string, Vec3[]>(); let moved = 0
  e.go(20, full, () => {
    cast.step(e.heard, e.t, 1 / 60, HERE, play.asked)
    for (const id of PERFORMERS) {
      const now = bones[id].map((b, i) => cast.rigs[id].where(i, b.at)), before = was.get(id); was.set(id, now); if (!now.flat().every(Number.isFinite)) assert.fail(id)
      const most = before ? Math.max(...now.map((p, i) => Math.hypot(...p.map((v, k) => v - before[i]![k]!)))) * PLACES[id].size : 0; if (most > 0.001) moved++
      // At sixty frames a second, and but for drumsticks, which are down when the drum is heard: nobody's joint goes further in one than a quick arm does, for their size.
      if (most > (id === 'drummer' ? 0.45 : 0.16) + 0.035 * (id in MONSTERS ? MONSTERS[id as keyof typeof MONSTERS].high * MONSTERS[id as keyof typeof MONSTERS].size : 1.8)) assert.fail(`${id} jumps by ${most.toFixed(2)} m at ${e.t.toFixed(2)} s`)
    }
  })
  assert.ok(moved > 60 * 20 * PERFORMERS.length * 0.6)
})

test('rare events: original three first, then new spectacles, each called once per visit', () => {
  assert.equal(BEACH_WONDERS.length, 10); for (const w of BEACH_WONDERS) assert.ok(w.lasts > 8 && w.lasts < 120, w.id)
  const rack = new EffectRack(), wonders = new BeachWonders(() => 0.5); wonders.mount(rack); let t = 0; const go = (time: number) => { for (let i = 0; i < time * 60; i++) rack.update(song(t += 1 / 60), FULL_PROFILE, 1000 / 60) }
  go(1); assert.ok(wonders.canCall && wonders.call()); go(1); assert.equal(wonders.on, GRUNION_RUN.id); assert.ok(!wonders.canCall, 'not over another'); go(4); assert.ok(wonders.now.run[0] > 0.1)
  const seen = [wonders.on]; for (let i = 1; i < BEACH_WONDERS.length; i++) { for (let k = 0; k < 200 && !wonders.canCall; k++) go(1); assert.ok(wonders.call()); go(1); seen.push(wonders.on) } assert.equal(new Set(seen).size, BEACH_WONDERS.length); for (let k = 0; k < 200 && wonders.on; k++) go(1); assert.ok(!wonders.canCall, 'each once')
  wonders.leave(); assert.equal(rack.list().length, 0)
})
test('the last wave is over the sand before it stops, and the sisters\' desk looks at the sea and the people', () => {
  assert.ok(BREAKS_TO < SEA.line); const [x, , z] = boothPoint([0, 0, 3]); assert.ok(canStand(x, z) && ROCKS.every(r => far(r.at, [x, 0, z]) > r.size[0]))
})


test('the irradiated garden keeps a walkable corridor and shelters the Last Resort seats', () => {
  assert.deepEqual(GARDEN.map(g => g.note), Array.from({ length: 12 }, (_, i) => i))
  for (const [i, g] of GARDEN.entries()) {
    assert.ok(canStand(g.at[0], g.at[2]))
    assert.ok(g.at[0] < -25 && g.at[2] < 8)
    assert.ok(GARDEN.slice(i + 1).every(other => far(g.at, other.at) >= 3))
    assert.ok(BLANKETS.every(b => far(g.at, b.at) > 2))
    assert.ok(ROCKS.every(r => far(g.at, r.at) > Math.max(r.size[0], r.size[2]) * 0.86 + 0.5))
  }
  for (const at of RESORT_POSTS) assert.ok(canStand(at[0], at[2]) && GARDEN.every(g => far(g.at, at) > 3))
  assert.ok(canStand(RESORT[0], RESORT[2]))
  assert.equal(SEATS.filter(s => s.id.startsWith('last-resort-')).length, 2)
  assert.ok(RUINS.every(at => !canStand(at[0], at[2])))
  assert.ok(bloom().more.some((value, i) => i % 2 === 0 && value > 0))
})


test('beach water meets at a seam instead of competing overlapping sheets', () => {
  const { positions, more, indices } = shapes.sea(), mouth = shapes.RIVER_MOUTH_Z
  let riverEdge = 0, oceanEdge = 0
  for (let i = 0; i < positions.length / 3; i++) {
    const y = positions[i * 3 + 1]!, z = positions[i * 3 + 2]!, river = more[i * 2 + 1] === 1
    assert.ok(river ? z <= mouth : z >= mouth)
    if (Math.abs(z - mouth) < 1e-8) { assert.ok(Math.abs(y - SEA.level) < 1e-8); if (river) riverEdge++; else oceanEdge++ }
  }
  assert.ok(riverEdge >= 5 && oceanEdge > riverEdge)
  for (let i = 0; i < indices.length; i += 3) {
    const kinds = indices.slice(i, i + 3).map(v => more[v * 2 + 1])
    assert.ok(kinds.every(k => k === kinds[0]))
  }
})

test('the mutant blooms have no duplicate coplanar faces', () => {
  const { positions, indices } = bloom(), seen = new Set<string>()
  for (let i = 0; i < indices.length; i += 3) {
    const corners = indices.slice(i, i + 3).map(v => positions.slice(v * 3, v * 3 + 3).map(n => n.toFixed(5)).join(',')).sort()
    if (new Set(corners).size < 3) continue
    const key = corners.join(';')
    assert.ok(!seen.has(key), 'duplicate face: ' + key)
    seen.add(key)
  }
})

test('beach fabric sits above the sand and the bingo border stays outside the printed card', () => {
  const { positions, indices } = shapes.things(), points = new Map<string, number[]>()
  const key = (x: number, z: number) => x.toFixed(5) + ',' + z.toFixed(5)
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i]!, y = positions[i + 1]!, z = positions[i + 2]!, k = key(x, z)
    points.set(k, [...(points.get(k) ?? []), y])
  }
  for (const b of BLANKETS) for (let i = 0; i <= 9; i++) for (let j = 0; j <= 4; j++) {
    const u = -0.85 + i * 1.7 / 9, v = -1 + j / 2
    const x = b.at[0] + u * Math.cos(b.yaw) + v * Math.sin(b.yaw), z = b.at[2] - u * Math.sin(b.yaw) + v * Math.cos(b.yaw)
    assert.ok(points.get(key(x, z))?.some(y => y - ground(x, z) >= 0.05), 'blanket clearance: ' + key(x, z))
  }
  let border = 0
  for (let i = 0; i < indices.length; i += 3) {
    const corners = indices.slice(i, i + 3).map(v => positions.slice(v * 3, v * 3 + 3))
    if (!corners.every(([x, y, z]) => Math.abs(y! - 0.045) < 1e-8 && Math.abs(x! - BINGO.at[0]) <= BINGO.half + 0.421 && Math.abs(z! - BINGO.at[2]) <= BINGO.half + 0.421)) continue
    border++
    assert.ok([0, 2].some(axis => [-1, 1].some(side => corners.every(p => side * (p[axis]! - BINGO.at[axis]!) >= BINGO.half - 1e-8))))
  }
  assert.ok(border > 200)
})

test('new rare spectacles have exclusive slow envelopes, calm versions and fade when disabled', () => {
  const specs = [ATOMIC_BLOOM, CRYSTAL_RAIN, REVERSE_FALLOUT, MONUMENT_AWAKENING] as const
  for (const [channel, spec] of specs.entries()) for (const gentle of [false, true]) {
    const rack = new EffectRack(), wonders = new BeachWonders(() => 0.99)
    const profile = { ...FULL_PROFILE, settings: { ...FULL_PROFILE.settings, soft: gentle } }
    wonders.mount(rack); let t = 0, peak = 0, rise = 0, prev = 0
    const go = (frames: number, settings = profile) => { for (let i = 0; i < frames; i++) {
      rack.update(song(t += 1 / 60), settings, 1000 / 60)
      const current = wonders.now.spectacle[channel]!
      assert.ok(wonders.now.spectacle.every((v, j) => j === channel || v === 0))
      peak = Math.max(peak, current); rise = Math.max(rise, current - prev); prev = current
    } }
    go(1); wonders.show(spec.id, 0.2); go(60 * 22)
    assert.equal(wonders.on, spec.id)
    assert.ok(peak > (gentle ? 0.30 : 0.70) && peak <= (gentle ? 0.32 : 0.72))
    assert.ok(rise < 0.004, spec.id + ' must unfold slowly')
    go(60 * 5, { ...profile, reacting: false, strength: 0 })
    assert.ok(wonders.now.spectacle[channel]! < 0.01)
    wonders.leave(); assert.deepEqual(wonders.now.spectacle, [0, 0, 0, 0]); assert.equal(rack.list().length, 0)
  }
})

test('reverse fallout reverses particle drift without a position jump, including in calm mode', () => {
  const dt = 1 / 60, at = 123.4
  assert.ok(falloutStep(at, dt, 0) > at)
  for (const reverse of [0.32, 0.72]) {
    const next = falloutStep(at, dt, reverse)
    assert.ok(next < at && at - next <= dt)
    assert.equal(falloutStep(at, 0, reverse), at)
  }
  assert.ok(falloutStep(at, 20, 0) - at <= 0.201)
})

test('final spectacles ease in independently, cap calm light, and clear on exit', () => {
  for (const [spec, channel] of [[MIGRATION, 0], [LAST_BROADCAST, 2], [SUPERNOVA_GARDEN, 3]] as const) {
    for (const soft of [false, true]) {
      const rack = new EffectRack(), wonders = new BeachWonders(() => 0.99)
      const profile = { ...FULL_PROFILE, settings: { ...FULL_PROFILE.settings, soft } }
      wonders.mount(rack)
      rack.update(song(0), profile, 1000 / 60)
      wonders.show(spec.id)
      let peak = 0, previous = 0, travel = 0
      for (let i = 1; i < 60 * 25; i++) {
        rack.update(song(i / 60), profile, 1000 / 60)
        const current = wonders.now.finale[channel]!
        assert.ok(current - previous < 0.004, 'slow light, no flashes')
        peak = Math.max(peak, current); previous = current
        for (const other of [0, 2, 3]) if (other !== channel) assert.equal(wonders.now.finale[other], 0)
        assert.ok(wonders.now.finale[1] >= travel)
        travel = wonders.now.finale[1]
      }
      assert.ok(peak > (soft ? 0.30 : 0.70) && peak <= (soft ? 0.32 : 0.72))
      assert.equal(travel > 0, spec === MIGRATION)
      for (let i = 0; i < 300; i++) rack.update(song(26 + i / 60), { ...profile, strength: 0, reacting: false }, 1000 / 60)
      assert.ok(wonders.now.finale[channel]! < 0.01)
      wonders.leave()
      assert.deepEqual(wonders.now.finale, [0, 0, 0, 0])
    }
  }
})

test('migration waits for a distinct sustained melody, not every verse or loud chorus', () => {
  const director = new RareDirector([MIGRATION], () => 0)
  let t = 0
  const hear = (seconds: number, notes: number, intensity: number) => {
    for (let i = 0; i < seconds * 4; i++) {
      t += 0.25
      director.update(song(t, { beatSure: 0.7, noteSure: notes, intensity }), 250)
    }
  }
  hear(100, 0.6, 0.38)
  assert.equal(director.running, null, 'ordinary verse does not also draw for migration')
  hear(40, 0.8, 0.8)
  assert.equal(director.running, null, 'loud chorus is for other spectacles')
  hear(23, 0.8, 0.42)
  hear(1, 0.2, 0.42)
  hear(26, 0.8, 0.42)
  assert.equal(director.running, null, 'a break resets the held melody')
  hear(1, 0.8, 0.42)
  assert.equal(director.running?.id, MIGRATION.id)
  assert.equal(director.running?.called, false)
})

test('all twelve isotope blooms answer near rays and low hands, without music or repeat hits while held', () => {
  const blooms = TARGETS.filter(t => t.kind === 'isotope-bloom')
  assert.deepEqual(blooms.map(t => t.index), Array.from({ length: 12 }, (_, i) => i))
  const play = new BeachPlay(() => 0.8)
  assert.equal(play.harmony, null)
  for (const bloom of blooms) {
    const [x, y, z] = bloom.at, sign = x < -27.25 ? 1 : -1
    const from: Vec3 = [x + sign * 1.7, y, z], toward: Vec3 = [-sign, 0, 0]
    assert.ok(y < 1.4, 'reachable while seated')
    assert.equal(aimAt(from, toward)?.what, bloom)
    assert.notEqual(aimAt([x, y, z - 8.1], [0, 0, 1])?.what, bloom, 'not from outside the garden')
    assert.deepEqual(play.press(bloom).map(e => [e.kind, 'note' in e ? e.note : null]), [['isotope-bloom', bloom.index]])
    const body: BeachBody = { eyes: from, hands: [{ side: 'left', at: bloom.at, speed: 0 }], apart: false }
    const strikes = () => play.step(body.eyes, body, 0.016).filter(e => e.kind === 'isotope-bloom')
    assert.deepEqual(strikes().map(e => e.note), [bloom.index])
    assert.deepEqual(strikes(), [], 'holding the same bloom is not a second hit')
    play.step(body.eyes, null, 0.016)
    assert.equal(strikes().length, 1, 'releasing a hand rearms the bloom')
    play.reset()
    assert.equal(strikes().length, 1, 'leaving clears the hand latch')
  }
})

test('Last Resort seats reach a side console and sightline, with one optional cinema spot', () => {
  assert.equal(resortControlsAt(RADIO.at), false)
  assert.equal(resortControlsAt([-27, 1.65, 9.8]), false)
  assert.equal(resortControlsAt([-27, 1.65, 9.8], true), true, 'slight sway does not drop focus')
  assert.equal(resortControlsAt([-27, 1.65, 8.8], true), false)
  for (const [i, at] of RESORT_SEATS.entries()) {
    assert.equal(resortControlsAt(at), true)
    assert.ok(Math.hypot(at[0] - RESORT_CONSOLE.at[0], at[2] - RESORT_CONSOLE.at[2]) < 4.6)
    assert.ok(at[0] < RESORT_CONSOLE.at[0], 'both seats face the front of the side-mounted console')
    assert.deepEqual(SEATS.find(s => s.id === 'last-resort-' + i)?.look, RESORT_CINEMA)
  }
  assert.ok(RESORT_CONSOLE.at[0] > RESORT_CINEMA[0] + 4.3 / 2, 'console is outside the picture and sightline')
  assert.equal(SUNSET_SCREENS.fixedSpot, undefined, 'no always-on stage')
  assert.equal(spotFor(SUNSET_SCREENS, 'sunset', '').id, 'sea', 'preserve the original default')
  const spot = spotFor(SUNSET_SCREENS, 'sunset', 'last-resort')
  const [screen, ...rest] = projectionScreens(SUNSET_SCREENS, spot, { ...DEFAULT_SCREENS, screenShape: 'round', screen: true })
  assert.equal(rest.length, 0, 'the lounge uses one shared projection surface')
  assert.deepEqual(screen?.position, RESORT_CINEMA)
})
