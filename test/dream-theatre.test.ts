// The Dream Theatre (Conductor resonance-worlds t-021): what stands where and that somebody can
// get in, about, onto its seats and out again; its models; and what each part of the music does.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DREAM_EFFECTS } from '../packages/dream-theatre/effects.ts'
import { COMET_LIFE, DreamHearing, HOOPS, SHIP_SECONDS } from '../packages/dream-theatre/hearing.ts'
import { ARRIVAL, BOXES, DECK, DOORS, DREAM, FOOTLIGHTS, HIFI, SEATS, eyesIn, leaves, seatOf } from '../packages/dream-theatre/plan.ts'
import * as playful from '../packages/dream-theatre/playShapes.ts'
import * as shapes from '../packages/dream-theatre/shapes.ts'
import { CONTROLS, DREAM_THEATRE, EFFECT_WORLDS, EffectRack, FULL_PROFILE, MAX_BRIGHTNESS_SWING, PRESETS, SILENCE, controlsOf, worldAt } from '../packages/resonance/index.ts'
import type { EffectProfile, Resonance, ResonanceEvent } from '../packages/resonance/index.ts'
import { cityPlan } from '../packages/superfamous/plan.ts'
import { spotOf, placeOf } from '../packages/superfamous/town.ts'
import { EffectProfiles } from '../apps/client/src/effectProfiles.ts'
import { HERE, ROOMS, placeGroups } from '../apps/client/src/placesList.ts'
import { spaceZone } from '../apps/client/src/spaceLayout.ts'

const [X, , Z] = DREAM.origin
/** Whether somebody's shoulders fit here: nothing to bump into within `room` metres. */
const seats = SEATS.map(({ id, at, box: [wide, high, deep] }) => ({ id, wall: [at[0], high / 2, at[2], wide, high, deep, shapes.seatPlace(id).yaw] as const }))
const bumps = (x: number, z: number, room = 0.28, but?: string) => [...[...shapes.walls(), ...playful.walls()].map(wall => ({ id: 'a wall', wall })), ...seats].filter(({ id, wall: [wx, , wz, wide, , deep, yaw] }) => {
  const dx = x - wx, dz = z - wz, across = Math.cos(yaw) * dx - Math.sin(yaw) * dz, along = Math.sin(yaw) * dx + Math.cos(yaw) * dz
  return id !== but && Math.abs(across) < wide / 2 + room && Math.abs(along) < deep / 2 + room
}).map(b => b.id)

test('it is a place of its own, on the list, and its front on Fuse Street has clear ground before it', () => {
  for (const [dx, dz] of [[0, 0], [0, 40], [0, -40], [40, 0], [-40, 0]] as const) assert.equal(spaceZone([X + dx, 1.65, Z + dz]), 'dream-theatre')
  assert.equal(spaceZone([X, 1.65, Z - DREAM.radius - 1]), 'abyssal')
  assert.ok((ROOMS as readonly string[]).includes('dream-theatre')); assert.equal(HERE['dream-theatre'], 'dream-theatre')
  assert.equal(placeGroups()[0]!.places.find(p => p.id === 'dream-theatre')?.name, 'The Dream Theatre')
  const front = placeOf('dream-theatre')!, { feet } = spotOf(front)
  assert.deepEqual(front.door, { kind: 'room', room: 'dream-theatre' })
  assert.equal(cityPlan().solids.some(s => feet[0] > s.min[0] - 0.3 && feet[0] < s.max[0] + 0.3 && s.min[1] < 1.65 && s.max[1] > 0.3 && feet[2] > s.min[2] - 0.3 && feet[2] < s.max[2] + 0.3), false)
})

test('its screen hangs there from the first visit, and in no other world', () => {
  assert.equal(worldAt('dream-theatre'), DREAM_THEATRE); assert.ok(controlsOf(DREAM_THEATRE).every(c => CONTROLS.includes(c)))
  const profiles = new EffectProfiles(undefined); profiles.enter(DREAM_THEATRE); assert.equal(profiles.settings().screen, true); assert.equal(profiles.canReset, false, 'nobody has changed anything')
  profiles.change({ screen: false }); assert.equal(profiles.settings().screen, false); assert.equal(profiles.canReset, true)
  profiles.reset(); assert.equal(profiles.settings().screen, true)
  for (const world of EFFECT_WORLDS) if (world !== DREAM_THEATRE) assert.equal(profiles.settings(world.id).screen, false, world.id)
})

test('one arrives inside the doors, looking at the stage, and every seat can be walked to', () => {
  const [ax, , az] = ARRIVAL.feet
  assert.equal(leaves(ax, az), false); assert.deepEqual(bumps(ax, az), []); assert.ok(ARRIVAL.look[2] > az)
  assert.equal(leaves(DOORS.at[0], DOORS.at[2] - 0.6), true, 'through the doors is out')
  // Steps of a quarter of a metre, from where one arrives.
  const key = (x: number, z: number) => x + ',' + z, seen = new Set([key(0, 0)]), todo: [number, number][] = [[0, 0]]
  for (let next = todo.pop(); next; next = todo.pop()) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    const i = next[0] + dx, j = next[1] + dz, x = ax + i / 4, z = az + j / 4
    if (seen.has(key(i, j)) || Math.hypot(x, z) > DECK.walk || bumps(x, z).length) continue
    seen.add(key(i, j)); todo.push([i, j])
  }
  const reached = (x: number, z: number) => [...seen].some(k => { const [i, j] = k.split(',').map(Number) as [number, number]; return Math.hypot(ax + i / 4 - x, az + j / 4 - z) < 0.36 })
  for (const { id, out, at, look } of SEATS) {
    assert.deepEqual(bumps(out[0], out[2]), [], id + ': standing up again'); assert.ok(reached(out[0], out[2]), id)
    const eyes = eyesIn(seatOf(id)!); assert.ok(eyes[1] > 0.4 && eyes[1] < 1.5, id); assert.ok(Math.hypot(look[0] - at[0], look[2] - at[2]) > 4, id)
  }
  const front = [HIFI.at[0] - Math.sin(HIFI.yaw) * 1.3, HIFI.at[2] - Math.cos(HIFI.yaw) * 1.3] as const
  assert.ok(reached(...front), 'the hi-fi'); assert.ok(Math.hypot(...front) < Math.hypot(HIFI.at[0], HIFI.at[2]), 'it is turned to the middle')
  // Nobody walks off the deck but by the doors.
  for (const k of seen) { const [i, j] = k.split(',').map(Number) as [number, number], x = ax + i / 4, z = az + j / 4; assert.ok(leaves(x, z) || Math.hypot(x, z) < DECK.radius, k) }
})

test('its models hold together, and all of them are no more than a headset can draw', () => {
  let all = 0
  const { house, hifi, hifiTurns, bells, arch, curtain, flats, boxes, orrery, stars, cranes, ship, projector, hoops, cloudSea, heaps } = shapes
  for (const [name, s] of Object.entries({ house, hifi, hifiTurns, bells, arch, curtain, flats, boxes, orrery, stars, cranes, ship, projector, hoops, cloudSea, heaps }).map(([name, make]) => [name, make()] as const).concat(SEATS.map(({ id }) => [id, shapes.seat(id)] as const))) {
    const corners = s.positions.length / 3; all += shapes.triangles(s)
    for (const [what, numbers, each] of [['positions', s.positions, 3], ['normals', s.normals, 3], ['colors', s.colors, 4], ['own', s.own, 4]] as const) { if (numbers.length) assert.equal(numbers.length, corners * each, name + ' ' + what); assert.ok(numbers.every(Number.isFinite), name + ' ' + what) }
    assert.ok(s.indices.every(i => i >= 0 && i < corners), name)
  }
  assert.ok(all < 130_000, String(all)); assert.equal(FOOTLIGHTS.length, 12); assert.equal(BOXES.length, 6)
})

// ----- the music -----
const DT = 1000 / 72, notes = (...on: number[]) => { const c = new Float32Array(12); for (const n of on) c[n] = 1; return c }
const PLAYING: Resonance = { ...SILENCE, active: 1, calm: 0 }, once = (event: ResonanceEvent) => (t: number): ResonanceEvent[] => t >= 200 && t < 200 + DT ? [event] : []
class House {
  readonly rack = new EffectRack(); readonly dream = new DreamHearing(); private readonly profile: EffectProfile
  constructor(profile = FULL_PROFILE) { this.profile = profile; this.dream.mount(this.rack, () => {}) }
  hear(sound: Partial<Resonance>, seconds = 2, events: (t: number) => ResonanceEvent[] = () => []) { for (let t = 0; t < seconds * 1000; t += DT) this.rack.update({ ...PLAYING, ...sound, events: events(t) }, this.profile, DT); return this.dream }
}
const shown = ({ now, notes, chord, hoops, comets, went }: DreamHearing) => ({
  swell: now.swell, rays: Math.max(...notes), footlights: Math.max(...chord), hoops: Math.max(...hoops.map(h => h.age < 2 ? h.strength : 0)), worlds: now.worlds, stars: now.spark, bulbs: now.bulbs, clouds: now.shift, moon: now.rise, wakes: now.wake,
  arch: now.apart, ship: now.ship < SHIP_SECONDS ? 1 : 0, comets: comets.some(c => c.age < COMET_LIFE) ? 1 : 0, left: now.left, right: now.right, boxes: went.lamp ? 1 : 0,
})
type Shown = keyof ReturnType<typeof shown>

test('each part of the music has its own answer, and leaves the others alone', () => {
  assert.ok(DREAM_EFFECTS.length >= 12); for (const key of ['id', 'label', 'follows'] as const) assert.equal(new Set(DREAM_EFFECTS.map(e => e[key])).size, DREAM_EFFECTS.length)
  const cases: [Shown[], Partial<Resonance>, ResonanceEvent?][] = [
    [['swell'], { sub: 1 }], [['hoops', 'left'], { low: 1 }, 'hit-low'], [['worlds', 'bulbs', 'clouds', 'right'], { mid: 1 }], [['stars'], { treble: 1 }], [['rays', 'footlights'], { noteSure: 0.15, chroma: notes(4) }],
    [['ship'], {}, 'section'], [['comets'], {}, 'drop'], [['boxes'], { hitMid: 0.4 }, 'hit-mid'], [['arch', 'wakes'], { build: 1 }],
  ]
  for (const [names, sound, event] of cases) for (const [name, value] of Object.entries(shown(new House().hear(sound, 0.8, event ? once(event) : undefined))) as [Shown, number][])
    if (names.includes(name)) assert.ok(value > 0.05, `${name} answers to ${names}: ${value}`); else assert.ok(value < 0.32, `${name} is not for ${names}: ${value}`)
  assert.ok(new House().hear({ intensity: 1 }, 8).now.rise > 0.8, 'the moon goes up for something big')
  assert.ok(new House().hear({}, 6).now.open > 0.95, 'the curtain opens for anything at all')
  const lit = new House().hear({ noteSure: 1, chroma: notes(9) }).notes; assert.deepEqual([...lit].map(v => v > 0.4), Array.from({ length: 12 }, (_, n) => n === 9))
})

test('the house rests when the music does, and with effects off it only stands there', () => {
  const house = new House(), loud: Partial<Resonance> = { sub: 1, bass: 1, low: 1, mid: 1, treble: 1, intensity: 1, energy: 1, noteSure: 1, note: 2, chroma: notes(2) }, all = () => ['hit-low', 'hit-mid', 'section', 'drop'] as ResonanceEvent[]
  house.hear(loud, 8, all); house.hear({ ...SILENCE }, 40)
  for (const [name, value] of Object.entries(shown(house.dream))) if (name !== 'boxes') assert.ok(value < 0.05, `${name}: ${value}`)
  assert.deepEqual(new House({ ...FULL_PROFILE, reacting: false }).hear(loud, 6, all).went, {})
  house.dream.leave(); assert.equal(house.rack.list().length, 0); assert.equal(house.dream.now.open, 0)
})

test('nothing can flash: hoops, lamps and comets keep apart, and the colour in the sky has no light of its own', () => {
  const always = () => ['hit-low', 'hit-mid', 'drop', 'beat', 'section'] as ResonanceEvent[], wild = new House().hear({ low: 1, hitMid: 1, intensity: 1, noteSure: 1, chroma: notes(0), note: 0 }, 10, always)
  assert.ok(wild.went.hoop! <= 24 && wild.went.lamp! <= 27 && wild.went.comet! <= 2 && wild.went.ship! <= 1, JSON.stringify(wild.went))
  const [r, g, b] = wild.tide(); assert.ok(Math.hypot(r, g, b) > 0.03); assert.ok(Math.abs(0.2126 * r + 0.7152 * g + 0.0722 * b) < 1e-6 && MAX_BRIGHTNESS_SWING <= 0.2)
  const { look } = PRESETS.rave, soft = new House({ reacting: look.music, strength: look.intensity, bass: look.bass, settings: { ...look, locomotion: 'world', screen: false, soft: true } }).hear({ low: 1, hitMid: 1 }, 10, always)
  for (const went of ['hoop', 'lamp', 'comet']) assert.equal(soft.went[went], undefined, went)
  assert.ok(wild.hoops.length === HOOPS && wild.hoops.every((_, i) => { const { lit } = wild.flying(i); return lit >= 0 && lit <= 1 }))
})
