// Walking (Conductor resonance-worlds t-014). A body goes where it is sent, and
// its feet stay where they were put down until it is their turn: so the same few
// lines walk ahead, step aside, turn on the spot and come to rest. Pure.
import { B, LEFT, RIGHT, S, arm, atEase, blend, body } from './pose.ts'
import type { Pose, Side, Triple } from './pose.ts'
import { HIP, HIP_ELBOW } from './moves.ts'
import type { Slug } from './moves.ts'
import type { Point, Spot } from './booth.ts'

type Gait = { stride: number; hips: number; bounce: number; arms: number }
export const GAIT: Record<Slug, Gait> = {
  // Serendipity all but skips; Sabrina takes her time, and her hips take the rest.
  serendipity: { stride: 0.64, hips: 0.7, bounce: 1.5, arms: 1.25 },
  sabrina: { stride: 0.54, hips: 1.7, bounce: 0.6, arms: 0.8 },
}
/** Half of what lies between her ankles as she stands. */
const HALF = 0.09
/** A foot this far from where it belongs, in metres, is moved. */
const OFF = 0.055
const smooth = (t: number) => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x) }
const turnTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from))
type Foot = { x: number; z: number; yaw: number; from: Spot | null; at: number; /** How far it turns in this step, the same way round to the end. */ by: number; /** Its heel as it left the ground, and seconds since it came down. */ heel: number; down: number }

export class Walker {
  x = 0; z = 0; yaw = 0
  /** How much of her is walking, 0 to 1; the rest is whatever else she does. */
  moving = 0
  /** Metres a second. */
  speed = 0
  private readonly gait: Gait
  private readonly feet: [Foot, Foot] = [0, 1].map(() => ({ x: 0, z: 0, yaw: 0, from: null, at: 0, by: 0, heel: 0, down: 1 })) as [Foot, Foot]
  private route: Point[] = []
  private end: Spot = { x: 0, z: 0, yaw: 0 }
  private vx = 0; private vz = 0; private spin = 0
  private last: Side = RIGHT
  /** The hand on her hip, and how far it has got there. */
  private rest: Side = LEFT
  private onHip = 0
  private step = 0.48
  private readonly own: Pose = atEase()
  /** Where her feet were last seen, from where they belong: out, ahead and turned, left then right. */
  private readonly seen = [[0, 0, 0], [0, 0, 0]] as [[number, number, number], [number, number, number]]

  constructor(slug: Slug) { this.gait = GAIT[slug] }
  /** There at once, both feet down. */
  place({ x, z, yaw }: Spot) {
    this.x = x; this.z = z; this.yaw = yaw; this.end = { x, z, yaw }; this.route = []; this.vx = this.vz = this.spin = this.speed = this.moving = 0
    for (const side of [LEFT, RIGHT] as const) { const foot = this.feet[side], home = this.home(side, x, z, yaw); Object.assign(foot, home, { from: null, at: 0 }) }
  }
  go(by: readonly Point[], end: Spot) {
    if (this.idle) this.stand()
    this.route = by.map(p => [...p] as Point); this.end = { ...end }
    if (this.onHip < 0.05) this.rest = end.x < this.x ? RIGHT : LEFT
  }
  /** Turns to something without going anywhere. */
  face(yaw: number) { if (this.idle) this.stand(); this.end.yaw = yaw }
  /** Nothing holds her feet: they are whatever the dance makes of them. */
  private get idle() { return this.arrived && !this.feet.some(f => f.from) }
  get goal(): Readonly<Spot> { return this.end }
  get arrived() { return !this.route.length && Math.hypot(this.end.x - this.x, this.end.z - this.z) < 0.03 && Math.abs(turnTo(this.yaw, this.end.yaw)) < 0.05 }
  /** Metres still to go. */
  get left() { let sum = 0, x = this.x, z = this.z; for (const [a, b] of [...this.route, [this.end.x, this.end.z] as const]) { sum += Math.hypot(a - x, b - z); x = a; z = b } return sum }

  private home(side: Side, x: number, z: number, yaw: number) { const out = side === LEFT ? -HALF : HALF; return { x: x + Math.cos(yaw) * out, z: z - Math.sin(yaw) * out, yaw } }
  /** Sets out from wherever a dance has left her feet. */
  private stand() {
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw)
    for (const side of [LEFT, RIGHT] as const) {
      const [out, ahead, turn] = this.seen[side], right = side === LEFT ? -out : out, home = this.home(side, this.x, this.z, this.yaw)
      Object.assign(this.feet[side], { x: home.x + right * cos + ahead * sin, z: home.z - right * sin + ahead * cos, yaw: this.yaw + (side === LEFT ? -turn : turn), from: null, at: 0 })
    }
    this.moving = Math.max(this.moving, 0.001)
  }

  /** `beat` is how long one step takes, in seconds, if there is something to keep time to. */
  update(seconds: number, beat: number | null) {
    const dt = Math.min(0.1, Math.max(0, seconds)), { gait, end } = this
    if (!dt) return
    // Two steps a beat to a slow song, one to a quick one, and always at a walk.
    let step = beat ?? 0.5
    while (step > 0.66) step /= 2
    while (step < 0.36) step *= 2
    this.step += (step - this.step) * Math.min(1, dt * 4)
    while (this.route.length && Math.hypot(this.route[0]![0] - this.x, this.route[0]![1] - this.z) < 0.34) this.route.shift()
    const [tx, tz] = this.route[0] ?? [end.x, end.z], dx = tx - this.x, dz = tz - this.z, far = Math.hypot(dx, dz), left = this.left
    const most = Math.min(1.35, gait.stride / this.step), pace = left < 0.012 ? 0 : Math.min(most, 0.16 + left * 1.5), k = 1 - Math.exp(-dt / 0.16)
    if (far > 1e-4) { this.vx += (dx / far * pace - this.vx) * k; this.vz += (dz / far * pace - this.vz) * k }
    if (!pace) { this.vx = this.vz = 0; this.x = end.x; this.z = end.z }
    // Never past where she is going.
    const long = Math.hypot(this.vx, this.vz) * dt, share = !this.route.length && long > far ? far / long : 1
    this.x += this.vx * dt * share; this.z += this.vz * dt * share; this.speed = Math.hypot(this.vx, this.vz)
    // Ahead along the way, unless it is only a step aside.
    const aside = left < 0.75 && !this.route.length, want = aside || this.speed < 0.2 ? turnTo(this.yaw, end.yaw) : turnTo(this.yaw, Math.atan2(this.vx, this.vz)), quick = Math.max(-3.4, Math.min(3.4, want * 4.5))
    this.spin += (quick - this.spin) * (1 - Math.exp(-dt / 0.12)); this.yaw += this.spin * dt
    if (!pace && Math.abs(want) < 0.02) { this.yaw = end.yaw; this.spin = 0 }
    this.walk(dt)
    this.onHip += ((gait.hips > 1 && left > 1.2 ? 1 : 0) - this.onHip) * (1 - Math.exp(-dt / 0.2))
    const busy = !this.arrived || this.feet.some(f => f.from)
    this.moving = Math.max(0, Math.min(1, this.moving + (busy ? dt / 0.22 : -dt / 0.3)))
    if (!this.moving) this.yaw = Math.atan2(Math.sin(this.yaw), Math.cos(this.yaw))
  }
  private walk(dt: number) {
    const { feet, step } = this
    for (const side of [LEFT, RIGHT] as const) {
      const foot = feet[side]
      if (!foot.from) { foot.down += dt; continue }
      foot.at = Math.min(1, foot.at + dt / step)
      // Down where she will be in the middle of the other foot's turn.
      const ahead = (1 - foot.at) * step + step * 0.5, near = this.route.length ? 1 : Math.min(1, this.left / Math.max(0.001, this.speed * ahead))
      const goal = this.home(side, this.x + this.vx * ahead * near, this.z + this.vz * ahead * near, this.yaw + this.spin * ahead * 0.6), go = smooth(foot.at)
      foot.x = foot.from.x + (goal.x - foot.from.x) * go; foot.z = foot.from.z + (goal.z - foot.from.z) * go; foot.by += turnTo(foot.from.yaw + foot.by, goal.yaw); foot.yaw = foot.from.yaw + foot.by * go
      if (foot.at === 1) { foot.from = null; foot.down = 0 }
    }
    if (feet.some(f => f.from)) return
    const off = ([LEFT, RIGHT] as const).map(side => { const h = this.home(side, this.x, this.z, this.yaw), f = feet[side]; return Math.hypot(f.x - h.x, f.z - h.z) + Math.abs(turnTo(f.yaw, h.yaw)) * 0.16 })
    // One after the other on the way; whichever is further off when it is only to settle.
    const next: Side = this.speed > 0.35 ? (this.last === LEFT ? RIGHT : LEFT) : off[LEFT]! > off[RIGHT]! ? LEFT : RIGHT, rest = this.arrived
    if (off[next]! > (rest ? 0.012 : OFF) || this.speed > 0.35) { const f = feet[next]; f.from = { x: f.x, z: f.z, yaw: f.yaw }; f.at = f.by = 0; this.last = next }
  }

  /** Lays the walk over a pose as far as she is walking. `leg` is the height of her hips in metres, which poses are measured in. */
  draw(pose: Pose, leg: number) {
    if (this.moving) this.lay(pose, leg)
    for (const side of [LEFT, RIGHT] as const) this.seen[side] = [pose[S('fx', side)]! * leg, pose[S('fz', side)]! * leg, pose[S('fYaw', side)]! - 0.05]
  }
  private lay(pose: Pose, leg: number) {
    const { own, gait, feet } = this, sin = Math.sin(this.yaw), cos = Math.cos(this.yaw), much = smooth(this.moving), fast = Math.min(1, this.speed / 0.9)
    atEase(own)
    let sway = 0, dip = 0
    for (const side of [LEFT, RIGHT] as const) {
      const f = feet[side], h = this.home(side, this.x, this.z, this.yaw), dx = f.x - h.x, dz = f.z - h.z, out = (dx * cos - dz * sin) * (side === LEFT ? -1 : 1), ahead = dx * sin + dz * cos, up = f.from ? Math.sin(Math.PI * f.at) : 0
      own[S('fx', side)] = out / leg; own[S('fz', side)] = ahead / leg; own[S('fy', side)] = up * (0.045 + 0.05 * fast) / leg
      own[S('fYaw', side)] = turnTo(this.yaw, f.yaw) * (side === LEFT ? -1 : 1) + 0.05
      // The heel leaves first and comes down first.
      if (!f.from) f.heel = 0.55 * smooth((-ahead - 0.1) / 0.2)
      own[S('fPitch', side)] = f.from ? f.heel * (1 - smooth(f.at * 2.2)) + fast * (0.4 * Math.max(0, Math.sin(Math.PI * Math.min(1, f.at * 1.8))) - 0.28 * smooth((f.at - 0.6) / 0.35)) : Math.max(0, f.heel) - 0.28 * fast * (1 - smooth(f.down / 0.09))
      if (f.from) { sway += (side === LEFT ? -1 : 1) * up; dip = Math.cos(2 * Math.PI * f.at) }
    }
    const swing = (own[S('fz', RIGHT)]! - own[S('fz', LEFT)]!) * gait.arms
    body(own, { px: 0.022 * gait.hips * sway, pRoll: -0.075 * gait.hips * sway * (0.3 + 0.7 * fast), py: -0.022 - 0.014 * gait.bounce * dip * fast, pYaw: 0.35 * swing * gait.hips * 0.5, cYaw: -0.3 * swing, cPitch: 0.03 * fast, cRoll: 0.03 * gait.hips * sway, hYaw: 0, hRoll: 0.03 * sway, smile: 0.6 })
    // One hand on her hip while there is some way to go.
    for (const side of [LEFT, RIGHT] as const) {
      const hip = side === this.rest ? this.onHip : 0, free: Triple = [0.22, -0.84, 0.12 + (side === LEFT ? 0.75 : -0.75) * swing], mixed = (a: Triple, b: Triple): Triple => [a[0] + (b[0] - a[0]) * hip, a[1] + (b[1] - a[1]) * hip, a[2] + (b[2] - a[2]) * hip]
      arm(own, side, mixed(free, HIP), mixed([0.4, -0.2, -0.9], HIP_ELBOW), 0.1 * (1 - hip))
    }
    blend(pose, own, much)
    // Feet are down where they are down, however much of the rest has begun to do something else.
    if (this.feet.some(f => f.from) || !this.arrived) for (const side of [LEFT, RIGHT] as const) for (const name of ['fx', 'fz', 'fYaw'] as const) pose[S(name, side)] = own[S(name, side)]!
  }
}
