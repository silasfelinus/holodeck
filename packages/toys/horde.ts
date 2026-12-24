// The horde: everything Slim City ever recalled is back, on its own feet, and wants a
// refund. Wind-up teeth hop, jacks lurch about in their boxes, and what was filled with
// gas floats. None of them is alive, and all of them come apart like cartoons. They only
// come when somebody asks for them, to try a weapon on; how far that went is the
// weapon's score. Pure numbers; the client draws them and says what hit them.
import { chances } from './world.ts'
import type { Vec3, World } from './world.ts'
import type { Target } from './balls.ts'

export type FoeKind = 'teeth' | 'jack' | 'gasbag' | 'boss'
export type Foe = {
  id: number; kind: FoeKind
  /** Feet, and which way they face. */
  at: Vec3; yaw: number
  hp: number
  /** Seconds since they turned up, and where they are in a hop, 0 to 1. */
  age: number; hop: number
  /** Just hit, counting down from 1; and knocked this way. */
  sore: number; knock: Vec3
  /** The way round something that they are trying. */
  side: 1 | -1
  /** Where a gasbag bobs, above its owner's floor. */
  high: number
  /** Thrown into the air, and how fast it still goes up; null while it is on its feet. */
  up: number | null
}
export const FOES: Readonly<Record<FoeKind, { name: string; hp: number; radius: number; speed: number; points: number; high: number }>> = {
  teeth: { name: 'Chatterbox', hp: 1, radius: 0.27, speed: 2.1, points: 50, high: 0.27 },
  jack: { name: 'Jack', hp: 3, radius: 0.4, speed: 1.35, points: 120, high: 0.5 },
  gasbag: { name: 'Gasbag', hp: 1, radius: 0.36, speed: 1.5, points: 80, high: 0 },
  boss: { name: 'The Smile', hp: 16, radius: 0.95, speed: 1.05, points: 1000, high: 0.95 },
}
export const HORDE = { hearts: 5, live: 12, near: 0.85, rest: 3.2, combo: 2.6, far: [9, 14] as const, strays: 26 }
export type HordeEvent =
  | { kind: 'wave'; wave: number }
  | { kind: 'arrives'; foe: Foe }
  | { kind: 'ouch'; foe: Foe; at: Vec3; points: number }
  | { kind: 'done'; foe: Foe; at: Vec3; points: number; combo: number }
  | { kind: 'bitten'; foe: Foe; hearts: number }
  | { kind: 'heart'; hearts: number }
  | { kind: 'over'; score: number; wave: number }

/** Who comes in this wave, in what order. */
export function waveOf(wave: number, roll: () => number): FoeKind[] {
  const many = Math.min(26, 4 + wave * 2), list: FoeKind[] = []
  for (let i = 0; i < many; i++) { const r = roll(); list.push(wave > 2 && r < 0.12 + wave * 0.015 ? 'jack' : wave > 1 && r > 0.72 ? 'gasbag' : 'teeth') }
  if (wave % 4 === 0) list.splice(Math.floor(many / 2), 0, 'boss')
  return list
}
/** Where the middle of one is. */
export const middle = (foe: Foe): Vec3 => [foe.at[0], foe.at[1] + FOES[foe.kind].high, foe.at[2]]

export class Horde {
  on = false
  wave = 0; score = 0; hearts = HORDE.hearts; combo = 0; best = 0
  readonly foes: Foe[] = []
  private waiting: FoeKind[] = []
  private rest = 0
  private gap = 0
  private sinceKill = 9
  private next = 1
  private facing = 0
  private roll: () => number = chances(1)

  /** Waves come from ahead at first, whichever way that is now. */
  start(seed: number, facing: number) {
    this.on = true; this.wave = 0; this.score = 0; this.hearts = HORDE.hearts; this.combo = this.best = 0
    this.foes.length = 0; this.waiting = []; this.rest = 1.2; this.gap = 0; this.sinceKill = 9; this.facing = facing; this.roll = chances(seed)
  }
  /** Called off: what was scored until then still counts. */
  stop(): HordeEvent[] { if (!this.on) return []; this.on = false; this.foes.length = 0; this.waiting = []; return [{ kind: 'over', score: this.score, wave: this.wave }] }
  targets(): Target[] { return this.foes.map(foe => ({ id: foe.id, at: middle(foe), radius: FOES[foe.kind].radius * 1.12 })) }

  /** Somebody was hit, this hard. `trick` is how good a shot it was: a ball off two walls is 3. */
  hit(id: number, power: number, way: Vec3, trick = 1): HordeEvent[] {
    const foe = this.foes.find(one => one.id === id)
    if (!foe || !this.on) return []
    const { points, high } = FOES[foe.kind], at: Vec3 = [foe.at[0], foe.at[1] + high, foe.at[2]], light = foe.kind === 'boss' ? 0.4 : 1
    foe.hp -= power; foe.sore = 1
    foe.knock = [way[0] * 5 * light, 0, way[2] * 5 * light]
    if (foe.hp > 0) { const won = Math.round(points * 0.1) * trick; this.score += won; return [{ kind: 'ouch', foe, at, points: won }] }
    this.foes.splice(this.foes.indexOf(foe), 1)
    this.combo = this.sinceKill < HORDE.combo ? this.combo + 1 : 1; this.best = Math.max(this.best, this.combo); this.sinceKill = 0
    const won = points * trick * (1 + Math.min(4, Math.floor(this.combo / 5)))
    this.score += won
    return [{ kind: 'done', foe, at, points: won, combo: this.combo }]
  }
  /** Up it goes, off a trampoline, and it does not like where it comes down. */
  fling(id: number, up: number, way: Vec3) {
    const foe = this.foes.find(one => one.id === id)
    if (!foe || foe.up !== null || foe.kind === 'gasbag') return false
    foe.up = foe.kind === 'boss' ? up * 0.5 : up; foe.knock = [way[0], 0, way[2]]
    return true
  }
  /** `eyes` is who they are after, and `tall` how high those are above their own floor. */
  step(seconds: number, eyes: Vec3, tall: number, world: World): HordeEvent[] {
    if (!this.on) return []
    const dt = Math.min(0.05, Math.max(0, seconds)), events: HordeEvent[] = [], floor = eyes[1] - tall
    this.sinceKill += dt
    if (this.sinceKill >= HORDE.combo) this.combo = 0
    if (!this.foes.length && !this.waiting.length) {
      if ((this.rest -= dt) <= 0) {
        this.wave++; this.waiting = waveOf(this.wave, this.roll); this.rest = HORDE.rest; this.gap = 0
        // The Smile coughs one up on its way out.
        if (this.wave % 4 === 1 && this.wave > 1 && this.hearts < HORDE.hearts) { this.hearts++; events.push({ kind: 'heart', hearts: this.hearts }) }
        events.push({ kind: 'wave', wave: this.wave })
      }
    }
    if (this.waiting.length && this.foes.length < Math.min(HORDE.live, 3 + this.wave) && (this.gap -= dt) <= 0) {
      const kind = this.waiting[0]!, at = this.doorstep(eyes, floor, world, kind)
      this.gap = Math.max(0.15, 1.1 - this.wave * 0.07)
      if (at) { this.waiting.shift(); const foe: Foe = { id: this.next++, kind, at, yaw: Math.atan2(eyes[0] - at[0], eyes[2] - at[2]), hp: FOES[kind].hp + (kind === 'boss' ? this.wave * 2 : kind === 'gasbag' ? 0 : Math.floor(this.wave / 5)), age: 0, hop: this.roll(), sore: 0, knock: [0, 0, 0], side: this.roll() < 0.5 ? 1 : -1, high: 1 + this.roll() * 0.9, up: null }; this.foes.push(foe); events.push({ kind: 'arrives', foe }) }
    }
    // Without end it gets worse, so that everybody is had in the end.
    const quick = 1 + this.wave * 0.07
    for (const foe of [...this.foes]) {
      if (foe.up !== null) {
        foe.age += dt; foe.hop = 0.5; foe.yaw += dt * 9; foe.up -= 9 * dt
        const to: Vec3 = [foe.at[0] + foe.knock[0] * dt, foe.at[1] + foe.up * dt, foe.at[2] + foe.knock[2] * dt], wall = world.trace([foe.at[0], foe.at[1] + 0.4, foe.at[2]], [to[0], foe.at[1] + 0.4, to[2]], 0.25), ground = world.under(foe.at[0], foe.at[2], foe.at[1] + 0.2)
        if (wall) foe.knock = [-foe.knock[0], 0, -foe.knock[2]]; else { foe.at[0] = to[0]; foe.at[2] = to[2] }
        foe.at[1] = Math.max(ground, to[1])
        if (foe.up > 0 || to[1] > ground) continue
        // A fall is nobody's shot: it hurts, and scores nothing.
        foe.up = null; const kept = this.score
        events.push(...this.hit(foe.id, 2, [0, 0, 0])); this.score = kept
        continue
      }
      this.walk(foe, dt, eyes, floor, world, quick)
      const dx = eyes[0] - foe.at[0], dz = eyes[2] - foe.at[2], far = Math.hypot(dx, dz), up = Math.abs(foe.at[1] - floor)
      // Left behind by somebody who flies: they turn up again nearer by.
      if (far > HORDE.strays) { const at = this.doorstep(eyes, floor, world, foe.kind); if (at) { foe.at = at; foe.age = 0 } }
      if (far < HORDE.near + FOES[foe.kind].radius && up < 2.4) {
        this.hearts -= foe.kind === 'boss' ? 2 : 1; this.combo = 0
        if (foe.kind === 'boss') { foe.knock = [-dx / (far || 1) * 11, 0, -dz / (far || 1) * 11]; foe.sore = 1 } else this.foes.splice(this.foes.indexOf(foe), 1)
        events.push({ kind: 'bitten', foe, hearts: Math.max(0, this.hearts) })
        if (this.hearts <= 0) { events.push(...this.stop()); break }
      }
    }
    return events
  }
  private walk(foe: Foe, dt: number, eyes: Vec3, floor: number, world: World, quick: number) {
    const { speed, radius } = FOES[foe.kind], floats = foe.kind === 'gasbag'
    foe.age += dt; foe.sore = Math.max(0, foe.sore - dt * 2.6)
    foe.hop = (foe.hop + dt * (foe.kind === 'teeth' ? 3.1 : foe.kind === 'boss' ? 1.1 : 1.5) * quick) % 1
    const dx = eyes[0] - foe.at[0], dz = eyes[2] - foe.at[2], far = Math.hypot(dx, dz) || 1, turn = Math.atan2(dx, dz), step = speed * quick * dt * (foe.sore > 0.4 ? 0 : 1) * (foe.age < 0.5 ? foe.age * 2 : 1)
    foe.yaw += Math.atan2(Math.sin(turn - foe.yaw), Math.cos(turn - foe.yaw)) * Math.min(1, dt * 6)
    const chest = foe.at[1] + Math.max(0.35, radius)
    let gone = false
    // Straight at them, or round whatever is in the way, first on the side that worked last.
    for (const off of [0, 0.6 * foe.side, 1.25 * foe.side, -0.6 * foe.side, -1.25 * foe.side, 2 * foe.side]) {
      const a = turn + off, x = Math.sin(a), z = Math.cos(a), look = Math.min(far, radius + 0.5)
      if (world.trace([foe.at[0], chest, foe.at[2]], [foe.at[0] + x * look, chest, foe.at[2] + z * look], Math.min(0.3, radius))) continue
      if (off * foe.side < 0) foe.side = foe.side === 1 ? -1 : 1
      foe.at[0] += x * step; foe.at[2] += z * step; gone = true
      break
    }
    if (!gone) foe.side = foe.side === 1 ? -1 : 1
    if (foe.sore > 0) {
      const push: Vec3 = [foe.knock[0] * foe.sore * dt, 0, foe.knock[2] * foe.sore * dt]
      if (!world.trace([foe.at[0], chest, foe.at[2]], [foe.at[0] + push[0], chest, foe.at[2] + push[2]], Math.min(0.3, radius))) { foe.at[0] += push[0]; foe.at[2] += push[2] }
    }
    if (floats) { const want = floor + foe.high + Math.sin(foe.age * 2.1 + foe.id) * 0.18; foe.at[1] += (want - foe.at[1]) * Math.min(1, dt * 1.6) }
    else { const ground = world.under(foe.at[0], foe.at[2], foe.at[1] + 0.6); foe.at[1] = ground > foe.at[1] ? ground : Math.max(ground, foe.at[1] - 7 * dt) }
  }
  /** Somewhere they can turn up: on the same floor, in sight, and further off the more room there is. */
  private doorstep(eyes: Vec3, floor: number, world: World, kind: FoeKind): Vec3 | null {
    const wide = this.wave < 3 ? 0.9 : this.wave < 6 ? 1.7 : Math.PI, tight = FOES[kind].radius
    let best: Vec3 | null = null, most = 2.4
    for (let i = 0; i < 9; i++) {
      const a = this.facing + (this.roll() * 2 - 1) * wide, want = HORDE.far[0] + this.roll() * (HORDE.far[1] - HORDE.far[0]), x = Math.sin(a), z = Math.cos(a), from: Vec3 = [eyes[0], floor + 0.9, eyes[2]]
      const wall = world.trace(from, [from[0] + x * want, from[1], from[2] + z * want], 0.35), far = wall ? wall.at * want - tight - 0.3 : want
      if (far <= most) continue
      const px = eyes[0] + x * far, pz = eyes[2] + z * far, ground = world.under(px, pz, floor + 1)
      if (Math.abs(ground - floor) > 1 && kind !== 'gasbag') continue
      most = far; best = [px, kind === 'gasbag' ? floor + 1.4 : ground, pz]
      if (!wall) break
    }
    return best
  }
}
