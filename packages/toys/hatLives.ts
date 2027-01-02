// What each thing out of the top hat does by itself (Conductor holodeck/t-245). One trick
// each, and none of them needs explaining: they hop, float, chatter, rain, applaud, knock
// back. A few know about one another. Pure numbers: what happens is said as a word, and
// toySurprises.ts turns words into sparks and sounds.
import { SURPRISES } from './hatSurprises.ts'
import type { Deed, SurpriseId } from './hatSurprises.ts'
import { LOOSE, fall } from './hold.ts'
import type { Body } from './hold.ts'
import { add, dot, long, reflect, sub, unit } from './world.ts'
import type { Vec3, World } from './world.ts'

export type Gift = {
  readonly id: SurpriseId
  readonly key: number
  age: number
  /** What it is up to, and for how long already. */
  mode: string; t: number
  /** A count of its own: balls, silks, winds of a key. */
  n: number
  /** A measure of its own, mostly 0 to 1: how open, how big, how wide a mouth is. */
  k: number
  /** Until it does the next thing. */
  cool: number
  /** Which way it looks, and how it leans. */
  yaw: number; pitch: number; roll: number
  /** A head's own turn, on top of `yaw`. */
  look: number
  /** Off the floor in a hop, for the picture of it only. */
  lift: number; squash: number
  /** A place it thinks of: a collar, a wall's way, the start of a row. */
  to: Vec3 | null
  /** A chain's knots, and where they were. */
  line: Vec3[]; was: Vec3[]
  /** In somebody's mouth. */
  hid: boolean
  /** Somebody has these now: another surprise's key, or a friend's number below 0. */
  given: number | null
  /** What is being eaten, carried or chased, by key. */
  prey: number | null
  seed: number
}
export type Hand = { at: Vec3; speed: number; empty: boolean }
/** Anything lying or flying about. Without a `gift` it is another toy. */
export type Thing = { body: Body; gift: Gift | null }
export type Say = 'thud' | 'hop' | 'hearts' | 'chime' | 'full' | 'sneeze' | 'silk' | 'silk-end' | 'pfft' | 'ripple' | 'quack' | 'squawk' | 'scream' | 'bawk' | 'clack' | 'chomp' | 'wind' | 'drop' | 'thunder' | 'woof' | 'howl' | 'paw' | 'tug' | 'pant' |
  'scuttle' | 'eek' | 'peep' | 'nothing' | 'clap' | 'slow-clap' | 'cheer' | 'five' | 'flick' | 'thunk' | 'tada' | 'song' | 'spout' | 'catch' | 'fumble' | 'gulp' | 'pop' | 'trail' | 'twinkle' | 'wish' | 'burst' | 'snow' | 'pat' | 'fwip' | 'bump' | 'munch' | 'burp' | 'blink' | 'hoo' | 'knock' | 'answer' | 'beep' | 'step' | 'proud' | 'patter'
export type Sense = {
  dt: number; now: number; world: World
  eyes: Vec3; way: Vec3; floor: number
  hands: readonly Hand[]
  things: readonly Thing[]
  /** Surprises in hands, with where. */
  held: readonly { gift: Gift; at: Vec3 }[]
  /** Where a hat is open, and which way is out of it. */
  hats: readonly { at: Vec3; up: Vec3 }[]
  /** Other people and familiars. */
  friends: readonly { at: Vec3; reach: number }[]
  /** Something was caught, or dropped that was being juggled, this frame. */
  caught: boolean; missed: boolean
  chance(): number
  say(what: Say, at: Vec3, k?: number): void
  did(deed: Deed): void
  wish(): void
}

const TAU = Math.PI * 2
let made = 1
export function gift(id: SurpriseId, chance: () => number = Math.random): Gift {
  const one: Gift = { id, key: made++, age: 0, mode: 'new', t: 0, n: 0, k: 0, cool: 0.8 + chance(), yaw: chance() * TAU, pitch: 0, roll: 0, look: 0, lift: 0, squash: 0, to: null, line: [], was: [], hid: false, given: null, prey: null, seed: chance() }
  if (id === 'moon') one.n = 5
  if (id === 'teeth') one.n = 6
  if (id === 'bear') one.n = 3
  if (id === 'silks') one.n = 2
  if (id === 'card') one.n = Math.floor(chance() * 4)
  if (id === 'snowball') one.k = 1
  return one
}
/** The size it has just now, half as tall as it is. */
export const radiusOf = ({ id, k }: Pick<Gift, 'id' | 'k'>) => SURPRISES[id].radius * (id === 'snowball' ? k : 1)

// ----- ways to get about -----
const turnTo = (from: number, to: number, most: number) => { const off = Math.atan2(Math.sin(to - from), Math.cos(to - from)); return from + Math.max(-most, Math.min(most, off)) }
const flat = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[2] - b[2])
const yawOf = (from: Vec3, to: Vec3) => Math.atan2(to[0] - from[0], to[2] - from[2])
const now = (one: Gift, mode: string) => { one.mode = mode; one.t = 0 }
const shoo = (body: Body, v: Vec3) => { body.v = v; body.rest = 0; body.spin = Math.min(2, long(v) * 0.35) }
/** What lies under here, or this floor where nobody knows. */
const ground = ({ world, floor }: Sense, x: number, z: number, y: number) => { const g = world.under(x, z, y); return Number.isFinite(g) ? g : floor }
/** Through the air without any weight, off whatever is in the way. */
function drift(body: Body, { dt, world }: Sense, radius: number, drag: number) {
  const stay = Math.exp(-drag * dt); body.v = [body.v[0] * stay, body.v[1] * stay, body.v[2] * stay]
  const to = add(body.at, body.v, dt), wall = world.trace(body.at, to, radius)
  if (wall) { body.at = add(wall.point, wall.normal, 0.003); body.v = reflect(body.v, wall.normal, 0.35) } else body.at = to
  body.rest = long(body.v) < 0.015 ? 1 : 0
}
/** Gently toward a place, never faster than `most`. */
function seek(body: Body, to: Vec3, { dt }: Sense, pull: number, most: number) {
  const d = sub(to, body.at), far = long(d), want = Math.min(most, far * pull), k = Math.min(1, dt * 2.4)
  for (let i = 0; i < 3; i++) body.v[i] = body.v[i]! + ((far > 1e-4 ? d[i]! / far * want : 0) - body.v[i]!) * k
}
/** On its own feet that way, round what it can go round. False when it is stuck. */
function walk(one: Gift, body: Body, sense: Sense, yaw: number, speed: number, radius: number): boolean {
  const { dt, world } = sense, step = speed * dt
  for (const off of [0, 0.7, -0.7, 1.5, -1.5]) {
    const a = yaw + off, x = Math.sin(a), z = Math.cos(a), eye: Vec3 = [body.at[0], body.at[1] + 0.05, body.at[2]]
    if (world.trace(eye, [eye[0] + x * (radius + 0.12), eye[1], eye[2] + z * (radius + 0.12)], radius * 0.7)) continue
    one.yaw = turnTo(one.yaw, a, dt * 9)
    body.at = [body.at[0] + x * step, body.at[1], body.at[2] + z * step]
    stand(body, sense, radius)
    return true
  }
  return false
}
function stand(body: Body, sense: Sense, radius: number) {
  const g = ground(sense, body.at[0], body.at[2], body.at[1] + 0.25) + radius
  body.at[1] = g > body.at[1] ? g : Math.max(g, body.at[1] - 5 * sense.dt)
  body.v = [0, 0, 0]; body.rest = 1
}
/** Round things that go on rolling. Says how hard it hit, and how far it rolled. */
function bowl(body: Body, { dt, world }: Sense, radius: number, weight: number, springs: number, rub: number, drag = 0) {
  if (body.rest >= 1) return { hit: 0, rolled: 0, up: 0 }
  const stay = Math.exp(-drag * dt); body.v = [body.v[0] * stay, (body.v[1] - weight * dt) * stay, body.v[2] * stay]
  let left = Math.min(0.05, dt), hit = 0, up = 0, down = false
  const from: Vec3 = [...body.at]
  for (let part = 0; part < 3 && left > 1e-5; part++) {
    const to = add(body.at, body.v, left), wall = world.trace(body.at, to, radius)
    if (!wall) { body.at = to; break }
    body.at = add(wall.point, wall.normal, 0.002); left *= 1 - wall.at
    const into = -dot(body.v, wall.normal)
    if (into > hit) { hit = into; up = wall.normal[1] }
    body.v = reflect(body.v, wall.normal, into > 0.5 ? springs : 0)
    if (wall.normal[1] > 0.6) { down = true; const k = Math.max(0, 1 - rub * dt); body.v[0] *= k; body.v[2] *= k }
  }
  if (down && long(body.v) < 0.08) { body.v = [0, 0, 0]; body.rest = 1; body.spin = 0 }
  return { hit, rolled: down ? flat(from, body.at) : 0, up }
}
/** Falls like any toy. */
function lie(one: Gift, body: Body, sense: Sense, radius: number) {
  const fast = -body.v[1]
  if (!fall(body, sense.dt, sense.world, radius)) return 0
  one.squash = Math.max(one.squash, body.squash); return Math.max(0.3, Math.min(1, fast / 6))
}
const moonUp = (sense: Sense, at: Vec3, reach = 1.5) => [...sense.things.flatMap(({ gift, body }) => gift ? [{ gift, at: body.at }] : []), ...sense.held].find(({ gift, at: moon }) => gift.id === 'moon' && !gift.hid && long(sub(moon, at)) < reach)?.gift

/** A chain of this many links: what is pinned stays, the rest hangs and lies. */
function chain(one: Gift, { dt, world, floor }: Sense, link: number, pins: readonly (readonly [number, Vec3])[]) {
  const { line, was } = one, h = Math.min(0.03, dt)
  let low = floor
  for (let i = 0; i < line.length; i++) {
    const p = line[i]!, q = was[i]!, v: Vec3 = [(p[0] - q[0]) * 0.985, (p[1] - q[1]) * 0.985, (p[2] - q[2]) * 0.985]
    was[i] = [...p]
    if (i % 4 === 0) { const g = world.under(p[0], p[2], p[1] + 0.1); low = Number.isFinite(g) ? g : floor }
    line[i] = [p[0] + v[0], p[1] + v[1] - 9 * h * h, p[2] + v[2]]
    if (line[i]![1] < low + 0.014) line[i] = [p[0] + v[0] * 0.25, low + 0.014, p[2] + v[2] * 0.25]
  }
  for (let round = 0; round < 5; round++) {
    for (const [i, at] of pins) if (line[i]) line[i] = [...at]
    for (let i = 0; i < line.length - 1; i++) {
      const a = line[i]!, b = line[i + 1]!, d = sub(b, a), far = long(d) || 1e-6, off = (far - link) / far / 2
      for (let j = 0; j < 3; j++) { a[j] = a[j]! + d[j]! * off; b[j] = b[j]! - d[j]! * off }
    }
  }
  for (const [i, at] of pins) if (line[i]) line[i] = [...at]
}
export const SILK = { link: 0.15, first: 5, most: 18, enough: 24 }
function silks(one: Gift, want: number, at: Vec3) { while (one.line.length < want + 1) { const end = one.line.at(-1) ?? at; one.line.push([...end]); one.was.push([...end]) } while (one.line.length > want + 1) { one.line.pop(); one.was.pop() } }

/** Where ball `i` of a cascade is, in the juggler's own metres: across, and up from the hands. */
export function cascade(many: number, i: number, time: number): { x: number; y: number } {
  const beat = 0.27, round = many * beat * 2, t = ((time + i * beat * 2) % round + round) % round
  // Each ball is thrown from one hand and caught in the other; then the other way round.
  const half = round / 2, side = t < half ? 1 : -1, u = (t % half) / half, hold = 0.3 / Math.max(1, many / 3), air = Math.max(0, (u - hold) / (1 - hold)), top = 0.055 * many
  if (u < hold) { const k = u / hold; return { x: side * (0.115 - 0.04 * Math.sin(k * Math.PI / 2)), y: -0.018 * Math.sin(k * Math.PI) } }
  return { x: side * (0.075 - 0.19 * air), y: 4 * top * air * (1 - air) }
}
export const LEAD = { length: 1.25, high: 0.25, nodes: 6 }
/** What a small tidy robot would put in a row: whatever does not mind. */
const tidy = ({ gift, body }: Thing) => !!gift && body.rest >= 1 && !gift.hid && gift.given === null && (gift.id === 'flowers' || gift.id === 'chicken' || gift.id === 'chest' || gift.id === 'snowball' || gift.id === 'pumpkin' || (gift.id === 'teeth' && gift.n <= 0) || (gift.id === 'card' && gift.mode !== 'stuck') || (gift.id === 'umbrella'))
const friendly: readonly SurpriseId[] = ['rabbit', 'bear', 'robot', 'owl', 'gloves']
export const HOLE = 0.26

type Life = {
  /** Lying, flying or walking about. */
  loose(one: Gift, body: Body, sense: Sense): void
  /** In a hand, at its own middle. */
  held?(one: Gift, at: Vec3, sense: Sense): void
  /** The trigger. A speed, when it is to leave the hand with that. */
  trick(one: Gift, at: Vec3, sense: Sense): Vec3 | void
  /** Let go of just now. */
  freed?(one: Gift, body: Body, sense: Sense): void
  /** Taken up just now. */
  taken?(one: Gift, at: Vec3, sense: Sense): void
}
const LIVES: Readonly<Record<SurpriseId, Life>> = {
  rabbit: {
    loose(one, body, sense) {
      const { dt, chance, say, eyes, hands, hats } = sense, r = SURPRISES.rabbit.radius
      if (body.rest < 1) { const hard = lie(one, body, sense, r); if (hard) say('thud', body.at, hard); if (body.rest >= 1) { now(one, 'sit'); one.cool = 0.7 } return }
      const near = hands.find(hand => hand.empty && long(sub(hand.at, add(body.at, [0, 1, 0], 0.08))) < 0.17)
      if (near && one.mode !== 'hop') { if (one.mode !== 'petted') { now(one, 'petted'); one.cool = 0 } one.cool -= dt; one.squash = 0.12 + 0.06 * Math.sin(one.t * 9); one.roll = Math.sin(one.t * 3) * 0.09; if (one.cool <= 0) { one.cool = 0.8; say('hearts', body.at) } return }
      if (one.mode === 'petted') { now(one, 'sit'); one.cool = 1; one.roll = 0 }
      if (one.mode === 'hop') {
        const u = Math.min(1, one.t / 0.36), high = moonUp(sense, body.at) ? 0.45 : 0.12
        one.lift = high * 4 * u * (1 - u); one.pitch = (u - 0.5) * 0.7; one.squash = Math.max(0, 0.25 - Math.abs(u - 0.5)) * -0.5
        if (!walk(one, body, sense, one.look, 0.95, r)) one.n = 0
        if (u < 1) return
        one.lift = one.pitch = 0; one.squash = 0.35; say('hop', body.at); one.n--
        if (one.n > 0) now(one, 'hop'); else { now(one, 'sit'); one.cool = 0.5 + chance() * 1.6 }
        return
      }
      // Ears first, then the nose: what was that?
      const up = one.mode === 'up'
      one.pitch += ((up ? -0.3 : 0) - one.pitch) * Math.min(1, dt * 6); one.yaw += Math.sin(one.t * (up ? 2.2 : 1.1) + one.seed * 9) * dt * (up ? 1.5 : 0.35); one.squash = Math.max(0, Math.sin(one.t * 22)) * 0.025
      if ((one.cool -= dt) > 0) return
      if (!up && chance() < 0.4) { now(one, 'up'); one.cool = 1.4 + chance(); return }
      const hat = hats.find(hat => flat(hat.at, body.at) < 3 && flat(hat.at, body.at) > 0.4)
      one.look = hat && chance() < 0.45 ? yawOf(body.at, hat.at) : flat(eyes, body.at) > 2.6 ? yawOf(body.at, eyes) + (chance() - 0.5) * 0.7 : chance() * TAU
      one.n = 1 + Math.floor(chance() * 3); now(one, 'hop')
    },
    held(one, _at, { now }) { one.pitch = one.roll = one.lift = 0; one.squash = Math.max(0, Math.sin(now * 20)) * 0.03 },
    trick(one, at, { way, say }) { one.mode = 'flip'; say('hop', at); return [way[0] * 1.2, 3.1, way[2] * 1.2] },
  },
  moon: {
    loose(one, body, sense) {
      const { eyes, floor, dt } = sense
      drift(body, sense, SURPRISES.moon.radius, 0.9)
      const low = floor + 0.35, high = eyes[1] + 0.9
      if (body.at[1] < low) body.v[1] += (low - body.at[1]) * 4 * dt; else if (body.at[1] > high) body.v[1] -= (body.at[1] - high) * 2 * dt
      one.lift = Math.sin(one.age * 0.9) * 0.018; one.yaw = yawOf(body.at, eyes); tide(one, body.at, sense)
    },
    held(one, at, sense) { one.yaw = yawOf(at, sense.eyes); one.lift = 0; tide(one, at, sense) },
    trick(one, at, { say, things, held }) {
      one.n = (one.n + 1) % 8; say('chime', at, one.n)
      if (one.n) return
      say('full', at)
      for (const { gift, body } of things) if (gift?.id === 'dog') { say('howl', body.at); gift.cool = 3 }
      for (const other of held) if (other.gift.id === 'dog') say('howl', other.at)
    },
  },
  flowers: {
    loose(one, body, sense) {
      const r = SURPRISES.flowers.radius, { things, friends, dt } = sense
      if (one.given !== null) {
        const to = one.given < 0 ? friends[-1 - one.given] : undefined, who = one.given > 0 ? things.find(thing => thing.gift?.key === one.given && !thing.gift.hid) : undefined
        if (to || who) {
          const at = to ? to.at : who!.body.at, toward = unit([sense.eyes[0] - at[0], 0, sense.eyes[2] - at[2]]), ahead = to ? to.reach + 0.08 : 0.1, up = to ? -0.28 : (who!.gift!.lift + 0.05)
          body.at = [at[0] + toward[0] * ahead, at[1] + up, at[2] + toward[2] * ahead]; body.v = [0, 0, 0]; body.rest = 1; one.pitch = 0.15
          if ((one.cool -= dt) <= 0) { one.cool = 4 + sense.chance() * 4; sense.say('hearts', body.at) }
          return
        }
        one.given = null; body.rest = 0
      }
      const hard = lie(one, body, sense, r); if (hard) sense.say('thud', body.at, hard * 0.4)
      // Left alone they take root, and open a little further.
      if (body.rest >= 1) { one.pitch = Math.sin(one.age * 1.3) * 0.04; one.k = Math.min(1, one.k + dt * 0.15) }
    },
    held(one, _at, { dt }) { one.given = null; one.pitch = 0; one.k = Math.max(0, one.k - dt * 0.05) },
    trick(one, at, { say }) { one.squash = 0.5; say('sneeze', at) },
    freed(one, body, { things, friends, say }) {
      if (long(body.v) > 2) return
      const friend = friends.findIndex(({ at, reach }) => long(sub(at, body.at)) < reach + 0.45), who = things.find(({ gift, body: other }) => gift && friendly.includes(gift.id) && long(sub(other.at, body.at)) < 0.5)
      if (friend >= 0) one.given = -1 - friend; else if (who) one.given = who.gift!.key; else return
      one.cool = 4; say('hearts', body.at, 2)
    },
  },
  silks: {
    loose(one, body, sense) {
      if (one.mode === 'new') { silks(one, SILK.first, body.at); for (let i = 1; i < one.line.length; i++) { const a = i * 1.1 + one.seed * TAU, out: Vec3 = [Math.sin(a), 0, Math.cos(a)]; one.line[i] = add(add(one.line[i]!, body.v, 0.004 * i), out, 0.03 * i); one.was[i] = add(one.was[i]!, out, 0.03 * i) } one.mode = 'free' }
      if (one.mode === 'pull') one.mode = 'free'
      if (body.rest >= 1 && one.t > 3) return
      if (body.rest < 1) { if (fall(body, sense.dt, sense.world, SURPRISES.silks.radius)) one.t = 0 }
      chain(one, sense, SILK.link, [[0, body.at]])
    },
    held(one, at, sense) {
      const { hats, say } = sense
      if (one.mode === 'new') { silks(one, one.n, at); const hat = hats.find(hat => long(sub(hat.at, at)) < 0.5); one.mode = hat ? 'pull' : 'free'; if (!hat) silks(one, SILK.first, at) }
      one.t = 0
      const pins: [number, Vec3][] = [[0, at]]
      if (one.mode === 'pull') {
        // The other end is still in the hat. So is the next one.
        const hat = [...hats].sort((a, b) => long(sub(a.at, at)) - long(sub(b.at, at)))[0], far = hat ? long(sub(hat.at, at)) : Infinity
        while (far < 9 && far > (one.line.length - 1) * SILK.link * 0.94 && one.line.length <= SILK.most) { silks(one, one.line.length, hat!.at); say('silk', hat!.at, one.line.length) }
        if (!hat || one.line.length > SILK.most) { one.mode = 'free'; say('silk-end', hat?.at ?? at) } else pins.push([one.line.length - 1, hat.at])
      }
      chain(one, sense, SILK.link, pins)
    },
    trick(one, at, { say, way }) {
      if (one.line.length > SILK.enough) { silks(one, 2, at); say('pfft', at); return }
      silks(one, one.line.length, at); say('silk', at, one.line.length)
      for (let i = 1; i < Math.min(5, one.was.length); i++) one.was[i] = add(add(one.was[i]!, way, -0.05), [0, 1, 0], -0.04)
    },
  },
  duck: {
    // Wherever it is let go of, that is how high the water stands.
    loose(one, body, sense) {
      const r = SURPRISES.duck.radius, { dt, say } = sense
      if (one.mode !== 'afloat') { if (lie(one, body, sense, r)) { say('quack', body.at, 0.5); afloat(one, body) } else if (body.rest >= 1) afloat(one, body); return }
      const level = one.to![1], was: Vec3 = [...body.at]
      body.v[1] = 0; drift(body, sense, r, 0.55); body.rest = long(body.v) < 0.02 ? 1 : 0
      body.at[1] = level; one.lift = Math.sin(one.age * 2.1) * 0.011; one.roll = Math.sin(one.age * 1.7) * 0.09; one.pitch = Math.sin(one.age * 2.1 + 1) * 0.07
      const fast = flat(was, body.at) / Math.max(1e-4, dt)
      one.yaw = fast > 0.12 ? turnTo(one.yaw, Math.atan2(body.v[0], body.v[2]), dt * 3) : one.yaw + Math.sin(one.age * 0.3 + one.seed * 6) * dt * 0.25
      if ((one.cool -= dt * (1 + fast * 5)) <= 0) { one.cool = 1.3; say('ripple', [body.at[0], level - r * 0.55, body.at[2]], Math.min(1, fast)) }
    },
    held(one) { one.mode = 'held'; one.lift = one.roll = one.pitch = 0 },
    trick(one, at, { say }) { one.squash = 0.8; say('quack', at, 1) },
    freed(one, body) { if (long(body.v) < 1.5) afloat(one, body); else now(one, 'air') },
  },
  chicken: {
    loose(one, body, sense) {
      if (body.rest >= 1) return
      if (one.mode !== 'scream' && one.t > 0.45 && body.v[1] < -1.5) { now(one, 'scream'); sense.say('scream', body.at) }
      const hard = lie(one, body, sense, SURPRISES.chicken.radius)
      if (hard) { now(one, 'down'); one.squash = 0.4 + hard * 0.6; sense.say('squawk', body.at, hard) }
    },
    trick(one, at, { say, chance }) { one.squash = 1; say('bawk', at, chance()) },
    freed(one) { now(one, 'down') },
  },
  teeth: {
    loose(one, body, sense) {
      const r = SURPRISES.teeth.radius, { dt, say, chance, things } = sense
      if (body.rest < 1) { const hard = lie(one, body, sense, r); if (hard) say('thud', body.at, hard * 0.7); return }
      if (one.n <= 0) { one.k += (0.12 - one.k) * Math.min(1, dt * 8); return }
      one.n -= dt * 0.8; one.k = Math.abs(Math.sin(one.age * 17)); one.lift = Math.abs(Math.sin(one.age * 17)) * 0.008
      if ((one.cool -= dt) <= 0) { one.cool = 0.13; say('clack', body.at) }
      // At whatever is nearest. It means nothing by it.
      const food = things.filter(({ body: other, gift }) => other !== body && !gift?.hid && Math.abs(other.at[1] - body.at[1]) < 0.35).sort((a, b) => flat(a.body.at, body.at) - flat(b.body.at, body.at))[0], far = food ? flat(food.body.at, body.at) : 9
      if (food && far < 2.4 && one.t > 0.9) {
        if (far < r + (food.gift ? Math.min(0.13, radiusOf(food.gift)) : LOOSE.radius) + 0.03) { const d = unit([food.body.at[0] - body.at[0], 0, food.body.at[2] - body.at[2]]); shoo(food.body, [d[0] * 1.5, 1.9, d[2] * 1.5]); say('chomp', food.body.at); now(one, 'run'); one.look = one.yaw + 2.2 + chance(); return }
        one.look = yawOf(body.at, food.body.at)
      } else one.look += Math.sin(one.age * 0.9 + one.seed * 8) * dt * 1.6
      if (!walk(one, body, sense, one.look, 0.55, r)) one.look += 2 + chance()
      one.roll = Math.sin(one.age * 17) * 0.07
    },
    held(one, _at, { dt }) { one.roll = one.lift = 0; if (one.n > 0) { one.k = Math.abs(Math.sin(one.age * 15)); one.n -= dt * 0.15 } else one.k = 0.12 },
    trick(one, at, { say }) { one.n = Math.min(12, one.n + 2.5); say('wind', at, one.n) },
  },
  cloud: {
    loose(one, body, sense) {
      const { eyes, way } = sense, l = Math.hypot(way[0], way[2]) || 1
      seek(body, [eyes[0] + way[0] / l * 0.75, eyes[1] + 0.34, eyes[2] + way[2] / l * 0.75], sense, 0.9, 0.55)
      drift(body, sense, 0.1, 0.1); one.lift = Math.sin(one.age * 1.1) * 0.015; one.yaw = turnTo(one.yaw, yawOf(body.at, eyes), sense.dt); rain(one, body.at, sense)
    },
    held(one, at, sense) { one.lift = 0; rain(one, at, sense) },
    trick(one, at, { say }) { one.squash = 0.6; say('thunder', at) },
  },
  dog: {
    loose(one, body, sense) {
      const { dt, things, eyes, world, floor } = sense
      if (!one.to) { fall(body, dt, world, 0.05); one.to = [body.at[0] + 0.2, ground(sense, body.at[0], body.at[2], body.at[1]), body.at[2]] }
      // Nobody has the other end. What is there to run after?
      const toy = things.filter(({ body: other, gift }) => other !== body && !gift?.hid).sort((a, b) => long(b.body.v) - long(a.body.v))[0], chase = toy && (long(toy.body.v) > 0.7 || (one.prey === (toy.gift?.key ?? -1) && one.cool > 0))
      if (chase) { if (long(toy.body.v) > 0.7) { one.prey = toy.gift?.key ?? -1; one.cool = 2.5 } } else one.cool -= dt
      const a = one.age * 0.8 + one.seed * 6, goal: Vec3 = chase ? toy.body.at : [eyes[0] + Math.sin(a) * 1.3, floor, eyes[2] + Math.cos(a) * 1.3]
      trot(one, goal, chase ? 2.3 : 1.05, chase ? 0.3 : 0.1, sense)
      // The loop comes along behind.
      const d = sub(body.at, one.to), far = Math.hypot(d[0], d[2]), g = ground(sense, body.at[0], body.at[2], body.at[1] + 0.2) + 0.02
      if (far > 0.8) { body.at[0] = one.to[0] + d[0] / far * 0.8; body.at[2] = one.to[2] + d[2] / far * 0.8 }
      body.at[1] = Math.max(g, body.at[1] - 3 * dt); body.v = [0, 0, 0]; body.rest = 1
    },
    held(one, at, sense) {
      const { way, now, say, floor } = sense, l = Math.hypot(way[0], way[2]) || 1, w: Vec3 = [way[0] / l, 0, way[2] / l], side = Math.sin(now * 0.7 + one.seed * 6) * 0.65
      one.to ??= [at[0] + w[0] * 0.5, floor, at[2] + w[2] * 0.5]
      const drop = Math.max(0, at[1] - floor - LEAD.high), reach = Math.sqrt(Math.max(0.16, LEAD.length ** 2 - drop ** 2)), was: Vec3 = [...one.to]
      trot(one, [at[0] + w[0] * reach + w[2] * side, floor, at[2] + w[2] * reach - w[0] * side], 1.7, 0.16, sense)
      const d = sub(one.to, at), far = Math.hypot(d[0], d[2])
      if (far > reach) { one.to[0] = at[0] + d[0] / far * reach; one.to[2] = at[2] + d[2] / far * reach; if (flat(was, one.to) > 0.3 * sense.dt && (one.cool -= sense.dt) <= 0) { one.cool = 0.55; say('tug', at, 0.3) } }
    },
    trick(one, _at, { say }) { one.squash = 1; say('woof', one.to ? add(one.to, [0, LEAD.high, 0]) : _at) },
  },
  'pointed-hat': {
    // It is only a hat. It was over there a moment ago.
    loose(one, body, sense) {
      const r = SURPRISES['pointed-hat'].radius, { eyes, way, dt, say, chance } = sense
      if (body.rest < 1) { const hard = lie(one, body, sense, r); if (hard) say('thud', body.at, hard * 0.5); one.cool = 1.2; return }
      const d = unit(sub(body.at, eyes)), seen = dot(d, unit(way)) > 0.74 && long(sub(body.at, eyes)) < 6
      if (seen) { if (one.mode === 'run') { now(one, 'still'); one.squash = 0.3 } one.lift = 0; one.roll = one.t < 0.5 ? Math.sin(one.t * 40) * 0.05 * (1 - one.t * 2) : 0; one.cool = 0.5 + chance() * 0.6; return }
      if ((one.cool -= dt) > 0) return
      if (one.mode !== 'run') { now(one, 'run'); one.look = flat(eyes, body.at) > 2.4 ? yawOf(body.at, eyes) + (chance() - 0.5) : chance() * TAU }
      one.n += dt; one.lift = Math.abs(Math.sin(one.age * 19)) * 0.014; one.roll = Math.sin(one.age * 19) * 0.07
      if (!walk(one, body, sense, one.look, 0.8, r) || one.t > 1.3) { now(one, 'still'); one.cool = 0.4 + chance(); one.lift = one.roll = 0 }
      if (Math.floor(one.age * 9) !== Math.floor((one.age - dt) * 9)) say('patter', body.at)
    },
    taken(one, at, { say }) { one.lift = one.roll = 0; if (one.n > 0.25) say('eek', at); one.n = 0 },
    trick(one, at, { say }) { one.pitch = -0.9; const k = Math.floor(one.look) % 3; one.look = Math.floor(one.look) + 1; say(k === 1 ? 'peep' : k === 2 ? 'eek' : 'nothing', at) },
    held(one, _at, { dt }) { one.pitch *= Math.exp(-dt * 2.2) },
  },
  gloves: {
    loose(one, body, sense) {
      const { eyes, way, hands, say, dt, caught, missed } = sense, l = Math.hypot(way[0], way[2]) || 1, x = way[0] / l, z = way[2] / l
      // A good seat: to one side, and not too near.
      const seat: Vec3 = [eyes[0] + (x * 0.88 + z * 0.5) * 1.25, eyes[1] - 0.12, eyes[2] + (z * 0.88 - x * 0.5) * 1.25]
      if (long(sub(seat, body.at)) > 0.5 || long(body.v) > 0.1) seek(body, seat, sense, 1, 0.9); else body.v = [0, 0, 0]
      drift(body, sense, 0.12, 0.2); one.yaw = yawOf(body.at, eyes); one.lift = Math.sin(one.age * 1.6) * 0.015
      if (caught) { one.mode = 'clap'; one.n = 7; one.t = 0 } else if (missed && one.mode !== 'clap') { one.mode = 'slow'; one.n = 3; one.t = 0 }
      const five = hands.find(hand => hand.speed > 0.9 && long(sub(hand.at, body.at)) < 0.2)
      if (five && one.cool <= 0) { one.cool = 0.7; one.squash = 0.8; say('five', five.at) } else one.cool -= dt
      clap(one, body.at, sense)
    },
    held(one, at, sense) { one.yaw = yawOf(at, sense.eyes); one.lift = 0; clap(one, at, sense) },
    trick(one, at, { say }) { one.mode = 'clap'; one.n = 14; one.t = 0; say('cheer', at) },
  },
  card: {
    loose(one, body, sense) {
      const { dt, world, say } = sense, r = SURPRISES.card.radius
      if (one.mode === 'stuck') { body.v = [0, 0, 0]; body.rest = 1; return }
      if (one.mode === 'throw') {
        body.v[1] -= 1.1 * dt; one.yaw += dt * 24
        const to = add(body.at, body.v, dt), wall = world.trace(body.at, to, r)
        if (!wall) { body.at = to; return }
        one.to = wall.normal; body.at = add(wall.point, wall.normal, 0.004)
        if (Math.abs(wall.normal[1]) < 0.6) { now(one, 'stuck'); body.v = [0, 0, 0]; body.rest = 1; say('thunk', body.at) } else { now(one, 'flutter'); body.v = reflect(body.v, wall.normal, 0.1) }
        return
      }
      if (body.rest >= 1) { one.pitch = -Math.PI / 2; return }
      // It comes down when it is ready.
      body.v[1] = Math.max(-0.75, body.v[1] - 6 * dt)
      const k = Math.exp(-2 * dt); body.v[0] = body.v[0] * k + Math.sin(one.age * 5) * dt * 2.2; body.v[2] = body.v[2] * k + Math.cos(one.age * 4.3) * dt * 2.2
      one.pitch = -Math.PI / 2 + Math.sin(one.age * 5) * 0.6; one.roll = Math.cos(one.age * 4.3) * 0.5
      const to = add(body.at, body.v, dt), wall = world.trace(body.at, to, r)
      if (!wall) { body.at = to; return }
      body.at = add(wall.point, wall.normal, 0.002); body.v = reflect(body.v, wall.normal)
      if (wall.normal[1] > 0.6) { body.v = [0, 0, 0]; body.rest = 1; one.roll = 0 }
    },
    held(one) { one.mode = 'held'; one.pitch = one.roll = 0 },
    trick(one, at, { say }) { one.n = (one.n + 1) % 5; one.k = 1; say(one.n === 4 ? 'tada' : 'flick', at) },
    freed(one, body) { now(one, long(body.v) > 2.3 ? 'throw' : 'flutter') },
  },
  whale: {
    loose(one, body, sense) {
      const { eyes, dt, say, chance, world } = sense, a = yawOf(eyes, body.at), far = flat(eyes, body.at)
      // Round whoever is there, in its own time, up and down a little.
      const want = a + Math.PI / 2 + (far > 1.55 ? 0.8 : far < 1.05 ? -0.8 : 0), y = eyes[1] - 0.05 + Math.sin(one.age * 0.35) * 0.3
      const ahead: Vec3 = [body.at[0] + Math.sin(one.yaw) * 0.45, body.at[1], body.at[2] + Math.cos(one.yaw) * 0.45], wall = world.trace(body.at, ahead, 0.1), was = one.yaw
      one.yaw = wall ? one.yaw + dt * 2 : turnTo(one.yaw, want, dt * 0.9)
      const speed = 0.42 + 0.08 * Math.sin(one.age * 2.4)
      body.v = [Math.sin(one.yaw) * speed, Math.max(-0.25, Math.min(0.25, (y - body.at[1]) * 0.8)), Math.cos(one.yaw) * speed]
      drift(body, sense, 0.09, 0)
      one.pitch = -body.v[1] * 1.4 + Math.sin(one.age * 2.4) * 0.07; one.roll = Math.max(-0.5, Math.min(0.5, (was - one.yaw) / Math.max(1e-4, dt) * 0.45))
      if ((one.cool -= dt) <= 0) { one.cool = 9 + chance() * 8; say('song', body.at) }
    },
    held(one, _at, { now }) { one.pitch = Math.sin(now * 2.4) * 0.16; one.roll = Math.sin(now * 1.5) * 0.14 },
    trick(one, at, { say }) { one.squash = 0.3; say('spout', at) },
  },
  bear: {
    loose(one, body, sense) {
      const hard = body.rest < 1 ? lie(one, body, sense, SURPRISES.bear.radius) : 0
      if (hard) sense.say('thud', body.at, hard * 0.6)
      if (body.rest >= 1) one.yaw = turnTo(one.yaw, yawOf(body.at, sense.eyes), sense.dt * 1.2)
      act(one, body.at, sense)
    },
    held(one, at, sense) { act(one, at, sense) },
    trick(one, at, { say }) {
      if (one.mode === 'bow') return
      if (one.n >= 7) { now(one, 'bow'); one.n = 0; say('fumble', at); return }
      one.n++; say('catch', at, one.n)
    },
  },
  hole: {
    loose(one, body, sense) {
      const { dt, world, things, hats, say, chance } = sense, r = SURPRISES.hole.radius
      if (body.rest < 1) {
        one.k = Math.max(0, one.k - dt * 3); body.v[1] = Math.max(-1.3, body.v[1] - 7 * dt); one.pitch = Math.sin(one.age * 6) * 0.35; one.roll = Math.cos(one.age * 5) * 0.35
        const to = add(body.at, body.v, dt), wall = world.trace(body.at, to, r)
        if (!wall) { body.at = to; return }
        body.at = add(wall.point, wall.normal, 0.002); body.v = reflect(body.v, wall.normal)
        if (wall.normal[1] > 0.6) { body.at = add(wall.point, wall.normal, 0.004 - r); body.v = [0, 0, 0]; body.rest = 1; one.pitch = one.roll = 0; say('gulp', body.at, 0.3) }
        return
      }
      one.k = Math.min(1, one.k + dt * 3)
      if (one.k < 1) return
      // What goes in has to come out somewhere.
      for (const { body: other, gift } of things) {
        if (other === body || gift?.hid || gift?.given || flat(other.at, body.at) > HOLE * 0.85 || other.at[1] - body.at[1] > 0.24 || other.at[1] < body.at[1] - 0.1 || gift?.mode === 'stuck') continue
        const hat = hats[0], a = chance() * TAU
        say('gulp', body.at, 1)
        if (hat) { other.at = add(hat.at, hat.up, 0.12); shoo(other, [hat.up[0] * 3.4 + Math.sin(a) * 0.9, hat.up[1] * 3.4, hat.up[2] * 3.4 + Math.cos(a) * 0.9]) }
        else { other.at = [body.at[0], body.at[1] + 0.27, body.at[2]]; shoo(other, [Math.sin(a) * 1.1, 4.4, Math.cos(a) * 1.1]) }
        if (gift) { gift.age = 0; gift.lift = 0; if (gift.id === 'duck') now(gift, 'air') }
        say('pop', other.at)
      }
    },
    held(one, _at, { dt }) { one.k = Math.max(0, one.k - dt * 4); one.pitch = one.roll = 0 },
    trick(one, at, { say }) { one.squash = 0.7; say('spout', at, 0) },
  },
  star: {
    loose(one, body, sense) {
      const { dt, eyes, way, say, floor } = sense, r = SURPRISES.star.radius
      one.yaw += dt * (one.mode === 'fall' ? 7 : 1.3)
      if (one.mode === 'rise') { body.v[1] -= 4.5 * dt; drift(body, sense, r, 0.2); if (body.v[1] < 0.1) { now(one, 'hang'); say('twinkle', body.at) } return }
      if (one.mode === 'hang') { body.v = [0, 0, 0]; if (one.t > 0.8) { now(one, 'fall'); one.cool = 0 } return }
      const l = Math.hypot(way[0], way[2]) || 1, lap: Vec3 = [eyes[0] + way[0] / l * 0.55, eyes[1] - 0.35, eyes[2] + way[2] / l * 0.55]
      if (one.mode === 'fall') {
        // Down it comes, to wherever somebody might catch it.
        const d = sub(lap, body.at), far = long(d), speed = Math.min(3.2, 0.9 + one.t * 3)
        body.v = far > 0.05 ? [d[0] / far * speed, d[1] / far * speed, d[2] / far * speed] : [0, 0, 0]; drift(body, sense, r, 0)
        if ((one.cool -= dt) <= 0) { one.cool = 0.035; say('trail', body.at) }
        if (far < 0.12 || one.t > 3) { now(one, 'wait'); body.v = [body.v[0] * 0.1, 0, body.v[2] * 0.1] }
        return
      }
      if (body.at[1] < floor + 0.55) body.v[1] += (floor + 0.6 - body.at[1]) * 3 * dt
      drift(body, sense, r, 1); one.lift = Math.sin(one.age * 1.9) * 0.02
    },
    held(one) { one.lift = 0; one.yaw = 0 },
    trick(_one, at, { say }) { say('twinkle', at) },
    freed(one, body) { now(one, body.v[1] > 1.3 ? 'rise' : 'idle') },
    taken(one, at, { say, wish }) { if (one.mode === 'fall' || (one.mode === 'wait' && one.t < 1.5)) { say('wish', at); wish() } now(one, 'held') },
  },
  snowball: {
    loose(one, body, sense) {
      const { hit, rolled, up } = bowl(body, sense, radiusOf(one), 9, 0.25, 0.55), { say } = sense
      if (rolled) { const was = radiusOf(one); one.k = Math.min(3.4, one.k + rolled * 0.55); body.at[1] += radiusOf(one) - was; if ((one.cool -= rolled) <= 0) { one.cool = 0.2; say('pat', [body.at[0], body.at[1] - radiusOf(one), body.at[2]], 0.3) } }
      if (hit > 4.6 || (hit > 2.6 && Math.abs(up) < 0.6)) { say('burst', body.at, one.k); one.k = 1; body.v = [body.v[0] * 0.3, 1.2, body.v[2] * 0.3] } else if (hit > 1) say('pat', body.at, 1)
      if (one.mode === 'snow') flurry(one, body.at, sense)
    },
    held(one, at, sense) { if (one.mode === 'snow') flurry(one, at, sense) },
    trick(one, at, { say }) { now(one, 'snow'); one.squash = 0.4; say('pat', at, 1) },
  },
  umbrella: {
    loose(one, body, sense) {
      const { dt, world, say } = sense, open = one.mode === 'open'
      one.k += ((open ? 1 : 0) - one.k) * Math.min(1, dt * 11)
      if (!open) { const hard = lie(one, body, sense, SURPRISES.umbrella.radius); if (hard) say('thud', body.at, hard * 0.6); return }
      if (body.rest >= 1) { one.pitch *= 0.95; one.roll *= 0.95; return }
      // Nobody is holding on, which is a pity.
      body.v[1] += ((body.v[1] > 0 ? -2.4 : -0.42 - body.v[1]) ) * Math.min(1, dt * (body.v[1] > 0 ? 1 : 3))
      const k = Math.exp(-1.2 * dt); body.v[0] = body.v[0] * k + Math.sin(one.age * 1.3) * dt * 0.5; body.v[2] = body.v[2] * k + Math.cos(one.age * 1.1) * dt * 0.5
      one.roll = Math.sin(one.age * 1.3) * 0.22; one.pitch = Math.cos(one.age * 1.1) * 0.18; one.yaw += dt * 0.5
      const to = add(body.at, body.v, dt), wall = world.trace(body.at, to, 0.05)
      if (!wall) { body.at = to; return }
      body.at = add(wall.point, wall.normal, 0.002); body.v = reflect(body.v, wall.normal)
      if (wall.normal[1] > 0.6) { body.v = [0, 0, 0]; body.rest = 1 }
    },
    held(one, _at, { dt }) { one.k += ((one.mode === 'open' ? 1 : 0) - one.k) * Math.min(1, dt * 11); one.roll = one.pitch = 0 },
    trick(one, at, { say }) { one.mode = one.mode === 'open' ? 'shut' : 'open'; say('fwip', at, one.mode === 'open' ? 1 : 0) },
  },
  beachball: {
    loose(one, body, sense) {
      const r = SURPRISES.beachball.radius, { hands, eyes, dt, say } = sense, { hit } = bowl(body, sense, r, 2.5, 0.8, 0.35, 0.22)
      if (hit > 0.7) { one.squash = Math.min(0.6, hit * 0.14); say('bump', body.at, Math.min(1, hit / 5)) }
      one.cool -= dt
      if (one.cool > 0) return
      for (const { at, speed, reach } of [...hands.map(hand => ({ ...hand, reach: 0.07 })), { at: eyes, speed: 1.2, reach: 0.12 }]) {
        const d = sub(body.at, at), far = long(d)
        if (far > r + reach || far < 1e-4) continue
        const k = Math.min(5, 0.9 + speed * 1.15) / far
        shoo(body, [d[0] * k, Math.max(d[1] * k, 1.1) + 0.5, d[2] * k]); one.cool = 0.22; one.squash = 0.35; say('bump', at, 0.6)
        break
      }
    },
    trick(one, at, { way, say }) { one.cool = 0.5; say('bump', at, 1); return [way[0] * 1.5, 3.3, way[2] * 1.5] },
    freed(one) { one.cool = 0.35 },
  },
  pumpkin: {
    loose(one, body, sense) {
      const r = SURPRISES.pumpkin.radius, { dt, things, eyes, say } = sense
      if (body.rest < 1) { const hard = lie(one, body, sense, r); if (hard) say('thud', body.at, hard); one.cool = 0.8; swallowed(one, body, sense); return }
      if (one.mode === 'chew') {
        one.k = 0.55 * Math.abs(Math.sin(one.t * 9)); one.squash = one.k * 0.25; swallowed(one, body, sense)
        if (Math.floor(one.t * 2.9) !== Math.floor((one.t - dt) * 2.9)) say('munch', body.at)
        if (one.t > 1.9) spit(one, body, sense)
        return
      }
      one.cool -= dt
      const food = one.cool > 0 ? undefined : things.filter(({ body: other, gift }) => gift && other !== body && !gift.hid && gift.given === null && gift.mode !== 'stuck' && gift.id !== 'hole' && gift.id !== 'dog' && gift.id !== 'silks' && long(sub(other.at, body.at)) < 0.62).sort((a, b) => long(sub(a.body.at, body.at)) - long(sub(b.body.at, body.at)))[0]
      if (!food) { one.k += ((0.06 + 0.05 * Math.sin(one.age * 1.4)) - one.k) * Math.min(1, dt * 5); one.yaw = turnTo(one.yaw, yawOf(body.at, eyes), dt * 0.8); one.squash *= 0.9; return }
      // Nobody told it not to.
      one.yaw = turnTo(one.yaw, yawOf(body.at, food.body.at), dt * 7); one.k = Math.min(1, one.k + dt * 4); const d = unit(sub(food.body.at, body.at))
      if (one.k < 1 || long(sub(food.body.at, body.at)) > 0.3) { if (one.k >= 1) walk(one, body, sense, Math.atan2(d[0], d[2]), 0.9, r); return }
      one.prey = food.gift!.key; food.gift!.hid = true; now(one, 'chew'); say('chomp', body.at)
    },
    held(one, at, sense) { swallowed(one, { at, v: [0, 0, 0], spin: 0, rest: 0, squash: 0 }, sense); one.k = one.mode === 'chew' ? 0.5 * Math.abs(Math.sin(one.t * 9)) : one.k * 0.9 },
    trick(one, at, { say, way, things }) {
      one.k = 1; say('burp', at)
      const food = things.find(({ gift }) => gift?.key === one.prey)
      if (food?.gift?.hid) { food.gift.hid = false; food.body.at = add(at, way, 0.15); shoo(food.body, [way[0] * 2.4, 2.2, way[2] * 2.4]) }
      one.prey = null; now(one, 'sit'); one.cool = 3
    },
  },
  fireflies: {
    loose(one, body, sense) {
      const { hands, eyes, way, dt, floor } = sense, l = Math.hypot(way[0], way[2]) || 1
      // A hand that keeps still long enough is as good as a branch.
      const still = hands.filter(hand => hand.empty && hand.speed < 0.16 && long(sub(hand.at, body.at)) < 2.5).sort((a, b) => long(sub(a.at, body.at)) - long(sub(b.at, body.at)))[0]
      one.n = still ? Math.min(3, one.n + dt) : Math.max(0, one.n - dt * 5)
      const settled = one.n > 1.1 && still, a = one.age * 0.23 + one.seed * 6, goal: Vec3 = settled ? [still.at[0], still.at[1] + 0.07, still.at[2]] : [eyes[0] + way[0] / l * 1.1 + Math.sin(a) * 0.6, Math.max(floor + 0.7, eyes[1] - 0.3 + Math.sin(a * 2.3) * 0.25), eyes[2] + way[2] / l * 1.1 + Math.cos(a) * 0.6]
      seek(body, goal, sense, 1.3, settled ? 0.8 : 0.35); drift(body, sense, 0.05, 0.1)
      one.k += ((settled ? 0.1 : 0.42) - one.k) * Math.min(1, dt * 1.6)
    },
    held(one, _at, { dt }) { one.k += (0.16 - one.k) * Math.min(1, dt * 3) },
    trick(one, at, { say }) { now(one, 'pulse'); say('blink', at) },
  },
  owl: {
    loose(one, body, sense) {
      const { dt, things, eyes, say, chance } = sense
      if (body.rest < 1) { const hard = lie(one, body, sense, SURPRISES.owl.radius); if (hard) say('thud', body.at, hard * 0.5); if (body.rest >= 1) one.yaw = yawOf(body.at, eyes) + (chance() - 0.5) * 2 }
      // Whatever goes past is more interesting than you are. Otherwise it is you, all the way round.
      const past = things.filter(({ body: other, gift }) => other !== body && !gift?.hid && long(other.v) > 1.6 && long(sub(other.at, body.at)) < 3)[0]
      if (past && one.cool <= 0) { one.cool = 3.5; say('hoo', body.at, 1) } else one.cool -= dt
      stare(one, body.at, past ? past.body.at : eyes, dt * (past ? 7 : 2.6), sense)
    },
    held(one, at, sense) { stare(one, at, sense.eyes, sense.dt * 3, sense) },
    trick(one, at, { say }) { now(one, 'ask'); one.n = one.n > 0 ? -1 : 1; say('hoo', at, 0) },
  },
  chest: {
    loose(one, body, sense) {
      const { hands, say, dt } = sense
      if (body.rest < 1) { const hard = lie(one, body, sense, SURPRISES.chest.radius); if (hard) { say('thud', body.at, hard); if (one.mode !== 'answer') { one.n = 1; one.t = 0 } } return }
      one.cool -= dt
      if (one.cool <= 0 && one.mode !== 'answer' && hands.some(hand => hand.empty && hand.speed > 0.35 && long(sub(hand.at, body.at)) < 0.17)) { one.cool = 0.16; one.n = Math.min(6, one.n + 1); one.t = 0; one.squash = 0.15; say('knock', body.at) }
      inside(one, body.at, sense)
    },
    held(one, at, sense) { inside(one, at, sense) },
    trick(one, at, { say }) { if (one.mode === 'answer') return; one.n = Math.min(6, one.n + 1); one.t = 0; one.squash = 0.15; say('knock', at) },
  },
  robot: {
    loose(one, body, sense) {
      const r = SURPRISES.robot.radius, { eyes, things, dt, say, chance } = sense
      if (body.rest < 1) { const hard = lie(one, body, sense, r); if (hard) say('thud', body.at, hard * 0.7); one.prey = null; one.to = null; return }
      if (!one.to) { one.to = [...body.at]; one.look = yawOf(body.at, eyes) + Math.PI / 2; one.cool = 0.9 }
      const mess = things.filter(tidy).sort((a, b) => a.gift!.key - b.gift!.key), slot = (i: number): Vec3 => [one.to![0] + Math.sin(one.look) * (i + 1) * 0.36, one.to![1], one.to![2] + Math.cos(one.look) * (i + 1) * 0.36]
      if (one.mode === 'proud') { one.yaw = turnTo(one.yaw, yawOf(body.at, eyes), dt * 5); one.lift = Math.abs(Math.sin(one.t * 7)) * 0.035; if (one.t > 1.8) { now(one, 'idle'); one.lift = 0 } return }
      const load = things.find(({ gift }) => gift?.key === one.prey), at = load ? mess.findIndex(({ gift }) => gift!.key === one.prey) : -1
      if (one.mode === 'carry' && load && at >= 0) {
        const goal = slot(at)
        if (flat(goal, body.at) > 0.2 && one.t < 12) step(one, body, sense, yawOf(body.at, goal))
        else { load.body.at = [goal[0], ground(sense, goal[0], goal[2], goal[1] + 0.2) + radiusOf(load.gift!), goal[2]]; load.gift!.yaw = yawOf(load.body.at, eyes); one.n++; say('beep', body.at, 1); one.prey = null; now(one, 'idle'); one.cool = 0.25; return }
        load.body.at = [body.at[0], body.at[1] + r + radiusOf(load.gift!) * 0.9, body.at[2]]; load.body.v = [0, 0, 0]
        return
      }
      if ((one.cool -= dt) > 0) { one.lift = 0; one.yaw = turnTo(one.yaw, yawOf(body.at, eyes), dt * 2); return }
      const i = mess.findIndex(({ body: other }, i) => flat(other.at, slot(i)) > 0.16 && flat(other.at, body.at) < 5), next = mess[i]
      if (!next) { if (one.n > 0) { one.n = 0; now(one, 'proud'); say('proud', body.at) } else { one.cool = 2 + chance() * 3; if (chance() < 0.3) say('beep', body.at, 0) } return }
      if (flat(next.body.at, body.at) > 0.26) { if (one.mode !== 'go') now(one, 'go'); if (!step(one, body, sense, yawOf(body.at, next.body.at)) || one.t > 14) one.cool = 1.5; return }
      one.prey = next.gift!.key; now(one, 'carry'); say('beep', body.at, 0.5)
    },
    held(one) { one.prey = null; one.to = null; one.lift = one.roll = 0; one.mode = 'held' },
    trick(one, at, { say, chance }) { one.squash = 0.25; say('beep', at, chance()) },
  },
}

// ----- what some of them share with themselves -----
function afloat(one: Gift, body: Body) { now(one, 'afloat'); one.to = [...body.at]; body.v[1] = 0; body.spin = 0 }
/** A full moon lifts what lies about; any moon makes falling slow. */
function tide(one: Gift, at: Vec3, { things, dt, floor }: Sense) {
  const full = one.n === 0
  for (const { body, gift } of things) {
    if (gift === one || gift?.hid || gift?.given || long(sub(body.at, at)) > 1.5 || gift?.mode === 'stuck') continue
    if (body.rest < 1) { body.v[1] += 7.6 * dt; continue }
    if (full && body.v[0] === 0 && body.v[2] === 0 && (!gift || tidy({ gift, body })) && body.at[1] < floor + 0.5) { body.rest = 0; body.v[1] = 0.55; body.spin = 0.12 }
  }
}
function rain(one: Gift, at: Vec3, { dt, chance, say, things, world, floor }: Sense) {
  one.cool -= dt
  while (one.cool <= 0) {
    one.cool += 0.055
    const a = chance() * TAU, r = Math.sqrt(chance()) * 0.13, x = at[0] + Math.sin(a) * r, z = at[2] + Math.cos(a) * r
    let to = world.under(x, z, at[1]); if (!Number.isFinite(to)) to = floor
    for (const { gift, body } of things) {
      if (!gift || gift === one || gift.hid || body.at[1] > at[1]) continue
      const wide = gift.id === 'umbrella' && gift.k > 0.5 ? 0.34 : radiusOf(gift), off = Math.hypot(body.at[0] - x, body.at[2] - z), top = body.at[1] + (wide > 0.3 ? 0.4 : radiusOf(gift))
      if (off < wide && top > to) { to = top; if (gift.id === 'flowers') gift.k = Math.min(2, gift.k + 0.03); if (gift.id === 'snowball') gift.k = Math.max(0.6, gift.k - 0.01) }
    }
    say('drop', [x, at[1] - 0.05, z], to)
  }
}
function trot(one: Gift, goal: Vec3, speed: number, near: number, sense: Sense) {
  const { dt, chance, say, floor } = sense, to = one.to!, far = flat(goal, to), go = far > near ? Math.min(speed, far * 2.4) : 0
  if (go) { const a = yawOf(to, goal), x = to[0] + Math.sin(a) * go * dt, z = to[2] + Math.cos(a) * go * dt, from: Vec3 = [to[0], to[1] + 0.2, to[2]]; if (!sense.world.trace(from, [x + Math.sin(a) * 0.15, from[1], z + Math.cos(a) * 0.15], 0.08)) { to[0] = x; to[2] = z } one.yaw = turnTo(one.yaw, a, dt * 8) }
  const g = ground(sense, to[0], to[2], to[1] + 0.3); to[1] = Number.isFinite(g) ? g : floor
  const before = one.pitch; one.pitch += go * dt * 3.2
  // `lift` is how the collar goes up and down, and `roll` how it wags when he only stands there.
  one.lift = go > 0.15 ? Math.abs(Math.sin(one.pitch * Math.PI)) * 0.035 : 0.006 * Math.sin(one.age * 9); one.roll = go > 0.15 ? 0.1 * Math.sin(one.pitch * Math.PI) : 0.16 * Math.sin(one.age * 13)
  if (go > 0.15 && Math.floor(before) !== Math.floor(one.pitch)) say('paw', to)
  if (chance() < dt * 0.13) { one.squash = 1; say('woof', [to[0], to[1] + LEAD.high, to[2]]) } else if (!go && chance() < dt * 0.25) say('pant', [to[0], to[1] + LEAD.high, to[2]])
}
function clap(one: Gift, at: Vec3, { say, dt, chance }: Sense) {
  if (one.mode !== 'clap' && one.mode !== 'slow') { one.k += (1 - one.k) * Math.min(1, dt * 6); return }
  const beat = one.mode === 'slow' ? 0.85 : 0.19, u = one.t / beat
  one.k = one.mode === 'slow' ? Math.min(1, Math.abs(u - 0.35) * 2.6) : Math.abs(Math.cos(u * Math.PI))
  if (one.t < beat) return
  say(one.mode === 'slow' ? 'slow-clap' : 'clap', at, chance()); one.t = 0
  if (--one.n <= 0) one.mode = 'watch'
}
function act(one: Gift, at: Vec3, { say }: Sense) {
  if (one.mode === 'bow') { one.pitch = Math.sin(Math.min(1, one.t / 1.3) * Math.PI) * 0.55; if (one.t > 1.3) { one.n = 3; one.pitch = 0; now(one, 'work'); say('tada', at) } return }
  if (one.mode !== 'work') now(one, 'work')
  one.roll = Math.sin(one.age * 1.9) * 0.06 * (one.n / 3); one.pitch = Math.cos(one.age * 1.4) * 0.03
}
/** The pumpkin has somebody in there. */
function swallowed(one: Gift, body: Body, { things }: Sense) {
  const food = things.find(({ gift }) => gift?.key === one.prey)
  if (food?.gift?.hid) { food.body.at = [...body.at]; food.body.v = [0, 0, 0]; food.body.rest = 1 } else one.prey = null
}
function spit(one: Gift, body: Body, { things, eyes, say }: Sense) {
  const food = things.find(({ gift }) => gift?.key === one.prey), a = yawOf(body.at, eyes)
  one.yaw = a; one.k = 1; now(one, 'sit'); one.cool = 5; one.prey = null; say('burp', body.at)
  if (!food?.gift) return
  food.gift.hid = false; food.gift.age = 0; if (food.gift.id === 'duck') now(food.gift, 'air')
  food.body.at = [body.at[0] + Math.sin(a) * 0.2, body.at[1] + 0.1, body.at[2] + Math.cos(a) * 0.2]; shoo(food.body, [Math.sin(a) * 1.9, 2.7, Math.cos(a) * 1.9])
}
function flurry(one: Gift, at: Vec3, { say, chance }: Sense) {
  if (one.t > 5) { now(one, 'roll'); return }
  if (chance() < 0.55) { const a = chance() * TAU, r = 0.25 + chance() * 1.1; say('snow', [at[0] + Math.sin(a) * r, at[1] + 0.6 + chance() * 0.6, at[2] + Math.cos(a) * r]) }
}
function stare(one: Gift, at: Vec3, to: Vec3, most: number, { dt, say }: Sense) {
  const want = yawOf(at, to) - one.yaw
  one.look = turnTo(one.look, want, most)
  const tilt = one.mode === 'ask' ? Math.sin(Math.min(1, one.t / 1.7) * Math.PI) * 0.75 * (one.n || 1) : 0
  one.roll += (tilt - one.roll) * Math.min(1, dt * 9)
  // Asked once, it asks back twice.
  if (one.mode === 'ask' && one.t > 0.85) { now(one, 'still'); say('hoo', at, 2) }
}
function inside(one: Gift, at: Vec3, { say }: Sense) {
  if (one.mode !== 'answer') { one.lift = 0; if (one.n > 0 && one.t > 0.75) { now(one, 'answer'); one.n++ } return }
  const beat = 0.24, u = one.t / beat
  one.lift = one.n > 0 ? Math.sin(Math.min(1, u) * Math.PI) * 0.014 : 0; one.roll = one.n > 0 ? Math.sin(u * 9) * 0.04 : 0
  if (one.t < beat) return
  one.t = 0
  if (one.n > 0) { say('answer', at, one.n); one.n-- } else { one.mode = 'shut'; one.cool = 0.4; one.n = 0; one.roll = 0 }
}
function step(one: Gift, body: Body, sense: Sense, yaw: number) {
  const ok = walk(one, body, sense, yaw, 0.5, SURPRISES.robot.radius)
  one.lift = Math.abs(Math.sin(one.age * 8)) * 0.018; one.roll = Math.sin(one.age * 8) * 0.11
  if (Math.floor(one.age * 8 / Math.PI) !== Math.floor((one.age - sense.dt) * 8 / Math.PI)) sense.say('step', body.at)
  return ok
}

// ----- from outside -----
const tick = (one: Gift, dt: number) => { one.age += dt; one.t += dt; one.squash = Math.max(0, one.squash - dt * 4); if (one.id === 'card') one.k = Math.max(0, one.k - dt * 5) }
/** One that is nobody's just now, for a frame. */
export function live(one: Gift, body: Body, sense: Sense) {
  tick(one, sense.dt); body.squash = Math.max(0, body.squash - sense.dt * 5)
  if (!one.hid) LIVES[one.id].loose(one, body, sense)
}
/** One in a hand, for a frame. `at` is its own middle. */
export function carry(one: Gift, at: Vec3, sense: Sense) { tick(one, sense.dt); LIVES[one.id].held?.(one, at, sense) }
export const trick = (one: Gift, at: Vec3, sense: Sense): Vec3 | null => LIVES[one.id].trick(one, at, sense) ?? null
export function freed(one: Gift, body: Body, sense: Sense) { one.t = 0; LIVES[one.id].freed?.(one, body, sense) }
export function taken(one: Gift, at: Vec3, sense: Sense) { one.given = null; one.lift = 0; LIVES[one.id].taken?.(one, at, sense); one.t = 0 }
/** How near the opening of a hat something has to come to go back in. */
export const SWALLOWS = 0.13
/** The hat that it has just fallen into, or none. */
export function homeward(one: Gift, body: Body, { hats }: Pick<Sense, 'hats'>) {
  if (one.age < 0.9 || one.hid || body.rest >= 1 || long(body.v) < 0.05) return null
  return hats.find(({ at, up }) => { const d = sub(body.at, at); return long(d) < SWALLOWS && dot(body.v, up) < 0.4 }) ?? null
}
