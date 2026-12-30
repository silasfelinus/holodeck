// How everybody on this beach moves (Conductor resonance-worlds t-033): what every bone of every
// performer (puppets.ts) does at any moment, from the beat, the tune and what hands have asked of
// them. Pure: node can make them dance and look.
import { smooth } from '../space-couch/sculpt.ts'
import type { BeachHearing } from './hearing.ts'
import { BAND, BINGO, CABANAS, MONSTERS, TOWER, boothPoint, BOOTH } from './plan.ts'
import type { MonsterId, Vec3 } from './plan.ts'
import * as p from './puppets.ts'
import type { Puppet } from './puppets.ts'
import type { KaijuPose } from './kaiju.ts'
import { Rig } from './rig.ts'

const TAU = Math.PI * 2
export const PERFORMERS = ['tsunamona', 'pompadorsal', 'crabigail', 'kickline', 'drummer', 'guitarist', 'bassist', 'saxophonist', 'lifeguard', 'caller', 'changing', 'crabs'] as const
export type Performer = typeof PERFORMERS[number]
export const PUPPETS: Readonly<Record<Performer, () => Puppet>> = { tsunamona: p.tsunamona, pompadorsal: p.pompadorsal, crabigail: p.crabigail, kickline: p.kickline, drummer: p.drummer, guitarist: p.guitarist, bassist: p.bassist, saxophonist: p.saxophonist, lifeguard: p.lifeguard, caller: p.caller, changing: p.changing, crabs: p.crabs }
const inBand = (who: keyof typeof BAND) => ({ at: boothPoint(BAND[who].at), yaw: BOOTH.yaw + BAND[who].yaw, size: 1.12 })
/** Where each of them stands, and how large the printer's dots on them are. */
export const PLACES: Readonly<Record<Performer, { at: Vec3; yaw: number; size: number; dots: number }>> = {
  ...(Object.fromEntries((Object.keys(MONSTERS) as MonsterId[]).map(id => [id, { at: MONSTERS[id].at, yaw: MONSTERS[id].yaw, size: MONSTERS[id].size, dots: 7 }])) as Record<MonsterId, { at: Vec3; yaw: number; size: number; dots: number }>),
  drummer: { ...inBand('drums'), dots: 1 }, guitarist: { ...inBand('guitar'), dots: 1 }, bassist: { ...inBand('bass'), dots: 1 }, saxophonist: { ...inBand('sax'), dots: 1 },
  lifeguard: { at: [TOWER.at[0] - 0.62, TOWER.high, TOWER.at[2] + 0.1], yaw: 0, size: 1, dots: 1 }, caller: { at: BINGO.caller, yaw: Math.PI, size: 1.15, dots: 1 }, changing: { at: [0, 0, 0], yaw: 0, size: 1, dots: 1 }, crabs: { at: [0, 0, 0], yaw: 0, size: 1, dots: 1 },
}
/** What hands and the game ask of them. Each number goes back to nothing by itself (play.ts). */
export type Asked = {
  /** 1 as somebody waves to or presses one of them, and back. */ hello: Record<Performer, number>
  /** The lifeguard blows his whistle. */ whistle: number
  /** How fast the bingo cage turns, and how wide the caller's mouth is. */ cage: number; calls: number
  /** How far each curtain is open, and how long ago somebody was surprised behind it. */ curtains: readonly number[]
  /** How far each small crab has run, x and z. */ fled: readonly (readonly [number, number])[]
  /** The band plays its own song, or somebody else's: how hard. */ gig: number
}
export class Cast {
  readonly rigs = Object.fromEntries(PERFORMERS.map(id => [id, new Rig(PUPPETS[id]().bones)])) as Record<Performer, Rig>
  private cage = 0
  private t = 0
  /** Everybody, once a frame. `t`: seconds; `here`: whoever watches. `only`: those near enough to matter. */
  step(h: BeachHearing, t: number, dt: number, here: Vec3, asked: Asked, only: ReadonlySet<Performer> = new Set(PERFORMERS), dancer?: KaijuPose | null) {
    if (dancer && !only.has(dancer.id)) only = new Set([...only, dancer.id])
    this.t = t; const { now } = h, d = now.dance, b = d.beats, live = d.lively, over = smooth(0, 1, d.turn), of = (f: (figure: number) => number) => over >= 1 ? f(d.figure) : f(d.before) * (1 - over) + f(d.figure) * over
    const s = (every: number, late = 0) => Math.sin(TAU * (b - late) / every), blink = (n: number, every = 4.3) => { const q = (t + n * 1.7) % every; return q < 0.22 ? Math.sin(q / 0.22 * Math.PI) : 0 }, soft = 0.35 + 0.65 * live
    if (only.has('tsunamona')) this.tsunamona(h, b, soft, of, s, blink(0), asked.hello.tsunamona)
    if (only.has('pompadorsal')) this.pompadorsal(h, b, soft, s, asked.hello.pompadorsal)
    if (only.has('crabigail')) this.crabigail(h, soft, s, blink(2), asked.hello.crabigail)
    if (only.has('kickline')) this.kickline(h, b, live, of, s, blink(1, 5.1), asked.hello.kickline)
    this.band(h, b, soft, s, blink, asked, only)
    if (only.has('lifeguard')) this.lifeguard(h, soft, s, here, asked)
    if (only.has('caller')) this.caller(h, dt, soft, s, asked)
    if (only.has('changing')) this.changing(soft, s, blink, asked)
    if (only.has('crabs')) this.crabs(b, live, now.awake, asked)
    if (dancer) this.follow(dancer)
    for (const id of only) this.rigs[id].pose()
  }
  private follow({ id, left, right, lean, bob, yaw }: KaijuPose) {
    const r = this.rigs[id], hands = [left, right]
    if (id === 'tsunamona') {
      const b = p.TSUNAMONA
      r.nudge(b.hips, { z: lean * 0.24, by: [lean * 0.95, bob * 0.30, 0] })
      r.nudge(b.head, { y: yaw * 0.55 })
      b.arms.forEach((a, i) => { const n = hands[i % 2]!, side = i % 2 ? -1 : 1; r.nudge(a, { z: n * side * (i > 1 ? 0.55 : 0.86) }); r.nudge(a + 1, { y: -side * n * 0.32 }) })
    } else if (id === 'pompadorsal') {
      const b = p.POMPADORSAL
      r.nudge(b.neck, { z: lean * 0.12, by: [lean * 0.55, bob * 0.65, 0] })
      r.nudge(b.head, { y: yaw * 0.5, z: (left - right) * 0.25 })
      for (let i = 0; i < 3; i++) r.nudge(b.wave + i, { x: (left + right) * 0.18, z: (left - right) * 0.16 })
    } else if (id === 'crabigail') {
      const b = p.CRABIGAIL
      r.nudge(b.body, { x: bob * 0.10, y: yaw * 0.32, by: [lean * 1.1, bob * 0.30, 0] })
      b.arms.forEach((a, i) => { const side = i ? -1 : 1, n = hands[i]!; r.nudge(a, { z: side * n * 0.68 }); r.nudge(a + 2, { z: side * n * 0.38 }) })
    } else {
      const b = p.KICKLINE
      r.nudge(b.head, { y: yaw * 0.38, by: [lean * 0.45, bob * 0.44, 0] })
      for (let i = 0; i < b.legs; i++) r.nudge(i * b.joints + 2, { x: hands[i < b.legs / 2 ? 0 : 1]! * 0.78, z: lean * 0.25 })
    }
  }
  private tsunamona(h: BeachHearing, b: number, soft: number, of: (f: (n: number) => number) => number, s: (every: number, late?: number) => number, blink: number, hello: number) {
    const r = this.rigs.tsunamona, B = p.TSUNAMONA, { now } = h, hip = (late = 0) => soft * of(f => [0.26 * s(2, late), 0.20 * s(4, late), 0.16 * s(1, late) + 0.10 * s(4, late), 0.24 * s(2, late)][f]!), round = soft * 0.22 * Math.cos(TAU * b / 2), bob = 0.32 * soft * Math.abs(Math.sin(TAU * b / 2)) - 0.45 * now.band.kick * now.awake * soft
    r.bend(B.hips, { z: hip(), y: 0.20 * s(4) * soft, by: [2.4 * hip(), bob, 1.2 * round] }); r.bend(B.waist, { z: -hip(0.12) * 1.25, x: round * 0.3 }); r.bend(B.chest, { z: -hip(0.2) * 0.35 + 0.05 * s(4), y: -0.14 * s(4) * soft }); r.bend(B.neck, { z: 0.16 * s(4, 0.3) * soft }); r.bend(B.head, { z: 0.14 * s(2, 0.4) * soft, x: 0.08 - 0.12 * now.sing.lit * 0.5 + 0.06 * s(1), y: 0.22 * s(8) })
    // Four arms, and four ways to hold them: the wave to one side, up in the air, the swim, and claws.
    B.arms.forEach((first, i) => {
      const side = i % 2 ? -1 : 1, low = i > 1 ? 1 : 0, late = 0.35 * low + (side > 0 ? 0 : 0.18), wave = s(2, late), to = s(8) > 0 ? 1 : -1, sweep = Math.max(-1, Math.min(1, s(8) * 3))
      let lift = of(f => [0.18 + 0.30 * wave * soft + side * sweep * 0.12, 0.95 - low * 0.35 + 0.26 * s(2, late) * soft, -0.10 + 0.55 * s(4, side > 0 ? 0 : 2), 0.42 - 0.25 * low + 0.30 * Math.abs(s(2, late))][f]!), ahead = of(f => [0.20 + 0.18 * s(2, late + 0.5) + side * sweep * 0.30, 0.10, 0.55 + 0.45 * s(4, side > 0 ? 1 : 3), 0.65][f]!), elbow = of(f => [0.10 + 0.42 * s(2, late + 0.3) * soft, 0.55 + 0.25 * s(2, late + 0.2), 0.10 + 0.25 * s(4, side > 0 ? 0.5 : 2.5), 1.05][f]!)
      void to; if (hello > 0.01 && i < 2) { const k = smooth(0, 0.5, hello); lift += (1.25 - lift) * k; elbow += (0.7 + 0.45 * Math.sin(this.t * 8 + side) - elbow) * k; ahead += (0.2 - ahead) * k }
      r.bend(first, { z: side * lift, y: -side * ahead }); r.bend(first + 1, { z: side * elbow, y: -side * 0.15 }); r.bend(first + 2, { z: side * (0.45 * s(2, late + 0.55) * soft), x: 0.3 * s(4, late) })
    })
    for (let i = 0; i < 3; i++) { r.bend(B.skirt + i, { z: -hip(0.16 + i * 0.12) * (0.75 + 0.35 * i), x: 0.10 * s(2, 0.3 + i * 0.12) * soft, y: 0.10 * s(1, i * 0.1) * soft }); r.bend(B.tail + i, { y: 0.32 * s(2, 0.2 + i * 0.3) * soft, x: -0.12 + 0.12 * s(4, i * 0.3) }) }
    for (let i = 0; i < 5; i++) r.bend(B.hair + i, { z: -0.13 * s(4, 0.3 + i * 0.22) * soft - hip(0.2 + i * 0.15) * 0.25, x: 0.05 * s(2, i * 0.2) + (i ? 0.03 : 0) })
    r.bend(B.mouth, { size: [1 + 0.2 * now.band.sax, 0.35 + 1.3 * Math.max(now.sing.lit * 0.55, hello), 1] }); r.bend(B.lids, { x: Math.max(blink * 1.5, 0.30 * (1 - now.awake), of(f => f === 0 ? 0.22 : 0)) })
  }
  private pompadorsal(h: BeachHearing, b: number, soft: number, s: (every: number, late?: number) => number, hello: number) {
    const r = this.rigs.pompadorsal, B = p.POMPADORSAL, { sing, awake, band } = h.now, up = (sing.high - 0.45) * 5.2 * Math.min(1, sing.lit * 1.6) + 0.35 * s(4) - 0.4 + 1.2 * hello
    r.bend(0, { by: [0.8 * s(8) * soft, up, 0], z: 0.05 * s(8) }); for (let i = 1; i < B.joints; i++) r.bend(i, { z: 0.085 * soft * s(4, i * 0.24), x: 0.045 * soft * s(2, i * 0.18) + 0.012 })
    r.bend(B.head, { z: -0.10 * s(4, 2.2) * soft, x: 0.34 - 0.36 * sing.open + 0.10 * s(1, 0.1) * soft * (1 - sing.lit) + 0.06, y: 0.28 * s(16) - 0.15 * hello }); r.bend(B.jaw, { x: 0.05 + 0.62 * Math.max(sing.open, hello * 0.8) })
    for (let i = 0; i < 3; i++) r.bend(B.wave + i, { x: -0.10 * band.kick * (1 + i * 0.5) + 0.07 * soft * s(1, 0.2 + i * 0.15), z: 0.06 * s(4, 2 + i * 0.3) * soft }); r.bend(B.glasses, { x: 0.34 * smooth(0.2, 0.7, hello), by: [0, -0.55 * smooth(0.2, 0.7, hello), 0.3 * smooth(0.2, 0.7, hello)] })
    for (let i = 0; i < 3; i++) r.bend(B.humps + i, { by: [0, (0.7 + 0.5 * soft) * Math.sin(TAU * b / 4 - 0.9 - i * 0.8) - 0.3, 0], z: 0.06 * s(4, i * 0.4) }); void awake
  }
  private crabigail(h: BeachHearing, soft: number, s: (every: number, late?: number) => number, blink: number, hello: number) {
    const r = this.rigs.crabigail, B = p.CRABIGAIL, { snap, light, sing } = h.now, bob = 0.35 * soft * Math.abs(s(2))
    r.bend(B.body, { by: [2.2 * s(8) * soft, bob, 0], z: 0.07 * s(4) * soft, x: 0.03 * s(2) }); for (let i = 0; i < 6; i++) { const side = i % 2 ? -1 : 1, k = Math.floor(i / 2), step = s(1, k * 0.33 + (side > 0 ? 0 : 0.5)); r.bend(B.legs + i, { z: side * (0.10 * step * soft - 0.02), y: 0.10 * s(1, k * 0.33 + 0.25) * soft }) }
    B.arms.forEach((first, i) => { const side = i ? -1 : 1, hit = Math.max(snap, hello), up = 0.35 + 0.30 * s(4, i * 2) * soft + 0.4 * hello; r.bend(first, { z: side * up * 0.6, y: -side * 0.25 * soft * s(2, i) }); r.bend(first + 1, { z: side * (0.10 + 0.24 * s(2, 0.3 + i) * soft), x: -0.10 * hit }); r.bend(first + 2, { z: -side * (0.62 * (1 - Math.min(1, hit * 1.2)) + 0.02) }) })
    B.eyes.forEach((e, i) => r.bend(e, { z: 0.14 * s(2, i * 0.5) * soft, x: 0.10 * s(4, i) + blink * 0.05, size: [1, 1 - 0.12 * blink, 1] })); r.bend(B.lamp, { y: light }); r.bend(B.mouth, { size: [1, 0.35 + 1.4 * Math.max(sing.lit * 0.5, snap * 0.8, hello), 1] })
  }
  private kickline(h: BeachHearing, b: number, live: number, of: (f: (n: number) => number) => number, s: (every: number, late?: number) => number, blink: number, hello: number) {
    const r = this.rigs.kickline, B = p.KICKLINE, { now } = h, dance = now.awake * smooth(0.10, 0.45, live)
    for (let i = 0; i < B.legs; i++) {
      // On every beat, by turns; one after the other along the line; all at once on the bar; and knees.
      const pulse = (at: number, every: number) => { const q = ((b - at) % every + every) % every; return q < 1 ? Math.sin(q * Math.PI) ** 1.4 : 0 }, kick = dance * of(f => f === 0 ? pulse(i % 2, 2) : f === 1 ? pulse(i * 0.5, 4) : f === 2 ? pulse(0, 2) : 0.55 * pulse(i % 2 ? 0 : 1, 2)) + hello * 0.8 * Math.max(0, Math.sin(this.t * 7 + i * 0.7)), knee = dance * of(f => f === 3 ? 0.9 * pulse(i % 2, 2) : 0), idle = (1 - dance) * 0.22
      r.bend(i * 4, { z: 0.07 * s(4, i * 0.1) * live + 0.05 * Math.sin(this.t * 0.7 + i * 0.6), by: [0, 0.25 * dance * Math.abs(s(2)) - 0.4 * (1 - now.awake), 0], x: -0.10 * kick })
      r.bend(i * 4 + 1, { x: -0.22 * kick - 0.55 * knee, z: idle * Math.sin(this.t * 0.8 + i * 0.7) }); r.bend(i * 4 + 2, { x: 0.95 * kick + 1.25 * knee + 0.10, z: idle * Math.sin(this.t * 0.8 + i * 0.7 - 0.7) }); r.bend(i * 4 + 3, { x: 0.75 * kick - 0.25 * knee + 0.16, z: idle * 1.2 * Math.sin(this.t * 0.8 + i * 0.7 - 1.4) + 0.2 * s(2, i * 0.2) * live })
    }
    r.bend(B.head, { by: [0.7 * s(8) * live, 0.5 * s(2) * dance + 0.35 * Math.sin(this.t * 0.6) + 3.4 + 0.8 * hello, 0], z: 0.05 * s(4), size: 1.12 }); r.bend(B.lids, { x: Math.max(blink * 1.5, 0.35 * (1 - now.awake)) }); r.bend(B.hat, { by: [0, 1.1 * now.plume[1] + 0.5 * hello + 0.10 * now.band.kick, 0], z: 0.14 * s(4, 0.3) * live })
  }
  private band(h: BeachHearing, b: number, soft: number, s: (every: number, late?: number) => number, blink: (n: number, every?: number) => number, asked: Asked, only: ReadonlySet<Performer>) {
    const { band, sing, awake } = h.now, plays = Math.max(band.plays * awake, asked.gig)
    if (only.has('drummer')) {
      const r = this.rigs.drummer, B = p.DRUMMER, up = (hit: number) => -0.75 * plays * (1 - hit) - 0.05, eighth = Math.max(0, Math.cos(TAU * b * 2)) ** 3, hits = [band.snare, Math.max(band.kick * 0.8, asked.hello.drummer), Math.max(band.hat, eighth * 0.6 * plays), Math.max(eighth * 0.4 * plays, h.now.plume[1] * 0.8)]
      r.bend(B.body, { z: 0.08 * s(4) * soft, by: [0, 0.03 * Math.abs(s(2)) * soft, 0] }); r.bend(B.head, { z: 0.14 * s(2) * soft, x: 0.05 + 0.16 * band.kick * plays, y: 0.25 * s(8) }); B.arms.forEach((a, i) => { const k = up(hits[i]!), side = i % 2 ? -1 : 1; r.bend(a, { x: k * 0.55, z: side * 0.10 * s(2, i * 0.3) * soft }); r.bend(a + 1, { x: k * 0.7 }); r.bend(a + 2, { x: k * 0.5 }) })
      r.bend(B.lids, { x: Math.max(blink(3) * 1.5, 0.25) }); B.cymbals.forEach((c, i) => r.bend(c, { z: 0.22 * hits[2 + i]! * Math.sin(this.t * 40), x: 0.18 * hits[2 + i]! * Math.cos(this.t * 34) })); r.bend(B.hat, {}); r.bend(B.still, {}); r.bend(B.skin, { by: [0, 0, 0.03 * band.kick], size: 1 + 0.035 * band.kick })
    }
    if (only.has('guitarist')) {
      const r = this.rigs.guitarist, B = p.GUITARIST, strum = Math.sin(TAU * b * 2) * plays, hop = asked.hello.guitarist; r.bend(B.root, { z: 0.10 * s(2) * soft, y: 0.25 * s(8) * soft, by: [0, 0.03 * Math.abs(s(2)) + 0.5 * hop * Math.abs(Math.sin(this.t * 6)), 0] }); r.bend(B.chest, { x: -0.10 - 0.14 * sing.lit * plays, z: -0.12 * s(2, 0.1) * soft }); r.bend(B.head, { x: 0.10 * s(1) * soft - 0.10 * sing.lit, z: 0.14 * s(2, 0.3) * soft })
      r.bend(B.strum, { x: 0.14 * strum }); r.bend(B.strum + 1, { x: 0.42 * strum, z: 0.10 * strum }); r.bend(B.fret, { z: 0.05 * s(4) }); r.bend(B.fret + 1, { z: 0.35 * (sing.high - 0.5) * plays, x: 0.05 * Math.sin(this.t * 24) * sing.lit * plays }); r.bend(B.guitar, { z: 0.05 * s(2) * soft, x: 0.04 * strum }); B.feelers.forEach((f, side) => { for (let i = 0; i < 4; i++) r.bend(f + i, { z: 0.14 * s(1, i * 0.18 + side * 0.4) * soft + 0.04 * Math.sin(this.t * 2 + i), x: 0.12 * s(2, i * 0.2 + side) * soft }) })
      r.bend(B.lids, { x: blink(4) * 1.5 }); for (let i = 0; i < 3; i++) r.bend(B.tail + i, { x: 0.16 * s(1, i * 0.2) * soft }); r.bend(B.foot, { x: -0.35 * Math.max(0, Math.cos(TAU * b)) * plays })
    }
    if (only.has('bassist')) {
      const r = this.rigs.bassist, B = p.BASSIST, full = 1 + 0.30 * Math.max(band.bass * plays, asked.hello.bassist); r.bend(B.root, { z: 0.09 * s(4) * soft, by: [0, 0.02 * Math.abs(s(2)) * soft, 0] }); r.bend(B.body, { size: [full, full * 0.97, full], z: 0.10 * s(2) * soft, y: 0.18 * s(8) * soft }); r.bend(B.lids, { x: Math.max(blink(5) * 1.5, 0.30 - 0.2 * band.bass) }); B.fins.forEach((f, i) => r.bend(f, { z: (i ? -1 : 1) * 0.45 * s(1, i * 0.5) * plays, y: 0.3 * s(2, i) * plays, by: [(i ? -1 : 1) * 0.42 * (full - 1), 0, 0.05] })); r.bend(B.tail, { y: 0.4 * s(1) * soft }); r.bend(B.bass, { z: 0.07 * s(4, 0.2) * soft, y: 0.12 * s(8) }); r.bend(B.tuft, { by: [0, 0.05 * band.kick * plays, 0], z: 0.10 * s(2, 0.3) * soft })
    }
    if (only.has('saxophonist')) {
      const r = this.rigs.saxophonist, B = p.SAXOPHONIST, blow = Math.max(band.sax * plays, asked.hello.saxophonist); r.bend(B.root, { y: 0.20 * s(8) * soft, z: 0.07 * s(2) * soft, by: [0, 0.02 * Math.abs(s(2)), 0] }); r.bend(B.body, { x: -0.10 - 0.30 * blow, z: 0.09 * s(4) * soft }); for (let i = 0; i < 3; i++) r.bend(B.neck + i, { x: 0.06 * s(2, i * 0.2) * soft + 0.03, z: 0.07 * s(4, i * 0.25) * soft }); r.bend(B.head, { x: 0.10 - 0.16 * blow, z: 0.08 * s(2, 0.4) * soft }); r.bend(B.bill, { size: [1 + 0.75 * blow, 1 + 0.95 * blow, 1 + 0.12 * blow] }); r.bend(B.horn, { x: 0.05 * s(2) * soft - 0.12 * blow }); B.wings.forEach((w, i) => { r.bend(w, { z: (i ? -1 : 1) * 0.10 * s(2, i) * soft }); r.bend(w + 1, { x: 0.08 * Math.sin(this.t * 16 + i * 2) * blow }) }); r.bend(B.lids, { x: Math.max(blink(6) * 1.5, 0.9 * smooth(0.5, 0.9, blow)) }); r.bend(B.foot, { x: -0.30 * Math.max(0, Math.cos(TAU * b)) * plays })
    }
  }
  private lifeguard(h: BeachHearing, soft: number, s: (every: number, late?: number) => number, here: Vec3, asked: Asked) {
    const r = this.rigs.lifeguard, B = p.LIFEGUARD, at = PLACES.lifeguard.at, hello = Math.max(asked.hello.lifeguard, asked.whistle), to = Math.atan2(here[0] - at[0], here[2] - at[2]), turn = Math.max(-1.5, Math.min(1.5, Math.atan2(Math.sin(to), Math.cos(to)))), awake = h.now.awake
    r.bend(B.root, { y: turn * 0.75 * hello + 0.5 * Math.sin(this.t * 0.23) * (1 - hello), z: 0.05 * s(4) * soft * awake }); for (let i = 0; i < 3; i++) r.bend(B.spine + i, { x: 0.02 * Math.sin(this.t * 1.4) - 0.10 * asked.whistle * (i === 2 ? 1 : 0.4), z: 0.05 * s(2, i * 0.15) * soft * awake }); r.bend(B.head, { y: turn * 0.25 * hello + 0.4 * Math.sin(this.t * 0.37) * (1 - hello), x: 0.12 * s(1) * soft * awake - 0.18 * asked.whistle })
    B.flippers.forEach((f, i) => { const side = i ? -1 : 1, wave = i === 0 ? asked.hello.lifeguard : 0, flex = awake * 0.5 * Math.max(0, s(8)); r.bend(f, { z: side * (0.12 * s(2, i) * soft * awake + 1.7 * wave + 0.9 * flex) }); r.bend(f + 1, { z: side * (0.5 * Math.sin(this.t * 9) * wave + 1.6 * flex), x: -1.5 * asked.whistle * (i === 1 ? 1 : 0) }) }); r.bend(B.lids, { by: [0, -0.045 * asked.hello.lifeguard, 0.02 * asked.hello.lifeguard] }); r.bend(B.whistle, { by: [0, 0.44 * asked.whistle, 0.05 * asked.whistle] }); r.bend(B.tail, { x: 0.25 * s(1) * soft * awake })
  }
  private caller(h: BeachHearing, dt: number, soft: number, s: (every: number, late?: number) => number, asked: Asked) {
    const r = this.rigs.caller, B = p.CALLER; this.cage += dt * (0.5 + 7 * asked.cage); r.bend(B.root, { by: [0.10 * s(4) * soft * h.now.awake, 0.02 * Math.abs(s(2)), 0], z: 0.05 * s(2) * soft * h.now.awake }); r.bend(B.cage, { x: this.cage }); r.bend(B.handle, { x: this.cage }); r.bend(B.balls, { x: -this.cage * 0.45, y: this.cage * 0.7, z: 0.2 * Math.sin(this.cage * 2) }); B.eyes.forEach((e, i) => r.bend(e, { z: 0.12 * s(2, i * 0.4) * soft + 0.05 * Math.sin(this.t * 1.1 + i), x: 0.08 * Math.sin(this.t * 0.8 + i * 2) })); B.claws.forEach((c, i) => { const side = i ? -1 : 1, up = Math.max(asked.calls, asked.hello.caller) * (i ? 1 : 0.4); r.bend(c, { z: side * (0.15 * s(2, i) * soft + 0.7 * up) }); r.bend(c + 1, { z: side * (0.3 * Math.sin(this.t * 9) * up) }) }); r.bend(B.mouth, { size: [1 + 0.5 * asked.calls, 0.25 + 2.0 * asked.calls * (0.6 + 0.4 * Math.sin(this.t * 22)), 1] })
  }
  private changing(soft: number, s: (every: number, late?: number) => number, blink: (n: number, every?: number) => number, asked: Asked) {
    const r = this.rigs.changing, B = p.CHANGING; CABANAS.forEach((_, i) => { const open = asked.curtains[i] ?? 0, shout = smooth(0.25, 0.8, open), shake = shout * Math.sin(this.t * 30 + i); r.bend(B.curtain(i), { size: [1 - 0.90 * smooth(0, 1, open), 1, 1 + 0.8 * open], z: 0.012 * s(2, i * 0.3) * soft }); r.bend(B.body(i), { by: [0, 0.16 * shout * Math.abs(Math.sin(this.t * 9 + i)), 0.10 * shout], z: 0.05 * shake + 0.05 * s(2, i * 0.4) * soft, y: 0.35 * Math.sin(this.t * 1.1 + i) * (1 - shout) }); r.bend(B.lids(i), { x: Math.max(blink(7 + i) * 1.5, -0.25 * shout) }) })
  }
  private crabs(b: number, live: number, awake: number, asked: Asked) {
    const r = this.rigs.crabs, B = p.CRABS; for (let i = 0; i < B.many; i++) { const way = i % 2 ? -1 : 1, q = b / 4 + i * 0.12, side = Math.sin(TAU * q) * 0.55 * live * awake, hop = Math.abs(Math.sin(TAU * b / 2 + i)) * 0.10 * live * awake, [fx, fz] = asked.fled[i] ?? [0, 0]; r.bend(B.body(i), { by: [way * side + fx, hop, fz + 0.2 * Math.sin(this.t * 0.3 + i)], z: 0.14 * Math.sin(TAU * b / 2 + i) * live * awake, y: 0.3 * Math.sin(this.t * 0.4 + i * 2) }); B.claws(i).forEach((c, k) => r.bend(c, { z: (k ? -1 : 1) * -0.5 * Math.max(0, Math.sin(TAU * b / 2 + k * Math.PI + i)) * awake * live, by: [0, 0.10 * Math.max(0, Math.sin(TAU * b / 2 + k * Math.PI + i)) * awake * live, 0] })) }
  }
}
