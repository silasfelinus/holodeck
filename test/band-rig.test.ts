import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { BandRigStore, parseSavedRig } from '../packages/band/rig-store.ts'
import { DEFAULT_RIG, DRUM_PARTS, HIGH_KEY, KEY_DEPTH, KEY_TOUCH, LOW_KEY, TRACE_ORDER, axes, blackKey, fitFloor, fromPart, keyMiddles, keyOn, keyUnder, lineUpKeys, lineUpKit, measure, movePoint,
  nudge, outerRadius, overStrings, padUnder, parseRig, resetStation, toPart, traceKit, withPart } from '../packages/band/rig.ts'
import type { FloorMove, Touches, Vec3 } from '../packages/band/rig.ts'

const near = (a: number, b: number, by = 1e-6, what = '') => assert.ok(Math.abs(a - b) <= by, what + ' ' + a + ' is not ' + b)
const nearPoint = (a: readonly number[], b: readonly number[], by = 1e-6) => a.forEach((v, i) => near(v, b[i]!, by))
/** The inverse of a floor move: where a real thing is before the player is moved. */
const unmove = (m: FloorMove, p: Vec3): Vec3 => {
  const x = p[0] - m.dx, z = p[2] - m.dz, c = Math.cos(m.turn), s = Math.sin(m.turn)
  return [x * c - z * s, p[1], x * s + z * c]
}

test('a tilted pad leans toward the player, and a point goes into it and back', () => {
  const p = { x: 0.3, y: 0.8, z: 0.7, tilt: 20, turn: 30, lean: 5, size: 0.2 }
  const a = axes({ ...p, turn: 0, lean: 0 })
  assert.ok(a.up[2] < -0.3 && a.up[1] > 0.9 && a.far[1] > 0.3, 'the far edge is up and the face looks back at the player')
  assert.ok(axes({ ...p, tilt: 0, turn: 90, lean: 0 }).far[0] > 0.99, 'clockwise from above')
  assert.ok(axes({ ...p, tilt: 0, turn: 0, lean: 10 }).right[1] > 0.1, 'leaning raises the right side')
  const q: Vec3 = [0.11, 0.9, 0.5]
  nearPoint(fromPart(p, toPart(p, q)), q)
})

test('every pad answers a tip on its own face, none answers the air between, and none covers another', () => {
  for (const part of DRUM_PARTS) {
    const p = DEFAULT_RIG.parts[part]
    if (part === 'hat-pedal') continue
    assert.deepEqual(padUnder(DEFAULT_RIG, fromPart(p, [0, 0, 0])), { part, zone: 'head' })
    assert.equal(padUnder(DEFAULT_RIG, fromPart(p, [0, 0.2, 0]))?.part === part, false, part + ' is not hit from 20 cm away')
  }
  const snare = DEFAULT_RIG.parts.snare
  assert.equal(padUnder(DEFAULT_RIG, fromPart(snare, [outerRadius('snare', snare) - 0.005, 0, 0]))?.zone, 'rim')
  assert.equal(padUnder(DEFAULT_RIG, fromPart(DEFAULT_RIG.parts.hat, [0.115, 0, 0]))?.zone, 'edge')
  for (const a of DRUM_PARTS) for (const b of DRUM_PARTS) {
    if (a >= b || a === 'hat-pedal' || b === 'hat-pedal') continue
    const p = DEFAULT_RIG.parts[a], q = DEFAULT_RIG.parts[b]
    assert.ok(Math.hypot(p.x - q.x, p.z - q.z) > outerRadius(a, p) + outerRadius(b, q) - 0.06 || Math.abs(p.y - q.y) > 0.15, a + ' / ' + b)
  }
})

test('88 keys, 52 of them white, and each answers its own middle', () => {
  const width = DEFAULT_RIG.parts.keys.size, keys = keyMiddles(width)
  assert.equal(keys.length, 88)
  assert.equal(keys.filter(k => !k.black).length, 52)
  assert.equal(keys[0]!.midi, LOW_KEY); assert.equal(keys.at(-1)!.midi, HIGH_KEY)
  near(width / 52, 0.0235, 1e-9)
  for (const k of keys) {
    assert.equal(k.black, blackKey(k.midi))
    assert.equal(keyOn(width, k.x, k.black ? KEY_DEPTH - 0.02 : 0.02), k.midi)
    assert.equal(keyUnder(DEFAULT_RIG, fromPart(DEFAULT_RIG.parts.keys, [k.x, 0, k.black ? KEY_DEPTH - 0.02 : 0.02])), k.midi)
  }
  assert.equal(keyOn(width, width, 0.02), undefined)
  assert.equal(keyOn(width, 0, KEY_DEPTH + 0.02), undefined)
  assert.ok(overStrings(DEFAULT_RIG, fromPart(DEFAULT_RIG.parts.uke, [0, 0, 0])))
  assert.ok(!overStrings(DEFAULT_RIG, fromPart(DEFAULT_RIG.parts.uke, [0, 0, 0.25])))
})

test('a press moves one part by a centimetre, and the whole kit together', () => {
  const up = nudge(DEFAULT_RIG, 'drums', 'snare', 'y', 1)
  near(up.parts.snare.y, DEFAULT_RIG.parts.snare.y + 0.01)
  assert.deepEqual(up.parts['tom-1'], DEFAULT_RIG.parts['tom-1'])
  const all = nudge(DEFAULT_RIG, 'drums', 'all', 'y', 3)
  for (const part of DRUM_PARTS) near(all.parts[part].y - DEFAULT_RIG.parts[part].y, part === 'kick' || part === 'hat-pedal' ? 0 : 0.03, 1e-6, part)
  assert.deepEqual(all.parts.keys, DEFAULT_RIG.parts.keys)
  // Turning the kit keeps its shape: every distance stays.
  const turned = nudge(DEFAULT_RIG, 'drums', 'all', 'turn', 10)
  const apart = (rig: typeof DEFAULT_RIG, a: 'snare', b: 'ride') => Math.hypot(rig.parts[a].x - rig.parts[b].x, rig.parts[a].z - rig.parts[b].z)
  near(apart(turned, 'snare', 'ride'), apart(DEFAULT_RIG, 'snare', 'ride'), 1e-3)
  near(turned.parts.snare.turn, 20)
  assert.ok(apart(nudge(DEFAULT_RIG, 'drums', 'all', 'size', 5), 'snare', 'ride') > apart(DEFAULT_RIG, 'snare', 'ride') * 1.05)
  assert.equal(nudge(DEFAULT_RIG, 'drums', 'snare', 'size', 1000).parts.snare.size, 0.6, 'never past its limits')
  assert.deepEqual(resetStation(turned, 'drums'), DEFAULT_RIG)
  assert.match(measure('snare', DEFAULT_RIG.parts.snare), /^64 cm high · 31 cm across · tilt 4°$/)
})

test('the floor fit undoes any turn and step, and refuses points that say nothing', () => {
  const move = { turn: 2.1, dx: 1.4, dz: -0.7 }
  const to: Vec3[] = [[0, 0.6, 0.4], [-0.1, 0.8, 0.8], [0.45, 0.7, 0.5]]
  const fit = fitFloor(to.map(p => unmove(move, p)), to)!
  near(fit.move.turn, move.turn); near(fit.move.dx, move.dx); near(fit.move.dz, move.dz); near(fit.off, 0)
  assert.equal(fitFloor([[0, 0, 0], [0.01, 0, 0]], [[0, 0, 0], [1, 0, 0]]), undefined)
})

test('tracing a real kit puts every pad where it was touched, wherever the player stands', () => {
  // A real kit set up differently from the saved one, standing elsewhere in the room.
  let real = nudge(nudge(DEFAULT_RIG, 'drums', 'all', 'size', 6), 'drums', 'all', 'y', -5)
  real = withPart(real, 'ride', { ...real.parts.ride, x: real.parts.ride.x + 0.09, y: 1.21 })
  const away = { turn: -1.2, dx: 0.8, dz: 2.2 }
  const touches: Touches = {}
  for (const part of TRACE_ORDER) { const p = real.parts[part]; touches[part] = unmove(away, [p.x, p.y, p.z]) }
  const done = traceKit(DEFAULT_RIG, touches)!
  for (const part of TRACE_ORDER) {
    const p = done.rig.parts[part]
    nearPoint([p.x, p.y, p.z], movePoint(done.move, touches[part]!), 1e-4)
  }
  near(done.rig.parts.ride.y, 1.21, 1e-4)
  assert.ok(done.off > 0.01, 'and says how different they were')
  // The next day the headset starts somewhere else: three touches bring the player back.
  const other = { turn: 0.6, dx: -1, dz: 0.4 }
  const again: Touches = {}
  for (const part of ['snare', 'tom-1', 'tom-3'] as const) { const p = done.rig.parts[part]; again[part] = unmove(other, [p.x, p.y, p.z]) }
  const back = lineUpKit(done.rig, again)!
  near(back.move.turn, other.turn, 1e-3); near(back.move.dx, other.dx, 1e-3); near(back.off, 0, 1e-3)
  assert.equal(back.rig, done.rig)
})

test('two touches line the keyboard up with its real height, width and slope', () => {
  const real = { ...DEFAULT_RIG.parts.keys, y: 0.79, size: 1.23, lean: 0.8 }
  const half = real.size / 2 - real.size / 52 / 2, away = { turn: 0.9, dx: 2, dz: 1 }
  const low = unmove(away, fromPart(real, [-half, 0, KEY_TOUCH])), high = unmove(away, fromPart(real, [half, 0, KEY_TOUCH]))
  const done = lineUpKeys(DEFAULT_RIG, low, high)!
  near(done.rig.parts.keys.y, 0.79, 2e-3); near(done.rig.parts.keys.size, 1.23, 1e-3); near(done.rig.parts.keys.lean, 0.8, 0.02)
  // Both ends now lie under the touches.
  for (const [end, point] of [[LOW_KEY, low], [HIGH_KEY, high]] as const) assert.equal(keyUnder(done.rig, movePoint(done.move, point)), end)
  assert.equal(lineUpKeys(DEFAULT_RIG, low, [low[0] + 0.5, low[1], low[2]]), undefined, 'half a metre is not 88 keys')
  assert.equal(lineUpKeys(DEFAULT_RIG, high, low)!.move.turn !== done.move.turn, true)
})

test('a saved rig comes back the same, and a damaged one is refused', () => {
  assert.deepEqual(parseRig(JSON.parse(JSON.stringify(DEFAULT_RIG))), DEFAULT_RIG)
  for (const bad of [null, {}, { ...DEFAULT_RIG, version: 2 }, { ...DEFAULT_RIG, extra: 1 }, { ...DEFAULT_RIG, capo: 1.5 }, { ...DEFAULT_RIG, parts: { ...DEFAULT_RIG.parts, snare: { ...DEFAULT_RIG.parts.snare, y: NaN } } },
    { ...DEFAULT_RIG, parts: { ...DEFAULT_RIG.parts, keys: { ...DEFAULT_RIG.parts.keys, size: 9 } } }]) assert.throws(() => parseRig(bad))
})

test('the account keeps one layout, apart from other accounts, and trusts no damaged one', async () => {
  const root = await mkdtemp(join(tmpdir(), 'holodeck-band-rig-'))
  try {
    const store = new BandRigStore(root), saved = { rig: nudge(DEFAULT_RIG, 'drums', 'snare', 'y', 3), savedAt: '2026-12-23T01:00:00.000Z', lined: { drums: true, keys: false } }
    assert.equal(await store.load(1), null)
    await store.save(1, saved)
    await store.save(1, { ...saved, lined: { drums: true, keys: true } })
    assert.deepEqual(await new BandRigStore(root).load(1), { ...saved, lined: { drums: true, keys: true } })
    assert.equal(await store.load(2), null)
    await assert.rejects(store.load(-1))
    assert.throws(() => parseSavedRig({ ...saved, savedAt: 'yesterday' }))
    assert.throws(() => parseSavedRig({ ...saved, lined: { drums: 1, keys: false } }))
  } finally { await rm(root, { recursive: true, force: true }) }
})
