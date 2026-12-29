// The sisters' costumes (Conductor resonance-worlds t-015) on the measurements of both real
// models (test/fixtures/sister-bodies.json, taken by `measure`) and the bones of their rigs:
// the cloth goes through every dance, an evening at the booth, slow frames and a jump to
// another place. What it looks like in a headset still needs eyes.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { SEA_COSTUME } from '../packages/abyssal/costumes.ts'
import { FAERIE_COSTUME } from '../packages/faerie/costumes.ts'
import { NEON_COSTUME } from '../packages/neon/costumes.ts'
import { SUNSET_COSTUME } from '../packages/sunset/costumes.ts'
import { clothOf } from '../apps/client/src/sisterDye.ts'
import { DANCE_BONES, DESK, DanceRig, Residency, Troupe, atEase, height } from '../packages/choreography/index.ts'
import type { Held, Pose, Slug } from '../packages/choreography/index.ts'
import { add, scale, times, turned, undo } from '../packages/choreography/quat.ts'
import type { Quat, Vec } from '../packages/choreography/quat.ts'
import type { RestBone } from '../packages/choreography/rig.ts'
import { BULK, COSTUME_BUDGET, LIMBS, RIDES, Tube, drawPattern, heaviest, measure, spotOn, tailored } from '../packages/costumes/index.ts'
import type { Body, Garment, Spot, Vec3, Wall } from '../packages/costumes/index.ts'
import { COMPANION_DEFAULTS } from '../packages/scene-protocol/companion-appearance.ts'
import { SILENCE } from '../packages/resonance/index.ts'
import type { Resonance } from '../packages/resonance/index.ts'

const read = (name: string) => JSON.parse(readFileSync(new URL('./fixtures/' + name, import.meta.url), 'utf8'))
/** Every world's: a new costume comes here. */
const COSTUMES = { sea: SEA_COSTUME, glen: FAERIE_COSTUME, club: NEON_COSTUME, beach: SUNSET_COSTUME }
const BOTH: Slug[] = ['serendipity', 'sabrina'], WORN = Object.entries(COSTUMES).flatMap(([world, costume]) => BOTH.map(slug => ({ world, slug, outfit: costume[slug] }))), RIGS = read('sister-rigs.json') as Record<Slug, RestBone[]>
type Taken = { at: Record<string, Vec3>; belt: number; boots: number; crown: number; tubes: Record<string, { from: Vec3; to: Vec3; rows: number; sides: number; radii: number[] }> }
const BODIES = Object.fromEntries(Object.entries(read('sister-bodies.json') as Record<Slug, Taken>).map(([slug, b]) => {
  const { girth, ...limbs } = Object.fromEntries(Object.entries(b.tubes).map(([name, t]) => [name, new Tube(t.from, t.to, t.rows, t.sides, t.radii.map(r => r / 1000))]))
  return [slug, { at: b.at, belt: b.belt, boots: b.boots, limbs, girth, crown: () => b.crown } as unknown as Body]
})) as Record<Slug, Body>

const matrix = (q: Quat, at: Vec): number[] => [...turned(q, [1, 0, 0]), 0, ...turned(q, [0, 1, 0]), 0, ...turned(q, [0, 0, 1]), 0, ...at, 1]
/** Her bones as the client has them: from where each was in her file to where it is in the world. */
class Bones {
  private readonly rig: DanceRig; private readonly rest: { q: Quat; at: Vec }[]
  readonly size: number
  constructor(slug: Slug) { const bones = RIGS[slug]; this.rig = DanceRig.read(bones, 0.01)!; this.size = this.rig.size; this.rest = this.chain(DANCE_BONES.map(name => bones.find(b => b.name === name)!.rotation), scale(bones.find(b => b.name === 'Hips')!.position, 0.01)); this.slug = slug }
  private slug: Slug = 'serendipity'
  private chain(turns: readonly Quat[], hips: Vec) {
    const out: { q: Quat; at: Vec }[] = [], bones = RIGS[this.slug ?? 'serendipity']
    DANCE_BONES.forEach((name, i) => { const b = bones.find(b => b.name === name)!, above = out[DANCE_BONES.indexOf(b.parent as never)]; out.push(above ? { q: times(above.q, turns[i]!), at: add(above.at, turned(above.q, scale(b.position, 0.01))) } : { q: turns[i]!, at: hips }) })
    return out
  }
  at(pose: Pose, held: readonly Held[], x: number, y: number, z: number, yaw: number) {
    this.rig.solve(pose, held)
    const now = this.chain(this.rig.turns, [...this.rig.hips].map(v => v * 0.01) as Vec), turn: Quat = [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)]
    const moved = (name: string) => { const i = DANCE_BONES.indexOf(name as never), a = this.rest[i]!, b = now[i]!, q = times(b.q, undo(a.q)), at = add(b.at, scale(turned(q, a.at), -1)); return matrix(times(turn, q), add(turned(turn, at), [x, y, z])) }
    return { seats: RIDES.map(ride => ride.map(([bone, share]) => moved(bone).map(v => v * share)).reduce((a, b) => a.map((v, i) => v + b[i]!))), bulk: BULK.map(limb => moved(LIMBS[limb][0])) }
  }
}
type Worst = { deep: number; often: number; long: number; stretched: number; fast: number; frames: number }
type Step = { pose: Pose; held?: readonly Held[]; x?: number; y?: number; z?: number; yaw?: number; wall?: Wall | null }
/** Wears it through a list of frames and keeps the worst of what happened. */
function wearing(slug: Slug, garment: Garment, bones: Bones, fps: number, worst: Worst, { pose, held = [], x = 0, y = 0, z = 0, yaw = 0, wall = null }: Step) {
  const { seats, bulk } = bones.at(pose, held, x, y, z, yaw), { cloth } = garment, was = cloth.now.slice()
  cloth.update(1 / fps, seats, bulk, 1, y, wall)
  const deep = cloth.deepest(), long = cloth.stretch(1)
  assert.ok(cloth.now.every(Number.isFinite), slug + ' came apart')
  worst.frames++; worst.deep = Math.max(worst.deep, deep); if (deep > 0.01) worst.often++; worst.long = Math.max(worst.long, long); if (long > 1.5) worst.stretched++
  if (was.length) for (let i = 0; i < was.length; i += 3) worst.fast = Math.max(worst.fast, Math.hypot(cloth.now[i]! - was[i]!, cloth.now[i + 1]! - was[i + 1]!, cloth.now[i + 2]! - was[i + 2]!) * fps)
}
const start = (): Worst => ({ deep: 0, often: 0, long: 0, stretched: 0, fast: 0, frames: 0 })
const music = (beats: number, more: Partial<Resonance> = {}): Resonance => ({ ...SILENCE, active: 1, calm: 0, bpm: 124, beatSure: 0.9, beatPhase: beats % 1, beatCount: Math.floor(beats), intensity: 0.95, ...more })

/** Nothing in her, nothing torn, nothing flung about: what may pass for a moment, and how seldom. */
function sound(what: string, w: Worst) {
  const all = what + ': ' + JSON.stringify(w)
  assert.ok(w.frames > 500, all)
  assert.ok(w.deep < 0.035 && w.often / w.frames < 0.01, 'in her: ' + all)
  assert.ok(w.long < 2.6 && w.stretched / w.frames < 0.02, 'torn: ' + all)
  assert.ok(w.fast < 16, 'flung: ' + all)
}

for (const [fps, seed, seconds] of [[72, 1, 40], [90, 2, 30], [24, 3, 50]] as const) test(`cloth keeps out of her and in one piece through a wild song at ${fps} frames a second`, () => {
  const troupe = new Troupe(seed); troupe.settings.intensity = 1
  const worn = WORN.map(({ world, slug, outfit }) => ({ world, slug, garment: tailored(outfit, BODIES[slug]), bones: new Bones(slug), worst: start() }))
  for (let f = 0; f < seconds * fps; f++) {
    const t = f / fps
    troupe.update(music(t * 124 / 60, { events: f === 22 * fps || f === 34 * fps ? ['drop'] : f === 12 * fps ? ['section'] : [] }), true, 1000 / fps)
    if (t < 3) continue
    for (const { slug, garment, bones, worst } of worn) wearing(slug, garment, bones, fps, worst, { pose: troupe.pose(slug) })
  }
  for (const { world, slug, worst } of worn) sound(world + ' ' + slug, worst)
})

test('an evening at the booth: on the way up the ramp, behind the desk and down to dance', () => {
  const fps = 72, troupe = new Troupe(5), residency = new Residency(troupe, 5), wall: Wall = { x: 0, z: DESK.near - 0.005, nx: 0, nz: -1 }
  const worn = WORN.map(({ world, slug, outfit }) => ({ world, slug, garment: tailored(outfit, BODIES[slug]), bones: new Bones(slug), worst: start(), inDesk: 0 }))
  for (const { slug, bones } of worn) residency.residents[slug].leg = bones.size
  for (let f = 0; f < 60 * fps; f++) {
    const t = f / fps, now = music(t * 124 / 60, { active: t > 4 ? 1 : 0, calm: t > 4 ? 0 : 1, beatSure: t > 4 ? 0.9 : 0 })
    troupe.update(now, true, 1000 / fps); residency.book(BOTH); residency.update(now, { x: 0.5, z: 7, y: 1.65 }, 1 / fps)
    if (f === 25 * fps) residency.press('serendipity')
    for (const w of worn) {
      const r = residency.residents[w.slug], { x, z, yaw } = r.walker
      if (r.place === 'away') continue
      const behind = z < wall.z && Math.abs(x) < DESK.half + 0.2
      // In the booth her left is at the other side of the one she looks along: here everything is mirrored, and so is what she walks on.
      wearing(w.slug, w.garment, w.bones, fps, w.worst, { pose: r.pose, held: r.held, x: -x, y: height(x, z), z, yaw: -yaw, wall: behind ? wall : null })
      if (behind && r.working) for (let i = 2; i < w.garment.cloth.now.length; i += 3) w.inDesk = Math.max(w.inDesk, w.garment.cloth.now[i]! - DESK.near)
    }
  }
  for (const { world, slug, worst, inDesk } of worn) { sound(world + ' ' + slug, worst); assert.ok(inDesk < 0.05, `${world} ${slug}: ${inDesk.toFixed(3)} m into the desk`) }
})

test('a jump to another place, a long pause and a still pose leave it hanging as it was cut', () => {
  for (const { slug, outfit } of WORN) {
    const garment = tailored(outfit, BODIES[slug]), bones = new Bones(slug), { cloth } = garment, pose = atEase(), go = (seconds: number, x: number) => { const { seats, bulk } = bones.at(pose, [], x, 0, 0, 0); cloth.update(seconds, seats, bulk, 1, 0) }
    for (let f = 0; f < 200; f++) go(1 / 72, 0)
    go(1 / 72, 40); assert.ok(cloth.stretch(1) < 1.3, 'she was put down elsewhere, and it came along')
    go(30, 40.2); go(0, 40.2); go(NaN, 40.2)
    for (let f = 0; f < 300; f++) go(1 / 72, 40.2)
    const was = cloth.now.slice(); go(1 / 72, 40.2)
    assert.ok(cloth.now.every((v, i) => Math.abs(v - was[i]!) < 0.004), 'it all but rests')
    assert.ok(cloth.stretch(1) < 1.3 && cloth.deepest() < 0.01)
  }
})

test('each costume is one light mesh in her own colours', () => {
  for (const { slug, outfit } of WORN) {
    const garment = tailored(outfit, BODIES[slug]), { positions, normals, colors, own, indices } = garment.mesh, points = positions.length / 3
    assert.equal(outfit.suit, COMPANION_DEFAULTS[slug].outfit); assert.equal(outfit.trim, COMPANION_DEFAULTS[slug].gloves)
    assert.ok(indices.length / 3 <= COSTUME_BUDGET.triangles && garment.cloth.size <= COSTUME_BUDGET.points, `${slug}: ${indices.length / 3} triangles, ${garment.cloth.size} points`)
    assert.ok(points < 65536 && normals.length === points * 3 && colors.length === points * 4 && own.length === points * 3)
    assert.ok(indices.every(i => i >= 0 && i < points) && [...positions, ...normals, ...colors].every(Number.isFinite))
    for (let i = 0; i < points; i++) assert.equal(own[i * 3]! < 0, i < garment.moving, 'cloth first, then what rides on a bone')
    assert.ok(colors.every(v => v >= 0 && v <= 1.001))
    // What can be seen through is drawn after everything solid, or it would hide it.
    const clear = indices.findIndex((_, i) => i % 3 === 0 && [0, 1, 2].some(k => own[indices[i + k]! * 3 + 1]! < 1))
    assert.ok(clear > 0 && !indices.slice(clear).some((_, i) => i % 3 === 0 && [0, 1, 2].every(k => own[indices[clear + i + k]! * 3 + 1]! >= 1)))
    // Nothing of it hides her face.
    const [, eyes] = BODIES[slug].at.Head!
    for (let i = garment.moving; i < points; i++) { const [x, y, z] = [positions[i * 3]!, positions[i * 3 + 1]!, positions[i * 3 + 2]!]; assert.ok(!(Math.abs(x) < 0.1 && y > eyes && y < eyes + 0.2 && z > 0.04), `${slug}: something before her face`) }
  }
})

test('measurements: a limb is as thick as its skin, in every direction, and gaps are bridged', () => {
  const tube = new Tube([0, 1, 0], [0, 0, 0], 5, 12), skin: Vec3[] = []
  for (let r = 0; r <= 20; r++) for (let k = 0; k < 60; k++) { if (k > 10 && k < 16) continue; const a = k / 60 * Math.PI * 2; skin.push([Math.sin(a) * 0.2, r / 20, Math.cos(a) * 0.1]) }
  tube.wrap(skin)
  assert.ok(Math.abs(tube.radius(0.5, 0) - 0.1) < 0.02 && Math.abs(tube.radius(0.5, Math.PI) - 0.1) < 0.02, 'thin from front to back')
  assert.ok(tube.radius(0.5, Math.PI / 2) > 0.13 && tube.radius(0.5, -Math.PI / 2) > 0.18, 'wide from side to side')
  const [t, angle, out] = tube.find(tube.point(0.3, 1, 0.05)); assert.ok(Math.abs(t - 0.3) < 1e-6 && Math.abs(angle - 1) < 1e-6 && Math.abs(out - tube.radius(0.3, 1) - 0.05) < 1e-6)
  assert.ok(tube.point(0.5, Math.PI / 2)[0] > 0 && tube.point(0.5, 0)[2] > 0, 'her left, and ahead')
  assert.deepEqual(heaviest([0, 1, 2, 0, 2, 1, 0, 0], [0.2, 0.7, 0.1, 0, 0.6, 0.4, 0, 0], ['a', 'b', 'c']), ['b', 'c'])
  // A body slider that widens her hips widens what is cut for them.
  const at = BODIES.sabrina.at, round = (wide: number) => measure(at, [{ positions: Array.from({ length: 4000 }, (_, i) => { const a = Math.floor(i / 3) * 0.61, y = 0.5 + (Math.floor(i / 3) % 70) / 100; return [Math.sin(a) * wide, y, Math.cos(a) * wide * 0.7][i % 3]! }).slice(0, 3999), bones: Array.from({ length: 1333 }, () => 'Hips') }], [0, 1.8, 0, 0.1, 1.7, 0])
  assert.ok(round(0.3).girth.radius(0.6, 1.5) > round(0.2).girth.radius(0.6, 1.5) + 0.07)
  assert.equal(round(0.2).crown(0, 0), 1.8); assert.equal(round(0.2).crown(0.1, 0), 1.7); assert.equal(round(0.2).crown(0.5, 0.5), 1.8)
})

test('a pattern covers the cloth and only the cloth, and says what shines', () => {
  const side = 32, pixels = new Uint8Array(side * side * 4), cloth = { positions: [0.1, 0.9, 0.1, 0.3, 0.9, 0.1, 0.3, 0.5, 0.1, 0.1, 0.5, 0.1], uvs: [0.1, 0.1, 0.9, 0.1, 0.9, 0.9, 0.1, 0.9], indices: [0, 1, 2, 0, 2, 3] }
  for (let i = 0; i < side * side; i++) pixels.set(i % side < 16 ? [95, 53, 119, 255] : [59, 152, 152, 255], i * 4)
  let rests = 0; for (const _ of drawPattern(pixels, side, side, cloth, BODIES.serendipity, ({ p, leg, side }, ink) => { assert.ok(leg && side === 1 && p[1] <= 0.93); ink.r = 200; ink.g = 100; ink.b = 0; ink.glow = 128 }, clothOf('serendipity', 'suit'))) rests++
  const at = (x: number, y: number) => [...pixels.slice((y * side + x) * 4, (y * side + x) * 4 + 4)]
  const [r, g, b, glow] = at(8, 16); assert.ok(r! > g! && g! > b! && glow! > 100, String(at(8, 16)))
  assert.deepEqual(at(24, 16), [59, 152, 152, 0], 'trim stays as it was painted, and is dark'); assert.deepEqual(at(0, 0), [95, 53, 119, 0], 'and so does what no cloth is under')
  assert.ok(rests > 2, 'it stops for breath')
  // Every real pattern has an answer everywhere on her.
  for (const { slug, outfit } of WORN) { const ink = { r: 0, g: 0, b: 0, glow: 0 }, body = BODIES[slug], spot = {} as Spot; let shines = 0; for (let y = 0.15; y < 1.5; y += 0.0037) for (let a = 0; a < 6.3; a += 0.11) { outfit.pattern!(spotOn(body, [Math.sin(a) * 0.2, y, Math.cos(a) * 0.15], spot), ink); assert.ok([ink.r, ink.g, ink.b, ink.glow].every(v => v >= 0 && v <= 256), `${slug} at ${y}: ${JSON.stringify(ink)}`); if (ink.glow > 40) shines++ } assert.ok(shines > 20) }
})
