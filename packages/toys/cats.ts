// The cat bazooka. Nine cats, all of them volunteers. A cat that is fired enjoys it,
// turns over in the air as they do, and always comes down on its feet; it rides whoever
// it lands on until that is no fun any more, and then strolls back and climbs in again. Nothing
// here can hurt a cat: there is no rule for it, and there is not going to be one.
import { add, chances, dot, long, reflect, sub } from './world.ts'
import type { Vec3, World } from './world.ts'
import type { Target } from './balls.ts'
import { round } from './contact.ts'
import type { Solid } from './contact.ts'
import { CAT } from './stuff.ts'

export const CATS = { lives: 9, speed: 15, weight: 10, radius: 0.17, rides: 2.2, claws: 0.3, walks: 2.1, trots: 4.4, bored: 14, hops: 0.5, reach: 1.1 }
export const COATS = ['#f08a2c', '#2d2735', '#f3ead6', '#8b8794', '#b5703a', '#5b6b8c', '#e7c07a', '#3f8f7a', '#d56aa0'] as const
export type CatDoes = 'in' | 'fly' | 'ride' | 'land' | 'walk' | 'hop'
export type Cat = {
  id: number; does: CatDoes; at: Vec3; v: Vec3; yaw: number
  /** Turning over: how far, and it is the right way up again by the time it lands. */
  roll: number
  /** Seconds at what it does now, and since it left. */
  since: number; out: number
  /** Who it rides, and where on them. */
  on: number; next: number
  /** One of nine at once: brighter, and it hits harder. */
  star: boolean
}
export type CatEvent =
  | { kind: 'bounce' | 'feet' | 'meow' | 'home' | 'off'; cat: Cat; at: Vec3 }
  | { kind: 'grab' | 'claw' | 'swat'; cat: Cat; target: number; at: Vec3; way: Vec3; power: number }

export class Cats {
  readonly list: Cat[] = Array.from({ length: CATS.lives }, (_, id): Cat => ({ id, does: 'in', at: [0, 0, 0], v: [0, 0, 0], yaw: 0, roll: 0, since: 0, out: 0, on: 0, next: 0, star: false }))
  private turn = 0
  private readonly chance: () => number
  constructor(seed = 1) { this.chance = chances(seed) }
  /** How many are in the barrel. */
  get in() { return this.list.filter(cat => cat.does === 'in').length }
  get out() { return CATS.lives - this.in }
  /** The next cat that is in, or null when all of them are out. */
  fire(from: Vec3, way: Vec3, carried: Vec3 = [0, 0, 0], star = false): Cat | null {
    for (let i = 0; i < CATS.lives; i++) {
      const cat = this.list[(this.turn + i) % CATS.lives]!
      if (cat.does !== 'in') continue
      this.turn = (this.turn + i + 1) % CATS.lives
      Object.assign(cat, { does: 'fly', at: [...from], v: add(carried, way, CATS.speed), yaw: Math.atan2(way[0], way[2]), roll: 0, since: 0, out: 0, on: 0, next: 0, star } satisfies Partial<Cat>)
      return cat
    }
    return null
  }
  /** Everybody back in at once, for when the bazooka goes. */
  clear() { for (const cat of this.list) cat.does = 'in' }
  private readonly bodies = new WeakMap<Cat, Solid>()
  private heart(cat: Cat): Vec3 { return [cat.at[0], cat.at[1] + (cat.does === 'fly' ? 0 : CATS.radius), cat.at[2]] }
  private body(cat: Cat): Solid {
    let one = this.bodies.get(cat)
    if (!one) this.bodies.set(cat, one = round(this.heart(cat), cat.v, CATS.radius, CAT.weight, { springs: CAT.springs, voice: 'soft', kin: 'cat', met: () => { if (cat.does === 'fly') { cat.at = [...one!.ends[0].at]; cat.v = [...one!.ends[0].v] } } }))
    return one
  }
  /** As the other toys meet them, after a step: one in the air is turned aside a little, one that walks goes on and bats
   *  whatever is in its way. None of it hurts, and none of them minds another cat or the bazooka. */
  solids(): Solid[] {
    const out: Solid[] = []
    for (const cat of this.list) {
      if (cat.does !== 'fly' && cat.does !== 'walk' && cat.does !== 'land') { this.bodies.delete(cat); continue }
      const flies = cat.does === 'fly', one = this.body(cat)
      const [end] = one.ends
      end.at = this.heart(cat); one.firm = !flies
      const pace = cat.does === 'walk' ? CATS.walks : 0
      end.v = flies ? [...cat.v] : [Math.sin(cat.yaw) * pace, 0, Math.cos(cat.yaw) * pace]
      out.push(one)
    }
    return out
  }
  /** `home` is the mouth of the barrel, or where the bazooka lies; null while it is nowhere. */
  step(seconds: number, world: World, targets: readonly Target[], home: Vec3 | null, floor: number): CatEvent[] {
    const events: CatEvent[] = [], dt = Math.min(0.05, Math.max(0, seconds))
    for (const cat of this.list) {
      if (cat.does === 'in') continue
      if (cat.does === 'fly') this.body(cat)
      cat.since += dt; cat.out += dt
      if (cat.does === 'fly') this.fly(cat, dt, world, targets, events)
      else if (cat.does === 'ride') this.ride(cat, dt, targets, events)
      else if (cat.does === 'land') { if (cat.since > 0.28) this.now(cat, 'walk') }
      else if (cat.does === 'walk') this.walk(cat, dt, world, targets, home, floor, events)
      else if (home) {
        // Up and in, in one go.
        const k = Math.min(1, cat.since / CATS.hops), from = cat.v
        cat.at = [from[0] + (home[0] - from[0]) * k, from[1] + (home[1] - from[1]) * k + Math.sin(k * Math.PI) * 0.35, from[2] + (home[2] - from[2]) * k]
        cat.yaw = Math.atan2(home[0] - from[0], home[2] - from[2])
        if (k >= 1) { this.now(cat, 'in'); events.push({ kind: 'home', cat, at: cat.at }) }
      } else { cat.at = [cat.at[0], world.under(cat.at[0], cat.at[2], cat.at[1] + 0.2), cat.at[2]]; this.now(cat, 'walk') }
    }
    return events
  }
  private now(cat: Cat, does: CatDoes) { cat.does = does; cat.since = 0; cat.next = 0 }
  private fly(cat: Cat, dt: number, world: World, targets: readonly Target[], events: CatEvent[]) {
    cat.v[1] -= CATS.weight * dt
    const to = add(cat.at, cat.v, dt), way = sub(to, cat.at), wall = world.trace(cat.at, to, CATS.radius)
    // The faster it falls, the nearer it is to being the right way up.
    cat.roll += (cat.v[1] > -1.5 ? 9 : 3) * dt
    if (cat.v[1] < -1) { const flat = Math.round(cat.roll / (Math.PI * 2)) * Math.PI * 2; cat.roll += (flat - cat.roll) * Math.min(1, dt * 9) }
    for (const target of targets) {
      const d = sub(target.at, cat.at), square = dot(way, way) || 1, k = Math.max(0, Math.min(1, dot(d, way) / square)), miss = long(sub(d, [way[0] * k, way[1] * k, way[2] * k]))
      if (miss > target.radius + CATS.radius * 1.6) continue
      cat.on = target.id; cat.roll = 0; this.now(cat, 'ride')
      const l = long(cat.v) || 1
      events.push({ kind: 'grab', cat, target: target.id, at: add(cat.at, way, k), way: [cat.v[0] / l, cat.v[1] / l, cat.v[2] / l], power: cat.star ? 3 : 1 })
      return
    }
    if (!wall) { cat.at = to; return }
    cat.at = add(wall.point, wall.normal, 0.003)
    if (wall.normal[1] > 0.55) { cat.at = [cat.at[0], cat.at[1] - CATS.radius, cat.at[2]]; cat.roll = 0; cat.yaw = Math.atan2(cat.v[0], cat.v[2]); cat.v = [0, 0, 0]; this.now(cat, 'land'); events.push({ kind: 'feet', cat, at: cat.at }); return }
    // All four feet on the wall, and off it again.
    cat.v = reflect(cat.v, wall.normal, 0.5); cat.v[1] += 1.6; cat.yaw = Math.atan2(cat.v[0], cat.v[2])
    events.push({ kind: 'bounce', cat, at: wall.point })
  }
  private ride(cat: Cat, dt: number, targets: readonly Target[], events: CatEvent[]) {
    const mount = targets.find(target => target.id === cat.on)
    if (!mount || cat.since > CATS.rides) {
      const a = this.chance() * Math.PI * 2
      cat.v = [Math.sin(a) * 1.8, 3.2, Math.cos(a) * 1.8]; cat.yaw = a; this.now(cat, 'fly'); events.push({ kind: 'off', cat, at: cat.at })
      return
    }
    cat.at = [mount.at[0], mount.at[1] + mount.radius * 0.8, mount.at[2]]; cat.yaw += dt * 5
    if ((cat.next += dt) >= CATS.claws) { cat.next = 0; events.push({ kind: 'claw', cat, target: mount.id, at: cat.at, way: [Math.sin(cat.yaw), 0, Math.cos(cat.yaw)], power: cat.star ? 2 : 1 }) }
  }
  private walk(cat: Cat, dt: number, world: World, targets: readonly Target[], home: Vec3 | null, floor: number, events: CatEvent[]) {
    cat.next = Math.max(0, cat.next - dt)
    // Whoever comes too near on the way gets a paw.
    for (const target of targets) { const d = sub(target.at, cat.at); if (cat.next <= 0 && long(d) < target.radius + 0.42) { cat.next = 0.7; const l = Math.hypot(d[0], d[2]) || 1; events.push({ kind: 'swat', cat, target: target.id, at: cat.at, way: [d[0] / l, 0, d[2] / l], power: 1 }) } }
    if (this.chance() < dt * 0.12) events.push({ kind: 'meow', cat, at: cat.at })
    const ground = world.under(cat.at[0], cat.at[2], cat.at[1] + 0.45)
    cat.at[1] = ground > cat.at[1] ? ground : Math.max(ground, cat.at[1] - 6 * dt)
    if (!home) return
    const dx = home[0] - cat.at[0], dz = home[2] - cat.at[2], far = Math.hypot(dx, dz) || 1
    // Near enough: a hop. A cat that has been out too long, or is a floor away, knows another way in.
    if (cat.out > CATS.bored || (far < CATS.reach && home[1] - cat.at[1] < 3)) {
      if (cat.out > CATS.bored) cat.at = [home[0] + (this.chance() - 0.5) * 1.6, floor, home[2] + (this.chance() - 0.5) * 1.6]
      cat.v = [...cat.at]; this.now(cat, 'hop'); return
    }
    const want = Math.atan2(dx, dz), step = (far > 5 ? CATS.trots : CATS.walks) * dt
    for (const off of [0, 0.7, -0.7, 1.5, -1.5, 2.4]) {
      const a = want + off, x = Math.sin(a), z = Math.cos(a), eye: Vec3 = [cat.at[0], cat.at[1] + 0.3, cat.at[2]]
      if (world.trace(eye, [eye[0] + x * 0.5, eye[1], eye[2] + z * 0.5], 0.12)) continue
      cat.yaw += Math.atan2(Math.sin(a - cat.yaw), Math.cos(a - cat.yaw)) * Math.min(1, dt * 8)
      cat.at[0] += x * step; cat.at[2] += z * step
      return
    }
  }
}
