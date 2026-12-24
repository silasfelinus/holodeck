// The sisters at their booth (Conductor resonance-worlds t-014), on made-up music and the bones
// of both sisters' real rigs: hands on what they hold, feet that stay down, who is where, and the
// booth as the Abyssal Symphony dresses it. What it looks like in a headset still needs eyes.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { BOOTH, PILLARS, PIECES, POSTS, boothPoint, under } from '../packages/abyssal/plan.ts'
import { boothControls, boothStill } from '../packages/abyssal/booth.ts'
import { triangles } from '../packages/abyssal/shapes.ts'
import {
  AT_DESK, B, DANCE_BONES, DECKS, DESK, DESK_MOVES, DanceRig, FLOOR, GREETINGS, HAND, IDLES, MIXER, Residency, SIDE, SIDE_MOVES, STAGE, Troupe, WIND_UP, Walker, atEase, backstage, height, setControls, way,
} from '../packages/choreography/index.ts'
import type { DeskState, Slug, Visitor } from '../packages/choreography/index.ts'
import type { RestBone } from '../packages/choreography/rig.ts'
import { SILENCE, djsFor } from '../packages/resonance/index.ts'
import type { Resonance, ResonanceEvent } from '../packages/resonance/index.ts'

const RIGS = JSON.parse(readFileSync(new URL('./fixtures/sister-rigs.json', import.meta.url), 'utf8')) as Record<Slug, RestBone[]>
const BOTH: Slug[] = ['serendipity', 'sabrina'], FPS = 72
const ON_THE_FLOOR: Visitor = { x: 0, z: 4.6, y: 1.65 }, WATCHING: Visitor = { x: 0.5, z: 7.6, y: 1.65 }
type Song = { bpm?: number; from?: number; to?: number; events?: [number, ResonanceEvent][]; build?: (t: number) => number }

/** An evening, frame by frame; `each` sees both of them where they are in the booth. */
function evening(seconds: number, song: Song, visitor: (t: number) => Visitor | null, each: (t: number, r: Residency, places: Partial<Record<Slug, Record<string, number[]>>>) => void, { cast = BOTH, seed = 1 }: { cast?: readonly Slug[] | ((t: number) => readonly Slug[]); seed?: number } = {}) {
  const troupe = new Troupe(seed), residency = new Residency(troupe, seed), rigs = { serendipity: DanceRig.read(RIGS.serendipity, 0.01)!, sabrina: DanceRig.read(RIGS.sabrina, 0.01)! }
  const { bpm = 118, from = 0, to = Infinity, events = [], build = () => 0 } = song
  for (const slug of BOTH) residency.residents[slug].leg = rigs[slug].size
  let beats = 0
  for (let f = 0; f < seconds * FPS; f++) {
    const t = f / FPS, playing = t >= from && t < to
    if (playing) beats += bpm / 60 / FPS
    const sound: Resonance = { ...SILENCE, active: playing ? 1 : 0, calm: playing ? 0 : 1, bpm: playing ? bpm : null, beatSure: playing ? 0.8 : 0, beatPhase: beats % 1, beatCount: Math.floor(beats), intensity: 0.6, build: playing ? build(t) : 0,
      events: events.filter(([when]) => when > t - 1 / FPS && when <= t).map(([, name]) => name) }
    troupe.update(sound, true, 1000 / FPS)
    residency.book(typeof cast === 'function' ? cast(t) : cast)
    residency.update(sound, visitor(t), 1 / FPS)
    const places: Partial<Record<Slug, Record<string, number[]>>> = {}
    for (const slug of BOTH) {
      const r = residency.residents[slug]
      if (r.place === 'away') continue
      rigs[slug].solve(r.pose, r.held)
      const { x, z, yaw } = r.walker, sin = Math.sin(yaw), cos = Math.cos(yaw), low = height(x, z)
      // Her left is a rig's +x; in the booth it is on the other side of the one she looks along.
      places[slug] = Object.fromEntries((['Hips', 'Head', 'LeftHand', 'RightHand', 'LeftToeBase', 'RightToeBase'] as const).map(bone => { const [a, b, c] = rigs[slug].places[DANCE_BONES.indexOf(bone)]!; return [bone, [x - a * cos + c * sin, low + b, z + a * sin + c * cos]] }))
    }
    each(t, residency, places)
  }
  return residency
}
const apart = (a: readonly number[], b: readonly number[]) => Math.hypot(...a.map((v, i) => v - b[i]!))

test('hands stay on what they hold, whatever the rest of her does, and nothing goes into the desk', () => {
  let held = 0, on = 0, frames = 0
  for (const seed of [1, 2, 3]) evening(90, { bpm: [96, 124, 140][seed - 1]!, from: 6 }, () => WATCHING, (t, residency, places) => {
    for (const slug of BOTH) {
      const r = residency.residents[slug], at = places[slug]
      if (!at || !r.working || r.walker.moving) continue
      if (t > 15) { frames++; if (r.held.some(h => h.much > 0.9)) on++ }
      r.held.forEach((hold, side) => {
        if (hold.much < 0.98) return
        held++
        const hand = r.hands.on[side]!, wrist = [hand.at[0] - hand.along[0] * HAND, STAGE.high + hand.at[1] - hand.along[1] * HAND, hand.at[2] - hand.along[2] * HAND]
        assert.ok(apart(at[side ? 'RightHand' : 'LeftHand']!, wrist) < 0.06, `${slug} at ${t.toFixed(2)}, ${r.doing}: hand ${side} is ${apart(at[side ? 'RightHand' : 'LeftHand']!, wrist).toFixed(3)} m off`)
        assert.ok(Math.abs(hand.at[0]) < DESK.half && hand.at[2] > DESK.near - 0.02 && hand.at[2] < DESK.far, `${slug} ${r.doing}: beside the desk`)
      })
      for (const bone of ['LeftHand', 'RightHand']) { const [x, y, z] = at[bone]!; if (Math.abs(x!) < DESK.half && z! > DESK.near && z! < DESK.far) assert.ok(y! > STAGE.high + DESK.top, `${slug} ${r.doing}: hand in the desk at ${t.toFixed(2)}`) }
    }
  }, { seed })
  assert.ok(held > 5000); assert.ok(on / frames > 0.45, `hands on the desk ${(100 * on / frames).toFixed(0)}% of the time`)
})

test('every move at the desk is made for both sides, and begins where the last can leave off', () => {
  const ids = [...DESK_MOVES, ...SIDE_MOVES, ...IDLES, WIND_UP].map(m => m.id)
  assert.equal(new Set(ids).size, new Set([...DESK_MOVES, ...SIDE_MOVES, ...IDLES, WIND_UP]).size)
  for (const slug of BOTH) for (const list of [DESK_MOVES, SIDE_MOVES, IDLES]) assert.ok(list.some(m => m.likes[slug] >= 0.8))
  for (const { from, to, id } of DESK_MOVES) assert.ok(from < to, id)
  assert.deepEqual(Object.keys(GREETINGS), ['hello', 'cheer', 'bye'])
})

test('nobody jumps, on the way or at work, and feet that are down stay down', () => {
  const fastest: Record<string, number> = {}; let down = 0, slid = 0, closest = Infinity
  for (const seed of [4, 5]) {
    const last: Partial<Record<Slug, Record<string, number[]>>> = {}
    evening(130, { bpm: [88, 128][seed - 4]!, from: 10, to: 118, events: [[38, 'section'], [70, 'drop'], [70.1, 'section'], [100, 'section']], build: t => t > 60 && t < 70 ? (t - 60) / 10 : 0 },
      t => t > 50 && t < 80 ? { ...ON_THE_FLOOR, x: Math.sin(t / 3) } : WATCHING, (t, residency, places) => {
        for (const slug of BOTH) {
          const now = places[slug], was = last[slug], r = residency.residents[slug]
          if (now && was && r.much === 1) for (const bone in now) { const speed = apart(now[bone]!, was[bone]!) * FPS; if (speed > (fastest[bone] ?? 0)) fastest[bone] = speed }
          if (now && was && r.walker.moving === 1) for (const bone of ['LeftToeBase', 'RightToeBase']) { const [x, y, z] = now[bone]!; if (y! - height(r.walker.x, r.walker.z) > 0.045) continue; down++; if (Math.hypot(x! - was[bone]![0]!, z! - was[bone]![2]!) * FPS > 0.4) slid++ }
          last[slug] = now
        }
        if (places.serendipity && places.sabrina) closest = Math.min(closest, Math.hypot(places.serendipity.Hips![0]! - places.sabrina.Hips![0]!, places.serendipity.Hips![2]! - places.sabrina.Hips![2]!))
      }, { seed })
  }
  for (const [bone, speed] of Object.entries(fastest)) assert.ok(speed < (bone.endsWith('Hand') ? 14 : bone.endsWith('ToeBase') ? 10 : 3.4), `${bone}: ${speed.toFixed(1)} m/s`)
  assert.ok(down > 500 && slid / down < 0.1, `sliding ${(100 * slid / down).toFixed(1)}% of the way`)
  assert.ok(closest > 0.6, `${closest.toFixed(2)} m apart`)
})

test('each comes in her own way, says hello once, and they are put away when nobody is near', () => {
  const said: string[] = [], came: Partial<Record<Slug, number>> = {}
  evening(40, { from: 30 }, t => t < 1 ? { x: 0, z: 30, y: 1.65 } : t < 34 ? WATCHING : { x: 0, z: 60, y: 1.65 }, (t, residency) => {
    for (const slug of BOTH) {
      const r = residency.residents[slug]
      if (t < 1) assert.equal(r.place, 'away', 'out of sight until somebody is near')
      if (r.working) came[slug] ??= t
      const now = r.doing; if (now && ['big-wave', 'slow-hello'].includes(now) && said.at(-1) !== slug + now && !said.includes(slug + now + Math.floor(t / 6))) said.push(slug + now + Math.floor(t / 6))
      if (t > 35) assert.equal(r.place, 'away')
    }
  })
  assert.ok(came.serendipity! < 9 && came.sabrina! > came.serendipity! + 1 && came.sabrina! < 14, JSON.stringify(came))
  assert.ok(said.some(s => s.startsWith('serendipity')) && said.some(s => s.startsWith('sabrina')))
})

test('together, then one plays to the other’s dancing: the desk is never left, and everybody comes back', () => {
  for (const seed of [6, 7, 8]) {
    const on: Record<string, number> = {}, turns: string[] = []
    evening(240, { bpm: 122, from: 12, to: 215, events: [[80, 'section'], [140, 'section']] }, () => WATCHING, (t, residency) => {
      const { serendipity, sabrina } = residency.residents, where = serendipity.place + ' ' + sabrina.place
      if (t > 16 && t < 212) { on[where] = (on[where] ?? 0) + 1; assert.notEqual(where, 'floor floor', 'somebody plays'); assert.ok(residency.lead || serendipity.walker.moving || sabrina.walker.moving) }
      if (residency.lead && turns.at(-1) !== residency.lead) turns.push(residency.lead)
      if (t > 236) assert.equal(where, 'desk desk', 'with the music gone they are back at the desk')
    }, { seed })
    const all = Object.values(on).reduce((a, b) => a + b, 0)
    assert.ok(on['desk desk']! / all > 0.3 && on['desk desk']! / all < 0.85, JSON.stringify(on))
    assert.ok(new Set(turns).size === 2 && turns.length > 4, 'they take the set in turns')
  }
})

test('Serendipity alone has the desk to herself, both decks of it, and gets to dance as well', () => {
  assert.deepEqual(djsFor({ djs: 'both' }, false), ['serendipity']); assert.deepEqual(djsFor({ djs: 'sabrina' }, false), ['serendipity']); assert.deepEqual(djsFor({ djs: 'none' }, true), [])
  const xs = new Set<number>(); let floor = 0
  evening(260, { bpm: 126, from: 8 }, () => WATCHING, (t, residency) => {
    const { serendipity, sabrina } = residency.residents
    assert.equal(sabrina.place, 'away')
    if (serendipity.working && !serendipity.walker.moving) xs.add(Math.round(serendipity.walker.x * 100) / 100)
    if (serendipity.place === 'floor') floor++
  }, { cast: ['serendipity'], seed: 3 })
  assert.deepEqual([...xs].sort(), [-AT_DESK.alone, AT_DESK.alone].sort()); assert.ok(floor > 10 * FPS)
  // Whoever is no longer asked for walks off; nobody vanishes.
  let left = 0
  const end = evening(30, {}, () => WATCHING, (t, residency) => { if (residency.residents.sabrina.leaving) left++ }, { cast: t => t < 14 ? BOTH : t < 26 ? ['serendipity'] : [] })
  assert.ok(left > 2 * FPS); assert.equal(end.residents.sabrina.place, 'away')
})

test('pressed, she comes down to dance with you and goes back when pressed again; alone on the floor, nobody stays alone', () => {
  let asked = false, back = false, near = Infinity, facing = 0
  evening(60, { from: 5 }, t => t > 14 ? ON_THE_FLOOR : WATCHING, (t, residency) => {
    const r = residency.residents.serendipity
    if (t > 15 && !asked) { asked = true; assert.equal(residency.press('serendipity'), 'floor') }
    if (t > 30 && t < 40) { assert.equal(r.place, 'floor'); near = Math.min(near, Math.hypot(r.walker.x - ON_THE_FLOOR.x, r.walker.z - ON_THE_FLOOR.z)); facing = Math.max(facing, Math.abs(Math.atan2(ON_THE_FLOOR.x - r.walker.x, ON_THE_FLOOR.z - r.walker.z) - r.walker.yaw)) }
    if (t > 40 && !back) { back = true; assert.equal(residency.press('serendipity'), 'desk') }
    if (t > 54) assert.equal(r.place, 'desk')
  })
  assert.ok(near > 0.9 && near < 2.4, `${near.toFixed(2)} m away`); assert.ok(facing < 0.7)
  let with_ = 0
  evening(45, { from: 5 }, t => t > 16 ? ON_THE_FLOOR : WATCHING, (t, residency) => { if (t > 24 && BOTH.some(s => residency.residents[s].place === 'floor')) with_++ })
  assert.ok(with_ > 15 * FPS)
})

test('somebody who dances is cheered, and somebody who walks past is not', () => {
  const cheers = (visitor: (t: number) => Visitor) => { let n = 0; evening(40, { bpm: 120, from: 5 }, visitor, (_, r) => { if (BOTH.some(s => ['yes-you', 'very-good'].includes(r.residents[s].doing ?? ''))) n++ }); return n }
  assert.ok(cheers(t => ({ x: 0.12 * Math.sin(t * 6), z: 4.6, y: 1.62 + 0.06 * Math.sin(t * 12) })) > 0)
  assert.equal(cheers(t => ({ x: -2 + (t % 40) / 10, z: 4.6, y: 1.65 })), 0)
})

test('the desk does what the hands do', () => {
  const channels = new Set<string>(); let turned = 0, before = 0, still = 0
  evening(80, { bpm: 128, from: 14 }, () => WATCHING, (t, { desk }) => {
    for (const v of [...desk.channels, ...desk.knobs, desk.cross]) assert.ok(v >= 0 && v <= 1)
    if (t > 16) { channels.add(desk.channels.map(v => v.toFixed(1)).join()); if (desk.platters[0] !== before) turned++ } else if (t > 13 && t < 14 && desk.platters[0] === before) still++
    before = desk.platters[0]
  })
  assert.ok(channels.size > 6 && turned > 60 * FPS * 0.9)
  const { shape, parts } = boothControls(), out = { positions: Float32Array.from(shape.positions), normals: Float32Array.from(shape.normals) }
  const centre = (part: (typeof parts)[number], list: ArrayLike<number>) => [0, 1, 2].map(axis => { let sum = 0; for (let i = part.from; i < part.to; i++) sum += list[i * 3 + axis]!; return sum / (part.to - part.from) })
  const desk: DeskState = { platters: [Math.PI, 0], channels: [1, 0], knobs: [1, 0.5], cross: 1 }
  setControls(parts, desk, shape, out)
  assert.deepEqual(parts.map(p => p.does + p.side), ['platter0', 'channel0', 'knob0', 'platter1', 'channel1', 'knob1', 'cross0'])
  assert.ok(Math.abs(centre(parts[1]!, out.positions)[2]! - MIXER.channel.to) < 0.01 && Math.abs(centre(parts[4]!, out.positions)[2]! - MIXER.channel.from) < 0.01)
  assert.ok(Math.abs(centre(parts[6]!, out.positions)[0]! - MIXER.cross.reach) < 0.01)
  for (let i = parts[0]!.from; i < parts[0]!.to; i++) assert.ok(Math.abs(Math.hypot(out.positions[i * 3]! + DECKS.x, out.positions[i * 3 + 2]! - DECKS.z) - Math.hypot(shape.positions[i * 3]! + DECKS.x, shape.positions[i * 3 + 2]! - DECKS.z)) < 1e-5)
})

test('walking: there by the corners, facing the right way, and still at the end', () => {
  const walker = new Walker('sabrina'), pose = atEase()
  walker.place({ x: AT_DESK.shared * SIDE.sabrina, z: 0, yaw: 0 }); walker.go(way('sabrina', 'desk', 'floor'), { x: -0.8, z: 3.8, yaw: 0.3 })
  let t = 0, high = 0
  for (; t < 20 && !(walker.arrived && !walker.moving); t += 1 / 60) { walker.update(1 / 60, 0.5); atEase(pose); walker.draw(pose, 0.94); high = Math.max(high, height(walker.x, walker.z)); assert.ok(walker.speed < 1.5); if (Math.abs(walker.x) < STAGE.half + 0.1 && t < 4) assert.ok(walker.z < STAGE.front, 'by the ramp, not off the edge') }
  assert.ok(t > 3 && t < 12, `${t.toFixed(1)} s`); assert.ok(Math.hypot(walker.x + 0.8, walker.z - 3.8) < 0.03 && Math.abs(walker.yaw - 0.3) < 0.05); assert.equal(high, STAGE.high)
  assert.equal(pose[B.turn], 0)
})

test('the sanctuary’s booth: whole, clear of everything that stands there, and lit by the notes', () => {
  const still = boothStill(), { shape } = boothControls()
  for (const [name, s] of [['booth', still], ['controls', shape]] as const) { for (const list of [s.positions, s.normals, s.colors, s.own]) assert.ok(list.every(Number.isFinite), name); assert.ok(s.indices.every(i => i < s.positions.length / 3), name) }
  assert.ok(triangles(still) < 7000 && triangles(shape) < 2200, `${triangles(still)} and ${triangles(shape)} triangles`)
  assert.equal(new Set(still.own.filter((_, i) => i % 2 === 0).filter(n => n >= 0)).size, 12, 'every note has its lights')
  const posts = POSTS.filter(p => !PILLARS.some(q => q.at[0] === p.at[0] && q.at[2] === p.at[1]) && Math.hypot(p.at[0] - BOOTH.at[0], p.at[1] - BOOTH.at[2]) < 2)
  assert.equal(posts.length, 3, 'nobody swims through the desk')
  const clear = (x: number, z: number, room: number, what: string) => { const [a, , b] = boothPoint([x, 0, z]); for (const p of [...PILLARS, ...PIECES]) assert.ok(Math.hypot(p.at[0] - a, p.at[2] - b) > room + ('radius' in p ? p.radius : 0.95), `${what}: ${'id' in p ? p.id : 'pillar ' + p.note}`); assert.ok(Math.abs(under(a, b, 0.1)) < 0.12, what + ' is level') }
  clear(FLOOR.at[0], FLOOR.at[1], FLOOR.radius - 0.4, 'the dance floor')
  for (const slug of BOTH) { const from = backstage(slug), points = [[from.x, from.z] as const, ...way(slug, 'backstage', 'desk'), ...way(slug, 'desk', 'floor')]; for (let i = 1; i < points.length; i++) for (let t = 0; t <= 1; t += 0.1) clear(points[i - 1]![0] + (points[i]![0] - points[i - 1]![0]) * t, points[i - 1]![1] + (points[i]![1] - points[i - 1]![1]) * t, 0.35, slug + ' on her way') }
})
