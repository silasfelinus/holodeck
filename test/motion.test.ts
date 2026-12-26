// What hands and bodies do, and the light they make (Conductor resonance-worlds t-006, t-008).
// The motion here is written, frame by frame with the tremble and drift of a real hand, not recorded from a person.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  APART_GAP_MS, BodyMotion, DEFAULT_SETTINGS, EffectRack, FIELD_MS, FULL_PROFILE, INNER_BPM, MAGIC, MARKS, MAX_BRIGHTNESS_SWING, MOTION_EFFECTS, MotionBeat, MotionField, PRESETS, PRESET_IDS, RAINBOW, SILENCE, SpiralBook, TILES, WAVE_MS, WORLD_PALETTES,
  aimPoint, betweenNotes, colorGap, defineEffect, fieldGlow, groove, handColor, lattice, motionStyle, nearestTile, placeNote, sizeOf, spiralMs, sweepSpeed, tileGlow, tileMiddles, trailMs, withPreset, WorldColor,
  reach,
} from '../packages/resonance/index.ts'
import type { BodySample, EffectProfile, HandSample, MarkKind, Motion, MotionMark, Resonance, V3 } from '../packages/resonance/index.ts'
import { DeskBody, isPointing } from '../apps/client/src/motionBody.ts'
import { HAND_JOINTS } from '../apps/client/src/handJoints.ts'

const DT = 1000 / 72, EYES: V3 = [0, 1.65, 0]
/** The same tremble every time. */
function shaker(seed = 7) { let s = seed; return () => { s = (s * 16807) % 2147483647; return (s / 2147483647 - 0.5) * 2 } }
type Pose = { left?: V3; right?: V3; eyes?: V3; points?: boolean; yaw?: number; busy?: boolean }
/** Plays somebody for so many seconds; `pose` says where hands are at a moment, beside the feet. */
function play(field: MotionField, seconds: number, pose: (t: number) => Pose, options: { sensitivity?: number; tremble?: number; dt?: number; each?: (now: Motion, t: number) => void } = {}) {
  const shake = shaker(), { sensitivity = 0.6, tremble = 0.0015, dt = DT } = options, marks: (MotionMark & { t: number })[] = [], most: Record<string, number> = {}
  for (let t = 0; t < seconds; t += dt / 1000) {
    const p = pose(t), wobble = (at: V3): V3 => [at[0] + shake() * tremble, at[1] + shake() * tremble, at[2] + shake() * tremble]
    const hand = (at?: V3): HandSample | null => at ? { at: wobble(at), way: [0, 0, 1], points: p.points, busy: p.busy } : null
    const sample: BodySample = { eyes: wobble(p.eyes ?? EYES), yaw: p.yaw ?? 0, floor: 0, left: hand(p.left), right: hand(p.right) }
    const now = field.update({ me: sample }, sensitivity, dt)
    for (const mark of now.marks) marks.push({ ...mark, t })
    for (const key of ['sweep', 'gather', 'spread', 'spin', 'dance', 'point', 'walk', 'still'] as const) most[key] = Math.max(most[key] ?? 0, now[key])
    options.each?.(now, t)
  }
  const kinds = (kind: MarkKind) => marks.filter(m => m.kind === kind)
  return { marks, most, kinds, now: field.now }
}
const REST_LEFT: V3 = [-0.25, 0.95, 0.15], REST_RIGHT: V3 = [0.25, 0.95, 0.15]
const smooth = (t: number) => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x) }

test('an arm that sweeps draws, one that is only lifted does not', () => {
  // Across the chest and back, 1.1 m in 0.6 s.
  const swept = play(new MotionField(), 3, t => ({ left: REST_LEFT, right: [-0.5 + 1.1 * smooth((t - 0.5) / 0.6) - 1.1 * smooth((t - 1.6) / 0.6), 1.35, 0.45] }))
  assert.ok(swept.most.sweep! > 0.9, String(swept.most.sweep)); assert.equal(swept.now.me.hands.right.stroke, 2, 'two strokes')
  assert.deepEqual(swept.marks, [], 'and it is nothing else')
  const lifted = play(new MotionField(), 4, t => ({ left: REST_LEFT, right: [0.25, 0.95 + 0.4 * smooth(t / 1.5), 0.3] }))
  assert.ok(lifted.most.sweep! < 0.05, String(lifted.most.sweep))
})
test('sensitivity decides how much it takes, and nothing at all happens at zero', () => {
  const wave = (t: number): Pose => ({ right: [0.32 * Math.sin(t * 2.4), 1.3, 0.45], left: REST_LEFT })
  const level = (sensitivity: number) => play(new MotionField(), 4, wave, { sensitivity }).most.sweep!
  assert.ok(level(0.2) < 0.02); assert.ok(level(1) > 0.8); assert.ok(level(0.6) <= level(0.8))
  assert.ok(sweepSpeed(0.4) > sweepSpeed(0.6) && sweepSpeed(0.6) > sweepSpeed(1))
  const off = play(new MotionField(), 4, t => ({ left: [-0.5 * Math.cos(t * 5), 1.4, 0.4], right: [0.5 * Math.cos(t * 5), 1.4, 0.4] }), { sensitivity: 0 })
  assert.deepEqual(off.marks, []); assert.ok(off.most.sweep! < 0.01)
})
test('hands brought together gather, and thrown apart they let go of what they gathered', () => {
  const field = new MotionField(), half = (t: number, held: number) => t < 0.5 ? 0.35 : t < 0.9 ? 0.35 - 0.3 * smooth((t - 0.5) / 0.4) : t < 0.9 + held ? 0.05 : 0.05 + 0.5 * smooth((t - 0.9 - held) / 0.3)
  const pose = (held: number) => (t: number): Pose => ({ left: [-half(t, held), 1.35, 0.4], right: [half(t, held), 1.35, 0.4] })
  const long = play(field, 4.5, pose(2))
  assert.deepEqual(long.marks.map(m => m.kind), ['together', 'apart']); assert.ok(long.most.gather! > 0.9)
  const [, apart] = long.marks
  assert.ok(Math.abs(apart!.at[0]) < 0.05 && Math.abs(apart!.at[1] - 1.35) < 0.05, 'from between the hands')
  const short = play(new MotionField(), 3, pose(0.15))
  assert.deepEqual(short.marks.map(m => m.kind), ['together', 'apart'])
  assert.ok(apart!.strength > short.marks[1]!.strength + 0.3, 'the longer they gathered, the more')
  // Resting hands in the lap, and opening them slowly, is neither.
  assert.deepEqual(play(new MotionField(), 6, t => ({ left: [-0.1 - 0.3 * smooth(t / 5), 0.75, 0.3], right: [0.1 + 0.3 * smooth(t / 5), 0.75, 0.3] })).marks, [])
})
test('somebody who claps fast never makes light begin more than twice a second', () => {
  const field = new MotionField(), times: number[] = []
  let clock = 0
  const shake = shaker()
  for (let i = 0; i < 72 * 10; i++) {
    clock += DT
    const body = (rate: number, lag: number): BodySample => { const half = 0.05 + 0.32 * (0.5 - 0.5 * Math.cos((clock / 1000 + lag) * rate)); return { eyes: EYES, yaw: 0, floor: 0, left: { at: [-half + shake() * 0.001, 1.35, 0.4], way: [0, 0, 1] }, right: { at: [half, 1.35, 0.4], way: [0, 0, 1] } } }
    const now = field.update({ me: body(14, 0), others: ['a', 'b', 'c'].map((who, k) => ({ who, sample: body(11 + k, k * 0.13) })) }, 1, DT)
    for (const mark of now.marks) if (mark.kind === 'apart') times.push(clock)
  }
  assert.ok(times.length > 8, String(times.length))
  for (let i = 1; i < times.length; i++) assert.ok(times[i]! - times[i - 1]! >= APART_GAP_MS - 1)
})
test('circles are found in any plane, at any size and either way about, and other movements are not circles', () => {
  const planes: [string, (a: number, r: number) => V3][] = [['before the face', (a, r) => [r * Math.cos(a), 1.4 + r * Math.sin(a), 0.5]], ['flat over the floor', (a, r) => [0.1 + r * Math.cos(a), 1.2, 0.45 + r * Math.sin(a)]], ['beside the body', (a, r) => [0.45, 1.3 + r * Math.sin(a), 0.1 + r * Math.cos(a)]], ['aslant', (a, r) => [r * Math.cos(a), 1.35 + r * Math.sin(a) * 0.7, 0.45 + r * Math.sin(a) * 0.7]]]
  for (const [name, at] of planes) for (const radius of [0.12, 0.25, 0.4]) for (const way of [1, -1]) {
    const rate = 1.7 / Math.max(radius, 0.2)
    const { kinds } = play(new MotionField(), 0.4 + 2.05 * Math.PI * 2 / rate, t => ({ left: REST_LEFT, right: at(way * Math.max(0, t - 0.4) * rate, radius) }))
    const found = kinds('circle'), label = `${name} ${radius} ${way}`
    assert.ok(found.length >= 1 && found.length <= 2, label + ': ' + found.length)
    const middle = at(0, 0)
    assert.ok(Math.hypot(found[0]!.at[0] - middle[0], found[0]!.at[1] - middle[1], found[0]!.at[2] - middle[2]) < radius * 0.35, label + ' middle')
    assert.ok(Math.abs(found[0]!.radius - radius) < radius * 0.25, label + ' radius ' + found[0]!.radius)
  }
  // An oval drawn by hand counts; waving, a figure of eight, a square corner and the swing of a walk do not.
  assert.ok(play(new MotionField(), 2.4, t => ({ right: [0.3 * Math.cos(t * 5.5), 1.4 + 0.21 * Math.sin(t * 5.5), 0.5] })).kinds('circle').length >= 1)
  const never: [string, (t: number) => Pose][] = [
    ['waving', t => ({ right: [0.3 * Math.sin(t * 9), 1.7 + 0.03 * Math.cos(t * 9), 0.4] })],
    ['conducting', t => ({ right: [0.25 * Math.sin(t * 4), 1.3 + 0.12 * Math.sin(t * 8), 0.45] })],
    ['reaching', t => ({ right: [0.2, 1 + 0.5 * smooth((t % 1.6) / 0.5) - 0.5 * smooth((t % 1.6 - 0.8) / 0.5), 0.2 + 0.4 * smooth((t % 1.6) / 0.5) - 0.4 * smooth((t % 1.6 - 0.8) / 0.5)] })],
    ['walking arms', t => ({ eyes: [0, 1.65 + 0.02 * Math.sin(t * 12), t * 1.3], left: [-0.25, 0.95 - 0.05 * Math.cos(t * 12), t * 1.3 + 0.28 * Math.sin(t * 6)], right: [0.25, 0.95 - 0.05 * Math.cos(t * 12), t * 1.3 - 0.28 * Math.sin(t * 6)] })],
  ]
  for (const [name, pose] of never) assert.equal(play(new MotionField(), 6, pose, { sensitivity: 0.8 }).kinds('circle').length, 0, name)
})
test('a turn on the spot, a teleport, a snap turn and lost tracking make nothing', () => {
  const turn = play(new MotionField(), 4, t => { const yaw = t < 2 ? 0 : Math.PI / 4; return { yaw, left: [Math.sin(yaw - 0.6) * 0.45, 1.2, Math.cos(yaw - 0.6) * 0.45], right: [Math.sin(yaw + 0.6) * 0.45, 1.2, Math.cos(yaw + 0.6) * 0.45] } })
  assert.deepEqual(turn.marks, []); assert.ok(turn.most.sweep! < 0.1, String(turn.most.sweep))
  const teleport = play(new MotionField(), 4, t => { const x = t < 2 ? 0 : 6; return { eyes: [x, 1.65, 0], left: [x - 0.25, 1, 0.2], right: [x + 0.25, 1, 0.2] } })
  assert.deepEqual(teleport.marks, []); assert.ok(teleport.most.sweep! < 0.1)
  const lost = play(new MotionField(), 4, t => t % 0.7 < 0.35 ? { left: REST_LEFT, right: REST_RIGHT } : { left: [0.5, 1.8, 0.5] })
  assert.deepEqual(lost.marks, []); assert.ok(lost.most.sweep! < 0.1)
  // The stick moves hands and eyes alike: feet, and no sweep.
  const stick = play(new MotionField(), 3, t => ({ eyes: [0, 1.65, t * 3], left: [-0.25, 1, t * 3 + 0.2], right: [0.25, 1, t * 3 + 0.2] }))
  assert.ok(stick.most.sweep! < 0.05); assert.ok(stick.most.walk! > 0.9)
})
test('a walk leaves steps, left and right in turn, the way they go', () => {
  const { kinds, most } = play(new MotionField(), 5, t => ({ eyes: [t * 1.2, 1.65, 0], left: [t * 1.2, 1, 0.25], right: [t * 1.2, 1, -0.25], yaw: Math.PI / 2 })), steps = kinds('step')
  assert.ok(steps.length >= 8 && steps.length <= 10, String(steps.length)); assert.ok(most.walk! > 0.8)
  steps.forEach((step, i) => { assert.equal(step.side, i % 2 ? steps[1]!.side : steps[0]!.side); assert.ok(Math.abs(step.turn - Math.PI / 2) < 0.1); assert.equal(step.at[1], 0) })
  assert.notEqual(steps[0]!.side, steps[1]!.side); assert.ok(Math.abs(steps[0]!.at[2] - steps[1]!.at[2]) > 0.18, 'beside each other')
  assert.equal(play(new MotionField(), 8, t => ({ eyes: [0.05 * Math.sin(t * 1.5), 1.65, 0.03 * Math.cos(t)] })).kinds('step').length, 0, 'swaying is no walk')
})
test('dancing is what keeps time, with the head or with the arms', () => {
  for (const bpm of [80, 120, 165]) {
    const w = Math.PI * 2 * bpm / 60, { kinds, most } = play(new MotionField(), 8, t => ({ eyes: [0, 1.62 + 0.03 * Math.cos(t * w), 0], left: REST_LEFT, right: REST_RIGHT }))
    assert.ok(most.dance! > 0.8, bpm + ': ' + most.dance)
    const steps = kinds('dance-step'), gaps = steps.slice(1).map((s, i) => (s.t - steps[i]!.t) * 1000)
    assert.ok(steps.length > 4); assert.ok(gaps.every(g => g >= 339), 'never more than three waves of light a second: ' + Math.min(...gaps))
  }
  assert.ok(play(new MotionField(), 6, t => ({ left: [-0.3, 1.3 + 0.15 * Math.cos(t * 12), 0.4], right: [0.3, 1.3 - 0.15 * Math.cos(t * 12), 0.4] })).most.dance! > 0.6, 'arms alone')
  // Somebody who only moves about now and then.
  const drops = [0.4, 1.9, 2.3, 4.6, 5.9, 6.2]
  assert.ok(play(new MotionField(), 8, t => ({ eyes: [0, 1.65 - 0.08 * drops.reduce((sum, at) => sum + Math.exp(-(((t - at) / 0.12) ** 2)), 0), 0] })).most.dance! < 0.3)
  assert.equal(groove([0, 500, 1000, 1500], 1600), 1); assert.equal(groove([0, 500, 1300, 1500], 1600), 0); assert.equal(groove([0, 500, 1000, 1500], 4000), 0)
})
test('a finger that points and holds still leads; a pointing hand that sweeps does not', () => {
  const held = play(new MotionField(), 2, () => ({ right: [0.2, 1.4, 0.5], points: true }))
  assert.deepEqual(held.marks.map(m => m.kind), ['point']); assert.equal(held.now.me.pointing, 'right')
  assert.deepEqual(aimPoint(held.now.me, 2)!.map(v => Math.round(v * 10) / 10), [0.2, 1.4, 2.5])
  assert.equal(play(new MotionField(), 2, t => ({ right: [0.5 * Math.sin(t * 6), 1.4, 0.5], points: true })).kinds('point').length, 0)
  assert.equal(aimPoint(play(new MotionField(), 1, () => ({ right: REST_RIGHT })).now.me), null)
})
test('standing still gives the world back little by little, and the first movement takes it again', () => {
  const levels: number[] = []
  play(new MotionField(), 14, t => ({ left: REST_LEFT, right: t < 1 ? [0.5 * Math.sin(t * 9), 1.3, 0.4] : t > 12 ? [0.5 * Math.sin((t - 12) * 9), 1.3, 0.4] : REST_RIGHT }), { each: (now, t) => { levels[Math.round(t * 2)] = now.still } })
  assert.ok(levels[2]! < 0.35, 'busy: ' + levels[2]); assert.ok(levels[10]! > levels[7]! && levels[10]! < 0.7, 'on its way: ' + levels[10]); assert.ok(levels[23]! > 0.95); assert.ok(levels[27]! < 0.3)
})
test('a hand that is at the tablet, or holds something, does nothing', () => {
  const wild = (t: number): Pose => ({ busy: true, left: [-0.4 * Math.cos(t * 7), 1.35, 0.4], right: [0.4 * Math.cos(t * 7), 1.35 + 0.3 * Math.sin(t * 7), 0.4] })
  const { marks, most } = play(new MotionField(), 6, wild, { sensitivity: 1 })
  assert.deepEqual(marks, []); assert.ok(most.sweep! < 0.01 && most.gather! < 0.01)
})
test('other people and things carry light as well, up to a few of them', () => {
  const field = new MotionField(), circle = (t: number, x: number): V3 => [x + 0.3 * Math.cos(t * 6), 1.4 + 0.3 * Math.sin(t * 6), 0.5], seen = new Set<string>()
  for (let t = 0; t < 3; t += DT / 1000) {
    const now = field.update({ me: null, others: Array.from({ length: 6 }, (_, i) => ({ who: 'p' + i, sample: { eyes: [i, 1.6, 0] as V3, yaw: 0, floor: 0, left: null, right: { at: circle(t, i), way: [0, 0, 1] as V3 } } })), things: [{ id: 'sword', at: circle(t, 9) }] }, 0.8, DT)
    for (const mark of now.marks) seen.add(mark.who)
    assert.ok(now.others.length <= MAGIC.bodies - 1)
  }
  assert.deepEqual([...seen].sort(), ['p0', 'p1', 'p2', 'sword'])
  field.update({ me: null }, 0.8, DT)
  assert.deepEqual([field.now.others.length, field.now.things.size], [0, 0])
})

const heard = (more: Partial<Resonance> = {}): Resonance => ({ ...SILENCE, active: 1, calm: 0, bpm: 120, beatSure: 0.9, ...more })
const circleMark = (who = 'me'): MotionMark => ({ kind: 'circle', who, side: 'right', at: [0, 1.4, 0.5], normal: [0, 0, 1], radius: 0.25, strength: 1, turn: 1 })
test('light waits for the beat when it is asked to, and never for long', () => {
  const beat = new MotionBeat()
  let count = 0
  const step = (ms: number, marks: MotionMark[] = [], timing: 'beat' | 'free' | 'inner' = 'beat', more: Partial<Resonance> = {}) => { count += ms / 500; return beat.update(heard({ beatCount: Math.floor(count), beatPhase: count % 1, ...more }), timing, marks, ms).length }
  step(10); step(100)
  assert.equal(step(10, [circleMark()]), 0); assert.equal(step(200), 0); assert.equal(step(200), 1, 'on the beat'); assert.equal(step(100), 0, 'once')
  assert.equal(step(10, [{ ...circleMark(), kind: 'step' }]), 1, 'feet are not held up'); assert.equal(step(10, [circleMark()], 'free'), 1)
  // Two circles before one beat are one light; two people's are two.
  step(10, [circleMark()]); step(10, [circleMark()]); step(10, [circleMark('a')])
  let out = 0; while (!out) out = step(20)
  assert.equal(out, 2)
  // No tempo is known: at once. And a beat that never comes lets go after a second.
  assert.equal(step(10, [circleMark()], 'beat', { bpm: null }), 1)
  beat.update(heard(), 'beat', [], 10); assert.equal(beat.update(heard(), 'beat', [circleMark()], 10).length, 0)
  let waited = 0, came = 0; while (!came && waited < 3000) { came = beat.update(heard(), 'beat', [], 20).length; waited += 20 }
  assert.ok(waited <= 1040, String(waited))
})
test('the inner beat needs no music, and is slow', () => {
  const beat = new MotionBeat()
  let struck = 0
  for (let i = 0; i < 72 * 60; i++) { beat.update(SILENCE, 'inner', [], DT); if (beat.struck) struck++ }
  assert.ok(Math.abs(struck - INNER_BPM) <= 1); assert.ok(INNER_BPM / 60 < 3)
})

const profile = (more: Partial<EffectProfile['settings']> = {}): EffectProfile => ({ reacting: true, strength: 1, bass: 1, settings: { ...FULL_PROFILE.settings, handTiming: 'free', ...more } })
test('effects follow movement through the registry, with no music at all', () => {
  const rack = new EffectRack(), field = new MotionField()
  const spec = defineEffect({ id: 'test-hands', label: 'Glow', follows: 'Hands', channels: { glow: { mix: { sweep: 1 } } }, fires: { on: ['circle'], gapMs: 100 }, cost: { draws: 0, triangles: 0, particles: 0 } })
  let glow = 0, fired = 0
  rack.mount(spec, ({ values, fired: now }) => { glow = Math.max(glow, values.glow); if (now) fired++ })
  const draw = (settings: EffectProfile, reset = true) => { if (reset) glow = fired = 0; play(field, 2.6, t => ({ right: [0.3 * Math.cos(t * 6), 1.4 + 0.3 * Math.sin(t * 6), 0.5] }), { each: now => rack.update(SILENCE, settings, DT, now) }) }
  draw(profile()); assert.ok(glow > 0.9 && fired >= 1, glow + ' ' + fired)
  draw({ ...profile(), strength: 0.3 }); assert.ok(glow <= reach(0.3), 'as strong as they like it')
  draw({ ...profile(), reacting: false }); assert.ok(glow < 0.01 && !fired, 'reduced effects stop it')
  for (const bad of [{ channels: { a: { mix: { wave: 1 } } } }, { fires: { on: ['circle'] }, fullField: true }, { channels: { a: { mix: { spread: 1 }, peak: 0.1 } }, fullField: true }]) assert.throws(() => defineEffect({ ...spec, ...bad } as never))
})
test('no light of hands and feet can flash a whole view', () => {
  // The floor, as somebody sees it who looks straight down: every tile, with a step as often as steps are allowed.
  const tiles = tileMiddles(MAGIC.tileRings), rise: number[] = []
  assert.equal(tiles.length, TILES)
  for (let t = 0; t < 4000; t += DT) {
    let sum = 0
    for (const [x, z] of tiles) for (let k = Math.max(0, Math.floor((t - WAVE_MS) / 340)); k * 340 <= t; k++) sum += tileGlow(Math.hypot(x, z), t - k * 340, 0.9)
    rise.push(sum / tiles.length)
  }
  const later = rise.slice(100)
  assert.ok(Math.max(...later) - Math.min(...later) < MAX_BRIGHTNESS_SWING, String(Math.max(...later) - Math.min(...later))); assert.ok(Math.max(...later) < 0.35)
  // Reduced flashing: everything swells.
  assert.ok(tileGlow(0.4, 60, 1, true) < 0.15); assert.ok(fieldGlow(60, 1, true) < 0.12 && fieldGlow(60, 1) > 0.5); assert.equal(fieldGlow(FIELD_MS, 1), 0)
  const rack = new EffectRack()
  let spread = 0, steepest = 0
  rack.mount(defineEffect({ id: 'test-burst', label: 'x', follows: 'x', channels: { flare: { mix: { spread: 1 } } }, cost: { draws: 0, triangles: 0, particles: 0 } }), ({ values, motion }) => { steepest = Math.max(steepest, values.flare - spread); spread = values.flare; assert.equal(motion.beat.swell, 0) })
  for (let i = 0; i < 300; i++) rack.update(SILENCE, profile({ soft: true, handTiming: 'inner' }), DT, { ...new MotionField().now, spread: i % 40 < 3 ? 1 : 0 })
  assert.ok(steepest < 0.03, String(steepest))
})
test('the effects say what they cost: four draws, and a Quest 2 can bear all of it', () => {
  const rack = new EffectRack()
  for (const spec of MOTION_EFFECTS) { assert.ok(spec.label && spec.follows); rack.mount(spec as never, () => {}) }
  const { draws, triangles, particles } = rack.cost()
  assert.equal(draws, 4); assert.ok(triangles < 45000, String(triangles)); assert.ok(particles <= 520, String(particles))
  assert.ok(MOTION_EFFECTS.length >= 6, 'the six a finished world needs')
  assert.equal(lattice().ends.length, MAGIC.fieldEdges)
})
test('a hand\'s place has a colour, and it glides', () => {
  const at = (degrees: number, y = 1.4): V3 => [Math.sin(degrees * Math.PI / 180) * 0.6, y, Math.cos(degrees * Math.PI / 180) * 0.6]
  assert.ok(placeNote(at(-70), EYES, 0) < 1.5); assert.ok(placeNote(at(70), EYES, 0) > 10.5); assert.ok(Math.abs(placeNote(at(0), EYES, 0) - 6) < 0.01)
  assert.ok(Math.abs(placeNote(at(90), EYES, Math.PI / 2) - 6) < 0.01, 'seen from where they face')
  for (const palette of [RAINBOW, WORLD_PALETTES.abyssal]) for (let d = -70; d < 70; d++) assert.ok(colorGap(betweenNotes(placeNote(at(d), EYES, 0), palette, 0.6), betweenNotes(placeNote(at(d + 1), EYES, 0), palette, 0.6)) < 0.06, palette + ' ' + d)
  const colors = new WorldColor(), of = (from: 'place' | 'music' | 'drift', ms = 0) => handColor(from, 'right', at(30), EYES, 0, colors, RAINBOW, ms)
  assert.deepEqual(of('music'), of('place'), 'with no music the place decides'); assert.notDeepEqual(of('drift', 0), of('drift', 9000))
})
test('size, length and spirals go as far as the sliders say', () => {
  assert.deepEqual([sizeOf(0), sizeOf(0.5), sizeOf(1)], [0.5, 1, 2])
  assert.ok(trailMs(0) < 400 && trailMs(0.5) > 1500 && trailMs(0.5) < 2600 && trailMs(1) === 10000); assert.ok(spiralMs(1) > spiralMs(0.5) && spiralMs(0) >= 5000)
  const book = new SpiralBook(), red: [number, number, number] = [1, 0, 0]
  const first = book.draw(circleMark(), 0.5, red), again = book.draw(circleMark(), 0.5, red)
  assert.deepEqual([first.fresh, again.fresh, again.place], [true, false, first.place], 'drawn again, it grows'); assert.ok(book.list[first.place]!.radius > 0.25)
  book.draw({ ...circleMark(), normal: [0, 0, -1] }, 0.5, red); assert.equal(book.list[first.place]!.turn, -1, 'the other way about it turns over')
  for (let i = 1; i <= 6; i++) book.draw({ ...circleMark(), at: [i * 2, 1.4, 0] }, 0.5, red)
  assert.equal(book.list.filter(s => s).length, MAGIC.spirals)
  const last = (still: number) => { const one = new SpiralBook(); one.draw(circleMark(), 0.5, red); let ms = 0; while (one.list.some(s => s)) { one.update(50, still); ms += 50 } return ms }
  assert.ok(last(1) < last(0) / 4, 'and goes sooner when somebody stands still')
  assert.ok(motionStyle({ id: 'abyssal' }).lingers > motionStyle({ id: 'rooms' }).lingers, 'light hangs longer in water')
  const [x, z] = nearestTile(3.21, -7.4); assert.ok(Math.hypot(x - 3.21, z + 7.4) < 0.21)
})
test('every preset lets hands play, and none changes what they make', () => {
  for (const id of PRESET_IDS) { assert.ok(PRESETS[id].look.motion > 0); assert.equal(withPreset({ ...DEFAULT_SETTINGS, handMirror: 4 }, id).handMirror, 4) }
})

test('a desk can do all of it with the pointer and three keys', () => {
  const desk = new DeskBody(), field = new MotionField(), kinds: string[] = [], keys = new Set<string>(), most = { sweep: 0, dance: 0, gather: 0 }
  let t = 0, x = 0, y = 0, walked = 0
  const run = (seconds: number, each: (s: number) => void = () => {}) => {
    for (let s = 0; s < seconds; s += 1 / 60) {
      t += 1 / 60; each(s)
      const long = Math.hypot(x, y, 1), eyes: V3 = [0, 1.65, walked]
      const now = field.update({ me: desk.step(keys, { from: eyes, way: [x / long, y / long, 1 / long] }, { eyes, yaw: 0, floor: 0 }, 1000 / 60) }, 0.6, 1000 / 60)
      kinds.push(...now.marks.map(m => m.kind)); for (const key of ['sweep', 'dance', 'gather'] as const) most[key] = Math.max(most[key], now[key])
    }
  }
  run(1, s => { x = 0.6 * Math.sin(s * 9) }); assert.deepEqual([kinds.length, most.sweep], [0, 0], 'the pointer alone only points')
  keys.add('KeyV'); x = 0; run(0.2); run(1.1, s => { x = 0.7 * Math.sin(s * 6) }); assert.ok(most.sweep > 0.5, 'sweeps ' + most.sweep)
  run(2.6, s => { x = 0.35 * Math.cos(s * 5.5); y = 0.35 * Math.sin(s * 5.5) }); assert.ok(kinds.includes('circle'), kinds.join())
  run(1.5); assert.ok(kinds.includes('point'), 'held still it points'); keys.clear(); run(0.5)
  keys.add('KeyB'); run(1.4); assert.ok(kinds.includes('together') && most.gather > 0.9, kinds.join()); keys.clear(); run(1); assert.ok(kinds.includes('apart'), kinds.join())
  run(4, s => { if (s % 0.5 < 0.1) keys.add('KeyN'); else keys.delete('KeyN') }); assert.ok(kinds.includes('dance-step') && most.dance > 0.8, 'dances ' + most.dance)
  run(2, () => { walked += 2.4 / 60 }); assert.ok(kinds.includes('step'))
  run(12); assert.ok(field.now.still > 0.95)
  assert.deepEqual([...new Set(kinds)].sort(), [...MARKS].sort(), 'everything there is')
})
test('the keys work on a slow computer too', () => {
  for (const dt of [8, 16, 60, 110, 140, 200, 250, 400, 900]) {
    const desk = new DeskBody(), field = new MotionField(), keys = new Set<string>(), kinds: string[] = []
    const run = (ms: number) => { for (let t = 0; t < ms; t += dt) kinds.push(...field.update({ me: desk.step(keys, { from: EYES, way: [0, 0, 1] }, { eyes: EYES, yaw: 0, floor: 0 }, dt) }, 0.6, dt).marks.map(m => m.kind)) }
    run(1000); keys.add('KeyB'); run(4000); keys.clear(); run(4000)
    assert.deepEqual(kinds, ['together', 'apart'], dt + ' ms a frame')
  }
})
test('a bare hand points with one finger and not with five, or none', () => {
  const hand = (out: Record<string, number>) => { const m = new Float32Array(HAND_JOINTS.length * 16); HAND_JOINTS.forEach((name, i) => { const finger = name.split('-')[0]!; m[i * 16 + 14] = name === 'wrist' ? 0 : name.endsWith('-tip') ? 0.095 * (out[finger] ?? 1.9) : 0.095 }); return m }
  assert.equal(isPointing(hand({ index: 1.9, middle: 0.8, ring: 0.8, pinky: 0.8 })), true)
  assert.equal(isPointing(hand({})), false); assert.equal(isPointing(hand({ index: 0.8, middle: 0.8, ring: 0.8, pinky: 0.8 })), false)
  assert.equal(new BodyMotion().levels.still, 1)
})
