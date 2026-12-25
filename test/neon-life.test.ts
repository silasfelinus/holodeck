// Neon Neko Underground as numbers (Conductor resonance-worlds t-018, t-022): what hands do,
// the three rare events and the Neon Cat God among them, the booth, screens and what it all costs.
import assert from 'node:assert/strict'
import test from 'node:test'
import { DESK } from '../packages/choreography/index.ts'
import { boothControls, boothStill, deckButtons, furniture, luckyCat } from '../packages/neon/booth.ts'
import { catGod, catHead, kitten } from '../packages/neon/cats.ts'
import { CLUB, CLUB_FX } from '../packages/neon/club.ts'
import { DANCE_NAMES, FRAME, dancer, figure } from '../packages/neon/dancers.ts'
import { PICTURE_NAMES, places } from '../packages/neon/formations.ts'
import { ClubLife, PIXELS } from '../packages/neon/live.ts'
import { BOOTH, CLUB_SCREENS, DECKS, GOD_AT, LUCKY, PODIUMS, SPEAKERS, TOWERS, WALL } from '../packages/neon/plan.ts'
import { ALL_HOPS, CAT_GOD, CITY_DREAMS, ClubWonders, NINE_LIVES, RARE_IN_THE_CLUB, WONDERS, runnerAt } from '../packages/neon/wonders.ts'
import type { Vec3 } from '../packages/neon/blob.ts'
import { EffectRack, FULL_PROFILE, MAX_BRIGHTNESS_SWING, NEON, SILENCE, SCREEN_SHAPES, axes, hangScreens } from '../packages/resonance/index.ts'
import type { EffectProfile, Resonance } from '../packages/resonance/index.ts'
import { MotionField } from '../packages/resonance/motion.ts'
import type { BodySample } from '../packages/resonance/motion.ts'

const EYES: Vec3 = [0, 1.65, -6], song = (t: number, more: Partial<Resonance> = {}): Resonance => ({ ...SILENCE, active: 1, calm: 0, bpm: 120, beatSure: 0.9, beatPhase: (t * 2) % 1, beatCount: Math.floor(t * 2), beat: Math.exp(-((t * 2) % 1) * 4), sub: 0.8, bass: 0.7, low: 0.5, mid: 0.5, treble: 0.4, intensity: 0.7, energy: 0.7, noteSure: 0.8, note: 9, ...more })
type Hands = (t: number) => Partial<BodySample>
class Night {
  readonly rack = new EffectRack(); readonly life = new ClubLife(); readonly wonders: ClubWonders; readonly field = new MotionField(); t = 0; profile: EffectProfile = FULL_PROFILE
  constructor(random?: () => number) { this.wonders = new ClubWonders(random); this.life.mount(this.rack, [...CLUB.origin]); this.wonders.mount(this.rack, () => EYES) }
  go(seconds: number, sound: (t: number) => Resonance = t => song(t), hands: Hands | null = null, each?: () => void) {
    for (let i = 0; i < seconds * 60; i++) {
      this.t += 1 / 60
      const me: BodySample = { eyes: EYES.map((v, k) => v + CLUB.origin[k]!) as Vec3, yaw: 0, floor: 0, left: null, right: null, ...hands?.(this.t) }
      this.rack.update(sound(this.t), this.profile, 1000 / 60, this.field.update({ me: hands ? me : null }, 0.8, 1000 / 60)); this.life.step(1000 / 60, EYES); each?.()
    }
    return this
  }
}
const hand = (x: number, y: number, z: number, way: Vec3 = [0, 0, 1], pointing = false): NonNullable<BodySample['right']> => ({ at: [x + CLUB.origin[0], y, z - 6 + CLUB.origin[2]] as Vec3, way, points: pointing })

test('a finger on the floor is a dot that the small cat hunts and catches, and everything looks at it', () => {
  const night = new Night(); night.go(9, t => song(t), t => ({ right: hand(0.3, 1.3, 0.4, [0.1 + 0.12 * Math.sin(t * 0.8), -0.42, 0.9], true) }))
  assert.ok(night.life.dot.much > 0.5, 'a dot'); assert.ok(night.life.cat.caught > 0, 'caught: ' + night.life.cat.mood)
  const { cat, dot } = night.life; assert.ok(Math.hypot(cat.at[0] - dot.at[0], cat.at[2] - dot.at[2]) < 2.5)
})
test('whoever stands still is sat down beside, and purred at', () => {
  const night = new Night(); night.go(16, t => song(t), () => ({ right: hand(0.25, 0.9, 0.2), left: hand(-0.25, 0.9, 0.2) }))
  assert.ok(['sits', 'purrs'].includes(night.life.cat.mood), night.life.cat.mood); assert.ok(Math.hypot(night.life.cat.at[0], night.life.cat.at[2] + 6) < 1.4)
})
test('hands gather the pixels and throw them out as a picture; a circle hangs a ring there; dancing lights the floor and is copied', () => {
  const night = new Night(), wide = (t: number) => { const u = t % 3; return u < 1.4 ? 0.62 - 0.52 * Math.min(1, u / 0.7) : 0.1 + 0.62 * Math.min(1, (u - 1.4) / 0.22) }
  night.go(9, t => song(t), t => ({ right: hand(wide(t), 1.3, 0.45), left: hand(-wide(t), 1.3, 0.45) }))
  assert.ok((night.life.went.gather ?? 0) > 0 && (night.life.went.throw ?? 0) > 0, JSON.stringify(night.life.went))
  night.go(8, t => song(t), t => ({ right: hand(0.3 + 0.28 * Math.sin(t * 5), 1.3 + 0.28 * Math.cos(t * 5), 0.5), left: hand(-0.25, 0.8, 0.1) })); assert.ok((night.life.went.hoop ?? 0) > 0, JSON.stringify(night.life.went))
  night.go(10, t => song(t), t => { const s = Math.sin(t * Math.PI * 2); return { right: hand(0.3 + 0.3 * s, 1.3 + 0.35 * s, 0.35), left: hand(-0.3 + 0.3 * s, 1.3 - 0.35 * s, 0.35) } }); assert.ok((night.life.went.copy ?? 0) > 0, JSON.stringify(night.life.went))
  assert.ok(Object.keys(night.life.went).length >= 4)
})
test('nobody is hunted, copied or gathered for where motion is off', () => {
  const night = new Night(); night.profile = { ...FULL_PROFILE, settings: { ...FULL_PROFILE.settings, motion: 0 } }
  night.go(6, t => song(t), t => ({ right: hand(0.3 * Math.sin(t * 6), 1.3, 0.4, [0, -0.5, 0.9], true), left: hand(-0.1, 1.3, 0.4) })); assert.ok(night.life.dot.much < 0.02); for (const k of ['gather', 'throw', 'hoop', 'copy']) assert.equal(night.life.went[k] ?? 0, 0, k)
})

test('the Neon Cat God comes on a dramatic drop and on nothing else, not every time, and then not again for a long while', () => {
  assert.equal(WONDERS.length, 3)
  for (const w of WONDERS) { assert.ok(w.cooldown >= 1000 && w.chance < 0.5, w.id); assert.ok(w.moments.length) }
  const lucky = new Night(() => 0), quiet = (t: number) => song(t, { intensity: 0.2, sub: 0.1, bass: 0.1, beatSure: 0.2, noteSure: 0 }), rise = (t: number) => song(t, { build: 0.8, intensity: 0.5, noteSure: 0 })
  lucky.go(62, quiet).go(4, rise); assert.notEqual(lucky.wonders.on, 'neon-cat-god', 'not before the drop')
  let first = true; lucky.go(1, t => { const s = song(t, { events: first ? ['drop'] : [], surge: 1 }); first = false; return s }); assert.equal(lucky.wonders.on, 'neon-cat-god')
  lucky.go(20); assert.ok(lucky.wonders.now.made > 0.99 && lucky.wonders.now.sunk < 0.01 && lucky.wonders.now.open > 0.5, 'all of it stands there and looks')
  lucky.go(CAT_GOD.lasts); assert.equal(lucky.wonders.now.god, 0); assert.notEqual(lucky.wonders.on, 'neon-cat-god')
  lucky.go(12, quiet).go(4, rise); first = true; lucky.go(2, t => { const s = song(t, { events: first ? ['drop'] : [] }); first = false; return s }); assert.notEqual(lucky.wonders.on, 'neon-cat-god', 'it rests')
  // A drop in the middle of a loud, even song is not dramatic; and without luck nothing comes at all.
  const even = new Night(() => 0); even.go(35, quiet).go(28, t => song(t, { noteSure: 0 })); first = true; even.go(1, t => { const s = song(t, { events: first ? ['drop'] : [] }); first = false; return s }); assert.notEqual(even.wonders.on, 'neon-cat-god')
  const none = new Night(() => 0.999); none.go(62, quiet).go(4, rise); first = true; none.go(2, t => { const s = song(t, { events: first ? ['drop'] : [] }); first = false; return s }); assert.equal(none.wonders.on, null)
})
test('nine cats keep clear of the booth, the decks and the pillars, never jump about, and end as stars', () => {
  for (let i = 0; i < 9; i++) { let was = runnerAt(i, i + 0.01).at; for (let h = i + 0.02; h < ALL_HOPS; h += 0.01) { const r = runnerAt(i, h); assert.ok(r.at.every(Number.isFinite) && Math.hypot(...r.at.map((v, k) => v - was[k]!)) < 1.6, i + ' at ' + h); was = r.at
    if (r.at[1] < 1.2 && !r.star) for (const at of [DECKS.at, LUCKY.at]) assert.ok(Math.hypot(r.at[0] - at[0], r.at[2] - at[2]) > 1, i + ' at ' + h + ' in the furniture') }
    assert.ok(runnerAt(i, ALL_HOPS).star > 0.99) }
  assert.ok(NINE_LIVES.lasts * 1.9 > ALL_HOPS)
})
test('while the city dreams its windows wake note by note; it is dark first and the picture comes last', () => {
  const night = new Night(() => 0.999); night.wonders.show(CITY_DREAMS.id, 0.5); const chroma = SILENCE.chroma.map((_, i) => i === 9 ? 1 : 0)
  night.go(12, t => song(t, { chroma })); assert.ok(night.wonders.now.night > 0.95 && night.wonders.now.picture === 0); night.go(30, t => song(t, { chroma })); assert.ok(night.wonders.windows[9]! > 0.9 && night.wonders.windows[4]! < 0.05 && night.wonders.now.picture > 0.9)
  night.go(45); assert.equal(night.wonders.now.night, 0)
})

test('at the highest setting nothing large flashes: everything broad moves slowly, and drops do nothing with reduced flashing', () => {
  // The loudest music there can be, with a hit on every sixteenth and a drop every other second, in the brightest preset.
  const hard = (t: number) => song(t, { beat: (t * 8) % 1 < 0.3 ? 1 : 0, sub: (t * 8) % 1 < 0.5 ? 1 : 0, bass: (t * 8) % 1 < 0.5 ? 1 : 0, low: 1, mid: (t * 8) % 1 < 0.5 ? 1 : 0, treble: 1, hitHigh: (t * 8) % 1 < 0.5 ? 1 : 0, intensity: 1, events: Math.abs(t % 2) < 1 / 60 ? ['drop'] : [] })
  for (const soft of [false, true]) {
    const night = new Night(() => 0.999); night.life.preset = 'midnight'; night.profile = { ...FULL_PROFILE, strength: 1, settings: { ...FULL_PROFILE.settings, soft } }
    // General flashes as WCAG counts them: pairs of opposing changes over a tenth, in any one second. Bands of the skyline, the lit floor, all beams together.
    const kept: number[][] = []; night.go(12, hard, null, () => { const { life } = night; kept.push([life.bands.reduce((a, b) => a + b) / 6, life.beams.reduce((a, b) => a + b.lit, 0) / life.beams.length * 0.6, life.values.floor * 0.24 * 0.55, life.values.skyline * 0.3]) })
    for (let c = 0; c < 4; c++) { const turns: number[] = []; let low = kept[60]![c]!, high = low, way = 0; kept.slice(60).forEach((k, i) => { const v = k[c]!; high = Math.max(high, v); low = Math.min(low, v); if (way <= 0 && v - low >= MAX_BRIGHTNESS_SWING) { way = 1; high = v; turns.push(i) } else if (way >= 0 && high - v >= MAX_BRIGHTNESS_SWING) { way = -1; low = v; turns.push(i) } }); for (let i = 0; i + 6 < turns.length; i++) assert.ok(turns[i + 6]! - turns[i]! > 60, `${soft ? 'soft' : 'full'} ${c}: more than three flashes in a second`) }
    if (soft) { assert.equal(night.life.went.picture ?? 0, 0); assert.ok(night.life.drop === 0) } else assert.ok((night.life.went.picture ?? 0) > 0)
  }
})

test('the booth keeps to the sisters’ desk, dances reach only as far as arms do, and every picture has its places', () => {
  assert.ok(BOOTH.at[2] - DESK.near < WALL.z); assert.ok(boothControls().parts.length > 4)
  for (let dance = 0; dance < DANCE_NAMES.length; dance++) for (let beats = 0; beats < 16; beats += 0.25) { const f = figure({ beats, now: beats, dance, was: 0, change: 1, much: 1, size: 1 }); assert.ok(f.ways.flat().every(Number.isFinite)); for (const way of f.ways) assert.ok(Math.abs(Math.hypot(...way) - 1) < 0.02) }
  assert.ok(FRAME.upper + FRAME.fore < 0.75)
  for (const name of PICTURE_NAMES) { const all = places(name, 60); assert.ok(all.length >= 60 && all.flat().every(Number.isFinite), name) }
})
test('everything together is within the club’s budget on a Quest 2', () => {
  const size = (s: { indices: ArrayLike<number>; positions: ArrayLike<number> }) => { for (let i = 0; i < s.positions.length; i++) if (!Number.isFinite(s.positions[i]!)) assert.fail('not a number'); return s.indices.length / 3 }
  const cats = size(kitten()), club = size(boothStill()) + size(boothControls().shape) + size(furniture()) + size(deckButtons([[0, 1, 0], [0.1, 1, 0], [0.2, 1, 0]])) + size(luckyCat()) + TOWERS.length * 10 + PIXELS * 12 + cats + size(catHead()) * 2 + size(dancer()) * PODIUMS.length, god = size(catGod())
  assert.ok(club <= CLUB_FX.cost.triangles, club + ' triangles'); assert.ok(god <= RARE_IN_THE_CLUB.cost.triangles, god + ' in the god'); assert.ok(GOD_AT[2] > 20)
})
test('a film hangs clear of the roof, the wall and the speakers, in every shape and size, wherever it is offered', () => {
  assert.deepEqual(NEON.screens, CLUB_SCREENS); for (const control of ['motion', 'djs', 'screen', 'creatures', 'particles', 'dance'] as const) assert.ok(NEON.controls.includes(control), control)
  for (const spot of CLUB_SCREENS.spots) for (const shape of spot.shapes) for (const screenSize of [0, 0.6, 1]) for (const aspect of [16 / 9, 4 / 3, 2.39]) for (const pose of hangScreens(spot, { screenShape: shape, screenSize }, aspect, () => 0)) {
    const { across, up } = axes(pose), name = [spot.id, shape, screenSize, pose.id].join(' ')
    for (const u of [-1, 0, 1]) for (const v of [-1, 0, 1]) { const at = pose.position.map((c, i) => c + across[i]! * u * pose.width / 2 + up[i]! * v * pose.height / 2) as Vec3; assert.ok(at[1] > 0.4, name + ' on the ground')
      for (let t = 0.02; t < 1; t += 0.02) { const [x, y, z] = spot.eyes.map((e, i) => e + (at[i]! - e) * t) as Vec3; assert.ok(!(z > WALL.z - 0.05 && z < WALL.z + 0.2 && Math.abs(x) < WALL.half && y < WALL.high), name + ' behind the wall'); if (shape === 'one') for (const s of SPEAKERS) assert.ok(!(Math.hypot(x - s[0], z - s[2]) < 0.6 && y < 3.5), name + ' behind a speaker') } }
  }
  assert.ok(SCREEN_SHAPES.length)
})
