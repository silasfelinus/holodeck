// The captain's bridge of Rainbow Bullet Hell Space Princess (docs/space-princess.md): the flight from its chair, its plan, and what is modelled.
import assert from 'node:assert/strict'
import test from 'node:test'
import { BREATH, Flight, LIVES, SHIELD_REST, aimOf, betterSave, keepSave, recallSave } from '../packages/space-princess/flight.ts'
import type { Event, Input } from '../packages/space-princess/flight.ts'
import { SAYS } from '../packages/space-princess/lines.ts'
import { BUTTONS, CREW, DESK, EYES, WINDOW_SIDE, archAt, buttonAt, crewPlace, deskHit, deskPoint, shellPoint, windowAt } from '../packages/space-princess/plan.ts'
import type { V3 } from '../packages/space-princess/plan.ts'
import { AtWork, readPilot } from '../packages/space-princess/pilots.ts'
import * as pieces from '../packages/space-princess/pieces.ts'
import { guided3dPoint, guided3dTangent } from '../packages/space-princess/rules/path.ts'
import * as shapes from '../packages/space-princess/shapes.ts'

const unit = (v: V3): V3 => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l] }, minus = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
/** A captain who points at whatever matters, `shaky` radians beside it, and shields when warned. */
function captain(flight: Flight, shaky = 0): Input {
  const s = flight.state, rank = (k: string) => s.phase !== 'boss' ? (k === 'picket' || k === 'collar' ? 1 : 0) : s.bossPhase === 3 ? (k === 'boss-collar' ? 1 : 0) : k === 'pod' && s.bossPhase === 2 ? 2 : k === 'boss' ? 1 : 0
  const [t] = s.targets.filter(t => t.alive && rank(t.kind)).sort((a, b) => rank(b.kind) - rank(a.kind) || a.z - b.z); if (!t) return { aim: [0, 0, 1], fire: false, charge: false, shield: false }
  const d = unit([t.x - s.ship.x, t.y - s.ship.y, t.z - s.ship.z]); return { aim: [d[0] + Math.sin(s.tick / 9) * shaky, d[1] + Math.cos(s.tick / 7) * shaky, d[2]], fire: true, charge: false, shield: flight.warned }
}
function flown(flight: Flight, seconds: number, input: (f: Flight) => Input, until: (f: Flight) => boolean = () => false) { const seen: Event[] = []; for (let t = 0; t < seconds && !until(flight); t += 1 / 60) { flight.step(1 / 60, input(flight)); seen.push(...flight.events.splice(0)) } return seen }
const HANDS_OFF: Input = { aim: [0, 0, 1], fire: false, charge: false, shield: false }

test('a captain who mostly hits flies from the chair to the rescue in about two minutes', () => {
  for (const shaky of [0, 0.05]) {
    const flight = new Flight(); flight.start(); const seen = flown(flight, 240, f => captain(f, shaky), f => f.stage !== 'flying'), kinds = seen.map(e => e.kind)
    assert.equal(flight.stage, 'freed'); assert.ok(flight.state.tick / 60 > 70 && flight.state.tick / 60 < 200, 'seconds ' + flight.state.tick / 60)
    assert.ok(flight.freed >= 20, 'free ' + flight.freed); assert.equal(flight.state.rescuedPod, true); assert.equal(flight.state.collarBroken, true); assert.ok(flight.state.lives >= 1)
    for (const kind of ['shot', 'struck', 'freed', 'warning', 'volley', 'boss', 'phase', 'checkpoint', 'won'] as const) assert.ok(kinds.includes(kind), kind)
    // Everybody on the bridge has had something to say.
    assert.deepEqual([...new Set(seen.flatMap(e => e.kind === 'say' ? [e.line.who] : []))].sort(), ['azure', 'lilt', 'maribel', 'solenne', 'vivi'])
  }
})

test('nobody is down at once for only looking round, and a try again begins at the last buoy with every heart', () => {
  const flight = new Flight(); flight.start(); flown(flight, 200, () => HANDS_OFF, f => f.state.lives < LIVES); const first = flight.state.tick; flown(flight, 200, () => HANDS_OFF, f => f.state.lives < LIVES - 1); assert.ok(flight.state.tick - first >= BREATH, 'a moment between one hit and the next')
  flown(flight, 200, () => HANDS_OFF, f => f.stage === 'downed'); assert.equal(flight.stage, 'downed'); assert.ok(flight.state.tick > 60 * 12, 'seconds ' + flight.state.tick / 60)
  const at = flight.state.pathTick; flight.retry(); assert.equal(flight.stage, 'flying'); assert.equal(flight.state.lives, LIVES); assert.ok(flight.state.pathTick <= at); assert.equal(flight.state.shots.length, 0)
})

test('a gentle flight is shot at less, and never flashes', () => {
  const coming = (calm: boolean) => { const flight = new Flight(calm); flight.start(); const ids = new Set<number>(); let flash = 0; for (let t = 0; t < 30; t += 1 / 60) { flight.step(1 / 60, HANDS_OFF); flight.state.lives = LIVES; flash = Math.max(flash, flight.state.hitFlash); for (const s of flight.state.shots) if (!s.fromPlayer) ids.add(s.id) } return { shots: ids.size, flash } }
  const plain = coming(false), calm = coming(true); assert.ok(calm.shots > 0 && calm.shots < plain.shots * 0.7, JSON.stringify([plain, calm])); assert.equal(calm.flash, 0)
})

test('the guns go where a hand points, wherever the ship is heading', () => {
  for (const tick of [0, 300, 700, 1200, 1799]) for (const way of [[0, 0, 1], [0.3, 0.1, 1], [-0.4, 0.2, 1]] as V3[]) {
    const aim = aimOf(unit(way), tick)!, t = guided3dTangent(tick), l = Math.hypot(t.x, t.z), r: V3 = [t.z / l, 0, -t.x / l], out = unit([t.x + r[0] * aim.aimX, t.y + aim.aimY, t.z + r[2] * aim.aimX]), want = unit(way)
    assert.ok(Math.hypot(...minus(out, want)) < 0.02, `${tick} ${way}: ${out} for ${want}`)
  }
  assert.equal(aimOf([0, 0, -1], 0), null, 'nothing is shot over the crew')
})

test('the shield takes a rest', () => {
  const flight = new Flight(); flight.start(); const shields = flown(flight, 6, () => ({ ...HANDS_OFF, shield: true })).filter(e => e.kind === 'shielded').length; assert.ok(shields >= 2 && shields <= Math.ceil(6 / SHIELD_REST), 'shields ' + shields)
})

test('the best of every flight is what is kept, where the game itself keeps it', () => {
  const kept = new Map<string, string>(), store = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v) } }, none = recallSave(store); assert.equal(none.cleared, false)
  const won = { ...none, cleared: true, rescuedPod: true, bestTick: 6000 }; keepSave(store, betterSave(none, won)); assert.deepEqual(recallSave(store), won); assert.equal(betterSave(won, { ...none, bestTick: 7000 }).bestTick, 6000); assert.equal(betterSave(won, none).cleared, true)
  kept.set([...kept.keys()][0]!, '{broken'); assert.equal(recallSave(store).cleared, false)
})

test('each button of the desk is where a seated captain points at it, and the sky is none of them', () => {
  for (const b of BUTTONS) { const az = ((b.x + b.w / 2) * 2 - 1) * DESK.screen, up = 0.06 + (1 - b.y - b.h / 2) * 0.88, at = deskPoint(az, up), hit = deskHit(EYES, unit(minus(at, EYES))); assert.ok(hit, b.id); assert.equal(buttonAt(hit), b.id) }
  assert.equal(deskHit(EYES, [0, 0, 1]), null); assert.equal(deskHit(EYES, unit([0, 0.3, 1])), null)
})

test('the window is huge, and the crew is seen past the chair, each at a desk of their own', () => {
  assert.ok(WINDOW_SIDE * 2 >= 150); const ahead = windowAt(0)!; assert.ok(ahead.high - ahead.low > 55); assert.equal(windowAt(WINDOW_SIDE + 1), null); assert.ok(windowAt(40)!.high > windowAt(0)!.high, 'it has ears')
  assert.ok(archAt(0)!.high > 25, 'the way out to the back stands open')
  for (const c of CREW) { const [x, , z] = crewPlace(c); assert.ok(Math.abs(Math.atan2(x, -z)) < Math.PI / 2, c.id + ' is behind the chair'); const far = Math.hypot(...minus(shellPoint(c.az, 0), [0, EYES[1], 0])); assert.ok(Math.hypot(x, z) + 0.6 < far, c.id + ' is inside the shell'); for (const o of CREW) if (o !== c) assert.ok(Math.hypot(...minus(crewPlace(o), [x, crewPlace(c)[1], z])) > 1.4, c.id + ' and ' + o.id) }
})

test('everything that is said fits on the desk, in plain words', () => { for (const [id, { text }] of Object.entries(SAYS)) { assert.ok(text.length <= 104, id + ' ' + text.length); assert.doesNotMatch(text, /[—–]/, id) } })

test('every model is whole, faces outward and costs what a Quest 2 can pay', () => {
  const made: Record<string, [shapes.Shape, number]> = { bridge: [shapes.bridgeShape(), 36000], hull: [shapes.hullShape(), 9000], tail: [shapes.tailShape(), 1300], arch: [shapes.archShape(), 4200], coral: [shapes.coralShape(1), 560], buoy: [shapes.buoyShape(), 400], palace: [shapes.palaceShape(), 800], picket: [shapes.picketShape(), 1200], collar: [shapes.collarShape(), 900], station: [shapes.stationShape(), 1400], pod: [shapes.podShape(), 1900], heart: [shapes.heartShape(), 140], burr: [shapes.burrShape(), 200], boss: [shapes.bossShape(), 7000], head: [shapes.headShape(), 3300], jaw: [shapes.jawShape(), 800], pupils: [shapes.pupilShape(shapes.PICKET_EYES, 0.14, 0.15), 700] }
  for (const [name, [s, most]] of Object.entries(made)) {
    const n = s.positions.length / 3; assert.ok(shapes.triangles(s) <= most, `${name}: ${shapes.triangles(s)} triangles`); assert.equal(s.normals.length, n * 3, name); assert.equal(s.colors.length, n * 4, name); assert.equal(s.uvs.length, n * 2, name)
    assert.ok([...s.positions, ...s.normals, ...s.uvs, ...s.colors].every(Number.isFinite), name); assert.ok(s.indices.every(i => i >= 0 && i < n), name)
    // Babylon's front is the side from which the corners go round clockwise.
    let wrong = 0; for (let i = 0; i < s.indices.length; i += 3) { const [a, b, c] = [0, 1, 2].map(k => s.indices[i + k]!), P = (v: number): V3 => [s.positions[v * 3]!, s.positions[v * 3 + 1]!, s.positions[v * 3 + 2]!], u = minus(P(b!), P(a!)), v = minus(P(c!), P(a!)), g: V3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], N = [0, 1, 2].map(k => s.normals[a! * 3 + k]! + s.normals[b! * 3 + k]! + s.normals[c! * 3 + k]!); if (g[0] * N[0]! + g[1] * N[1]! + g[2] * N[2]! > 1e-12) wrong++ } assert.equal(wrong, 0, name + ' has ' + wrong + ' triangles inside out')
  }
})

// ---- The finished pieces (tools/space-princess-set, kept with Kind Robots)
/** A .glb as the tool writes them: one triangle, in the game's own axes. */
type Book = { accessors: { count: number }[]; images: { mimeType: string }[]; meshes: { primitives: { attributes: Record<string, number> }[] }[]; extras?: unknown }
function written(change: (book: Book) => void = () => {}) {
  const blobs = [new Float32Array([1, 2, 3, 4, 5, 6, 7, 8, 10]), new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0]), new Float32Array([0, 0, 1, 0, 1, 1]), new Uint8Array([0, 51, 102, 255, 0, 0, 0, 0, 255, 255, 0, 0]), new Uint16Array([0, 1, 2]), new Uint8Array([1, 2, 3, 4, 5]), new Uint8Array([0, 0, 0, 0, 9, 8, 0, 0, 5, 0, 0, 0]), new Uint8Array([255, 0, 0, 0, 204, 51, 0, 0, 255, 0, 0, 0])].map(a => new Uint8Array(a.buffer)), views: { byteOffset: number; byteLength: number }[] = []; let at = 0
  for (const b of blobs) { at += -at & 3; views.push({ byteOffset: at, byteLength: b.length }); at += b.length } const blob = new Uint8Array(at + (-at & 3)); blobs.forEach((b, i) => blob.set(b, views[i]!.byteOffset))
  const book: Book & { bufferViews: unknown } = { bufferViews: views, accessors: [[5126, 3, 'VEC3', 0], [5126, 3, 'VEC3', 1], [5126, 3, 'VEC2', 2], [5121, 3, 'VEC4', 3], [5123, 3, 'SCALAR', 4], [5121, 3, 'VEC4', 6], [5121, 3, 'VEC4', 7]].map(([componentType, count, type, bufferView]) => ({ bufferView, componentType, count: count as number, type })), images: [{ bufferView: 5, mimeType: 'image/webp' }], meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2, COLOR_0: 3 }, indices: 4 }] }] } as Book & { bufferViews: unknown }; change(book)
  let text = new TextEncoder().encode(JSON.stringify(book)); text = new Uint8Array([...text, ...Array<number>(-text.length & 3).fill(32)]); const out = new Uint8Array(28 + text.length + blob.length), head = new DataView(out.buffer); [0x46546c67, 2, out.length, text.length, 0x4e4f534a].forEach((v, i) => head.setUint32(i * 4, v, true)); out.set(text, 20); head.setUint32(20 + text.length, blob.length, true); head.setUint32(24 + text.length, 0x004e4942, true); out.set(blob, 28 + text.length); return out.buffer
}
test('a finished piece is read as it was made, and anything else is turned away', () => {
  const p = pieces.readPiece(written())!; assert.deepEqual([...p.positions], [1, 2, 3, 4, 5, 6, 7, 8, 10], 'nothing is mirrored'); assert.deepEqual([...p.indices], [0, 1, 2]); assert.deepEqual([...p.ways.slice(0, 4)].map(v => Math.round(v * 10) / 10), [0, 0.2, 0.4, 1]); assert.deepEqual([...p.picture], [1, 2, 3, 4, 5])
  assert.equal(pieces.readPiece(new ArrayBuffer(8)), null); assert.equal(pieces.readPiece(written().slice(0, -4)), null, 'cut short'); assert.equal(pieces.readPiece(written(b => { b.images[0]!.mimeType = 'text/html' })), null); assert.equal(pieces.readPiece(written(b => { b.accessors[0]!.count = 1e9 })), null); assert.equal(pieces.readPiece(written(b => { b.accessors[1]!.count = 2 })), null)
})

/** Where a rigged pilot's bones are, in metres: her left, up, ahead. */
const STANDS = [[0, 0.92, -0.02], [0, 1.02, -0.02], [0, 1.12, -0.02], [0, 1.22, -0.02], [0, 1.27, -0.02], [0, 1.36, -0.02], [0.03, 1.23, -0.02], [0.15, 1.23, -0.04], [0.21, 1.02, -0.05], [0.28, 0.82, -0.01], [-0.03, 1.23, -0.02], [-0.15, 1.23, -0.04], [-0.21, 1.02, -0.05], [-0.28, 0.82, -0.01], [0.08, 0.83, -0.02], [0.11, 0.49, 0.01], [0.13, 0.14, -0.05], [0.16, 0.04, 0.05], [-0.08, 0.83, -0.02], [-0.11, 0.49, 0.01], [-0.13, 0.14, -0.05], [-0.16, 0.04, 0.05]]
const manned = (change: (book: Book) => void = () => {}) => written(b => { Object.assign(b.meshes[0]!.primitives[0]!.attributes, { JOINTS_0: 5, WEIGHTS_0: 6 }); b.extras = { bones: STANDS }; change(b) })
test('a pilot is read with the bones that hold each corner, and turned away without them', () => {
  const p = readPilot(manned())!; assert.deepEqual([...p.joints], [0, 0, 0, 0, 9, 8, 0, 0, 5, 0, 0, 0], 'a bone is a place in a list, not a share'); assert.deepEqual([...p.weights.slice(4, 6)].map(v => Math.round(v * 10) / 10), [0.8, 0.2]); assert.equal(p.rest.length, 22); assert.equal(p.rest.find(b => b.name === 'LeftHand')!.parent, 'LeftForeArm')
  assert.equal(readPilot(written()), null, 'a piece without bones'); assert.equal(readPilot(manned(b => { b.extras = { bones: STANDS.slice(1) } })), null)
})
test('each of the crew keeps her feet down, her hands on her own console, and one of them to talk with', () => {
  const { rest } = readPilot(manned())!; const put = (w: AtWork, bone: number, p: readonly number[]) => [0, 1, 2].map(k => { const o = bone * 12 + k * 4; return w.rows[o]! * -p[0]! + w.rows[o + 1]! * p[1]! + w.rows[o + 2]! * p[2]! + w.rows[o + 3]! }) as V3, hand = (w: AtWork, side: number) => put(w, side ? 13 : 9, STANDS[side ? 13 : 9]!)
  for (const c of CREW) {
    const w = new AtWork(c.id, rest), reach = { far: 0, near: 9 }; let moved = 0, was = hand(w, 0)
    for (let t = 0; t < 40; t += 1 / 36) {
      w.update(t, 1 / 36); assert.ok(w.rows.every(Number.isFinite)); const left = hand(w, 0), right = hand(w, 1); assert.ok(left[0] < -0.1 && right[0] > 0.1, c.id + ': her left is on the left of whoever stands behind her'); if (t < 1) { was = left; continue }
      for (const h of [left, right]) { assert.ok(h[1] > c.foot + 0.19 && h[1] < c.foot + 0.50, c.id + ' has a hand at ' + h[1]); reach.far = Math.max(reach.far, h[2]); reach.near = Math.min(reach.near, h[2]) } moved = Math.max(moved, Math.hypot(...minus(left, was)) * 36); was = left
      for (const foot of [17, 21]) assert.ok(Math.abs(put(w, foot, STANDS[foot]!)[1] - 0.04) < 0.03, c.id + ' has lifted a foot')
    }
    assert.ok(reach.near > 0.08 && reach.far < 0.50, c.id + ' ' + JSON.stringify(reach)); assert.ok(moved < 1.6, c.id + ' snatches: ' + moved)
    const before = [hand(w, 0)[1], hand(w, 1)[1]]; for (let t = 40; t < 43; t += 1 / 36) w.update(t, 1 / 36, true); const up = [hand(w, 0)[1] - before[0]!, hand(w, 1)[1] - before[1]!]; assert.ok(Math.max(...up) > 0.08 && Math.min(...up) < 0.08, c.id + ' talks with one hand: ' + up)
    for (let t = 43; t < 46; t += 1 / 36) w.update(t, 1 / 36, false, true); const won = hand(w, 0)[1] + hand(w, 1)[1]; for (let t = 46; t < 52; t += 1 / 36) w.update(t, 1 / 36, false, true, true); assert.ok(won > hand(w, 0)[1] + hand(w, 1)[1], c.id + ' cheers, but not for somebody who wants it calm')
  }
})
test('the way through the finished estuary is clear, and nothing stands in the foot of a road', () => {
  const path = (z: number) => guided3dPoint(z * 15), e = pieces.estuary(path); assert.ok(e.reef.length > 60 && e.kelp.length > 30 && e.buoys.length > 30)
  for (const kind of ['reef', 'kelp', 'buoys'] as const) for (const p of e[kind]) assert.ok(Math.abs(p.at[0] - path(p.at[2]).x) > 5.5, `${kind} at ${p.at}`)
  for (const a of e.arches) { assert.equal(a.at[0], path(a.at[2]).x); for (const p of e.reef) assert.ok(Math.abs(p.at[2] - a.at[2]) >= 7 || Math.abs(Math.abs(p.at[0] - a.at[0]) - 15.5) >= 5.5) }
  // What has its light painted on is hardly turned, or the light would come from elsewhere.
  for (const p of e.reef) assert.ok(Math.abs(p.turn) < 0.6); assert.ok(Math.max(...e.arches.map(p => Math.abs(p.turn))) < 0.3)
  for (const w of pieces.WING) assert.ok(Math.abs(w.at[0]) > 9 && w.at[2] > 12, w.name + ' keeps out of the line of fire')
})
