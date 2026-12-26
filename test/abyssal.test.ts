// The Abyssal Symphony's sanctuary (Conductor resonance-worlds t-009): what stands where, how
// one swims in it, what lives there, the gate where the drains end, and what it may cost.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DRUMS, SEAHORSES, SQUID, WORMS, garlands, meadows } from '../packages/abyssal/play.ts'
import { drum, garland, seahorse, squid, tuft, worm } from '../packages/abyssal/playShapes.ts'
import { BLOOM_SPARKS } from '../packages/resonance/skyFigures.ts'
import { SKY_TRIANGLES } from '../packages/resonance/skyShow.ts'
import { abyssalStartingDetail, BUDGET, DETAILS, DetailKeeper, isModernQuest } from '../packages/abyssal/detail.ts'
import * as effects from '../packages/abyssal/effects.ts'
import { GIANTS, MANTAS, SCHOOLS, SMALL, TURTLES, clearance, drift } from '../packages/abyssal/life.ts'
import { readModel } from '../packages/abyssal/model.ts'
import { ARRIVAL, GATE, KINDS, PIECES, PILLARS, POSTS, SEATS, WATERS, ground, growths, under } from '../packages/abyssal/plan.ts'
import type { Vec3 } from '../packages/abyssal/plan.ts'
import { PARTS, chimes, fish, hall, jellyfish, manta, part, plant, ruins, seaFloor, triangles, turtle } from '../packages/abyssal/shapes.ts'
import { Swimmer } from '../packages/abyssal/swim.ts'
import { EffectRack, SILENCE, controlsOf, worldAt } from '../packages/resonance/index.ts'
import type { Resonance } from '../packages/resonance/index.ts'
import { SLUICE, SLUICE_SPOT, sluice } from '../packages/superfamous/sluice.ts'
import { Solids } from '../packages/superfamous/solids.ts'
import { placeOf, spotOf } from '../packages/superfamous/town.ts'
import { town } from '../packages/superfamous/townFronts.ts'
import { CITY, cityPlan } from '../packages/superfamous/plan.ts'
import { places } from '../packages/superfamous/places.ts'
import { through } from '../packages/wasteland/rift.ts'
import { placeGroups, ROOMS } from '../apps/client/src/placesList.ts'
import { CONSOLE_FILE, CONSOLE_SCALE, SHELL } from '../apps/client/src/abyssConsole.ts'
import { faceHeight, facing, meetsBall } from '../apps/client/src/worldPlayerBody.ts'
import { ABYSS_SPACE, spaceZone } from '../apps/client/src/spaceLayout.ts'

const TALL = 1.65, CALM = { x: 0, y: 0, up: 0 }, WAY = { speed: 3, gentle: false }
/** On foot or swimming toward somewhere, as somebody who looks where they go. */
function toward(from: Vec3, to: Vec3, seconds = 60, up = 0) {
  const swimmer = new Swimmer(); let at = from
  for (let t = 0; t < seconds; t += 1 / 60) {
    const look: Vec3 = [to[0] - at[0], up ? to[1] - at[1] : 0, to[2] - at[2]]
    if (Math.hypot(look[0], look[2]) < 1.2 && (!up || Math.abs(look[1]) < 1.2)) return { at, swimmer, there: true }
    at = swimmer.step(at, TALL, look, { x: 0, y: 1, up: 0 }, WAY, 1 / 60)
  }
  return { at, swimmer, there: false }
}
const eyes = ([x, y, z]: Vec3): Vec3 => [x, y + TALL, z]

test('the sanctuary is a place of its own, and on the Places list by its own name', () => {
  assert.equal(spaceZone([ABYSS_SPACE.origin[0], 1.65, ABYSS_SPACE.origin[2]]), 'abyssal')
  for (const [x, z] of [[0, -WATERS.radius], [0, WATERS.north], [WATERS.radius, 0], [-WATERS.radius, 0]] as const) assert.equal(spaceZone([ABYSS_SPACE.origin[0] + x, WATERS.ceiling, ABYSS_SPACE.origin[2] + z]), 'abyssal')
  assert.ok((ROOMS as readonly string[]).includes('abyssal'))
  assert.equal(placeGroups()[0]!.places.find(p => p.id === 'abyssal')?.name, 'The Abyssal Symphony')
  assert.equal(worldAt('abyssal').id, 'abyssal')
  assert.deepEqual(controlsOf(worldAt('abyssal')), ['intensity', 'bass', 'motion', 'particles', 'creatures', 'movement', 'dance', 'palette', 'music', 'rare', 'soft', 'djs', 'screen'])
})

test('in through the ring where the drains end, still walking, and out of it again', () => {
  const solids = new Solids([...cityPlan().solids, ...places().flatMap(p => p.solids), ...town().solids, ...sluice().solids]), { feet } = spotOf(placeOf('abyssal')!)
  assert.deepEqual(feet, SLUICE_SPOT.feet)
  // Nothing stands between the sign's spot and the water, for shoulders and for feet, right up to it and a step beyond.
  for (let z = feet[2]; z > SLUICE.at[2] - 0.4; z -= 0.1) for (const x of [-0.9, 0, 0.9]) assert.ok(solids.free([SLUICE.at[0] + x, 0.62, z], 0.34) && solids.free([SLUICE.at[0] + x, 1.6, z], 0.2), `something at ${x}, ${z}`)
  for (const x of [-2, 0, 2]) assert.ok(Math.hypot(SLUICE.at[0] + x, SLUICE.at[2] - 0.5) < CITY.edge - 1, 'the city lets nobody go that far')
  const step = through(SLUICE, GATE, [SLUICE.at[0] + 0.4, TALL, SLUICE.at[2] + 0.1], [SLUICE.at[0] + 0.4, TALL, SLUICE.at[2] - 0.1])!
  assert.ok(step, 'walks in'); assert.ok(step.to[2] > GATE.at[2] && step.to[2] < GATE.at[2] + 1.6 && Math.abs(step.to[0]) < 1.2)
  assert.ok(Math.abs(Math.abs(step.turn) - Math.PI) < 1e-9, 'they went in to the south and go on to the north')
  const back = through(GATE, SLUICE, [0, TALL, GATE.at[2] + 0.1], [0, TALL, GATE.at[2] - 0.1])!
  assert.ok(back && back.to[2] > SLUICE.at[2] && back.to[2] < SLUICE.at[2] + 1.6)
  assert.equal(through(SLUICE, GATE, [SLUICE.at[0], 6.8, SLUICE.at[2] + 0.1], [SLUICE.at[0], 6.8, SLUICE.at[2] - 0.1]), null, 'not over the top of it')
  // From inside, somebody can walk up to it and through.
  const swimmer = new Swimmer(); let at = eyes(ARRIVAL.feet), out = false
  for (let i = 0; i < 1200 && !out; i++) { const next = swimmer.step(at, TALL, [0, 0, -1], { x: 0, y: 1, up: 0 }, WAY, 1 / 60); out = !!through(GATE, SLUICE, at, next); at = next }
  assert.ok(out, 'the way back is open: ' + at)
})

test('everything is within reach on foot, and nobody falls through the ground', () => {
  for (const { id, at } of [...PIECES.filter(p => p.id !== 'console'), ...SEATS]) {
    const from = eyes(ARRIVAL.feet), hub = toward(from, [0, 0, -9]).at, walk = toward(hub, at)
    const reach = Math.hypot(walk.at[0] - at[0], walk.at[2] - at[2])
    assert.ok(reach < 2.4 || id === 'temple' || id === 'clam' || id === 'bell' || id === 'chimes', `${id}: stuck ${reach.toFixed(1)} m short, at ${walk.at}`)
    assert.ok(walk.at[1] - TALL >= under(walk.at[0], walk.at[2], walk.at[1] - TALL) - 0.3, id)
  }
  // Swimming, everywhere is: over the pillars and down again.
  for (const { id, at } of [...PIECES, ...SEATS]) { const high = toward(eyes(ARRIVAL.feet), [at[0] * 0.8, at[1] + 14, at[2] * 0.8], 60, 1), down = toward(high.at, [at[0], at[1] + TALL, at[2]], 60, 1); assert.ok(Math.hypot(down.at[0] - at[0], down.at[2] - at[2]) < 2.6, `${id}: ${down.at}`) }
})

test('nobody sinks, nobody drifts, and nobody leaves the water', () => {
  const swimmer = new Swimmer(); let at: Vec3 = [3, 9, 3]; swimmer.standing = false
  for (let i = 0; i < 600; i++) at = swimmer.step(at, TALL, [0, 0, 1], CALM, WAY, 1 / 60)
  assert.deepEqual(at, [3, 9, 3])
  for (let k = 0; k < 24; k++) {
    const a = k / 24 * Math.PI * 2, look: Vec3 = [Math.sin(a), k % 3 - 1, Math.cos(a)], other = new Swimmer(); let p = eyes(ARRIVAL.feet)
    for (let i = 0; i < 4000; i++) { p = other.step(p, TALL, look, { x: 0, y: 1, up: 0 }, { speed: 6, gentle: k % 2 > 0 }, 1 / 40); assert.ok(p.every(Number.isFinite)) }
    assert.ok(Math.hypot(p[0], p[2]) <= Math.max(WATERS.radius, WATERS.north) + 0.01 && p[1] - TALL <= WATERS.ceiling + 0.01 && p[1] - TALL >= WATERS.deepest - 0.3, `out at ${p}`)
  }
  // Up by the button and by the eyes, and back to the ground by looking down.
  const up = new Swimmer(); let q = eyes([0, 0, -20])
  for (let i = 0; i < 120; i++) q = up.step(q, TALL, [0, 0, 1], { x: 0, y: 0, up: 1 }, WAY, 1 / 60)
  assert.ok(q[1] > TALL + 2 && !up.standing)
  for (let i = 0; i < 400; i++) q = up.step(q, TALL, [0, -1, 0.4], { x: 0, y: 1, up: 0 }, WAY, 1 / 60)
  assert.ok(up.standing)
})

test('room to be: seats, the arrival and the ring are clear of posts and coral', () => {
  const grown = growths()
  assert.deepEqual(growths(), grown, 'the same garden every time')
  for (const [name, [x, , z]] of [...SEATS.map(s => [s.id, s.at] as const), ['arrival', ARRIVAL.feet] as const]) {
    for (const post of POSTS) assert.ok(Math.hypot(post.at[0] - x, post.at[1] - z) > post.radius + 0.36, name + ' is in a post')
    for (const g of grown) if (!['grass', 'star'].includes(g.kind)) assert.ok(Math.hypot(g.at[0] - x, g.at[2] - z) > 0.9, `${name}: a ${g.kind} grows there`)
  }
  assert.equal(PILLARS.length, 12); assert.deepEqual([...new Set(PILLARS.map(p => p.note))].sort((a, b) => a - b), Array.from({ length: 12 }, (_, i) => i))
})

test('what lives there keeps clear of the ground', () => {
  for (const round of [...MANTAS, ...TURTLES, ...SCHOOLS]) assert.ok(clearance(round) > 1.2, 'somebody swims into the ground')
  for (const d of [...GIANTS, ...SMALL]) for (let t = 0; t < 600; t += 37) { const at = drift(d, t, 0.5); assert.ok(at.every(Number.isFinite) && at[1] > ground(at[0], at[2]) + 0.4) }
})

test('light enough for a Quest 2: every shape is whole, and all of it together is inside the budget', () => {
  const whole = (name: string, s: ReturnType<typeof fish>) => { for (const list of [s.positions, s.normals, s.colors, s.own]) assert.ok(list.every(Number.isFinite), name); assert.ok(s.indices.every(i => i < s.positions.length / 3), name); return triangles(s) }
  let all = whole('sand', seaFloor()) + whole('hall', hall()) + whole('ruins', ruins())
  for (const id of PARTS) all += whole(id, part(id)) * (id === 'seat' ? SEATS.length : 1)
  const grown = growths()
  for (const kind of KINDS) { const mine = grown.filter(g => g.kind === kind), near = mine.filter(g => Math.hypot(g.at[0], g.at[2]) < 23).length; all += whole(kind, plant(kind, false)) * near + whole(kind, plant(kind, true)) * (mine.length - near) }
  all += whole('giant', jellyfish(26, 16, 3.2, 9, 20)) * GIANTS.length + whole('small', jellyfish(10, 5, 1.6, 6, 5)) * DETAILS[0]!.small + whole('fish', fish()) * DETAILS[0]!.fish + whole('manta', manta()) * MANTAS.length + whole('turtle', turtle()) * TURTLES.length
  // What there is to play with, and the show overhead.
  all += whole('squid', squid()) * SQUID + whole('seahorse', seahorse()) * SEAHORSES.length + whole('drum', drum(4)) * DRUMS.length + whole('worm', worm()) * WORMS + whole('garland', garland()) * garlands().length + whole('tuft', tuft()) * meadows().length + SKY_TRIANGLES(BLOOM_SPARKS)
  assert.ok(all < BUDGET.triangles, `${Math.round(all)} triangles`)
  assert.ok(DETAILS[0]!.motes < BUDGET.particles)
  for (const key of ['motes', 'shafts', 'fish', 'small', 'growth'] as const) for (let i = 1; i < DETAILS.length; i++) assert.ok(DETAILS[i]![key] < DETAILS[i - 1]![key], key)
})

test('late frames take a little away, once; steady ones give it back', () => {
  const keeper = new DetailKeeper(1), target = 1000 / 72
  for (let i = 0; i < 400; i++) keeper.frame(target, target)
  assert.equal(keeper.level, 1, 'steady is left alone')
  for (let i = 0; i < 120; i++) keeper.frame(target * 2, target)
  assert.ok(keeper.level > 1); const low = keeper.level
  for (let i = 0; i < 72 * 40; i++) keeper.frame(target, target)
  assert.ok(keeper.level < low)
  const away = new DetailKeeper(0); for (let i = 0; i < 9; i++) away.frame(4000, target); assert.equal(away.level, 0, 'a tab put away is not a slow frame')
})

test('it is quiet without music, and hears each thing where it should', () => {
  const rack = new EffectRack(), seen: Record<string, Record<string, number>> = {}
  const all = [effects.DEEP_SWELL, effects.JELLYFISH_KEEP_TIME, effects.TWELVE_PILLARS, effects.CORAL_CHORDS, effects.PLANKTON_SPARKS]
  for (const spec of all) rack.mount(spec as typeof effects.DEEP_SWELL, ({ values }) => { seen[spec.id] = { ...values } })
  const profile = { reacting: true, strength: 1, bass: 1, settings: {} } as never, play = (heard: Partial<Resonance>, ms = 3000) => { for (let t = 0; t < ms; t += 16) rack.update({ ...SILENCE, ...heard } as Resonance, profile, 16) }
  play({}); for (const values of Object.values(seen)) for (const v of Object.values(values)) assert.ok(v < 0.01, 'silence moves nothing')
  play({ active: true, sub: 0.9, bass: 0.9 } as Partial<Resonance>); assert.ok(seen['abyss-deep-swell']!.swell! > 0.5); assert.ok(seen['abyss-plankton-sparks']!.spark! < 0.1)
  play({ active: true, treble: 1 } as Partial<Resonance>); assert.ok(seen['abyss-plankton-sparks']!.spark! > 0.4)
})

test('the singing coral stands as it was modelled, and plays no wrong note', () => {
  assert.deepEqual(chimes().map(t => t.note), [0, 2, 4, 7, 9])
  const reach = Math.max(...chimes().map(t => Math.hypot(t.at[0], t.at[2]))), piece = PIECES.find(p => p.id === 'chimes')!
  assert.ok(reach < 1.1 && Math.max(...chimes().map(t => t.at[1] + t.tall)) < piece.tall)
})

test('the seashell console is the music player: three crystals, a cover in the hollow, and a sheet of light within reach', () => {
  const [back, play, on] = SHELL.knobs!, { face, cover } = SHELL, post = PIECES.find(p => p.id === 'console')!
  assert.deepEqual([back, play, on].map(k => k!.does), ['previous', 'toggle', 'next'])
  // Whoever faces it looks toward +z: back is on their left.
  assert.ok(back!.at[0] < play!.at[0] && play!.at[0] < on!.at[0])
  for (const [i, a] of SHELL.knobs!.entries()) for (const b of SHELL.knobs!.slice(i + 1)) assert.ok(Math.hypot(...a.at.map((v, k) => v - b.at[k]!)) > a.radius + b.radius, 'a finger is on one crystal at a time')
  const from = [0, 1.55, -(post.radius + 0.36)] as const, reach = (at: readonly number[]) => Math.hypot(at[0]! - from[0], at[1]! - from[1], at[2]! - from[2])
  for (const knob of SHELL.knobs!) { assert.ok(reach(knob.at) < 0.95, 'an arm away'); const way = knob.at.map((v, k) => (v - from[k]!) / reach(knob.at)) as [number, number, number]; assert.ok(meetsBall(from, way, knob.at, knob.radius) !== undefined) }
  // The cover looks up and out of the hollow, and the sheet of light stands clear over the shell.
  assert.ok(facing(cover!)[1] > 0.8 && facing(cover!)[2] < -0.4)
  assert.ok(face.at[1] - faceHeight(face) / 2 > CONSOLE_FILE.art[1] * CONSOLE_SCALE + 0.5 && face.at[1] + faceHeight(face) / 2 < 2.4)
})

/** A .glb with one triangle on a turning part, and a named point. */
function smallModel(change: (json: { nodes: unknown[]; images: { mimeType: string }[] }) => void = () => {}): ArrayBuffer {
  const body = new ArrayBuffer(36 + 36 + 24 + 8 + 4), floats = new Float32Array(body, 0, 24); floats.set([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 0, 0, 1]); new Uint16Array(body, 96, 3).set([0, 1, 2]); new Uint8Array(body, 104, 4).set([82, 73, 70, 70])
  const json = { nodes: [{ name: 'lid', mesh: 0, translation: [0.5, 1, 2] }, { name: 'grip', translation: [-1, 0, 0] }, { name: 'whole', children: [0, 1] }], meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 }, indices: 3 }] }],
    accessors: [['VEC3', 5126, 0], ['VEC3', 5126, 1], ['VEC2', 5126, 2], ['SCALAR', 5123, 3]].map(([type, componentType, bufferView]) => ({ type, componentType, bufferView, count: 3 })), bufferViews: [[0, 36], [36, 36], [72, 24], [96, 8], [104, 4]].map(([byteOffset, byteLength]) => ({ byteOffset, byteLength })),
    materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }], textures: [{ extensions: { EXT_texture_webp: { source: 0 } } }], images: [{ bufferView: 4, mimeType: 'image/webp' }] }
  change(json as never)
  let text = JSON.stringify(json); while (text.length % 4) text += ' '
  const out = new ArrayBuffer(28 + text.length + body.byteLength), view = new DataView(out); view.setUint32(0, 0x46546c67, true); view.setUint32(4, 2, true); view.setUint32(8, out.byteLength, true); view.setUint32(12, text.length, true); view.setUint32(16, 0x4e4f534a, true); new Uint8Array(out, 20).set(new TextEncoder().encode(text)); view.setUint32(20 + text.length, body.byteLength, true); view.setUint32(24 + text.length, 0x004e4942, true); new Uint8Array(out, 28 + text.length).set(new Uint8Array(body))
  return out
}
test('a modelled piece is read as it was made, seen from the same side, and nothing else is', () => {
  const model = readModel(smallModel())!
  assert.deepEqual([...model.parts.keys()], ['lid']); assert.deepEqual(model.parts.get('lid')!.at, [-0.5, 1, 2]); assert.deepEqual(model.points.get('grip')!.map(v => v + 0), [1, 0, 0])
  assert.deepEqual([...model.parts.get('lid')!.positions].map(v => v + 0), [0, 0, 0, -1, 0, 0, 0, 1, 0]); assert.equal(model.type, 'image/webp'); assert.equal(model.picture.length, 4)
  assert.equal(readModel(new ArrayBuffer(40)), null); assert.equal(readModel(smallModel(j => { j.images[0]!.mimeType = 'text/html' })), null); assert.equal(readModel(smallModel(j => { j.nodes.length = 0 })), null)
})

test('Quest 3 and 3S start at full adaptive detail; legacy and unknown headsets save headroom', () => {
  for (const [ua, level] of [['OculusBrowser Quest 3', 0], ['OculusBrowser Quest 3S', 0], ['OculusBrowser Quest 2', 1], ['OculusBrowser', 1]] as const) {
    assert.equal(abyssalStartingDetail(true, isModernQuest(ua), true), level)
  }
  assert.equal(abyssalStartingDetail(false, true, true), 1)
})
